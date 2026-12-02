"""
Donnees de demonstration des tableaux de bord du dossier v3.1 (Partie C) :
- compte « Institutions » (institution@ministere.demo.cd, mot de passe de demonstration) avec un
  verrou publie, case « institution publique » cochee ;
- bibliotheque du pack developpeur (note methodologique TCO, classeurs IVP-MPME et PCL vierges),
  chargee comme en production par `load_library_documents`.
"""

from accounts.models import CompanyProfile
from core.demo.runtime import demo_password, ensure_user

INSTITUTION_EMAIL = "institution@ministere.demo.cd"
INSTITUTION_NAME = "Ministère de l'Industrie (démonstration)"
INSTITUTION_PROBLEM = {
    "title": "Compteurs d'eau et d'électricité importés pour les bâtiments publics",
    "description": (
        "Les bâtiments administratifs sont équipés de compteurs d'eau et d'électricité entièrement importés, "
        "avec des délais de remplacement de plusieurs mois."
    ),
    "challenge": (
        "Concevoir des compteurs fiables, étalonnés et réparables localement, à partir de composants disponibles en RDC, "
        "pour un coût inférieur à l'importation."
    ),
}


def all_emails() -> list[str]:
    return [INSTITUTION_EMAIL]


def seed_dashboards_v31(admin, log) -> None:
    from documents import library_files
    from guichets.models import Guichet
    from problems.models import Problem

    log("Seed: bibliotheque du pack v3.1 et compte « Institutions »...")
    states = library_files.load(admin.id)
    log("  -> bibliotheque : " + ", ".join(f"{code} {state}" for code, state in states.items()))

    user, _ = ensure_user(INSTITUTION_EMAIL, "Direction de l'Industrie (démonstration)", "INSTITUTION", demo_password())
    company, _ = CompanyProfile.objects.get_or_create(user=user, defaults={"name": INSTITUTION_NAME, "sector": "Administration publique"})
    guichet = Guichet.objects.filter(status="ACTIVE", is_sensitive=False).order_by("order").first()
    if guichet and not Problem.objects.filter(company=company, title=INSTITUTION_PROBLEM["title"]).exists():
        Problem.objects.create(
            company=company,
            guichet=guichet,
            status="PUBLISHED",
            confidentiality="PUBLIC",
            is_public_institution=True,
            **INSTITUTION_PROBLEM,
        )
    log(f"  -> {INSTITUTION_EMAIL}")
