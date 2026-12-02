"""FE-GCL-LABORATOIRE-2026 : laboratoire ou centre de recherche (role RESEARCH_CENTER, `research.ResearchCenter`)."""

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
    payment_fields,
)

RISK = When("produits_risque", ("OUI",))
COMPENSATION = When("compensation", ("OUI",))

DEFINITION = FicheDefinition(
    kind="LABORATOIRE",
    slug="laboratoire",
    form_code="FE-GCL-LABORATOIRE-2026",
    version="2026.10",
    reference_prefix="FE-LAB",
    title="Fiche d'enregistrement laboratoire ou centre de recherche",
    subtitle="Triade d'Innovation, Structure d'accueil de la recherche : Programme Génération Contenu Local (GCL)",
    confidentiality=(
        "Les informations fournies dans cette fiche sont traitées de façon confidentielle par GCL et utilisées exclusivement "
        "pour l'examen de la candidature de la structure et l'affectation des binômes de la Triade d'Innovation."
    ),
    roles=("RESEARCH_CENTER",),
    source_options=(
        Option("RECOMMANDATION_ENCADREUR", "Recommandation d'un encadreur scientifique déjà enregistré"),
        Option("SPONTANEE", "Candidature institutionnelle spontanée"),
        Option("SOLLICITATION_GCL", "Sollicitation directe par GCL"),
        OTHER,
    ),
    has_application_type=True,
    display_name_field="nom_structure",
    domain_field="domaine",
    sections=(
        Section(
            "1",
            "1. Identification de la structure",
            badge="Obligatoire",
            fields=(
                Field("nom_structure", "Nom du laboratoire ou centre de recherche", max_length=200, source="center.name"),
                Field(
                    "rattachement",
                    "Université ou institution de rattachement",
                    CHOICE,
                    options=(*UNIVERSITIES, Option("INDEPENDANTE", "Structure indépendante"), OTHER),
                ),
                Field("faculte", "Faculté ou département de rattachement, le cas échéant", required=False, max_length=200),
                Field("adresse", "Adresse complète du site", TEXTAREA, max_length=255, source="center.address"),
                Field("annee_creation", "Année de création de la structure", NUMBER, minimum=1900, maximum=2100, source="center.founded_year"),
            ),
        ),
        Section(
            "2",
            "2. Direction et point de contact",
            badge="Obligatoire",
            fields=(
                Field("directeur", "Nom et fonction du directeur ou responsable de la structure", max_length=200),
                Field(
                    "point_contact",
                    "Nom et fonction du point de contact opérationnel pour GCL, si différent",
                    required=False,
                    max_length=200,
                ),
                Field("telephone", "Téléphone", "phone", placeholder="+243 8xx xxx xxx"),
                Field("email", "E-mail", "email", source="center.contact_email"),
            ),
        ),
        Section(
            "3",
            "3. Domaine de recherche",
            badge="Obligatoire",
            fields=(
                Field("domaine", "Domaine principal", CHOICE, options=DOMAINS),
                Field("axes", "Axes ou thématiques de recherche précis couverts par la structure", TEXTAREA, max_length=3000),
                # Module Sujets, Lot 2a (GCL-SPEC-DASH-2026-01 §4.3, « domaines déclarés ») : domaines complementaires,
                # facultatifs, ajoutes en fin de section (aucune fiche existante invalidee).
                Field(
                    "domaines_secondaires",
                    "Autres domaines de recherche couverts (facultatif)",
                    MULTI,
                    required=False,
                    options=SECONDARY_DOMAINS,
                    help="Cochez les autres domaines dans lesquels votre structure peut porter ou accueillir des travaux : "
                    "ils servent à vous proposer les sujets de recherche correspondants.",
                ),
            ),
        ),
        Section(
            "4",
            "4. Maîtrise de la méthodologie GCL",
            badge="Obligatoire",
            intro=(
                "L'accueil d'un binôme de la Triade d'Innovation diffère de l'accueil d'un étudiant dans le cadre d'un mémoire "
                "académique classique : les travaux menés visent une trajectoire entrepreneuriale (plan d'affaires, alignement IVP, "
                "commande ferme), non une production académique isolée. Cette section évalue la connaissance actuelle de la "
                "structure sur ce point, indépendamment de sa réputation scientifique."
            ),
            fields=(
                Field(
                    "connaissance_gcl",
                    "Connaissance actuelle de la structure",
                    MATRIX,
                    row_header="Concept propre à la méthodologie GCL",
                    rows=(
                        Row(
                            "finalite",
                            "Finalité entrepreneuriale du Mémoire de Projet d'Entreprise (au-delà de la production scientifique classique)",
                        ),
                        Row(
                            "triple_encadrement",
                            "Triple encadrement (encadreur scientifique, parrain institutionnel, GCL) et rôle du laboratoire dans ce dispositif",
                        ),
                        Row("jalons", "Jalons du parcours (J0 à J6) et calendrier associé"),
                    ),
                    columns=(Column("niveau", "Connaissance actuelle de la structure", KNOWLEDGE_F),),
                ),
                Field(
                    "projet_incubation",
                    "La structure a-t-elle déjà accueilli un projet à visée entrepreneuriale ou d'incubation, distinct d'un "
                    "encadrement académique classique ?",
                    CHOICE,
                    options=(YES_SPECIFY, NO),
                ),
            ),
        ),
        Section(
            "5",
            "5. Capacité d'accueil",
            badge="Obligatoire",
            fields=(
                Field(
                    "capacite_binomes",
                    "Nombre de binômes GCL pouvant être accueillis simultanément, de façon réaliste",
                    NUMBER,
                    minimum=0,
                    maximum=100,
                ),
                Field(
                    "projets_en_cours",
                    "Nombre de projets ou travaux actuellement en cours dans la structure, hors dispositif GCL",
                    NUMBER,
                    minimum=0,
                    maximum=1000,
                ),
                Field(
                    "amplitude_horaire",
                    "Amplitude horaire d'accès habituelle",
                    CHOICE,
                    options=(
                        Option("HEURES_OUVREES", "Heures ouvrées uniquement"),
                        Option("ACCES_ELARGI", "Accès élargi (soir, week-end) possible sur demande"),
                        Option("ACCES_CONTINU", "Accès continu"),
                    ),
                ),
                Field("deja_accueilli", "La structure a-t-elle déjà accueilli un binôme GCL par le passé ?", CHOICE, options=(YES, NO)),
                Field(
                    "historique_accueil",
                    "Si oui, combien de fois, et quelle a été l'issue de chaque accueil (mémoire soutenu, projet interrompu, autre)",
                    TEXTAREA,
                    required=When("deja_accueilli", ("OUI",)),
                    show_if=When("deja_accueilli", ("OUI",)),
                    max_length=3000,
                ),
            ),
        ),
        Section(
            "6",
            "6. Infrastructure et équipements",
            badge="Obligatoire",
            fields=(
                Field(
                    "equipements",
                    "Principaux équipements disponibles et pertinents pour les travaux de la Triade d'Innovation",
                    TEXTAREA,
                    max_length=5000,
                ),
                Field(
                    "etat_equipements",
                    "État général des équipements",
                    CHOICE,
                    options=(
                        Option("BON", "Bon état, opérationnels"),
                        Option("MIXTE", "État mixte (préciser)", precision=True),
                        Option("MISE_A_NIVEAU", "Besoins de mise à niveau identifiés"),
                    ),
                ),
                Field(
                    "internet",
                    "Connexion internet disponible sur site",
                    CHOICE,
                    options=(Option("STABLE", "Oui, stable"), Option("INSTABLE", "Oui, instable"), NO),
                ),
                Field(
                    "electricite",
                    "Alimentation électrique",
                    CHOICE,
                    options=(
                        Option("STABLE", "Stable"),
                        Option("COUPURES_SECOURS", "Coupures fréquentes, avec solution de secours (groupe électrogène, autre)"),
                        Option("COUPURES_SANS_SECOURS", "Coupures fréquentes, sans solution de secours"),
                    ),
                ),
            ),
        ),
        Section(
            "7",
            "7. Sécurité, hygiène et conformité environnementale",
            badge="Obligatoire",
            fields=(
                Field(
                    "produits_risque",
                    "La structure manipule-t-elle des produits chimiques, biologiques ou tout autre matériau à risque ?",
                    CHOICE,
                    options=(YES, NO),
                ),
                Field(
                    "protocoles",
                    "Si oui, des protocoles de sécurité écrits sont-ils en vigueur ?",
                    CHOICE,
                    required=RISK,
                    show_if=RISK,
                    options=(
                        Option("FORMALISES", "Oui, formalisés et affichés"),
                        Option("INFORMELS", "Oui, mais informels"),
                        NO,
                    ),
                ),
                Field(
                    "epi",
                    "Équipements de protection individuelle disponibles pour les étudiants accueillis",
                    CHOICE,
                    options=(Option("SUFFISANT", "Oui, en nombre suffisant"), Option("PARTIEL", "Partiellement"), NO),
                ),
                Field(
                    "assurance_rc",
                    "La structure dispose-t-elle d'une assurance responsabilité civile couvrant les accidents éventuels des "
                    "personnes accueillies ?",
                    CHOICE,
                    options=(YES, NO, Option("A_VERIFIER", "À vérifier")),
                ),
            ),
        ),
        Section(
            "8",
            "8. Vigilance et sauvegarde",
            badge="Obligatoire",
            notes=(
                Note(
                    "Pourquoi cette déclaration existe",
                    "Certains candidats admis à la Voie Recherche du dispositif GCL sont mineurs (Fiche d'Enregistrement "
                    "Étudiant-Chercheur, section 1). Une structure d'accueil reçoit ces candidats sur son site, parfois en dehors des "
                    "heures habituelles d'encadrement académique. Cette déclaration protège les étudiants accueillis et la "
                    "crédibilité de l'ensemble du dispositif.",
                ),
            ),
            fields=(
                Field(
                    "honneur_vigilance",
                    "Le responsable de la structure certifie sur l'honneur qu'aucun signalement ou procédure liés à un comportement "
                    "inapproprié envers des étudiants ou des mineurs n'a été porté à sa connaissance concernant le personnel de la "
                    "structure.",
                    CHECKBOX,
                ),
            ),
        ),
        Section(
            "9",
            "9. Conflits d'intérêts institutionnels",
            badge="Obligatoire",
            fields=(
                Field(
                    "accord_entreprise",
                    "La structure a-t-elle un accord d'exclusivité, de financement ou de partenariat avec une entreprise susceptible "
                    "d'être à l'origine d'un verrou GCL ?",
                    CHOICE,
                    options=(YES_SPECIFY, NO),
                ),
                Field(
                    "restrictions_resultats",
                    "Si oui, cet accord impose-t-il des restrictions sur la diffusion ou la propriété des résultats de recherche "
                    "menés dans la structure",
                    TEXTAREA,
                    required=When("accord_entreprise", ("OUI",)),
                    show_if=When("accord_entreprise", ("OUI",)),
                    max_length=3000,
                ),
            ),
        ),
        Section(
            "10",
            "10. Coordonnées de versement",
            # Base de compensation des structures d'accueil non arbitree : texte parametre par l'administration.
            notice_param="laboratoire_compensation",
            fields=(
                Field(
                    "compensation",
                    "La structure sollicite-t-elle une compensation pour la mise à disposition de ses locaux ou équipements (frais "
                    "d'utilisation, maintenance) ?",
                    CHOICE,
                    required=False,
                    options=(YES, Option("NON", "Non, mise à disposition gracieuse")),
                ),
                *payment_fields(
                    holder=False,
                    show_if=COMPENSATION,
                    mode_label="Si oui, mode de versement souhaité",
                    mode_options=(Option("BANQUE_INSTITUTIONNEL", "Compte bancaire institutionnel"), OTHER),
                    number_label="Numéro de compte",
                    bank_label="Nom de la banque",
                ),
            ),
        ),
    ),
    documents_title="11. Documents à joindre",
    documents=(
        DocumentSlot("accreditation", "Attestation d'accréditation institutionnelle ou statuts de la structure"),
        DocumentSlot("inventaire_equipements", "Inventaire des équipements disponibles"),
        DocumentSlot("attestation_responsable", "Attestation de fonction du responsable désigné en section 2"),
        DocumentSlot("assurance_rc", "Copie de l'attestation d'assurance responsabilité civile, si disponible", required=False),
        DocumentSlot(
            "protocoles_securite",
            "Protocoles de sécurité écrits, si la structure manipule des produits à risque (section 7)",
            required=When("protocoles", ("FORMALISES",)),
        ),
        DocumentSlot("cachet", "Cachet de la structure", required=False),
    ),
    declarations_title="12. Déclaration et engagement",
    declarations=(
        Declaration("decl_devise", f"La structure accepte la devise {DEVISE} et le principe de transparence du Programme GCL."),
        Declaration(
            "decl_honneur",
            "Le responsable certifie sur l'honneur l'exactitude des informations fournies dans la présente fiche, notamment "
            "concernant les équipements et la sécurité (sections 6 et 7).",
        ),
        Declaration(
            "decl_verification",
            "Le responsable autorise GCL à vérifier les informations fournies, y compris par une visite du site si nécessaire.",
        ),
        Declaration(
            "decl_donnees",
            "Le responsable autorise GCL à traiter les données fournies aux fins décrites dans l'encadré de confidentialité en "
            "tête de document.",
        ),
    ),
    signature_label="Nom et signature du responsable",
    review_fields=(
        Field("domaine_confirme", "Domaine confirmé", required=False, max_length=200),
        Field(
            "visite_site",
            "Visite de site",
            CHOICE,
            required=False,
            options=(
                Option("REQUISE", "Requise"),
                Option("FAVORABLE", "Effectuée, favorable"),
                Option("RESERVES", "Effectuée, réserves (préciser)", precision=True),
            ),
        ),
        Field("historique_verifie", "Historique GCL vérifié", CHOICE, required=False, options=(YES, NO, Option("SANS_OBJET", "Sans objet"))),
        Field("capacite_confirmee", "Capacité d'accueil confirmée (binômes)", NUMBER, required=False, minimum=0, maximum=100),
        Field(
            "conformite_securite",
            "Conformité sécurité jugée",
            CHOICE,
            required=False,
            options=(
                Option("SATISFAISANTE", "Satisfaisante"),
                Option("A_AMELIORER", "À améliorer avant accueil"),
                Option("BLOQUANTE", "Bloquante"),
            ),
        ),
        Field("conflit_bloquant", "Conflit d'intérêts jugé bloquant", CHOICE, required=False, options=(YES, NO)),
    ),
)
