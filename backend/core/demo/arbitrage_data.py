"""
Jeu de demonstration du moteur d'arbitrage (Lualaba / Haut-Katanga).

Toutes les entreprises et personnes sont fictives ; aucun nom ne designe une
societe reelle. Les localites (Kolwezi, Likasi, Kambove, Kakanda,
Mulungwishi...) sont reelles, leurs decoupages en « chefferies » ici sont
simplifies pour la demonstration.

Notes : on part des valeurs d'exemple des classeurs (`sample_score` de
grids_v1.json) et on ne decrit que les ecarts, pour obtenir des issues
distinctes :

- Nzuri Cuivre & Cobalt : IIAC 92, PCL 92, IAC eleve  → LSO validee, classe A ;
- Kitoko Mining Resources : IIAC 71, PCL declare 97 mais dotation RSE 2025 en
  retard (pilier P4 ramene a zero → 82) et IAC faible → discordance majeure ;
- Mwinda Metals : IIAC 48 (actionnaire PPE, UBO non certifies) → instruction
  conditionnelle, audit forensic requis, auditeur invite.
"""
from datetime import date
from decimal import Decimal

PERIOD = "2026"
RSE_PERIOD = "2025"  # jamais utilisee pour une decision LSO (mais voir rse_overdue : le verrou vaut toutes periodes)

REGULATOR = {"email": "regulateur@arsp.demo.cd", "full_name": "Mireille Kapinga - Direction de la régulation (ARSP)"}
AUDITOR = {"email": "auditeur@cabinet.demo.cd", "full_name": "Patrice Tshiala - Cabinet Tshiala & Associés (audit forensic)"}
SURVEYORS = [
    {"email": "brigade1@collecte.demo.cd", "full_name": "Aline Mwepu - Brigade citoyenne de Kolwezi"},
    {"email": "brigade2@collecte.demo.cd", "full_name": "Didier Kaseya - Brigade citoyenne de Likasi"},
]

PRINCIPALS = [
    {
        "key": "nzuri",
        "email": "dg@nzuri-cuivre.demo.cd",
        "full_name": "Direction Générale - Nzuri Cuivre & Cobalt",
        "entity": {
            "name": "Nzuri Cuivre & Cobalt SA",
            "rccm": "CD/KZI/RCCM/19-B-00412",
            "nif": "A1900412N",
            "arsp_number": "ARSP/DO/2026/0112",
            "sector": "Extraction et hydrometallurgie cuivre-cobalt",
            "territory": "Kolwezi, Lualaba",
        },
        "beneficial_owners": [
            {"full_name": "Jean-Baptiste Kalenga Mukendi", "nationality": "RD Congo", "share_percent": "51", "is_pep": False},
            {"full_name": "Sarah Otieno", "nationality": "Kenya", "share_percent": "29", "is_pep": False},
            {"full_name": "Pierre-Alain Dumont", "nationality": "Belgique", "share_percent": "20", "is_pep": False},
        ],
        "verified_owners": True,
        "pcl": {"PCL1.2": 4, "PCL2.2": 5},  # 92
        "pcl_comments": {"PCL3.1": "Plan triennal 2026-2028 homologue par l'ARSP le 14/02/2026."},
        "iiac": {"AC1.3": 3, "AC2.3": 2, "AC3.4": 1, "AC5.2": 3},  # 92
        "iiac_comments": {"AC1.1": "Registre UBO certifie, concordant avec le RCCM."},
        "rse": [
            {
                "period": RSE_PERIOD,
                "amount_due": Decimal("615000"),
                "due_date": date(2026, 3, 31),
                "amount_paid": Decimal("615000"),
                "paid_at": date(2026, 3, 18),
            }
        ],
        "campaign": {
            "title": "Barometre IAC 2026 - Concession Nzuri (Kolwezi)",
            "territory": "Kolwezi, Lualaba",
            "code": "KZI",
            # [longitude, latitude] : perimetre au nord-ouest de Kolwezi.
            "polygon": [[25.38, -10.72], [25.44, -10.66], [25.52, -10.68], [25.51, -10.77], [25.41, -10.78], [25.38, -10.72]],
            "chefferies": ["Kanina", "Kasulo", "Musompo", "Kapata"],
            "supervisor_organization": "Observatoire citoyen des ressources naturelles du Lualaba (ONG, supervision independante)",
            "households": 110,
            "likert_mean": 3.45,
            "offsets": {"AC4.2": -0.4, "AC4.4": -0.35},
            "ussd": (64, 52),  # (votes, favorables) : 81 % → 6 pts
        },
        "expect": {"outcome": "LICENSED", "classification": "A", "forensic": False},
    },
    {
        "key": "kitoko",
        "email": "dg@kitoko-mining.demo.cd",
        "full_name": "Direction Générale - Kitoko Mining Resources",
        "entity": {
            "name": "Kitoko Mining Resources SARL",
            "rccm": "CD/LKS/RCCM/17-B-00987",
            "nif": "A1700987K",
            "arsp_number": "ARSP/DO/2026/0147",
            "sector": "Extraction cuivre, concentres et cathodes",
            "territory": "Likasi, Haut-Katanga",
        },
        "beneficial_owners": [
            {"full_name": "Eric Kabeya Mwamba", "nationality": "RD Congo", "share_percent": "40", "is_pep": False},
            {"full_name": "Li Wen", "nationality": "Chine", "share_percent": "35", "is_pep": False},
            {"full_name": "Grace Mutombo Ilunga", "nationality": "RD Congo", "share_percent": "25", "is_pep": False},
        ],
        "verified_owners": True,
        "pcl": {"PCL1.2": 6, "PCL2.1": 8, "PCL4.2": 6},  # 97 declare ; P4 (15) neutralise par le verrou RSE → 82
        "pcl_comments": {"PCL4.2": "Delais de paiement declares a 21 jours (auto-declaration)."},
        "iiac": {
            "AC1.2": 4, "AC1.3": 3, "AC2.1": 4, "AC2.2": 3, "AC2.4": 1, "AC3.3": 2,
            "AC3.4": 1, "AC4.1": 4, "AC4.3": 2, "AC4.4": 1, "AC5.2": 2, "AC5.3": 2,
        },  # 71
        "iiac_comments": {},
        "rse": [
            {
                "period": RSE_PERIOD,
                "amount_due": Decimal("540000"),
                "due_date": date(2026, 3, 31),
                "amount_paid": Decimal("150000"),
                "paid_at": None,
            }
        ],
        "campaign": {
            "title": "Barometre IAC 2026 - Concession Kitoko (Likasi)",
            "territory": "Likasi, Haut-Katanga",
            "code": "LKS",
            "polygon": [[26.68, -10.97], [26.74, -10.93], [26.82, -10.95], [26.80, -11.02], [26.71, -11.02], [26.68, -10.97]],
            "chefferies": ["Kikula", "Panda", "Shituru"],
            "supervisor_organization": "Commission diocesaine Justice et Paix de Likasi (supervision independante)",
            "households": 104,
            "likert_mean": 1.75,
            "offsets": {"AC2.1": -0.3, "AC4.2": -0.5, "AC3.1": -0.3},
            "ussd": (45, 26),  # 57,8 % → 3 pts
        },
        "expect": {"outcome": "DISCORDANCE", "classification": None, "forensic": False},
    },
    {
        "key": "mwinda",
        "email": "dg@mwinda-metals.demo.cd",
        "full_name": "Direction Générale - Mwinda Metals",
        "entity": {
            "name": "Mwinda Metals SA",
            "rccm": "CD/LKS/RCCM/21-B-01533",
            "nif": "A2101533M",
            "arsp_number": "ARSP/DO/2026/0163",
            "sector": "Extraction et traitement de minerais cupro-cobaltiferes",
            "territory": "Kambove, Haut-Katanga",
        },
        "beneficial_owners": [
            {"full_name": "Victor Ngoy Kasongo", "nationality": "RD Congo", "share_percent": "51", "is_pep": True},
            {"full_name": "Daniel Mbuyi Tshibangu", "nationality": "RD Congo", "share_percent": "24", "is_pep": False},
            {"full_name": "Hassan Farouk", "nationality": "Liban", "share_percent": "25", "is_pep": False},
        ],
        "verified_owners": False,
        "pcl": {
            "PCL1.1": 5, "PCL1.2": 3, "PCL1.4": 3, "PCL2.1": 5, "PCL2.2": 4, "PCL2.3": 3,
            "PCL2.4": 2, "PCL3.3": 4, "PCL4.2": 3, "PCL4.3": 2, "PCL5.3": 2,
        },  # 72
        "pcl_comments": {},
        "iiac": {
            "AC1.1": 4, "AC1.2": 2, "AC1.3": 2, "AC1.4": 3,
            "AC2.1": 4, "AC2.2": 2, "AC2.3": 2, "AC2.4": 1,
            "AC3.1": 4, "AC3.2": 2, "AC3.3": 2, "AC3.4": 1,
            "AC4.1": 3, "AC4.2": 3, "AC4.3": 2, "AC4.4": 1,
            "AC5.1": 6, "AC5.2": 1, "AC5.3": 3,
        },  # 48
        "iiac_comments": {
            "AC1.1": "Declaration UBO deposee mais non certifiee.",
            "AC1.2": "Actionnaire majoritaire identifie comme personne politiquement exposee ; filtrage PPE incomplet.",
        },
        "rse": [],
        "campaign": {
            "title": "Barometre IAC 2026 - Concession Mwinda (Kambove)",
            "territory": "Kambove, Haut-Katanga",
            "code": "KBV",
            "polygon": [[26.55, -10.87], [26.60, -10.83], [26.66, -10.85], [26.65, -10.91], [26.57, -10.91], [26.55, -10.87]],
            "chefferies": ["Kambove", "Mulungwishi", "Kakanda"],
            "supervisor_organization": "Reseau des organisations de la societe civile de Kambove (supervision independante)",
            "households": 102,
            "likert_mean": 2.55,
            "offsets": {"AC4.3": -0.4},
            "ussd": (50, 31),  # 62 % → 3 pts
        },
        "expect": {"outcome": "LICENSED", "classification": None, "forensic": True},
    },
]

SMES = [
    {
        "key": "tshikala",
        "email": "contact@tshikala-mecanique.demo.cd",
        "full_name": "Gérance - Atelier Mécanique Tshikala",
        "entity": {
            "name": "Atelier Mecanique Tshikala SARL",
            "rccm": "CD/KZI/RCCM/16-B-00231",
            "nif": "A1600231T",
            "arsp_number": "ARSP/ST/2026/0418",
            "sector": "Maintenance d'engins miniers et chaudronnerie",
            "territory": "Kolwezi, Lualaba",
        },
        "beneficial_owners": [{"full_name": "Albert Tshikala Mbayo", "nationality": "RD Congo", "share_percent": "100", "is_pep": False}],
        "ivp": {"P1.1": 10, "P3.3": 3},  # 90
        "iiac": {"AC2.1": 5, "AC2.4": 1, "AC3.4": 1, "AC4.1": 5, "AC5.2": 2},  # 88
    },
    {
        "key": "kayembe",
        "email": "contact@kayembe-transports.demo.cd",
        "full_name": "Gérance - Transports Kayembe & Fils",
        "entity": {
            "name": "Transports Kayembe & Fils SARL",
            "rccm": "CD/LKS/RCCM/18-B-00654",
            "nif": "A1800654K",
            "arsp_number": "ARSP/ST/2026/0502",
            "sector": "Transport, levage et maintenance legere",
            "territory": "Likasi, Haut-Katanga",
        },
        "beneficial_owners": [
            {"full_name": "Joseph Kayembe Mwenze", "nationality": "RD Congo", "share_percent": "60", "is_pep": False},
            {"full_name": "Marie Kayembe Nsenga", "nationality": "RD Congo", "share_percent": "40", "is_pep": False},
        ],
        "ivp": {
            "P1.1": 6, "P1.2": 3, "P1.3": 2,
            "P2.1": 3, "P2.2": 4, "P2.3": 2, "P2.4": 2, "P2.5": 2,
            "P3.1": 4, "P3.2": 3, "P3.3": 1,
            "P4.1": 6, "P4.2": 3, "P4.3": 2,
            "P5.1": 5, "P5.2": 4, "P5.3": 3,
        },  # 55
        "iiac": {
            "AC1.2": 3, "AC1.3": 2, "AC1.4": 3, "AC2.1": 3, "AC2.2": 3, "AC2.3": 2, "AC2.4": 1,
            "AC3.3": 2, "AC4.1": 3, "AC4.2": 4, "AC4.3": 2, "AC4.4": 1, "AC5.2": 1,
        },  # 64
    },
    {
        "key": "kanyama",
        "email": "contact@kanyama-equipements.demo.cd",
        "full_name": "Gérance - Kanyama Équipements Industriels",
        "entity": {
            "name": "Kanyama Equipements Industriels SARL",
            "rccm": "CD/LSH/RCCM/22-B-02210",
            "nif": "A2202210E",
            "arsp_number": "ARSP/ST/2026/0611",
            "sector": "Fourniture et entretien d'equipements industriels",
            "territory": "Lubumbashi, Haut-Katanga",
        },
        "beneficial_owners": [
            {"full_name": "Fiston Kanyama Kalombo", "nationality": "RD Congo", "share_percent": "70", "is_pep": False},
            {"full_name": "Ruth Ilunga Kapend", "nationality": "RD Congo", "share_percent": "30", "is_pep": False},
        ],
        "ivp": None,  # pas d'IVP valide
        "iiac": {
            "AC1.3": 3, "AC2.1": 4, "AC2.2": 3, "AC2.4": 2, "AC3.1": 5, "AC3.3": 2,
            "AC4.1": 4, "AC4.2": 3, "AC4.4": 1, "AC5.2": 2, "AC5.3": 1,
        },  # 72
    },
    {
        "key": "mbuyu",
        "email": "contact@mbuyu-gardiennage.demo.cd",
        "full_name": "Gérance - Mbuyu Sécurité & Gardiennage",
        "entity": {
            "name": "Mbuyu Securite & Gardiennage SARL",
            "rccm": "CD/KZI/RCCM/23-B-00877",
            "nif": "A2300877B",
            "arsp_number": "ARSP/ST/2026/0655",
            "sector": "Gardiennage de sites miniers",
            "territory": "Kolwezi, Lualaba",
        },
        "beneficial_owners": [],  # aucun beneficiaire effectif declare : AC1.1 = 0
        "ivp": {"P1.1": 6, "P2.2": 4, "P3.1": 4, "P3.2": 3, "P3.3": 1, "P4.1": 5, "P5.2": 2},  # 68
        "iiac": {"AC1.1": 0, "AC1.2": 3, "AC2.1": 4, "AC4.1": 4, "AC5.2": 2},  # verrou AC1.1 → disqualifie
        "iiac_comments": {"AC1.1": "Aucune declaration de beneficiaires effectifs deposee a la date de l'evaluation."},
        "blocked": True,
        "contestation": "Le registre des beneficiaires effectifs a ete depose au Guichet unique de creation d'entreprise le "
        "12/08/2026 ; le certificat de depot etait en cours de delivrance au moment de l'evaluation. Nous demandons la "
        "revision de la note AC1.1 et la levee du blocage.",
    },
]

# Problematiques soumises par des donneurs d'ordre (un donneur d'ordre est avant tout une
# entreprise) et publiees au guichet de la chaine de valeur miniere : elles figurent au
# catalogue etudiant comme celles des entreprises.
PRINCIPAL_PROBLEMS = [
    {
        "principal": "nzuri",
        "guichet_code": "GCL-MVCS",
        "title": "Récupération du cobalt résiduel dans les rejets de lixiviation du site de Kolwezi",
        "description": "Nos rejets de lixiviation contiennent encore une fraction de cobalt que le circuit actuel ne récupère "
        "pas, et leur volume croît avec la production de cathodes de cuivre.",
        "challenge": "Concevoir et chiffrer un procédé de récupération du cobalt résiduel (précipitation sélective, résines "
        "ou bio-lixiviation) adapté aux teneurs et aux volumes du site, avec un bilan environnemental favorable.",
        "constraints": "Intégration au circuit hydrométallurgique existant sans arrêt de production ; réactifs disponibles "
        "auprès de fournisseurs du Lualaba.",
        "required_skills": ["Hydrométallurgie", "Génie des procédés", "Analyse technico-économique"],
        "deliverables": "Étude de faisabilité, essais de laboratoire sur échantillons fournis et chiffrage d'une unité pilote.",
        "location": "Kolwezi, Lualaba",
        "budget_indicative": 75000,
        "comment": "Problematique de donneur d'ordre publiee : sujet prioritaire pour la chaine de valeur locale.",
    },
    {
        "principal": "nzuri",
        "guichet_code": "GCL-MVCS",
        "title": "Fabrication locale des pièces d'usure des broyeurs à boulets",
        "description": "Les revêtements et boulets de broyage sont importés, avec des délais de livraison de 10 à 14 semaines "
        "qui imposent des stocks de sécurité coûteux.",
        "challenge": "Identifier les pièces d'usure fabricables par des ateliers et fonderies de la province et définir le "
        "cahier des charges, les contrôles qualité et l'accompagnement nécessaires pour les qualifier.",
        "constraints": "Tenue à l'abrasion au moins équivalente aux pièces importées ; traçabilité des coulées.",
        "required_skills": ["Métallurgie", "Maintenance industrielle", "Sous-traitance locale"],
        "deliverables": "Cartographie des fournisseurs locaux, cahier des charges technique et plan de qualification.",
        "location": "Kolwezi, Lualaba",
        "budget_indicative": 40000,
        "comment": "Publiee pour mobiliser etudiants et chercheurs sur le contenu local de la maintenance.",
    },
]

AUDITOR_MISSION = (
    "Audit forensic prealable a toute commande ferme (IIAC 48/100, instruction conditionnelle) : verification du registre des "
    "beneficiaires effectifs, filtrage PPE de l'actionnaire majoritaire et revue des flux de paiement 2025-2026."
)
AUDITOR_MISSION_DAYS = 90


def all_emails() -> list[str]:
    return (
        [REGULATOR["email"], AUDITOR["email"]]
        + [s["email"] for s in SURVEYORS]
        + [p["email"] for p in PRINCIPALS]
        + [s["email"] for s in SMES]
    )
