"""
Registre unique des plaintes et signalements (RUP) : rubrique « Signaler » de chaque tableau de bord.

- Routage vers l'organe competent : harcelement (tolerance zero) -> Cellule Ethique et Equite ; corruption,
  prete-nom ou fraude -> Cellule anticorruption ; retard de paiement, nuisance, qualite, donnees -> Incubateur.
- Chaque organe ne voit que ses signalements ; l'administration (Incubateur) ne voit jamais ceux des deux
  cellules (404). Chaque consultation et chaque traitement est journalise (qui, quand), sans contenu.
- Le depot n'est pas inscrit au journal general : il y revelerait l'auteur d'un signalement anonyme ou sous
  pseudonyme (adresse IP et compte de la requete). Le signalement est lui-meme horodate.
- Accuse de reception attendu sous 48 heures (`acknowledge_due_at`), suivi dans le registre.
- Bilan annuel anonymise : par categorie et par origine, delais ; cases de moins de 5 masquees.
"""

import secrets
from datetime import timedelta
from statistics import median

from django.db import IntegrityError, transaction
from django.utils import timezone

from accounts.models import User, UserRoleAssignment
from core import cellule_ecoute
from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.serialization import to_json_value
from doleances.models import (
    Grievance,
    IdentityMode,
    Report,
    ReportCategory,
    ReportNote,
    ReportOrgan,
    ReportStatus,
)
from ecoute.access import lookup, seal, unseal
from notifications.services import enqueue_notification

ACKNOWLEDGE_WITHIN = timedelta(hours=48)
SMALL_CELL = 5
SCOPE = "rup-reporter"
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
NOT_FOUND = "Signalement introuvable."

ORGAN_BY_CATEGORY = {
    ReportCategory.HARASSMENT: ReportOrgan.ETHICS,
    ReportCategory.CORRUPTION: ReportOrgan.ANTICORRUPTION,
}
PERMISSION_BY_ORGAN = {
    ReportOrgan.ETHICS: "rup:ethics",
    ReportOrgan.ANTICORRUPTION: "rup:anticorruption",
    ReportOrgan.INCUBATOR: "rup:incubator",
}
ROLE_BY_ORGAN = {ReportOrgan.ETHICS: "ETHICS_CELL", ReportOrgan.ANTICORRUPTION: "ANTICORRUPTION_CELL", ReportOrgan.INCUBATOR: "ADMIN"}
ORGAN_CONTACT = {
    ReportOrgan.ETHICS: "Cellule Éthique et Équité",
    ReportOrgan.ANTICORRUPTION: "Cellule anticorruption : anticorruption@generationcontenulocal.cd",
    ReportOrgan.INCUBATOR: "Incubateur Génération Contenu Local",
}
ORIGIN_BY_ROLE = {
    "STUDENT": "ETUDIANTS_CHERCHEURS",
    "RESEARCHER": "ETUDIANTS_CHERCHEURS",
    "PROFESSOR": "ENCADREURS_LABORATOIRES",
    "EXPERT": "ENCADREURS_LABORATOIRES",
    "RESEARCH_CENTER": "ENCADREURS_LABORATOIRES",
    "SME": "MPME",
    "COMPANY": "ENTREPRISES",
    "PRINCIPAL": "ENTREPRISES",
    "TECH_HOLDER": "ENTREPRISES",
    "INSTITUTION": "INSTITUTIONS",
    "PUBLIC_BUYER": "INSTITUTIONS",
    "REGULATOR": "INSTITUTIONS",
    "INVESTOR": "PARTENAIRES",
    "PARTNER": "PARTENAIRES",
    "PARTICULIER": "PARTICULIERS",
    "PARRAIN": "PARRAINS",
    "JURY": "JURYS",
}
ORIGINS = [
    "ETUDIANTS_CHERCHEURS", "ENCADREURS_LABORATOIRES", "MPME", "ENTREPRISES", "INSTITUTIONS", "PARTENAIRES",
    "PARTICULIERS", "PARRAINS", "JURYS", "EQUIPE_PROGRAMME", "COMMUNAUTES",
]  # fmt: skip
# Cellule d'ecoute (note GCL-SITE-2026-11-SM) : numero dedie, distinct du numero general du Programme.
LISTENING_LINE = {"phone": cellule_ecoute.PHONE_INTL, "phone_href": cellule_ecoute.PHONE_HREF, "email": cellule_ecoute.EMAIL}


def _now():
    return timezone.now()


def _iso(value):
    return to_json_value(value)


def organ_for(category: str) -> str:
    return ORGAN_BY_CATEGORY.get(category, ReportOrgan.INCUBATOR)


def origin_for(auth: AuthContext) -> str:
    for role in auth.roles:
        if role in ORIGIN_BY_ROLE:
            return ORIGIN_BY_ROLE[role]
    return "EQUIPE_PROGRAMME"


def _code() -> str:
    raw = "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))
    return f"RUP-{raw[:4]}-{raw[4:]}"


def submit(auth: AuthContext, data: dict) -> dict:
    mode = data["identity_mode"]
    if mode == IdentityMode.NOMINATIVE:
        user = User.objects.filter(id=auth.user_id).only("full_name", "email").first()
        reporter = {"user_id": auth.user_id, "full_name": user.full_name, "email": user.email} if user else {}
    elif mode == IdentityMode.PSEUDONYM:
        pseudonym = (data.get("pseudonym") or "").strip()
        if len(pseudonym) < 2:
            raise ValidationError("Indiquez le pseudonyme sous lequel vous signalez.")
        reporter = {"pseudonym": pseudonym}
    else:
        reporter = {}
    category = data["category"]
    organ = organ_for(category)
    now = _now()
    contact = (data.get("contact") or "").strip()
    for _ in range(5):
        try:
            with transaction.atomic():
                report = Report.objects.create(
                    tracking_code=_code(),
                    category=category,
                    organ=organ,
                    identity_mode=mode,
                    reporter_encrypted=seal(reporter),
                    reporter_lookup=lookup(SCOPE, auth.user_id) if mode != IdentityMode.ANONYMOUS else "",
                    origin=origin_for(auth),
                    description_encrypted=seal(data["description"].strip()),
                    contact_encrypted=seal(contact) if contact else "",
                    concerns_minor=bool(data.get("concerns_minor")),
                    acknowledge_due_at=now + ACKNOWLEDGE_WITHIN,
                )
                for member_id in organ_member_ids(organ):
                    enqueue_notification(
                        user_id=member_id,
                        type=NotificationType.STATUS_CHANGED,
                        channel=NotificationChannel.IN_APP,
                        title="Nouveau signalement (RUP)",
                        body="Un nouveau signalement attend son accusé de réception (48 heures).",
                    )
            break
        except IntegrityError:
            continue
    else:
        raise ConflictError("Enregistrement impossible, veuillez réessayer.")
    return {**tracking_dict(report), "organ_label": ORGAN_CONTACT[organ], "listening_line": LISTENING_LINE}


def organ_member_ids(organ: str) -> list:
    return list(UserRoleAssignment.objects.filter(role=ROLE_BY_ORGAN[organ], user__status="ACTIVE").values_list("user_id", flat=True).distinct())


def tracking_dict(report: Report) -> dict:
    """Ce que l'auteur voit : jamais l'identite, ni les notes internes."""
    return {
        "tracking_code": report.tracking_code,
        "category": report.category,
        "organ": report.organ,
        "identity_mode": report.identity_mode,
        "status": report.status,
        "created_at": _iso(report.created_at),
        "acknowledge_due_at": _iso(report.acknowledge_due_at),
        "acknowledged_at": _iso(report.acknowledged_at),
        "closed_at": _iso(report.closed_at),
        "response": unseal(report.response_encrypted, ""),
    }


def track(code: str) -> dict:
    report = Report.objects.filter(tracking_code=(code or "").strip().upper()).first()
    if not report:
        raise NotFoundError("Aucun signalement ne correspond à ce code.")
    return tracking_dict(report)


def mine(auth: AuthContext) -> list[dict]:
    qs = Report.objects.filter(reporter_lookup=lookup(SCOPE, auth.user_id)).order_by("-created_at")
    return [tracking_dict(r) for r in qs[:100]]


# --- Organe competent -------------------------------------------------------------------------------------------


def organs_of(auth: AuthContext) -> list[str]:
    return [organ for organ, perm in PERMISSION_BY_ORGAN.items() if auth.has(perm)]


def _scope(auth: AuthContext):
    organs = organs_of(auth)
    if not organs:
        raise ForbiddenError("Registre réservé à l'organe compétent.")
    return Report.objects.filter(organ__in=organs)


def _register_row(r: Report) -> dict:
    now = _now()
    return {
        "id": str(r.id),
        **tracking_dict(r),
        "origin": r.origin,
        "concerns_minor": r.concerns_minor,
        "acknowledgement_overdue": r.acknowledged_at is None and now > r.acknowledge_due_at,
    }


def register(auth: AuthContext, *, status: str | None = None) -> list[dict]:
    qs = _scope(auth).order_by("-created_at")
    if status in ReportStatus.values:
        qs = qs.filter(status=status)
    write_audit_log(user_id=auth.user_id, action="rup.register_list", resource_type="RupReport", after={"organs": organs_of(auth)})
    return [_register_row(r) for r in qs[:500]]


def _get(auth: AuthContext, report_id, *, lock=False) -> Report:
    qs = _scope(auth)
    if lock:
        qs = qs.select_for_update()
    report = qs.filter(id=report_id).first()
    if not report:
        raise NotFoundError(NOT_FOUND)
    return report


def _detail(r: Report) -> dict:
    reporter = unseal(r.reporter_encrypted, {})
    return {
        **_register_row(r),
        # Seul l'organe competent connait l'identite (nominatif) ou le pseudonyme.
        "reporter": {"full_name": reporter.get("full_name"), "email": reporter.get("email"), "pseudonym": reporter.get("pseudonym")},
        "description": unseal(r.description_encrypted, ""),
        "contact": unseal(r.contact_encrypted, ""),
        "notes": [
            {
                "id": str(n.id),
                "content": unseal(n.content_encrypted, ""),
                "author": n.author.full_name if n.author_id and n.author else None,
                "created_at": _iso(n.created_at),
            }
            for n in r.notes.select_related("author").order_by("created_at")
        ],
    }


def detail(auth: AuthContext, report_id) -> dict:
    report = _get(auth, report_id)
    write_audit_log(user_id=auth.user_id, action="rup.report_read", resource_type="RupReport", resource_id=report.id)
    return _detail(report)


TRANSITIONS = {
    ReportStatus.RECEIVED: {ReportStatus.ACKNOWLEDGED, ReportStatus.IN_PROGRESS, ReportStatus.CLOSED},
    ReportStatus.ACKNOWLEDGED: {ReportStatus.IN_PROGRESS, ReportStatus.CLOSED},
    ReportStatus.IN_PROGRESS: {ReportStatus.CLOSED},
    ReportStatus.CLOSED: set(),
}


@transaction.atomic
def handle(auth: AuthContext, report_id, data: dict) -> dict:
    report = _get(auth, report_id, lock=True)
    before = report.status
    status = data.get("status")
    if status and status != report.status:
        if status not in TRANSITIONS[report.status]:
            raise ConflictError(f"Transition {report.status} → {status} impossible.")
        report.status = status
        if not report.acknowledged_at:
            report.acknowledged_at = _now()
        if status == ReportStatus.CLOSED:
            response = (data.get("response") or "").strip() or unseal(report.response_encrypted, "")
            if len(response) < 10:
                raise ValidationError("Une réponse motivée est requise pour clore un signalement.")
            report.closed_at = _now()
    if (data.get("response") or "").strip():
        report.response_encrypted = seal(data["response"].strip())
    if (data.get("note") or "").strip():
        ReportNote.objects.create(report=report, author_id=auth.user_id, content_encrypted=seal(data["note"].strip()))
    report.handled_by_id = auth.user_id
    report.save()
    write_audit_log(
        user_id=auth.user_id,
        action="rup.report_handled",
        resource_type="RupReport",
        resource_id=report.id,
        before={"status": before},
        after={"status": report.status},
    )
    return _detail(report)


# --- Bilan annuel anonymise -------------------------------------------------------------------------------------


def _mask(value: int):
    return None if 0 < value < SMALL_CELL else value


def bilan(year: int | None = None) -> dict:
    year = year or _now().year
    rows = list(Report.objects.filter(created_at__year=year).values("category", "origin", "created_at", "acknowledged_at", "closed_at"))
    grievances = list(Grievance.objects.filter(created_at__year=year).values("created_at", "acknowledged_at", "closed_at"))
    all_rows = rows + grievances
    ack = [(r["acknowledged_at"] - r["created_at"]).total_seconds() / 3600 for r in all_rows if r["acknowledged_at"]]
    closing = [(r["closed_at"] - r["created_at"]).total_seconds() / 86400 for r in all_rows if r["closed_at"]]
    by_origin = {o: 0 for o in ORIGINS}
    for r in rows:
        by_origin[r["origin"] if r["origin"] in by_origin else "EQUIPE_PROGRAMME"] += 1
    by_origin["COMMUNAUTES"] = len(grievances)
    return {
        "year": year,
        "masked_below": SMALL_CELL,
        "total": _mask(len(all_rows)),
        "by_category": [
            {"value": c, "label": ReportCategory(c).label, "count": _mask(sum(1 for r in rows if r["category"] == c))}
            for c in ReportCategory.values
        ],
        "community_grievances": _mask(len(grievances)),
        "by_origin": [{"value": o, "count": _mask(n)} for o, n in by_origin.items()],
        "acknowledged_within_48h": _mask(sum(1 for h in ack if h <= 48)),
        "median_acknowledgement_hours": round(median(ack), 1) if len(ack) >= SMALL_CELL else None,
        "median_closing_days": round(median(closing), 1) if len(closing) >= SMALL_CELL else None,
        "closed": _mask(len(closing)),
    }
