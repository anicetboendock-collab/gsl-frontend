"""
Fiches d'enregistrement Contributeur santé (FE-GCL-CONTRIBUTEUR-SANTE-2026) et Partenaire/Sponsor
(FE-GCL-PARTENAIRE-2026) : enregistrement public, cadre reserve a GCL, pieces jointes par lien signe,
attestation de don (document officiel verifiable sur /verifier) et liste publique des contributeurs.

- Aucun paiement : la fiche Contributeur enregistre un engagement declare (decision du client).
- Seuil des sections 4 et 5 : `SupportSettings.contribution_thresholds`, vide par defaut (« à confirmer »).
- Coordonnees de versement du partenaire : chiffrees AES-256-GCM (`core.crypto.encrypt_text`), lues
  uniquement avec la permission `soutiens:bank-details`, chaque lecture journalisee.
- Pieces : aucune route publique de televersement libre. L'administration demande les pieces ; le
  deposant recoit un lien signe (14 jours) ; le fichier passe par `documents.services.upload_document`
  (type reel, neutralisation, chiffrement, antivirus). Proprietaire technique : l'administrateur demandeur.
"""

import json
import logging
import secrets
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core import signing
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from accounts.models import User
from contact import soutiens_catalog as cat
from contact.catalog import RoutingScope
from contact.models import (
    HealthContribution,
    PartnerApplication,
    SupportAttachment,
    SupportDossierCounter,
    SupportSettings,
)
from contact.services import _csv, _parse_uuid, _site_url, client_ip, hash_ip, routing_email
from core.audit import write_audit_log
from core.crypto import decrypt_text, encrypt_text
from core.enums import DocumentConfidentiality, UserStatus
from core.errors import ConflictError, NotFoundError, ValidationError
from core.serialization import model_dict, to_json_value
from notifications.services import enqueue_external_email

logger = logging.getLogger("contact")

PIECES_LINK_MAX_AGE = 14 * 24 * 3600
ATTESTATION_LINK_MAX_AGE = 30 * 24 * 3600
MAX_PIECES_PER_DOSSIER = 10
_SALT_PIECES = "contact.soutiens.pieces"
_SALT_ATTESTATION = "contact.soutiens.attestation"

ANTI_FRAUD = "L'Incubateur ne vous demandera jamais de verser de l'argent sur un compte personnel."

MODELS = {cat.DossierKind.CONTRIBUTION: HealthContribution, cat.DossierKind.PARTENAIRE: PartnerApplication}
PIECES = {cat.DossierKind.CONTRIBUTION: cat.CONTRIBUTION_PIECES, cat.DossierKind.PARTENAIRE: cat.PARTNER_PIECES}
FICHES = {cat.DossierKind.CONTRIBUTION: cat.FICHE_CONTRIBUTEUR, cat.DossierKind.PARTENAIRE: cat.FICHE_PARTENAIRE}
ADMIN_PATHS = {cat.DossierKind.CONTRIBUTION: "/admin/contributeurs-sante", cat.DossierKind.PARTENAIRE: "/admin/partenaires-sponsors"}


# --- N° de dossier -----------------------------------------------------------------------------------


def _next_reference(prefix: str) -> str:
    """Numero sequentiel par prefixe et par annee, sous verrou de ligne (appele dans une transaction)."""
    year = timezone.localdate().year
    try:
        with transaction.atomic():
            SupportDossierCounter.objects.get_or_create(prefix=prefix, year=year)
    except IntegrityError:  # creation concurrente du compteur : il existe desormais
        pass
    counter = SupportDossierCounter.objects.select_for_update().get(prefix=prefix, year=year)
    counter.value += 1
    counter.save(update_fields=["value"])
    return f"{prefix}-{year}-{counter.value:06d}"


def fake_reference(prefix: str) -> str:
    """Reponse au champ piege : meme forme qu'un vrai numero, rien n'est enregistre."""
    return f"{prefix}-{timezone.localdate().year}-{secrets.randbelow(999_999) + 1:06d}"


# --- Seuil des sections 4 et 5 (parametre de l'administration) ------------------------------------------


def get_settings() -> SupportSettings:
    obj, _ = SupportSettings.objects.get_or_create(id=1)
    return obj


def thresholds() -> dict[str, Decimal]:
    raw = get_settings().contribution_thresholds or {}
    return {currency: Decimal(str(value)) for currency, value in raw.items() if currency in cat.CURRENCIES}


def threshold_for(currency: str) -> Decimal | None:
    return thresholds().get(currency)


def settings_json() -> dict:
    obj = get_settings()
    rows = [{"currency": c, "amount": to_json_value(a)} for c, a in sorted(thresholds().items())]
    return {
        "thresholds": rows,
        "currencies": cat.CURRENCIES,
        "threshold_defined": bool(rows),
        "updated_at": to_json_value(obj.updated_at) if rows or obj.updated_by_id else None,
    }


def update_thresholds(rows: list[dict], user_id: str) -> dict:
    with transaction.atomic():
        obj = SupportSettings.objects.select_for_update().get_or_create(id=1)[0]
        before = obj.contribution_thresholds
        obj.contribution_thresholds = {row["currency"]: str(row["amount"]) for row in rows}
        obj.updated_by_id = user_id
        obj.save()
        write_audit_log(
            user_id=user_id,
            action="contact.contribution.thresholds.update",
            resource_type="SupportSettings",
            resource_id="1",
            before={"thresholds": before},
            after={"thresholds": obj.contribution_thresholds},
        )
    return settings_json()


def is_enhanced(amount: Decimal, currency: str) -> tuple[bool, Decimal | None]:
    """Sections 4 et 5 obligatoires si un seuil est fixe pour la devise et que le montant l'atteint."""
    threshold = threshold_for(currency)
    return (threshold is not None and amount >= threshold), threshold


# --- Courriels -----------------------------------------------------------------------------------------


def _team_email(address: str, title: str, lines: list[tuple[str, object]], admin_path: str) -> None:
    body = "\n".join(f"{label} : {value}" for label, value in lines if value not in ("", None))
    body += f"\n\nTraiter le dossier : {_site_url(admin_path)}"
    enqueue_external_email(email=address, title=title, body=body)


def _label(choices, value: str) -> str:
    try:
        return choices(value).label
    except ValueError:
        return value or ""


# --- Enregistrement public : Contributeur santé ------------------------------------------------------------


def submit_contribution(data: dict) -> HealthContribution:
    enhanced, threshold = is_enhanced(data["amount"], data["currency"])
    if enhanced and not data.get("funds_origin"):
        raise ValidationError(
            "Au-delà du seuil défini par GCL, la section 4 « Origine des fonds » est obligatoire : indiquez l'origine principale des fonds."
        )
    details = {
        "funds_origin": data.get("funds_origin") or "",
        "funds_origin_other": data.get("funds_origin_other") or "",
        "company_sector": data.get("company_sector") or "",
        "company_registration": data.get("company_registration") or "",
    }
    address = routing_email(RoutingScope.FORM, cat.ROUTING_CONTRIBUTION)
    with transaction.atomic():
        contribution = HealthContribution.objects.create(
            reference=_next_reference(cat.PREFIX_CONTRIBUTION),
            source=data["source"],
            source_other=data["source_other"],
            contributor_type=data["contributor_type"],
            contributor_type_other=data["contributor_type_other"],
            full_name=data["full_name"],
            country=data["country"],
            city=data["city"],
            phone=data["phone"],
            email=data["email"],
            amount=data["amount"],
            currency=data["currency"],
            nature=data["nature"],
            periodicity=data["periodicity"],
            threshold_applied=threshold,
            enhanced_required=enhanced,
            allocation=data["allocation"],
            allocation_other=data["allocation_other"],
            wants_report=data["wants_report"],
            wants_attestation=data["wants_attestation"],
            public_listing=data["public_listing"],
            details=details,
            declarations=[{"code": c, "text": cat.CONTRIBUTION_DECLARATIONS[c]} for c in data["declarations"]],
            signature_name=data["signature_name"],
            signed_on=timezone.localdate(),
            consent_at=timezone.now(),
            ip_hash=hash_ip(client_ip()),
            routed_to=address,
        )
        c = contribution
        _team_email(
            address,
            f"[Soutenir la Santé] Nouveau contributeur · {c.reference}" + (" (palier renforcé)" if enhanced else ""),
            [
                ("N° de dossier", c.reference),
                ("Fiche", cat.FICHE_CONTRIBUTEUR),
                ("Source de la contribution", _label(cat.ContributionSource, c.source)),
                ("Type de contributeur", _label(cat.ContributorType, c.contributor_type)),
                ("Nom et prénom, ou raison sociale", c.full_name),
                ("Pays et ville de résidence", f"{c.country}, {c.city}"),
                ("Courriel", c.email),
                ("Téléphone", c.phone),
                ("Montant déclaré", f"{c.amount} {c.currency}"),
                ("Nature", _label(cat.ContributionNature, c.nature) + (f" ({c.periodicity})" if c.periodicity else "")),
                ("Affectation souhaitée", _label(cat.Allocation, c.allocation)),
                ("Sections 4 et 5", "obligatoires (montant au-delà du seuil)" if enhanced else "facultatives"),
            ],
            f"{ADMIN_PATHS[cat.DossierKind.CONTRIBUTION]}?id={c.id}",
        )
        extra = (
            "\n\nAu regard du montant indiqué, GCL vous adressera un lien sécurisé pour transmettre les pièces justificatives "
            "(section 5 de la fiche)."
            if enhanced
            else ""
        )
        enqueue_external_email(
            email=c.email,
            title="Soutenir la Santé : votre contribution est enregistrée",
            body=(
                "Votre fiche d'enregistrement contributeur à la campagne « Soutenir la Santé » (Fonds Populaire Santé, "
                f"IS-Santé GCL) a bien été reçue.\n\nN° de dossier : {c.reference}.\n\n"
                "Cette fiche enregistre votre engagement : elle ne déclenche aucun paiement. L'équipe de Génération Contenu "
                f"Local reviendra vers vous pour la suite.{extra}\n\n{ANTI_FRAUD}"
            ),
        )
    return contribution


# --- Enregistrement public : Partenaire et sponsor -----------------------------------------------------------

PARTNER_DETAIL_KEYS = (
    "support_combination",
    "support_combination_details",
    "support_frequency",
    "support_periodicity",
    "support_value_details",
    "expected_returns",
    "expected_return_other",
    "integrity_certified",
    "integrity_details",
    "financial_interest_details",
    "public_function_details",
)


def submit_partner(data: dict) -> PartnerApplication:
    payment_encrypted, last4 = "", ""
    if data["is_financial"]:
        payment_encrypted = encrypt_text(
            json.dumps(
                {
                    "account_number": data["account_number"],
                    "bank_name_country": data["bank_name_country"],
                    "payment_method_other": data["payment_method_other"],
                },
                ensure_ascii=False,
            )
        )
        last4 = data["account_number"].replace(" ", "")[-4:]
    address = routing_email(RoutingScope.FORM, cat.ROUTING_PARTNER)
    with transaction.atomic():
        partner = PartnerApplication.objects.create(
            reference=_next_reference(cat.PREFIX_PARTNER),
            source=data["source"],
            source_other=data["source_other"],
            partner_type=data["partner_type"],
            partner_type_other=data["partner_type_other"],
            full_name=data["full_name"],
            current_function=data["current_function"],
            institution=data["institution"],
            phone=data["phone"],
            email=data["email"],
            support_nature=data["support_nature"],
            is_financial=data["is_financial"],
            engagement_level=data["engagement_level"],
            engagement_duration=data["engagement_duration"],
            support_amount=data.get("support_amount"),
            support_currency=data.get("support_currency") or "",
            has_financial_interest=data["has_financial_interest"],
            has_public_function=data["has_public_function"],
            details={key: data.get(key) for key in PARTNER_DETAIL_KEYS},
            payment_method=data["payment_method"],
            payment_details_encrypted=payment_encrypted,
            account_last4=last4,
            declarations=[{"code": c, "text": cat.PARTNER_DECLARATIONS[c]} for c in data["declarations"]],
            signature_name=data["signature_name"],
            signed_on=timezone.localdate(),
            consent_at=timezone.now(),
            ip_hash=hash_ip(client_ip()),
            routed_to=address,
        )
        p = partner
        # Jamais de coordonnees bancaires dans un courriel.
        _team_email(
            address,
            f"[Partenaires et sponsors] Nouvelle candidature · {p.reference}",
            [
                ("N° de dossier", p.reference),
                ("Fiche", cat.FICHE_PARTENAIRE),
                ("Source de la candidature", _label(cat.PartnerSource, p.source)),
                ("Type de partenaire", _label(cat.PartnerType, p.partner_type)),
                ("Nom et prénom, ou raison sociale", p.full_name),
                ("Fonction actuelle", p.current_function),
                ("Institution ou structure de rattachement", p.institution),
                ("Courriel", p.email),
                ("Téléphone", p.phone),
                ("Nature du soutien", _label(cat.SupportNature, p.support_nature)),
                ("Niveau d'engagement souhaité", _label(cat.EngagementLevel, p.engagement_level)),
                ("Conflit d'intérêts déclaré", "Oui" if (p.has_financial_interest or p.has_public_function) else "Non"),
            ],
            f"{ADMIN_PATHS[cat.DossierKind.PARTENAIRE]}?id={p.id}",
        )
        enqueue_external_email(
            email=p.email,
            title="Votre candidature de partenaire ou sponsor est enregistrée",
            body=(
                "Votre fiche d'enregistrement Partenaire et Sponsor du Programme Génération Contenu Local a bien été reçue."
                f"\n\nN° de dossier : {p.reference}.\n\nGCL examine chaque candidature et vous adressera, le cas échéant, un "
                "lien sécurisé pour joindre les documents demandés (curriculum vitae ou présentation institutionnelle, "
                f"statuts ou preuve d'existence légale, références).\n\n{ANTI_FRAUD}"
            ),
        )
    return partner


# --- Lecture (administration) ---------------------------------------------------------------------------------


def _get(kind: str, dossier_id, *, lock: bool = False):
    pk = _parse_uuid(dossier_id)
    model = MODELS[kind]
    qs = model.objects.select_for_update() if lock else model.objects.all()
    dossier = qs.filter(id=pk).first() if pk else None
    if not dossier:
        raise NotFoundError("Dossier introuvable.")
    return dossier


def get_contribution(dossier_id, *, lock: bool = False) -> HealthContribution:
    return _get(cat.DossierKind.CONTRIBUTION, dossier_id, lock=lock)


def get_partner(dossier_id, *, lock: bool = False) -> PartnerApplication:
    return _get(cat.DossierKind.PARTENAIRE, dossier_id, lock=lock)


def _attachments_json(dossier) -> list[dict]:
    return [
        {
            "id": str(a.id),
            "category": a.category,
            "document_id": str(a.document_id),
            "original_name": a.document.original_name,
            "size_bytes": a.document.size_bytes,
            "scan_status": a.document.scan_status,
            "channel": a.channel,
            "created_at": to_json_value(a.created_at),
        }
        for a in dossier.attachments.select_related("document").all()
    ]


def _user_name(user_id) -> str | None:
    if not user_id:
        return None
    user = User.objects.filter(id=user_id).only("full_name").first()
    return user.full_name if user else None


def contribution_json(c: HealthContribution, *, full: bool = True) -> dict:
    data = model_dict(c, exclude=("ip_hash", "pieces_nonce"))
    data["decided_by_name"] = _user_name(c.decided_by_id)
    data["attestation_summary"] = (
        {"id": str(c.attestation_id), "number": c.attestation.number, "verification_code": c.attestation.verification_code}
        if c.attestation_id
        else None
    )
    if full:
        data["attachments"] = _attachments_json(c)
    return data


def partner_json(p: PartnerApplication, *, full: bool = True) -> dict:
    data = model_dict(p, exclude=("ip_hash", "pieces_nonce", "payment_details_encrypted"))
    data["has_payment_details"] = bool(p.payment_details_encrypted)
    data["decided_by_name"] = _user_name(p.decided_by_id)
    if full:
        data["attachments"] = _attachments_json(p)
    return data


def _pending_filter(qs, admissibility: str | None):
    if admissibility == "EN_ATTENTE":
        return qs.filter(admissibility="")
    if admissibility:
        return qs.filter(admissibility=admissibility)
    return qs


def _search(qs, search: str | None):
    if search:
        qs = qs.filter(Q(full_name__icontains=search) | Q(email__icontains=search) | Q(reference__icontains=search))
    return qs


def list_contributions(params) -> "list[HealthContribution]":
    qs = HealthContribution.objects.select_related("attestation")
    qs = _pending_filter(qs, params.get("admissibility"))
    if params.get("contributorType"):
        qs = qs.filter(contributor_type=params["contributorType"])
    if params.get("allocation"):
        qs = qs.filter(allocation=params["allocation"])
    if params.get("enhanced") in ("true", "false"):
        qs = qs.filter(enhanced_required=params["enhanced"] == "true")
    return _search(qs, (params.get("q") or "").strip()[:100])


def list_partners(params):
    qs = PartnerApplication.objects.all()
    qs = _pending_filter(qs, params.get("admissibility"))
    if params.get("partnerType"):
        qs = qs.filter(partner_type=params["partnerType"])
    if params.get("engagementLevel"):
        qs = qs.filter(engagement_level=params["engagementLevel"])
    if params.get("financial") in ("true", "false"):
        qs = qs.filter(is_financial=params["financial"] == "true")
    return _search(qs, (params.get("q") or "").strip()[:100])


def payment_details(partner_id, user_id: str) -> dict:
    """Coordonnees de versement dechiffrees : permission `soutiens:bank-details`, lecture journalisee."""
    p = get_partner(partner_id)
    if not p.payment_details_encrypted:
        raise NotFoundError("Aucune coordonnée de versement pour ce dossier.")
    details = json.loads(decrypt_text(p.payment_details_encrypted))
    write_audit_log(user_id=user_id, action="contact.partner.payment_details.read", resource_type="PartnerApplication", resource_id=p.id)
    return {
        "payment_method": p.payment_method,
        "payment_method_other": details.get("payment_method_other", ""),
        "account_number": details.get("account_number", ""),
        "bank_name_country": details.get("bank_name_country", ""),
    }


# --- Cadre reserve a GCL : decision ----------------------------------------------------------------------------


def _notify_decision(kind: str, dossier, admissibility: str) -> None:
    fiche = "contributeur « Soutenir la Santé »" if kind == cat.DossierKind.CONTRIBUTION else "Partenaire et Sponsor"
    enqueue_external_email(
        email=dossier.email,
        title=f"Votre dossier {dossier.reference} a été examiné",
        body=(
            f"Votre fiche d'enregistrement {fiche} (N° de dossier {dossier.reference}) a été examinée par l'équipe de "
            f"Génération Contenu Local.\n\n{cat.ADMISSIBILITY_MESSAGES[admissibility]}\n\n"
            "Pour toute question, répondez à ce courriel en rappelant votre N° de dossier."
        ),
    )


def _apply_decision(kind: str, dossier, data: dict, fields: tuple[str, ...], user_id: str, action: str) -> None:
    if dossier.anonymized_at:
        raise ConflictError("Ce dossier a été anonymisé (durée de conservation écoulée).")
    snapshot = ("admissibility", *fields)
    before = {f: getattr(dossier, f) for f in snapshot}
    previous = dossier.admissibility
    dossier.admissibility = data["admissibility"]
    for field in fields:
        if field in data:
            setattr(dossier, field, data[field] if data[field] is not None or field == "conflict_blocking" else "")
    if "admin_notes" in data:
        dossier.admin_notes = data["admin_notes"]
    now = timezone.now()
    dossier.decided_at = now
    dossier.decided_by_id = user_id
    dossier.last_activity_at = now
    dossier.save()
    write_audit_log(
        user_id=user_id,
        action=action,
        resource_type=type(dossier).__name__,
        resource_id=dossier.id,
        before={k: to_json_value(v) for k, v in before.items()},
        after={f: to_json_value(getattr(dossier, f)) for f in snapshot},
    )
    if data.get("notify", True) and previous != dossier.admissibility:
        _notify_decision(kind, dossier, dossier.admissibility)


CONTRIBUTION_REVIEW_FIELDS = ("review_tier", "funds_check", "attestation_issued", "allocation_confirmed", "follow_up")
PARTNER_REVIEW_FIELDS = ("engagement_confirmed", "reputation_check", "reputation_reserves", "conflict_blocking", "follow_up")


def decide_contribution(dossier_id, data: dict, user_id: str) -> HealthContribution:
    with transaction.atomic():
        c = get_contribution(dossier_id, lock=True)
        if data.get("attestation_issued") == cat.AttestationIssued.OUI and not c.attestation_id:
            raise ValidationError("« Attestation de don émise : Oui » est renseigné automatiquement à l'émission de l'attestation.")
        if c.attestation_id and data.get("attestation_issued") not in (None, cat.AttestationIssued.OUI):
            raise ValidationError("Une attestation de don a déjà été émise pour ce dossier.")
        _apply_decision(cat.DossierKind.CONTRIBUTION, c, data, CONTRIBUTION_REVIEW_FIELDS, user_id, "contact.contribution.decide")
    return get_contribution(c.id)


def decide_partner(dossier_id, data: dict, user_id: str) -> PartnerApplication:
    if data.get("conflict_blocking") is True and data["admissibility"] == cat.Admissibility.RECEVABLE:
        raise ValidationError("Un conflit d'intérêts jugé bloquant est incompatible avec la recevabilité du dossier.")
    if data.get("reputation_check") == cat.ReputationCheck.FAVORABLE:
        data["reputation_reserves"] = ""
    with transaction.atomic():
        p = get_partner(dossier_id, lock=True)
        _apply_decision(cat.DossierKind.PARTENAIRE, p, data, PARTNER_REVIEW_FIELDS, user_id, "contact.partner.decide")
    return get_partner(p.id)


# --- Attestation de don (document officiel) ------------------------------------------------------------------


def attestation_download_url(contribution: HealthContribution) -> str:
    token = signing.dumps({"c": str(contribution.id), "a": str(contribution.attestation_id)}, salt=_SALT_ATTESTATION, compress=True)
    return _site_url(f"/api/v1/formulaires/contribution-sante/attestation?jeton={token}")


def issue_attestation(dossier_id, user_id: str) -> HealthContribution:
    """
    Attestation de don : document officiel numerote et verifiable (/verifier). L'objet, seul affiche
    publiquement, ne mentionne jamais le montant ; le montant figure dans les donnees scellees et sur le PDF
    remis au contributeur. Titulaire : le compte de la plateforme a la meme adresse s'il existe, sinon
    l'administrateur emetteur (le contributeur n'a pas de compte) ; le nom imprime est celui du contributeur.
    """
    from documents import official
    from documents.models import OfficialDocumentKind
    from documents.official_pdf import verification_url

    with transaction.atomic():
        c = get_contribution(dossier_id, lock=True)
        if c.anonymized_at:
            raise ConflictError("Ce dossier a été anonymisé (durée de conservation écoulée).")
        if c.attestation_id:
            raise ConflictError("Une attestation de don a déjà été émise pour ce dossier.")
        if c.admissibility != cat.Admissibility.RECEVABLE:
            raise ValidationError("L'attestation de don ne peut être émise que pour un dossier recevable.")
        holder = User.objects.filter(email__iexact=c.email, status=UserStatus.ACTIVE).first() or User.objects.get(id=user_id)
        doc = official.issue(
            holder=holder,
            kind=OfficialDocumentKind.ATTESTATION_DON,
            title="Attestation de don",
            object=(
                "Contribution à la campagne de financement participatif « Soutenir la Santé », Fonds Populaire Santé, "
                f"Programme Génération Contenu Local (IS-Santé GCL). Dossier {c.reference}."
            ),
            holder_name=c.full_name,
            source_type="HealthContribution",
            source_id=str(c.id),
            metadata={
                "dossier": c.reference,
                "montant": to_json_value(c.amount),
                "devise": c.currency,
                "nature": _label(cat.ContributionNature, c.nature),
                "affectation": c.allocation_confirmed or _label(cat.Allocation, c.allocation),
                "titulaireSansCompte": str(holder.id) == str(user_id),
            },
            issued_by_id=user_id,
        )
        c.attestation = doc
        c.attestation_issued = cat.AttestationIssued.OUI
        c.last_activity_at = timezone.now()
        c.save(update_fields=["attestation", "attestation_issued", "last_activity_at", "updated_at"])
        write_audit_log(
            user_id=user_id,
            action="contact.contribution.attestation",
            resource_type="HealthContribution",
            resource_id=c.id,
            after={"officialDocument": doc.number},
        )
        enqueue_external_email(
            email=c.email,
            title="Votre attestation de don",
            body=(
                f"Génération Contenu Local vous remercie pour votre contribution à la campagne « Soutenir la Santé » (dossier "
                f"{c.reference}).\n\nVotre attestation de don n° {doc.number} est disponible (lien valable 30 jours) : "
                f"{attestation_download_url(c)}\n\nCode de vérification : {doc.verification_code} : "
                f"{verification_url(doc.verification_code)}"
            ),
        )
    return get_contribution(c.id)


def resolve_attestation(token: str | None):
    from documents.models import OfficialDocument

    try:
        payload = signing.loads(token or "", salt=_SALT_ATTESTATION, max_age=ATTESTATION_LINK_MAX_AGE)
    except signing.BadSignature as exc:
        raise NotFoundError("Lien invalide ou expiré.") from exc
    c = HealthContribution.objects.filter(id=_parse_uuid(payload.get("c")), anonymized_at__isnull=True).first()
    if not c or str(c.attestation_id) != payload.get("a"):
        raise NotFoundError("Lien invalide ou expiré.")
    doc = OfficialDocument.objects.select_related("revocation").get(id=c.attestation_id)
    write_audit_log(action="official_document.download", resource_type="OfficialDocument", resource_id=doc.id, after={"via": "lien signé"})
    return doc


# --- Liste publique des contributeurs (section 7) -------------------------------------------------------------


def public_contributors() -> list[dict]:
    """Contributeurs ayant consenti a figurer nommement, dossier recevable. Jamais de montant ni de coordonnees."""
    qs = HealthContribution.objects.filter(
        public_listing=True, admissibility=cat.Admissibility.RECEVABLE, anonymized_at__isnull=True
    ).order_by("full_name")
    seen, rows = set(), []
    for c in qs.only("full_name", "created_at")[:5000]:
        key = c.full_name.strip().casefold()
        if key in seen:
            continue
        seen.add(key)
        rows.append({"name": c.full_name.strip(), "year": timezone.localtime(c.created_at).year})
    return rows


# --- Pieces jointes -------------------------------------------------------------------------------------------


def pieces_link(kind: str, dossier) -> str:
    token = signing.dumps({"k": kind, "d": str(dossier.id), "n": dossier.pieces_nonce}, salt=_SALT_PIECES, compress=True)
    return _site_url(f"/formulaires/pieces?jeton={token}")


def request_pieces(kind: str, dossier_id, user_id: str, message: str = ""):
    with transaction.atomic():
        dossier = _get(kind, dossier_id, lock=True)
        if dossier.anonymized_at:
            raise ConflictError("Ce dossier a été anonymisé (durée de conservation écoulée).")
        dossier.pieces_nonce = secrets.token_hex(8)
        dossier.pieces_requested_at = timezone.now()
        dossier.pieces_requested_by_id = user_id
        dossier.last_activity_at = timezone.now()
        dossier.save(update_fields=["pieces_nonce", "pieces_requested_at", "pieces_requested_by", "last_activity_at", "updated_at"])
        expected = "\n".join(f"• {label}" for label in PIECES[kind].values())
        note = f"\n\nPrécision de l'équipe GCL : {message}" if message else ""
        enqueue_external_email(
            email=dossier.email,
            title=f"Documents à joindre à votre dossier {dossier.reference}",
            body=(
                f"Pour poursuivre l'examen de votre dossier {dossier.reference} ({FICHES[kind]}), GCL vous invite à joindre "
                f"les documents suivants :\n{expected}{note}\n\nDéposez-les ici (lien personnel, valable 14 jours) : "
                f"{pieces_link(kind, dossier)}\n\n{ANTI_FRAUD}"
            ),
        )
        write_audit_log(user_id=user_id, action="contact.support.pieces.request", resource_type=type(dossier).__name__, resource_id=dossier.id)
    return dossier


def resolve_pieces_token(token: str | None):
    try:
        payload = signing.loads(token or "", salt=_SALT_PIECES, max_age=PIECES_LINK_MAX_AGE)
        kind = cat.DossierKind(payload.get("k"))
    except (signing.BadSignature, ValueError) as exc:
        raise NotFoundError("Lien invalide ou expiré.") from exc
    dossier = MODELS[kind].objects.filter(id=_parse_uuid(payload.get("d")), anonymized_at__isnull=True).first()
    if not dossier or not dossier.pieces_nonce or dossier.pieces_nonce != payload.get("n") or not dossier.pieces_requested_by_id:
        raise NotFoundError("Lien invalide ou expiré.")
    return kind, dossier


def pieces_status(token: str | None) -> dict:
    kind, dossier = resolve_pieces_token(token)
    return {
        "reference": dossier.reference,
        "fiche": FICHES[kind],
        "kind": kind,
        "categories": [{"code": code, "label": label} for code, label in PIECES[kind].items()],
        "uploaded": [
            {"category": a.category, "original_name": a.document.original_name, "created_at": to_json_value(a.created_at)}
            for a in dossier.attachments.select_related("document").all()
        ],
        "remaining": max(0, MAX_PIECES_PER_DOSSIER - dossier.attachments.count()),
        "expires_at": to_json_value(dossier.pieces_requested_at + timedelta(seconds=PIECES_LINK_MAX_AGE)),
    }


def _attach(kind: str, dossier, category: str, data: bytes, original_name: str, owner_id, channel: str) -> SupportAttachment:
    from documents.services import upload_document

    if category not in PIECES[kind]:
        raise ValidationError("Catégorie de pièce inconnue pour cette fiche.")
    if dossier.attachments.count() >= MAX_PIECES_PER_DOSSIER:
        raise ConflictError(f"{MAX_PIECES_PER_DOSSIER} pièces au plus par dossier.")
    document = upload_document(data, original_name[:255], str(owner_id), DocumentConfidentiality.CONFIDENTIAL)
    fk = {"contribution": dossier} if kind == cat.DossierKind.CONTRIBUTION else {"partner": dossier}
    attachment = SupportAttachment.objects.create(category=category, document=document, channel=channel, **fk)
    type(dossier).objects.filter(id=dossier.id).update(last_activity_at=timezone.now())
    return attachment


def upload_piece(token: str | None, category: str, data: bytes, original_name: str) -> dict:
    kind, dossier = resolve_pieces_token(token)
    with transaction.atomic():
        _attach(kind, dossier, category, data, original_name, dossier.pieces_requested_by_id, cat.AttachmentChannel.LIEN)
        _team_email(
            dossier.routed_to,
            f"[{FICHES[kind]}] Pièce reçue · {dossier.reference}",
            [("N° de dossier", dossier.reference), ("Pièce", PIECES[kind][category])],
            f"{ADMIN_PATHS[kind]}?id={dossier.id}",
        )
    return pieces_status(token)


def admin_upload_piece(kind: str, dossier_id, category: str, data: bytes, original_name: str, user_id: str) -> SupportAttachment:
    dossier = _get(kind, dossier_id)
    if dossier.anonymized_at:
        raise ConflictError("Ce dossier a été anonymisé (durée de conservation écoulée).")
    with transaction.atomic():
        attachment = _attach(kind, dossier, category, data, original_name, user_id, cat.AttachmentChannel.ADMIN)
        write_audit_log(
            user_id=user_id, action="contact.support.pieces.admin_upload", resource_type=type(dossier).__name__, resource_id=dossier.id
        )
    return attachment


# --- Exports CSV (jamais de coordonnees bancaires) ---------------------------------------------------------------


def _yes_no(value) -> str:
    return "" if value is None else ("Oui" if value else "Non")


def contributions_csv(params) -> bytes:
    rows = [
        [
            "N° de dossier", "Date", "Source", "Type de contributeur", "Nom et prénom, ou raison sociale", "Pays", "Ville",
            "Téléphone", "Courriel", "Montant", "Devise", "Nature", "Périodicité", "Sections 4 et 5 obligatoires",
            "Origine des fonds", "Affectation souhaitée", "Rapport périodique", "Attestation souhaitée", "Liste publique",
            "Recevabilité", "Palier appliqué", "Vérification origine des fonds", "Attestation de don émise",
            "Affectation confirmée", "Suite donnée",
        ]
    ]
    for c in list_contributions(params)[:10000]:
        rows.append(
            [
                c.reference, to_json_value(c.created_at), _label(cat.ContributionSource, c.source),
                _label(cat.ContributorType, c.contributor_type), c.full_name, c.country, c.city, c.phone, c.email,
                to_json_value(c.amount), c.currency, _label(cat.ContributionNature, c.nature), c.periodicity,
                _yes_no(c.enhanced_required), _label(cat.FundsOrigin, (c.details or {}).get("funds_origin", "")),
                _label(cat.Allocation, c.allocation), _yes_no(c.wants_report), _yes_no(c.wants_attestation),
                _yes_no(c.public_listing), _label(cat.Admissibility, c.admissibility) or "En attente",
                _label(cat.ReviewTier, c.review_tier), _label(cat.FundsCheck, c.funds_check),
                _label(cat.AttestationIssued, c.attestation_issued), c.allocation_confirmed, c.follow_up,
            ]
        )
    return _csv(rows)


def partners_csv(params) -> bytes:
    rows = [
        [
            "N° de dossier", "Date", "Source", "Type de partenaire", "Nom et prénom, ou raison sociale", "Fonction actuelle",
            "Institution", "Téléphone", "Courriel", "Nature du soutien", "Niveau d'engagement souhaité", "Durée envisagée",
            "Montant ou valeur estimée", "Devise", "Intérêt financier direct", "Fonction publique", "Coordonnées de versement",
            "Recevabilité", "Niveau d'engagement confirmé", "Vérification réputationnelle", "Conflit d'intérêts jugé bloquant",
            "Suite donnée",
        ]
    ]
    for p in list_partners(params)[:10000]:
        rows.append(
            [
                p.reference, to_json_value(p.created_at), _label(cat.PartnerSource, p.source), _label(cat.PartnerType, p.partner_type),
                p.full_name, p.current_function, p.institution, p.phone, p.email, _label(cat.SupportNature, p.support_nature),
                _label(cat.EngagementLevel, p.engagement_level), p.engagement_duration,
                to_json_value(p.support_amount) if p.support_amount is not None else "", p.support_currency,
                _yes_no(p.has_financial_interest), _yes_no(p.has_public_function),
                f"fournies (•••• {p.account_last4})" if p.payment_details_encrypted else "",
                _label(cat.Admissibility, p.admissibility) or "En attente", _label(cat.EngagementConfirmed, p.engagement_confirmed),
                _label(cat.ReputationCheck, p.reputation_check), _yes_no(p.conflict_blocking), p.follow_up,
            ]
        )
    return _csv(rows)


# --- Conservation ----------------------------------------------------------------------------------------------

# Durees « à confirmer » par GCL : 2 ans apres le dernier echange (B11, formulaires) ; 10 ans pour un dossier
# recevable (piece justificative d'une collecte de fonds ou d'un partenariat, attestation emise).
RETENTION_DAYS = 2 * 365
RETENTION_KEPT_DAYS = 10 * 365


def _delete_attachments(qs) -> None:
    from core.storage import delete_stored_document
    from documents.models import Document

    for attachment in list(qs.select_related("document")):
        document = attachment.document
        attachment.delete()
        try:
            delete_stored_document(document.storage_key)
        except Exception:  # stockage indisponible : la ligne est supprimee, l'objet chiffre reste illisible sans contexte
            logger.warning("Suppression d'une piece de soutien impossible dans le stockage", extra={"documentId": str(document.id)})
        Document.objects.filter(id=document.id).delete()


def anonymize_expired(now=None) -> dict:
    now = now or timezone.now()
    short, long = now - timedelta(days=RETENTION_DAYS), now - timedelta(days=RETENTION_KEPT_DAYS)
    expired = Q(anonymized_at__isnull=True) & (
        (Q(last_activity_at__lt=short) & ~Q(admissibility=cat.Admissibility.RECEVABLE)) | Q(last_activity_at__lt=long)
    )
    contributions = list(HealthContribution.objects.filter(expired).values_list("id", flat=True))
    partners = list(PartnerApplication.objects.filter(expired).values_list("id", flat=True))
    _delete_attachments(SupportAttachment.objects.filter(Q(contribution_id__in=contributions) | Q(partner_id__in=partners)))
    HealthContribution.objects.filter(id__in=contributions).update(
        full_name="", city="", phone="", email="", source_other="", contributor_type_other="", details={},
        signature_name="", ip_hash="", admin_notes="", follow_up="", allocation_other="", public_listing=False,
        pieces_nonce="", anonymized_at=now,
    )
    PartnerApplication.objects.filter(id__in=partners).update(
        full_name="", current_function="", institution="", phone="", email="", source_other="", partner_type_other="",
        details={}, payment_details_encrypted="", account_last4="", signature_name="", ip_hash="", admin_notes="",
        follow_up="", reputation_reserves="", pieces_nonce="", anonymized_at=now,
    )
    return {"contributions": len(contributions), "partners": len(partners)}


def max_upload_bytes() -> int:
    return settings.MAX_UPLOAD_SIZE_BYTES
