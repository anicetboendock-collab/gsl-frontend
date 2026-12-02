"""
Referentiels du Registre, repris du reglement GCL-RPR-2026-01 v1.1 (octobre 2026), qui fait foi sur le dossier v7.5.

- `THRESHOLDS` : Annexe 5 (Art. 22, Loi n° 26/018) — 30 rubriques dans le reglement recu (le cahier des charges
  en annonce 31) ; plus la ligne « secteur minier », hors grille (Code minier).
- `SIGNALS` : Annexe 3 (14 signaux ; le cahier des charges en annonce 11) ; `automatic` : signal calcule et
  propose a l'agent (Partie F §5.2). Le signal « travailleurs < 5 % » du cahier des charges n'est pas dans
  l'Annexe 3 : il est ajoute comme signal calcule complementaire.
- `PIECES` : Annexe 2.
- `TEXTS` : section I de l'Annexe 1 (declaration sur l'honneur et consentement), texte exact du reglement ;
  l'engagement de confidentialite des donneurs d'ordres n'y figure pas : texte PROVISOIRE a valider (§17).
"""

import datetime
from decimal import Decimal

VALID_FROM = datetime.date(2026, 10, 1)
D = Decimal

# (code, libelle, groupe, seuil personnes physiques, seuil travailleurs, « regle generale »)
THRESHOLDS = [
    ("HYDROCARBURES", "Hydrocarbures (pétrole et gaz)", "Secteur de l'industrie", D("8"), D("5"), False),
    ("INDUSTRIES_MANUFACTURIERES", "Industries manufacturières", "Secteur de l'industrie", D("20"), D("5"), False),
    ("AGROALIMENTAIRE", "Agroalimentaire et boissons", "Secteur de l'industrie", D("25"), D("5"), False),
    ("TEXTILE", "Textile, habillement et cuir", "Secteur de l'industrie", D("20"), D("5"), False),
    ("BOIS_PAPIER", "Bois, papier, carton et imprimerie", "Secteur de l'industrie", D("20"), D("5"), False),
    (
        "CHIMIE_PHARMACIE",
        "Chimie et pharmacie (savons, détergents, engrais, peintures, médicaments)",
        "Secteur de l'industrie",
        D("20"),
        D("5"),
        False,
    ),
    ("CAOUTCHOUC_PLASTIQUE", "Caoutchouc et plastique", "Secteur de l'industrie", D("20"), D("5"), False),
    ("METALLURGIE", "Métallurgie et produits métalliques", "Secteur de l'industrie", D("20"), D("5"), False),
    ("MACHINES", "Fabrication de machines et équipements", "Secteur de l'industrie", D("20"), D("5"), False),
    ("AUTOMOBILE", "Automobile et matériels de transport", "Secteur de l'industrie", D("20"), D("5"), False),
    ("ELECTRONIQUE", "Électronique, informatique et optique", "Secteur de l'industrie", D("20"), D("5"), False),
    ("MEUBLES", "Meubles et objets divers (jeux, jouets, bijouterie)", "Secteur de l'industrie", D("26"), D("5"), False),
    ("TABAC", "Produits à base de tabac et dérivés", "Secteur de l'industrie", D("26"), D("5"), False),
    ("EQUIPEMENTS_ELECTRIQUES", "Équipements électriques, électroniques et électroménager", "Secteur de l'industrie", D("25"), D("5"), False),
    (
        "ENERGIE",
        "Énergie (production, transformation, transport et distribution : électricité, renouvelables)",
        "Secteur de l'industrie",
        D("26"),
        D("5"),
        False,
    ),
    ("CIMENTERIE", "Cimenterie", "Secteur de l'industrie", D("25"), D("5"), False),
    (
        "MATERIAUX_CONSTRUCTION",
        "Matériaux de construction (briques, tuiles, chaux, béton, armatures, tôles…)",
        "Secteur de l'industrie",
        D("26"),
        D("5"),
        False,
    ),
    ("INDUSTRIE_ARTISANALE", "Industrie artisanale (chaudronnerie, métiers d'art)", "Secteur de l'industrie", D("30"), D("5"), False),
    ("EXPLOITATION_AGRICOLE", "Exploitation agricole", "", D("30"), D("5"), False),
    ("TRANSPORT_AERIEN", "Transport et logistique : aérien", "Transport", D("20"), D("5"), True),
    ("TRANSPORT_TERRESTRE", "Transport terrestre", "Transport", D("25"), D("5"), True),
    ("TRANSPORT_MARITIME", "Transport maritime", "Transport", D("25"), D("5"), True),
    ("INFRASTRUCTURES_BTP", "Infrastructures et BTP (routes, ports, aéroports, aérogares)", "", D("20"), D("5"), True),
    ("EAU", "Eau", "", D("26"), D("5"), False),
    ("TOURISME_HORECA", "Tourisme et HORECA", "", D("26"), D("5"), False),
    ("FORET_PECHE_ELEVAGE", "Forêt, pêche et élevage", "", D("51"), D("5"), False),
    ("SANTE", "Santé", "", D("20"), D("5"), False),
    ("MEDIAS_PUBLICITE", "Médias, publicité et marketing", "", D("51"), D("5"), False),
    ("COMMERCE", "Commerce", "", D("25"), D("5"), False),
    # « — » dans l'Annexe 5 : aucune part des travailleurs fixee pour cette rubrique.
    ("PETITS_COMMERCES", "Petits commerces (demi-gros et détail)", "", D("100"), None, False),
]
MINING_CODE = "MINES"
MINING_LABEL = "Secteur minier (hors grille de l'Art. 22 du Code minier)"
SECTOR_LEGISLATION_MENTION = "seuil fixé par la législation sectorielle"

# (code, libelle, ce que la Cellule verifie, calcule automatiquement)
SIGNALS = [
    (
        "ASSOCIE_NE_CONNAIT_PAS",
        "L'associé congolais majoritaire ne connaît pas l'activité, les clients ou les chiffres de l'entreprise",
        "Entretien individuel",
        False,
    ),
    (
        "ASSOCIE_SANS_DIVIDENDES",
        "L'associé congolais ne perçoit ni dividendes, ni rémunération en rapport avec sa part",
        "Procès-verbaux d'affectation du résultat, relevés",
        False,
    ),
    (
        "FRAIS_GESTION_ETRANGER",
        "Frais de gestion, redevances ou honoraires importants versés à l'étranger ou à un associé étranger",
        "Comptes, contrats, section F du formulaire",
        True,
    ),
    (
        "CONTRATS_ADOSSES",
        "Contrats « adossés » reversant l'essentiel du chiffre d'affaires à un partenaire étranger",
        "Contrats de sous-traitance et de fourniture",
        False,
    ),
    (
        "PACTE_PROCURATION",
        "Pacte d'associés ou procuration donnant le contrôle à un associé minoritaire",
        "Pactes, procurations, section D",
        True,
    ),
    ("CAPITAL_NON_LIBERE", "Capital non libéré ou financé par un prêt de l'associé étranger", "Preuve de libération, prêts d'associés", False),
    (
        "DIRIGEANT_ETRANGER",
        "Gérant ou signataire bancaire étranger alors que la direction doit être majoritairement congolaise",
        "Statuts, cartons de signature bancaires",
        False,
    ),
    (
        "CHAINE_OPAQUE",
        "Chaîne de détention passant par une juridiction opaque ou sans identification des personnes physiques",
        "Section E, documents d'immatriculation",
        True,
    ),
    (
        "ASSOCIE_MULTI_ENTREPRISES",
        "Associé congolais présent dans un grand nombre d'entreprises sans lien entre elles",
        "Recoupement RCCM et Registre GCL",
        True,
    ),
    (
        "CHANGEMENT_ASSOCIES",
        "Changement d'associés peu avant une demande de référencement ou un marché",
        "Historique des mouvements de titres",
        True,
    ),
    (
        "PPE",
        "Bénéficiaire effectif PPE, ou proche d'une PPE, dans un secteur où celle-ci exerce une autorité",
        "Recherches publiques, entretien",
        True,
    ),
    (
        "DIVIDENDES_NON_PROPORTIONNELS",
        "Dividendes non versés aux associés congolais en proportion de leurs parts, ou versés hors de RDC",
        "Preuves de versement, relevés (Art. 9 bis)",
        True,
    ),
    (
        "FRAIS_EXCESSIFS_AVANT_DISTRIBUTION",
        "Frais de gestion, redevances ou intérêts excessifs versés à des entités étrangères avant distribution (assimilés à un prête-nom par l'Art. 9 bis)",  # noqa: E501
        "Comptes, contrats, section F",
        False,
    ),
    (
        "ABSENCE_SUBSTANCE",
        "Absence de substance locale réelle : pas d'activité effective, de personnel local, de gouvernance opérationnelle ou de présence physique vérifiable (société artificielle)",  # noqa: E501
        "Visite, registre du personnel, bail",
        False,
    ),
]
# Signal calcule du cahier des charges (Partie F §5.2), absent de l'Annexe 3.
EXTRA_SIGNALS = [
    ("TRAVAILLEURS_INF_SEUIL", "Indicateur des travailleurs congolais inférieur à 5 %", "Section F bis, registre du personnel", True)
]

# (code, libelle, exigee pour) ; `condition` est evaluee par `controls.required_pieces`.
PIECES = [
    ("STATUTS", "Statuts à jour", "ALWAYS"),
    ("EXTRAIT_RCCM", "Extrait RCCM de moins de trois mois", "ALWAYS"),
    ("REGISTRE_TITRES", "Registre des mouvements de titres ou liste certifiée des associés", "ALWAYS"),
    ("PIECE_IDENTITE", "Pièce d'identité en cours de validité (carte d'électeur, passeport ou titre de séjour)", "PER_PERSON"),
    ("PACTE_CONTROLE", "Pactes d'associés, procurations, contrats de gestion", "IF_CONTROL"),
    ("IMMATRICULATION_CHAINE", "Documents d'immatriculation et liste des associés de chaque société de la chaîne", "PER_ENTITY"),
    ("LIBERATION_CAPITAL", "Preuve de libération du capital", "ALWAYS"),
    ("PREUVE_DIVIDENDES", "Preuve du versement des dividendes aux associés congolais (relevés de comptes en RDC)", "IF_DIVIDENDS"),
    ("PV_PERTE_REINVESTISSEMENT", "Procès-verbal de perte ou de réinvestissement des bénéfices", "IF_NO_DIVIDENDS"),
    ("QUITUS_FISCAL", "Quitus fiscal", "ALWAYS"),
    ("REGISTRE_PERSONNEL", "Liste des salariés et registre du personnel", "ALWAYS"),
    ("PV_ASSEMBLEES", "Procès-verbaux des trois dernières assemblées", "IF_OLDER_THAN_ONE_YEAR"),
    ("AUTRE", "Autre pièce (à la demande de la Cellule)", "OPTIONAL"),
]
PIECE_LABELS = {code: label for code, label, _ in PIECES}
IDENTITY_KINDS = {"PIECE_IDENTITE"}

DECLARATION_TEXT = (
    "Je soussigné(e), représentant légal de l'entreprise identifiée en section A, déclare sous serment que la présente "
    "déclaration est exacte et complète, en connaissance des sanctions prévues par la Loi n° 26/017 en cas de pratique de "
    "prête-nom, qu'aucune personne n'y figure pour le compte d'une autre, et que je n'ai omis aucune personne exerçant un "
    "contrôle sur l'entreprise. Je m'engage à déclarer toute modification dans un délai de trente (30) jours. Je reconnais "
    "qu'une fausse déclaration entraîne le retrait de l'Attestation GCL et peut être portée à la connaissance des "
    "autorités compétentes."
)
CONSENT_TEXT = (
    "J'accepte que les données me concernant soient enregistrées au Registre GCL de la propriété réelle des MPME, vérifiées "
    "et communiquées dans les seules conditions du Titre IV du règlement. Je suis informé(e) de mon droit d'accès, de "
    "rectification et d'opposition auprès de protection.donnees@generationcontenulocal.cd."
)
CONFIRMATION_TEXT = (
    "Je soussigné(e), représentant légal de l'entreprise, confirme sous serment qu'aucune modification affectant les "
    "bénéficiaires effectifs (cession de parts, augmentation de capital, nouveau pacte d'associés, changement de dirigeant, "
    "acquisition ou perte de la qualité de PPE) n'est intervenue depuis la dernière déclaration vérifiée, et que celle-ci "
    "reste exacte et complète (règlement GCL-RPR-2026-01, Art. 12)."
)
ENGAGEMENT_TEXT = (
    "TEXTE PROVISOIRE : à remplacer par le texte définitif validé par la direction du Programme. "
    "En consultant cette déclaration, je m'engage, au nom de mon organisation : à n'utiliser les informations consultées "
    "que pour le marché ou le référencement indiqué ; à ne les communiquer à aucun tiers ; à n'en conserver aucune copie "
    "au-delà de ce qu'exige la procédure concernée ; à signaler sans délai au Registre toute divulgation accidentelle. "
    "Je suis informé(e) que l'entreprise est avisée de ma consultation et que celle-ci est enregistrée au journal "
    "(règlement GCL-RPR-2026-01, Art. 19 et 21)."
)
TEXTS = [
    ("DECLARATION", "1.1", DECLARATION_TEXT, False),
    ("CONSENTEMENT", "1.1", CONSENT_TEXT, False),
    # Libelle de la confirmation annuelle redige d'apres l'Art. 12 (non fourni tel quel par le reglement).
    ("CONFIRMATION", "1.1-provisoire", CONFIRMATION_TEXT, True),
    ("ENGAGEMENT", "0.1-provisoire", ENGAGEMENT_TEXT, True),
]

# Parametres modifiables par le Responsable du Registre (journalises).
PARAMETERS = {
    "declaration_threshold_pct": "5",  # Art. 6 (revisable par le Conseil d'Administration, Art. 28)
    "indicator1_threshold_pct": "51",  # Loi n° 26/017, Art. 3 point 24
    "exclusive_zone_pct": "50",  # « plus de 50 % » (Loi n° 26/018, Art. 14)
    "sla_business_days": "30",  # Art. 14
    "observation_days": "15",  # Art. 25
    "appeal_days": "15",  # Art. 25
    "update_days": "30",  # Art. 12
    "consent_link_days": "14",
    "retention_years": "5",  # Art. 22
    "multi_company_limit": "3",  # Partie F §5.2 : « plus de trois autres entreprises »
    "change_window_days": "90",  # Partie F §5.2
    "consultation_notice_months": "12",  # Art. 24
    "attestation_validity_years": "2",  # Art. 12
}

DISCLAIMER = "Calcul du Programme GCL, sans valeur d'appréciation administrative"
ARSP_MENTION = "Préparé à partir du Registre GCL : ne vaut pas attestation de l'ARSP"
PRIVATE_TOOL_NOTE = (
    "Le Registre GCL de la propriété réelle est un outil propre au Programme Génération Contenu Local : il ne constitue "
    "ni un registre de l'État, ni un acte administratif."
)
GCL_GROUP_NAME = "GCL Group SAS"
