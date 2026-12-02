"""
Regles de gestion du Registre GCL de la propriete reelle (Partie F ; reglement GCL-RPR-2026-01).

- Declarant (representant legal de la MPME) : brouillon avec sauvegarde automatique, pieces, signatures,
  liens de consentement, depot, reponses aux demandes, recours, observations, confirmation annuelle.
- Cellule de verification : confirmation d'absence de lien (Art. 18), recevabilite, demandes (le delai indicatif
  est suspendu « En attente »), grille des signaux, marquage « prete-nom etabli », proposition motivee.
- Responsable du Registre : affectation (conflits d'interets, GCL Group SAS), validation (jamais par l'auteur de la
  proposition), mesures de l'Art. 24 (procedure contradictoire en trois etapes pour les points 3 a 5 : aucune
  suspension, aucun retrait sans elle), transmissions aux autorites, parametrage.
- Comite de recours : decision motivee sur les seuls dossiers en recours.

Le systeme ne prononce aucune mesure automatiquement. Toute action est inscrite au journal chaine.
"""

import datetime
import secrets
from decimal import Decimal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Max, Q
from django.utils import timezone

from applications.services import parse_uuid
from core.crypto import hmac_sha256_hex, sha256_hex
from core.errors import CodedError, ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.request_context import get_context
from ownership_registry import access, controls, defaults, journal, notify, otp, params, pieces, structure
from ownership_registry.models import (
    ATTESTATION_OUTCOMES,
    CONTRADICTORY_MEASURES,
    EDITABLE_STATUSES,
    OPEN_STATUSES,
    AgentProfile,
    AlertSignal,
    AnnualConfirmation,
    Appeal,
    AppealOutcome,
    AppealStatus,
    AuthorityTransmission,
    ConfidentialityEngagement,
    ConflictConfirmation,
    ConsentLink,
    Consultation,
    DataRightsRequest,
    Decision,
    Declaration,
    HabilitationReview,
    InfoRequest,
    Instruction,
    Measure,
    MeasureKind,
    MeasureStep,
    Nature,
    Outcome,
    Parameter,
    Person,
    Piece,
    PieceControl,
    RegistryCompany,
    RequestKind,
    SectorThreshold,
    SignalCheck,
    Signature,
    SignerKind,
    Status,
    StatusChange,
    TextCode,
    TextVersion,
)

MIN_REASON = 5
WAITING = Status.EN_ATTENTE


def now():
    return timezone.now()


def today() -> datetime.date:
    return timezone.localdate()


def date_fr(value) -> str:
    return value.strftime("%d/%m/%Y") if value else "-"


def _reason(value, message: str) -> str:
    text = (value or "").strip()
    if len(text) < MIN_REASON:
        raise ValidationError(message)
    return text[:5000]


def _ip_ua() -> tuple[str, str]:
    ctx = get_context()
    return ((ctx.ip_address or "") if ctx else "", ((ctx.user_agent or "") if ctx else "")[:255])


def add_years(day: datetime.date, years: int) -> datetime.date:
    try:
        return day.replace(year=day.year + years)
    except ValueError:  # 29 fevrier
        return day.replace(year=day.year + years, day=28)


def set_status(declaration: Declaration, to: str, auth: AuthContext | None, note: str = "") -> None:
    StatusChange.objects.create(
        declaration=declaration, from_status=declaration.status, to_status=to, at=now(), by_id=auth.user_id if auth else None, note=note[:2000]
    )
    declaration.status = to
    declaration.save(update_fields=["status", "updated_at"])


def _journal(
    action: str, declaration: Declaration | None = None, auth=None, *, object_type="Declaration", object_id=None, company_id=None, **kw
):
    return journal.record(
        action,
        object_type=object_type,
        object_id=object_id or (declaration.id if declaration else None),
        auth=auth,
        company_id=company_id or (declaration.company_id if declaration else None),
        declaration_id=declaration.id if declaration else None,
        **kw,
    )


def registry_user_ids(role: str) -> list:
    from accounts.models import UserRoleAssignment

    return list(UserRoleAssignment.objects.filter(role=role, user__status="ACTIVE").values_list("user_id", flat=True).distinct())


def notify_internal(role: str, title: str, body: str, metadata: dict | None = None, exclude=()) -> None:
    for uid in registry_user_ids(role):
        if str(uid) not in {str(e) for e in exclude}:
            notify.to_user(uid, "INTERNE", title=title, body=body, metadata=metadata)


# --- Delai indicatif (30 jours ouvres a compter de la recevabilite, hors « En attente ») ---------------------------


def business_days_elapsed(declaration: Declaration, until: datetime.datetime | None = None) -> int | None:
    if not declaration.admissible_at:
        return None
    end = until or declaration.decided_at or now()
    changes = list(declaration.status_changes.order_by("at"))
    waiting: list[tuple[datetime.date, datetime.date]] = []
    start = None
    for c in changes:
        if c.to_status == WAITING and start is None:
            start = timezone.localtime(c.at).date()
        elif c.from_status == WAITING and start is not None:
            waiting.append((start, timezone.localtime(c.at).date()))
            start = None
    if start is not None:
        waiting.append((start, timezone.localtime(end).date() + datetime.timedelta(days=1)))
    day, last, count = timezone.localtime(declaration.admissible_at).date() + datetime.timedelta(days=1), timezone.localtime(end).date(), 0
    while day <= last:
        if day.weekday() < 5 and not any(a <= day < b for a, b in waiting):
            count += 1
        day += datetime.timedelta(days=1)
    return count


# --- Entreprise du declarant ------------------------------------------------------------------------------------------


def _next_file_number() -> str:
    year = today().year
    prefix = f"RPR-{year}-"
    last = RegistryCompany.objects.filter(file_number__startswith=prefix).aggregate(m=Max("file_number"))["m"]
    n = int(last.rsplit("-", 1)[-1]) + 1 if last else 1
    return f"{prefix}{n:05d}"


def _prefill(user) -> dict:
    from accounts.models import CompanyProfile
    from arbitrage.models import EntityKind, EvaluatedEntity

    entity = EvaluatedEntity.objects.filter(owner=user, kind=EntityKind.SME).order_by("created_at").first()
    profile = CompanyProfile.objects.filter(user=user).first()
    data = {"legal_rep_name": user.full_name, "legal_rep_email": user.email, "legal_rep_phone": user.phone or ""}
    if profile:
        data.update(
            {
                "name": profile.name,
                "rccm": profile.rccm or "",
                "tax_number": profile.nif or "",
                "legal_form": profile.legal_form or "",
                "head_office": profile.address or "",
            }
        )
    if entity:
        data.update(
            {
                k: v
                for k, v in {
                    "name": entity.name,
                    "rccm": entity.rccm,
                    "tax_number": entity.nif,
                    "arsp_number": entity.arsp_number,
                    "main_activity": entity.sector,
                }.items()
                if v
            }
        )
    return {"entity": entity, "data": data}


def own_company(auth: AuthContext, *, create: bool = False) -> RegistryCompany | None:
    access.assert_access(auth, access.DECLARE)
    company = RegistryCompany.objects.filter(owner_id=auth.user_id).first()
    if company or not create:
        return company
    from accounts.models import User

    user = User.objects.get(id=auth.user_id)
    pre = _prefill(user)
    for _ in range(5):
        try:
            with transaction.atomic():
                company = RegistryCompany.objects.create(
                    owner=user,
                    entity=pre["entity"],
                    name=pre["data"].get("name") or user.full_name,
                    rccm=pre["data"].get("rccm", ""),
                    file_number=_next_file_number(),
                )
            break
        except IntegrityError:
            company = RegistryCompany.objects.filter(owner_id=auth.user_id).first()
            if company:
                return company
    _journal("company.created", auth=auth, object_type="RegistryCompany", object_id=company.id, company_id=company.id)
    return company


def own_declaration(auth: AuthContext, declaration_id, *, lock: bool = False) -> Declaration:
    access.assert_access(auth, access.DECLARE)
    pk = parse_uuid(declaration_id)
    qs = Declaration.objects.select_related("company")
    if lock:
        qs = qs.select_for_update(of=("self",))
    declaration = qs.filter(id=pk, company__owner_id=auth.user_id).first() if pk else None
    if declaration is None:
        raise NotFoundError("Déclaration introuvable.")
    return declaration


def current_declaration(company: RegistryCompany) -> Declaration | None:
    return company.declarations.filter(is_current=True).first()


def open_declaration(company: RegistryCompany) -> Declaration | None:
    return company.declarations.filter(status__in=OPEN_STATUSES).exclude(status=Status.EN_RECOURS).order_by("-version").first()


def create_declaration(auth: AuthContext, nature: str) -> Declaration:
    with transaction.atomic():
        company = own_company(auth, create=True)
        company = RegistryCompany.objects.select_for_update().get(id=company.id)
        if company.declarations.filter(status__in=[s for s in OPEN_STATUSES if s != Status.EN_RECOURS]).exists():
            raise ConflictError("Une déclaration est déjà en cours pour votre entreprise : complétez-la ou attendez sa décision.")
        current = current_declaration(company)
        if current is None and nature != Nature.INITIALE:
            raise ConflictError("Aucune déclaration n'a encore été décidée : commencez par une déclaration initiale.")
        if current is not None and nature == Nature.INITIALE:
            raise ConflictError("Une déclaration a déjà été décidée : ouvrez une mise à jour ou un renouvellement.")
        last = company.declarations.order_by("-version").first()
        source = current or last
        declaration = Declaration.objects.create(
            company=company,
            version=(last.version + 1) if last else 1,
            nature=nature,
            previous=current,
            company_data=dict(source.company_data) if source else _prefill(company.owner)["data"],
            answers=dict(source.answers) if source else {},
            sector_code=source.sector_code if source else company.sector_code,
            sector_codes=list(source.sector_codes) if source else [],
            created_by_id=auth.user_id,
        )
        StatusChange.objects.create(declaration=declaration, to_status=Status.BROUILLON, at=now(), by_id=auth.user_id)
        if source:
            structure.copy_into(source, declaration)
        else:
            structure.subject_of(declaration)
        _journal("declaration.created", declaration, auth, payload={"nature": nature, "version": declaration.version})
    return declaration


SECTIONS = ("nature", "company", "sector_code", "sector_codes", "answers", "structure", "controls", "flows", "employees", "dividends")


def update_declaration(auth: AuthContext, declaration_id, data: dict) -> Declaration:
    """Sauvegarde automatique : chaque section presente remplace la precedente ; brouillon ou « incomplet » seulement."""
    with transaction.atomic():
        declaration = own_declaration(auth, declaration_id, lock=True)
        if declaration.status not in EDITABLE_STATUSES:
            raise ConflictError("Déclaration déposée : elle n'est plus modifiable.")
        changed = [k for k in SECTIONS if k in data]
        if "nature" in data:
            if (declaration.previous_id is None) != (data["nature"] == Nature.INITIALE):
                raise ValidationError("Nature incompatible avec l'historique de l'entreprise.")
            declaration.nature = data["nature"]
        if "company" in data:
            company = {k: v for k, v in data["company"].items() if v is not None}
            if company.get("rccm"):
                company["rccm"] = controls.normalize_rccm(company["rccm"])
            declaration.company_data = {**declaration.company_data, **company}
            subject = structure.subject_of(declaration)
            if company.get("name") and subject.name != company["name"]:
                subject.name = company["name"][:200]
                subject.save(update_fields=["name"])
        if "sector_code" in data:
            declaration.sector_code = data["sector_code"] or ""
        if "sector_codes" in data:
            declaration.sector_codes = [c for c in data["sector_codes"] if c and c != declaration.sector_code]
        if "answers" in data:
            declaration.answers = {**declaration.answers, **data["answers"]}
        declaration.save()
        if "structure" in data:
            structure.save_structure(declaration, data["structure"])
        if "controls" in data:
            structure.save_controls(declaration, data["controls"])
        if "flows" in data:
            structure.save_flows(declaration, data["flows"])
        if "employees" in data:
            structure.save_employees(declaration, data["employees"])
        if "dividends" in data:
            structure.save_dividends(declaration, data["dividends"])
        _journal("declaration.saved", declaration, auth, payload={"sections": changed})
    return declaration


# --- Pieces ---------------------------------------------------------------------------------------------------------


def add_piece(auth: AuthContext, declaration_id, upload, kind: str, *, person_id=None, entity_id=None, fiscal_year=None) -> Piece:
    if kind not in defaults.PIECE_LABELS:
        raise ValidationError("Type de pièce inconnu (Annexe 2).")
    data = upload.read()
    with transaction.atomic():
        declaration = own_declaration(auth, declaration_id, lock=True)
        if declaration.status not in (*EDITABLE_STATUSES, Status.EN_ATTENTE):
            raise ConflictError("Les pièces ne peuvent être ajoutées qu'au brouillon ou en réponse à une demande de la Cellule.")
        person = declaration.persons.filter(id=parse_uuid(person_id)).first() if person_id else None
        entity = declaration.entities.filter(id=parse_uuid(entity_id)).first() if entity_id else None
        if person_id and person is None or entity_id and entity is None:
            raise ValidationError("Personne ou société inconnue de la déclaration.")
        if kind == "PIECE_IDENTITE" and person is None:
            raise ValidationError("Indiquez la personne à laquelle se rapporte la pièce d'identité.")
        meta = pieces.store(data, upload.name or "piece", kind, str(declaration.company_id))
        piece = Piece.objects.create(
            declaration=declaration,
            kind=kind,
            person=person,
            entity=entity,
            fiscal_year=fiscal_year,
            original_name=(upload.name or "piece")[:255],
            uploaded_by_id=auth.user_id,
            **meta,
        )
        _journal(
            "piece.uploaded",
            declaration,
            auth,
            object_type="Piece",
            object_id=piece.id,
            payload={"kind": kind, "sha256": piece.checksum_sha256, "scope": piece.key_scope},
        )
    return piece


def delete_piece(auth: AuthContext, piece_id) -> None:
    with transaction.atomic():
        piece = (
            Piece.objects.select_related("declaration__company")
            .filter(id=parse_uuid(piece_id), declaration__company__owner_id=auth.user_id)
            .first()
        )
        access.assert_access(auth, access.DECLARE)
        if piece is None:
            raise NotFoundError("Pièce introuvable.")
        if piece.declaration.status not in EDITABLE_STATUSES:
            raise ConflictError("Pièce déposée : elle ne peut plus être retirée.")
        bucket, key = piece.bucket, piece.storage_key
        _journal("piece.deleted", piece.declaration, auth, object_type="Piece", object_id=piece.id, payload={"kind": piece.kind})
        piece.delete()
        transaction.on_commit(lambda: pieces.destroy(bucket, key))


def piece_content(auth: AuthContext, piece_id) -> tuple[Piece, bytes]:
    """Lecture d'une piece : declarant (son dossier) ou role interne habilite ; jamais un donneur d'ordres. Journalisee."""
    piece = Piece.objects.select_related("declaration__company").filter(id=parse_uuid(piece_id), destroyed_at__isnull=True).first()
    if piece is None:
        raise NotFoundError("Pièce introuvable.")
    if access.has(auth, access.DECLARE) and str(piece.declaration.company.owner_id) == str(auth.user_id):
        access.assert_access(auth, access.DECLARE)
    else:
        access.internal_declaration(auth, piece.declaration_id)
    _journal("piece.read", piece.declaration, auth, object_type="Piece", object_id=piece.id, payload={"kind": piece.kind})
    return piece, pieces.read(piece.bucket, piece.storage_key, piece.key_scope)


# --- Signatures ----------------------------------------------------------------------------------------------------


def _user(auth):
    from accounts.models import User

    return User.objects.get(id=auth.user_id)


def _legal_rep_phone(company_data: dict | None) -> str | None:
    """Telephone du representant legal declare en section A, normalise en E.164 ; None s'il manque ou est invalide.

    Reglement GCL-RPR-2026-01 : le declarant est « le representant legal de l'entreprise qui signe la declaration »
    (Art. 3) ; l'Annexe 1, section A, exige son « nom, fonction, telephone, courriel » et la section I est signee par
    le « representant legal de l'entreprise identifiee en section A ». Aucune disposition ne permet de signer avec un
    autre numero : pas de repli sur le telephone du compte (qui peut etre celui d'un collaborateur).
    """
    from kyu.validation import normalize_phone

    return normalize_phone(str((company_data or {}).get("legal_rep_phone") or ""))


def _signature_destination(auth: AuthContext, channel: str, company_data: dict | None, missing_hint: str) -> str:
    """SMS : telephone du representant legal (section A) ; courriel : adresse du compte (verifiee a l'inscription)."""
    if channel != "SMS":
        return _user(auth).email
    phone = _legal_rep_phone(company_data)
    if not phone:
        raise CodedError(
            409,
            "SIGNATORY_PHONE_MISSING",
            "Aucun numéro de téléphone valable n'est déclaré pour le représentant légal (section A). "
            f"Choisissez la réception du code par courriel ou {missing_hint}.",
        )
    return phone


def request_declarant_code(auth: AuthContext, declaration_id, channel: str) -> dict:
    declaration = own_declaration(auth, declaration_id)
    if declaration.status not in EDITABLE_STATUSES:
        raise ConflictError("Déclaration déjà déposée.")
    state = controls.evaluate(declaration)
    if not state["ready_to_sign"]:
        raise CodedError(
            409, "NOT_READY_TO_SIGN", "Corrigez d'abord les points bloquants des étapes 1 à 8.", details={"issues": state["issues"]}
        )
    # Code SMS envoye au telephone du representant legal declare en section A (Art. 3 ; Annexe 1, sections A et I).
    destination = _signature_destination(
        auth, channel, declaration.company_data, "complétez le téléphone du représentant légal à l'étape 2 (section A)"
    )
    return otp.send(f"decl:{declaration.id}:{auth.user_id}", channel, destination)


def sign_declaration(auth: AuthContext, declaration_id, code: str, text_id) -> Signature:
    with transaction.atomic():
        declaration = own_declaration(auth, declaration_id, lock=True)
        if declaration.status not in EDITABLE_STATUSES:
            raise ConflictError("Déclaration déjà déposée.")
        text = params.active_text(TextCode.DECLARATION)
        if str(text.id) != str(text_id):
            raise ConflictError("Le texte de la déclaration a changé : relisez la version affichée avant de signer.")
        channel = otp.verify(f"decl:{declaration.id}:{auth.user_id}", code)
        user = _user(auth)
        ip, ua = _ip_ua()
        signature = Signature.objects.create(
            declaration=declaration,
            signer_kind=SignerKind.DECLARANT,
            user=user,
            signer_name=user.full_name,
            text=text,
            text_hash=sha256_hex(text.body),
            document_hash=structure.document_hash(declaration),
            channel=channel,
            signed_at=now(),
            ip_address=ip,
            user_agent=ua,
        )
        declaration.signatory = user
        declaration.save(update_fields=["signatory", "updated_at"])
        _journal(
            "declaration.signed",
            declaration,
            auth,
            object_type="Signature",
            object_id=signature.id,
            payload={"documentHash": signature.document_hash, "text": text.version, "channel": channel},
        )
    return signature


def _consent_url(raw: str) -> str:
    return f"{settings.APP_URL.rstrip('/')}/consentement/{raw}"


def send_consent_links(auth: AuthContext, declaration_id, person_id=None) -> list[dict]:
    """Liens a usage unique vers les beneficiaires effectifs dont la fiche est complete et le consentement non signe."""
    with transaction.atomic():
        declaration = own_declaration(auth, declaration_id, lock=True)
        if declaration.status not in EDITABLE_STATUSES:
            raise ConflictError("Déclaration déjà déposée.")
        state = controls.evaluate(declaration)
        targets = [c for c in state["consents"] if not c["signed"] and (person_id is None or c["person_id"] == str(person_id))]
        complete = {m["person_id"] for m in state["mandatory_persons"] if m["complete"]}
        sent = []
        ttl = params.integer("consent_link_days")
        for c in targets:
            if c["person_id"] not in complete:
                sent.append({"person_id": c["person_id"], "name": c["name"], "sent": False, "reason": "Fiche incomplète"})
                continue
            person = Person.objects.get(id=c["person_id"])
            ConsentLink.objects.filter(person=person, used_at__isnull=True, revoked_at__isnull=True).update(revoked_at=now())
            raw = secrets.token_urlsafe(32)
            channel = "EMAIL" if person.email else "SMS"
            link = ConsentLink.objects.create(
                declaration=declaration,
                person=person,
                token_hash=sha256_hex(raw),
                channel=channel,
                expires_at=now() + datetime.timedelta(days=ttl),
            )
            notify.to_external(
                email=person.email,
                phone=person.phone,
                code="CONSENTEMENT",
                company=declaration.company_data.get("name") or declaration.company.name,
                expires=date_fr(timezone.localtime(link.expires_at).date()),
                link=_consent_url(raw),
            )
            row = {"person_id": c["person_id"], "name": c["name"], "sent": True, "channel": channel}
            if settings.SMS_DEMO_ECHO:
                row["demo_link"] = _consent_url(raw)
            sent.append(row)
            _journal(
                "consent.link_sent",
                declaration,
                auth,
                object_type="ConsentLink",
                object_id=link.id,
                payload={"personId": c["person_id"], "channel": channel},
            )
    return sent


def consent_link(raw_token: str, *, lock: bool = False) -> ConsentLink:
    access.assert_enabled()
    qs = ConsentLink.objects.select_related("person", "declaration__company")
    if lock:
        qs = qs.select_for_update(of=("self",))
    link = qs.filter(token_hash=sha256_hex(raw_token or "")).first()
    if link is None or link.revoked_at or link.expires_at <= now():
        raise CodedError(404, "CONSENT_LINK_INVALID", "Ce lien n'est plus valable. Demandez à l'entreprise de vous en envoyer un nouveau.")
    if link.used_at:
        raise CodedError(410, "CONSENT_LINK_USED", "Ce lien a déjà été utilisé : votre consentement est enregistré.")
    return link


def consent_view(raw_token: str) -> dict:
    link = consent_link(raw_token)
    person, declaration = link.person, link.declaration
    text = params.active_text(TextCode.CONSENTEMENT)
    s = structure.to_engine(declaration)
    try:
        from ownership_registry import engine

        row = engine.participations(s).get(str(person.id))
    except Exception:
        row = None
    return {
        "company": declaration.company_data.get("name") or declaration.company.name,
        "person": structure.person_dict(person, contact=False),
        "participation": {"capital": str(row["capital"].quantize(Decimal("0.01"))), "votes": str(row["votes"].quantize(Decimal("0.01")))}
        if row
        else None,
        "text": {"id": str(text.id), "version": text.version, "body": text.body},
        "channels": [c for c, v in (("EMAIL", person.email), ("SMS", person.phone)) if v],
        "expires_at": link.expires_at.isoformat(),
        "private_tool_note": defaults.PRIVATE_TOOL_NOTE,
    }


def consent_code(raw_token: str, channel: str) -> dict:
    link = consent_link(raw_token)
    person = link.person
    return otp.send(f"consent:{link.id}", channel, person.phone if channel == "SMS" else person.email)


def consent_sign(raw_token: str, code: str, text_id) -> Signature:
    with transaction.atomic():
        link = consent_link(raw_token, lock=True)
        text = params.active_text(TextCode.CONSENTEMENT)
        if str(text.id) != str(text_id):
            raise ConflictError("Le texte du consentement a changé : relisez la version affichée.")
        channel = otp.verify(f"consent:{link.id}", code)
        person = link.person
        ip, ua = _ip_ua()
        signature = Signature.objects.create(
            declaration=link.declaration,
            signer_kind=SignerKind.BENEFICIAIRE,
            person=person,
            signer_name=person.full_name,
            text=text,
            text_hash=sha256_hex(text.body),
            document_hash=structure.person_hash(person, text.body),
            channel=channel,
            signed_at=now(),
            ip_address=ip,
            user_agent=ua,
        )
        link.used_at = now()
        link.save(update_fields=["used_at"])
        _journal(
            "consent.signed",
            link.declaration,
            None,
            object_type="Signature",
            object_id=signature.id,
            payload={"personId": str(person.id), "channel": channel},
        )
        notify.to_user(
            link.declaration.company.owner_id,
            "INTERNE",
            title="Consentement signé",
            body=f"{person.full_name} a signé son consentement pour la déclaration n° {link.declaration.company.file_number}.",
            metadata={"declarationId": str(link.declaration_id)},
        )
    return signature


def consent_rights_request(raw_token: str, kind: str, message: str) -> DataRightsRequest:
    link = consent_link(raw_token)
    if kind not in ("ACCES", "RECTIFICATION", "OPPOSITION"):
        raise ValidationError("Demande inconnue.")
    message = _reason(message, "Décrivez votre demande.")
    with transaction.atomic():
        request = DataRightsRequest.objects.create(company=link.declaration.company, person=link.person, kind=kind, message=message)
        _journal("data_rights.requested", link.declaration, None, object_type="DataRightsRequest", object_id=request.id, payload={"kind": kind})
        notify.to_address(
            settings.OWNERSHIP_REGISTRY_DPO_EMAIL,
            f"Demande d'{kind.lower()} : Registre GCL de la propriété réelle",
            f"Demande n° {request.id} ({kind}) reçue pour le dossier {link.declaration.company.file_number}.\n\n{message}",
        )
        notify.to_user(
            link.declaration.company.owner_id,
            "INTERNE",
            title="Demande d'un bénéficiaire effectif",
            body=f"{link.person.full_name} a formulé une demande de {kind.lower()} sur les informations le concernant. Vérifiez la fiche avant de redemander son consentement.",  # noqa: E501
        )
    return request


# --- Depot ----------------------------------------------------------------------------------------------------------


def deposit(auth: AuthContext, declaration_id) -> Declaration:
    with transaction.atomic():
        declaration = own_declaration(auth, declaration_id, lock=True)
        if declaration.status not in EDITABLE_STATUSES:
            raise ConflictError("Cette déclaration est déjà déposée.")
        state = controls.evaluate(declaration)
        if not state["can_deposit"]:
            raise CodedError(409, "DEPOSIT_BLOCKED", "Dépôt impossible : des contrôles restent bloquants.", details={"issues": state["issues"]})
        _freeze(declaration, state["computation"])
        declaration.content_hash = state["document_hash"]
        declaration.submitted_at = now()
        declaration.missing_items = []
        declaration.save()
        set_status(declaration, Status.DEPOSEE, auth)
        refresh_signals(declaration, state)
        _journal("declaration.deposited", declaration, auth, payload={"contentHash": declaration.content_hash, "version": declaration.version})
        notify.to_user(
            declaration.company.owner_id,
            "DEPOT",
            file_number=declaration.company.file_number,
            version=declaration.version,
            date=date_fr(today()),
            metadata={"declarationId": str(declaration.id)},
        )
        notify_internal(
            "REGISTRY_MANAGER",
            "Nouveau dossier déposé",
            f"Le dossier {declaration.company.file_number} (version {declaration.version}) est déposé : affectez-le à un agent de la Cellule.",
            {"declarationId": str(declaration.id)},
        )
    return declaration


def _freeze(declaration: Declaration, comp: dict) -> None:
    declaration.computation = comp
    if comp.get("ok"):
        declaration.indicator1 = Decimal(comp["indicator1"]["value"])
        declaration.indicator2_pcr = Decimal(comp["pcr"]["value"])
        declaration.indicator3_workers = Decimal(comp["workers"]["value"])


def recompute(declaration: Declaration) -> dict:
    comp = controls.computation(declaration)
    _freeze(declaration, comp)
    declaration.save(update_fields=["computation", "indicator1", "indicator2_pcr", "indicator3_workers", "updated_at"])
    return comp


def refresh_signals(declaration: Declaration, state: dict | None = None) -> None:
    """Signaux calcules : coches et proposes a l'agent (avec le motif de declenchement)."""
    state = state or controls.evaluate(declaration)
    detected = state.get("signals", {})
    for signal in AlertSignal.objects.filter(active=True):
        check, created = SignalCheck.objects.get_or_create(declaration=declaration, signal=signal)
        if signal.code in detected:
            if not check.auto_detected:
                check.checked = True
            check.auto_detected, check.auto_detail = True, detected[signal.code]
        else:
            check.auto_detected, check.auto_detail = False, ""
        check.save()


def reply_request(auth: AuthContext, declaration_id, request_id, answer: str) -> InfoRequest:
    with transaction.atomic():
        declaration = own_declaration(auth, declaration_id, lock=True)
        req = declaration.requests.filter(id=parse_uuid(request_id), answered_at__isnull=True).first()
        if req is None:
            raise NotFoundError("Demande introuvable ou déjà traitée.")
        req.answer = _reason(answer, "Rédigez votre réponse (5 caractères au moins).")
        req.answered_at = now()
        req.save(update_fields=["answer", "answered_at"])
        _journal("request.answered", declaration, auth, object_type="InfoRequest", object_id=req.id)
        if declaration.assigned_agent_id:
            notify.to_user(
                declaration.assigned_agent_id,
                "INTERNE",
                title="Réponse de l'entreprise",
                body=f"L'entreprise a répondu à votre demande sur le dossier {declaration.company.file_number}.",
                metadata={"declarationId": str(declaration.id)},
            )
    return req


# --- Instruction (Cellule) --------------------------------------------------------------------------------------------


def confirm_no_conflict(auth: AuthContext, declaration_id) -> ConflictConfirmation:
    with transaction.atomic():
        declaration = access.internal_declaration(auth, declaration_id, require_confirmation=False)
        profile = AgentProfile.objects.filter(user_id=auth.user_id).first()
        if profile and controls.companies_with_link(profile.declared_links, declaration):
            _journal("conflict.declared_link", declaration, auth)
            raise CodedError(
                409,
                "CONFLICT_OF_INTEREST",
                "Vous avez déclaré un lien avec cette entreprise ou l'un de ses bénéficiaires effectifs : vous ne pouvez pas ouvrir ce dossier.",
            )
        confirmation, created = ConflictConfirmation.objects.get_or_create(declaration=declaration, user_id=auth.user_id)
        _journal("conflict.no_link_confirmed", declaration, auth, object_type="ConflictConfirmation", object_id=confirmation.id)
    return confirmation


def log_opened(auth: AuthContext, declaration: Declaration) -> None:
    _journal("declaration.opened", declaration, auth)


def _check_assignable(declaration: Declaration, agent) -> None:
    from accounts.models import UserRoleAssignment

    if not UserRoleAssignment.objects.filter(user=agent, role="REGISTRY_AGENT").exists():
        raise ValidationError("Le compte choisi n'est pas un agent de la Cellule de vérification.")
    if not agent.mfa_enabled:
        raise ConflictError("Cet agent n'a pas activé la double authentification.")
    profile = AgentProfile.objects.filter(user=agent).first()
    if profile and controls.companies_with_link(profile.declared_links, declaration):
        raise CodedError(
            409,
            "CONFLICT_OF_INTEREST",
            "Affectation bloquée : cet agent a déclaré un lien avec l'entreprise ou l'un de ses bénéficiaires effectifs (Art. 18).",
        )
    if controls.has_gcl_group(declaration) and not (profile and profile.independent_of_investments):
        raise CodedError(
            409,
            "GCL_GROUP_INDEPENDENCE",
            "Participation de GCL Group SAS déclarée : le dossier ne peut être affecté qu'à un agent marqué « sans lien avec les investissements » (Art. 18).",  # noqa: E501
        )


def assign(auth: AuthContext, declaration_id, agent_id) -> Declaration:
    from accounts.models import User

    access.assert_access(auth, access.MANAGE)
    with transaction.atomic():
        declaration = access.internal_declaration(auth, declaration_id, require_confirmation=False, lock=True)
        if declaration.status in (Status.DECISION_NOTIFIEE,):
            raise ConflictError("Dossier décidé : il n'y a plus rien à instruire.")
        agent = User.objects.filter(id=parse_uuid(agent_id)).first()
        if agent is None:
            raise NotFoundError("Agent introuvable.")
        _check_assignable(declaration, agent)
        declaration.assigned_agent = agent
        declaration.save(update_fields=["assigned_agent", "updated_at"])
        Instruction.objects.get_or_create(declaration=declaration)
        _journal("declaration.assigned", declaration, auth, payload={"agentId": str(agent.id)})
        notify.to_user(
            agent.id,
            "INTERNE",
            title="Dossier affecté",
            body=f"Le dossier {declaration.company.file_number} vous est affecté.",
            metadata={"declarationId": str(declaration.id)},
        )
    return declaration


def _instructing(auth: AuthContext, declaration_id, statuses: tuple) -> Declaration:
    declaration = access.internal_declaration(auth, declaration_id, lock=True)
    if not access.is_manager(auth) and str(declaration.assigned_agent_id) != str(auth.user_id):
        raise ForbiddenError("Seul l'agent affecté instruit ce dossier.")
    if not access.has(auth, access.INSTRUCT):
        raise ForbiddenError("Action réservée à la Cellule de vérification.")
    if declaration.status not in statuses:
        raise ConflictError(f"Action impossible au statut « {Status(declaration.status).label} ».")
    return declaration


def admissibility(auth: AuthContext, declaration_id, decision: str, missing: list) -> Declaration:
    with transaction.atomic():
        declaration = _instructing(auth, declaration_id, (Status.DEPOSEE,))
        if decision == "RECEVABLE":
            declaration.admissible_at = now()
            declaration.save(update_fields=["admissible_at", "updated_at"])
            set_status(declaration, Status.EN_INSTRUCTION, auth, "Recevable")
        else:
            items = [m.strip() for m in missing if m and m.strip()]
            if not items:
                raise ValidationError("Indiquez la liste des manques.")
            declaration.missing_items = items
            declaration.save(update_fields=["missing_items", "updated_at"])
            set_status(declaration, Status.INCOMPLETE, auth, "Incomplet")
            notify.to_user(
                declaration.company.owner_id,
                "INCOMPLET",
                file_number=declaration.company.file_number,
                items="\n".join(f"- {i}" for i in items),
                metadata={"declarationId": str(declaration.id)},
            )
        _journal("declaration.admissibility", declaration, auth, payload={"decision": decision, "missing": len(missing or [])})
    return declaration


def request_info(auth: AuthContext, declaration_id, kind: str, message: str, due_date) -> InfoRequest:
    with transaction.atomic():
        declaration = _instructing(auth, declaration_id, (Status.EN_INSTRUCTION, Status.EN_ATTENTE))
        req = InfoRequest.objects.create(
            declaration=declaration, kind=kind, message=_reason(message, "Précisez la demande."), due_date=due_date, created_by_id=auth.user_id
        )
        if kind != RequestKind.ENTRETIEN and declaration.status == Status.EN_INSTRUCTION:
            set_status(declaration, Status.EN_ATTENTE, auth, "Pièces ou explications demandées")
        notify.to_user(
            declaration.company.owner_id,
            "ENTRETIEN" if kind == RequestKind.ENTRETIEN else "DEMANDE",
            file_number=declaration.company.file_number,
            company=declaration.company.name,
            message=req.message,
            due=date_fr(due_date),
            metadata={"declarationId": str(declaration.id)},
        )
        _journal("request.created", declaration, auth, object_type="InfoRequest", object_id=req.id, payload={"kind": kind})
    return req


def resume(auth: AuthContext, declaration_id) -> Declaration:
    with transaction.atomic():
        declaration = _instructing(auth, declaration_id, (Status.EN_ATTENTE,))
        set_status(declaration, Status.EN_INSTRUCTION, auth, "Reprise de l'instruction")
        _journal("declaration.resumed", declaration, auth)
    return declaration


def update_instruction(auth: AuthContext, declaration_id, data: dict) -> Instruction:
    with transaction.atomic():
        declaration = _instructing(auth, declaration_id, (Status.EN_INSTRUCTION, Status.EN_ATTENTE))
        instruction, _ = Instruction.objects.get_or_create(declaration=declaration)
        for key in ("interview_report", "visit_report", "documentary_review", "cross_checks"):
            if key in data:
                setattr(instruction, key, (data[key] or "")[:20000])
        instruction.save()
        _journal("instruction.updated", declaration, auth, payload={"fields": [k for k in data]})
    return instruction


def update_signals(auth: AuthContext, declaration_id, checks: list) -> list:
    with transaction.atomic():
        declaration = _instructing(auth, declaration_id, (Status.EN_INSTRUCTION, Status.EN_ATTENTE))
        refresh_signals(declaration) if not declaration.signal_checks.exists() else None
        for row in checks:
            check = declaration.signal_checks.select_related("signal").filter(signal_id=row["code"]).first()
            if check is None:
                raise ValidationError("Signal inconnu de la grille.")
            checked = bool(row.get("checked"))
            appreciation = (row.get("appreciation") or "").strip()
            if check.auto_detected and not checked and len(appreciation) < MIN_REASON:
                raise ValidationError(f"Signal calculé « {check.signal.label} » : motivez dans l'appréciation pourquoi vous le décochez.")
            check.checked = checked
            check.company_explanation = (row.get("company_explanation") or "")[:10000]
            check.appreciation = appreciation[:10000]
            check.updated_by_id = auth.user_id
            check.save()
        _journal("signals.updated", declaration, auth, payload={"codes": [r["code"] for r in checks]})
    return list(declaration.signal_checks.all())


def mark_nominee(auth: AuthContext, declaration_id, person_id, established: bool, motivation: str) -> dict:
    with transaction.atomic():
        declaration = _instructing(auth, declaration_id, (Status.EN_INSTRUCTION, Status.EN_ATTENTE))
        person = declaration.persons.filter(id=parse_uuid(person_id)).first()
        if person is None:
            raise NotFoundError("Personne introuvable.")
        person.nominee_established = bool(established)
        person.nominee_motivation = _reason(motivation, "Motivez le marquage (entretien, pièces).")
        person.nominee_marked_by_id = auth.user_id
        person.nominee_marked_at = now()
        person.save()
        comp = recompute(declaration)
        _journal(
            "person.nominee_marked", declaration, auth, object_type="Person", object_id=person.id, payload={"established": bool(established)}
        )
    return comp


def set_piece_control(auth: AuthContext, piece_id, status: str, note: str) -> Piece:
    piece = Piece.objects.filter(id=parse_uuid(piece_id)).first()
    if piece is None:
        raise NotFoundError("Pièce introuvable.")
    with transaction.atomic():
        _instructing(auth, piece.declaration_id, (Status.EN_INSTRUCTION, Status.EN_ATTENTE))
        piece.control_status, piece.control_note = status, (note or "")[:3000]
        piece.save(update_fields=["control_status", "control_note"])
        _journal("piece.controlled", piece.declaration, auth, object_type="Piece", object_id=piece.id, payload={"status": status})
    return piece


def set_sector(auth: AuthContext, declaration_id, code: str, reason: str) -> dict:
    """Secteur retenu par la Cellule au regard de l'activite inscrite au RCCM, sauf justification contraire (Art. 16)."""
    with transaction.atomic():
        declaration = _instructing(auth, declaration_id, (Status.EN_INSTRUCTION, Status.EN_ATTENTE))
        if code and params.threshold_for(code) is None:
            raise ValidationError("Secteur inconnu de la table des seuils.")
        declaration.sector_override_code = code or ""
        declaration.sector_override_reason = _reason(reason, "Motivez le choix du secteur.") if code else ""
        declaration.save(update_fields=["sector_override_code", "sector_override_reason", "updated_at"])
        comp = recompute(declaration)
        _journal("declaration.sector_set", declaration, auth, payload={"code": code})
    return comp


def unappreciated_signals(declaration: Declaration) -> list:
    return [c.signal.label for c in declaration.signal_checks.select_related("signal") if c.checked and not c.appreciation.strip()]


def propose(auth: AuthContext, declaration_id, outcome: str, motivation: str, reserve_text: str = "", reserve_deadline=None) -> Instruction:
    with transaction.atomic():
        declaration = _instructing(auth, declaration_id, (Status.EN_INSTRUCTION,))
        if outcome not in PROPOSABLE_OUTCOMES_VALUES:
            raise ValidationError("Proposition inconnue.")
        motivation = _reason(motivation, "Motivez la proposition de décision.")
        if declaration.pieces.filter(control_status=PieceControl.A_CONTROLER, destroyed_at__isnull=True).exists():
            raise ConflictError("Contrôle documentaire inachevé : statuez sur chaque pièce avant de proposer une décision.")
        if outcome == Outcome.VERIFIEE:
            pending = unappreciated_signals(declaration)
            if pending:
                raise CodedError(
                    409,
                    "SIGNALS_UNAPPRECIATED",
                    "Décision « Vérifiée » impossible : signal coché sans appréciation : " + " ; ".join(pending),
                    details={"signals": pending},
                )
            if declaration.pieces.filter(control_status=PieceControl.NON_CONFORME, destroyed_at__isnull=True).exists():
                raise ConflictError("Décision « Vérifiée » impossible : une pièce est non conforme.")
        if outcome == Outcome.VERIFIEE_RESERVES and (len((reserve_text or "").strip()) < MIN_REASON or not reserve_deadline):
            raise ValidationError("« Vérifiée avec réserves » : précisez le point à régulariser et le délai fixé (Art. 17).")
        instruction, _ = Instruction.objects.get_or_create(declaration=declaration)
        instruction.proposal = outcome
        instruction.proposal_motivation = motivation
        instruction.proposal_reserve_deadline = reserve_deadline
        instruction.proposed_by_id = auth.user_id
        instruction.proposed_at = now()
        instruction.save()
        declaration.reserve_text = (reserve_text or "").strip()[:3000] if outcome == Outcome.VERIFIEE_RESERVES else ""
        declaration.save(update_fields=["reserve_text", "updated_at"])
        recompute(declaration)
        set_status(declaration, Status.PROPOSITION, auth, Outcome(outcome).label)
        _journal("declaration.proposed", declaration, auth, payload={"outcome": outcome})
        notify_internal(
            "REGISTRY_MANAGER",
            "Décision à valider",
            f"Proposition « {Outcome(outcome).label} » sur le dossier {declaration.company.file_number}.",
            {"declarationId": str(declaration.id)},
            exclude=[auth.user_id],
        )
    return instruction


PROPOSABLE_OUTCOMES_VALUES = [str(o) for o in (Outcome.VERIFIEE, Outcome.VERIFIEE_RESERVES, Outcome.NON_VERIFIEE, Outcome.REJETEE)]


def _apply_outcome(
    declaration: Declaration, outcome: str, auth, *, motivation: str, source: str, reserve_deadline=None, proposed_by=None
) -> Decision:
    decision = Decision.objects.create(
        declaration=declaration,
        outcome=outcome,
        motivation=motivation,
        reserve_deadline=reserve_deadline,
        proposed_by_id=proposed_by,
        validated_by_id=auth.user_id if auth else None,
        source=source,
    )
    declaration.outcome = outcome
    declaration.reserve_deadline = reserve_deadline
    declaration.decided_at = declaration.decided_at or decision.created_at
    declaration.notified_at = decision.created_at
    company = declaration.company
    # La derniere version decidee fait foi, quelle que soit son issue (une mise a jour non verifiee bloque l'Attestation).
    Declaration.objects.filter(company=company, is_current=True).exclude(id=declaration.id).update(is_current=False)
    declaration.is_current = True
    declaration.save()
    if declaration.is_current:
        company.sector_code = declaration.sector_override_code or declaration.sector_code
        company.rccm = declaration.company_data.get("rccm") or company.rccm
        company.name = declaration.company_data.get("name") or company.name
        if source == "CELLULE" and outcome in ATTESTATION_OUTCOMES:
            base = timezone.localtime(decision.created_at).date()
            company.next_annual_confirmation = add_years(base, 1)
            company.renewal_due = attestation_valid_until(company) or add_years(base, params.integer("attestation_validity_years"))
            company.late_flagged_at = None
        company.save()
    return decision


def attestation_valid_until(company: RegistryCompany):
    from documents import official
    from documents.models import OfficialDocument, OfficialDocumentKind

    doc = OfficialDocument.objects.filter(kind=OfficialDocumentKind.ATTESTATION_GCL, holder_id=company.owner_id).order_by("-issued_at").first()
    return doc.valid_until if doc and official.status_of(doc) == "VALID" else None


def validate(auth: AuthContext, declaration_id, approve: bool, motivation: str) -> Declaration:
    access.assert_access(auth, access.MANAGE)
    with transaction.atomic():
        declaration = access.internal_declaration(auth, declaration_id, lock=True)
        if declaration.status != Status.PROPOSITION:
            raise ConflictError("Aucune proposition de décision à valider.")
        instruction = declaration.instruction
        if str(instruction.proposed_by_id) == str(auth.user_id):
            raise CodedError(409, "SEPARATION_DES_TACHES", "Séparation des fonctions : vous ne pouvez pas valider votre propre proposition.")
        motivation = _reason(motivation, "Motivez la validation ou le renvoi.")
        if not approve:
            set_status(declaration, Status.EN_INSTRUCTION, auth, "Renvoyé à l'instruction : " + motivation)
            _journal("declaration.returned", declaration, auth)
            if declaration.assigned_agent_id:
                notify.to_user(
                    declaration.assigned_agent_id,
                    "INTERNE",
                    title="Proposition renvoyée",
                    body=f"Dossier {declaration.company.file_number} : {motivation}",
                )
            return declaration
        outcome = instruction.proposal
        if outcome == Outcome.VERIFIEE and unappreciated_signals(declaration):
            raise CodedError(409, "SIGNALS_UNAPPRECIATED", "Décision « Vérifiée » impossible : un signal coché reste sans appréciation.")
        recompute(declaration)
        _apply_outcome(
            declaration,
            outcome,
            auth,
            motivation=instruction.proposal_motivation + ("\n" + motivation if motivation else ""),
            source="CELLULE",
            reserve_deadline=instruction.proposal_reserve_deadline,
            proposed_by=instruction.proposed_by_id,
        )
        set_status(declaration, Status.DECISION_NOTIFIEE, auth, Outcome(outcome).label)
        if outcome in ATTESTATION_OUTCOMES:
            sync_arbitrage_owners(declaration)
        _journal(
            "declaration.decided",
            declaration,
            auth,
            payload={"outcome": outcome, "indicator1": str(declaration.indicator1), "pcr": str(declaration.indicator2_pcr)},
        )
        reserve = ""
        if outcome == Outcome.VERIFIEE_RESERVES:
            reserve = f"\nRéserve à régulariser avant le {date_fr(declaration.reserve_deadline)} : {declaration.reserve_text}"
        notify.to_user(
            declaration.company.owner_id,
            "DECISION",
            file_number=declaration.company.file_number,
            version=declaration.version,
            outcome=Outcome(outcome).label,
            motivation=instruction.proposal_motivation,
            reserve=reserve,
            metadata={"declarationId": str(declaration.id)},
        )
    return declaration


def sync_arbitrage_owners(declaration: Declaration) -> None:
    """
    Integration avec le moteur d'arbitrage : les beneficiaires effectifs verifies du Registre deviennent la liste
    des beneficiaires de l'entite du Parcours MPME (IIAC AC1.1), avec leur participation effective et la date de
    verification. La saisie libre de l'entite est remplacee par la version verifiee (une seule source).
    """
    entity = declaration.company.entity
    if entity is None:
        return
    from arbitrage.models import BeneficialOwner

    comp = declaration.computation or {}
    if not comp.get("ok"):
        return
    rows = [r for r in comp.get("pcr_detail", []) if not r.get("nominee")]
    persons = {str(p.id): p for p in declaration.persons.all()}
    BeneficialOwner.objects.filter(entity=entity).delete()
    for row in rows:
        person = persons.get(row["person_id"])
        if person is None:
            continue
        BeneficialOwner.objects.create(
            entity=entity,
            full_name=person.full_name[:200],
            nationality="RD Congo" if person.is_congolese else ", ".join(person.nationalities)[:80],
            share_percent=Decimal(row["total"]).quantize(Decimal("0.01")),
            is_pep=bool(person.is_pep),
            verified_at=declaration.decided_at,
        )


# --- Recours (Art. 25) ------------------------------------------------------------------------------------------------


def file_appeal(auth: AuthContext, declaration_id, grounds: str, measure_id=None) -> Appeal:
    with transaction.atomic():
        declaration = own_declaration(auth, declaration_id, lock=True)
        days = params.integer("appeal_days")
        measure = None
        if measure_id:
            measure = Measure.objects.filter(id=parse_uuid(measure_id), company=declaration.company, step=MeasureStep.DECIDEE).first()
            if measure is None:
                raise NotFoundError("Mesure introuvable.")
            reference = measure.decided_at
        else:
            if declaration.status != Status.DECISION_NOTIFIEE:
                raise ConflictError("Seule une décision notifiée peut faire l'objet d'un recours.")
            reference = declaration.notified_at
        if reference is None or timezone.localtime(reference).date() + datetime.timedelta(days=days) < today():
            raise ConflictError(f"Le délai de recours de {days} jours suivant la notification est expiré (Art. 25).")
        if declaration.appeals.filter(status=AppealStatus.DEPOSE).exists():
            raise ConflictError("Un recours est déjà en cours sur ce dossier.")
        appeal = Appeal.objects.create(
            declaration=declaration, measure=measure, grounds=_reason(grounds, "Exposez les motifs du recours."), filed_by_id=auth.user_id
        )
        if measure is None:
            set_status(declaration, Status.EN_RECOURS, auth)
        _journal(
            "appeal.filed",
            declaration,
            auth,
            object_type="Appeal",
            object_id=appeal.id,
            payload={"measureId": str(measure.id) if measure else None},
        )
        notify_internal(
            "APPEALS_COMMITTEE",
            "Recours déposé",
            f"Un recours est déposé sur le dossier {declaration.company.file_number}.",
            {"appealId": str(appeal.id)},
        )
        notify_internal(
            "REGISTRY_MANAGER",
            "Recours déposé",
            f"Un recours est déposé sur le dossier {declaration.company.file_number}.",
            {"appealId": str(appeal.id)},
        )
    return appeal


def decide_appeal(auth: AuthContext, appeal_id, outcome: str, motivation: str, new_outcome: str = "") -> Appeal:
    access.assert_access(auth, access.APPEAL)
    with transaction.atomic():
        appeal = Appeal.objects.select_for_update(of=("self",)).select_related("declaration__company").filter(id=parse_uuid(appeal_id)).first()
        if appeal is None:
            raise NotFoundError("Recours introuvable.")
        declaration = access.internal_declaration(auth, appeal.declaration_id)
        if appeal.status != AppealStatus.DEPOSE:
            raise ConflictError("Ce recours est déjà décidé.")
        involved = {str(declaration.assigned_agent_id)} | {str(d.validated_by_id) for d in declaration.decisions.all()}
        if appeal.measure_id:
            involved.add(str(appeal.measure.decided_by_id))
        if str(auth.user_id) in involved:
            raise CodedError(409, "SEPARATION_DES_TACHES", "Vous avez instruit ou décidé ce dossier : vous ne pouvez pas siéger sur ce recours.")
        motivation = _reason(motivation, "La décision du Comité est motivée (Art. 25).")
        appeal.outcome, appeal.motivation, appeal.status = outcome, motivation, AppealStatus.DECIDE
        appeal.decided_by_id, appeal.decided_at = auth.user_id, now()
        if outcome == AppealOutcome.REFORMEE:
            if appeal.measure_id:
                _revert_measure(appeal.measure, auth)
            else:
                if new_outcome not in [str(o) for o in Outcome]:
                    raise ValidationError("Indiquez l'issue retenue par le Comité.")
                appeal.new_outcome = new_outcome
                _apply_outcome(declaration, new_outcome, auth, motivation=motivation, source="COMITE")
        appeal.save()
        if declaration.status == Status.EN_RECOURS:
            set_status(declaration, Status.DECISION_NOTIFIEE, auth, "Décision du Comité de recours")
        _journal(
            "appeal.decided",
            declaration,
            auth,
            object_type="Appeal",
            object_id=appeal.id,
            payload={"outcome": outcome, "newOutcome": new_outcome},
        )
        label = AppealOutcome(outcome).label + (f", issue retenue : {Outcome(new_outcome).label}" if appeal.new_outcome else "")
        notify.to_user(declaration.company.owner_id, "COMITE", file_number=declaration.company.file_number, outcome=label, motivation=motivation)
    return appeal


# --- Mesures (Art. 24 et 25) : aucune mesure automatique -------------------------------------------------------------------


def _company(company_id) -> RegistryCompany:
    company = RegistryCompany.objects.select_for_update().filter(id=parse_uuid(company_id)).first()
    if company is None:
        raise NotFoundError("Entreprise introuvable.")
    return company


def open_measure(auth: AuthContext, company_id, data: dict) -> Measure:
    access.assert_access(auth, access.MANAGE)
    kind = data["kind"]
    with transaction.atomic():
        company = _company(company_id)
        declaration = current_declaration(company)
        facts = _reason(data.get("facts"), "Décrivez les faits reprochés.")
        measure = Measure(company=company, declaration=declaration, kind=kind, facts=facts, created_by_id=auth.user_id)
        if kind == MeasureKind.STATUT:
            if data.get("target_outcome") not in (Outcome.VERIFIEE_RESERVES, Outcome.EN_ATTENTE):
                raise ValidationError("Choisissez « Vérifiée avec réserves » ou « En attente ».")
            measure.target_outcome = data["target_outcome"]
        if kind == MeasureKind.EXCLUSION:
            until = data.get("exclusion_until")
            if not until or until > add_years(today(), 3) or until <= today():
                raise ValidationError("L'exclusion est prononcée pour une durée de trois ans au plus (Art. 24).")
            measure.exclusion_until = until
        measure.regularisation_deadline = data.get("regularisation_deadline")
        if kind in CONTRADICTORY_MEASURES:
            # Etape 1 : notification des faits ; etape 2 : 15 jours d'observations ; etape 3 : decision motivee.
            measure.step = MeasureStep.FAITS_NOTIFIES
            measure.facts_notified_at = now()
            measure.observations_deadline = today() + datetime.timedelta(days=params.integer("observation_days"))
            measure.save()
            notify.to_user(
                company.owner_id,
                "FAITS",
                measure=MeasureKind(kind).label,
                company=company.name,
                facts=facts,
                deadline=date_fr(measure.observations_deadline),
                metadata={"measureId": str(measure.id)},
            )
            _journal(
                "measure.facts_notified",
                declaration,
                auth,
                object_type="Measure",
                object_id=measure.id,
                company_id=company.id,
                payload={"kind": kind},
            )
            return measure
        if kind == MeasureKind.STATUT and declaration is None:
            raise ConflictError("Aucune déclaration décidée à laquelle appliquer ce statut.")
        measure.step = MeasureStep.DECIDEE
        measure.applied = True
        measure.decision_motivation = facts
        measure.decided_at, measure.decided_by_id = now(), auth.user_id
        measure.save()
        if kind == MeasureKind.STATUT:
            _apply_outcome(
                declaration, measure.target_outcome, auth, motivation=facts, source="MESURE", reserve_deadline=measure.regularisation_deadline
            )
        notify.to_user(
            company.owner_id, "MESURE", measure=MeasureKind(kind).label, company=company.name, decision="mesure prononcée", motivation=facts
        )
        _journal(
            "measure.decided",
            declaration,
            auth,
            object_type="Measure",
            object_id=measure.id,
            company_id=company.id,
            payload={"kind": kind, "applied": True},
        )
    return measure


def submit_observations(auth: AuthContext, measure_id, observations: str) -> Measure:
    access.assert_access(auth, access.DECLARE)
    with transaction.atomic():
        measure = (
            Measure.objects.select_for_update()
            .select_related("company")
            .filter(id=parse_uuid(measure_id), company__owner_id=auth.user_id)
            .first()
        )
        if measure is None:
            raise NotFoundError("Mesure introuvable.")
        if measure.step != MeasureStep.FAITS_NOTIFIES:
            raise ConflictError("Les observations ne sont plus recevables à cette étape.")
        if measure.observations_deadline < today():
            raise ConflictError("Le délai de quinze jours pour présenter vos observations est expiré.")
        measure.observations = _reason(observations, "Rédigez vos observations.")
        measure.observations_at = now()
        measure.step = MeasureStep.OBSERVATIONS_RECUES
        measure.save()
        _journal("measure.observations", measure.declaration, auth, object_type="Measure", object_id=measure.id, company_id=measure.company_id)
        notify_internal(
            "REGISTRY_MANAGER",
            "Observations reçues",
            f"{measure.company.name} a présenté ses observations sur la mesure envisagée.",
            {"measureId": str(measure.id)},
        )
    return measure


def decide_measure(auth: AuthContext, measure_id, apply: bool, motivation: str) -> Measure:
    """Etape 3 : decision motivee, seulement apres les observations ou l'expiration du delai de 15 jours."""
    access.assert_access(auth, access.MANAGE)
    with transaction.atomic():
        measure = Measure.objects.select_for_update().select_related("company").filter(id=parse_uuid(measure_id)).first()
        if measure is None:
            raise NotFoundError("Mesure introuvable.")
        if measure.kind not in CONTRADICTORY_MEASURES or measure.step in (MeasureStep.DECIDEE, MeasureStep.CLASSEE):
            raise ConflictError("Aucune procédure contradictoire en attente de décision.")
        if measure.facts_notified_at is None:
            raise CodedError(409, "CONTRADICTORY_PROCEDURE", "Procédure contradictoire incomplète : les faits n'ont pas été notifiés.")
        if measure.step == MeasureStep.FAITS_NOTIFIES and measure.observations_deadline >= today():
            raise CodedError(
                409,
                "CONTRADICTORY_PROCEDURE",
                f"L'entreprise peut présenter ses observations jusqu'au {date_fr(measure.observations_deadline)} : aucune décision avant (Art. 25).",  # noqa: E501
            )
        measure.decision_motivation = _reason(motivation, "La décision est motivée.")
        measure.applied = bool(apply)
        measure.decided_at, measure.decided_by_id = now(), auth.user_id
        measure.step = MeasureStep.DECIDEE if apply else MeasureStep.CLASSEE
        measure.save()
        company = measure.company
        if apply:
            _apply_measure(measure, auth)
        notify.to_user(
            company.owner_id,
            "MESURE",
            measure=MeasureKind(measure.kind).label,
            company=company.name,
            decision="mesure prononcée" if apply else "procédure close sans mesure",
            motivation=measure.decision_motivation,
        )
        _journal(
            "measure.decided",
            measure.declaration,
            auth,
            object_type="Measure",
            object_id=measure.id,
            company_id=company.id,
            payload={"kind": measure.kind, "applied": bool(apply)},
        )
    return measure


def _apply_measure(measure: Measure, auth) -> None:
    from documents import official
    from documents.models import OfficialDocument, OfficialDocumentKind

    company = measure.company
    if measure.kind == MeasureKind.SUSPENSION:
        company.suspended_at = now()
    elif measure.kind == MeasureKind.EXCLUSION:
        company.excluded_until = measure.exclusion_until
    elif measure.kind == MeasureKind.RETRAIT:
        company.suspended_at = None
        for doc in OfficialDocument.objects.filter(
            kind=OfficialDocumentKind.ATTESTATION_GCL, holder_id=company.owner_id, revocation__isnull=True
        ):
            official.revoke(
                doc.id,
                f"Retrait prononcé par le Responsable du Registre GCL de la propriété réelle : {measure.decision_motivation}"[:3000],
                auth.user_id,
            )
        declaration = current_declaration(company)
        if declaration:
            _apply_outcome(declaration, Outcome.REJETEE, auth, motivation=measure.decision_motivation, source="MESURE")
    company.save()
    if measure.kind in (MeasureKind.SUSPENSION, MeasureKind.RETRAIT):
        since = now() - datetime.timedelta(days=30 * params.integer("consultation_notice_months"))
        users = set(Consultation.objects.filter(company=company, first_viewed_at__gte=since).values_list("user_id", flat=True))
        for uid in users:
            notify.to_user(uid, "INFORMATION_DO", company=company.name, measure=MeasureKind(measure.kind).label)
        _journal(
            "measure.principals_informed",
            measure.declaration,
            auth,
            object_type="Measure",
            object_id=measure.id,
            company_id=company.id,
            payload={"count": len(users)},
        )


def _revert_measure(measure: Measure, auth) -> None:
    company = measure.company
    if measure.kind == MeasureKind.SUSPENSION:
        company.suspended_at = None
    elif measure.kind == MeasureKind.EXCLUSION:
        company.excluded_until = None
    company.save()


def lift_suspension(auth: AuthContext, company_id, motivation: str) -> RegistryCompany:
    access.assert_access(auth, access.MANAGE)
    with transaction.atomic():
        company = _company(company_id)
        if not company.suspended_at:
            raise ConflictError("Aucune suspension en cours.")
        company.suspended_at = None
        company.save(update_fields=["suspended_at", "updated_at"])
        _journal(
            "measure.suspension_lifted",
            None,
            auth,
            object_type="RegistryCompany",
            object_id=company.id,
            company_id=company.id,
            payload={"motivation": _reason(motivation, "Motivez la levée.")[:200]},
        )
    return company


# --- Consultation par les donneurs d'ordres (§8) -------------------------------------------------------------------------


def _organisation_of(user) -> str:
    from accounts.models import CompanyProfile
    from arbitrage.models import EntityKind, EvaluatedEntity

    entity = EvaluatedEntity.objects.filter(owner=user, kind=EntityKind.PRINCIPAL).first()
    if entity:
        return entity.name
    profile = CompanyProfile.objects.filter(user=user).first()
    return profile.name if profile else user.full_name


def consultable(company: RegistryCompany) -> Declaration | None:
    d = current_declaration(company)
    return d if d and d.outcome else None


def _market(value: str) -> str:
    text = (value or "").strip()
    if len(text) < 2:
        raise ValidationError("Indiquez le marché ou le référencement concerné.")
    return text[:120]


def request_consultation(auth: AuthContext, company_id, market_reference: str, motive: str) -> Consultation:
    access.assert_access(auth, access.CONSULT, mfa=True)
    company = RegistryCompany.objects.filter(id=parse_uuid(company_id), anonymized_at__isnull=True).first()
    if company is None or str(company.owner_id) == str(auth.user_id):
        raise NotFoundError("Entreprise introuvable.")
    declaration = consultable(company)
    if declaration is None:
        raise ConflictError("Cette entreprise n'a pas encore de déclaration décidée au Registre.")
    with transaction.atomic():
        consultation = Consultation.objects.create(
            company=company,
            declaration=declaration,
            user_id=auth.user_id,
            organisation=_organisation_of(_user(auth))[:200],
            market_reference=_market(market_reference),
            motive=_reason(motive, "Indiquez le motif de la consultation."),
        )
        engagement = ConfidentialityEngagement.objects.filter(user_id=auth.user_id, declaration=declaration).first()
        if engagement:
            consultation.engagement = engagement
            consultation.save(update_fields=["engagement"])
        _journal(
            "consultation.requested",
            declaration,
            auth,
            object_type="Consultation",
            object_id=consultation.id,
            payload={"market": consultation.market_reference},
        )
    return consultation


def own_consultation(auth: AuthContext, consultation_id) -> Consultation:
    access.assert_access(auth, access.CONSULT, mfa=True)
    consultation = (
        Consultation.objects.select_related("company", "declaration").filter(id=parse_uuid(consultation_id), user_id=auth.user_id).first()
    )
    if consultation is None:
        raise NotFoundError("Consultation introuvable.")
    return consultation


def accept_engagement(auth: AuthContext, consultation_id, text_id) -> Consultation:
    with transaction.atomic():
        consultation = own_consultation(auth, consultation_id)
        text = params.active_text(TextCode.ENGAGEMENT)
        if str(text.id) != str(text_id):
            raise ConflictError("Le texte de l'engagement a changé : relisez la version affichée.")
        ip, _ = _ip_ua()
        engagement, _ = ConfidentialityEngagement.objects.get_or_create(
            user_id=auth.user_id,
            declaration=consultation.declaration,
            defaults={"text": text, "text_hash": sha256_hex(text.body), "ip_address": ip},
        )
        consultation.engagement = engagement
        consultation.save(update_fields=["engagement"])
        _journal(
            "consultation.engagement_accepted",
            consultation.declaration,
            auth,
            object_type="ConfidentialityEngagement",
            object_id=engagement.id,
            payload={"text": text.version},
        )
    return consultation


def open_consultation(auth: AuthContext, consultation_id, *, export: bool = False) -> Consultation:
    """Lecture seule, apres l'engagement de confidentialite pour CETTE version ; la MPME est informee."""
    with transaction.atomic():
        consultation = own_consultation(auth, consultation_id)
        engaged = ConfidentialityEngagement.objects.filter(user_id=auth.user_id, declaration=consultation.declaration).exists()
        if not engaged:
            raise CodedError(403, "ENGAGEMENT_REQUIRED", "Acceptez l'engagement de confidentialité affiché avant toute consultation (Art. 19).")
        first = consultation.first_viewed_at is None
        if first:
            consultation.first_viewed_at = now()
            consultation.company_notified_at = now()
            consultation.save(update_fields=["first_viewed_at", "company_notified_at"])
            notify.to_user(
                consultation.company.owner_id,
                "CONSULTATION",
                organisation=consultation.organisation,
                file_number=consultation.company.file_number,
                date=date_fr(today()),
                motive=consultation.motive,
                market=consultation.market_reference,
                metadata={"consultationId": str(consultation.id)},
            )
        _journal(
            "consultation.exported" if export else "consultation.viewed",
            consultation.declaration,
            auth,
            object_type="Consultation",
            object_id=consultation.id,
            consultation=True,
            payload={"organisation": consultation.organisation, "motive": consultation.motive[:300], "market": consultation.market_reference},
        )
    return consultation


# --- Transmissions aux autorites (§9) -----------------------------------------------------------------------------------


def create_transmission(auth: AuthContext, company_id, data: dict, upload) -> AuthorityTransmission:
    from ownership_registry import pdf

    access.assert_access(auth, access.MANAGE)
    with transaction.atomic():
        company = _company(company_id)
        declaration = current_declaration(company) or company.declarations.exclude(status=Status.BROUILLON).order_by("-version").first()
        if declaration is None:
            raise ConflictError("Aucune déclaration déposée à transmettre.")
        transmission = AuthorityTransmission(
            company=company,
            authority=_reason(data.get("authority"), "Indiquez l'autorité requérante.")[:200],
            reference=_reason(data.get("reference"), "Indiquez la référence de la demande.")[:120],
            request_date=data["request_date"],
            scope=_reason(data.get("scope"), "Précisez le périmètre demandé."),
            discretion=bool(data.get("discretion")),
            created_by_id=auth.user_id,
        )
        if upload is None:
            raise ValidationError("Joignez la demande écrite et motivée de l'autorité (Art. 19).")
        meta = pieces.store(upload.read(), upload.name or "demande", "DEMANDE_AUTORITE", f"{company.id}/autorites")
        transmission.request_piece_bucket, transmission.request_piece_key = meta["bucket"], meta["storage_key"]
        transmission.request_piece_name, transmission.request_piece_sha256 = (upload.name or "demande")[:255], meta["checksum_sha256"]
        transmission.save()
        data_pdf = pdf.authority_export(declaration, transmission)
        transmission.export_key = pieces.put_export(data_pdf, str(company.id))
        transmission.export_sha256 = sha256_hex(data_pdf)
        transmission.export_seal = hmac_sha256_hex(settings.AUDIT_LOG_SIGNING_KEY, f"rpr-export|{transmission.id}|{transmission.export_sha256}")
        transmission.save()
        _journal(
            "transmission.exported",
            declaration,
            auth,
            object_type="AuthorityTransmission",
            object_id=transmission.id,
            consultation=True,
            discreet=transmission.discretion,
            payload={
                "authority": transmission.authority,
                "reference": transmission.reference,
                "sha256": transmission.export_sha256,
                "seal": transmission.export_seal,
            },
        )
    return transmission


# --- Confirmation annuelle (§6) ---------------------------------------------------------------------------------------


def request_confirmation_code(auth: AuthContext, channel: str) -> dict:
    company = own_company(auth)
    declaration = current_declaration(company) if company else None
    if declaration is None or declaration.outcome not in ATTESTATION_OUTCOMES:
        raise ConflictError("Aucune déclaration vérifiée à confirmer.")
    # Meme regle que la declaration (Art. 3 ; Annexe 1, sections A et I) : telephone du representant legal de la
    # declaration verifiee confirmee, jamais celui du compte.
    destination = _signature_destination(auth, channel, declaration.company_data, "déposez une mise à jour (Art. 12) complétant la section A")
    return otp.send(f"confirm:{company.id}:{auth.user_id}", channel, destination)


def confirm_annual(auth: AuthContext, code: str, text_id) -> AnnualConfirmation:
    with transaction.atomic():
        company = own_company(auth)
        declaration = current_declaration(company) if company else None
        if declaration is None or declaration.outcome not in ATTESTATION_OUTCOMES:
            raise ConflictError("Aucune déclaration vérifiée à confirmer.")
        if open_declaration(company):
            raise ConflictError("Une mise à jour est en cours : la confirmation en un clic n'est possible que si rien n'a changé.")
        text = params.active_text(TextCode.CONFIRMATION)
        if str(text.id) != str(text_id):
            raise ConflictError("Le texte de confirmation a changé : relisez la version affichée.")
        channel = otp.verify(f"confirm:{company.id}:{auth.user_id}", code)
        user = _user(auth)
        ip, ua = _ip_ua()
        signature = Signature.objects.create(
            declaration=declaration,
            signer_kind=SignerKind.CONFIRMATION,
            user=user,
            signer_name=user.full_name,
            text=text,
            text_hash=sha256_hex(text.body),
            document_hash=declaration.content_hash or structure.document_hash(declaration),
            channel=channel,
            signed_at=now(),
            ip_address=ip,
            user_agent=ua,
        )
        company = RegistryCompany.objects.select_for_update().get(id=company.id)
        due = company.next_annual_confirmation
        confirmation = AnnualConfirmation.objects.create(declaration=declaration, signature=signature, for_due_date=due)
        company.next_annual_confirmation = add_years(due or today(), 1)
        company.late_flagged_at = None
        company.save(update_fields=["next_annual_confirmation", "late_flagged_at", "updated_at"])
        _journal("declaration.annual_confirmed", declaration, auth, object_type="AnnualConfirmation", object_id=confirmation.id)
    return confirmation


# --- Parametrage (Responsable) -------------------------------------------------------------------------------------------


def update_parameters(auth: AuthContext, values: dict) -> dict:
    access.assert_access(auth, access.MANAGE)
    with transaction.atomic():
        for key, value in values.items():
            if key not in defaults.PARAMETERS:
                raise ValidationError(f"Paramètre inconnu : {key}.")
            try:
                if Decimal(str(value)) < 0:
                    raise ValueError
            except Exception as exc:
                raise ValidationError(f"Valeur invalide pour {key}.") from exc
            Parameter.objects.update_or_create(key=key, defaults={"value": str(value), "updated_by_id": auth.user_id})
        journal.record("parameters.updated", object_type="Parameter", auth=auth, payload={k: str(v) for k, v in values.items()})
    return params.all_parameters()


def update_threshold(auth: AuthContext, code: str, data: dict) -> SectorThreshold:
    """Nouvelle version d'une rubrique (decret d'application) : la ligne en vigueur est fermee, l'historique conserve."""
    access.assert_access(auth, access.MANAGE)
    with transaction.atomic():
        current = params.threshold_for(code)
        valid_from = data.get("valid_from") or today()
        reason = _reason(data.get("change_reason"), "Indiquez le texte qui fonde la modification (décret, arrêté).")
        if current:
            if valid_from <= current.valid_from:
                raise ValidationError("La nouvelle version doit commencer après la version en vigueur.")
            current.valid_to = valid_from
            current.save(update_fields=["valid_to"])
        row = SectorThreshold.objects.create(
            code=code,
            label=data.get("label") or (current.label if current else code),
            group=current.group if current else data.get("group", ""),
            order=current.order if current else 200,
            natural_person_threshold=data.get("natural_person_threshold"),
            worker_threshold=data.get("worker_threshold"),
            worker_general_rule=bool(data.get("worker_general_rule")),
            sector_legislation=bool(data.get("sector_legislation")),
            valid_from=valid_from,
            change_reason=reason,
            changed_by_id=auth.user_id,
        )
        journal.record(
            "threshold.updated",
            object_type="SectorThreshold",
            object_id=row.id,
            auth=auth,
            payload={"code": code, "naturalPerson": str(row.natural_person_threshold), "workers": str(row.worker_threshold)},
        )
    return row


def save_signal(auth: AuthContext, code: str, data: dict) -> AlertSignal:
    access.assert_access(auth, access.MANAGE)
    signal = AlertSignal.objects.filter(code=code).first()
    with transaction.atomic():
        if signal is None:
            signal = AlertSignal(code=code, automatic=False, annex3=bool(data.get("annex3", True)), order=AlertSignal.objects.count() + 1)
        elif signal.automatic and "label" in data:
            raise ConflictError("Le libellé d'un signal calculé est fixé par le cahier des charges.")
        for key in ("label", "checks", "active", "order"):
            if key in data:
                setattr(signal, key, data[key])
        signal.save()
        journal.record("signal.saved", object_type="AlertSignal", object_id=None, auth=auth, payload={"code": code})
    return signal


def publish_text(auth: AuthContext, code: str, version: str, body: str) -> TextVersion:
    access.assert_access(auth, access.MANAGE)
    with transaction.atomic():
        if TextVersion.objects.filter(code=code, version=version).exists():
            raise ConflictError("Cette version existe déjà.")
        TextVersion.objects.filter(code=code, active=True).update(active=False)
        text = TextVersion.objects.create(
            code=code, version=version, body=_reason(body, "Texte vide."), provisional=False, active=True, created_by_id=auth.user_id
        )
        journal.record(
            "text.published",
            object_type="TextVersion",
            object_id=text.id,
            auth=auth,
            payload={"code": code, "version": version, "sha256": sha256_hex(text.body)},
        )
    return text


def save_own_links(auth: AuthContext, links: list) -> AgentProfile:
    access.assert_access(auth, access.INSTRUCT, access.MANAGE, access.APPEAL)
    cleaned = [
        {
            "kind": "ENTREPRISE" if row.get("kind") == "ENTREPRISE" else "PERSONNE",
            "name": (row.get("name") or "").strip()[:200],
            "identifier": (row.get("identifier") or "").strip()[:80],
            "nature": (row.get("nature") or "").strip()[:200],
        }
        for row in links
        if (row.get("name") or row.get("identifier"))
    ]
    with transaction.atomic():
        profile, _ = AgentProfile.objects.get_or_create(user_id=auth.user_id)
        profile.declared_links, profile.links_updated_at = cleaned, now()
        profile.save()
        journal.record("agent.links_updated", object_type="AgentProfile", object_id=None, auth=auth, payload={"count": len(cleaned)})
    return profile


def set_independence(auth: AuthContext, user_id, independent: bool) -> AgentProfile:
    access.assert_access(auth, access.MANAGE)
    with transaction.atomic():
        profile, _ = AgentProfile.objects.get_or_create(user_id=parse_uuid(user_id))
        profile.independent_of_investments = bool(independent)
        profile.save()
        journal.record(
            "agent.independence_set",
            object_type="AgentProfile",
            object_id=None,
            auth=auth,
            payload={"userId": str(user_id), "independent": bool(independent)},
        )
    return profile


def habilitations() -> list[dict]:
    from accounts.models import UserRoleAssignment

    rows = []
    for a in UserRoleAssignment.objects.filter(role__in=access.INTERNAL_ROLES).select_related("user").order_by("role", "user__full_name"):
        profile = AgentProfile.objects.filter(user=a.user).first()
        rows.append(
            {
                "user_id": str(a.user_id),
                "name": a.user.full_name,
                "email": a.user.email,
                "role": a.role,
                "status": a.user.status,
                "mfa_enabled": a.user.mfa_enabled,
                "last_login_at": a.user.last_login_at.isoformat() if a.user.last_login_at else None,
                "independent_of_investments": bool(profile and profile.independent_of_investments),
                "declared_links": len(profile.declared_links) if profile else 0,
                "assigned_since": a.created_at.isoformat(),
            }
        )
    return rows


def review_habilitations(auth: AuthContext, note: str) -> HabilitationReview:
    access.assert_access(auth, access.MANAGE)
    with transaction.atomic():
        review = HabilitationReview.objects.create(reviewed_by_id=auth.user_id, note=(note or "")[:3000], snapshot=habilitations())
        journal.record(
            "habilitations.reviewed",
            object_type="HabilitationReview",
            object_id=review.id,
            auth=auth,
            payload={"accounts": len(review.snapshot)},
        )
    return review


# --- Liens avec le reste de la plateforme (§7) ------------------------------------------------------------------------------


def attestation_block_reason(owner_id) -> str | None:
    """
    Attestation GCL : delivrance et renouvellement bloques tant que le dossier n'est pas « Vérifiée » ou « Vérifiée avec
    réserves » (Art. 17). Sans effet tant que le module n'est pas ouvert (`OWNERSHIP_REGISTRY_ATTESTATION_GATE`).
    """
    if not getattr(settings, "OWNERSHIP_REGISTRY_ATTESTATION_GATE", False):
        return None
    company = RegistryCompany.objects.filter(owner_id=owner_id).first()
    declaration = current_declaration(company) if company else None
    if declaration is None or declaration.outcome not in ATTESTATION_OUTCOMES:
        return (
            "Attestation GCL bloquée : la déclaration des bénéficiaires effectifs au Registre GCL de la propriété réelle doit "
            "être « Vérifiée » ou « Vérifiée avec réserves »."
        )
    if company.suspended_at:
        return "Attestation GCL bloquée : une suspension prononcée par le Responsable du Registre est en cours."
    if company.excluded_until and company.excluded_until >= today():
        return "Attestation GCL bloquée : l'entreprise est exclue des services du Programme."
    return None


def assert_attestation_allowed(owner_id) -> None:
    reason = attestation_block_reason(owner_id)
    if reason:
        raise CodedError(409, "OWNERSHIP_REGISTRY_REQUIRED", reason)


def annotate_queryset_open():
    return Declaration.objects.exclude(status=Status.BROUILLON).select_related("company", "assigned_agent")


def q_search(term: str):
    term = (term or "").strip()
    return Q(name__icontains=term) | Q(rccm__icontains=term.upper()) | Q(file_number__iexact=term)
