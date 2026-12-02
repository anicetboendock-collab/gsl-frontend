"""
Valeurs par defaut PROVISOIRES de la fiche de parametrage (Partie E §9 : « les seuils par defaut a
fournir par la direction »). Toute convention creee avec ces valeurs porte `thresholds_provisional`
et l'ecran l'affiche (« seuil provisoire, a valider par la direction ») jusqu'a leur confirmation.

Sources : le protocole PTF-GCL-2026 fixe entre crochets 10 % pour la reaffectation (article 4) et
10 % pour l'alerte de depassement (article 11) ; les montants en USD sont des propositions.
"""

from decimal import Decimal

PROVISIONAL_THRESHOLDS = {
    "double_signature_threshold_usd": Decimal("5000.00"),
    "competition_threshold_usd": Decimal("2500.00"),
    "cash_ceiling_usd": Decimal("500.00"),
    "alert_threshold_pct": Decimal("10.00"),
    "reallocation_threshold_pct": Decimal("10.00"),
    "management_fee_rate_pct": Decimal("7.00"),
}

# Nombre minimal d'offres documentees au-dela du seuil de mise en concurrence (article 6).
MIN_COMPETING_OFFERS = 3
# Alerte « en attente depuis trop longtemps » sur les depenses engagees non validees.
PENDING_ALERT_DAYS = 5
# Synchronisation consideree comme en retard au-dela de ce delai (synchronisation au moins quotidienne).
SYNC_STALE_HOURS = 26
# Seuil d'alerte « ligne presque epuisee » (part consommee du budget de la ligne).
LINE_NEARLY_EXHAUSTED_PCT = Decimal("90")

DISPOSITIFS = [
    ("MEMOIRE_PROJET", "Mémoire-projet d'entreprise"),
    ("PARCOURS_PME", "Parcours MPME"),
    ("TRANSVERSAL", "Fonctionnement et frais de gestion"),
]

# Axe « nature » (article 5) ; `True` : remuneration individuelle, toujours agregee pour le partenaire.
NATURES = [
    ("BOURSE", "Bourse d'amorçage", True, "6588"),
    ("ANALYSES", "Frais d'expérimentation et d'analyses", False, "6324"),
    ("ENCADREMENT", "Indemnité d'encadrement", True, "6618"),
    ("LABORATOIRE", "Accueil en laboratoire", False, "6328"),
    ("JURY_BOOTCAMP", "Jury Spécial et Bootcamp", False, "6281"),
    ("DIAGNOSTIC_PME", "Diagnostic MPME", False, "6324"),
    ("FORMATION", "Formation", False, "6334"),
    ("ATTESTATION", "Attestation GCL et référencement", False, "6328"),
    ("DEPLACEMENT", "Déplacement", False, "6181"),
    ("PERSONNEL", "Personnel", True, "6611"),
    ("FRAIS_GESTION", "Frais de gestion", False, "6378"),
]
