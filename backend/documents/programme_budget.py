"""
Budget previsionnel 2027-2028 du Programme (graphique et tableau du pack, Graphiques/budget.png), retire du site public
par la note GCL-SITE-2026-11-TRA (12 novembre 2026) et deplace dans l'espace partenaire : donateurs, partenaires et
autorites valides par la Coordination Generale (`documents.partner_access`). Ces chiffres ne sont jamais embarques
dans le code du site (paquets JavaScript publics) : ils ne sont servis que par GET /documents-du-programme/budget.
"""

TITLE = "Budget prévisionnel 2027-2028"
PERIOD = "Années civiles 2027 et 2028"

# (poste, montant en USD, part du total) : ordre du graphique fourni.
LINES: tuple[tuple[str, int, str], ...] = (
    ("Accompagnement des MPME (Parcours MPME)", 8_212_000, "36,3 %"),
    ("Mémoire-projet d'entreprise", 4_516_000, "20,0 %"),
    ("Bootcamps : Bootcamp industriel NMVF et Bootcamp de renforcement des capacités de 30 jours", 3_110_000, "13,8 %"),
    ("Gestion du projet", 2_669_000, "11,8 %"),
    ("Événements, communication et marketing", 2_463_000, "10,9 %"),
    ("Imprévus", 1_130_000, "5,0 %"),
    ("IS-Santé GCL", 500_000, "2,2 %"),
)
TOTAL_LABEL = "22,6 millions USD"
BENEFICIARIES_SHARE = (
    "Plus de 70 % du budget va directement aux bénéficiaires : MPME, étudiants-chercheurs, participants aux bootcamps et recherche en santé."
)
NOTES = (
    "Budget prévisionnel, susceptible d'ajustement selon les financements mobilisés.",
    "Le Bootcamp industriel NMVF est organisé tous les deux ans : la période 2027-2028 compte une promotion.",
    "La réserve pour imprévus n'est utilisée que sur justification présentée au comité de suivi des partenaires.",
)


def budget() -> dict:
    return {
        "title": TITLE,
        "period": PERIOD,
        "total_usd": sum(amount for _, amount, _ in LINES),
        "total_label": TOTAL_LABEL,
        "lines": [{"label": label, "amount_usd": amount, "share": share} for label, amount, share in LINES],
        "beneficiaries_share": BENEFICIARIES_SHARE,
        "notes": list(NOTES),
    }
