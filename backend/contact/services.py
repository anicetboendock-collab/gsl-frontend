"""
Logique des formulaires publics : protection anti-abus, routage, accuses de
reception, double consentement des abonnements, demandes d'invitation et
diffusion du Pack Maturite 2027.

Les courriels passent tous par `notifications.services.enqueue_external_email`
(envoye apres validation de la transaction). Les accuses de reception ne
reprennent jamais le texte saisi par l'expediteur (ni nom, ni message) : le
formulaire ne peut donc pas servir de relais de courriels indesirables.
"""

import csv
import hashlib
import hmac
import io
import secrets
import uuid

from django.conf import settings
from django.core import signing
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone

from accounts.models import User
from contact.catalog import (
    ACKNOWLEDGMENT_DELAY,
    CONFIDENTIAL_SUBJECTS,
    INVITATION_ROUTING_CODE,
    Audience,
    FormKind,
    InvitationStatus,
    MessageStatus,
    NewsletterList,
    RoutingScope,
    Subject,
    SubscriptionStatus,
    default_routing_email,
    routing_catalog,
)
from contact.inputs import TECHNICAL_FIELDS
from contact.models import (
    ContactMessage,
    EventInvitationRequest,
    FormSubmission,
    NewsletterSubscription,
    PackMaturityRelease,
    RoutingRule,
)
from core.altcha import verify_solution
from core.audit import write_audit_log
from core.enums import EventStatus
from core.errors import ConflictError, NotFoundError, ValidationError
from core.ratelimit import check_rate_limit
from core.request_context import get_context
from core.serialization import model_dict, to_json_value
from notifications.services import enqueue_external_email
from projects.models import Event

# Toutes routes publiques confondues : 20 envois par heure et par IP (en plus de la limite par route).
GLOBAL_SUBMIT_LIMIT = (20, 3600)
CONFIRMATION_MAX_AGE = 7 * 24 * 3600
PACK_LINK_MAX_AGE = 30 * 24 * 3600
CONFIRMATION_RESEND_DELAY = 600

_SALT_CONFIRM = "contact.newsletter.confirm"
_SALT_UNSUBSCRIBE = "contact.newsletter.unsubscribe"
_SALT_PACK = "contact.pack-maturite"

REFERENCE_PREFIX = {ContactMessage: "MSG", FormSubmission: "FRM", EventInvitationRequest: "INV"}


# --- Protection anti-abus ----------------------------------------------------------------------------------


def client_ip() -> str:
    ctx = get_context()
    return (ctx.ip_address if ctx else None) or "unknown"


def hash_ip(ip: str) -> str:
    """Empreinte HMAC de l'IP : permet de rapprocher des abus sans conserver l'adresse."""
    return hmac.new(settings.SECRET_KEY.encode(), f"contact-ip:{ip}".encode(), hashlib.sha256).hexdigest()


def guard_public_submission(data: dict) -> bool:
    """
    Limite globale par IP, preuve de travail ALTCHA, puis champ piege.
    Renvoie False si le champ piege est rempli : l'appelant simule alors un
    succes sans rien enregistrer ni envoyer (le robot n'apprend rien).
    """
    check_rate_limit(f"contact-forms:{client_ip()}", *GLOBAL_SUBMIT_LIMIT)
    verify_solution(data.get("altcha"))
    return not (data.get("website") or "").strip()


def fake_reference(model) -> str:
    return _reference(REFERENCE_PREFIX[model])


def _reference(prefix: str) -> str:
    return f"{prefix}-{timezone.now():%Y}-{secrets.token_hex(3).upper()}"


def _create_with_reference(model, **fields):
    for _ in range(5):
        try:
            with transaction.atomic():
                return model.objects.create(reference=_reference(REFERENCE_PREFIX[model]), **fields)
        except IntegrityError:
            continue
    raise ConflictError("Reference indisponible, veuillez reessayer.")


def _site_url(path: str) -> str:
    return f"{settings.APP_URL.rstrip('/')}{path}"


# --- Routage -------------------------------------------------------------------------------------------------------


def routing_email(scope: str, code: str) -> str:
    rule = RoutingRule.objects.filter(scope=scope, code=code).first()
    return rule.email if rule else default_routing_email(scope, code)


def list_routing() -> list[dict]:
    rules = {(r.scope, r.code): r for r in RoutingRule.objects.all()}
    rows = []
    for scope, code, label in routing_catalog():
        rule = rules.get((scope, code))
        rows.append(
            {
                "scope": scope,
                "code": code,
                "label": label,
                "email": rule.email if rule else default_routing_email(scope, code),
                "default_email": default_routing_email(scope, code),
                "updated_at": to_json_value(rule.updated_at) if rule else None,
            }
        )
    return rows


def update_routing(rules: list[dict], user_id: str) -> list[dict]:
    known = {(scope, code) for scope, code, _ in routing_catalog()}
    for rule in rules:
        if (rule["scope"], rule["code"]) not in known:
            raise ValidationError(f"Ligne de routage inconnue : {rule['scope']}/{rule['code']}.")
    with transaction.atomic():
        for rule in rules:
            existing = RoutingRule.objects.filter(scope=rule["scope"], code=rule["code"]).first()
            before = existing.email if existing else default_routing_email(rule["scope"], rule["code"])
            if before == rule["email"] and existing:
                continue
            RoutingRule.objects.update_or_create(
                scope=rule["scope"], code=rule["code"], defaults={"email": rule["email"], "updated_by_id": user_id}
            )
            write_audit_log(
                user_id=user_id,
                action="contact.routing.update",
                resource_type="RoutingRule",
                resource_id=f"{rule['scope']}:{rule['code']}",
                before={"email": before},
                after={"email": rule["email"]},
            )
    return list_routing()


# --- Courriels -------------------------------------------------------------------------------------------------------


def _notify_team(address: str, title: str, lines: list[tuple[str, str]], admin_path: str) -> None:
    body = "\n".join(f"{label} : {value}" for label, value in lines if value not in ("", None))
    body += f"\n\nTraiter la demande : {_site_url(admin_path)}"
    enqueue_external_email(email=address, title=title, body=body)


def _acknowledge(email: str, title: str, intro: str, reference: str, extra: str = "") -> None:
    body = f"{intro}\n\nRéférence de votre demande : {reference}."
    if extra:
        body += f"\n\n{extra}"
    body += (
        "\n\nL'inscription, le Parcours MPME, le Campus Tour et les bootcamps sont gratuits. Personne n'est autorisé "
        "à vous demander de l'argent au nom de Génération Contenu Local."
    )
    enqueue_external_email(email=email, title=title, body=body)


# --- Contact (B12) ---------------------------------------------------------------------------------------------------


def submit_contact(data: dict) -> ContactMessage:
    subject = Subject(data["subject"])
    address = routing_email(RoutingScope.SUBJECT, subject)
    with transaction.atomic():
        message = _create_with_reference(
            ContactMessage,
            audience=data["audience"],
            subject=subject,
            full_name=data["full_name"],
            organization=data["organization"],
            function=data["function"],
            email=data["email"],
            phone=data["phone"],
            message=data["message"],
            consent_at=timezone.now(),
            ip_hash=hash_ip(client_ip()),
            routed_to=address,
        )
        confidential = subject in CONFIDENTIAL_SUBJECTS
        _notify_team(
            address,
            f"[Contact] {subject.label} · {message.reference}" + (" (confidentiel)" if confidential else ""),
            [
                ("Référence", message.reference),
                ("Objet", subject.label),
                ("Vous êtes", Audience(message.audience).label),
                ("Nom et prénom", message.full_name),
                ("Institution ou entreprise", message.organization),
                ("Fonction", message.function),
                ("Courriel", message.email),
                ("Téléphone", message.phone),
                ("Message", f"\n{message.message}"),
            ],
            f"/admin/messages?id={message.id}",
        )
        _acknowledge(
            message.email,
            "Nous avons bien reçu votre message",
            "Votre message a bien été transmis à l'équipe de Génération Contenu Local."
            + (" Votre signalement reste confidentiel." if confidential else ""),
            message.reference,
            ACKNOWLEDGMENT_DELAY,
        )
    return message


# --- Autres formulaires ------------------------------------------------------------------------------------------------

FIELD_LABELS = {
    "full_name": "Nom et prénom",
    "company": "Entreprise",
    "organization": "Organisation",
    "organization_type": "Type d'organisation",
    "function": "Fonction",
    "email": "Courriel",
    "phone": "Téléphone",
    "message": "Message",
    "sector": "Secteur d'activité",
    "investor_type": "Type d'investisseur",
    "preferred_period": "Période souhaitée",
    "institution_name": "Nom de l'établissement",
    "province": "Province",
    "student_count": "Effectif étudiant",
    "university": "Université ou institut",
    "faculty": "Faculté ou filière",
    "study_level": "Niveau d'études",
    "motivation": "Motivation",
    "profile": "Profil",
    "project_name": "Nom du projet",
    "project_description": "Description du projet",
    "technology_validation": "Validation de la technologie en conditions réelles",
    "strategic_pole": "Pôle stratégique",
    "zone": "Zone régionale",
    "team": "Équipe",
    "company_status": "Statut de la société",
    "partnership_type": "Type de partenariat",
    "city": "Ville",
    "intended_amount": "Montant envisagé",
}

FORM_ACKNOWLEDGMENT = {
    FormKind.PACK_MATURITE: "Votre demande du Pack Maturité 2027 a bien été enregistrée.",
    FormKind.DEMANDE_PRESENTATION: "Votre demande de présentation a bien été enregistrée.",
    FormKind.DIAGNOSTIC: "Votre demande de diagnostic a bien été enregistrée.",
    FormKind.RENDEZ_VOUS_INVESTISSEUR: "Votre demande de rendez-vous a bien été transmise à notre équipe investisseurs.",
    FormKind.PRESENTATION_PROGRAMME: "Votre demande de la présentation du Programme a bien été enregistrée.",
    FormKind.CAMPUS_TOUR: "Votre invitation du Campus Tour a bien été enregistrée.",
    FormKind.AMBASSADEUR: "Votre candidature d'ambassadeur a bien été enregistrée.",
    FormKind.NMVF: "Votre candidature au Bootcamp industriel NMVF a bien été enregistrée. Le NMVF est gratuit.",
    FormKind.PARTENARIAT: "Votre proposition de partenariat a bien été enregistrée.",
    FormKind.CFD_INVESTISSEUR: (
        "Votre inscription a bien été enregistrée : vous serez informé de l'ouverture de Cash-Flow Direct aux investisseurs. "
        "Elle n'engage personne et ne donne lieu à aucune collecte d'argent."
    ),
}

PACK_PENDING_MESSAGE = "Le Pack Maturité 2027 vous sera envoyé par courriel dès sa publication."


def submit_form(kind: str, data: dict) -> tuple[FormSubmission, dict]:
    kind = FormKind(kind)
    payload = {k: v for k, v in data.items() if k not in TECHNICAL_FIELDS}
    address = routing_email(RoutingScope.FORM, kind)
    extra: dict = {}
    with transaction.atomic():
        submission = _create_with_reference(
            FormSubmission,
            kind=kind,
            full_name=payload["full_name"],
            email=payload["email"],
            payload=payload,
            consent_at=timezone.now(),
            ip_hash=hash_ip(client_ip()),
            routed_to=address,
        )
        _notify_team(
            address,
            f"[Formulaire] {kind.label} · {submission.reference}",
            [("Référence", submission.reference), ("Formulaire", kind.label)]
            + [(FIELD_LABELS.get(k, k), f"\n{v}" if isinstance(v, str) and len(v) > 120 else v) for k, v in payload.items()],
            f"/admin/formulaires?id={submission.id}",
        )
        ack_extra = ACKNOWLEDGMENT_DELAY
        if kind == FormKind.PACK_MATURITE:
            release = current_pack_release(usable_only=True)
            if release:
                link = pack_download_url(submission)
                extra = {"pack_available": True, "download_url": link}
                ack_extra = f"Téléchargez le Pack Maturité 2027 (lien valable 30 jours) : {link}"
                submission.document_sent_at = timezone.now()
                submission.save(update_fields=["document_sent_at"])
            else:
                extra = {"pack_available": False, "download_url": None}
                ack_extra = PACK_PENDING_MESSAGE
        _acknowledge(submission.email, f"{kind.label} : demande reçue", FORM_ACKNOWLEDGMENT[kind], submission.reference, ack_extra)
    return submission, extra


# --- Pack Maturite 2027 -------------------------------------------------------------------------------------------------


def current_pack_release(*, usable_only: bool = False) -> PackMaturityRelease | None:
    release = PackMaturityRelease.objects.select_related("document").first()
    if release and usable_only and not release.document.is_usable:
        return None
    return release


def pack_availability() -> dict:
    """Etat public du Pack Maturite 2027 : le site n'affiche le bouton de telechargement que s'il est publie."""
    release = current_pack_release(usable_only=True)
    return {"available": release is not None, "published_at": to_json_value(release.published_at) if release else None}


def pack_download_url(submission: FormSubmission) -> str:
    token = signing.dumps({"r": str(submission.id)}, salt=_SALT_PACK, compress=True)
    return _site_url(f"/api/v1/formulaires/pack-maturite/telechargement?jeton={token}")


def resolve_pack_download(token: str | None):
    """Jeton signe (30 jours) d'une demande non anonymisee -> contenu du PDF publie."""
    from core.storage import retrieve_decrypted_document

    try:
        payload = signing.loads(token or "", salt=_SALT_PACK, max_age=PACK_LINK_MAX_AGE)
    except signing.BadSignature as exc:
        raise NotFoundError("Lien de telechargement invalide ou expire.") from exc
    exists = FormSubmission.objects.filter(id=payload.get("r"), kind=FormKind.PACK_MATURITE, anonymized_at__isnull=True).exists()
    release = current_pack_release(usable_only=True)
    if not exists or not release:
        raise NotFoundError("Lien de telechargement invalide ou expire.")
    return retrieve_decrypted_document(release.document.storage_key), release.document


def publish_pack(data: bytes, original_name: str, user_id: str) -> dict:
    from core.storage import detect_mime
    from documents.services import upload_document

    if detect_mime(data) != "application/pdf":
        raise ValidationError("Le Pack Maturite 2027 doit etre un fichier PDF.")
    document = upload_document(data, original_name, user_id, "PUBLIC")
    with transaction.atomic():
        release = PackMaturityRelease.objects.create(document=document, published_by_id=user_id)
        write_audit_log(user_id=user_id, action="contact.pack.publish", resource_type="PackMaturityRelease", resource_id=release.id)
        from contact import tasks

        transaction.on_commit(lambda: tasks.dispatch_pack_maturity.delay())
    return pack_status()


def dispatch_pending_pack() -> int:
    """Envoie le lien du PDF a chaque demande encore en attente ; idempotent (rejoue par Celery beat)."""
    if not current_pack_release(usable_only=True):
        return 0
    sent = 0
    pending = FormSubmission.objects.filter(kind=FormKind.PACK_MATURITE, document_sent_at__isnull=True, anonymized_at__isnull=True)
    for submission in pending.iterator():
        with transaction.atomic():
            claimed = FormSubmission.objects.filter(id=submission.id, document_sent_at__isnull=True).update(
                document_sent_at=timezone.now(), last_activity_at=timezone.now()
            )
            if not claimed:
                continue
            enqueue_external_email(
                email=submission.email,
                title="Le Pack Maturité 2027 est disponible",
                body=(
                    "Vous avez demandé le Pack Maturité 2027 de Génération Contenu Local "
                    f"(référence {submission.reference}).\n\nTéléchargez-le ici (lien valable 30 jours) : "
                    f"{pack_download_url(submission)}"
                ),
            )
            sent += 1
    return sent


def pack_status() -> dict:
    release = current_pack_release()
    pending = FormSubmission.objects.filter(kind=FormKind.PACK_MATURITE, document_sent_at__isnull=True, anonymized_at__isnull=True).count()
    return {
        "release": (
            {
                "id": str(release.id),
                "published_at": to_json_value(release.published_at),
                "document_id": str(release.document_id),
                "original_name": release.document.original_name,
                "size_bytes": release.document.size_bytes,
                "scan_status": release.document.scan_status,
            }
            if release
            else None
        ),
        "pending_requests": pending,
        "sent_requests": FormSubmission.objects.filter(kind=FormKind.PACK_MATURITE, document_sent_at__isnull=False).count(),
    }


# --- Abonnements (double consentement) --------------------------------------------------------------------------------

LIST_TITLES = {
    NewsletterList.ACTUALITES: "les actualités",
    NewsletterList.AGENDA: "l'agenda des événements",
    NewsletterList.INDEX_LSO: "l'avis d'ouverture de l'index public des Licences Sociales d'Opérer",
}


def confirmation_token(subscription: NewsletterSubscription) -> str:
    return signing.dumps({"s": str(subscription.id)}, salt=_SALT_CONFIRM, compress=True)


def unsubscribe_token(subscription: NewsletterSubscription) -> str:
    """Sans expiration : chaque envoi a la liste doit porter ce lien de desinscription."""
    return signing.dumps({"s": str(subscription.id)}, salt=_SALT_UNSUBSCRIBE, compress=True)


def unsubscribe_url(subscription: NewsletterSubscription) -> str:
    return _site_url(f"/formulaires/newsletter/desinscription?jeton={unsubscribe_token(subscription)}")


def _send_confirmation(subscription: NewsletterSubscription) -> None:
    link = _site_url(f"/formulaires/newsletter/confirmation?jeton={confirmation_token(subscription)}")
    enqueue_external_email(
        email=subscription.email,
        title="Confirmez votre inscription",
        body=(
            f"Vous avez demandé à recevoir {LIST_TITLES[subscription.list]} de Génération Contenu Local par courriel.\n\n"
            f"Pour confirmer, ouvrez ce lien (valable 7 jours) : {link}\n\n"
            "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : vous ne recevrez rien."
        ),
    )
    subscription.confirmation_sent_at = timezone.now()
    subscription.save(update_fields=["confirmation_sent_at", "updated_at"])


def subscribe(list_name: str, email: str, full_name: str = "", organization: str = "") -> None:
    """Reponse identique quel que soit l'etat de l'adresse : aucune enumeration possible."""
    now = timezone.now()
    if list_name != NewsletterList.INDEX_LSO:
        full_name = organization = ""
    with transaction.atomic():
        subscription, created = NewsletterSubscription.objects.select_for_update().get_or_create(
            list=list_name, email=email, defaults={"consent_at": now, "full_name": full_name, "organization": organization}
        )
        if subscription.status == SubscriptionStatus.CONFIRMED:
            return
        if subscription.status == SubscriptionStatus.UNSUBSCRIBED:
            subscription.status = SubscriptionStatus.PENDING
            subscription.consent_at = now
            subscription.unsubscribed_at = None
            subscription.save(update_fields=["status", "consent_at", "unsubscribed_at", "updated_at"])
        elif (
            not created
            and subscription.confirmation_sent_at
            and ((now - subscription.confirmation_sent_at).total_seconds() < CONFIRMATION_RESEND_DELAY)
        ):
            return  # confirmation deja envoyee il y a moins de 10 minutes
        else:
            subscription.consent_at = now
            subscription.save(update_fields=["consent_at", "updated_at"])
        _send_confirmation(subscription)


def _load_subscription(token: str, salt: str, max_age: int | None) -> NewsletterSubscription:
    try:
        payload = signing.loads(token, salt=salt, max_age=max_age)
        subscription = NewsletterSubscription.objects.filter(id=uuid.UUID(str(payload.get("s")))).first()
    except (signing.BadSignature, ValueError, TypeError) as exc:
        raise NotFoundError("Lien invalide ou expire.") from exc
    if not subscription:
        raise NotFoundError("Lien invalide ou expire.")
    return subscription


def confirm_subscription(token: str) -> NewsletterSubscription:
    subscription = _load_subscription(token, _SALT_CONFIRM, CONFIRMATION_MAX_AGE)
    if subscription.status == SubscriptionStatus.UNSUBSCRIBED:
        raise NotFoundError("Lien invalide ou expire.")
    if subscription.status == SubscriptionStatus.PENDING:
        subscription.status = SubscriptionStatus.CONFIRMED
        subscription.confirmed_at = timezone.now()
        subscription.save(update_fields=["status", "confirmed_at", "updated_at"])
        enqueue_external_email(
            email=subscription.email,
            title="Inscription confirmée",
            body=(
                f"Votre inscription est confirmée : vous recevrez {LIST_TITLES[subscription.list]} de Génération Contenu "
                f"Local par courriel.\n\nPour vous désinscrire à tout moment : {unsubscribe_url(subscription)}"
            ),
        )
    return subscription


def unsubscribe(token: str) -> NewsletterSubscription:
    subscription = _load_subscription(token, _SALT_UNSUBSCRIBE, None)
    if subscription.status != SubscriptionStatus.UNSUBSCRIBED:
        subscription.status = SubscriptionStatus.UNSUBSCRIBED
        subscription.unsubscribed_at = timezone.now()
        subscription.save(update_fields=["status", "unsubscribed_at", "updated_at"])
    return subscription


def subscription_json(s: NewsletterSubscription) -> dict:
    return model_dict(s, only=("id", "list", "email", "status", "consent_at", "confirmed_at", "unsubscribed_at", "created_at"))


def list_subscriptions(list_name: str | None, status: str | None):
    qs = NewsletterSubscription.objects.all()
    if list_name:
        qs = qs.filter(list=list_name)
    if status:
        qs = qs.filter(status=status)
    return qs


# --- Demandes d'invitation (B10) -----------------------------------------------------------------------------------------


def _parse_uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError):
        return None


def _is_open(event: Event, now) -> bool:
    """Ouvert aux demandes : publie dans l'agenda (regles de projects.events), non annule ni termine, pas encore commence."""
    return (
        event.is_published
        and event.start_date is not None
        and event.status in (EventStatus.PLANNED, EventStatus.ONGOING)
        and event.start_date > now
    )


def open_event(event_id) -> Event:
    """Evenement a venir de l'agenda public ; 404 s'il est inconnu, non publie, passe, annule ou termine."""
    from projects.events import public_events_queryset

    pk = _parse_uuid(event_id)
    event = public_events_queryset().filter(id=pk).first() if pk else None
    if not event:
        raise NotFoundError("Événement introuvable.")
    if not _is_open(event, timezone.now()):
        raise NotFoundError("Cet événement n'est plus ouvert aux demandes d'invitation.")
    return event


def event_json(event: Event) -> dict:
    return model_dict(event, only=("id", "name", "type", "location", "city", "start_date", "end_date", "description", "status"))


def request_invitation(event: Event, data: dict) -> EventInvitationRequest:
    existing = EventInvitationRequest.objects.filter(
        event=event, email=data["email"], status=InvitationStatus.PENDING, anonymized_at__isnull=True
    ).first()
    if existing:
        return existing  # demande deja en attente : aucun doublon, meme reponse
    address = routing_email(RoutingScope.FORM, INVITATION_ROUTING_CODE)
    with transaction.atomic():
        invitation = _create_with_reference(
            EventInvitationRequest,
            event=event,
            full_name=data["full_name"],
            institution=data["institution"],
            function=data["function"],
            email=data["email"],
            motive=data["motive"],
            consent_at=timezone.now(),
            ip_hash=hash_ip(client_ip()),
        )
        _notify_team(
            address,
            f"[Invitation] {event.name} · {invitation.reference}",
            [
                ("Référence", invitation.reference),
                ("Événement", event.name),
                ("Nom", invitation.full_name),
                ("Institution", invitation.institution),
                ("Fonction", invitation.function),
                ("Courriel", invitation.email),
                ("Motif", f"\n{invitation.motive}"),
            ],
            f"/admin/invitations?evenement={event.id}",
        )
        _acknowledge(
            invitation.email,
            "Demande d'invitation reçue",
            "Votre demande d'invitation a bien été enregistrée. Le Programme examine chaque demande selon le public visé "
            "et le nombre de places disponibles ; vous recevrez sa réponse par courriel.",
            invitation.reference,
        )
    return invitation


def _format_event_date(event: Event) -> str:
    if not event.start_date:
        return "date à confirmer"
    start = timezone.localtime(event.start_date)
    return f"{start:%d/%m/%Y} à {start:%H:%M}"


def decide_invitation(invitation_id, decision: str, notes: str | None, user_id: str) -> EventInvitationRequest:
    pk = _parse_uuid(invitation_id)
    with transaction.atomic():
        invitation = EventInvitationRequest.objects.select_for_update().select_related("event").filter(id=pk).first() if pk else None
        if not invitation or invitation.anonymized_at:
            raise NotFoundError("Demande d'invitation introuvable.")
        if invitation.status != InvitationStatus.PENDING:
            raise ConflictError("Cette demande a deja ete traitee.")
        now = timezone.now()
        invitation.status = decision
        invitation.decided_at = now
        invitation.decided_by_id = user_id
        invitation.last_activity_at = now
        if notes is not None:
            invitation.admin_notes = notes
        event = invitation.event
        if decision == InvitationStatus.ACCEPTED:
            location = f", {event.location}" if event.location else ""
            enqueue_external_email(
                email=invitation.email,
                title=f"Invitation nominative : {event.name}",
                body=(
                    f"Madame, Monsieur {invitation.full_name},\n\n"
                    f"Le Programme Génération Contenu Local a le plaisir de vous inviter à l'événement « {event.name} », "
                    f"le {_format_event_date(event)}{location}.\n\n"
                    f"Cette invitation est nominative et personnelle ({invitation.institution}, {invitation.function}). "
                    f"Elle vous sera demandée à l'accueil. Référence : {invitation.reference}."
                ),
            )
            invitation.invitation_sent_at = now
        else:
            enqueue_external_email(
                email=invitation.email,
                title=f"Votre demande d'invitation : {event.name}",
                body=(
                    f"Nous vous remercions pour votre demande d'invitation à l'événement « {event.name} » "
                    f"(référence {invitation.reference}). Compte tenu du public visé et du nombre de places disponibles, "
                    "elle n'a pas pu être retenue. Les prochains événements sont publiés dans l'Agenda des événements."
                ),
            )
        invitation.save()
        write_audit_log(
            user_id=user_id,
            action="contact.invitation.decide",
            resource_type="EventInvitationRequest",
            resource_id=invitation.id,
            after={"status": decision},
        )
    return invitation


def invitation_json(i: EventInvitationRequest) -> dict:
    data = model_dict(i, exclude=("ip_hash", "decided_by"))
    data["event_name"] = i.event.name
    return data


def list_invitations(event_id, status: str | None):
    qs = EventInvitationRequest.objects.select_related("event")
    if event_id:
        pk = _parse_uuid(event_id)
        if not pk:
            raise ValidationError("Identifiant d'evenement invalide.")
        qs = qs.filter(event_id=pk)
    if status:
        qs = qs.filter(status=status)
    return qs


def events_with_invitations() -> list[dict]:
    events = Event.objects.annotate(
        pending=Count("invitation_requests", filter=Q(invitation_requests__status=InvitationStatus.PENDING)),
        accepted=Count("invitation_requests", filter=Q(invitation_requests__status=InvitationStatus.ACCEPTED)),
        refused=Count("invitation_requests", filter=Q(invitation_requests__status=InvitationStatus.REFUSED)),
    ).order_by("-start_date", "-created_at")
    now = timezone.now()
    return [
        {
            **event_json(e),
            "is_open": _is_open(e, now),
            "requests": {"pending": e.pending, "accepted": e.accepted, "refused": e.refused},
        }
        for e in events[:200]
    ]


# --- Administration des messages et demandes ----------------------------------------------------------------------------


def message_json(m: ContactMessage) -> dict:
    data = model_dict(m, exclude=("ip_hash",))
    data["assigned_to_name"] = m.assigned_to.full_name if m.assigned_to_id and m.assigned_to else None
    return data


def list_messages(subject: str | None, status: str | None, search: str | None):
    qs = ContactMessage.objects.select_related("assigned_to")
    if subject:
        qs = qs.filter(subject=subject)
    if status:
        qs = qs.filter(status=status)
    if search:
        qs = qs.filter(Q(full_name__icontains=search) | Q(email__icontains=search) | Q(reference__icontains=search))
    return qs


def get_message(message_id) -> ContactMessage:
    pk = _parse_uuid(message_id)
    message = ContactMessage.objects.select_related("assigned_to").filter(id=pk).first() if pk else None
    if not message:
        raise NotFoundError("Message introuvable.")
    return message


def assignable_users() -> list[dict]:
    users = User.objects.filter(roles__role="ADMIN", roles__guichet__isnull=True, status="ACTIVE").distinct().order_by("full_name")
    return [{"id": str(u.id), "full_name": u.full_name, "email": u.email} for u in users]


def update_message(message_id, data: dict, user_id: str) -> ContactMessage:
    message = get_message(message_id)
    if message.anonymized_at:
        raise ConflictError("Ce message a ete anonymise (duree de conservation ecoulee).")
    before = {"status": message.status, "assigned_to_id": str(message.assigned_to_id or ""), "routed_to": message.routed_to}
    if "assigned_to_id" in data:
        assignee_id = data["assigned_to_id"]
        if assignee_id and not any(u["id"] == str(assignee_id) for u in assignable_users()):
            raise ValidationError("Seul un administrateur actif peut se voir attribuer un message.")
        message.assigned_to_id = assignee_id
        if assignee_id and message.status == MessageStatus.NEW:
            message.status = MessageStatus.IN_PROGRESS
    if "routed_to" in data:
        message.routed_to = data["routed_to"]
    if "admin_notes" in data:
        message.admin_notes = data["admin_notes"]
    if "status" in data:
        message.status = data["status"]
    message.closed_at = timezone.now() if message.status == MessageStatus.CLOSED else None
    message.last_activity_at = timezone.now()
    message.save()
    write_audit_log(
        user_id=user_id,
        action="contact.message.update",
        resource_type="ContactMessage",
        resource_id=message.id,
        before=before,
        after={"status": message.status, "assigned_to_id": str(message.assigned_to_id or ""), "routed_to": message.routed_to},
    )
    return get_message(message.id)


def submission_json(s: FormSubmission) -> dict:
    return model_dict(s, exclude=("ip_hash",))


def list_submissions(kind: str | None, status: str | None):
    qs = FormSubmission.objects.all()
    if kind:
        qs = qs.filter(kind=kind)
    if status:
        qs = qs.filter(status=status)
    return qs


def update_submission(submission_id, data: dict, user_id: str) -> FormSubmission:
    pk = _parse_uuid(submission_id)
    submission = FormSubmission.objects.filter(id=pk).first() if pk else None
    if not submission:
        raise NotFoundError("Demande introuvable.")
    if submission.anonymized_at:
        raise ConflictError("Cette demande a ete anonymisee (duree de conservation ecoulee).")
    before = submission.status
    if "status" in data:
        submission.status = data["status"]
    if "admin_notes" in data:
        submission.admin_notes = data["admin_notes"]
    submission.closed_at = timezone.now() if submission.status == MessageStatus.CLOSED else None
    submission.last_activity_at = timezone.now()
    submission.save()
    write_audit_log(
        user_id=user_id,
        action="contact.submission.update",
        resource_type="FormSubmission",
        resource_id=submission.id,
        before={"status": before},
        after={"status": submission.status},
    )
    return submission


# --- Exports CSV ---------------------------------------------------------------------------------------------------------


def _csv_cell(value) -> str:
    """Neutralise l'injection de formules (=, +, -, @) a l'ouverture dans un tableur."""
    text = "" if value is None else str(value)
    return f"'{text}" if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


def _csv(rows: list[list]) -> bytes:
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";", lineterminator="\r\n")
    for row in rows:
        writer.writerow([_csv_cell(v) for v in row])
    return ("﻿" + buffer.getvalue()).encode("utf-8")


def submissions_csv(kind: str | None, status: str | None) -> bytes:
    submissions = list(list_submissions(kind, status)[:10000])
    keys: list[str] = []
    for s in submissions:
        for key in s.payload:
            if key not in keys and key not in ("full_name", "email"):
                keys.append(key)
    header = ["Référence", "Formulaire", "Date", "Statut", "Nom", "Courriel"] + [FIELD_LABELS.get(k, k) for k in keys]
    header += ["Envoi du document", "Notes internes"]
    rows = [header]
    for s in submissions:
        rows.append(
            [
                s.reference,
                FormKind(s.kind).label,
                to_json_value(s.created_at),
                MessageStatus(s.status).label,
                s.full_name,
                s.email,
                *[s.payload.get(k, "") for k in keys],
                to_json_value(s.document_sent_at) or "",
                s.admin_notes,
            ]
        )
    return _csv(rows)


def subscriptions_csv(list_name: str | None, status: str | None) -> bytes:
    rows = [["Liste", "Courriel", "Statut", "Consentement", "Confirmation", "Désinscription"]]
    for s in list_subscriptions(list_name, status)[:50000]:
        rows.append(
            [
                NewsletterList(s.list).label,
                s.email,
                SubscriptionStatus(s.status).label,
                to_json_value(s.consent_at),
                to_json_value(s.confirmed_at) or "",
                to_json_value(s.unsubscribed_at) or "",
            ]
        )
    return _csv(rows)
