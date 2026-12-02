"""
Demandes « Je deviens partenaire » / « Je suis acheteur » et canaux d'acces des pages Elle Fournit (voir
`elle_fournit.partenariats`).

Protections des formulaires publics existants (`contact.services.guard_public_submission`) : limite globale par IP,
preuve de travail ALTCHA, champ piege `website` (succes simule, rien n'est enregistre ni envoye). L'equipe est prevenue
a l'adresse interne Elle Fournit (jamais affichee sur le site) ; le demandeur recoit un accuse de reception dans sa
langue, qui ne reprend jamais le texte saisi.
"""

import csv
import io
import re
import secrets
import uuid

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count, F, Sum
from django.utils import timezone

from contact.services import client_ip, hash_ip
from core.audit import write_audit_log
from core.errors import ConflictError, NotFoundError, ValidationError
from core.serialization import to_json_value
from elle_fournit.catalog import KINSHASA
from elle_fournit.models import ApplicationStatus, ElleFournitApplication
from elle_fournit.partenariats import (
    ElleFournitCanalAttribution,
    ElleFournitCanalPage,
    ElleFournitCanalVisit,
    ElleFournitPartnerRequest,
    PartnerRequestKind,
    PartnerRequestStatus,
)
from notifications.services import enqueue_external_email

CAMPAIGN = "2027"
# Adresse interne de l'animatrice ou de l'animateur Elle Fournit (note, page 1) : destinataire des alertes, jamais affichee.
DEFAULT_TEAM_EMAIL = "ellefournit@generationcontenulocal.cd"

# --- Referentiels du formulaire (chapitre 6 et annexe B) ------------------------------------------------------------------

# Type d'organisation : annexe B, bloc 5 « Qui peut devenir partenaire ? ». Un acheteur est une entreprise privee ou
# publique (chapitre 5).
ORGANIZATION_TYPES = {
    "PRIVEE": "Entreprise privée",
    "PUBLIQUE": "Entreprise ou établissement public",
    "PTF": "Partenaire technique et financier ou institution internationale",
    "FONDATION": "Fondation, ambassade ou chambre de commerce",
    "MEDIA": "Média",
    "SOCIETE_CIVILE": "Organisation de la société civile",
}
BUYER_ORGANIZATION_TYPES = ("PRIVEE", "PUBLIQUE")

# Formule envisagee (chapitre 6) : officiel, activite a preciser, pavillon Kolwezi ou Kinshasa, en nature, media, a discuter.
FORMULAS = {
    "OFFICIEL": "Partenaire officiel d'Elle Fournit 2027",
    "ACTIVITE": "Partenaire d'une activité",
    "PAVILLON_KOLWEZI": "Pavillon partenaire au Bootcamp de Kolwezi",
    "PAVILLON_KINSHASA": "Pavillon partenaire au Bootcamp de Kinshasa",
    "EN_NATURE": "Partenaire en nature",
    "MEDIA": "Partenaire média",
    "A_DISCUTER": "À discuter",
}
# Activites qu'un « partenaire d'une activite » peut soutenir (annexe B, bloc 3, formule 2).
ACTIVITIES = {
    "CLINIQUE": "Clinique de conformité",
    "ACADEMIE": "Académie Elle Fournit",
    "MENTORAT": "Programme de mentorat",
    "FONDS_TRANSPORT": "Fonds de transport des candidates venant des provinces",
    "INDICE": "Indice Genre du Contenu Local",
    "PRIX": "Prix Elle Fournit",
}
LANGS = ("fr", "en", "zh")

# --- Canaux d'acces (?canal=) -------------------------------------------------------------------------------------------

# Canaux connus et leur libelle dans les statistiques. AFF : QR code de l'affiche (note, chapitre 1), qui pointe vers
# /elle-fournit?canal=AFF. Un code bien forme mais inconnu est compte quand meme (nouvelle affiche, nouveau support) et
# signale « non répertorié » : il suffit alors de l'ajouter ici.
CANAUX = {"AFF": "Affiche (QR code)"}
CANAL_FORMAT = re.compile(r"^[A-Z0-9_-]{1,16}$")


def normalize_canal(value) -> str | None:
    text = str(value or "").strip().upper()
    return text if CANAL_FORMAT.match(text) else None


def canal_label(code: str) -> str:
    return CANAUX.get(code, "Canal non répertorié")


def record_visit(canal: str, page: str) -> dict:
    """Compteur agrege par canal, page et jour (heure de Kinshasa) ; aucune donnee personnelle."""
    code = normalize_canal(canal)
    if not code:
        raise ValidationError("Canal invalide.")
    if page not in ElleFournitCanalPage.values:
        raise ValidationError("Page inconnue.")
    day = timezone.now().astimezone(KINSHASA).date()
    for _ in range(2):
        updated = ElleFournitCanalVisit.objects.filter(canal=code, page=page, day=day).update(count=F("count") + 1)
        if updated:
            break
        try:
            with transaction.atomic():
                ElleFournitCanalVisit.objects.create(canal=code, page=page, day=day, count=1)
            break
        except IntegrityError:
            continue
    return {"canal": code, "known": code in CANAUX}


def attach_canal(user_id, canal: str) -> dict:
    """Rattache le canal d'arrivee au compte de la candidate pour la campagne ; le premier canal enregistre est conserve."""
    code = normalize_canal(canal)
    if not code:
        raise ValidationError("Canal invalide.")
    attribution, _ = ElleFournitCanalAttribution.objects.get_or_create(user_id=user_id, campaign=CAMPAIGN, defaults={"canal": code})
    return {"canal": attribution.canal}


def canal_stats() -> list[dict]:
    """Par canal : visites par page, candidates rattachees, candidatures validees, demandes partenaires et acheteurs."""
    stats: dict[str, dict] = {}

    def row(code: str) -> dict:
        if code not in stats:
            stats[code] = {
                "canal": code,
                "label": canal_label(code),
                "known": code in CANAUX,
                "visits": 0,
                "visitsByPage": {p: 0 for p in ElleFournitCanalPage.values},
                "candidates": 0,
                "submittedApplications": 0,
                "partnerRequests": 0,
                "buyerRequests": 0,
            }
        return stats[code]

    for code in CANAUX:
        row(code)
    for item in ElleFournitCanalVisit.objects.values("canal", "page").annotate(total=Sum("count")):
        entry = row(item["canal"])
        entry["visits"] += item["total"]
        entry["visitsByPage"][item["page"]] = item["total"]
    attributions = ElleFournitCanalAttribution.objects.filter(campaign=CAMPAIGN)
    for item in attributions.values("canal").annotate(total=Count("id")):
        row(item["canal"])["candidates"] = item["total"]
    submitted_users = ElleFournitApplication.objects.filter(campaign=CAMPAIGN, status=ApplicationStatus.SUBMITTED).values("user_id")
    for item in attributions.filter(user_id__in=submitted_users).values("canal").annotate(total=Count("id")):
        row(item["canal"])["submittedApplications"] = item["total"]
    requests = ElleFournitPartnerRequest.objects.exclude(canal="").values("canal", "kind").annotate(total=Count("id"))
    for item in requests:
        key = "partnerRequests" if item["kind"] == PartnerRequestKind.PARTENAIRE else "buyerRequests"
        row(item["canal"])[key] = item["total"]
    return sorted(stats.values(), key=lambda s: (not s["known"], -s["visits"], s["canal"]))


# --- Demandes publiques ----------------------------------------------------------------------------------------------------


def _reference() -> str:
    return f"EFP-{timezone.now():%Y}-{secrets.token_hex(3).upper()}"


def fake_reference() -> str:
    return _reference()


def _check_choices(data: dict) -> None:
    kind = data["kind"]
    issues = {}
    allowed = BUYER_ORGANIZATION_TYPES if kind == PartnerRequestKind.ACHETEUR else tuple(ORGANIZATION_TYPES)
    if data["organization_type"] not in allowed:
        issues["organizationType"] = "Type d'organisation invalide."
    if kind == PartnerRequestKind.PARTENAIRE:
        if data.get("formula") not in FORMULAS:
            issues["formula"] = "Choisissez la formule envisagée."
        elif data["formula"] == "ACTIVITE" and data.get("activity") not in ACTIVITIES:
            issues["activity"] = "Précisez l'activité soutenue."
    elif data.get("formula") or data.get("activity"):
        issues["formula"] = "Sans objet pour un acheteur."
    if issues:
        raise ValidationError("Donnees invalides.", issues)


ACK = {
    "fr": {
        "title": "Nous avons bien reçu votre demande · Elle Fournit 2027",
        PartnerRequestKind.PARTENAIRE: "Votre demande de partenariat pour Elle Fournit 2027 a bien été transmise à notre équipe. "
        "Notre équipe vous contacte sous sept jours et vous envoie le dossier de partenariat.",
        PartnerRequestKind.ACHETEUR: "Votre demande de participation à Elle Fournit 2027 en tant qu'acheteur a bien été transmise à "
        "notre équipe, qui vous contactera. Les acheteurs participent au Bootcamp sur invitation.",
        "reference": "Référence de votre demande",
        "footer": "Téléphone et WhatsApp : +243 829 990 005 · Réseaux sociaux : @generationcontenulocal\n"
        "Ce message est envoyé automatiquement : merci de ne pas y répondre.",
    },
    "en": {
        "title": "We have received your request · Elle Fournit 2027",
        PartnerRequestKind.PARTENAIRE: "Your partnership request for Elle Fournit 2027 has been passed on to our team. "
        "Our team will contact you within seven days and send you the partnership pack.",
        PartnerRequestKind.ACHETEUR: "Your request to take part in Elle Fournit 2027 as a buyer has been passed on to our team, "
        "who will contact you. Buyers take part in the Bootcamp by invitation.",
        "reference": "Your request reference",
        "footer": "Phone and WhatsApp: +243 829 990 005 · Social media: @generationcontenulocal\n"
        "This message is sent automatically: please do not reply.",
    },
    # Traduction chinoise a faire relire par un locuteur natif avant mise en ligne (note, chapitre 14).
    "zh": {
        "title": "我们已收到您的申请 · Elle Fournit 2027",
        PartnerRequestKind.PARTENAIRE: "您为 Elle Fournit 2027 提交的合作申请已转交我们的团队。"
        "我们的团队将在七天内与您联系，并向您发送合作资料。",
        PartnerRequestKind.ACHETEUR: "您以采购方身份参加 Elle Fournit 2027 的申请已转交我们的团队，团队将与您联系。采购方凭邀请参加训练营。",
        "reference": "您的申请编号",
        "footer": "电话和 WhatsApp：+243 829 990 005 · 社交媒体：@generationcontenulocal\n本邮件为系统自动发送，请勿回复。",
    },
}


def submit_request(data: dict) -> ElleFournitPartnerRequest:
    _check_choices(data)
    kind = data["kind"]
    lang = data.get("lang") or "fr"
    for _ in range(5):
        try:
            with transaction.atomic():
                request = ElleFournitPartnerRequest.objects.create(
                    reference=_reference(),
                    kind=kind,
                    campaign=CAMPAIGN,
                    organization=data["organization"],
                    sector=data["sector"],
                    organization_type=data["organization_type"],
                    contact_name=data["contact_name"],
                    contact_function=data["contact_function"],
                    phone=data["phone"],
                    whatsapp=data.get("whatsapp", ""),
                    email=data["email"],
                    formula=data.get("formula", "") if kind == PartnerRequestKind.PARTENAIRE else "",
                    activity=data.get("activity", "") if data.get("formula") == "ACTIVITE" else "",
                    message=data.get("message", ""),
                    lang=lang,
                    canal=normalize_canal(data.get("canal")) or "",
                    consent_at=timezone.now(),
                    ip_hash=hash_ip(client_ip()),
                )
                _notify(request)
            return request
        except IntegrityError:
            continue
    raise ConflictError("Reference indisponible, veuillez reessayer.")


def _notify(request: ElleFournitPartnerRequest) -> None:
    team = getattr(settings, "ELLE_FOURNIT_TEAM_EMAIL", "") or DEFAULT_TEAM_EMAIL
    lines = [
        ("Référence", request.reference),
        ("Type", PartnerRequestKind(request.kind).label),
        ("Organisation", request.organization),
        ("Secteur", request.sector),
        ("Type d'organisation", ORGANIZATION_TYPES.get(request.organization_type, request.organization_type)),
        ("Contact", f"{request.contact_name}, {request.contact_function}"),
        ("Téléphone", request.phone),
        ("WhatsApp", request.whatsapp),
        ("Courriel", request.email),
        ("Formule envisagée", FORMULAS.get(request.formula, "")),
        ("Activité", ACTIVITIES.get(request.activity, "")),
        ("Canal", request.canal),
        ("Langue", request.lang),
        ("Message", f"\n{request.message}" if request.message else ""),
    ]
    body = "\n".join(f"{label} : {value}" for label, value in lines if value)
    body += f"\n\nSuivre la demande : {settings.APP_URL.rstrip('/')}/admin/elle-fournit?id={request.id}"
    enqueue_external_email(email=team, title=f"[Elle Fournit] {PartnerRequestKind(request.kind).label} · {request.reference}", body=body)
    text = ACK.get(request.lang, ACK["fr"])
    ack = f"{text[request.kind]}\n\n{text['reference']} : {request.reference}\n\n{text['footer']}"
    enqueue_external_email(email=request.email, title=text["title"], body=ack)


# --- Suivi interne -----------------------------------------------------------------------------------------------------


def request_json(r: ElleFournitPartnerRequest) -> dict:
    return {
        "id": str(r.id),
        "reference": r.reference,
        "kind": r.kind,
        "status": r.status,
        "organization": r.organization,
        "sector": r.sector,
        "organization_type": r.organization_type,
        "contact_name": r.contact_name,
        "contact_function": r.contact_function,
        "phone": r.phone,
        "whatsapp": r.whatsapp,
        "email": r.email,
        "formula": r.formula,
        "activity": r.activity,
        "message": r.message,
        "lang": r.lang,
        "canal": r.canal,
        "admin_notes": r.admin_notes,
        "convention_signed_on": to_json_value(r.convention_signed_on),
        "convention_reference": r.convention_reference,
        "supports_validated": r.supports_validated,
        "supports_validated_at": to_json_value(r.supports_validated_at),
        "public_name": r.public_name,
        "has_logo": r.logo_id is not None,
        "logo_publishable": r.logo_publishable,
        "created_at": to_json_value(r.created_at),
        "status_changed_at": to_json_value(r.status_changed_at),
    }


def list_requests(kind: str | None, status: str | None):
    qs = ElleFournitPartnerRequest.objects.all()
    if kind in PartnerRequestKind.values:
        qs = qs.filter(kind=kind)
    if status in PartnerRequestStatus.values:
        qs = qs.filter(status=status)
    return qs


def _uuid(value) -> uuid.UUID:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError) as exc:
        raise NotFoundError("Demande introuvable.") from exc


def get_request(request_id) -> ElleFournitPartnerRequest:
    request = ElleFournitPartnerRequest.objects.filter(id=_uuid(request_id)).first()
    if not request:
        raise NotFoundError("Demande introuvable.")
    return request


def update_request(request_id, data: dict, user_id) -> ElleFournitPartnerRequest:
    with transaction.atomic():
        r = ElleFournitPartnerRequest.objects.select_for_update().filter(id=_uuid(request_id)).first()
        if not r:
            raise NotFoundError("Demande introuvable.")
        before = {"status": r.status, "convention_signed_on": to_json_value(r.convention_signed_on), "supports_validated": r.supports_validated}
        for field in ("admin_notes", "convention_signed_on", "convention_reference", "public_name"):
            if field in data:
                setattr(r, field, data[field] if data[field] is not None else ("" if field != "convention_signed_on" else None))
        if "status" in data and data["status"] != r.status:
            r.status = data["status"]
            r.status_changed_at = timezone.now()
        if "supports_validated" in data and data["supports_validated"] != r.supports_validated:
            r.supports_validated = data["supports_validated"]
            r.supports_validated_at = timezone.now() if r.supports_validated else None
        # Regles du chapitre 6 : « Convention signée » porte sa date ; les supports ne se valident qu'une convention signee.
        if r.status == PartnerRequestStatus.CONVENTION_SIGNEE and r.convention_signed_on is None:
            raise ValidationError(
                "Indiquez la date de signature de la convention.", {"conventionSignedOn": "Obligatoire pour « Convention signée »."}
            )
        if r.supports_validated and r.status != PartnerRequestStatus.CONVENTION_SIGNEE:
            raise ValidationError(
                "Les supports ne se valident qu'une fois la convention signée.", {"supportsValidated": "Convention non signée."}
            )
        r.save()
        write_audit_log(
            user_id=user_id,
            action="elle_fournit.partner_request.update",
            resource_type="ElleFournitPartnerRequest",
            resource_id=r.id,
            before=before,
            after={
                "status": r.status,
                "convention_signed_on": to_json_value(r.convention_signed_on),
                "supports_validated": r.supports_validated,
            },
        )
    return r


def published_partners() -> list[ElleFournitPartnerRequest]:
    """Partenaires dont le logo peut etre publie (aucun a ce jour) : seule source autorisee pour un affichage public."""
    qs = ElleFournitPartnerRequest.objects.filter(
        kind=PartnerRequestKind.PARTENAIRE,
        status=PartnerRequestStatus.CONVENTION_SIGNEE,
        convention_signed_on__isnull=False,
        supports_validated=True,
        logo__isnull=False,
    )
    return [r for r in qs if r.logo_publishable]


# --- Export CSV ------------------------------------------------------------------------------------------------------------


def _csv_cell(value) -> str:
    """Neutralise l'injection de formules (=, +, -, @, tabulation, retour chariot) a l'ouverture dans un tableur."""
    text = "" if value is None else str(value)
    return f"'{text}" if text[:1] in ("=", "+", "-", "@", "\t", "\r", "\n") else text


def requests_csv(kind: str | None, status: str | None, user_id) -> bytes:
    header = [
        "Référence",
        "Type",
        "Date",
        "Statut",
        "Organisation",
        "Secteur",
        "Type d'organisation",
        "Contact",
        "Fonction",
        "Téléphone",
        "WhatsApp",
        "Courriel",
        "Formule envisagée",
        "Activité",
        "Message",
        "Langue",
        "Canal",
        "Convention signée le",
        "Référence de la convention",
        "Supports validés",
        "Notes internes",
    ]
    rows = [header]
    items = list(list_requests(kind, status)[:10000])
    for r in items:
        rows.append(
            [
                r.reference,
                PartnerRequestKind(r.kind).label,
                to_json_value(r.created_at),
                PartnerRequestStatus(r.status).label,
                r.organization,
                r.sector,
                ORGANIZATION_TYPES.get(r.organization_type, r.organization_type),
                r.contact_name,
                r.contact_function,
                r.phone,
                r.whatsapp,
                r.email,
                FORMULAS.get(r.formula, ""),
                ACTIVITIES.get(r.activity, ""),
                r.message,
                r.lang,
                r.canal,
                to_json_value(r.convention_signed_on) or "",
                r.convention_reference,
                "Oui" if r.supports_validated else "Non",
                r.admin_notes,
            ]
        )
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";", lineterminator="\r\n")
    for row in rows:
        writer.writerow([_csv_cell(v) for v in row])
    write_audit_log(
        user_id=user_id,
        action="elle_fournit.partner_request.export",
        resource_type="ElleFournitPartnerRequest",
        after={"kind": kind or "", "status": status or "", "rows": len(items)},
    )
    return ("﻿" + buffer.getvalue()).encode("utf-8")
