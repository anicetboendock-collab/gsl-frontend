"""
Seed de demonstration du Guichet Co-Research & Tech Transfer (Guichet international).

Un binome d'innovation FICTIF, a l'etape 3 (immersion & co-creation) :
- detenteur : `detenteur@technologie.demo.cd` (seed `technology_seed`, technologie appariee au verrou
  de Nzuri Cuivre sur les pieces d'usure) ;
- membre congolais : un jeune chercheur de demonstration (`binome.chercheur@recherche.demo.cd`) ;
- engagement de confidentialite signe, immersion programmee, repartition du capital 51 / 49 proposee,
  plan de compagnonnage de 18 mois avec ses jalons, Welcoming Package en cours.

Tout passe par les vrais services (controles, historique en ajout seul, audit). Idempotent. Apres
`--reset-demo`, le binome et son historique (en ajout seul) sont conserves, detaches de la technologie
supprimee ; le seed suivant le rattache a la technologie recreee.
"""
import datetime
from decimal import Decimal

from django.db import transaction

from accounts.models import ResearcherProfile
from core.demo import technology_seed
from core.demo.runtime import demo_password, ensure_user
from technologies import coresearch
from technologies.models import Binome, Technology

CANDIDATE = ("binome.chercheur@recherche.demo.cd", "Grâce Mbuyi")
CANDIDATE_PROFILE = {
    "institution": "Université de Lubumbashi, Faculté polytechnique (démonstration)",
    "grade": "CHERCHEUR",
    "highest_degree": "MASTER",
    "research_domains": ["Génie des procédés", "Métallurgie extractive"],
    "years_of_experience": 2,
    "bio": "Jeune chercheuse de démonstration (profil fictif) pour le binôme Co-Research.",
}
NOTE = "Binôme de démonstration (fictif) : profil en génie des procédés, complémentaire du procédé de rechargement laser."


def all_emails() -> list[str]:
    return [CANDIDATE[0]]


def seed_coresearch(admin, log) -> None:
    log("Seed: binôme Co-Research de démonstration (Guichet international)...")
    candidate, _ = ensure_user(CANDIDATE[0], CANDIDATE[1], "RESEARCHER", demo_password())
    ResearcherProfile.objects.get_or_create(user=candidate, defaults=CANDIDATE_PROFILE)
    holder_email = technology_seed.HOLDER[0]
    technology = (
        Technology.objects.filter(owner__email=holder_email, title=technology_seed.TECHNOLOGY["title"]).first()
    )
    if technology is None or technology.match_published_at is None:
        log("  -> Binôme ignoré (technologie de démonstration absente ou non appariée).")
        return
    problem_id = technology.matches.values_list("problem_id", flat=True).first()
    existing = Binome.objects.filter(holder=technology.owner, candidate=candidate).first()
    if existing is not None:
        if existing.technology_id is None or existing.problem_id is None:  # detache par --reset-demo
            Binome.objects.filter(id=existing.id).update(technology=technology, problem_id=problem_id)
        return
    with transaction.atomic():
        created = coresearch.admin_create(
            admin.id, technology_id=technology.id, candidate_id=candidate.id, problem_id=problem_id, note=NOTE
        )
        binome_id = created["id"]
        coresearch.accept_confidentiality(candidate.id, binome_id, CANDIDATE[1])
        today = datetime.date.today()
        coresearch.admin_update(
            admin.id,
            binome_id,
            {
                "immersion": {
                    "immersion_location": "Bootcamp de Lubumbashi (démonstration)",
                    "immersion_start_date": today - datetime.timedelta(days=20),
                    "immersion_end_date": today + datetime.timedelta(days=70),
                    "memoir_title": "Reconditionnement local des pièces d'usure de broyeurs par rechargement laser",
                    "memoir_status": "IN_PROGRESS",
                },
                "capital": {
                    "candidate_share": Decimal("41"),
                    "local_coowner": "FONDS_RD",
                    "local_coowner_share": Decimal("10"),
                    "foreign_share": Decimal("49"),
                    "management": "BOTH",
                    "contribution_type": "EXCLUSIVE_LICENCE",
                    "contribution_description": "Licence d'exploitation exclusive du procédé pour la RDC (démonstration).",
                },
                "plan": {
                    "plan_duration_months": 18,
                    "plan_start_date": today - datetime.timedelta(days=20),
                    "plan_objectives": "Maîtrise complète du procédé par l'équipe locale : réglages, contrôle qualité, maintenance.",
                },
                "welcome_package": [
                    {"key": "MOBILITY", "status": "GRANTED", "note": "Bourse de séjour accordée (démonstration)."},
                    {"key": "VISA", "status": "IN_PROGRESS", "note": "Demande de visa de long séjour déposée."},
                    {"key": "FINANCING", "status": "NOT_STARTED", "note": ""},
                ],
            },
        )
        for month, title in (
            (3, "Prise en main de la cellule laser par l'équipe locale"),
            (9, "Production autonome d'une première série de pièces"),
            (18, "Transfert complet : contrôle qualité et maintenance assurés localement"),
        ):
            coresearch.admin_add_milestone(admin.id, binome_id, {"title": title, "month": month, "description": ""})
        first = Binome.objects.get(id=binome_id).milestones.order_by("month").first()
        coresearch.admin_update_milestone(admin.id, binome_id, first.id, {"status": "IN_PROGRESS"})
        coresearch.admin_transition(admin.id, binome_id, "ADVANCE", "Accueil du chercheur étranger et début du bootcamp.")
