"""
Jeu de demonstration du KYU Etudiant (specification KYU).

- un superviseur (approbation d'amorcage) et un verificateur (approuve par le superviseur) ;
- quatre demandeurs, passes par les vrais services (pipeline de televersement,
  controles, soumission avec TOTP, revue, contre-validation) :
  soumis avec alertes, complement demande, valide, rejete.

Les comptes etudiants anterieurs au KYU (seed historique) n'ont pas de dossier :
ils restent actifs, sans parcours KYU. Les cles WebAuthn ne sont pas creees :
les agents de demonstration enregistrent la leur a la premiere connexion
(ou KYU_WEBAUTHN_CROSS_PLATFORM_ONLY=false pour une cle d'acces du poste).
Idempotent : un demandeur qui a deja un dossier n'est pas rejoue.

Les demandeurs de demonstration partagent un secret TOTP connu (SEED_KYU_TOTP_SECRET, a saisir
dans une application d'authentification) pour pouvoir se connecter : jamais en production.
"""

import os

from django.utils import timezone

from accounts.models import UserRoleAssignment
from core.audit import write_audit_log
from core.demo.runtime import demo_password, ensure_user
from core.enums import UniversityStatus
from core.ratelimit import get_redis
from guichets.models import University
from kyu import agents, review, services
from kyu.management.commands.kyu_load_referentials import load_divisions
from kyu.models import KyuDossier, KyuRoleApproval
from kyu.testing import ready_applicant, totp_now

SUPERVISOR = ("superviseur.kyu@kyu.demo.cd", "Esther Mbuyi")
VERIFIER = ("verificateur.kyu@kyu.demo.cd", "Patrick Ilunga")
APPLICANTS = [
    # email, prenoms, nom, scenario, graine
    ("divine.mukendi@kyu.demo.cd", "Divine", "Mukendi", "SUBMITTED_ALERTS", 9101),
    ("josue.kabeya@kyu.demo.cd", "Josué", "Kabeya", "COMPLEMENT", 9102),
    ("ruth.ngalula@kyu.demo.cd", "Ruth", "Ngalula", "VALIDATED", 9103),
    ("cedric.lukusa@kyu.demo.cd", "Cédric", "Lukusa", "REJECTED", 9104),
]


DEFAULT_DEMO_TOTP_SECRET = "GCLKYUDEMOTOTPSECRETAAAAAAAAAAAA"


def demo_totp_secret() -> str:
    return os.environ.get("SEED_KYU_TOTP_SECRET") or DEFAULT_DEMO_TOTP_SECRET


def all_emails() -> list[str]:
    return [SUPERVISOR[0], VERIFIER[0], *[a[0] for a in APPLICANTS]]


def _approve(user, role, approver=None) -> None:
    assignment = UserRoleAssignment.objects.get(user=user, role=role, guichet=None)
    if KyuRoleApproval.objects.filter(assignment=assignment).exists():
        return
    KyuRoleApproval.objects.create(assignment=assignment, approved_by=approver, bootstrap=approver is None)
    write_audit_log(
        user_id=approver.id if approver else None,
        action="kyu.agent_role_approved" if approver else "kyu.agent_role_bootstrap",
        resource_type="UserRoleAssignment",
        resource_id=assignment.id,
        after={"userId": str(user.id), "role": role, "seed": True},
    )


def _grid(reviewer, d, nc=()) -> None:
    for point in ("G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8"):
        if point in nc:
            review.set_grid_point(reviewer, d.id, point, "NON_CONFORME", "Carte d'étudiant d'un autre établissement que celui déclaré.")
        else:
            review.set_grid_point(reviewer, d.id, point, "CONFORME", "")


def seed_kyu(log) -> None:
    log("Seed: KYU Etudiant (referentiel administratif, agents, dossiers)...")
    load_divisions()
    password = demo_password()
    sup_user, _ = ensure_user(SUPERVISOR[0], SUPERVISOR[1], "KYU_SUPERVISOR", password)
    ver_user, _ = ensure_user(VERIFIER[0], VERIFIER[1], "KYU_VERIFIER", password)
    _approve(sup_user, "KYU_SUPERVISOR")
    _approve(ver_user, "KYU_VERIFIER", approver=sup_user)
    supervisor = agents.Reviewer(user=sup_user, roles={"KYU_SUPERVISOR"})
    verifier = agents.Reviewer(user=ver_user, roles={"KYU_VERIFIER"})
    unikin = University.objects.filter(name="Universite de Kinshasa", status=UniversityStatus.VERIFIED).first()
    for n, (email, first, last, scenario, seed) in enumerate(APPLICANTS):
        user, _ = ensure_user(email, f"{first} {last}", "STUDENT", password)
        if KyuDossier.objects.filter(user=user).exists():
            continue
        university = unikin
        if scenario == "SUBMITTED_ALERTS":
            university = University.objects.create(
                name="Institut Superieur des Mines de Kolwezi",
                acronym="ISMK",
                city="Kolwezi",
                province="Lualaba",
                commune="Dilala",
                address="Avenue de l'Universite 4, Dilala",
                official_code="ESU-DEMO-404",
                founded_year=2012,
                official_email="contact@ismk.demo.cd",
                website="https://ismk.demo.cd",
                phone="+243970000404",
                status=UniversityStatus.PENDING,
                proposed_by=user,
            )
        user, d, secret = ready_applicant(
            email,
            password=password,
            seed=seed,
            phone=f"+24382900{n:04d}",
            id_number=f"DEMO{seed}KYU",
            first_names=first,
            last_name=last,
            university=university,
            software="Adobe Photoshop 25.1" if scenario == "SUBMITTED_ALERTS" else None,
            user=user,
            secret=demo_totp_secret(),
        )
        code = totp_now(secret)
        get_redis().delete(f"kyu:totp-used:{user.id}:{code}")  # seed rejoue apres --reset-demo : pas un rejeu d'attaquant
        services.submit(user.id, totp_code=code, declaration_version=services.DECLARATION_VERSION, device_id=None)
        if scenario == "SUBMITTED_ALERTS":
            continue
        d.refresh_from_db()
        review._lock_to(d, ver_user.id, timezone.now(), "T3", "Prise du dossier (démonstration)")
        if scenario == "COMPLEMENT":
            review.decide(verifier, d.id, {"decision": "REQUEST_COMPLEMENT", "pieces": ["ID_FRONT"], "comment": "Recto flou"})
        elif scenario == "VALIDATED":
            _grid(verifier, d)
            review.decide(verifier, d.id, {"decision": "VALIDATE"})
        elif scenario == "REJECTED":
            _grid(verifier, d, nc=("G4",))
            review.decide(
                verifier, d.id, {"decision": "REJECT", "reason_code": "STUDENT_STATUS_NOT_PROVEN", "comment": "Statut étudiant non prouvé."}
            )
            review.counter_validate(supervisor, d.id, "CONFIRM", "Rejet confirmé.")
    log(f"  -> KYU : {KyuDossier.objects.filter(user__email__in=all_emails()).count()} dossier(s) de demonstration")
