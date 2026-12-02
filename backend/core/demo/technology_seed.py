"""
Seed de demonstration du Guichet international et du verrou anonyme.

- Un detenteur de technologie (`detenteur@technologie.demo.cd`, organisation signalee
  « (démonstration) ») : profil complet, accord de confidentialite signe, fiche
  FE-GCL-BREVET-2026 soumise, examinee puis rapprochee du verrou de Nzuri Cuivre sur
  les pieces d'usure des broyeurs, avec rapport d'appariement publie et proposition de
  conditions de licence ;
- un verrou publie SANS le nom de l'entreprise (Kivu Mining Services) : il apparait
  comme « Entreprise confidentielle » dans les catalogues.

Tout passe par les vrais services (accord, soumission, revue, appariement, audit).
Idempotent : rien n'est recree si la fiche ou le verrou existent deja.
"""
from django.db import transaction

from core.demo import arbitrage_data
from core.demo.runtime import demo_password, ensure_user
from core.permissions import AuthContext
from problems import services as problem_services
from problems.models import Problem
from technologies import services
from technologies.models import TechHolderProfile, Technology

HOLDER = ("detenteur@technologie.demo.cd", "Ana Quispe")
HOLDER_PROFILE = {
    "organization": "Laser Andes SAC (démonstration)",
    "holder_type": "INDUSTRIAL_COMPANY",
    "country": "Pérou",
    "website": "https://laser-andes.example",
    "function": "Directrice du développement international",
    "description": "Rechargement laser de pièces d'usure pour l'industrie minière. Fiche de démonstration.",
}
TECHNOLOGY = {
    "title": "Rechargement laser des pièces d'usure de broyeurs",
    "description": (
        "Procédé de rechargement par laser de revêtements anti-usure (carbures de tungstène) sur les pièces de "
        "broyeurs à boulets et de concasseurs. La durée de vie des pièces est multipliée par trois à cinq, et les "
        "pièces usées sont reconditionnées au lieu d'être réimportées."
    ),
    "trl": 9,
    "maturity_evidence": "Exploitation industrielle continue depuis 2019 dans trois mines de cuivre andines.",
    "applications": "Revêtements de broyeurs à boulets, godets de chargeuses, mâchoires et cônes de concasseurs.",
    "sectors": ["MINES_METALLURGIE", "ELECTRONIQUE_AUTOMATISATION"],
    "industrial_references": "Trois concentrateurs de cuivre au Pérou et au Chili (2019-2026), références de démonstration.",
    "patent_status": "GRANTED",
    "patent_title": "Procédé de rechargement laser multicouche de pièces d'usure",
    "patent_number": "PE-2019-000123 (démonstration)",
    "patent_countries": ["Pérou", "Chili"],
    "licence_conditions": "Licence non exclusive par territoire, redevance sur le chiffre d'affaires des pièces reconditionnées.",
    "transfer_support": "Assistance au démarrage de l'atelier, formation de huit opérateurs, contrôle qualité la première année.",
}
LICENCE = {
    "licence_type": "NON_EXCLUSIVE",
    "territory": "République démocratique du Congo",
    "duration": "10 ans renouvelables",
    "upfront_fee": "À définir selon la capacité de l'atelier",
    "royalties": "3 % du chiffre d'affaires des pièces reconditionnées",
    "technical_assistance": "Six mois d'assistance sur site au démarrage.",
    "training": "Formation de huit opérateurs et d'un responsable qualité.",
    "other_conditions": "Dépôt du brevet en RDC à la charge de l'entreprise bénéficiaire, avant toute production.",
}
# Verrou de Nzuri Cuivre sur les pieces d'usure (seed d'arbitrage), repere par son titre.
NZURI_PROBLEM_TITLE = next(p["title"] for p in arbitrage_data.PRINCIPAL_PROBLEMS if "usure" in p["title"])
MATCH_RATIONALE = (
    "Le rechargement laser permet de reconditionner localement les revêtements et boulets aujourd'hui importés, "
    "avec une tenue à l'abrasion au moins équivalente et une traçabilité par pièce."
)
REPORT_SUMMARY = (
    "Votre technologie correspond au besoin d'un donneur d'ordre du Lualaba : la fabrication locale des pièces "
    "d'usure des broyeurs. Prochaine étape : identification d'une MPME partenaire et calcul du coût complet."
)

ANONYMOUS_PROBLEM = {
    "company_email": "contact@kivuminingservices.cd",
    "title": "Production locale de chaux vive pour la neutralisation des effluents",
    "description": (
        "Nous importons la chaux vive utilisée pour neutraliser les effluents acides de notre usine. Les délais "
        "d'approvisionnement imposent des stocks de sécurité importants."
    ),
    "challenge": (
        "Identifier un gisement de calcaire exploitable et dimensionner une unité de calcination locale capable de "
        "fournir une chaux de qualité constante, au même coût complet que la chaux importée."
    ),
    "required_skills": ["Génie des procédés", "Géologie", "Analyse technico-économique"],
    "deliverables": "Étude de faisabilité, essais de calcination et chiffrage d'une unité pilote.",
    "location": "Haut-Katanga",
}


def all_emails() -> list[str]:
    return [HOLDER[0]]


def seed_technologies(admin, log) -> None:
    log("Seed: Guichet international (détenteur de technologie) et verrou anonyme...")
    _seed_anonymous_problem(admin, log)
    _seed_holder(admin, log)


def _admin_auth(admin) -> AuthContext:
    return AuthContext(user_id=str(admin.id), roles=["ADMIN"], guichet_scopes=[], mfa_verified=True)


def _seed_anonymous_problem(admin, log) -> None:
    from accounts.models import User

    owner = User.objects.filter(email=ANONYMOUS_PROBLEM["company_email"]).first()
    reference = Problem.objects.filter(title=NZURI_PROBLEM_TITLE).select_related("guichet").first()
    if owner is None or reference is None:
        log("  -> Verrou anonyme ignoré (entreprise ou guichet de démonstration absent).")
        return
    if Problem.objects.filter(company__user=owner, title=ANONYMOUS_PROBLEM["title"]).exists():
        return
    with transaction.atomic():
        created = problem_services.create_problem(
            str(owner.id),
            {
                "guichet_id": reference.guichet_id,
                "title": ANONYMOUS_PROBLEM["title"],
                "description": ANONYMOUS_PROBLEM["description"],
                "challenge": ANONYMOUS_PROBLEM["challenge"],
                "required_skills": ANONYMOUS_PROBLEM["required_skills"],
                "deliverables": ANONYMOUS_PROBLEM["deliverables"],
                "location": ANONYMOUS_PROBLEM["location"],
                "confidentiality": "PUBLIC",
                "is_anonymous": True,
                "document_ids": [],
            },
        )
        problem_services.review_problem(str(created["id"]), _admin_auth(admin), "PUBLISHED", None)


def _seed_holder(admin, log) -> None:
    user, _ = ensure_user(HOLDER[0], HOLDER[1], "TECH_HOLDER", demo_password())
    services.create_holder_profile(user)
    if not TechHolderProfile.objects.filter(user=user, holder_type__isnull=False).exists():
        services.update_profile(user.id, HOLDER_PROFILE)
    if services.current_acceptance(user.id) is None:
        services.accept_nda(user.id, version=services.current_nda().version, signature_name=HOLDER[1])
    if Technology.objects.filter(owner=user, title=TECHNOLOGY["title"]).exists():
        return
    with transaction.atomic():
        technology = services.create_draft(user.id, TECHNOLOGY)
        services.submit(user.id, technology["id"])
        services.admin_review(admin.id, technology["id"], "UNDER_REVIEW", "Dossier recevable : examen technique en cours.")
        problem = problem_services.published_problems_queryset().filter(title=NZURI_PROBLEM_TITLE).first()
        if problem is None:
            log("  -> Appariement ignoré (verrou Nzuri Cuivre absent, seed d'arbitrage non chargé).")
        else:
            services.admin_add_match(admin.id, technology["id"], problem.id, MATCH_RATIONALE)
            services.admin_publish_report(admin.id, technology["id"], REPORT_SUMMARY)
        services.save_licence_proposal(user.id, technology["id"], LICENCE, submit_proposal=True)
