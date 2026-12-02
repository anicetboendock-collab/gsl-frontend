"""
Agenda des evenements du Programme (fiche B10 du dossier des contenus v1.8).

Regles de publication appliquees ici (et nulle part ailleurs) :
- seuls les evenements publies, dates et non annules sont visibles du public ;
- « A venir » / « Evenements passes » : bascule automatique a la fin de l'evenement
  (`end_date`, sinon `start_date`) ;
- seuls les intervenants confirmes sont publies ;
- aucun chiffre de participation n'est jamais expose.
"""
import uuid

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from core.audit import write_audit_log
from core.enums import EventStatus
from core.errors import NotFoundError, ValidationError
from core.serialization import model_dict, to_json_value
from projects.models import Event

AUDIENCES = ("ETUDIANTS", "PME", "ENTREPRISES")
EVENT_TYPES = (
    "LANCEMENT",
    "CAMPUS_TOUR",
    "JOURNEE_FOURNISSEURS",
    "JURY_SPECIAL",
    "BOOTCAMP",
    "ATELIER",
    # Note GCL-SITE-2026-11-TRA, section 6 : « Conference Nationale du Financement Participatif de la Recherche en
    # Sante » (ancien code FORUM_SANTE : le mot « Forum » n'est plus employe) et « Local Content Share Award -
    # Trophees du Contenu Local » (ancien code LOCAL_CONTENT_AWARDS) ; migration 0003 pour les evenements existants.
    "CONFERENCE_SANTE",
    "LOCAL_CONTENT_SHARE_AWARD",
    # Cap Contenu Local 2027 : publier un evenement de ce type ouvre les inscriptions de la page
    # /agenda/cap-contenu-local-2027 (interrupteur de la Coordination Generale, ferme tant qu'aucun n'est publie).
    "CAP_CONTENU_LOCAL",
    "AUTRE",
)
PERIODS = ("a-venir", "passes")

# Champs saisis par l'administration (creation et modification).
EDITABLE_FIELDS = (
    "name",
    "type",
    "location",
    "city",
    "start_date",
    "end_date",
    "description",
    "programme",
    "audiences",
    "audience_label",
    "speakers",
    "report",
    "status",
    "is_published",
)


def _parse_uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return None


def public_events_queryset():
    return Event.objects.filter(is_published=True, start_date__isnull=False).exclude(status=EventStatus.CANCELLED)


def _past_filter(now) -> Q:
    return Q(end_date__isnull=False, end_date__lt=now) | Q(end_date__isnull=True, start_date__lt=now)


def _is_past(event: Event, now) -> bool:
    return (event.end_date or event.start_date) < now


def _public_dict(event: Event, now) -> dict:
    return {
        "id": str(event.id),
        "name": event.name,
        "type": event.type,
        "location": event.location,
        "city": event.city,
        "start_date": to_json_value(event.start_date),
        "end_date": to_json_value(event.end_date),
        "description": event.description,
        "programme": event.programme,
        "audiences": [a for a in (event.audiences or []) if a in AUDIENCES],
        "audience_label": event.audience_label,
        "speakers": [
            {"name": s.get("name", ""), "role": s.get("role", "")}
            for s in (event.speakers or [])
            if isinstance(s, dict) and s.get("confirmed") is True and s.get("name")
        ],
        "report": event.report if _is_past(event, now) else "",
        "is_past": _is_past(event, now),
    }


def list_public_events(period: str = "a-venir", audience: str | None = None, city: str | None = None) -> dict:
    now = timezone.now()
    qs = public_events_queryset()
    if period == "passes":
        qs = qs.filter(_past_filter(now)).order_by("-start_date")
    else:
        qs = qs.exclude(_past_filter(now)).order_by("start_date")
    events = list(qs)
    if audience in AUDIENCES:
        events = [e for e in events if audience in (e.audiences or [])]
    # Villes proposees au filtre : celles des evenements de la periode, avant filtrage par ville.
    cities = sorted({e.city for e in events if e.city})
    if city:
        events = [e for e in events if e.city.casefold() == city.casefold()]
    return {"events": [_public_dict(e, now) for e in events], "cities": cities}


def get_public_event(event_id: str) -> dict:
    eid = _parse_uuid(event_id)
    event = public_events_queryset().filter(id=eid).first() if eid else None
    if not event:
        raise NotFoundError("Événement introuvable.")
    return _public_dict(event, timezone.now())


# --- Administration (event:manage) ----------------------------------------------


def list_all_events() -> list[dict]:
    return [model_dict(e) for e in Event.objects.order_by("-start_date", "-created_at")]


def _clean(data: dict) -> dict:
    cleaned = {k: v for k, v in data.items() if k in EDITABLE_FIELDS}
    if "audiences" in cleaned:
        cleaned["audiences"] = [a for a in cleaned["audiences"] if a in AUDIENCES]
    if "speakers" in cleaned:
        cleaned["speakers"] = [
            {"name": s["name"], "role": s.get("role", ""), "confirmed": bool(s.get("confirmed"))} for s in cleaned["speakers"]
        ]
    return cleaned


def _check_publishable(event: Event) -> None:
    if event.is_published and not event.start_date:
        raise ValidationError("Un événement sans date confirmée ne peut pas être publié.")
    if event.start_date and event.end_date and event.end_date < event.start_date:
        raise ValidationError("La date de fin précède la date de début.")


def create_event(data: dict, actor_id: str) -> dict:
    with transaction.atomic():
        event = Event(**_clean(data))
        _check_publishable(event)
        event.save()
        after = model_dict(event)
        write_audit_log(user_id=actor_id, action="event.create", resource_type="Event", resource_id=event.id, after=after)
    return after


def update_event(event_id: str, data: dict, actor_id: str) -> dict:
    eid = _parse_uuid(event_id)
    with transaction.atomic():
        event = Event.objects.select_for_update().filter(id=eid).first() if eid else None
        if not event:
            raise NotFoundError("Événement introuvable.")
        before = model_dict(event)
        for key, value in _clean(data).items():
            setattr(event, key, value)
        _check_publishable(event)
        event.save()
        after = model_dict(event)
        write_audit_log(
            user_id=actor_id, action="event.update", resource_type="Event", resource_id=event.id, before=before, after=after
        )
    return after
