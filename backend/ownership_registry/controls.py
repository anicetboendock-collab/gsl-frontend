"""
Controles automatiques du parcours de declaration (Partie F §3), calcul des indicateurs (§4) et signaux
d'alerte calcules (§5.2), pour une version de declaration.

`evaluate(declaration)` rend un etat complet, sans rien ecrire : problemes par etape (bloquants), personnes a
declarer obligatoirement, pieces requises (adaptees aux reponses), consentements attendus, signatures valides,
calcul des trois indicateurs avec seuil, ecart et mention obligatoire. Le depot n'est possible que s'il ne reste
aucun probleme bloquant.
"""

import datetime
import re
from decimal import Decimal

from django.db.models import Q
from django.utils import timezone

from ownership_registry import defaults, engine, params, structure
from ownership_registry.models import (
    Consultation,
    Declaration,
    InterestKind,
    Person,
    SignerKind,
    Status,
    TextCode,
)

RCCM_RE = re.compile(r"^CD/[A-Z]{3}/RCCM/\d{2}-[A-Z]-\d{1,6}$")
COMPANY_REQUIRED = {
    "name": "dénomination sociale",
    "legal_form": "forme juridique",
    "rccm": "numéro RCCM",
    "id_nat": "identification nationale",
    "tax_number": "numéro Impôt",
    "head_office": "siège social",
    "main_activity": "activité principale inscrite au RCCM",
    "employees_total": "effectif salarié total",
    "employees_congolese": "dont salariés congolais",
    "share_capital": "capital social",
    "legal_rep_name": "nom du représentant légal",
    "legal_rep_function": "fonction du représentant légal",
    "legal_rep_phone": "téléphone du représentant légal",
    "legal_rep_email": "courriel du représentant légal",
}
PERSON_REQUIRED = {
    "last_name": "nom",
    "first_name": "prénom",
    "birth_date": "date de naissance",
    "birth_place": "lieu de naissance",
    "address": "adresse de résidence",
    "id_document_type": "type de pièce d'identité",
    "id_document_number": "numéro de pièce d'identité",
    "id_document_expiry": "date d'expiration de la pièce",
    "beneficial_owner_since": "date à laquelle la personne est devenue bénéficiaire effectif",
}
STEP_LABELS = {
    1: "Nature",
    2: "Entreprise (A)",
    3: "Associés directs (B)",
    4: "Chaîne de détention (E)",
    5: "Bénéficiaires effectifs (C)",
    6: "Contrôle par d'autres moyens (D)",
    7: "Flux financiers (F)",
    71: "Travailleurs actionnaires (F bis)",
    72: "Dividendes (F ter)",
    8: "Pièces (H)",
    9: "Signatures (I)",
}


def normalize_rccm(value: str) -> str:
    return re.sub(r"\s+", "", (value or "").upper())


def _blank(value) -> bool:
    return value is None or (isinstance(value, str) and not value.strip())


# --- Calcul -----------------------------------------------------------------------------------------------------


def computation(declaration: Declaration) -> dict:
    """Trois indicateurs (jamais additionnes), avec seuil, ecart, mention ; ou l'erreur de structure."""
    s = structure.to_engine(declaration)
    threshold = params.applicable_threshold(declaration.sector_code, declaration.sector_codes, declaration.sector_override_code)
    i1_threshold = params.decimal("indicator1_threshold_pct")
    try:
        result = engine.indicators(s, indicator1_threshold=i1_threshold)
    except engine.StructureError as exc:
        return {
            "ok": False,
            "error": {"code": exc.code, "message": exc.message},
            "disclaimer": defaults.DISCLAIMER,
            "threshold": _json_threshold(threshold),
        }

    def indicator(value: Decimal, limit: Decimal | None, *, strict: bool = False, mention: str = "") -> dict:
        if limit is None:
            return {
                "value": engine.q2(value),
                "display": engine.fmt(value),
                "threshold": None,
                "threshold_display": mention or "non applicable",
                "gap": None,
                "reached": None,
            }
        reached = value > limit if strict else value >= limit
        return {
            "value": engine.q2(value),
            "display": engine.fmt(value),
            "threshold": engine.q2(limit),
            "threshold_display": engine.fmt(limit),
            "gap": engine.q2(value - limit),
            "gap_display": ("+" if value >= limit else "") + engine.fmt(value - limit),
            "reached": reached,
        }

    pcr_mention = (
        defaults.SECTOR_LEGISLATION_MENTION if threshold["sector_legislation"] else ("secteur non renseigné" if not threshold["known"] else "")
    )
    workers_limit = threshold["workers"] if threshold["known"] else Decimal("5")
    data = {
        "ok": True,
        "disclaimer": defaults.DISCLAIMER,
        "threshold": _json_threshold(threshold),
        "indicator1": indicator(result.indicator1, i1_threshold),
        "pcr": indicator(result.pcr, threshold["natural_person"], mention=pcr_mention),
        "workers": indicator(result.workers, workers_limit, mention="aucune part fixée pour ce secteur" if threshold["known"] else ""),
        "exclusive_zone": indicator(result.pcr, params.decimal("exclusive_zone_pct"), strict=True),
        "indicator1_detail": result.indicator1_detail,
        "pcr_detail": result.pcr_detail,
        "workers_detail": result.workers_detail,
        "dual_nationals": result.dual_nationals,
        "excluded_nominees": result.excluded_nominees,
        "suggested_outcome": engine.suggested_outcome(
            result, indicator1_threshold=i1_threshold, pcr_threshold=threshold["natural_person"], worker_threshold=workers_limit
        ),
        "computed_at": timezone.now().isoformat(),
    }
    data["exclusive_zone"]["threshold_display"] = "plus de " + engine.fmt(params.decimal("exclusive_zone_pct"))
    return _jsonable(data)


def _json_threshold(t: dict) -> dict:
    return {
        **t,
        "natural_person": _str(t.get("natural_person")),
        "workers": _str(t.get("workers")),
        "mention": defaults.SECTOR_LEGISLATION_MENTION if t.get("sector_legislation") else "",
    }


def _str(value):
    return None if value is None else str(value)


def _jsonable(value):
    if isinstance(value, dict):
        return {k: _jsonable(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_jsonable(v) for v in value]
    if isinstance(value, Decimal):
        return str(engine.q2(value)) if value.as_tuple().exponent < -2 else str(value)
    return value


# --- Pieces requises ----------------------------------------------------------------------------------------------


def required_pieces(declaration: Declaration, mandatory_ids: set) -> list[dict]:
    answers = declaration.answers or {}
    pieces = list(declaration.pieces.filter(destroyed_at__isnull=True))
    required: list[dict] = []

    def need(kind: str, label: str, *, person=None, entity=None, year=None):
        found = [
            p
            for p in pieces
            if p.kind == kind
            and (person is None or str(p.person_id) == str(person.id))
            and (entity is None or str(p.entity_id) == str(entity.id))
            and (year is None or p.fiscal_year == year)
        ]
        required.append(
            {
                "kind": kind,
                "label": label,
                "person_id": str(person.id) if person else None,
                "entity_id": str(entity.id) if entity else None,
                "fiscal_year": year,
                "provided": bool(found),
                "piece_ids": [str(p.id) for p in found],
            }
        )

    labels = defaults.PIECE_LABELS
    for kind, label, condition in defaults.PIECES:
        if condition == "ALWAYS":
            need(kind, label)
        elif condition == "PER_PERSON":
            for person in declaration.persons.filter(id__in=mandatory_ids).order_by("last_name"):
                need(kind, f"{label} : {person.full_name}", person=person)
        elif condition == "PER_ENTITY":
            for entity in declaration.entities.filter(is_subject=False).order_by("name"):
                need(kind, f"{label} : {entity.name}", entity=entity)
        elif condition == "IF_CONTROL" and answers.get("hasOtherControl"):
            need(kind, label)
        elif condition == "IF_OLDER_THAN_ONE_YEAR" and answers.get("olderThanOneYear"):
            need(kind, label)
    for dividend in declaration.dividends.order_by("fiscal_year"):
        if dividend.distributed:
            need("PREUVE_DIVIDENDES", f"{labels['PREUVE_DIVIDENDES']}, exercice {dividend.fiscal_year}", year=dividend.fiscal_year)
        else:
            need(
                "PV_PERTE_REINVESTISSEMENT",
                f"{labels['PV_PERTE_REINVESTISSEMENT']}, exercice {dividend.fiscal_year}",
                year=dividend.fiscal_year,
            )
    return required


# --- Signaux calcules --------------------------------------------------------------------------------------------


def _identity_key(person: Person) -> tuple:
    number = re.sub(r"[^A-Z0-9]", "", (person.id_document_number or "").upper())
    if number:
        return ("doc", number)
    return ("name", person.full_name.upper(), str(person.birth_date or ""))


def other_companies_of(person: Person, declaration: Declaration) -> int:
    """Nombre d'autres entreprises du Registre ou la meme personne (piece d'identite, sinon nom et naissance) est declaree."""
    key = _identity_key(person)
    candidates = Person.objects.filter(declaration__status__in=[s for s in Status.values if s != Status.BROUILLON], anonymized=False).exclude(
        declaration__company_id=declaration.company_id
    )
    if key[0] == "doc":
        candidates = candidates.exclude(id_document_number="")
    else:
        candidates = candidates.filter(last_name__iexact=person.last_name, birth_date=person.birth_date)
    companies = {c.declaration.company_id for c in candidates.select_related("declaration") if _identity_key(c) == key}
    return len(companies)


def referral_dates(declaration: Declaration) -> list[datetime.date]:
    dates = [c.created_at.date() for c in Consultation.objects.filter(company_id=declaration.company_id)]
    entity_id = declaration.company.entity_id
    if entity_id:
        from pme_followup.models import Referral

        dates += [r.created_at.date() for r in Referral.objects.filter(journey__entity_id=entity_id)]
    return dates


def detect_signals(declaration: Declaration, comp: dict, s: engine.Structure) -> dict[str, str]:
    """Signaux calcules proposes a l'agent : code -> explication du declenchement."""
    found: dict[str, str] = {}
    answers = declaration.answers or {}
    foreign_flows = [f for f in declaration.flows.filter(kind="FRAIS_GESTION") if (f.counterparty_country and f.counterparty_country != "CD")]
    if foreign_flows:
        found["FRAIS_GESTION_ETRANGER"] = "Section F : frais de gestion versés à " + ", ".join(f.counterparty for f in foreign_flows) + "."
    if answers.get("hasOtherControl") or declaration.other_controls.exists():
        found["PACTE_PROCURATION"] = "Section D renseignée « Oui » (pacte, procuration ou autre accord de contrôle)."
    foreign = [e.name for e in declaration.entities.filter(is_subject=False).exclude(country="CD")]
    if foreign:
        found["CHAINE_OPAQUE"] = "La chaîne passe par une société étrangère : " + ", ".join(foreign) + "."
    limit = params.integer("multi_company_limit")
    for person in declaration.persons.all():
        if person.is_congolese:
            count = other_companies_of(person, declaration)
            if count > limit:
                found["ASSOCIE_MULTI_ENTREPRISES"] = f"Une personne congolaise est déjà déclarée dans {count} autres entreprises du Registre."
                break
    window = params.integer("change_window_days")
    starts = [h.start_date for h in declaration.holdings.exclude(start_date=None)]
    for ref in referral_dates(declaration):
        if any(ref - datetime.timedelta(days=window) <= d <= ref for d in starts):
            found["CHANGEMENT_ASSOCIES"] = (
                f"Changement d'associés dans les {window} jours précédant une demande de référencement ou de consultation ({ref:%d/%m/%Y})."
            )
            break
    if declaration.persons.filter(is_pep=True).exists():
        found["PPE"] = "Au moins un bénéficiaire effectif est déclaré personne politiquement exposée."
    if comp.get("ok"):
        congolese_direct = sum((Decimal(row["capital"]) for row in comp["indicator1_detail"] if row["counted"]), Decimal("0"))
        for d in declaration.dividends.filter(distributed=True):
            if d.paid_in_rdc_accounts is False:
                found["DIVIDENDES_NON_PROPORTIONNELS"] = f"Exercice {d.fiscal_year} : dividendes versés sur des comptes hors de RDC."
                break
            if d.total_amount and d.congolese_amount is not None and Decimal(d.total_amount) > 0:
                share = Decimal(d.congolese_amount) * 100 / Decimal(d.total_amount)
                if share + engine.TOLERANCE < congolese_direct:
                    found["DIVIDENDES_NON_PROPORTIONNELS"] = (
                        f"Exercice {d.fiscal_year} : {engine.fmt(share)} des dividendes versés aux associés congolais, pour "
                        f"{engine.fmt(congolese_direct)} des parts."
                    )
                    break
        workers = comp["workers"]
        if workers.get("reached") is False:
            found["TRAVAILLEURS_INF_SEUIL"] = f"Part des travailleurs congolais : {workers['display']} (seuil {workers['threshold_display']})."
    return found


# --- Etat complet d'une version ------------------------------------------------------------------------------------


def evaluate(declaration: Declaration) -> dict:
    issues: list[dict] = []

    def add(step: int, code: str, message: str, **extra):
        issues.append({"step": step, "step_label": STEP_LABELS.get(step, ""), "code": code, "message": message, **extra})

    # Etape 1 : une seule declaration en cours (verrou a la creation) ; nature renseignee.
    if not declaration.nature:
        add(1, "NATURE", "Indiquez la nature de la déclaration.")
    # Etape 2 : section A.
    company = declaration.company_data or {}
    missing = [label for key, label in COMPANY_REQUIRED.items() if _blank(company.get(key))]
    if missing:
        add(2, "COMPANY_FIELDS", "Champs obligatoires manquants : " + ", ".join(missing) + ".")
    if company.get("rccm") and not RCCM_RE.match(normalize_rccm(company["rccm"])):
        add(2, "RCCM_FORMAT", "Le numéro RCCM ne respecte pas le format attendu (exemple : CD/KNG/RCCM/23-B-01234).")
    if not declaration.sector_code:
        add(2, "SECTOR", "Choisissez le secteur au sens de l'Art. 22 (Annexe 5).")
    elif params.threshold_for(declaration.sector_code) is None:
        add(2, "SECTOR", "Secteur inconnu de la table des seuils de l'Art. 22.")
    try:
        total, cd = int(company.get("employees_total") or 0), int(company.get("employees_congolese") or 0)
        if cd > total:
            add(2, "EMPLOYEES", "Le nombre de salariés congolais ne peut pas dépasser l'effectif total.")
    except (TypeError, ValueError):
        add(2, "EMPLOYEES", "Effectif salarié invalide.")
    # Etapes 3 et 4 : structure.
    s = structure.to_engine(declaration)
    for issue in engine.structure_issues(s):
        add(issue["step"], issue["code"], issue["message"])
    has_cycle = any(i["code"] == "CYCLE" for i in issues)
    comp = (
        computation(declaration)
        if not has_cycle
        else {"ok": False, "error": next(i for i in issues if i["code"] == "CYCLE"), "disclaimer": defaults.DISCLAIMER}
    )
    # Etape 5 : personnes a declarer obligatoirement.
    mandatory: list[dict] = []
    if comp.get("ok"):
        mandatory = engine.mandatory_persons(s, params.decimal("declaration_threshold_pct"))
        if not mandatory:
            add(
                5,
                "NO_BENEFICIAL_OWNER",
                "Aucune personne ne répond aux critères de l'Art. 6 : déclarez le ou les dirigeants effectifs (case « déclaré à défaut »).",
            )
    mandatory_ids = {m["person_id"] for m in mandatory}
    persons = {str(p.id): p for p in declaration.persons.all()}
    for m in mandatory:
        person = persons[m["person_id"]]
        m["reason_labels"] = [engine.REASON_LABELS[r] for r in m["reasons"]]
        gaps = [label for key, label in PERSON_REQUIRED.items() if _blank(getattr(person, key))]
        if not person.nationalities:
            gaps.append("nationalité(s)")
        if not person.interests:
            gaps.append("nature de l'intérêt")
        if person.is_pep is None:
            gaps.append("réponse à la question PPE")
        elif person.is_pep and (_blank(person.pep_function) or _blank(person.pep_period)):
            gaps.append("fonction et période PPE")
        if not person.email and not person.phone:
            gaps.append("courriel ou téléphone pour le lien de consentement")
        if "DEFAUT" in m["reasons"] and not person.declared_by_default:
            gaps.append("case « déclaré à défaut »")
        m["complete"] = not gaps
        m["missing"] = gaps
        m["capital"], m["votes"] = str(engine.q2(m["capital"])), str(engine.q2(m["votes"]))
        if gaps:
            add(5, "PERSON_INCOMPLETE", f"Fiche incomplète pour {person.full_name} : " + ", ".join(gaps) + ".", person_id=str(person.id))
    for person in persons.values():
        if person.nominee_established:
            continue
        if InterestKind.DIRIGEANT in (person.interests or []) and not person.is_effective_manager:
            add(5, "MANAGER_FLAG", f"{person.full_name} est déclaré « dirigeant » : cochez « dirigeant effectif ».", person_id=str(person.id))
    # Etape 6 : controle par d'autres moyens.
    answers = declaration.answers or {}
    if answers.get("hasOtherControl") is None:
        add(6, "CONTROL_ANSWER", "Répondez à la question du contrôle par d'autres moyens (Oui / Non).")
    elif answers.get("hasOtherControl"):
        controls = list(declaration.other_controls.all())
        if not controls:
            add(6, "CONTROL_ROWS", "Décrivez l'accord de contrôle (nature, parties, pouvoirs conférés).")
        has_piece = declaration.pieces.filter(kind="PACTE_CONTROLE", destroyed_at__isnull=True).exists()
        if not has_piece and not (controls and all(c.piece_id for c in controls)):
            add(6, "CONTROL_PIECE", "Réponse « Oui » : la pièce justificative (pacte, procuration, contrat) est obligatoire.")
    # Etape 7 : participation de GCL Group SAS.
    if answers.get("gclGroupParticipation") is None:
        add(7, "GCL_GROUP_ANSWER", "Indiquez si GCL Group SAS détient une participation au capital (Oui / Non).")
    elif answers.get("gclGroupParticipation") and _blank(answers.get("gclGroupPct")):
        add(7, "GCL_GROUP_PCT", "Indiquez le pourcentage détenu par GCL Group SAS.")
    # Etape 7 bis : travailleurs actionnaires, coherence avec la structure et le registre du personnel.
    parts = engine.participations(s) if comp.get("ok") else {}
    for e in declaration.employee_shareholders.all():
        if e.person_id and str(e.person_id) in parts:
            held = parts[str(e.person_id)]["capital"]
            if Decimal(e.capital_pct) > held + engine.TOLERANCE:
                add(
                    71,
                    "EMPLOYEE_SHARE",
                    f"{e.full_name} : part déclarée ({engine.fmt(e.capital_pct)}) supérieure à sa participation dans la structure ({engine.fmt(held)}).",  # noqa: E501
                )
        elif e.person_id is None:
            add(71, "EMPLOYEE_LINK", f"{e.full_name} : rattachez le salarié à l'associé correspondant de la structure de détention.")
    employees_total = int(company.get("employees_total") or 0) if str(company.get("employees_total") or "0").isdigit() else 0
    if declaration.employee_shareholders.count() > employees_total:
        add(71, "EMPLOYEE_COUNT", "Plus de travailleurs actionnaires que de salariés déclarés en section A : vérifiez le registre du personnel.")
    # Etape 7 ter : dividendes.
    for d in declaration.dividends.all():
        if d.distributed:
            if d.total_amount is None or d.congolese_amount is None or d.paid_in_rdc_accounts is None:
                add(
                    72,
                    "DIVIDEND_FIELDS",
                    f"Exercice {d.fiscal_year} : indiquez le total distribué, la part versée aux associés congolais et les comptes en RDC.",
                )
            elif d.congolese_amount > d.total_amount:
                add(72, "DIVIDEND_AMOUNTS", f"Exercice {d.fiscal_year} : la part versée aux Congolais dépasse le total distribué.")
        elif d.no_distribution_reason not in ("PERTE", "REINVESTISSEMENT"):
            add(
                72,
                "DIVIDEND_REASON",
                f"Exercice {d.fiscal_year} : sans distribution, indiquez s'il s'agit d'une perte ou d'un réinvestissement.",
            )
    if not declaration.dividends.exists():
        add(72, "DIVIDEND_YEARS", "Renseignez les dividendes des trois derniers exercices (ou « aucune distribution »).")
    # Etape 8 : pieces.
    pieces = required_pieces(declaration, mandatory_ids)
    absent = [p["label"] for p in pieces if not p["provided"]]
    if absent:
        add(8, "PIECES", "Pièces manquantes : " + " ; ".join(absent) + ".")
    # Etape 9 : signatures (valides seulement pour le contenu actuel).
    doc_hash = structure.document_hash(declaration)
    consent_text = params.active_text(TextCode.CONSENTEMENT)
    signatures = list(declaration.signatures.select_related("text"))
    declarant_signed = any(sig.signer_kind == SignerKind.DECLARANT and sig.document_hash == doc_hash for sig in signatures)
    consents = []
    for m in mandatory:
        person = persons[m["person_id"]]
        expected = structure.person_hash(person, consent_text.body)
        signed = next(
            (
                sig
                for sig in signatures
                if sig.signer_kind == SignerKind.BENEFICIAIRE and str(sig.person_id) == m["person_id"] and sig.document_hash == expected
            ),
            None,
        )
        link = (
            person.consent_links.filter(used_at__isnull=True, revoked_at__isnull=True, expires_at__gt=timezone.now())
            .order_by("-created_at")
            .first()
        )
        consents.append(
            {
                "person_id": m["person_id"],
                "name": person.full_name,
                "signed": bool(signed),
                "signed_at": signed.signed_at.isoformat() if signed else None,
                "link_sent_at": link.created_at.isoformat() if link else None,
                "link_expires_at": link.expires_at.isoformat() if link else None,
            }
        )
    blocking_before_signature = [i for i in issues if i["step"] != 9]
    for c in consents:
        if not c["signed"]:
            add(9, "CONSENT_MISSING", f"Consentement non signé : {c['name']} (Art. 11).", person_id=c["person_id"])
    if not declarant_signed:
        add(9, "DECLARANT_SIGNATURE", "La déclaration sur l'honneur du représentant légal n'est pas signée pour la version actuelle.")
    return {
        "issues": issues,
        "ready_to_sign": not blocking_before_signature,
        "can_deposit": not issues,
        "mandatory_persons": _jsonable(mandatory),
        "required_pieces": pieces,
        "consents": consents,
        "declarant_signed": declarant_signed,
        "document_hash": doc_hash,
        "computation": comp,
        "signals": detect_signals(declaration, comp, s) if comp.get("ok") else {},
    }


def companies_with_link(links: list, declaration: Declaration) -> bool:
    """Lien declare par un agent (entreprise ou personne) present dans le dossier (Art. 18)."""
    rccm = normalize_rccm(declaration.company_data.get("rccm") or declaration.company.rccm)
    names = {declaration.company.name.strip().lower(), (declaration.company_data.get("name") or "").strip().lower()}
    persons = list(declaration.persons.all())
    for link in links or []:
        value = (link.get("name") or "").strip().lower()
        ident = re.sub(r"[^A-Z0-9]", "", (link.get("identifier") or "").upper())
        if link.get("kind") == "ENTREPRISE":
            if (value and value in names) or (ident and ident == re.sub(r"[^A-Z0-9]", "", rccm)):
                return True
        else:
            for p in persons:
                if (value and value == p.full_name.strip().lower()) or (
                    ident and ident == re.sub(r"[^A-Z0-9]", "", p.id_document_number.upper())
                ):
                    return True
    return False


def has_gcl_group(declaration: Declaration) -> bool:
    return bool((declaration.answers or {}).get("gclGroupParticipation")) or declaration.entities.filter(Q(is_gcl_group=True)).exists()
