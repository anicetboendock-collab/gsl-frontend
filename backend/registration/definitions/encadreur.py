"""FE-GCL-ENCADREUR-2026 : encadreur scientifique (role PROFESSOR), espace /professeur."""

from registration.definitions.base import (
    CHECKBOX,
    CHOICE,
    DEVISE,
    DOMAINS,
    KNOWLEDGE_F,
    MATRIX,
    MULTI,
    NO,
    NUMBER,
    OTHER,
    SECONDARY_DOMAINS,
    TABLE,
    TEXTAREA,
    UNIVERSITIES,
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
    email_field,
    full_name_field,
    payment_fields,
    phone_field,
)

MENTIONED = When("mentionne_par_etudiant", ("OUI",))

DEFINITION = FicheDefinition(
    kind="ENCADREUR",
    slug="encadreur",
    form_code="FE-GCL-ENCADREUR-2026",
    version="2026.10",
    reference_prefix="FE-ENC",
    title="Fiche d'enregistrement encadreur scientifique",
    subtitle="Triple Encadrement : Programme Génération Contenu Local (GCL)",
    confidentiality=(
        "Les informations fournies dans cette fiche sont traitées de façon confidentielle par GCL et utilisées exclusivement "
        "pour l'examen de votre candidature et l'affectation aux binômes de la Triade d'Innovation."
    ),
    roles=("PROFESSOR",),
    source_options=(
        Option("RECOMMANDATION_ETUDIANT", "Recommandation d'un étudiant-chercheur (section 7.1 de sa fiche)"),
        Option("SPONTANEE", "Candidature spontanée"),
        Option("SOLLICITATION_GCL", "Sollicitation directe par GCL"),
        OTHER,
    ),
    display_name_field="nom_prenom",
    domain_field="domaine",
    sections=(
        Section(
            "1",
            "1. Identification personnelle",
            badge="Obligatoire",
            fields=(
                full_name_field(),
                Field(
                    "titre_academique",
                    "Titre académique (Professeur, Professeur associé, Chef de Travaux, Assistant, Docteur, autre)",
                    max_length=150,
                    source="mentor.title",
                ),
                Field("nationalite", "Nationalité", max_length=100),
                phone_field(),
                email_field(),
            ),
        ),
        Section(
            "2",
            "2. Affiliation institutionnelle",
            badge="Obligatoire",
            fields=(
                Field("universite", "Université ou institution", CHOICE, options=(*UNIVERSITIES, OTHER)),
                Field("faculte", "Faculté / département", max_length=150, source="mentor.department"),
                Field("poste", "Poste actuellement occupé, et depuis quand", max_length=300),
                Field(
                    "statut",
                    "Statut",
                    CHOICE,
                    options=(
                        Option("TITULAIRE", "Titulaire"),
                        Option("VACATAIRE", "Vacataire"),
                        Option("CHERCHEUR_ASSOCIE", "Chercheur associé"),
                        OTHER,
                    ),
                ),
            ),
        ),
        Section(
            "3",
            "3. Domaine d'expertise",
            badge="Obligatoire",
            fields=(
                Field("domaine", "Domaine principal", CHOICE, options=DOMAINS),
                Field("sous_specialite", "Sous-spécialité précise", max_length=200),
                # Plan d'integration (6 novembre 2026, §2.2 point 5) : domaines complementaires, pris en compte par le
                # matching (etudiants et problematiques suggeres a l'encadreur).
                Field(
                    "domaines_secondaires",
                    "Autres domaines d'expertise (facultatif)",
                    MULTI,
                    required=False,
                    options=SECONDARY_DOMAINS,
                    help="Cochez les autres domaines dans lesquels vous pouvez encadrer : ils servent à vous suggérer des étudiants "
                    "et des problématiques.",
                ),
            ),
        ),
        Section(
            "4",
            "4. Maîtrise de la méthodologie GCL et du Mémoire de Projet d'Entreprise",
            badge="Obligatoire",
            intro=(
                "Le Mémoire de Projet d'Entreprise n'est pas un mémoire académique classique : c'est une méthodologie propre au "
                "Programme GCL, qui combine la rigueur scientifique traditionnelle (revue de littérature, méthodologie, "
                "résultats) à des exigences entrepreneuriales inédites : plan d'affaires, alignement sur l'Indice de Valeur "
                "Partagée, grille de Coût Total d'Acquisition, trajectoire vers une commande ferme. Une expérience d'encadrement "
                "de mémoires classiques, même longue et reconnue, ne suffit pas à elle seule à garantir la maîtrise de cette "
                "méthodologie. Cette section évalue votre connaissance actuelle du dispositif GCL lui-même, indépendamment de "
                "votre expérience académique générale déclarée en section 5."
            ),
            notes=(
                Note(
                    "Pourquoi cette exigence",
                    "Le Mémoire de Projet d'Entreprise est une innovation méthodologique propre à GCL, sans équivalent dans le "
                    "système académique congolais existant. Aucun professeur, aussi expérimenté soit-il dans l'encadrement de "
                    "mémoires classiques, n'a été formé à cette méthodologie avant l'existence même du Programme. La formation GCL "
                    "n'est donc pas une remise en cause de la compétence académique du candidat : elle est la condition nécessaire "
                    "pour que cette compétence s'applique correctement à un objet nouveau.",
                ),
            ),
            fields=(
                Field(
                    "connaissance_gcl",
                    "Votre connaissance actuelle",
                    MATRIX,
                    row_header="Concept propre à la méthodologie GCL",
                    rows=(
                        Row(
                            "structure_10_sections",
                            "Structure en 10 sections du Mémoire de Projet d'Entreprise, au-delà de la revue de littérature et de "
                            "la méthodologie classiques",
                        ),
                        Row("ivp", "Indice de Valeur Partagée (IVP) et ses variables (S+F+R+E/CF)"),
                        Row("tco", "Grille TCO (Coût Total d'Acquisition) et son usage pour justifier la compétitivité d'une offre locale"),
                        Row(
                            "vpi_seg",
                            "Distinction entre le Score VPI/100 (national, INS/ARSP) et le Score d'Engagement GCL (SEG/100, interne)",
                        ),
                        Row("bases_legales", "Bases légales du dispositif (Lois n° 26/017, 26/018, 26/031)"),
                    ),
                    columns=(Column("niveau", "Votre connaissance actuelle", KNOWLEDGE_F),),
                ),
                Field(
                    "projet_entrepreneurial",
                    "Avez-vous déjà encadré ou participé à un projet à visée entrepreneuriale, distinct d'un mémoire purement "
                    "académique (incubateur, concours de plan d'affaires, accompagnement de startup, autre) ?",
                    CHOICE,
                    options=(YES_SPECIFY, NO),
                ),
                Field(
                    "formation",
                    "GCL organise une formation obligatoire de préparation à l'encadrement du Mémoire de Projet d'Entreprise, "
                    "préalable à toute validation définitive comme Encadreur GCL agréé, quel que soit le niveau de connaissance "
                    "déclaré ci-dessus. Acceptez-vous de suivre cette formation ?",
                    CHOICE,
                    options=(YES, NO, Option("DEJA_SUIVIE", "Déjà suivie (date)", precision=True)),
                ),
            ),
        ),
        Section(
            "5",
            "5. Expérience d'encadrement académique",
            badge="Obligatoire",
            fields=(
                Field(
                    "encadrements_realises",
                    "Nombre à ce jour",
                    TABLE,
                    row_header="Type de travaux encadrés",
                    rows=(
                        Row("licence", "Mémoires de Licence", NUMBER),
                        Row("master", "Mémoires de Master", NUMBER),
                        Row("doctorat", "Thèses de Doctorat (encadrement ou co-encadrement)", NUMBER),
                    ),
                ),
                Field(
                    "publications",
                    "Publications principales (revues, actes de conférence, ouvrages) : titre, année, support",
                    TEXTAREA,
                    max_length=5000,
                ),
            ),
        ),
        Section(
            "6",
            "6. Disponibilité et capacité d'encadrement",
            badge="Obligatoire",
            fields=(
                Field("charge_enseignement", "Charge d'enseignement actuelle (nombre de cours, volume horaire hebdomadaire)", max_length=300),
                Field(
                    "encadrements_en_cours",
                    "Nombre de mémoires, thèses ou autres encadrements académiques actuellement en cours, hors dispositif GCL",
                    NUMBER,
                    minimum=0,
                    maximum=500,
                ),
                Field(
                    "capacite_binomes",
                    "Nombre de binômes GCL que vous pouvez encadrer simultanément, de façon réaliste compte tenu de cette charge actuelle",
                    NUMBER,
                    minimum=0,
                    maximum=50,
                ),
                Field("temps_hebdomadaire", "Temps hebdomadaire estimé que vous pouvez consacrer à l'encadrement d'un binôme", max_length=200),
                Field(
                    "disponibilite_jalons",
                    "Confirmez-vous votre disponibilité pour les jalons requérant votre présence active, revue à mi-parcours (J3) "
                    "et soutenance devant le Jury Spécial (J5) ?",
                    CHOICE,
                    options=(YES, Option("OUI_RESERVE", "Oui, avec réserve (préciser)", precision=True), NO),
                ),
                Field(
                    "deja_encadre_gcl",
                    "Avez-vous déjà encadré un binôme dans le cadre du dispositif GCL par le passé ?",
                    CHOICE,
                    options=(YES, NO),
                ),
                Field(
                    "historique_gcl",
                    "Si oui, combien de fois, et quelle a été l'issue de chaque encadrement (mémoire soutenu, binôme abandonné, autre)",
                    TEXTAREA,
                    required=When("deja_encadre_gcl", ("OUI",)),
                    show_if=When("deja_encadre_gcl", ("OUI",)),
                    max_length=3000,
                ),
            ),
        ),
        Section(
            "7",
            "7. Lien avec un candidat déjà identifié",
            badge="Obligatoire si applicable",
            fields=(
                Field(
                    "mentionne_par_etudiant",
                    "Avez-vous déjà été mentionné(e) comme professeur référent pressenti par un étudiant-chercheur dans sa Fiche "
                    "d'Enregistrement (section 7.1) ?",
                    CHOICE,
                    options=(YES, NO),
                ),
                Field("etudiants_concernes", "Si oui, nom du ou des étudiants concernés", required=MENTIONED, show_if=MENTIONED, max_length=500),
                Field(
                    "accord_principe",
                    "Confirmez-vous votre accord de principe pour devenir l'encadreur scientifique référent de ce ou ces candidats ?",
                    CHOICE,
                    required=MENTIONED,
                    show_if=MENTIONED,
                    options=(YES, NO, Option("A_DISCUTER", "À discuter avec GCL")),
                ),
            ),
        ),
        Section(
            "8",
            "8. Compréhension du rôle dans le triple encadrement",
            badge="Obligatoire",
            intro=(
                "Le dispositif GCL repose sur un triple encadrement : l'encadreur scientifique (rigueur méthodologique et "
                "académique), le parrain institutionnel (ancrage terrain et réseau), et GCL lui-même (cohérence d'ensemble et "
                "finalité entrepreneuriale). Ces trois fonctions sont complémentaires et non hiérarchisées entre elles, sauf "
                "arbitrage final réservé à GCL en cas de désaccord."
            ),
            fields=(
                Field(
                    "role_manuel",
                    "Je confirme avoir pris connaissance du Manuel de l'Encadreur Scientifique et de la matrice de responsabilités du "
                    "triple encadrement (Manuel de la Méthodologie GCL, Chapitre 24).",
                    CHECKBOX,
                ),
                Field(
                    "role_perimetre",
                    "Je comprends que mon rôle porte sur la rigueur scientifique et méthodologique du mémoire (sections 3 à 6 du "
                    "plan-type), et non sur la viabilité commerciale du projet, qui relève du parrain institutionnel et de GCL.",
                    CHECKBOX,
                ),
                Field(
                    "role_indisponibilite",
                    "Je comprends qu'en cas d'indisponibilité prolongée ou imprévue de ma part en cours d'encadrement (maladie, "
                    "changement d'institution, autre), je m'engage à en informer GCL dans les meilleurs délais afin qu'un encadreur "
                    "de remplacement puisse être désigné, sans interruption préjudiciable au parcours du binôme.",
                    CHECKBOX,
                ),
            ),
        ),
        Section(
            "9",
            "9. Conflits d'intérêts et vigilance",
            badge="Obligatoire",
            notes=(
                Note(
                    "Pourquoi cette déclaration existe",
                    "Certains candidats admis à la Voie Recherche du dispositif GCL sont mineurs (Fiche d'Enregistrement "
                    "Étudiant-Chercheur, section 1). Un encadreur scientifique travaille en contact direct et prolongé avec son "
                    "binôme, sur 12 à 24 mois. Cette déclaration n'est pas une formalité : elle protège les étudiants encadrés et la "
                    "crédibilité de l'ensemble du dispositif.",
                ),
            ),
            fields=(
                Field(
                    "lien_parente",
                    "Avez-vous un lien de parenté avec un candidat que vous seriez amené(e) à encadrer ?",
                    CHOICE,
                    options=(YES_SPECIFY, NO),
                ),
                Field(
                    "interet_financier",
                    "Avez-vous, ou un membre de votre famille proche, un intérêt financier dans une entreprise ou une institution "
                    "susceptible d'être à l'origine d'un verrou que vous encadreriez ?",
                    CHOICE,
                    options=(YES_SPECIFY, NO),
                ),
                Field(
                    "honneur_sanctions",
                    "Je certifie sur l'honneur n'avoir fait l'objet d'aucune sanction disciplinaire, procédure en cours ou "
                    "condamnation liée à mon activité académique ou professionnelle, ni d'aucun signalement ou procédure liés à un "
                    "comportement inapproprié envers des étudiants ou des mineurs.",
                    CHECKBOX,
                ),
            ),
        ),
        Section(
            "10",
            "10. Coordonnées de versement des frais d'encadrement",
            # Base de remuneration non arbitree dans le corpus GCL : texte parametre par l'administration.
            notice_param="encadreur_remuneration",
            fields=payment_fields(),
        ),
    ),
    documents_title="11. Documents à joindre",
    documents=(
        DocumentSlot("cv_academique", "Curriculum vitae académique"),
        DocumentSlot("liste_publications", "Liste des publications principales"),
        DocumentSlot("attestation_affiliation", "Attestation d'affiliation institutionnelle ou preuve du poste occupé"),
        DocumentSlot("piece_identite", "Copie d'une pièce d'identité"),
        DocumentSlot(
            "attestation_formation",
            "Attestation de participation à la formation obligatoire des encadreurs GCL, si déjà suivie",
            required=When("formation", ("DEJA_SUIVIE",)),
        ),
    ),
    declarations_title="12. Déclaration et engagement",
    declarations=(
        Declaration("decl_devise", f"J'accepte la devise {DEVISE} et le principe de transparence du Programme GCL."),
        Declaration(
            "decl_honneur",
            "Je certifie sur l'honneur l'exactitude des informations fournies dans la présente fiche, notamment mon expérience "
            "d'encadrement déclarée en section 4.",
        ),
        Declaration(
            "decl_verification",
            "J'autorise GCL à vérifier les informations fournies dans ce dossier, y compris auprès de mon institution d'affiliation.",
        ),
        Declaration(
            "decl_donnees",
            "J'autorise GCL à traiter mes données personnelles aux fins décrites dans l'encadré de confidentialité en tête de document.",
        ),
        Declaration(
            "decl_formation",
            "Je confirme mon engagement à suivre la formation obligatoire des encadreurs GCL avant toute validation définitive "
            "comme Encadreur GCL agréé, si je ne l'ai pas déjà suivie.",
        ),
    ),
    signature_label="Nom et signature",
    review_fields=(
        Field("domaine_confirme", "Domaine confirmé", required=False, max_length=200),
        Field(
            "formation_gcl",
            "Formation GCL",
            CHOICE,
            required=False,
            options=(
                Option("PROGRAMMEE", "Programmée"),
                Option("COMPLETEE", "Complétée"),
                Option("DISPENSE", "Dispense accordée (motif)", precision=True),
            ),
        ),
        Field(
            "statut_encadreur",
            "Statut",
            CHOICE,
            required=False,
            options=(
                Option("AGREE", "Encadreur GCL agréé"),
                Option("EN_FORMATION", "Encadreur en formation, non agréé pour un binôme actif"),
            ),
        ),
        Field(
            "historique_verifie",
            "Historique GCL vérifié",
            CHOICE,
            required=False,
            options=(YES, NO, Option("SANS_OBJET", "Sans objet (première candidature)")),
        ),
        Field("binomes_affectes", "Nombre de binômes affectés à ce jour", NUMBER, required=False, minimum=0, maximum=50),
        Field("capacite_residuelle", "Capacité résiduelle compte tenu de la charge déclarée (section 6)", required=False, max_length=200),
        Field("conflit_bloquant", "Conflit d'intérêts jugé bloquant", CHOICE, required=False, options=(YES, NO)),
        Field(
            "vigilance_mineurs",
            "Vigilance mineurs",
            CHOICE,
            required=False,
            options=(Option("AUCUNE_RESERVE", "Aucune réserve"), Option("A_CLARIFIER", "Point à clarifier avant validation")),
        ),
    ),
)
