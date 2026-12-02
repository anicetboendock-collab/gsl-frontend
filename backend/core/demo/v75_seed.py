"""
Jeu de demonstration du dossier v7.5 : ecoute et soutien, RUP (« Signaler »), politiques, Particuliers,
Parrains, institutions (autorite / acheteur public).

Comptes internes (double authentification obligatoire) : secrets TOTP CONNUS, documentes dans
docs/technical-guide/18-ecoute-signalements-particuliers-parrains.md. Ils ne protegent que des comptes
FICTIFS de demonstration : jamais en production.
"""

import datetime

from django.utils import timezone

from accounts.models import CompanyProfile, User, UserRoleAssignment
from core.crypto import encrypt_text
from core.demo.runtime import admin_email, demo_password, ensure_user
from core.permissions import AuthContext

LISTENING_EMAIL = "ecoute.equipe@gcl.demo.cd"
ETHICS_EMAIL = "cellule.ethique@gcl.demo.cd"
ANTICORRUPTION_EMAIL = "cellule.anticorruption@gcl.demo.cd"
PARTICULIER_EMAIL = "particulier@gcl.demo.cd"
PARRAIN_EMAIL = "parrain@gcl.demo.cd"
BUYER_EMAIL = "acheteur.public@gcl.demo.cd"

DEMO_TOTP_SECRETS = {
    LISTENING_EMAIL: "GCLDEMOECOUTESOUTIENAAAAAAAAAAAA",
    ETHICS_EMAIL: "GCLDEMOCELLULEETHIQUEAAAAAAAAAAA",
    ANTICORRUPTION_EMAIL: "GCLDEMOCELLULEANTICORRUPTIONAAAA",
}
INTERNAL = (
    (LISTENING_EMAIL, "Équipe d'écoute et de soutien (démonstration)", "LISTENING_TEAM"),
    (ETHICS_EMAIL, "Cellule Éthique et Équité (démonstration)", "ETHICS_CELL"),
    (ANTICORRUPTION_EMAIL, "Cellule anticorruption (démonstration)", "ANTICORRUPTION_CELL"),
)


def all_emails() -> list[str]:
    return [e for e, _, _ in INTERNAL] + [PARTICULIER_EMAIL, PARRAIN_EMAIL, BUYER_EMAIL]


def _internal(email: str, name: str, role: str) -> User:
    user, _ = ensure_user(email, name, role, demo_password())
    if not user.mfa_enabled:
        user.mfa_secret_encrypted = encrypt_text(DEMO_TOTP_SECRETS[email])
        user.mfa_enabled = True
        user.save(update_fields=["mfa_secret_encrypted", "mfa_enabled", "updated_at"])
    return user


def _ecoute(listener: User, log) -> None:
    from ecoute import services as ecoute
    from ecoute.models import OrientationResource, SupportRequest, Workshop

    for province, name, kind, phone in (
        ("Kinshasa", "Centre neuro-psycho-pathologique (CNPP), démonstration", "HEALTH", "+243 81 000 0001"),
        ("Kinshasa", "Urgences des Cliniques universitaires, démonstration", "EMERGENCY", "+243 81 000 0002"),
        ("Haut-Katanga", "Service social de la commune, démonstration", "SOCIAL", "+243 81 000 0003"),
    ):
        OrientationResource.objects.get_or_create(province=province, name=name, defaults={"kind": kind, "phone": phone})
    if not Workshop.objects.filter(title="Gérer le stress des échéances (démonstration)").exists():
        Workshop.objects.create(
            kind="WORKSHOP",
            title="Gérer le stress des échéances (démonstration)",
            description="Atelier animé par une psychologue de l'équipe d'écoute.",
            starts_at=timezone.now() + datetime.timedelta(days=12),
            location="Visioconférence",
            capacity=20,
            created_by=listener,
        )
        Workshop.objects.create(
            kind="TALK_GROUP",
            title="Groupe de parole des chercheurs (démonstration)",
            starts_at=timezone.now() + datetime.timedelta(days=19),
            location="Kinshasa, Incubateur GCL",
            capacity=12,
            created_by=listener,
        )
    student = User.objects.filter(email="grace.kalala@etu.unikin.ac.cd").first()
    if student and not SupportRequest.objects.filter(requester_lookup=ecoute.lookup(ecoute.SCOPE_REQUEST, student.id)).exists():
        ecoute.create_request(
            AuthContext(user_id=str(student.id), roles=["STUDENT"]),
            {"contact": "+243 81 234 5678", "preferred_time": "EVENING", "channel": "CALLBACK", "message": "Demande fictive de démonstration."},
        )


def _rup(log) -> None:
    from doleances import rup
    from doleances.models import Report

    sme = User.objects.filter(roles__role="SME", email__endswith=".demo.cd").first()
    if sme and not Report.objects.filter(reporter_lookup=rup.lookup(rup.SCOPE, sme.id)).exists():
        rup.submit(
            AuthContext(user_id=str(sme.id), roles=["SME"]),
            {
                "category": "LATE_PAYMENT",
                "identity_mode": "NOMINATIVE",
                "description": "Facture de démonstration payée avec 90 jours de retard.",
            },
        )


def _particulier(log) -> None:
    from particuliers import services as particuliers
    from particuliers.models import ParticulierProfile, ProjectIdea

    user, _ = ensure_user(PARTICULIER_EMAIL, "Grâce Mukendi (démonstration)", "PARTICULIER", demo_password(), phone="+243810000222")
    if not ParticulierProfile.objects.filter(user=user).exists():
        particuliers.save_fiche(
            user.id,
            {
                "full_name": "Mukendi Tshibola Grâce", "sex": "FEMME", "age_range": "36_50", "nationality": "Congolaise",
                "residence": "RDC, Kinshasa, Lemba", "phone": "+243 81 000 0222", "preferred_language": "LN",
                "usages": ["DONATEUR", "PORTEUR_IDEE", "MENTOR"], "idea_sector_province": "Agroalimentaire, Kwilu",
                "idea_description": "Transformation du manioc en farine panifiable.", "idea_stage": "INFORMELLE",
                "mentor_domains": "Comptabilité, gestion", "mentor_experience": "18 ans, directrice financière",
                "mentor_availability_languages": "4 heures par mois ; français, lingala", "name_publication": "REFUSE",
                "newsletter": True,
            },
        )  # fmt: skip
    if not ProjectIdea.objects.filter(user=user).exists():
        particuliers.submit_idea(
            user.id,
            {"sector_province": "Agroalimentaire, Kwilu", "description": "Farine de manioc panifiable (démonstration).", "stage": "INFORMELLE"},
        )


def _parrain(admin: User, log) -> None:
    from parrains.models import CollegeMeeting, ParrainMandate

    user, _ = ensure_user(PARRAIN_EMAIL, "Albert Kalonji (démonstration)", "PARRAIN", demo_password())
    ParrainMandate.objects.get_or_create(
        user=user,
        defaults={
            "title": "Professeur",
            "full_name": "Albert Kalonji (démonstration)",
            "email": PARRAIN_EMAIL,
            "designation_date": datetime.date(2026, 9, 30),
            "start_date": datetime.date(2026, 10, 1),
            "end_date": datetime.date(2029, 9, 30),
            "fronts": ["Universités et recherche", "Diaspora"],
            "created_by": admin,
        },
    )
    if not CollegeMeeting.objects.filter(title="Session ordinaire du Collège (démonstration)").exists():
        CollegeMeeting.objects.create(
            title="Session ordinaire du Collège (démonstration)",
            starts_at=timezone.now() + datetime.timedelta(days=21),
            location="Kinshasa, siège de l'Incubateur",
            created_by=admin,
        )


def _institutions(admin: User, log) -> None:
    from core.demo.dashboards_v31_seed import INSTITUTION_EMAIL
    from research.models import InstitutionClassification

    authority = User.objects.filter(email=INSTITUTION_EMAIL).first()
    if authority:
        InstitutionClassification.objects.get_or_create(
            user=authority, defaults={"institution_type": "AUTORITE", "validated_by": admin, "validated_at": timezone.now()}
        )
    buyer, _ = ensure_user(BUYER_EMAIL, "Direction des achats, SNEL (démonstration)", "INSTITUTION", demo_password())
    CompanyProfile.objects.get_or_create(user=buyer, defaults={"name": "Société nationale d'électricité (démonstration)"})
    InstitutionClassification.objects.get_or_create(
        user=buyer, defaults={"institution_type": "ACHETEUR_PUBLIC", "validated_by": admin, "validated_at": timezone.now()}
    )
    UserRoleAssignment.objects.get_or_create(user=buyer, role="PUBLIC_BUYER", guichet=None)


def _policies(log) -> int:
    """Comptes de demonstration : politiques acceptees (sinon l'ecran d'acceptation s'afficherait a chaque connexion)."""
    from core.demo.reset import demo_emails
    from politiques.models import PolicyAcceptance
    from politiques.services import POLICIES, record

    emails = set(demo_emails()) | set(all_emails()) | {admin_email()}
    current = {p["code"] for p in POLICIES}
    count = 0
    # Tous les comptes de demonstration (domaines `*.demo.cd`, dont ceux des seeds finance et Registre) ;
    # jamais un compte reel : leurs titulaires acceptent eux-memes a la prochaine connexion.
    from django.db.models import Q

    for user in User.objects.filter(Q(email__in=emails) | Q(email__iendswith=".demo.cd")):
        if set(PolicyAcceptance.objects.filter(user=user).values_list("policy_code", flat=True)) >= current:
            continue
        record(user.id, context="DEMO")
        count += 1
    return count


def seed_v75(admin: User, log) -> None:
    log("Seed: dossier v7.5 (écoute et soutien, RUP, Particuliers, Parrains, institutions, politiques)...")
    users = {role: _internal(email, name, role) for email, name, role in INTERNAL}
    _ecoute(users["LISTENING_TEAM"], log)
    _rup(log)
    _particulier(log)
    _parrain(admin, log)
    _institutions(admin, log)
    accepted = _policies(log)
    log(f"  -> {', '.join(all_emails())} ; politiques acceptées pour {accepted} compte(s)")
