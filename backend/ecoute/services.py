"""
Services du dispositif d'ecoute et de soutien.

Journal d'audit : chaque acces d'un membre de l'equipe a une demande (liste, dossier, ecriture) est
journalise avec son auteur et la date, jamais avec le contenu ni l'identite du demandeur. Le depot
d'une demande et l'inscription a un atelier par un etudiant ne sont PAS ecrits dans le journal
general (lisible par l'administration) : ils y revelerait qu'un etudiant a demande du soutien.
"""

import secrets
from datetime import timedelta
from statistics import median

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone

from accounts.models import User, UserRoleAssignment
from core import cellule_ecoute
from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType
from core.errors import ConflictError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.serialization import to_json_value
from ecoute.access import LISTENING_ROLE, lookup, seal, unseal
from ecoute.models import (
    Callback,
    FollowNote,
    OrientationResource,
    Referral,
    RequesterSpace,
    RequestPurpose,
    RequestStatus,
    SupportRequest,
    Workshop,
    WorkshopRegistration,
    WorkshopStatus,
)
from notifications.services import enqueue_notification

LINE = {
    # Note GCL-SITE-2026-11-SM : numero dedie de la cellule (decision du 12 novembre 2026), WhatsApp 24 h/24 ;
    # horaires des appels classiques non valides, donc non affiches.
    "phone": cellule_ecoute.PHONE_INTL,
    "phone_href": cellule_ecoute.PHONE_HREF,
    "email": cellule_ecoute.EMAIL,
    "availability": cellule_ecoute.AVAILABILITY,
    "danger": "En cas de danger immédiat, contactez un service d'urgences.",
    "confidentiality": (
        "Ce que vous confiez à l'équipe d'écoute n'a aucun lien avec votre évaluation, vos livrables ni votre bourse. "
        "Votre demande est transmise uniquement à l'équipe d'écoute (psychologues et assistants sociaux)."
    ),
}
GUIDE_HREF = "/telechargements/Les_Obstacles_qui_vous_attendent_Guide_Etudiant-Chercheur_GCL.pdf"
RESOURCES = [
    {
        "code": "GUIDE-CHAP7",
        "title": "Chapitre 7 du guide « Les obstacles qui vous attendent » : le dispositif d'écoute et de soutien",
        "status": "COMING_SOON",
        "href": None,
    },
    {
        "code": "GUIDE-ANNEXE-E",
        "title": "Annexe E du guide « Les obstacles qui vous attendent » : « Mon plan de soutien personnel »",
        "status": "COMING_SOON",
        "href": None,
    },
    {
        "code": "GUIDE-COMPLET",
        "title": "Guide « Les obstacles qui vous attendent » (version complète)",
        "status": "AVAILABLE",
        "href": GUIDE_HREF,
    },
]
SCOPE_REQUEST = "ecoute-request"
SCOPE_WORKSHOP = "ecoute-workshop"
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
# Delai cible de prise en charge d'une nouvelle demande (alerte du tableau de bord interne).
TAKE_IN_CHARGE_WITHIN = timedelta(hours=24)
# Regle commune (p. 203) : aucun resultat portant sur moins de 5 personnes hors de l'equipe.
SMALL_CELL = 5
NOT_FOUND = "Demande introuvable."


def _now():
    return timezone.now()


def _iso(value):
    return to_json_value(value)


def space_for(auth: AuthContext) -> str:
    roles = set(auth.roles)
    if roles & {"STUDENT", "RESEARCHER"}:
        return RequesterSpace.ETUDIANT
    if "RESEARCH_CENTER" in roles:
        return RequesterSpace.LABORATOIRE
    return RequesterSpace.ENCADREUR


def _reference() -> str:
    return "ECO-" + "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))


def _identity(user_id) -> dict:
    user = User.objects.filter(id=user_id).only("id", "full_name", "email", "phone").first()
    if not user:
        raise NotFoundError("Compte introuvable.")
    return {"user_id": str(user.id), "full_name": user.full_name, "email": user.email, "phone": user.phone or ""}


def team_member_ids() -> list:
    return list(UserRoleAssignment.objects.filter(role=LISTENING_ROLE, user__status="ACTIVE").values_list("user_id", flat=True))


def _audit(auth: AuthContext, action: str, resource_type: str, resource_id=None, after=None) -> None:
    write_audit_log(user_id=auth.user_id, action=action, resource_type=resource_type, resource_id=resource_id, after=after)


# --- Cote demandeur (etudiants, chercheurs, encadreurs, laboratoires) ----------------------------------------


def my_space(auth: AuthContext) -> dict:
    mine = SupportRequest.objects.filter(requester_lookup=lookup(SCOPE_REQUEST, auth.user_id)).order_by("-created_at")
    my_key = lookup(SCOPE_WORKSHOP, auth.user_id)
    registered = set(WorkshopRegistration.objects.filter(participant_lookup=my_key).values_list("workshop_id", flat=True))
    workshops = Workshop.objects.filter(status=WorkshopStatus.PLANNED, starts_at__gte=_now() - timedelta(hours=3)).annotate(
        registered_count=Count("registrations")
    )
    return {
        "line": LINE,
        "space": space_for(auth),
        "can_ask_advice": space_for(auth) != RequesterSpace.ETUDIANT,
        "requests": [
            {
                "id": str(r.id),
                "reference": r.reference,
                "status": r.status,
                "channel": r.channel,
                "created_at": _iso(r.created_at),
            }
            for r in mine[:20]
        ],
        "workshops": [
            {
                **_workshop_public(w),
                "registered": w.id in registered,
                "full": w.registered_count >= w.capacity and w.id not in registered,
            }
            for w in workshops
        ],
        "resources": RESOURCES,
    }


def _workshop_public(w: Workshop) -> dict:
    return {
        "id": str(w.id),
        "kind": w.kind,
        "title": w.title,
        "description": w.description,
        "starts_at": _iso(w.starts_at),
        "duration_minutes": w.duration_minutes,
        "location": w.location,
        "capacity": w.capacity,
        "status": w.status,
    }


def create_request(auth: AuthContext, data: dict) -> dict:
    space = space_for(auth)
    purpose = data.get("purpose") or RequestPurpose.SELF
    if space == RequesterSpace.ETUDIANT:
        purpose = RequestPurpose.SELF
    identity = _identity(auth.user_id)
    message = (data.get("message") or "").strip()
    for _ in range(5):
        try:
            with transaction.atomic():
                request = SupportRequest.objects.create(
                    reference=_reference(),
                    requester_encrypted=seal(identity),
                    requester_lookup=lookup(SCOPE_REQUEST, auth.user_id),
                    space=space,
                    purpose=purpose,
                    contact_encrypted=seal(data["contact"].strip()),
                    preferred_time=data["preferred_time"],
                    channel=data["channel"],
                    message_encrypted=seal(message) if message else "",
                )
                # Seule l'equipe d'ecoute est prevenue, sans aucun contenu ni nom.
                for member_id in team_member_ids():
                    enqueue_notification(
                        user_id=member_id,
                        type=NotificationType.STATUS_CHANGED,
                        channel=NotificationChannel.IN_APP,
                        title="Nouvelle demande de soutien",
                        body="Une nouvelle demande est arrivée dans le tableau de bord d'écoute.",
                    )
            break
        except IntegrityError:
            continue
    else:
        raise ConflictError("Enregistrement impossible, veuillez réessayer.")
    return {"id": str(request.id), "reference": request.reference, "status": request.status, "created_at": _iso(request.created_at)}


def _open_workshop(workshop_id) -> Workshop:
    workshop = Workshop.objects.select_for_update().filter(id=workshop_id, status=WorkshopStatus.PLANNED).first()
    if not workshop:
        raise NotFoundError("Atelier introuvable.")
    return workshop


@transaction.atomic
def register_workshop(auth: AuthContext, workshop_id) -> dict:
    workshop = _open_workshop(workshop_id)
    key = lookup(SCOPE_WORKSHOP, auth.user_id)
    if workshop.registrations.filter(participant_lookup=key).exists():
        return {"registered": True}
    if workshop.registrations.count() >= workshop.capacity:
        raise ConflictError("Cet atelier est complet.")
    identity = _identity(auth.user_id)
    WorkshopRegistration.objects.create(
        workshop=workshop, participant_encrypted=seal({**identity, "space": space_for(auth)}), participant_lookup=key
    )
    return {"registered": True}


@transaction.atomic
def unregister_workshop(auth: AuthContext, workshop_id) -> dict:
    workshop = _open_workshop(workshop_id)
    workshop.registrations.filter(participant_lookup=lookup(SCOPE_WORKSHOP, auth.user_id)).delete()
    return {"registered": False}


# --- Cote equipe d'ecoute ---------------------------------------------------------------------------------


def _user_name(user_id) -> str | None:
    if not user_id:
        return None
    user = User.objects.filter(id=user_id).only("full_name").first()
    return user.full_name if user else None


def _request_summary(r: SupportRequest) -> dict:
    requester = unseal(r.requester_encrypted, {})
    overdue = r.status == RequestStatus.NEW and _now() - r.created_at > TAKE_IN_CHARGE_WITHIN
    return {
        "id": str(r.id),
        "reference": r.reference,
        "requester_name": requester.get("full_name"),
        "space": r.space,
        "purpose": r.purpose,
        "channel": r.channel,
        "preferred_time": r.preferred_time,
        "contact": unseal(r.contact_encrypted, ""),
        "status": r.status,
        "theme": r.theme or None,
        "assigned_to": {"id": str(r.assigned_to_id), "full_name": _user_name(r.assigned_to_id)} if r.assigned_to_id else None,
        "overdue": overdue,
        "created_at": _iso(r.created_at),
        "taken_in_charge_at": _iso(r.taken_in_charge_at),
        "closed_at": _iso(r.closed_at),
    }


def team_list(auth: AuthContext, *, status: str | None = None, mine: bool = False) -> list[dict]:
    qs = SupportRequest.objects.order_by("-created_at")
    if status in RequestStatus.values:
        qs = qs.filter(status=status)
    if mine:
        qs = qs.filter(assigned_to_id=auth.user_id)
    _audit(auth, "ecoute.requests_list", "EcouteSupportRequest")
    return [_request_summary(r) for r in qs[:500]]


def _get(request_id, *, lock: bool = False) -> SupportRequest:
    qs = SupportRequest.objects.all()
    if lock:
        qs = qs.select_for_update()
    request = qs.filter(id=request_id).first()
    if not request:
        raise NotFoundError(NOT_FOUND)
    return request


def team_detail(auth: AuthContext, request_id) -> dict:
    r = _get(request_id)
    _audit(auth, "ecoute.dossier_read", "EcouteSupportRequest", r.id)
    return _detail(r)


def _detail(r: SupportRequest) -> dict:
    requester = unseal(r.requester_encrypted, {})
    return {
        **_request_summary(r),
        "requester": requester,
        "message": unseal(r.message_encrypted, ""),
        "callbacks": [
            {
                "id": str(c.id),
                "outcome": c.outcome,
                "note": unseal(c.note_encrypted, ""),
                "by": _user_name(c.by_id),
                "created_at": _iso(c.created_at),
            }
            for c in r.callbacks.order_by("created_at")
        ],
        "notes": [
            {
                "id": str(n.id),
                "kind": n.kind,
                "content": unseal(n.content_encrypted, ""),
                "author": _user_name(n.author_id),
                "created_at": _iso(n.created_at),
            }
            for n in r.notes.order_by("created_at")
        ],
        "referrals": [
            {
                "id": str(x.id),
                "resource": _resource_dict(x.resource),
                "note": unseal(x.note_encrypted, ""),
                "by": _user_name(x.by_id),
                "created_at": _iso(x.created_at),
            }
            for x in r.referrals.select_related("resource").order_by("created_at")
        ],
    }


def _take_in_charge(r: SupportRequest) -> None:
    if not r.taken_in_charge_at:
        r.taken_in_charge_at = _now()


@transaction.atomic
def team_update(auth: AuthContext, request_id, data: dict) -> dict:
    r = _get(request_id, lock=True)
    changed = []
    if "assigned_to_id" in data:
        member = data["assigned_to_id"]
        if member and not UserRoleAssignment.objects.filter(user_id=member, role=LISTENING_ROLE).exists():
            raise ValidationError("Seul un membre de l'équipe d'écoute peut recevoir une demande.")
        r.assigned_to_id = member
        changed.append("assigned_to")
    if data.get("theme") is not None:
        r.theme = data["theme"]
        changed.append("theme")
    if data.get("status"):
        status = data["status"]
        r.status = status
        if status in (RequestStatus.IN_PROGRESS, RequestStatus.REFERRED):
            _take_in_charge(r)
        r.closed_at = _now() if status == RequestStatus.CLOSED else None
        changed.append("status")
    r.save()
    # Le journal porte les colonnes modifiees et le statut, jamais le contenu.
    _audit(auth, "ecoute.dossier_update", "EcouteSupportRequest", r.id, {"fields": changed, "status": r.status})
    return _detail(r)


@transaction.atomic
def add_callback(auth: AuthContext, request_id, data: dict) -> dict:
    r = _get(request_id, lock=True)
    Callback.objects.create(request=r, by_id=auth.user_id, outcome=data["outcome"], note_encrypted=seal((data.get("note") or "").strip()))
    _take_in_charge(r)
    if r.status == RequestStatus.NEW:
        r.status = RequestStatus.IN_PROGRESS
    r.save()
    _audit(auth, "ecoute.callback", "EcouteSupportRequest", r.id)
    return _detail(r)


@transaction.atomic
def add_note(auth: AuthContext, request_id, data: dict) -> dict:
    r = _get(request_id, lock=True)
    FollowNote.objects.create(request=r, author_id=auth.user_id, kind=data["kind"], content_encrypted=seal(data["content"].strip()))
    _take_in_charge(r)
    r.save()
    _audit(auth, "ecoute.note_written", "EcouteSupportRequest", r.id, {"kind": data["kind"]})
    return _detail(r)


@transaction.atomic
def add_referral(auth: AuthContext, request_id, data: dict) -> dict:
    r = _get(request_id, lock=True)
    resource = OrientationResource.objects.filter(id=data["resource_id"]).first()
    if not resource:
        raise NotFoundError("Structure introuvable dans l'annuaire.")
    Referral.objects.create(request=r, resource=resource, by_id=auth.user_id, note_encrypted=seal((data.get("note") or "").strip()))
    _take_in_charge(r)
    if r.status in (RequestStatus.NEW, RequestStatus.IN_PROGRESS):
        r.status = RequestStatus.REFERRED
    r.save()
    _audit(auth, "ecoute.referral", "EcouteSupportRequest", r.id, {"resourceId": str(resource.id)})
    return _detail(r)


def team_members() -> list[dict]:
    users = User.objects.filter(id__in=team_member_ids()).order_by("full_name")
    return [{"id": str(u.id), "full_name": u.full_name} for u in users]


# --- Annuaire d'orientation -----------------------------------------------------------------------------------

RESOURCE_FIELDS = ("province", "city", "name", "kind", "phone", "email", "address", "notes", "active")


def _resource_dict(x: OrientationResource) -> dict:
    return {"id": str(x.id), **{f: getattr(x, f) for f in RESOURCE_FIELDS}, "referrals_count": getattr(x, "referrals_count", None)}


def list_resources(province: str | None = None) -> list[dict]:
    qs = OrientationResource.objects.annotate(referrals_count=Count("referrals"))
    if province:
        qs = qs.filter(province=province)
    return [_resource_dict(x) for x in qs]


def save_resource(auth: AuthContext, data: dict, resource_id=None) -> dict:
    if resource_id:
        resource = OrientationResource.objects.filter(id=resource_id).first()
        if not resource:
            raise NotFoundError("Structure introuvable.")
    else:
        resource = OrientationResource()
    for field in RESOURCE_FIELDS:
        if field in data:
            setattr(resource, field, data[field])
    resource.save()
    _audit(auth, "ecoute.directory_update", "EcouteOrientationResource", resource.id, {"name": resource.name})
    return _resource_dict(resource)


# --- Ateliers et groupes de parole ------------------------------------------------------------------------------

WORKSHOP_FIELDS = ("kind", "title", "description", "starts_at", "duration_minutes", "location", "capacity", "status")


def list_workshops() -> list[dict]:
    qs = Workshop.objects.annotate(
        registered_count=Count("registrations"), attended_count=Count("registrations", filter=Q(registrations__attended=True))
    ).order_by("-starts_at")
    return [{**_workshop_public(w), "registered_count": w.registered_count, "attended_count": w.attended_count} for w in qs]


def save_workshop(auth: AuthContext, data: dict, workshop_id=None) -> dict:
    if workshop_id:
        workshop = Workshop.objects.filter(id=workshop_id).first()
        if not workshop:
            raise NotFoundError("Atelier introuvable.")
    else:
        workshop = Workshop(created_by_id=auth.user_id)
    for field in WORKSHOP_FIELDS:
        if field in data:
            setattr(workshop, field, data[field])
    workshop.save()
    _audit(auth, "ecoute.workshop_update", "EcouteWorkshop", workshop.id, {"status": workshop.status})
    return workshop_detail(auth, workshop.id, audit=False)


def workshop_detail(auth: AuthContext, workshop_id, *, audit: bool = True) -> dict:
    workshop = Workshop.objects.filter(id=workshop_id).first()
    if not workshop:
        raise NotFoundError("Atelier introuvable.")
    if audit:
        _audit(auth, "ecoute.workshop_read", "EcouteWorkshop", workshop.id)
    regs = workshop.registrations.order_by("created_at")
    participants = []
    for reg in regs:
        who = unseal(reg.participant_encrypted, {})
        participants.append(
            {
                "id": str(reg.id),
                "full_name": who.get("full_name"),
                "email": who.get("email"),
                "space": who.get("space"),
                "attended": reg.attended,
                "registered_at": _iso(reg.created_at),
            }
        )
    return {**_workshop_public(workshop), "participants": participants}


@transaction.atomic
def record_attendance(auth: AuthContext, workshop_id, items: list[dict]) -> dict:
    workshop = Workshop.objects.select_for_update().filter(id=workshop_id).first()
    if not workshop:
        raise NotFoundError("Atelier introuvable.")
    for item in items:
        workshop.registrations.filter(id=item["registration_id"]).update(attended=item["attended"])
    _audit(auth, "ecoute.attendance", "EcouteWorkshop", workshop.id)
    return workshop_detail(auth, workshop.id, audit=False)


# --- Statistiques anonymes ----------------------------------------------------------------------------------------


def _mask(value: int, masked: bool):
    return None if masked and 0 < value < SMALL_CELL else value


def statistics(auth: AuthContext, year: int | None = None) -> dict:
    """
    Nombre de demandes, delais de prise en charge, themes principaux : aucune donnee nominative. Hors de
    l'equipe d'ecoute (coordonnateur), toute case de moins de 5 demandes est masquee (`null`).
    """
    masked = LISTENING_ROLE not in auth.roles
    qs = SupportRequest.objects.all()
    if year:
        qs = qs.filter(created_at__year=year)
    rows = list(qs.values("status", "space", "theme", "channel", "created_at", "taken_in_charge_at"))
    delays = [(r["taken_in_charge_at"] - r["created_at"]).total_seconds() / 3600 for r in rows if r["taken_in_charge_at"]]

    def counts(key, choices):
        return [{"value": c, "count": _mask(sum(1 for r in rows if r[key] == c), masked)} for c in choices]

    from ecoute.models import ContactChannel, Theme

    months: dict[str, int] = {}
    for r in rows:
        k = r["created_at"].strftime("%Y-%m")
        months[k] = months.get(k, 0) + 1
    workshops = Workshop.objects.all()
    if year:
        workshops = workshops.filter(starts_at__year=year)
    return {
        "year": year,
        "masked_below": SMALL_CELL if masked else None,
        "total": _mask(len(rows), masked),
        "by_status": counts("status", RequestStatus.values),
        "by_space": counts("space", RequesterSpace.values),
        "by_theme": counts("theme", Theme.values),
        "by_channel": counts("channel", ContactChannel.values),
        "by_month": [{"month": k, "count": _mask(v, masked)} for k, v in sorted(months.items())],
        "median_take_in_charge_hours": round(median(delays), 1) if len(delays) >= (SMALL_CELL if masked else 1) else None,
        "taken_in_charge_within_24h": _mask(sum(1 for d in delays if d <= 24), masked),
        "workshops_held": workshops.filter(status=WorkshopStatus.DONE).count(),
        "workshop_attendances": _mask(WorkshopRegistration.objects.filter(workshop__in=workshops, attended=True).count(), masked),
    }
