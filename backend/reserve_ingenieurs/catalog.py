"""
Listes de la fiche FE-GCL-INGENIEUR-2026 (annexe A de la note de cadrage GCL-RIT-2026-01) et regles de la note
GCL-SITE-2026-11-RIT, chapitre 3 : secteurs (10) et fonctions (7) du chapitre 5 de la note de cadrage, langues et
niveaux, provinces (26, liste commune `contact.catalog.PROVINCES`), situation, pieces, engagements et declarations.

Les cles des listes sont stockees en base et exposees par l'API ; les libelles sont ceux des documents du client.
"""

import datetime
import re
from dataclasses import dataclass
from zoneinfo import ZoneInfo

from contact.catalog import PROVINCES

KINSHASA = ZoneInfo("Africa/Kinshasa")
# Ouverture des inscriptions (note, chapitre 8) ; appel ouvert en continu ensuite.
OPENS_AT = datetime.datetime(2026, 11, 30, 0, 0, tzinfo=KINSHASA)
OPENS_LABEL = "30 novembre 2026"
# Premiere vague : dossiers complets recus avant le 31 janvier 2027 (traites en priorite).
FIRST_WAVE_LABEL = "31 janvier 2027"

PROVINCES_RDC = PROVINCES

SECTEURS: dict[str, str] = {
    "RAFFINAGE_MINERAIS": "Raffinage des minerais",
    "TRANSFORMATION_BOIS": "Transformation du bois",
    "BATTERIES_STOCKAGE": "Batteries et stockage",
    "APPAREILLAGE_ELECTRIQUE": "Appareillage électrique et hydroélectricité",
    "EQUIPEMENTS_INDUSTRIELS": "Équipements industriels et miniers",
    "PRODUCTION_PHARMACEUTIQUE": "Production pharmaceutique",
    "CHIMIE_ENGRAIS": "Chimie et engrais",
    "AGRO_INDUSTRIE_EAU": "Agro-industrie et eau",
    "PECHE_AQUACULTURE": "Pêche et aquaculture",
    "BIOTECHNOLOGIES_PALUDISME": "Biotechnologies et lutte contre le paludisme",
}
MAX_SECTEURS = 3

FONCTIONS: dict[str, str] = {
    "PRODUCTION": "Production",
    "MAINTENANCE": "Maintenance",
    "PROCEDES": "Procédés",
    "QUALITE_LABORATOIRE": "Qualité et laboratoire",
    "AUTOMATISME_INFORMATIQUE": "Automatisme et informatique industrielle",
    "METHODES_INDUSTRIALISATION": "Méthodes et industrialisation",
    "SECURITE_SANTE_ENVIRONNEMENT": "Sécurité, santé et environnement",
}

# Niveau de langue : echelle declarative de la note (chapitre 3) pour l'anglais, reprise pour toutes les langues.
NIVEAUX: dict[str, str] = {
    "DEBUTANT": "Débutant",
    "INTERMEDIAIRE": "Intermédiaire",
    "AVANCE": "Avancé",
    "COURANT": "Courant",
}
# Autres langues (atouts selon le pays du detenteur, appel GCL-RIT-2026-02, chapitre 3.1) et langues nationales.
AUTRES_LANGUES: dict[str, str] = {
    "CHINOIS": "Chinois",
    "ARABE": "Arabe",
    "JAPONAIS": "Japonais",
    "COREEN": "Coréen",
    "ALLEMAND": "Allemand",
    "ESPAGNOL": "Espagnol",
    "PORTUGAIS": "Portugais",
    "RUSSE": "Russe",
    "ITALIEN": "Italien",
    "TURC": "Turc",
    "HINDI": "Hindi",
    "LINGALA": "Lingala",
    "SWAHILI": "Swahili",
    "KIKONGO": "Kikongo",
    "TSHILUBA": "Tshiluba",
    "AUTRE": "Autre langue",
}
MAX_AUTRES_LANGUES = 8

SEXES: dict[str, str] = {"FEMME": "Femme", "HOMME": "Homme"}
NATIONALITES: dict[str, str] = {"CONGOLAISE": "Congolaise", "AUTRE": "Autre nationalité"}

# Diplomes admis par l'appel (chapitre 3, condition 2), plus le doctorat.
DIPLOMES: dict[str, str] = {
    "INGENIEUR_CIVIL": "Ingénieur civil",
    "INGENIEUR_TECHNICIEN": "Ingénieur technicien",
    "GRADUE": "Gradué",
    "LICENCE": "Licence",
    "MASTER": "Master",
    "DOCTORAT": "Doctorat",
}

DISPONIBILITES: dict[str, str] = {
    "MOINS_3_MOIS": "Moins de 3 mois",
    "DE_3_A_6_MOIS": "De 3 à 6 mois",
    "DE_6_A_12_MOIS": "De 6 à 12 mois",
    "PLUS_12_MOIS": "Plus de 12 mois",
    "NON_DISPONIBLE": "Pas disponible pour le moment",
}

SITUATIONS: dict[str, str] = {
    "EMPLOYE": "Employé (entreprise)",
    "INDEPENDANT": "Indépendant",
    "SANS_EMPLOI": "Sans emploi",
    "DIASPORA": "Diaspora (pays)",
}

# Note, chapitre 3.1 : lien de la PME avec le candidat.
LIENS_PME: dict[str, str] = {
    "SALARIE": "Salarié",
    "ANCIEN_SALARIE": "Ancien salarié",
    "STAGIAIRE": "Stagiaire",
    "PRESTATAIRE": "Prestataire",
    "SOUS_TRAITANT": "Sous-traitant",
    "PARTENAIRE": "Partenaire",
}

MAX_EXPERIENCES = 10


@dataclass(frozen=True)
class Slot:
    code: str
    label: str
    required: bool
    help: str


# Note, chapitre 3 : pieces en PDF, 10 Mo au plus par fichier. Les references d'employeurs ne sont exigees que si une
# experience professionnelle est declaree (voir `validation.issues`).
SLOTS: dict[str, Slot] = {
    s.code: s
    for s in (
        Slot("IDENTITE", "Pièce d'identité", True, "Carte d'électeur, carte d'identité ou passeport congolais."),
        Slot("DIPLOME", "Diplôme le plus élevé", True, "Copie du diplôme ; le Programme le vérifie auprès de l'établissement."),
        Slot("CV", "Curriculum vitae", True, "CV à jour : formation, expérience, réalisations."),
        Slot("REFERENCES", "Références d'employeurs", False, "Attestations de service ou lettres de référence de vos employeurs."),
        Slot(
            "LETTRE_PME",
            "Lettre de recommandation de la PME",
            True,
            "Lettre signée et cachetée par le dirigeant, sur papier à en-tête (modèle GCL-RIT-2026-03). Sans lettre, le dossier "
            "ne peut pas être soumis.",
        ),
        Slot("PASSEPORT", "Passeport (facultatif)", False, "Page d'identité du passeport, si vous en avez un."),
    )
}
SLOTS_REQUIRED = tuple(code for code, s in SLOTS.items() if s.required)
MAX_FILES_PER_SLOT = 3
ALLOWED_PIECE_MIME_TYPES = ("application/pdf",)

# Declaration d'engagement (note, chapitre 3 ; annexe B de la note de cadrage), case par case.
ENGAGEMENTS: dict[str, str] = {
    "eng_formation": "Suivre la formation avec assiduité et en rendre compte, par un rapport transmis dans le mois qui suit mon retour.",
    "eng_service": "Travailler au Congo sur le projet pendant au moins 24 mois après mon retour de formation.",
    "eng_techniciens": "Former au moins cinq techniciens congolais à mon retour.",
    "eng_confidentialite": (
        "Respecter la confidentialité du projet, les droits de propriété intellectuelle du détenteur de la technologie et la "
        "conduite du Programme."
    ),
    "eng_toefl": (
        "Remettre avant le départ en formation un relevé officiel du TOEFL iBT d'au moins 4,0 sur 6 (ou 80 sur 120 pour un test "
        "passé avant le 21 janvier 2026), datant de moins de deux ans à la date du départ. Aucun score n'est demandé à "
        "l'inscription."
    ),
}
# Consentement et declarations (note, chapitre 3.1 ; appel, chapitre 3, conditions 6 et 7 ; chapitre 4.3).
DECLARATIONS: dict[str, str] = {
    "consentement_donnees": (
        "J'accepte que l'Incubateur Génération Contenu Local (IGCL-ASBL) traite mes données personnelles pour gérer la Réserve "
        "et vérifier mon dossier (diplômes auprès des établissements, expérience auprès des employeurs, recommandation auprès de "
        "la PME), selon sa Politique de protection des données (GCL-PDS-2026-01). Les entreprises et les détenteurs de "
        "technologies ne voient qu'un profil anonymisé tant que je n'accepte pas d'être présenté."
    ),
    "decl_exactitude": (
        "Je déclare sur l'honneur que les informations de ce dossier et les pièces jointes sont exactes et authentiques. Je sais "
        "que la falsification d'un diplôme, d'une expérience ou d'une recommandation entraîne l'exclusion définitive de la "
        "Réserve et, le cas échéant, un signalement aux autorités compétentes."
    ),
    "decl_integrite_pme": (
        "Je déclare que la PME qui me recommande n'est dirigée ni par moi, ni par un de mes associés, ni par un membre de ma "
        "famille, et qu'aucune somme n'a été demandée ni versée en échange de cette recommandation."
    ),
}
TIMESTAMPED_KEYS = tuple(ENGAGEMENTS) + tuple(DECLARATIONS)
TEXTS_VERSION = "GCL-RIT-2026-01 (annexe B) et GCL-RIT-2026-02, novembre 2026"

STEPS: dict[int, str] = {
    1: "Identité et coordonnées",
    2: "Formation",
    3: "Expérience professionnelle",
    4: "Secteurs, fonctions et langues",
    5: "Disponibilité et situation",
    6: "Recommandation de la PME",
    7: "Pièces justificatives",
    8: "Engagement et signature",
}

FIELD_LABELS: dict[str, str] = {
    "nom": "Nom",
    "post_nom": "Post-nom",
    "prenom": "Prénom",
    "sexe": "Sexe",
    "date_naissance": "Date de naissance",
    "nationalite": "Nationalité",
    "province": "Province de résidence",
    "ville": "Ville",
    "adresse": "Adresse",
    "telephone": "Téléphone",
    "email": "Courriel",
    "diplome_niveau": "Diplôme le plus élevé",
    "diplome_discipline": "Discipline",
    "diplome_etablissement": "Établissement",
    "diplome_annee": "Année d'obtention",
    "autres_diplomes": "Autres diplômes et certifications",
    "experiences": "Expérience professionnelle",
    "secteurs": "Secteurs de compétence",
    "fonctions": "Fonctions",
    "francais_niveau": "Niveau de français",
    "anglais_niveau": "Niveau d'anglais déclaré",
    "autres_langues": "Autres langues",
    "passeport": "Passeport",
    "passeport_expiration": "Date d'expiration du passeport",
    "disponibilite": "Disponibilité pour une formation à l'étranger",
    "situation": "Situation",
    "situation_entreprise": "Entreprise qui vous emploie",
    "situation_pays": "Pays de résidence",
    "laureat_memoire_projet": "Lauréat du Mémoire-projet d'entreprise",
    "laureat_nmvf": "Lauréat ou résident du NMVF",
    "pme_raison_sociale": "Raison sociale de la PME",
    "pme_rccm": "Numéro RCCM de la PME",
    "pme_id_nat": "Identification nationale de la PME",
    "pme_numero_impot": "Numéro d'impôt de la PME",
    "pme_dirigeant_nom": "Nom du dirigeant signataire",
    "pme_dirigeant_fonction": "Fonction du dirigeant signataire",
    "pme_telephone": "Téléphone de la PME",
    "pme_email": "Courriel de la PME",
    "pme_lien": "Lien de la PME avec vous",
    "pme_disposee_accueil": "Disposition à étudier un rattachement comme entreprise d'accueil",
    "engagement_signature": "Signature (nom complet)",
    **{k: "Engagement" for k in ENGAGEMENTS},
    "consentement_donnees": "Consentement au traitement des données",
    "decl_exactitude": "Déclaration d'exactitude",
    "decl_integrite_pme": "Déclaration sur la recommandation de la PME",
}

# --- Controles de format ------------------------------------------------------------------------------------------------

# RCCM : controle deja en place dans le depot (Registre de la propriete reelle, `ownership_registry.controls.RCCM_RE`).
RCCM_EXAMPLE = "CD/KNG/RCCM/23-B-01234"
# Identification nationale et numero d'impot : aucun controle de format n'existe dans le depot ; controle de vraisemblance
# seulement (caracteres admis, longueur, au moins trois chiffres), a remplacer par le format officiel quand il sera fourni.
_LOOSE_NUMBER = re.compile(r"^[A-Z0-9][A-Z0-9 ./-]{3,39}$")
PHONE_RE = re.compile(r"^\+?[0-9\s-]{8,20}$")
CANAL_FORMAT = re.compile(r"^[A-Z0-9_-]{1,16}$")


def normalize_rccm(value) -> str:
    from ownership_registry.controls import normalize_rccm as _normalize

    return _normalize(str(value or ""))


def rccm_is_valid(value) -> bool:
    from ownership_registry.controls import RCCM_RE

    return bool(RCCM_RE.match(normalize_rccm(value)))


def loose_number_is_valid(value) -> bool:
    text = str(value or "").strip().upper()
    return bool(_LOOSE_NUMBER.match(text)) and sum(c.isdigit() for c in text) >= 3


def normalize_number(value) -> str:
    """Numero comparable : espaces, tirets, barres et casse ignores (cle de la fiche PME unique)."""
    return re.sub(r"[^0-9A-Z]", "", str(value or "").upper())


def normalize_canal(value) -> str | None:
    text = str(value or "").strip().upper()
    return text if CANAL_FORMAT.match(text) else None


def format_reference(value: int) -> str:
    return f"RIT-{value:06d}"
