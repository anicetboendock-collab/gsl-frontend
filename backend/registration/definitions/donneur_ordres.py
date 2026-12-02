"""
FE-GCL-DONNEUR-ORDRES-2026 : entreprise donneuse d'ordres, publique ou privée (roles COMPANY et PRINCIPAL ;
aussi accessible a un compte INSTITUTION, ouvert uniquement sur invitation de l'administration).
L'identification de l'entreprise (section 1) est portee par les colonnes du profil `accounts.CompanyProfile`.
"""

from registration.definitions.base import (
    CHECKBOX,
    CHOICE,
    DEVISE,
    MATRIX,
    NO,
    OTHER,
    TEXTAREA,
    YES,
    YES_SPECIFY,
    Column,
    Declaration,
    DocumentSlot,
    FicheDefinition,
    Field,
    Note,
    Option,
    Row,
    Section,
    When,
)

KNOWLEDGE_M = (Option("MAITRISE", "Maîtrisé"), Option("PARTIEL", "Partiel"), Option("INCONNU", "Inconnu à ce jour"))
SITE_RISK = When("site_risque", ("OUI",))

DEFINITION = FicheDefinition(
    kind="DONNEUR_ORDRES",
    slug="donneur-ordres",
    form_code="FE-GCL-DONNEUR-ORDRES-2026",
    version="2026.10",
    reference_prefix="FE-DO",
    title="Fiche d'enregistrement entreprise donneuse d'ordres",
    subtitle="Entreprises publiques et privées : Programme Génération Contenu Local (GCL)",
    confidentiality=(
        "Les informations fournies dans cette fiche sont traitées de façon confidentielle par GCL et utilisées exclusivement "
        "pour l'examen de la candidature de votre entreprise, la publication éventuelle de vos verrous et le calcul de votre "
        "Score d'Engagement GCL (SEG/100)."
    ),
    roles=("COMPANY", "PRINCIPAL", "INSTITUTION"),
    source_options=(
        Option("ATELIER_VERROUS", "Atelier de Dépôt de Verrous"),
        Option("APPEL_VERROUS", "Appel à candidatures verrous (AC-GCL-VERROUS-GUICHET-BREVETS-2026)"),
        Option("SPONTANEE", "Candidature spontanée"),
        Option("SOLLICITATION_GCL", "Sollicitation directe par GCL"),
        OTHER,
    ),
    has_application_type=True,
    display_name_field="raison_sociale",
    domain_field="secteur",
    sections=(
        Section(
            "1",
            "1. Identification de l'entreprise",
            badge="Obligatoire",
            fields=(
                Field("raison_sociale", "Raison sociale", max_length=200, source="company.name"),
                Field("forme_juridique", "Forme juridique", max_length=120, source="company.legal_form"),
                Field("rccm", "RCCM n°", max_length=60, source="company.rccm"),
                Field("numero_impot", "Numéro Impôt", max_length=60, source="company.nif"),
                Field(
                    "statut",
                    "Statut",
                    CHOICE,
                    source="company.ownership",
                    options=(
                        Option("PRIVEE", "Entreprise privée"),
                        Option("PUBLIQUE", "Entreprise publique"),
                        Option("PARAETATIQUE", "Établissement paraétatique"),
                    ),
                ),
                Field("siege", "Siège social (adresse complète)", TEXTAREA, max_length=255, source="company.address"),
            ),
        ),
        Section(
            "2",
            "2. Direction et point de contact",
            badge="Obligatoire",
            fields=(
                Field("representant_legal", "Nom et fonction du représentant légal", max_length=200),
                Field(
                    "mandat",
                    "Le représentant légal dispose-t-il d'un mandat ou d'une délégation de pouvoir l'habilitant à engager "
                    "l'entreprise sur une commande ferme ?",
                    CHOICE,
                    options=(
                        Option("PLEIN_DROIT", "Oui, de plein droit (statuts ou fonction)"),
                        Option("DELEGATION", "Oui, par délégation formelle (à joindre)"),
                        Option("A_VERIFIER", "À vérifier avec la direction générale"),
                    ),
                ),
                Field(
                    "point_contact",
                    "Nom et fonction du point de contact opérationnel pour GCL, si différent",
                    required=False,
                    max_length=200,
                ),
                Field("telephone", "Téléphone", "phone", placeholder="+243 8xx xxx xxx"),
                Field("email", "E-mail", "email"),
            ),
        ),
        Section(
            "3",
            "3. Secteur d'activité et positionnement",
            badge="Obligatoire",
            fields=(
                Field(
                    "secteur",
                    "Secteur principal",
                    CHOICE,
                    options=(
                        Option("MINES", "Mines"),
                        Option("BTP", "BTP"),
                        Option("ENERGIE", "Énergie"),
                        Option("AGRO_INDUSTRIE", "Agro-industrie"),
                        Option("PECHE_AQUACULTURE", "Pêche / Aquaculture"),
                        Option("SANTE", "Santé"),
                        Option("NUMERIQUE", "Numérique"),
                        OTHER,
                    ),
                ),
                Field("effectif", "Effectif total de l'entreprise", max_length=60),
                Field(
                    "chiffre_affaires",
                    "Chiffre d'affaires annuel (ordre de grandeur, si communicable)",
                    required=False,
                    max_length=120,
                ),
            ),
        ),
        Section(
            "4",
            "4. Conformité légale au contenu local",
            badge="Obligatoire",
            fields=(
                Field(
                    "soumise_loi_018",
                    "Votre entreprise est-elle soumise aux obligations de la Loi n° 26/018 relative au contenu local ?",
                    CHOICE,
                    options=(YES, NO, Option("A_VERIFIER", "À vérifier")),
                ),
                Field(
                    "statut_conformite",
                    "Statut de conformité actuel, à votre connaissance",
                    CHOICE,
                    options=(
                        Option("CONFORME", "Conforme"),
                        Option("EN_COURS", "En cours de mise en conformité"),
                        Option("NON_EVALUE", "Non évalué à ce jour"),
                    ),
                ),
                Field(
                    "part_fournisseurs_locaux",
                    "Part actuelle, estimée, de vos fournisseurs locaux congolais dans vos achats et sous-traitance",
                    max_length=120,
                ),
            ),
        ),
        Section(
            "5",
            "5. Historique et engagement avec GCL",
            badge="Obligatoire si applicable",
            fields=(
                Field(
                    "verrous_deposes",
                    "Votre entreprise a-t-elle déjà déposé un ou plusieurs verrous auprès de GCL ?",
                    CHOICE,
                    options=(YES, NO),
                ),
                Field(
                    "historique_verrous",
                    "Si oui, combien, et quelle a été l'issue de chacun (orienté vers une MPME, en cours d'instruction, sans suite)",
                    TEXTAREA,
                    required=When("verrous_deposes", ("OUI",)),
                    show_if=When("verrous_deposes", ("OUI",)),
                    max_length=3000,
                ),
                Field(
                    "commande_ferme",
                    "Votre entreprise a-t-elle déjà signé une commande ferme avec une MPME titulaire de l'Attestation GCL ?",
                    CHOICE,
                    options=(YES_SPECIFY, NO),
                ),
            ),
        ),
        Section(
            "6",
            "6. Maîtrise de la méthodologie GCL",
            badge="Obligatoire",
            intro=(
                "Le dispositif GCL repose sur des outils et des garanties propres, distincts des mécanismes classiques d'appel "
                "d'offres ou de sous-traitance. Cette section évalue votre connaissance actuelle du dispositif."
            ),
            fields=(
                Field(
                    "connaissance_gcl",
                    "Connaissance actuelle",
                    MATRIX,
                    row_header="Concept propre à la méthodologie GCL",
                    rows=(
                        Row("non_engagement", "Principe de non-engagement au dépôt d'un verrou"),
                        Row("tco", "Grille TCO (Coût Total d'Acquisition) comme argument de compétitivité de l'offre locale"),
                        Row(
                            "vpi_seg",
                            "Distinction entre le Score VPI/100 (national, INS/ARSP) et le Score d'Engagement GCL (SEG/100, interne)",
                        ),
                        Row("parcours_verrou", "Parcours du verrou depuis le dépôt jusqu'à la commande ferme éventuelle"),
                    ),
                    columns=(Column("niveau", "Connaissance actuelle", KNOWLEDGE_M),),
                ),
            ),
        ),
        Section(
            "7",
            "7. Capacité et intention de commande",
            badge="Obligatoire",
            notes=(
                Note(
                    "Pourquoi cette question compte",
                    "Une commande ferme conclue avec une MPME titulaire de l'Attestation GCL doit rester compatible avec vos procédures "
                    "internes d'achat. Cette information est identifiée dès l'enregistrement, pour que GCL puisse anticiper les délais et les "
                    "modalités contractuelles adaptées à votre entreprise, plutôt que de le découvrir après l'attestation d'une MPME.",
                ),
            ),
            fields=(
                Field(
                    "volume_achats",
                    "Volume annuel estimé de vos achats ou contrats de sous-traitance, tous fournisseurs confondus",
                    max_length=200,
                ),
                Field(
                    "budget_pme_gcl",
                    "Budget annuel que vous pourriez envisager d'orienter vers des MPME titulaires de l'Attestation GCL, à titre indicatif",
                    max_length=200,
                ),
                Field(
                    "horizon_commande",
                    "Horizon de commande envisagé si une solution GCL répond à votre besoin",
                    CHOICE,
                    options=(
                        Option("MOINS_6_MOIS", "Moins de 6 mois"),
                        Option("6_12_MOIS", "6 à 12 mois"),
                        Option("PLUS_12_MOIS", "Plus de 12 mois"),
                        Option("NON_DETERMINE", "Non déterminé"),
                    ),
                ),
                Field(
                    "marches_publics",
                    "Votre entreprise est-elle soumise à une procédure de marchés publics ou d'appel d'offres obligatoire pour ce "
                    "type d'achat ?",
                    CHOICE,
                    options=(
                        Option("SYSTEMATIQUEMENT", "Oui, systématiquement"),
                        Option("AU_DELA_SEUIL", "Oui, au-delà d'un certain seuil (préciser)", precision=True),
                        Option("ACHAT_DIRECT", "Non, achat direct possible"),
                    ),
                ),
            ),
        ),
        Section(
            "8",
            "8. Accueil et accompagnement des étudiants-chercheurs",
            badge="Obligatoire",
            intro=(
                "Un verrou déposé n'est pas un document que l'entreprise remet puis abandonne : le binôme chargé de le traiter a "
                "besoin d'un accès réel au contexte opérationnel pour développer une solution pertinente. Cette section engage "
                "votre entreprise sur les modalités concrètes de cet accompagnement, dans les limites de confidentialité déjà "
                "rappelées en section 6."
            ),
            notes=(
                Note(
                    "Pourquoi cette section existe",
                    "Un binôme qui ne peut ni visiter le site, ni échanger avec un référent technique, ni accéder à une information "
                    "minimale sur le contexte opérationnel du verrou ne peut pas produire une solution réellement applicable. Cet "
                    "accompagnement n'est pas une faveur rendue au binôme : c'est une condition de la qualité du Mémoire de Projet "
                    "d'Entreprise, et donc de l'intérêt même de votre entreprise à voir le verrou correctement résolu.",
                ),
            ),
            fields=(
                Field(
                    "referent_technique",
                    "Nom et fonction du référent technique interne chargé d'accompagner le binôme pendant l'instruction du verrou",
                    max_length=200,
                ),
                Field(
                    "accueil_site",
                    "Votre entreprise s'engage-t-elle à recevoir le binôme sur site pour les visites ou immersions nécessaires à la "
                    "compréhension du verrou ?",
                    CHOICE,
                    options=(
                        Option("SANS_RESERVE", "Oui, sans réserve"),
                        Option("ACCES_LIMITE", "Oui, avec accès limité selon la sensibilité du site (préciser)", precision=True),
                        Option("CAS_PAR_CAS", "À déterminer au cas par cas"),
                    ),
                ),
                Field(
                    "frequence_echange",
                    "Fréquence d'échange envisagée avec le binôme",
                    CHOICE,
                    options=(
                        Option("HEBDOMADAIRE", "Hebdomadaire"),
                        Option("MENSUELLE", "Mensuelle"),
                        Option("JALONS", "Aux jalons clés uniquement (J1, J3, J5)"),
                        Option("A_DEFINIR", "À définir avec GCL"),
                    ),
                ),
                Field(
                    "type_acces",
                    "Type d'accès pouvant être accordé au binôme (visite de site, données techniques, entretiens avec le personnel, "
                    "documentation interne, autre)",
                    TEXTAREA,
                    max_length=3000,
                ),
                Field(
                    "duree_engagement",
                    "Durée de cet engagement d'accompagnement",
                    CHOICE,
                    options=(
                        Option("J4", "Jusqu'au dépôt du mémoire (J4)"),
                        Option("J6", "Jusqu'à la décision du Jury Spécial (J6)"),
                        Option("AU_DELA", "Au-delà, si une commande ferme est conclue"),
                    ),
                ),
            ),
        ),
        Section(
            "8.1",
            "8.1 Sécurité et conformité pour les visites de site",
            level=2,
            fields=(
                Field(
                    "site_risque",
                    "Le site concerné présente-t-il des risques nécessitant des mesures de sécurité particulières (mine, chantier, "
                    "installation chimique ou industrielle) ?",
                    CHOICE,
                    options=(YES, NO),
                ),
                Field(
                    "epi_visiteurs",
                    "Si oui, des équipements de protection individuelle sont-ils fournis aux visiteurs ?",
                    CHOICE,
                    required=SITE_RISK,
                    show_if=SITE_RISK,
                    options=(Option("SYSTEMATIQUEMENT", "Oui, systématiquement"), Option("SUR_DEMANDE", "Sur demande"), NO),
                ),
                Field(
                    "assurance_visiteurs",
                    "Les étudiants-chercheurs en visite sont-ils couverts par une assurance (responsabilité civile ou accident) "
                    "pendant leur présence sur site ?",
                    CHOICE,
                    options=(
                        Option("ENTREPRISE", "Oui, par l'entreprise"),
                        Option("GCL_OU_ETUDIANT", "À la charge de GCL ou de l'étudiant"),
                        Option("A_CLARIFIER", "À clarifier avant toute visite"),
                    ),
                ),
            ),
        ),
        Section(
            "8.2",
            "8.2 Vigilance et sauvegarde des mineurs",
            level=2,
            fields=(
                Field(
                    "honneur_mineurs",
                    "L'entreprise certifie sur l'honneur qu'aucun signalement ou procédure liés à un comportement inapproprié envers "
                    "des mineurs n'a été porté à sa connaissance concernant le personnel en contact avec les visiteurs.",
                    CHECKBOX,
                ),
                Field(
                    "visite_mineurs",
                    "Certains candidats admis à la Voie Recherche peuvent être mineurs. Si le site présente des risques identifiés "
                    "en section 8.1, l'entreprise accepte-t-elle des modalités de visite adaptées (accompagnement renforcé, zones "
                    "d'accès restreintes, autre) pour un candidat mineur ?",
                    CHOICE,
                    options=(
                        YES,
                        Option("SITE_NON_ADAPTE", "Non, le site n'est pas adapté à l'accueil de mineurs"),
                        Option("SANS_OBJET", "Sans objet, aucun risque identifié"),
                    ),
                ),
            ),
        ),
        Section(
            "9",
            "9. Garanties offertes par GCL",
            badge="Rappel",
            fields=(
                Field(
                    "garanties_gcl",
                    "Je confirme avoir pris connaissance des garanties du Programme GCL : confidentialité du verrou déposé, absence "
                    "d'engagement au dépôt, et maîtrise du choix final quant au partenaire ou à la solution proposée.",
                    CHECKBOX,
                ),
            ),
        ),
        Section(
            "10",
            "10. Conflits d'intérêts et dispositif anti-prête-nom",
            badge="Obligatoire",
            notes=(
                Note(
                    "Pourquoi cette déclaration existe",
                    "Le Manuel de la Méthodologie GCL prévoit un dispositif anti-prête-nom (Chapitre 16.4), assis notamment sur la "
                    "vérification du Registre des Bénéficiaires Effectifs des MPME candidates. Un donneur d'ordres qui chercherait à "
                    "instrumentaliser une MPME GCL pour contourner ces seuils compromettrait directement la crédibilité du dispositif ; "
                    "cette déclaration engage votre entreprise à ne pas s'y prêter.",
                ),
            ),
            fields=(
                Field(
                    "conflit_interets",
                    "Un dirigeant ou employé de votre entreprise a-t-il un lien de parenté ou un intérêt financier avec un membre du "
                    "Jury Spécial, un encadreur scientifique, ou une MPME actuellement candidate au dispositif GCL ?",
                    CHOICE,
                    options=(YES_SPECIFY, NO),
                ),
                Field(
                    "honneur_pretenom",
                    "Je certifie sur l'honneur que ma structure n'a pas l'intention d'utiliser une MPME titulaire de l'Attestation GCL comme "
                    "prête-nom (fronting) pour contourner les seuils de participation congolaise fixés par les Lois n° 26/017 et "
                    "n° 26/018.",
                    CHECKBOX,
                ),
            ),
        ),
    ),
    documents_title="11. Documents à joindre",
    documents=(
        DocumentSlot("rccm_impot", "Copie du RCCM et du Numéro Impôt"),
        DocumentSlot("statuts", "Statuts de la société ou acte de création, pour les établissements publics"),
        DocumentSlot("organigramme", "Organigramme sommaire de l'entreprise"),
        DocumentSlot("conformite_fiscale", "Attestation de conformité fiscale, si disponible", required=False),
        DocumentSlot(
            "verrous_anterieurs",
            "Références de verrous antérieurs déposés auprès de GCL, si applicable (section 5)",
            required=False,
        ),
        DocumentSlot(
            "delegation_pouvoir",
            "Délégation formelle de pouvoir du représentant légal (section 2)",
            required=When("mandat", ("DELEGATION",)),
        ),
        DocumentSlot("signature_cachet", "Signature et cachet de l'entreprise", required=False),
    ),
    declarations_title="12. Déclaration et engagement",
    declarations=(
        Declaration("decl_devise", f"L'entreprise accepte la devise {DEVISE} et le principe de transparence du Programme GCL."),
        Declaration(
            "decl_honneur", "Le représentant légal certifie sur l'honneur l'exactitude des informations fournies dans la présente fiche."
        ),
        Declaration(
            "decl_accompagnement",
            "L'entreprise confirme son engagement à recevoir et accompagner les étudiants-chercheurs conformément aux modalités "
            "déclarées en section 8.",
        ),
        Declaration("decl_verification", "Le représentant légal autorise GCL à vérifier les informations fournies dans ce dossier."),
        Declaration(
            "decl_donnees",
            "Le représentant légal autorise GCL à traiter les données fournies aux fins décrites dans l'encadré de confidentialité "
            "en tête de document, y compris pour le calcul du Score d'Engagement GCL (SEG/100).",
        ),
    ),
    signature_label="Nom du signataire",
    signature_function_label="Fonction du signataire",
    review_fields=(
        Field("secteur_confirme", "Secteur confirmé", required=False, max_length=200),
        Field("conformite_018_verifiee", "Statut conformité Loi 018 vérifié", CHOICE, required=False, options=(YES, NO)),
        Field("historique_verifie", "Historique GCL vérifié", CHOICE, required=False, options=(YES, NO, Option("SANS_OBJET", "Sans objet"))),
        Field("habilitation_verifiee", "Habilitation du signataire vérifiée", CHOICE, required=False, options=(YES, NO)),
        Field(
            "marches_publics_anticipes",
            "Compatibilité marchés publics anticipée",
            CHOICE,
            required=False,
            options=(YES, Option("VIGILANCE", "Point de vigilance")),
        ),
        Field(
            "securite_site",
            "Sécurité site jugée",
            CHOICE,
            required=False,
            options=(Option("SATISFAISANTE", "Satisfaisante"), Option("A_AMELIORER", "À améliorer"), Option("SANS_OBJET", "Sans objet")),
        ),
        Field(
            "vigilance_mineurs",
            "Vigilance mineurs",
            CHOICE,
            required=False,
            options=(
                Option("AUCUNE_RESERVE", "Aucune réserve"),
                Option("SITE_NON_ADAPTE", "Site non adapté aux mineurs"),
                Option("A_CLARIFIER", "Point à clarifier"),
            ),
        ),
        Field("seg_initial", "Score d'Engagement GCL (SEG/100) initial", "number", required=False, minimum=0, maximum=100),
        Field("conflit_bloquant", "Conflit d'intérêts jugé bloquant", CHOICE, required=False, options=(YES, NO)),
    ),
)
