"""
Referentiel du formulaire de candidature « Elle Fournit 2027 ».

Structure en huit etapes de la note au developpeur GCL-SITE-2026-11-EF (19 novembre 2026, chapitre 2 et annexe C), qui
redefinit le formulaire du 13 novembre (modele GCL-EF-2027-FC) : les questions du modele qui ne figurent pas dans la note
(capacites, references, normes, acheteurs vises, motivation) sont conservees, facultatives, pour que le dossier complet
reste faisable sur telephone en moins de quinze minutes (critere de recette, chapitre 13).

Les libelles sont rendus sans tiret long (`label`, `description`).
"""

import datetime
from dataclasses import dataclass
from zoneinfo import ZoneInfo

from contact.catalog import PROVINCES

KINSHASA = ZoneInfo("Africa/Kinshasa")


@dataclass(frozen=True)
class Campaign:
    code: str
    title: str
    # Numero de dossier : <prefixe>-<6 chiffres> (EF27-000001, note, chapitre 2).
    reference_prefix: str
    # Ouverture (incluse) et fin (exclue) des depots, heure de Kinshasa.
    opens_at: datetime.datetime
    closes_before: datetime.datetime
    opens_label: str
    closes_label: str
    results_label: str
    # Categorie B : age de 18 a 35 ans a cette date (ouverture du Bootcamp de Kolwezi, note, chapitre 2).
    age_reference_date: datetime.date
    age_reference_label: str


CAMPAIGNS: dict[str, Campaign] = {
    "2027": Campaign(
        code="2027",
        title="Bootcamp Elle Fournit 2027",
        reference_prefix="EF27",
        opens_at=datetime.datetime(2026, 11, 20, 0, 0, tzinfo=KINSHASA),
        closes_before=datetime.datetime(2027, 2, 6, 0, 0, tzinfo=KINSHASA),
        opens_label="vendredi 20 novembre 2026 à 00 h 00",
        closes_label="vendredi 5 février 2027 à 23 h 59",
        results_label="au plus tard le vendredi 19 février 2027",
        age_reference_date=datetime.date(2027, 3, 8),
        age_reference_label="8 mars 2027",
    ),
}


def format_reference(campaign: Campaign, number: int) -> str:
    return f"{campaign.reference_prefix}-{number:06d}"


# --- Etape 1 : categorie ----------------------------------------------------------------------------------------------

CATEGORIES = {
    "A": ("Catégorie A", "Entreprise de femmes : détenue à au moins 51 % par une ou plusieurs femmes, qui la dirigent et la contrôlent"),
    "B": ("Catégorie B", "Jeune entrepreneure de 18 à 35 ans, avec une entreprise ou un projet d’entreprise"),
}

# --- Etape 7 : Bootcamp (« les deux » : choix demande par le client depuis le 13 novembre) ------------------------------

EDITIONS = {
    "KOLWEZI": "Kolwezi (8 au 12 mars 2027)",
    "KINSHASA": "Kinshasa (29 au 31 mars 2027)",
    "LES_DEUX": "Les deux",
}

# --- Listes de choix ---------------------------------------------------------------------------------------------------

SEXES = {"FEMININ": "Féminin", "MASCULIN": "Masculin"}
NATIONALITES = {"CONGOLAISE": "Congolaise (RDC)", "AUTRE": "Autre nationalité"}
FORMES_JURIDIQUES = {
    "ENTREPRISE_INDIVIDUELLE": "Entreprise individuelle ou établissement",
    "SARL": "SARL",
    "SAS": "SAS",
    "SA": "SA",
    "COOPERATIVE": "Coopérative",
    "NON_DECLAREE": "Activité non encore déclarée",
    "PROJET": "Projet d’entreprise (pas encore d’activité)",
    "AUTRE": "Autre forme (précisez)",
}
# Formes qui ne sont pas une entreprise legalement constituee (refusees en categorie A).
FORMES_NON_CONSTITUEES = ("NON_DECLAREE", "PROJET")
CHIFFRES_AFFAIRES = {
    "AUCUN": "Pas encore de chiffre d’affaires",
    "MOINS_10K": "Moins de 10 000 $",
    "DE_10K_A_50K": "10 000 à 50 000 $",
    "DE_50K_A_250K": "50 000 à 250 000 $",
    "PLUS_250K": "Plus de 250 000 $",
}
# Annexe C.1 : les onze categories d'achats (champ « secteur »), avec leurs exemples.
SECTEURS = {
    "ALIMENTATION_RESTAURATION": "Alimentation et restauration",
    "AGRICULTURE_ELEVAGE": "Agriculture et élevage",
    "TEXTILE_EPI": "Textile et équipements de protection",
    "NETTOYAGE_HYGIENE": "Nettoyage, entretien et hygiène",
    "TRANSPORT_LOGISTIQUE": "Transport et logistique",
    "BATIMENT_TRAVAUX": "Bâtiment et travaux",
    "FOURNITURES_EQUIPEMENTS": "Fournitures et équipements",
    "INDUSTRIE_TRANSFORMATION": "Industrie et transformation",
    "SANTE": "Santé",
    "SERVICES_ENTREPRISES": "Services aux entreprises",
    "ENERGIE_ENVIRONNEMENT": "Énergie et environnement",
}
SECTEURS_EXEMPLES = {
    "ALIMENTATION_RESTAURATION": "Vivres frais, restauration du personnel, eau",
    "AGRICULTURE_ELEVAGE": "Produits agricoles, maraîchage, volaille, poisson",
    "TEXTILE_EPI": "Uniformes, tenues de travail, équipements de protection individuelle",
    "NETTOYAGE_HYGIENE": "Nettoyage, gestion des déchets, blanchisserie",
    "TRANSPORT_LOGISTIQUE": "Transport du personnel et des marchandises, entreposage, transit",
    "BATIMENT_TRAVAUX": "Petits travaux, menuiserie, matériaux",
    "FOURNITURES_EQUIPEMENTS": "Fournitures de bureau, quincaillerie, pièces, matériel électrique",
    "INDUSTRIE_TRANSFORMATION": "Pièces usinées, produits transformés, emballages",
    "SANTE": "Médicaments, consommables, santé au travail",
    "SERVICES_ENTREPRISES": "Numérique, comptabilité, communication, événementiel, traduction, formation",
    "ENERGIE_ENVIRONNEMENT": "Solaire, maintenance électrique, reboisement, suivi environnemental",
}
OUI_NON = {"OUI": "Oui", "NON": "Non"}
OUI_NON_SANS_OBJET = {"OUI": "Oui", "NON": "Non", "SANS_OBJET": "Sans objet"}
TYPES_ACHETEURS = {
    "MINES": "Mines",
    "INDUSTRIES": "Industries",
    "ADMINISTRATIONS": "Administrations",
    "ENTREPRISES_PUBLIQUES": "Entreprises publiques",
    "AUTRES": "Autres",
}
MAX_DIRIGEANTES = 5

# --- Normes et certifications (modele du 13 novembre, facultatif) -------------------------------------------------------

NORME_STATUTS = {"OBTENUE": "Obtenue", "EN_COURS": "En cours", "SOUHAITEE": "Souhaitée"}
NORMES = {
    "iso_9001": ("ISO 9001", "management de la qualité"),
    "iso_14001": ("ISO 14001", "management environnemental"),
    "iso_45001": ("ISO 45001", "santé et sécurité au travail"),
    "securite_alimentaire": ("ISO 22000, HACCP ou autre norme de sécurité alimentaire", ""),
    "occ": ("Certificat de conformité ou contrôle de l’Office congolais de contrôle (OCC)", ""),
    "norme_produit": ("Norme propre à vos produits (équipements de protection, matériaux de construction, électricité…) : précisez", ""),
    "autre": ("Autre certification ou agrément sectoriel : précisez", ""),
}
NORMES_AVEC_PRECISION = {"norme_produit": "norme_produit_precision", "autre": "autre_precision"}

# --- Etape 5 : documents ----------------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Slot:
    code: str
    label: str
    # Piece d'identite, document fiscal, social ou de propriete : jamais transmis aux acheteurs.
    sensitive: bool
    # Document de conformite que la clinique de conformite aide a obtenir : absent, il peut etre couvert par l'engagement
    # « je m'engage a l'obtenir avec la clinique de conformite » (note, chapitre 2, etape 5).
    clinic: bool = False


SLOTS: dict[str, Slot] = {
    s.code: s
    for s in (
        Slot("IDENTITE", "Pièce d’identité de la candidate", True),
        Slot("RCCM", "Registre du commerce (RCCM)", True, clinic=True),
        Slot("IDNAT_IMPOT", "Numéro d’impôt (et identification nationale)", True, clinic=True),
        Slot("CNSS", "Attestation d’affiliation ou de régularité CNSS", True, clinic=True),
        Slot("ARSP", "Attestation d’enregistrement à l’ARSP", True, clinic=True),
        Slot("QUITUS", "Quitus fiscal en cours de validité", True, clinic=True),
        Slot("DECLARATION_PROPRIETE", "Déclaration de propriété, de direction et de contrôle effectifs, signée (GCL-EF-FORM-2026-01)", True),
        Slot("STATUTS", "Statuts ou document montrant la répartition du capital", True),
        Slot("PRODUITS", "Photos ou catalogue des produits, ou description des services", False),
        Slot("REFERENCES", "Références clients", False),
        Slot("NORMES", "Certificats de normes, attestations de qualité, de sécurité ou de conformité", False),
    )
}
# Categorie A : chaque document de conformite est depose ou couvert par l'engagement clinique (la CNSS seulement si
# l'entreprise emploie du personnel) ; la declaration de propriete est deposee signee, ou son depot est promis avant la
# cloture. La piece d'identite est toujours exigee (aucun engagement possible : elle sert a verifier l'age et l'identite).
SLOTS_ALWAYS = ("IDENTITE",)
SLOTS_CATEGORY_A = ("RCCM", "IDNAT_IMPOT", "ARSP", "QUITUS", "DECLARATION_PROPRIETE")
SLOT_CNSS_IF_STAFF = "CNSS"
# Rubriques ou un engagement remplace le depot (categorie A ; offert aussi en categorie B, sans obligation).
ENGAGEABLE_SLOTS = tuple(code for code, s in SLOTS.items() if s.clinic) + ("DECLARATION_PROPRIETE",)
ENGAGEMENT_TEXT = "Ce document me manque : je m’engage à l’obtenir avec la clinique de conformité."
ENGAGEMENT_DECLARATION_TEXT = "Je m’engage à déposer cette déclaration signée avant la clôture des candidatures."
MAX_FILES_PER_SLOT = 5
ALLOWED_PIECE_MIME_TYPES = ("application/pdf", "image/jpeg", "image/png")
# Modele Word de la declaration (phase 1 : telechargement a l'etape 4, depot signe a l'etape 5).
DECLARATION_PROPRIETE_HREF = "/telechargements/Declaration_Propriete_Direction_Controle_Elle_Fournit_GCL-EF-FORM-2026-01.docx"

PROVINCES_RDC = PROVINCES

# --- Etape 6 : profil d'inclusion (tout facultatif) -------------------------------------------------------------------

INCLUSION_PROFILES = {
    "riveraine": "Femme d’une communauté riveraine d’un site minier ou industriel",
    "cooperative_miniere": "Coopérative de l’exploitation minière artisanale",
    "zone_rurale": "Zone rurale",
    "handicap": "Femme vivant avec un handicap",
    "autochtone": "Appartenance à un peuple autochtone",
}
# Donnees sensibles (note, chapitre 9) : chiffrees en base (`ElleFournitApplication.sensitive_data`), jamais dans
# `answers`, visibles des seuls roles `elle-fournit:sensitive`, exportees seulement en agrege.
SENSITIVE_KEYS = ("handicap", "autochtone")
AUTOCHTONE_CONSENT_TEXT = (
    "J’accepte de répondre à une question sur mon appartenance à un peuple autochtone. Cette réponse est facultative, "
    "chiffrée et réservée à l’équipe habilitée ; elle n’est jamais communiquée aux acheteurs ni aux partenaires et ne sert "
    "qu’aux statistiques anonymes et à l’attention particulière prévue par le projet."
)

# --- Etape 8 : engagements et consentement (cases obligatoires, non pre-cochees, horodatees) -----------------------------

DECLARATIONS = {
    "decl_travail_enfants": (
        "Je m’engage à ne jamais faire travailler d’enfants dans mon entreprise ni dans mon activité "
        "(engagement « zéro travail des enfants »)."
    ),
    "decl_exactitude": (
        "Je déclare sur l’honneur que les informations fournies sont exactes et que je dirige réellement l’entreprise ou le "
        "projet présenté. Je sais qu’une fausse déclaration entraîne l’exclusion."
    ),
    "decl_donnees": (
        "J’accepte que mes données soient traitées pour la sélection, l’organisation du Bootcamp et le suivi du parcours "
        "Elle Fournit, conformément à la politique de confidentialité, et que ma fiche fournisseur soit communiquée aux "
        "acheteurs si je suis sélectionnée."
    ),
    "decl_verification": "J’accepte que le Programme vérifie ces informations, y compris par un appel ou une visite.",
    "decl_gratuite": "Je n’ai versé et ne verserai aucune somme pour cette candidature, et je signalerai toute demande d’argent.",
}
# Declaration de controle et d'independance (etape 4, obligatoire en categorie A).
DECL_CONTROLE = (
    "Je déclare que l’entreprise est réellement détenue, dirigée et contrôlée par des femmes, et qu’elle est indépendante : "
    "aucune autre personne ou entreprise ne la contrôle par un prêt, un contrat de gestion, une procuration ou un pacte "
    "d’associés. Toute aide reçue est déclarée ci-dessus."
)
# Cases dont le moment ou elles ont ete cochees est conserve (`answers["horodatage"]`, heure du serveur).
TIMESTAMPED_KEYS = (*DECLARATIONS, "decl_controle", "consentement_autochtone")

# --- Libelles des champs (messages d'erreur, export) ---------------------------------------------------------------------

FIELD_LABELS = {
    "categorie": "Catégorie de candidature",
    "edition": "Bootcamp choisi",
    "nom": "Nom et post-nom",
    "prenom": "Prénom",
    "date_naissance": "Date de naissance",
    "sexe": "Sexe",
    "nationalite": "Nationalité",
    "fonction": "Fonction dans l’entreprise",
    "telephone": "Téléphone",
    "whatsapp": "WhatsApp, s’il est différent",
    "email": "Adresse électronique",
    "province_residence": "Province de résidence",
    "ville_residence": "Ville de résidence",
    "nom_entreprise": "Raison sociale ou nom du projet",
    "forme_juridique": "Forme juridique",
    "forme_juridique_precision": "Forme juridique (précision)",
    "date_creation": "Date de création ou de début d’activité",
    "secteur": "Secteur (catégorie d’achats)",
    "produits_services": "Activités : produits ou services proposés",
    "employes_total": "Effectif",
    "employes_femmes": "Effectif : dont femmes",
    "chiffre_affaires": "Chiffre d’affaires de la dernière année (tranche)",
    "adresse": "Adresse du siège ou du lieu d’activité",
    "provinces_livraison": "Provinces où l’entreprise peut livrer",
    "capacite": "Capacité : quantités livrables par mois, délais",
    "equipements": "Équipements, locaux, véhicules",
    "fabrique_rdc": "Produits fabriqués ou transformés en RDC",
    "prix": "Prix indicatifs ou fourchette de prix",
    "normes": "Normes et certifications",
    "norme_produit_precision": "Norme propre à vos produits : précision",
    "autre_precision": "Autre certification ou agrément sectoriel : précision",
    "normes_obtenues_details": "Normes obtenues : organisme, numéro et date de validité",
    "normes_exigees_clients": "Normes demandées par vos clients ou les acheteurs visés",
    "normes_formation": "Normes sur lesquelles vous souhaitez être formée",
    "references": "Vos références",
    "types_acheteurs": "Types d’acheteurs que vous souhaitez rencontrer",
    "types_acheteurs_autres": "Types d’acheteurs : autres (précision)",
    "deja_fourni": "Déjà fourni une entreprise minière ou une administration",
    "pavillons": "Visite des pavillons internationaux",
    "part_capital_femmes": "Part du capital détenue par des femmes (en %)",
    "part_votes_femmes": "Part des droits de vote détenue par des femmes (en %)",
    "dirigeantes": "Dirigeantes : nom et fonction",
    "associes": "Associés ou actionnaires et part de chacun",
    "decisions_quotidiennes": "Qui prend les décisions quotidiennes ?",
    "signataire_contrats": "Qui signe les contrats et les chèques ?",
    "dependance": "Dépendance d’une autre entreprise ou d’une autre personne",
    "dependance_explication": "Dépendance : explication",
    "decl_controle": "Déclaration de contrôle et d’indépendance",
    "rccm": "Numéro RCCM",
    "id_nat": "Numéro d’identification nationale",
    "numero_impot": "Numéro d’impôt",
    "quitus_numero": "Quitus fiscal : numéro",
    "quitus_date": "Quitus fiscal : date de délivrance",
    "arsp_numero": "Numéro de l’attestation ARSP",
    "arsp_date": "Attestation ARSP : date de délivrance",
    "cnss_numero": "Numéro d’affiliation CNSS",
    "engagements_clinique": "Documents à obtenir avec la clinique de conformité",
    "riveraine": INCLUSION_PROFILES["riveraine"],
    "riveraine_site": "Site ou entreprise voisine",
    "cooperative_miniere": INCLUSION_PROFILES["cooperative_miniere"],
    "zone_rurale": INCLUSION_PROFILES["zone_rurale"],
    "handicap": INCLUSION_PROFILES["handicap"],
    "consentement_autochtone": "Consentement à la question sur l’appartenance à un peuple autochtone",
    "autochtone": INCLUSION_PROFILES["autochtone"],
    "participation_complete": "Je peux participer à l’ensemble du Bootcamp choisi",
    "prise_en_charge": "Je prends en charge mon transport et mon hébergement si je viens d’une autre province",
    "amenagement": "Besoins particuliers (accessibilité, enfant en bas âge, autre)",
    "connu_par": "Comment avez-vous connu Elle Fournit ?",
    "motivation": "Pourquoi voulez-vous participer au Bootcamp Elle Fournit ?",
    "obstacle": "Principal obstacle pour vendre aux grands acheteurs",
    "vision": "Où voulez-vous que votre entreprise soit dans deux ans ?",
    "fait_a": "Fait à",
    "signature": "Signature (nom saisi)",
    **{key: f"Engagement : {text[:60]}…" for key, text in DECLARATIONS.items()},
}

# Etapes (numero -> titre) et champs rattaches, pour le formulaire et les messages.
STEPS = {
    1: "Catégorie",
    2: "Candidate",
    3: "Entreprise ou projet",
    4: "Propriété et direction",
    5: "Documents",
    6: "Profil d’inclusion",
    7: "Bootcamp",
    8: "Engagements et consentement",
}

# Champs obligatoires dans les deux categories.
REQUIRED_ALWAYS = (
    "nom",
    "prenom",
    "date_naissance",
    "sexe",
    "nationalite",
    "telephone",
    "email",
    "province_residence",
    "ville_residence",
    "nom_entreprise",
    "secteur",
    "produits_services",
    "participation_complete",
    "fait_a",
    "signature",
)
# Categorie A : entreprise existante (etapes 3 et 4).
REQUIRED_CATEGORY_A = (
    "fonction",
    "forme_juridique",
    "date_creation",
    "employes_total",
    "employes_femmes",
    "chiffre_affaires",
    "part_capital_femmes",
    "part_votes_femmes",
    "dirigeantes",
    "dependance",
)

# Reponses du formulaire du 13 novembre qui n'existent plus : ignorees a l'enregistrement (un ancien brouillon se
# recharge sans erreur) et effacees du brouillon.
LEGACY_KEYS = ("nom_complet", "secteur_precision")
