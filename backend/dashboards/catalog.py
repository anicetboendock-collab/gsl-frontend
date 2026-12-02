"""
Contenu de l'espace « Mes documents » de chaque tableau de bord (dossier des contenus v7.5 du
30 octobre 2026, Partie C, p. 153 a 162 ; v1.8 et v3.1 auparavant), libelles repris a l'identique.

- `CONSULT` : rubrique « A consulter » ; une ligne est un document de la bibliotheque du
  Programme (`library` : fichier charge par `load_library_documents` ou televerse par
  l'administration, « A paraitre » tant qu'il manque), un document public du site (`public` :
  PDF de `public/telechargements/`), un outil integre (`tool`), un modele Word de la Partie D
  (`template`), une page de la plateforme (`link`) ou un document remis seulement sur demande
  (`request` : Pack Maturite 2027, offre de services, jamais telechargeable depuis un tableau de
  bord). `{base}` est remplace par l'adresse de l'espace.
- `PIECES` : rubrique « A deposer », par profil de pieces.
- `OFFICIAL_KINDS` : rubrique « Mes documents officiels », types attendus par profil. Un type
  que la plateforme ne delivre pas encore (Label, Cash-Flow Direct, documents des institutions,
  des particuliers et des parrains) est un simple libelle : la rubrique reste « Pas encore
  delivre » jusqu'a l'ajout du type a `OfficialDocumentKind`.
- `PURPOSES` : encadre « A quoi sert ce document ? » des tableaux de bord MPME et donneurs d'ordre.

Profils « particulier » et « parrain » : listes pretes pour les roles PARTICULIER et PARRAIN (autre
lot) ; elles s'affichent des que l'espace correspondant est declare dans `spaces.py`.

Institutions : le dossier v7.5 distingue les autorites (ministeres, regulateurs, organismes de
controle) et les acheteurs publics (entreprises et etablissements publics), qui ont en plus les
documents d'achat (`audience="acheteur"`) ; voir `institution_audience`.
"""

import datetime
from dataclasses import dataclass, field

from documents.models import OfficialDocumentKind as K

# Dossier v7.5 : Cash-Flow Direct ouvre le 31 decembre 2027 (note du client du 12 novembre 2026).
CASH_FLOW_DIRECT_OPENING = datetime.date(2027, 12, 31)
PUBLIC_FILES = "/telechargements/"
ACHETEUR = "acheteur"


def public_file(name: str) -> str:
    return PUBLIC_FILES + name


# --- Encadre « A quoi sert ce document ? » (p. 160) -------------------------------------------------------

PURPOSE_SCEAU = "Affichez-le sur votre site et vos documents : il renvoie à la vérification en ligne de votre Attestation ou de votre Label."
PURPOSES: dict[str, tuple[str, ...]] = {
    "attestation-gcl": (
        "Elle prouve votre niveau aux acheteurs par un simple QR code, ouvre le référencement chez les grands donneurs d'ordre et "
        "l'accès à Cash-Flow Direct, et rassure banques et bailleurs.",
        PURPOSE_SCEAU,
    ),
    "registre-propriete-reelle": (
        "Elle prouve que vous n'êtes pas un prête-nom et prépare la déclaration sous serment des propriétaires réels que vous "
        "déposez à l'ARSP (Loi n° 26/017, Art. 9 bis).",
    ),
    "cash-flow-direct-mpme": ("Une avance sur votre facture validée, sans attendre l'échéance, sans dette ni hypothèque.",),
    "label": (
        "Une preuve externe de votre engagement en matière de contenu local, utile auprès des autorités, de vos actionnaires et de "
        "vos financeurs ; il vous aide à préparer votre plan triennal et vos rapports, et il est exigé pour Cash-Flow Direct.",
        PURPOSE_SCEAU,
    ),
    "cash-flow-direct-do": (
        "Vos sous-traitants ont la trésorerie pour livrer à temps : moins de retards et de défaillances en cours de marché.",
    ),
    "rapports-do": ("Des éléments chiffrés pour décider de vos achats et documenter votre conformité.",),
}
PURPOSE_PROFILES = ("pme", "donneur-ordre")
ONCE_MESSAGE = "Vous remplissez une fois, vous vous en servez partout."
PURPOSE_SHEET = {"label": "Fiche « À quoi servent nos documents ? » (PDF)", "href": public_file("Fiche_A_quoi_servent_nos_documents_GCL.pdf")}


# --- A consulter ------------------------------------------------------------------------------------------


@dataclass(frozen=True)
class ConsultItem:
    code: str
    title: str
    kind: str  # library | public | tool | template | link | request
    href: str = ""
    # Document de bibliotheque associe a un outil (note methodologique du calculateur TCO, classeur vierge).
    companion: str = ""
    companion_title: str = ""
    # Autres fichiers publics de la meme ligne (« Notes methodologiques ISF et IIAC ») : (libelle, adresse).
    links: tuple[tuple[str, str], ...] = ()
    # Espaces ou la ligne s'applique (vide : tous les espaces du profil).
    spaces: tuple[str, ...] = ()
    # Institutions : ligne reservee aux acheteurs publics.
    audience: str = ""
    purpose: str = ""


GUIDE_MARCHES = ConsultItem(
    "guide-marches",
    "Guide « Les marchés qui vous attendent »",
    "public",
    href=public_file("Les_Marches_qui_vous_attendent_Guide_Etudiant-Chercheur_GCL.pdf"),
)
GUIDE_OBSTACLES = ConsultItem(
    "guide-obstacles",
    "Guide « Les obstacles qui vous attendent »",
    "public",
    href=public_file("Les_Obstacles_qui_vous_attendent_Guide_Etudiant-Chercheur_GCL.pdf"),
)
GUIDE_ETUDIANT = ConsultItem(
    "guide-etudiant-chercheur",
    "Guide de l'étudiant-chercheur",
    "public",
    href=public_file("Guide_Etudiant-Chercheur_GCL_Regles_de_participation.pdf"),
)
MANUEL_METHODO = ConsultItem(
    "manuel-methodologie",
    "Manuel de méthodologie du mémoire-projet d'entreprise",
    "public",
    href=public_file("Manuel_Methodologie_GCL_Memoire_Projet_Entreprise_v3.1_GCL-MPE-2026-02.pdf"),
)
MODELE_D1 = ConsultItem("modele-d1", "Modèle de plan de recherche (D1)", "template", href="D1")
MODELE_D2 = ConsultItem("modele-d2", "Modèle de convention d'accueil laboratoire (D2)", "template", href="D2")
# Note GCL-SITE-2026-11-TRA : la Synthese du Plan strategique, le Protocole de transparence financiere et la Note
# technique contiennent des montants du budget du Programme ; ils ne sont plus publics. Servis par la bibliotheque
# protegee (`documents.library_files`, roles et validation par la Coordination Generale) ; listes ici pour les
# seules autorites (les partenaires et bailleurs les trouvent dans « Documents du Programme »).
SYNTHESE_PS = ConsultItem("synthese-plan-strategique", "Synthèse du Plan stratégique 2027-2031 (GCL-PS-2026-01-S)", "library")
NOTE_2052 = ConsultItem(
    "note-emplois-2052",
    "Note « Combien d'emplois à l'horizon 2052 ? »",
    "public",
    href=public_file("Note_Methodologique_Emplois_2052_GCL-NM-EMP-2026-01.pdf"),
)
PTF = ConsultItem("protocole-transparence", "Protocole de transparence financière (PTF-GCL-2026)", "library")
NOTE_TECHNIQUE = ConsultItem(
    "note-technique-modele-economique", "Note technique : notre modèle économique (GCL-NT-2026-01)", "library"
)
NOTE_ISF = ("Note méthodologique ISF (GCL-ISF-2026-01)", public_file("Note_Methodologique_ISF_GCL-ISF-2026-01.pdf"))
NOTE_IIAC = ("Note méthodologique IIAC (GCL-IIAC-2026-01)", public_file("Note_Methodologique_IIAC_GCL-IIAC-2026-01.pdf"))

CONSULT: dict[str, list[ConsultItem]] = {
    "candidat": [
        GUIDE_MARCHES,
        GUIDE_OBSTACLES,
        GUIDE_ETUDIANT,
        MANUEL_METHODO,
        ConsultItem("dossier-guichets", "Dossier des 12 guichets sectoriels", "library"),
        ConsultItem("calculateur-viabilite", "Calculateur de viabilité (indicatif)", "tool", href="{base}/viabilite"),
        MODELE_D1,
    ],
    "pme": [
        ConsultItem("manuel-pme", "Manuel MPME", "public", href=public_file("Manuel_PME_GCL_Developpe.pdf")),
        ConsultItem(
            "grille-ivp-pme",
            "Grille IVP-MPME (version 4)",
            "tool",
            href="{base}/evaluations",
            companion="classeur-ivp-mpme-v4",
            companion_title="Grille IVP-MPME (version 4, Excel vierge)",
        ),
        ConsultItem(
            "manuel-audit-pme",
            "Manuel d'audit du diagnostic MPME (GCL-AUD-PME-2026-01)",
            "public",
            href=public_file("Manuel_Audit_Diagnostic_PME_GCL-AUD-PME-2026-01.pdf"),
        ),
        ConsultItem("argumentaire-tco-pme", "Argumentaire TCO MPME (indicatif)", "tool", href="{base}/tco"),
        ConsultItem("verrous-secteur", "Liste des verrous de son secteur", "link", href="{base}/verrous"),
    ],
    "donneur-ordre": [
        ConsultItem("pack-maturite-2027", "Pack Maturité 2027", "request"),
        ConsultItem("offre-conformite", "Offre de services conformité contenu local", "request"),
        ConsultItem(
            "calculateur-tco",
            "Calculateur TCO et sa note méthodologique (indicatifs)",
            "tool",
            href="{base}/tco",
            companion="note-methodologique-tco",
            companion_title="Note méthodologique des calculateurs TCO (version 2026.10)",
        ),
        ConsultItem("notes-isf-iiac", "Notes méthodologiques ISF et IIAC", "public", links=(NOTE_ISF, NOTE_IIAC)),
        ConsultItem("co-incubation", "Présentation de la co-incubation", "library"),
        ConsultItem(
            "charte-tuteurs",
            "Charte des tuteurs en entreprise (GCL-CHA-TUT-2026-04)",
            "public",
            href=public_file("Charte_Tuteurs_Entreprise_GCL-CHA-TUT-2026-04.pdf"),
        ),
    ],
    "encadreur": [
        MANUEL_METHODO,
        GUIDE_ETUDIANT,
        ConsultItem("grille-jury-special", "Grille d'évaluation du Jury Spécial", "library"),
        MODELE_D1,
        ConsultItem(
            "charte-integrite-academique",
            "Charte d'intégrité académique (GCL-CHA-ACAD-2026-03)",
            "public",
            href=public_file("Charte_Integrite_Academique_GCL-CHA-ACAD-2026-03.pdf"),
        ),
    ],
    "laboratoire": [
        MANUEL_METHODO,
        MODELE_D2,
        ConsultItem("verrous-domaines", "Liste des verrous de ses domaines", "link", href="{base}/verrous"),
    ],
    "detenteur": [
        ConsultItem("presentation-guichet-international", "Présentation du Guichet international", "link", href="/guichet-international"),
        ConsultItem("modele-accord-confidentialite", "Modèle d'accord de confidentialité", "library"),
        ConsultItem("verrous-compatibles", "Verrous compatibles avec sa technologie", "link", href="{base}/verrous"),
    ],
    "institution": [
        # Autorites (et acheteurs publics : « Tous les documents du profil « autorités » »).
        SYNTHESE_PS,
        ConsultItem("lettre-plaidoyer-institutions", "Lettre de plaidoyer aux institutions", "library"),
        ConsultItem(
            "guide-conformite-entreprise",
            "Guide de conformité de l'entreprise (GCL-GCE-2026-03)",
            "public",
            href=public_file("GCL_Guide_Conformite_Entreprise_2026_v3.1_GCL-GCE-2026-03.pdf"),
        ),
        NOTE_2052,
        PTF,
        NOTE_TECHNIQUE,
        ConsultItem("tdr-guichets", "Termes de référence des 12 guichets sectoriels", "link", href="/ressources"),
        ConsultItem("fiche-documents", "Fiche « À quoi servent nos documents ? »", "public", href=PURPOSE_SHEET["href"]),
        ConsultItem("rapports-activite", "Rapports annuels d'activité (à paraître)", "library"),
        # Acheteurs publics (entreprises et etablissements publics).
        ConsultItem("pack-maturite-2027", "Pack Maturité 2027 (GCL-PM-2027-01)", "request", audience=ACHETEUR),
        ConsultItem(
            "notes-isf-iiac",
            "Notes méthodologiques ISF (GCL-ISF-2026-01) et IIAC (GCL-IIAC-2026-01)",
            "public",
            links=(NOTE_ISF, NOTE_IIAC),
            audience=ACHETEUR,
        ),
        ConsultItem(
            "guide-calculateurs-tco",
            "Guide d'utilisation et note méthodologique des calculateurs TCO",
            "public",
            links=(
                (
                    "Guide d'utilisation des calculateurs TCO (GCL-GUT-2026-01)",
                    public_file("GCL_Guide_Utilisation_Calculateurs_TCO_GCL-GUT-2026-01.pdf"),
                ),
                (
                    "Note méthodologique des calculateurs TCO (version 2026.10)",
                    public_file("Note_Methodologique_Calculateurs_TCO_GCL_v2026.10.pdf"),
                ),
            ),
            audience=ACHETEUR,
        ),
        ConsultItem(
            "note-budget-rse",
            "Note « Votre budget RSE au service du contenu local » (GCL-RSE-2026-01)",
            "public",
            href=public_file("Votre_budget_RSE_au_service_du_contenu_local_GCL-RSE-2026-01.pdf"),
            audience=ACHETEUR,
        ),
    ],
    # Partenaires financiers : documents de l'espace de transparence (module finance, Partie E).
    "partenaire": [],
    "particulier": [
        ConsultItem(
            "brochure-auditoire-usine",
            "Brochure « De l'auditoire à l'usine » (GCL-BRO-2026-01)",
            "public",
            href=public_file("Brochure_De_l_auditoire_a_l_usine_GCL-BRO-2026-01.pdf"),
        ),
        # Note GCL-SITE-2026-11-TRA : Synthese du Plan strategique et Protocole de transparence retires (budget du
        # Programme, reserve aux donateurs, partenaires et autorites valides).
        NOTE_2052,
        ConsultItem("presentation-foi-prosperite", "Présentation de Foi et Prospérité", "library"),
        ConsultItem("presentation-is-sante", "Présentation d'IS-Santé GCL et de l'ECSM", "link", href="/is-sante"),
        ConsultItem("guide-guichet-adolescent", "Guide du Guichet Adolescent (pour les parents)", "library"),
    ],
    "parrain": [
        ConsultItem(
            "charte-college-parrains",
            "Charte du Collège des Parrains (GCL-CHA-PAR-2026-06)",
            "public",
            href=public_file("Charte_College_Parrains_GCL-CHA-PAR-2026-06.pdf"),
        ),
        ConsultItem(
            "politiques-tolerance-zero",
            "Politiques de tolérance zéro (GCL-POL-ETH-2026-02 et GCL-POL-COR-2026-05)",
            "public",
            links=(
                (
                    "Politique de tolérance zéro (GCL-POL-ETH-2026-02)",
                    public_file("Politique_Tolerance_Zero_Harcelement_GCL-POL-ETH-2026-02.pdf"),
                ),
                ("Politique anticorruption (GCL-POL-COR-2026-05)", public_file("Politique_Anticorruption_GCL-POL-COR-2026-05.pdf")),
            ),
        ),
        # Note GCL-SITE-2026-11-TRA : Synthese du Plan strategique retiree (budget du Programme).
        ConsultItem("rapports-transparence", "Rapports d'activité et espace de transparence", "link", href="/transparence"),
        ConsultItem("college-ordres-du-jour", "Ordres du jour et comptes rendus des réunions du Collège", "library"),
        ConsultItem("college-avis", "Avis du Collège et réponses écrites du Conseil d'Administration", "library"),
    ],
}

# Codes de bibliotheque attendus (fichiers a fournir par la direction du Programme).
LIBRARY_CODES: dict[str, str] = {}
for _items in CONSULT.values():
    for _item in _items:
        if _item.kind == "library":
            LIBRARY_CODES[_item.code] = _item.title
        if _item.companion:
            LIBRARY_CODES[_item.companion] = _item.companion_title

# Fichiers de la bibliotheque proposes depuis un outil integre (rubrique « Vos outils ») ou une piece
# (fiche a telecharger) sans figurer dans la liste « A consulter » du dossier : profils autorises.
TOOL_DOWNLOADS: dict[str, tuple[str, ...]] = {
    "classeur-pcl": ("donneur-ordre",),
    # Grille IVP-MPME version 3 (formules de la grille en ligne) : lien stable conserve.
    "classeur-ivp-pme": ("pme",),
    # Documents valides du dossier v7.5 reserves aux tableaux de bord.
    "grille-trl": ("candidat", "encadreur", "laboratoire", "detenteur"),
    "modele-dti": ("candidat", "encadreur", "laboratoire"),
    "classeur-dti": ("candidat", "encadreur", "laboratoire"),
    "classeur-isf": ("donneur-ordre",),
    "classeur-iiac": ("donneur-ordre",),
    "barometre-fournisseurs": ("pme",),
    "fiche-environnement-qualite": ("pme",),
    "fiche-inscription-particulier": ("particulier",),
}
# Classeurs d'achat ouverts aussi aux acheteurs publics (role PUBLIC_BUYER), pour leurs propres achats.
BUYER_DOWNLOADS = ("classeur-isf", "classeur-iiac")
LIBRARY_CODES["classeur-pcl"] = "Classeur IVP : Plan de conformité au contenu local (Excel vierge)"

# Modeles Word de la Partie D : profils autorises a les telecharger.
TEMPLATE_PROFILES = {"D1": ("candidat", "encadreur"), "D2": ("laboratoire",)}


# --- A deposer --------------------------------------------------------------------------------------------

ADMIN_FORMATS = ("application/pdf",)
WORK_FORMATS = ("application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
ADMIN_MAX_BYTES = 10 * 1024 * 1024
WORK_MAX_BYTES = 20 * 1024 * 1024


@dataclass(frozen=True)
class Piece:
    code: str
    label: str
    # admin : piece administrative (PDF) ; travaux : formats bureautiques ou PDF.
    nature: str = "admin"
    optional: bool = False
    spaces: tuple[str, ...] = ()
    # Piece deja recueillie ailleurs (voir dashboards.documents.reused_piece).
    reuse: str = ""
    # Piece a deposer avant toute autre (accord de confidentialite du detenteur).
    gate: bool = False
    hint: str = field(default="")
    # Depot ouvert a partir de cette date (Cash-Flow Direct : 31 decembre 2027).
    available_from: datetime.date | None = None
    # Message affiche a la place du depot tant que `available_from` n'est pas atteint (sinon « Ouverture le ... »).
    closed_message: str = ""
    # Fiche ou formulaire a telecharger pour preparer la piece : code de bibliotheque ou fichier public.
    download: str = ""
    download_label: str = ""
    audience: str = ""
    purpose: str = ""

    @property
    def formats(self) -> tuple[str, ...]:
        return WORK_FORMATS if self.nature == "travaux" else ADMIN_FORMATS

    @property
    def max_bytes(self) -> int:
        return WORK_MAX_BYTES if self.nature == "travaux" else ADMIN_MAX_BYTES


LABEL_FORM = public_file("Formulaire_Demande_Label_Generation_Contenu_Local_LAB-GCL-2026.pdf")
CFD_DO_FORM = public_file("Formulaire_Adhesion_Donneur_Ordre_CashFlowDirect_CFD-DO-2026.pdf")
# Note GCL-SITE-2026-11-TRA, section 5 : tant que le service n'est pas ouvert, aucun formulaire de demande de
# prefinancement n'est actif ; le PDF CFD-PME-2026 (qui annonce encore le 30 juin 2027) n'est plus publie.
CASH_FLOW_DIRECT_CLOSED = "Le service Cash-Flow Direct ouvrira le 31 décembre 2027. Vous serez informé dès son ouverture."

DO_LABEL_PIECE = Piece(
    "demande-label",
    "Demande du Label Génération Contenu Local (LAB-GCL-2026), formulaire en ligne, et pièces de l'audit",
    nature="travaux",
    optional=True,
    download=LABEL_FORM,
    download_label="Formulaire LAB-GCL-2026 (PDF)",
)
DO_CFD_PIECE = Piece(
    "adhesion-cash-flow-direct",
    "Cash-Flow Direct : adhésion (CFD-DO-2026), formulaire en ligne, copie du Label et pièces financières",
    optional=True,
    download=CFD_DO_FORM,
    download_label="Formulaire CFD-DO-2026 (PDF)",
    purpose="cash-flow-direct-do",
)

PIECES: dict[str, list[Piece]] = {
    "candidat": [
        Piece("fiche-identification", "Fiche d'identification (FE-GCL-ETUDIANT-2026)", reuse="fiche-enregistrement"),
        Piece("piece-identite", "Pièce d'identité", reuse="kyu"),
        Piece("resume-projet", "Résumé du projet (1 à 2 pages)", nature="travaux"),
        Piece("accord-directeur", "Accord de principe du directeur de mémoire", reuse="supervisor"),
        Piece("attestation-inscription", "Attestation d'inscription et relevé de notes", spaces=("etudiant",)),
        Piece("cv-chercheur", "CV", spaces=("chercheur",)),
        Piece("engagement-confidentialite", "Engagement de confidentialité signé"),
        Piece(
            "engagement-propriete-intellectuelle",
            "Acte d'engagement sur la propriété intellectuelle (GCL-PI-2026-01), signé à la validation du sujet",
            download=public_file("Reglement_Cadre_Propriete_Intellectuelle_GCL-PI-2026-01.pdf"),
            download_label="Règlement de la propriété intellectuelle (GCL-PI-2026-01)",
        ),
        Piece(
            "declaration-invention",
            "Déclaration d'invention, dès qu'un résultat présente un potentiel industriel",
            nature="travaux",
            optional=True,
        ),
        Piece("plan-recherche", "Plan de recherche", nature="travaux", hint="Modèle de plan de recherche (D1) dans « À consulter »."),
        Piece("rapport-mi-parcours", "Rapport à mi-parcours", nature="travaux"),
        Piece("memoire-final", "Mémoire final", nature="travaux"),
        Piece("livrable-technique", "Livrable technique", nature="travaux"),
    ],
    "pme": [
        Piece("fiche-entreprise", "Fiche entreprise (FE-GCL-PME-2026)"),
        Piece("statuts-rccm-idnat-nif", "Statuts, RCCM, Id. Nat., NIF"),
        Piece("attestations-fiscale-cnss", "Attestations fiscale et CNSS à jour"),
        Piece("attestation-arsp", "Attestation d'enregistrement à l'ARSP, obtenue par la MPME elle-même"),
        Piece(
            "declaration-registre",
            "Déclaration au Registre GCL de la propriété réelle (DBE-GCL)",
            download=public_file("Reglement_Registre_GCL_Propriete_Reelle_PME_GCL-RPR-2026-01.pdf"),
            download_label="Règlement du Registre (GCL-RPR-2026-01)",
            purpose="registre-propriete-reelle",
        ),
        Piece(
            "demande-cash-flow-direct",
            "Cash-Flow Direct : demande de préfinancement (CFD-PME-2026), formulaire en ligne, à partir du 31 décembre 2027",
            optional=True,
            available_from=CASH_FLOW_DIRECT_OPENING,
            closed_message=CASH_FLOW_DIRECT_CLOSED,
            purpose="cash-flow-direct-mpme",
        ),
        Piece("etats-financiers", "États financiers récents"),
        Piece("references", "Références clients, CV des dirigeants, certificats qualité"),
        Piece("declaration-origine", "Déclaration d'origine des produits importés, le cas échéant", optional=True),
    ],
    "donneur-ordre": [
        Piece("fiche-entreprise", "Fiche entreprise (FE-GCL-DONNEUR-ORDRES-2026)", reuse="fiche-enregistrement"),
        Piece("interlocuteurs", "Désignation des interlocuteurs (achats, contenu local, technique)"),
        Piece("fiches-verrous", "Fiches verrous : spécifications, volumes, normes", nature="travaux"),
        Piece("accord-confidentialite", "Accord de confidentialité signé"),
        Piece(
            "engagement-tuteurs",
            "Engagement de chaque tuteur en entreprise (GCL-CHA-TUT-2026-04), visé par la DRH, avant tout accueil sur site",
        ),
        Piece("donnees-achats", "Données d'achats pour le diagnostic (facultatif)", nature="travaux", optional=True),
        DO_LABEL_PIECE,
        DO_CFD_PIECE,
    ],
    "institution": [
        Piece(
            "fiche-entreprise",
            "Fiche FE-GCL-DONNEUR-ORDRES-2026, case « institution publique »",
            reuse="fiche-enregistrement",
        ),
        Piece("designation-point-focal", "Lettre de désignation du point focal"),
        Piece("accord-confidentialite", "Accord de confidentialité signé"),
        Piece("fiches-verrous", "Fiches verrous : spécifications, volumes, normes", nature="travaux"),
        # Acheteurs publics : pieces d'achat en plus de celles des autorites.
        Piece("donnees-achats", "Données d'achats pour le diagnostic (facultatif)", nature="travaux", optional=True, audience=ACHETEUR),
        Piece(
            "demande-label",
            "Demande du Label Génération Contenu Local (LAB-GCL-2026)",
            nature="travaux",
            optional=True,
            download=LABEL_FORM,
            download_label="Formulaire LAB-GCL-2026 (PDF)",
            audience=ACHETEUR,
        ),
        Piece(
            "adhesion-cash-flow-direct",
            "Cash-Flow Direct : adhésion (CFD-DO-2026), si l'entreprise publique en accepte les conditions",
            optional=True,
            download=CFD_DO_FORM,
            download_label="Formulaire CFD-DO-2026 (PDF)",
            audience=ACHETEUR,
        ),
    ],
    "partenaire": [],
    "encadreur": [
        Piece("cv-academique", "CV académique"),
        Piece("attestation-fonction", "Attestation de fonction (grade, institution)"),
        Piece("accord-encadrement", "Accord d'encadrement pour chaque étudiant", reuse="endorsements"),
        Piece("engagement-confidentialite", "Engagement de confidentialité"),
        Piece(
            "engagement-integrite-academique",
            "Engagement de l'encadreur scientifique (Charte d'intégrité académique GCL-CHA-ACAD-2026-03), signé avant tout projet",
        ),
        Piece("fiches-validation", "Fiches de validation des étapes (sujet, plan, mi-parcours)", nature="travaux"),
    ],
    "laboratoire": [
        Piece("fiche-laboratoire", "Fiche laboratoire (FE-GCL-LABORATOIRE-2026)", reuse="fiche-enregistrement"),
        Piece(
            "engagement-integrite-academique",
            "Engagement du responsable du laboratoire (Charte d'intégrité académique GCL-CHA-ACAD-2026-03)",
            download=public_file("Charte_Integrite_Academique_GCL-CHA-ACAD-2026-03.pdf"),
            download_label="Charte d'intégrité académique (GCL-CHA-ACAD-2026-03)",
        ),
        Piece("equipements", "Liste des équipements et des analyses réalisables", nature="travaux"),
        Piece("accreditations", "Accréditations ou certifications, s'il y en a", optional=True),
        Piece("accord-tutelle", "Accord de l'institution de tutelle"),
        Piece("regles-hse-tarifs", "Règles d'hygiène et de sécurité ; grille tarifaire des analyses"),
        Piece("rapports-essais", "Rapports d'essais des projets accueillis", nature="travaux", optional=True),
    ],
    "detenteur": [
        Piece("fiche-detenteur", "Fiche détenteur (FE-GCL-BREVET-2026)", reuse="tech-fiche"),
        Piece("accord-confidentialite", "Accord de confidentialité signé, avant tout autre dépôt", gate=True, reuse="tech-nda"),
        Piece("titre-brevet", "Titre ou demande de brevet", reuse="tech-PATENT"),
        Piece(
            "fiche-technique",
            "Fiche technique et preuves de maturité (références industrielles)",
            nature="travaux",
            reuse="tech-TECHNICAL_SHEET",
        ),
        Piece("conditions-licence", "Conditions de licence envisagées ; documents de la société", nature="travaux", reuse="tech-LICENCE_TERMS"),
    ],
    "particulier": [
        Piece(
            "fiche-inscription",
            "Fiche d'inscription (FE-GCL-PARTICULIER-2026)",
            download="fiche-inscription-particulier",
            download_label="Fiche FE-GCL-PARTICULIER-2026 (PDF)",
        ),
        Piece(
            "piece-identite",
            "Pièce d'identité, seulement si l'usage l'exige (projet Foi et Prospérité, don au-delà du seuil fixé, mentorat)",
            optional=True,
        ),
        Piece("fiche-projet-foi-prosperite", "Fiche projet Foi et Prospérité", nature="travaux", optional=True),
        Piece("presentation-idee", "Présentation de l'idée de projet (1 à 2 pages)", nature="travaux", optional=True),
        Piece("cv-engagement-mentor", "CV et engagement de confidentialité du mentor", optional=True),
        Piece("autorisation-parentale", "Autorisation parentale signée (Guichet Adolescent)", optional=True),
    ],
    "parrain": [
        Piece("acte-acceptation", "Acte d'acceptation signé"),
        Piece("actes-engagement-politiques", "Actes d'engagement des politiques de tolérance zéro"),
        Piece("declaration-interets", "Déclaration d'intérêts (à l'entrée en fonction, puis chaque année)"),
        Piece("compte-rendu-actions", "Compte rendu de ses actions par front d'engagement", nature="travaux"),
        Piece("justificatifs-frais", "Justificatifs de frais", optional=True),
        Piece(
            "pieces-resultats",
            "Pièces attestant les résultats convenus, si la convention prévoit une rémunération",
            nature="travaux",
            optional=True,
        ),
    ],
}


def _audience_ok(item_audience: str, audience: str) -> bool:
    return not item_audience or item_audience == audience


def pieces_for(profile: str, space: str, audience: str = ACHETEUR) -> list[Piece]:
    """Pieces de l'espace ; `audience` filtre les pieces des acheteurs publics (toutes par defaut : depot et examen)."""
    return [p for p in PIECES.get(profile, []) if (not p.spaces or space in p.spaces) and _audience_ok(p.audience, audience)]


def find_piece(profile: str, space: str, code: str, audience: str = ACHETEUR) -> Piece | None:
    return next((p for p in pieces_for(profile, space, audience) if p.code == code), None)


def piece_label(profile: str, code: str) -> str:
    return next((p.label for p in PIECES.get(profile, []) if p.code == code), code)


# --- Mes documents officiels ------------------------------------------------------------------------------


@dataclass(frozen=True)
class OfficialSlot:
    # Type `OfficialDocumentKind` ; un type absent de l'enumeration n'est pas encore delivre par la plateforme.
    kind: str
    label: str
    audience: str = ""
    purpose: str = ""


OFFICIAL_KINDS: dict[str, list[OfficialSlot]] = {
    "candidat": [
        OfficialSlot(K.ACCUSE_RECEPTION, "Accusé de réception de candidature"),
        OfficialSlot(K.CONVENTION_TRIPARTITE, "Convention tripartite signée"),
        # Suivi des boursiers : une attestation par livrable valide, puis celle de fin de parcours.
        OfficialSlot(K.ATTESTATION_LIVRABLE, "Attestations de validation de livrable"),
        OfficialSlot(K.ATTESTATION_FIN_PARCOURS, "Attestation de fin de parcours"),
        OfficialSlot(K.DECISION_JURY, "Décision du Jury Spécial"),
        OfficialSlot(K.CERTIFICAT_BOOTCAMP, "Attestation du Bootcamp de renforcement des capacités, le cas échéant"),
        OfficialSlot(K.ATTESTATION_PARTICIPATION, "Attestation de participation au Programme"),
    ],
    "pme": [
        OfficialSlot(K.RAPPORT_DIAGNOSTIC_IVP, "Rapport de diagnostic IVP-MPME avec la classe obtenue"),
        OfficialSlot(K.PLAN_MISE_A_NIVEAU, "Plan de mise à niveau"),
        OfficialSlot(K.ATTESTATION_GCL, "Attestation GCL (valable 2 ans)", purpose="attestation-gcl"),
        OfficialSlot(K.DOSSIER_REFERENCEMENT, "Dossier de référencement fournisseur"),
        OfficialSlot(K.RAPPORT_SUIVI, "Rapports de suivi annuel"),
        OfficialSlot(
            "CASH_FLOW_DIRECT_PME",
            "Cash-Flow Direct : offre, avis de financement et décompte de chaque facture préfinancée (GCL Group SAS)",
            purpose="cash-flow-direct-mpme",
        ),
    ],
    "donneur-ordre": [
        OfficialSlot(K.RAPPORT_DIAGNOSTIC_PREVENTIF, "Rapport de diagnostic préventif", purpose="rapports-do"),
        OfficialSlot(K.RAPPORT_TCO, "Rapports TCO", purpose="rapports-do"),
        OfficialSlot(K.RAPPORT_SCORE, "Rapport Score GCL / IVP", purpose="rapports-do"),
        OfficialSlot(K.PLAN_TRIENNAL, "Plan triennal de localisation"),
        OfficialSlot(K.CONVENTION_COINCUBATION, "Conventions de co-incubation et pacte d'impact"),
        OfficialSlot(
            "LABEL_GCL",
            "Label Génération Contenu Local (numérique, vérifiable en ligne, valable 2 ans) et rapports d'audit",
            purpose="label",
        ),
        OfficialSlot(
            "CASH_FLOW_DIRECT_DO",
            "Cash-Flow Direct : convention signée, relevé des factures cédées et échéancier de paiement (GCL Group SAS)",
            purpose="cash-flow-direct-do",
        ),
    ],
    "encadreur": [
        OfficialSlot(K.CONVENTION_TRIPARTITE, "Conventions tripartites de ses étudiants"),
        OfficialSlot(K.ATTESTATION_ENCADREMENT, "Attestation d'encadrement"),
    ],
    "laboratoire": [
        OfficialSlot(K.CONVENTION_ACCUEIL, "Conventions d'accueil des étudiants-chercheurs"),
        OfficialSlot(K.ATTESTATION_LABORATOIRE, "Attestation de laboratoire partenaire"),
    ],
    "detenteur": [
        OfficialSlot(K.ACCORD_CONFIDENTIALITE, "Accord de confidentialité contresigné"),
        OfficialSlot(K.RAPPORT_APPARIEMENT, "Rapport d'appariement avec les verrous"),
        OfficialSlot(K.PROPOSITION_LICENCE, "Proposition de conditions de licence"),
    ],
    "institution": [
        OfficialSlot("ACCUSE_RECEPTION_VERROU", "Accusé de réception de chaque verrou"),
        OfficialSlot("RAPPORT_SUIVI_VERROUS", "Rapports de suivi des verrous (propositions, recherches, solutions validées)"),
        OfficialSlot("RAPPORT_INDICATEURS_NATIONAUX", "Rapports trimestriels des indicateurs nationaux (données agrégées)"),
        OfficialSlot("CONVENTION_PARTENARIAT", "Convention de partenariat avec l'Incubateur, si elle est signée"),
        OfficialSlot("INVITATION_JURY", "Invitations aux sessions du Jury Spécial et aux grands rendez-vous"),
        OfficialSlot("RAPPORTS_ISF_IIAC_TCO", "Rapports ISF, IIAC et TCO", audience=ACHETEUR),
        OfficialSlot("LABEL_GCL", "Label Génération Contenu Local et rapports d'audit", audience=ACHETEUR),
        OfficialSlot(
            "CASH_FLOW_DIRECT_DO", "Cash-Flow Direct : convention signée, relevé des factures cédées (GCL Group SAS)", audience=ACHETEUR
        ),
    ],
    "partenaire": [],
    "particulier": [
        OfficialSlot(K.ATTESTATION_DON, "Reçus de dons"),
        OfficialSlot("ATTESTATION_PROJET_FOI", "Attestation de projet validé (Foi et Prospérité)"),
        OfficialSlot("RAPPORT_SUIVI_PROJET_FINANCE", "Rapports de suivi du projet financé (deux ans)"),
        OfficialSlot("ATTESTATION_MENTORAT", "Attestation de mentorat"),
        OfficialSlot("ATTESTATION_PARTICIPATION_ENFANT", "Attestation de participation de l'enfant (Guichet Adolescent)"),
    ],
    "parrain": [
        OfficialSlot("CONVENTION_PARRAINAGE", "Convention de parrainage signée avec l'Incubateur"),
        OfficialSlot("LETTRE_DESIGNATION_PARRAIN", "Lettre de désignation par le Conseil d'Administration"),
        OfficialSlot("RELEVE_FRAIS_PARRAIN", "Relevés de remboursement des frais et, le cas échéant, décisions de rémunération"),
        OfficialSlot("ATTESTATION_PARRAINAGE", "Attestation de parrainage en fin de mandat"),
    ],
}

# Les rapports TCO valides par le Jury Special sont ranges dans l'espace de tout porteur de dossier TCO.
TCO_PROFILES = ("candidat", "pme", "donneur-ordre", "detenteur")


def institution_audience(user) -> str:
    """
    Type d'institution (dossier v7.5 : « choisi a l'inscription et valide par l'Incubateur ») : ACHETEUR pour
    une entreprise ou un etablissement public dont le type est valide (role PUBLIC_BUYER, attribue par
    `research.institution_types`), "" pour une autorite — le cas le plus restrictif, applique tant que le type
    n'est pas valide (aucun outil ni document d'achat).
    """
    if user is None:
        return ""
    return ACHETEUR if user.roles.filter(role="PUBLIC_BUYER").exists() else ""
