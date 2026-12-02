"""
Seed de demonstration de l'organisation des jurys (dossier v3.1, Partie C, section 3).

- Une session du Jury Special planifiee dans trois semaines (Kinshasa), composee de comptes de
  demonstration : referent scientifique (Prof. Albert Mbaya), entreprise partenaire (AgroCongo
  Transformation, voix deliberative), investisseur (Congo Impact Capital), regulateur (ARSP, voix
  consultative) et representant du Programme (Me Henriette Mukeba). Les dossiers du Memoire-projet
  prets (livrable final valide) y sont inscrits et le jury convoque ; s'il n'y en a aucun, la session
  reste planifiee sans dossier.
- Une session passee de selection des candidatures (a defaut, du Bootcamp NMVF sur un participant
  fictif), notee, deliberee, avec son proces-verbal signe par tous les membres et sa certification
  transmise au cabinet.

Donnees FICTIVES, marquees « (démonstration) ». Tout passe par les vrais services (audit, notifications,
empreintes). Idempotent : une session de demonstration existante (meme titre) n'est pas recreee.
"""

import datetime

from django.utils import timezone

from accounts.models import User
from core.demo.internal_accounts import JURY_OFFICER_EMAIL, OFFICERS, ensure_internal_officer
from core.demo.runtime import demo_password, ensure_user
from core.permissions import AuthContext
from juries import services
from juries.models import ActivityReport, Certification, JurySession, SessionDossier, SessionKind

DEMO_MARK = " (démonstration)"
SPECIAL_TITLE = "Jury Spécial : mémoires-projets de la promotion 2026" + DEMO_MARK
PAST_TITLE = "Jury de sélection des candidatures : guichets 2026" + DEMO_MARK
BOOTCAMP_TITLE = "Jury du Bootcamp industriel NMVF, cohorte 1" + DEMO_MARK

# (e-mail, nom si le compte doit etre cree, role, college)
SPECIAL_MEMBERS = (
    ("albert.mbaya@unikin.ac.cd", "Prof. Albert Mbaya", "PROFESSOR", "REFERENT_SCIENTIFIQUE"),
    ("contact@agrocongo-transformation.cd", "Direction - AgroCongo Transformation", "COMPANY", "ENTREPRISE_PARTENAIRE"),
    ("contact@congo-impact-capital.cd", "Directrice des Investissements - Congo Impact Capital", "INVESTOR", "INVESTISSEUR"),
    ("regulateur@arsp.demo.cd", "Mireille Kapinga - Direction de la régulation (ARSP)", "REGULATOR", "REGULATEUR"),
    ("jury@gcl.demo.cd", "Me Henriette Mukeba (Jury Spécial)", "JURY", "PROGRAMME"),
)
PAST_MEMBERS = (
    ("beatrice.nsimba@unilu.ac.cd", "Prof. Béatrice Nsimba", "PROFESSOR", "REFERENT_SCIENTIFIQUE"),
    ("contact@kivuminingservices.cd", "Direction - Kivu Mining Services", "COMPANY", "ENTREPRISE_PARTENAIRE"),
    ("jury@gcl.demo.cd", "Me Henriette Mukeba (Jury Spécial)", "JURY", "PROGRAMME"),
)


def _auth(user: User) -> AuthContext:
    return AuthContext(user_id=str(user.id), roles=list(user.roles.values_list("role", flat=True)))


def _user(email: str, name: str, role: str) -> User:
    user = User.objects.filter(email=email).first()
    if user is None or user.status != "ACTIVE":
        user, _ = ensure_user(email, name, role, demo_password())
    return user


def _officer() -> User:
    email, name, role = next(o for o in OFFICERS if o[0] == JURY_OFFICER_EMAIL)
    return ensure_internal_officer(email, name, role)


def _compose(officer: AuthContext, session: JurySession, members) -> list[User]:
    users = []
    for email, name, role, college in members:
        user = _user(email, name, role)
        services.add_member(officer, session.id, {"user_id": user.id, "college": college, "is_president": college == "REFERENT_SCIENTIFIQUE"})
        users.append(user)
    return users


def _seed_special(officer: AuthContext, log) -> None:
    if JurySession.objects.filter(title=SPECIAL_TITLE).exists():
        log("  -> session du Jury Spécial de démonstration déjà présente")
        return
    when = timezone.localtime().replace(hour=9, minute=0, second=0, microsecond=0) + datetime.timedelta(days=21)
    session = services.create_session(
        officer,
        {
            "kind": SessionKind.JURY_SPECIAL,
            "title": SPECIAL_TITLE,
            "scheduled_at": when,
            "ends_at": when + datetime.timedelta(hours=4),
            "mode": "PRESENTIEL",
            "place": "Kinshasa, Gombe, salle du conseil de l'Incubateur (démonstration)",
            "notes": "Soutenances de 20 minutes suivies de 10 minutes de questions (démonstration).",
        },
    )
    _compose(officer, session, SPECIAL_MEMBERS)
    ready = services.available_follow_ups()
    for follow_up in ready[:3]:
        services.add_dossier(officer, session.id, {"follow_up_id": follow_up.id})
    if ready:
        services.send_convocations(officer, session.id)
        log(f"  -> Jury Spécial {session.reference} planifié et convoqué ({min(len(ready), 3)} dossier(s))")
    else:
        log(f"  -> Jury Spécial {session.reference} planifié (aucun dossier prêt pour le jury)")


def _seed_past(officer: AuthContext, log) -> None:
    if JurySession.objects.filter(title__in=[PAST_TITLE, BOOTCAMP_TITLE]).exists():
        log("  -> session passée de démonstration déjà présente")
        return
    applications = list(services.available_applications())
    kind = SessionKind.SELECTION_CANDIDATURES if applications else SessionKind.BOOTCAMP_NMVF
    when = timezone.localtime().replace(hour=10, minute=0, second=0, microsecond=0) - datetime.timedelta(days=30)
    session = services.create_session(
        officer,
        {
            "kind": kind,
            "title": PAST_TITLE if applications else BOOTCAMP_TITLE,
            "scheduled_at": when,
            "mode": "VISIO",
            "video_link": "https://visio.gcl.demo.cd/jury-selection",
        },
    )
    members = _compose(officer, session, PAST_MEMBERS)
    if applications:
        services.add_dossier(officer, session.id, {"application_id": applications[0].id})
    else:
        services.add_dossier(officer, session.id, {"title": "Participant fictif n° 1" + DEMO_MARK})
    services.send_convocations(officer, session.id)
    for user in members:
        auth = _auth(user)
        services.acknowledge(auth, session.id)
        services.accept_confidentiality(auth, session.id)
        services.declare_conflicts(auth, session.id, [])
    services.open_evaluation(officer, session.id)
    session.refresh_from_db()
    dossier = session.dossiers.first()
    for index, user in enumerate(members):
        scores = {c["code"]: min(int(c["max"]), int(c["max"]) * (14 + index) // 20) for c in session.grid.criteria}
        services.submit_scores(_auth(user), dossier.id, scores, "Évaluation fictive (démonstration).")
    outcome = "RETENU" if applications else "ADMIS"
    services.record_decision(
        officer,
        dossier.id,
        {
            "outcome": outcome,
            "motivation": "Dossier solide au regard de la grille (démonstration).",
            "votes_for": 3,
            "votes_against": 0,
            "abstentions": 0,
        },
    )
    minutes = services.prepare_minutes(officer, session.id)
    for user in members:
        services.sign_minutes(_auth(user), session.id, minutes.content_hash)
    services.update_certification(
        officer,
        session.id,
        {"firm": "Cabinet d'audit indépendant (démonstration)", "status": "TRANSMIS", "comment": "PV transmis au cabinet (démonstration)."},
    )
    log(f"  -> session passée {session.reference} : PV {minutes.number} signé, certification transmise")


def seed_juries(admin, log) -> None:
    log("Seed: organisation des jurys (sessions de démonstration)...")
    officer = _auth(_officer())
    _seed_special(officer, log)
    _seed_past(officer, log)


def reset_juries(users) -> set:
    """
    Prepare `--reset-demo` : supprime les sessions de demonstration encore sans ligne en ajout seul
    (composition et dossiers en cascade) ; les autres (convocations, notes, PV signes...) sont conservees,
    comme les pieces qu'elles citent, renvoyees protegees.
    """
    user_ids = {u.id for u in users}
    sessions = JurySession.objects.filter(title__endswith=DEMO_MARK) | JurySession.objects.filter(members__user_id__in=user_ids)
    for session in sessions.distinct():
        if session.convocations.exists() or session.conflict_declarations.exists() or session.decisions.exists():
            continue
        if any(d.recusals.exists() or d.evaluations.exists() for d in session.dossiers.all()):
            continue
        session.delete()
    keep = {d for d in SessionDossier.objects.values_list("document_id", flat=True) if d}
    keep |= {d for d in Certification.objects.values_list("report_document_id", flat=True) if d}
    keep |= set(ActivityReport.objects.values_list("document_id", flat=True))
    return keep
