"""
Passage base de donnees <-> moteur de calcul, enregistrement des sections du formulaire DBE-GCL (sauvegarde
automatique du brouillon) et copie d'une version pour une mise a jour ou un renouvellement.

Les identifiants des entites et des personnes sont fournis par le formulaire (UUID generes par le navigateur) :
une sauvegarde repetee met a jour les memes lignes, sans casser les pieces rattachees a une personne.
"""

import json
import uuid
from decimal import Decimal

from core.crypto import sha256_hex
from core.errors import ValidationError
from ownership_registry import engine
from ownership_registry.models import (
    ChainEntity,
    Declaration,
    Dividend,
    EmployeeShareholder,
    Holding,
    InterestKind,
    OtherControl,
    Person,
    RelatedFlow,
)

PERSON_FIELDS = (
    "last_name",
    "middle_name",
    "first_name",
    "birth_date",
    "birth_place",
    "nationalities",
    "address",
    "id_document_type",
    "id_document_number",
    "id_document_expiry",
    "function",
    "interests",
    "beneficial_owner_since",
    "is_pep",
    "pep_function",
    "pep_period",
    "is_effective_manager",
    "declared_by_default",
    "email",
    "phone",
)
ENTITY_FIELDS = ("name", "country", "registration_number", "is_gcl_group")


def subject_of(declaration: Declaration) -> ChainEntity:
    subject = declaration.entities.filter(is_subject=True).first()
    if subject is None:
        subject = ChainEntity.objects.create(
            declaration=declaration, is_subject=True, name=declaration.company_data.get("name") or declaration.company.name, country="CD"
        )
    return subject


def to_engine(declaration: Declaration) -> engine.Structure:
    entities = [engine.EntityNode(str(e.id), e.name, e.country or "", e.is_subject, e.is_gcl_group) for e in declaration.entities.all()]
    controllers = {str(c.beneficiary_id) for c in declaration.other_controls.all() if c.beneficiary_id}
    persons = [
        engine.PersonNode(
            str(p.id),
            p.full_name or "Personne sans nom",
            list(p.nationalities or []),
            nominee=p.nominee_established,
            controller=str(p.id) in controllers or InterestKind.CONTROLE in (p.interests or []),
            effective_manager=p.is_effective_manager,
        )
        for p in declaration.persons.all()
    ]
    holdings = [
        engine.HoldingEdge(str(h.holder_person_id or h.holder_entity_id), str(h.held_entity_id), Decimal(h.capital_pct), Decimal(h.votes_pct))
        for h in declaration.holdings.all()
    ]
    employees = [
        engine.Employee(e.full_name, list(e.nationalities or []), Decimal(e.capital_pct), str(e.person_id) if e.person_id else None)
        for e in declaration.employee_shareholders.all()
    ]
    return engine.Structure(entities, persons, holdings, employees)


def _uuid(value, label: str) -> uuid.UUID:
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError) as exc:
        raise ValidationError(f"Identifiant invalide ({label}).") from exc


def save_structure(declaration: Declaration, data: dict) -> None:
    """Sections B, C et E : entites, personnes et detentions remplacees par celles du formulaire."""
    subject = subject_of(declaration)
    entity_ids = {str(subject.id)}
    for row in data.get("entities", []):
        pk = _uuid(row.get("id") or uuid.uuid4(), "entité")
        if str(pk) == str(subject.id):
            continue
        values = {k: row[k] for k in ENTITY_FIELDS if k in row}
        values["country"] = (values.get("country") or "").upper()[:2]
        existing = ChainEntity.objects.filter(id=pk).first()
        if existing and existing.declaration_id != declaration.id:
            raise ValidationError("Identifiant d'entité déjà utilisé.")
        ChainEntity.objects.update_or_create(id=pk, defaults={"declaration": declaration, "is_subject": False, **values})
        entity_ids.add(str(pk))
    person_ids = set()
    for row in data.get("persons", []):
        pk = _uuid(row.get("id") or uuid.uuid4(), "personne")
        existing = Person.objects.filter(id=pk).first()
        if existing and existing.declaration_id != declaration.id:
            raise ValidationError("Identifiant de personne déjà utilisé.")
        values = {k: row[k] for k in PERSON_FIELDS if k in row}
        values["nationalities"] = sorted({n.upper()[:2] for n in values.get("nationalities") or [] if n})
        if existing and existing.nominee_established:
            values.pop("nominee_established", None)  # marquage reserve a la Cellule
        Person.objects.update_or_create(id=pk, defaults={"declaration": declaration, **values})
        person_ids.add(str(pk))
    declaration.entities.filter(is_subject=False).exclude(id__in=entity_ids).delete()
    declaration.persons.exclude(id__in=person_ids).delete()
    declaration.holdings.all().delete()
    rows = []
    for h in data.get("holdings", []):
        holder, held = str(h.get("holder_id")), str(h.get("held_id"))
        if held not in entity_ids:
            raise ValidationError("Une détention vise une société inconnue de la déclaration.")
        if holder not in entity_ids and holder not in person_ids:
            raise ValidationError("Une détention vise un détenteur inconnu de la déclaration.")
        rows.append(
            Holding(
                declaration=declaration,
                holder_person_id=holder if holder in person_ids else None,
                holder_entity_id=holder if holder in entity_ids else None,
                held_entity_id=held,
                capital_pct=Decimal(str(h.get("capital_pct") or 0)),
                votes_pct=Decimal(str(h.get("votes_pct") if h.get("votes_pct") is not None else h.get("capital_pct") or 0)),
                start_date=h.get("start_date"),
            )
        )
    Holding.objects.bulk_create(rows)


def _person_or_none(declaration: Declaration, value):
    if not value:
        return None
    pk = _uuid(value, "personne")
    if not declaration.persons.filter(id=pk).exists():
        raise ValidationError("Personne inconnue de la déclaration.")
    return pk


def save_controls(declaration: Declaration, rows: list) -> None:
    declaration.other_controls.all().delete()
    for row in rows:
        piece_id = row.get("piece_id")
        if piece_id and not declaration.pieces.filter(id=_uuid(piece_id, "pièce")).exists():
            raise ValidationError("Pièce inconnue de la déclaration.")
        OtherControl.objects.create(
            declaration=declaration,
            kind=row["kind"],
            beneficiary_id=_person_or_none(declaration, row.get("beneficiary_id")),
            parties=row.get("parties", ""),
            powers=row.get("powers", ""),
            piece_id=piece_id or None,
        )


def save_flows(declaration: Declaration, rows: list) -> None:
    declaration.flows.all().delete()
    RelatedFlow.objects.bulk_create(
        [
            RelatedFlow(
                declaration=declaration,
                **{k: row.get(k) for k in ("kind", "counterparty", "nature", "annual_amount", "conditions") if row.get(k) is not None},
                counterparty_country=(row.get("counterparty_country") or "").upper()[:2],
                counterparty_is_shareholder=bool(row.get("counterparty_is_shareholder")),
                currency=row.get("currency") or "USD",
            )
            for row in rows
        ]
    )


def save_employees(declaration: Declaration, rows: list) -> None:
    declaration.employee_shareholders.all().delete()
    EmployeeShareholder.objects.bulk_create(
        [
            EmployeeShareholder(
                declaration=declaration,
                person_id=_person_or_none(declaration, row.get("person_id")),
                full_name=row["full_name"],
                function=row.get("function", ""),
                nationalities=sorted({n.upper()[:2] for n in row.get("nationalities") or [] if n}),
                capital_pct=Decimal(str(row.get("capital_pct") or 0)),
            )
            for row in rows
        ]
    )


def save_dividends(declaration: Declaration, rows: list) -> None:
    declaration.dividends.all().delete()
    years = [row["fiscal_year"] for row in rows]
    if len(years) != len(set(years)):
        raise ValidationError("Un exercice est déclaré deux fois.")
    Dividend.objects.bulk_create(
        [
            Dividend(
                declaration=declaration,
                fiscal_year=row["fiscal_year"],
                distributed=bool(row.get("distributed")),
                total_amount=row.get("total_amount"),
                congolese_amount=row.get("congolese_amount"),
                currency=row.get("currency") or "USD",
                paid_in_rdc_accounts=row.get("paid_in_rdc_accounts"),
                no_distribution_reason=row.get("no_distribution_reason") or "",
            )
            for row in rows
        ]
    )


# --- Lecture et empreinte ----------------------------------------------------------------------------------------


def _s(value):
    return None if value is None else str(value)


def person_dict(p: Person, *, identity: bool = True, contact: bool = True) -> dict:
    data = {
        "id": str(p.id),
        "last_name": p.last_name,
        "middle_name": p.middle_name,
        "first_name": p.first_name,
        "full_name": p.full_name,
        "birth_date": _s(p.birth_date),
        "birth_place": p.birth_place,
        "nationalities": p.nationalities,
        "address": p.address,
        "id_document_type": p.id_document_type,
        "function": p.function,
        "interests": p.interests,
        "beneficial_owner_since": _s(p.beneficial_owner_since),
        "is_pep": p.is_pep,
        "pep_function": p.pep_function,
        "pep_period": p.pep_period,
        "is_effective_manager": p.is_effective_manager,
        "declared_by_default": p.declared_by_default,
        "nominee_established": p.nominee_established,
    }
    if identity:
        data.update({"id_document_number": p.id_document_number, "id_document_expiry": _s(p.id_document_expiry)})
    if contact:
        data.update({"email": p.email, "phone": p.phone})
    return data


def content(declaration: Declaration, *, identity: bool = True, contact: bool = True) -> dict:
    """Contenu complet d'une version (formulaire DBE-GCL), base de l'empreinte signee et des exports."""
    return {
        "nature": declaration.nature,
        "version": declaration.version,
        "company": declaration.company_data,
        "sector_code": declaration.sector_code,
        "sector_codes": declaration.sector_codes,
        "answers": declaration.answers,
        "entities": [
            {
                "id": str(e.id),
                "name": e.name,
                "country": e.country,
                "registration_number": e.registration_number,
                "is_subject": e.is_subject,
                "is_gcl_group": e.is_gcl_group,
            }
            for e in declaration.entities.order_by("-is_subject", "name", "id")
        ],
        "persons": [person_dict(p, identity=identity, contact=contact) for p in declaration.persons.order_by("last_name", "first_name", "id")],
        "holdings": [
            {
                "holder_id": str(h.holder_person_id or h.holder_entity_id),
                "held_id": str(h.held_entity_id),
                "capital_pct": str(Decimal(h.capital_pct).normalize()),
                "votes_pct": str(Decimal(h.votes_pct).normalize()),
                "start_date": _s(h.start_date),
            }
            for h in declaration.holdings.order_by("held_entity_id", "holder_person_id", "holder_entity_id", "id")
        ],
        "controls": [
            {"kind": c.kind, "beneficiary_id": _s(c.beneficiary_id), "parties": c.parties, "powers": c.powers, "piece_id": _s(c.piece_id)}
            for c in declaration.other_controls.order_by("kind", "id")
        ],
        "flows": [
            {
                "kind": f.kind,
                "counterparty": f.counterparty,
                "counterparty_country": f.counterparty_country,
                "counterparty_is_shareholder": f.counterparty_is_shareholder,
                "nature": f.nature,
                "annual_amount": _s(f.annual_amount),
                "currency": f.currency,
                "conditions": f.conditions,
            }
            for f in declaration.flows.order_by("kind", "counterparty", "id")
        ],
        "employees": [
            {
                "person_id": _s(e.person_id),
                "full_name": e.full_name,
                "function": e.function,
                "nationalities": e.nationalities,
                "capital_pct": str(Decimal(e.capital_pct).normalize()),
            }
            for e in declaration.employee_shareholders.order_by("full_name", "id")
        ],
        "dividends": [
            {
                "fiscal_year": d.fiscal_year,
                "distributed": d.distributed,
                "total_amount": _s(d.total_amount),
                "congolese_amount": _s(d.congolese_amount),
                "currency": d.currency,
                "paid_in_rdc_accounts": d.paid_in_rdc_accounts,
                "no_distribution_reason": d.no_distribution_reason,
            }
            for d in declaration.dividends.order_by("fiscal_year")
        ],
        "pieces": [
            {"kind": p.kind, "sha256": p.checksum_sha256}
            for p in declaration.pieces.filter(destroyed_at__isnull=True).order_by("kind", "checksum_sha256")
        ],
    }


def _canonical(data) -> str:
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=str)


def document_hash(declaration: Declaration) -> str:
    """Empreinte de la declaration signee par le representant legal."""
    return sha256_hex(_canonical(content(declaration)))


def person_hash(person: Person, text_body: str) -> str:
    """Empreinte du consentement d'un beneficiaire effectif : texte accepte + donnees le concernant."""
    return sha256_hex(_canonical({"text": text_body, "person": person_dict(person)}))


# --- Copie d'une version ----------------------------------------------------------------------------------------


def copy_into(source: Declaration, target: Declaration) -> None:
    """Nouvelle version (mise a jour, renouvellement) : reprise de la structure, sans pieces ni signatures."""
    entity_map, person_map = {}, {}
    for e in source.entities.all():
        clone = ChainEntity.objects.create(
            declaration=target,
            is_subject=e.is_subject,
            name=e.name,
            country=e.country,
            registration_number=e.registration_number,
            is_gcl_group=e.is_gcl_group,
        )
        entity_map[e.id] = clone.id
    for p in source.persons.all():
        values = {f: getattr(p, f) for f in PERSON_FIELDS}
        clone = Person.objects.create(declaration=target, **values)
        person_map[p.id] = clone.id
    for h in source.holdings.all():
        Holding.objects.create(
            declaration=target,
            holder_person_id=person_map.get(h.holder_person_id),
            holder_entity_id=entity_map.get(h.holder_entity_id),
            held_entity_id=entity_map[h.held_entity_id],
            capital_pct=h.capital_pct,
            votes_pct=h.votes_pct,
            start_date=h.start_date,
        )
    for c in source.other_controls.all():
        OtherControl.objects.create(
            declaration=target, kind=c.kind, beneficiary_id=person_map.get(c.beneficiary_id), parties=c.parties, powers=c.powers
        )
    for f in source.flows.all():
        RelatedFlow.objects.create(
            declaration=target,
            kind=f.kind,
            counterparty=f.counterparty,
            counterparty_country=f.counterparty_country,
            counterparty_is_shareholder=f.counterparty_is_shareholder,
            nature=f.nature,
            annual_amount=f.annual_amount,
            currency=f.currency,
            conditions=f.conditions,
        )
    for e in source.employee_shareholders.all():
        EmployeeShareholder.objects.create(
            declaration=target,
            person_id=person_map.get(e.person_id),
            full_name=e.full_name,
            function=e.function,
            nationalities=e.nationalities,
            capital_pct=e.capital_pct,
        )
    for d in source.dividends.all():
        Dividend.objects.create(
            declaration=target,
            fiscal_year=d.fiscal_year,
            distributed=d.distributed,
            total_amount=d.total_amount,
            congolese_amount=d.congolese_amount,
            currency=d.currency,
            paid_in_rdc_accounts=d.paid_in_rdc_accounts,
            no_distribution_reason=d.no_distribution_reason,
        )
