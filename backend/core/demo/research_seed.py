"""
Seed de demonstration de l'encadrement des memoires (Parcours 1) et du profil chercheur.

- Trois centres de recherche universitaires verifies, signales « (démonstration) » dans
  leur nom, chacun avec un responsable (compte RESEARCH_CENTER `*@recherche.demo.cd`) ;
- un chercheur (`dr.kalombo@recherche.demo.cd`) et sa candidature soumise sur une
  problematique publiee, acceptee par son centre ;
- les candidatures historiques soumises recoivent, avant leur soumission, l'accord de
  leur encadreur (Prof. Albert Mbaya ou Prof. Beatrice Nsimba) et d'un centre ;
- un brouillon de Grace Kalala attend la reponse du Prof. Albert Mbaya (demande en
  attente dans son espace « Demandes d'encadrement »).

Les accords passent par les vrais services (demande, reponse, notifications, audit).
"""
from django.db import transaction

from accounts.models import ResearcherProfile, User
from applications import endorsements
from applications import services as application_services
from applications.models import Application, ApplicationEndorsement
from core.demo.runtime import demo_password, ensure_user, make_pdf, upload_scanned
from core.permissions import AuthContext
from guichets.models import Guichet, University
from research.models import ResearchCenter, ResearchCenterMember, ResearchCenterStatus

DEMO_SUFFIX = " (démonstration)"

CENTERS = [
    {
        "key": "UNILU",
        "name": "Centre de Recherche en Hydrométallurgie de l'UNILU" + DEMO_SUFFIX,
        "acronym": "CRH-UNILU",
        "university_name": "Universite de Lubumbashi",
        "city": "Lubumbashi",
        "province": "Haut-Katanga",
        "description": "Procédés hydrométallurgiques du cuivre et du cobalt, traitement des eaux de procédé. Fiche de démonstration.",
        "responsible": ("crh.unilu@recherche.demo.cd", "Dr. Josué Mwilambwe"),
    },
    {
        "key": "UNIKIN",
        "name": "Laboratoire d'Énergies Renouvelables de l'UNIKIN" + DEMO_SUFFIX,
        "acronym": "LER-UNIKIN",
        "university_name": "Universite de Kinshasa",
        "city": "Kinshasa",
        "province": "Kinshasa",
        "description": "Mini-réseaux solaires, stockage et efficacité énergétique. Fiche de démonstration.",
        "responsible": ("ler.unikin@recherche.demo.cd", "Dr. Clarisse Mbuyi"),
    },
    {
        "key": "UNIKIS",
        "name": "Centre de Recherche en Sciences de la Santé de l'UNIKIS" + DEMO_SUFFIX,
        "acronym": "CRSS-UNIKIS",
        "university_name": "Universite de Kisangani",
        "city": "Kisangani",
        "province": "Tshopo",
        "description": "Santé communautaire, chaîne du froid et pharmacopée locale. Fiche de démonstration.",
        "responsible": ("crss.unikis@recherche.demo.cd", "Dr. Benoît Lofembe"),
    },
]

RESEARCHER = {
    "email": "dr.kalombo@recherche.demo.cd",
    "full_name": "Dr. Pascal Kalombo",
    "center": "UNILU",
    "institution": "Université de Lubumbashi",
    "grade": "CHEF_DE_TRAVAUX",
    "highest_degree": "DOCTORAT",
    "research_domains": ["Traçabilité des minerais", "Chaînes d'approvisionnement", "Blockchain"],
    "years_of_experience": 9,
    "bio": "Chef de travaux, travaux sur la traçabilité numérique des minerais du Haut-Katanga.",
}
RESEARCHER_APPLICATION = {
    "guichet_code": "GCL-MVCS",
    "problem_title": "Traçabilité numérique de la chaîne d'approvisionnement en minerais",
    "motivation": "Mes travaux post-doctoraux modélisent la traçabilité des lots de cuivre-cobalt de la mine à l'export ; "
    "je propose de les adapter à la chaîne d'approvisionnement de l'entreprise.",
}

# Encadreur et centre par universite de l'etudiant (comptes du seed historique).
SUPERVISOR_BY_UNIVERSITY = {
    "Universite de Kinshasa": "albert.mbaya@unikin.ac.cd",
    "Universite de Goma": "albert.mbaya@unikin.ac.cd",
    "Universite de Lubumbashi": "beatrice.nsimba@unilu.ac.cd",
    "Universite de Kisangani": "beatrice.nsimba@unilu.ac.cd",
}
CENTER_BY_UNIVERSITY = {
    "Universite de Kinshasa": "UNIKIN",
    "Universite de Goma": "UNIKIN",
    "Universite de Lubumbashi": "UNILU",
    "Universite de Kisangani": "UNIKIS",
}
# Brouillon dont l'encadrement attend la reponse du professeur de demonstration.
PENDING_DRAFT = ("grace.kalala@etu.unikin.ac.cd", "GCL-GIC")


def all_emails() -> list[str]:
    return [c["responsible"][0] for c in CENTERS] + [RESEARCHER["email"]]


def center_names() -> list[str]:
    return [c["name"] for c in CENTERS]


def _centers() -> dict[str, ResearchCenter]:
    by_name = {c.name: c for c in ResearchCenter.objects.filter(name__in=center_names())}
    return {c["key"]: by_name[c["name"]] for c in CENTERS if c["name"] in by_name}


def seed_research(log) -> None:
    """Centres, responsables et chercheur (avant les candidatures, qui en ont besoin)."""
    log("Seed: centres de recherche et chercheur...")
    password = demo_password()
    for spec in CENTERS:
        with transaction.atomic():
            center = ResearchCenter.objects.filter(name=spec["name"]).first()
            if center is None:
                center = ResearchCenter.objects.create(
                    name=spec["name"],
                    acronym=spec["acronym"],
                    university=University.objects.filter(name=spec["university_name"]).first(),
                    city=spec["city"],
                    province=spec["province"],
                    description=spec["description"],
                    contact_email=spec["responsible"][0],
                    status=ResearchCenterStatus.ACTIVE,
                )
            email, full_name = spec["responsible"]
            user, _ = ensure_user(email, full_name, "RESEARCH_CENTER", password)
            ResearchCenterMember.objects.get_or_create(center=center, user=user, defaults={"role_label": "Responsable"})
    centers = _centers()
    with transaction.atomic():
        user, _ = ensure_user(RESEARCHER["email"], RESEARCHER["full_name"], "RESEARCHER", password)
        profile, _ = ResearcherProfile.objects.get_or_create(
            user=user,
            defaults={
                "institution": RESEARCHER["institution"],
                "research_center": centers.get(RESEARCHER["center"]),
                **{k: RESEARCHER[k] for k in ("grade", "highest_degree", "research_domains", "years_of_experience", "bio")},
            },
        )
        if profile.research_center_id is None:  # centre supprime par --reset-demo puis recree
            profile.research_center = centers.get(RESEARCHER["center"])
            profile.save(update_fields=["research_center", "updated_at"])


def _auth(user: User, role: str) -> AuthContext:
    return AuthContext(user_id=str(user.id), roles=[role], guichet_scopes=[], mfa_verified=True)


def _accept(endorsement: ApplicationEndorsement, comment: str) -> None:
    if endorsement.kind == "SUPERVISOR":
        auth = _auth(endorsement.user, "PROFESSOR")
    else:
        member = ResearchCenterMember.objects.filter(center=endorsement.research_center).select_related("user").first()
        auth = _auth(member.user, "RESEARCH_CENTER")
    endorsements.decide_request(auth, endorsement.id, "ACCEPTED", comment)


def endorse_for_submission(application_id, student: dict, *, accept_supervisor: bool = True) -> None:
    """Choisit l'encadreur et le centre de l'etudiant puis fait accepter les demandes (seed des candidatures)."""
    application = Application.objects.select_related("user").get(id=application_id)
    supervisor = User.objects.get(email=SUPERVISOR_BY_UNIVERSITY[student["university_name"]])
    center = _centers()[CENTER_BY_UNIVERSITY[student["university_name"]]]
    application_services.update_draft_application(
        application.id, str(application.user_id), {"supervisor_id": str(supervisor.id), "research_center_id": str(center.id)}
    )
    current = endorsements.current_endorsements(application)
    _accept(current["RESEARCH_CENTER"], "Le centre accueille volontiers ce travail.")
    if accept_supervisor:
        _accept(current["SUPERVISOR"], "J'accepte d'encadrer ce mémoire.")


def seed_pending_supervision(students: dict, log) -> None:
    """Brouillon de Grace Kalala : le centre a accepte, le Prof. Albert Mbaya doit encore repondre."""
    email, code = PENDING_DRAFT
    application = Application.objects.filter(user__email=email, guichet__code=code, status="DRAFT").first()
    if application is None or ApplicationEndorsement.objects.filter(application=application).exists():
        return
    log("Seed: demande d'encadrement en attente pour le professeur de demonstration...")
    with transaction.atomic():
        endorse_for_submission(application.id, students[email], accept_supervisor=False)


def seed_researcher_application(admin, log) -> None:
    """Candidature du chercheur sur une problematique publiee, acceptee par son centre puis soumise."""
    from problems import services as problem_services

    user = User.objects.get(email=RESEARCHER["email"])
    guichet = Guichet.objects.get(code=RESEARCHER_APPLICATION["guichet_code"])
    if Application.objects.filter(user=user, guichet=guichet).exists():
        return
    problem = problem_services.published_problems_queryset().filter(title=RESEARCHER_APPLICATION["problem_title"]).first()
    log("Seed: candidature du chercheur de demonstration...")
    profile = user.researcher_profile
    with transaction.atomic():
        cv = upload_scanned(
            make_pdf(f"CV - {user.full_name}", [f"Chercheur : {user.email}", f"Institution : {profile.institution}"]),
            f"CV-{user.email}.pdf",
            user.id,
            "CONFIDENTIAL",
        )
        draft = application_services.create_draft_application(
            str(user.id),
            {
                "guichet_id": guichet.id,
                **({"problem_id": str(problem.id)} if problem else {}),
                "motivation": RESEARCHER_APPLICATION["motivation"],
                "form_data": {
                    "institution": profile.institution,
                    "grade": "Chef de travaux",
                    "highest_degree": "Doctorat",
                    "research_domains": ", ".join(profile.research_domains or []),
                    "cv": str(cv.id),
                },
                "research_center_id": str(profile.research_center_id),
            },
        )
        application = Application.objects.get(id=draft["id"])
        _accept(endorsements.current_endorsements(application)["RESEARCH_CENTER"], "Travail rattaché à notre axe traçabilité.")
        application_services.submit_application(draft["id"], str(user.id), [str(cv.id)])
