"""
Suggestions de matching (lecture seule, recalculees a chaque appel) et signal de disponibilite d'un professeur.

Le matching ne decide rien : il classe et explique. Le candidat choisit ensuite son encadreur et sa problematique
dans sa candidature (demande d'encadrement existante) ; le professeur peut seulement signaler sa disponibilite a
un candidat suggere, qui reste libre de le choisir.
"""

import datetime

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from accounts.models import User
from core.audit import write_audit_log
from core.enums import ApplicationStatus, GuichetStatus, NotificationChannel, NotificationType
from core.errors import ConflictError, NotFoundError
from core.permissions import AuthContext
from core.ratelimit import check_rate_limit
from core.serialization import to_json_value
from matching import domains as dom
from matching import engine, profiles
from matching.models import SupervisionInterest

TOP_PROFESSORS, TOP_PROBLEMS, TOP_GUICHETS, TOP_STUDENTS = 5, 6, 3, 8
INTEREST_LIMIT = (20, 24 * 3600)


def _iso(value):
    return to_json_value(value)


def _expired(deadline) -> bool:
    if deadline is None:
        return False
    now = timezone.now() if isinstance(deadline, datetime.datetime) else timezone.localdate()
    return deadline < now


def _rank(items: list[tuple[engine.Scored, str, dict]], top: int) -> list[dict]:
    # Seuil : un lien de fond (domaine, universite, guichet, professeur referent) ; la disponibilite seule ne suffit pas.
    kept = [(scored, name, payload) for scored, name, payload in items if scored.eligible()]
    kept.sort(key=lambda row: (-row[0].score, row[1]))
    return [{**payload, "score": min(100, scored.score), "reasons": scored.reasons} for scored, _, payload in kept[:top]]


def _target_domains(candidate: profiles.CandidateProfile, problems: list[profiles.ProblemProfile]) -> set[str]:
    """Domaines des guichets et problematiques des candidatures du candidat."""
    from guichets.models import Guichet

    domains: set[str] = set()
    for problem in problems:
        if problem.id in candidate.applied_problem_ids:
            domains |= problem.domains()
    for guichet in Guichet.objects.filter(id__in=list(candidate.applied_guichet_ids)):
        domains |= set(dom.for_guichet(guichet.code, guichet.name, guichet.sector))
    return domains


def domains_catalogue() -> list[dict]:
    return [
        {
            "code": d.code,
            "label": d.label,
            "related": sorted(dom.RELATED.get(d.code, ())),
            "guichets": dom.guichets_for(d.code),
        }
        for d in dom.DOMAINS
    ]


# --- Candidat ---------------------------------------------------------------------------------------------------


def candidate_recommendations(auth: AuthContext) -> dict:
    from guichets.models import Guichet

    user = User.objects.get(id=auth.user_id)
    candidate = profiles.candidate_profile(user)
    problems = profiles.problem_profiles()
    professors = profiles.professor_profiles()
    target = _target_domains(candidate, problems)
    interested = set(str(p) for p in SupervisionInterest.objects.filter(candidate_id=user.id).values_list("professor_id", flat=True))

    referents = [p for p in professors if p.user_id in candidate.referent_ids]
    referent_domains = {d for p in referents for d in p.domains.all()}

    scored_professors = []
    for professor in professors:
        excluded = candidate.referent_ids | candidate.declined_by | {candidate.user_id}
        if professor.user_id in excluded:
            continue
        scored = engine.score_professor(candidate, professor, target_domains=target)
        if professor.user_id in interested:
            scored.note("INTEREST", "S'est dit disponible pour encadrer votre mémoire")
        scored_professors.append((scored, professor.full_name, professor.summary()))

    scored_problems = []
    for problem in problems:
        if problem.id in candidate.applied_problem_ids:
            continue
        if _expired(problem.deadline):
            continue
        scored = engine.score_problem(candidate, problem, referent_domains=referent_domains)
        scored_problems.append((scored, problem.title, {**problem.summary, "deadline": _iso(problem.deadline)}))

    scored_guichets = []
    guichets = Guichet.objects.filter(status=GuichetStatus.ACTIVE, is_sensitive=False).order_by("order", "name")
    for guichet in guichets:
        guichet_domains = dom.for_guichet(guichet.code, guichet.name, guichet.sector)
        in_domain = sum(1 for p in problems if p.guichet_id == str(guichet.id) and set(candidate.domains.all()) & p.domains())
        scored = engine.score_guichet(candidate, guichet, guichet_domains, in_domain)
        scored_guichets.append(
            (
                scored,
                guichet.name,
                {
                    "id": str(guichet.id),
                    "code": guichet.code,
                    "name": guichet.name,
                    "slug": guichet.slug,
                    "call_status": guichet.call_status,
                    "domains": [dom.label(d) for d in guichet_domains],
                },
            )
        )

    return {
        "profile": candidate.as_dict(),
        "referents": [
            {**p.summary(), "reasons": [{"code": "REFERENT", "label": "Votre professeur référent (encadrement accepté)", "points": 0}]}
            for p in referents
        ],
        "professors": _rank(scored_professors, TOP_PROFESSORS),
        "problems": _rank(scored_problems, TOP_PROBLEMS),
        "guichets": _rank(scored_guichets, TOP_GUICHETS),
        "method": METHOD,
    }


METHOD = (
    "Les suggestions tiennent compte de votre profil (filière, université, niveau), de vos domaines de compétence, "
    "des domaines déclarés par les professeurs et de leur disponibilité, du domaine de chaque problématique et de son "
    "guichet. Elles ne valent pas affectation : vous choisissez votre encadreur et votre problématique dans votre candidature."
)


# --- Professeur -------------------------------------------------------------------------------------------------


def _seeking_candidates(professor_id: str) -> list:
    """Etudiants et chercheurs ayant un brouillon de candidature sans encadreur (aucune demande en cours ou acceptee)."""
    from applications.models import Application, ApplicationEndorsement

    active = ApplicationEndorsement.objects.filter(kind="SUPERVISOR", status__in=("PENDING", "ACCEPTED")).values("application_id")
    declined_by_me = ApplicationEndorsement.objects.filter(kind="SUPERVISOR", status="DECLINED", user_id=professor_id).values(
        "application__user_id"
    )
    drafts = (
        Application.objects.filter(status=ApplicationStatus.DRAFT, user__status="ACTIVE")
        .exclude(id__in=active)
        .exclude(user_id__in=declined_by_me)
        .exclude(user_id=professor_id)
        .select_related("user", "guichet", "problem")
        .order_by("-created_at")
    )
    by_user: dict = {}
    for application in drafts[:300]:
        by_user.setdefault(application.user_id, []).append(application)
    return list(by_user.items())


def professor_suggestions(auth: AuthContext) -> dict:
    found = profiles.professor_profiles([auth.user_id])
    if not found:
        raise NotFoundError("Profil de professeur introuvable.")
    professor = found[0]
    problems = profiles.problem_profiles()
    problems_by_id = {p.id: p for p in problems}
    interested = set(str(c) for c in SupervisionInterest.objects.filter(professor_id=auth.user_id).values_list("candidate_id", flat=True))
    students = []
    for _user_id, applications in _seeking_candidates(professor.user_id):
        candidate = profiles.candidate_profile(applications[0].user)
        if professor.user_id in candidate.referent_ids:
            continue
        target: set[str] = set()
        for application in applications:
            problem = problems_by_id.get(str(application.problem_id)) if application.problem_id else None
            target |= problem.domains() if problem else set(dom.for_guichet(application.guichet.code, application.guichet.name))
        scored = engine.score_student_for_professor(professor, candidate, target_domains=target)
        first = applications[0]
        students.append(
            (
                scored,
                candidate.full_name,
                {
                    "id": candidate.user_id,
                    "full_name": candidate.full_name,
                    "profile_type": candidate.role,
                    "university": candidate.university_label,
                    "filiere": candidate.filiere,
                    "level": candidate.level,
                    "domains": [dom.label(d) for d in candidate.domains.all()],
                    "target": (f"Problématique « {first.problem.title} »" if first.problem_id else f"Guichet {first.guichet.name}"),
                    "interest_sent": candidate.user_id in interested,
                },
            )
        )
    scored_problems = []
    for problem in problems:
        if _expired(problem.deadline):
            continue
        scored = engine.score_problem_for_professor(professor, problem)
        scored_problems.append((scored, problem.title, {**problem.summary, "deadline": _iso(problem.deadline)}))
    return {
        "profile": {
            "domains": professor.domains.as_dict(),
            "capacity": professor.capacity,
            "capacity_declared": professor.capacity_declared,
            "current_load": professor.load,
            "missing": (
                [] if professor.domains.principal else ["Renseignez votre domaine principal dans votre fiche d'enregistrement d'encadreur."]
            ),
            "fiche_href": "/professeur/fiche-enregistrement",
        },
        "students": _rank(students, TOP_STUDENTS),
        "problems": _rank(scored_problems, TOP_PROBLEMS),
        "method": (
            "Étudiants et chercheurs qui cherchent encore un encadreur, et problématiques publiées, classés selon vos domaines "
            "d'expertise, votre université et les niveaux que vous avez déjà encadrés. Le candidat reste libre de son choix : "
            "vous pouvez seulement lui signaler votre disponibilité."
        ),
    }


def signal_interest(auth: AuthContext, candidate_id) -> dict:
    """Le professeur signale sa disponibilite a un candidat suggere (une fois) : notification au candidat."""
    from notifications.services import enqueue_notification

    suggestions = {s["id"]: s for s in professor_suggestions(auth)["students"]}
    suggestion = suggestions.get(str(candidate_id))
    if suggestion is None:
        raise NotFoundError("Ce candidat ne figure pas parmi vos suggestions.")
    check_rate_limit(f"matching:interest:{auth.user_id}", *INTEREST_LIMIT)
    professor = User.objects.get(id=auth.user_id)
    try:
        with transaction.atomic():
            interest = SupervisionInterest.objects.create(professor_id=auth.user_id, candidate_id=candidate_id)
            space = "/chercheur" if suggestion["profile_type"] == "RESEARCHER" else "/etudiant"
            link = f"{settings.APP_URL}{space}/candidatures"
            enqueue_notification(
                user_id=candidate_id,
                type=NotificationType.NEW_OPPORTUNITY,
                channel=NotificationChannel.IN_APP,
                title=f"{professor.full_name} est disponible pour vous encadrer"[:200],
                body=(
                    f"{professor.full_name}, dont le domaine correspond à votre profil, s'est dit disponible pour encadrer votre "
                    f"mémoire. Si vous le souhaitez, choisissez-le comme encadreur dans votre candidature : {link}"
                ),
                metadata={"kind": "matching_interest", "professorId": str(auth.user_id), "link": link},
            )
            write_audit_log(
                user_id=auth.user_id,
                action="matching.interest",
                resource_type="SupervisionInterest",
                resource_id=interest.id,
                after={"candidateId": str(candidate_id)},
            )
    except IntegrityError as exc:
        raise ConflictError("Vous avez déjà signalé votre disponibilité à ce candidat.") from exc
    return {"candidate_id": str(candidate_id), "interest_sent": True}
