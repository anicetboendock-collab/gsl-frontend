"""
FE-GCL-ETUDIANT-2026 : fiche commune « Étudiants & Chercheurs » et « Chercheurs indépendants »
(note NS-GCL-PORTAIL-ACCUEIL-2026, section 4). Le statut (section 1) est celui du compte :
STUDENT (étudiant inscrit, parcours KYU) ou RESEARCHER (chercheur indépendant, sans KYU).
Pour un étudiant au dossier KYU validé, l'identité et le parcours déjà vérifiés par le KYU sont
repris du dossier (sources `kyu.*`), jamais ressaisis ni copiés dans la fiche.
"""

from registration.definitions.base import (
    CHECKBOX,
    CHOICE,
    DATE,
    DEVISE,
    DOMAINS,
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

# Module Sujets, Lot 2a : niveaux d'etudes du referentiel des sujets (module sans dependance de modele).
from sujets.referentiels import NIVEAUX_ETUDES  # noqa: E402

STUDENT, INDEPENDENT = "ETUDIANT", "INDEPENDANT"
MINOR = When("majorite", ("MINEUR",))
ADULT = When("majorite", ("MAJEUR",))
MASTER_OR_PHD = When("statut_academique", ("MASTER", "DOCTORAT"))
NO_SUBJECT = When("sans_sujet", (True,), negate=True)

LEVEL = (Option("MAITRISE", "Maîtrisé"), Option("PARTIEL", "Partiel"), Option("ABSENT", "Absent"))
COVERED = (Option("OUI", "Oui"), Option("NON", "Non"), Option("SANS_OBJET", "Sans objet"))
SELF_EVAL = (Option("MAITRISE", "Maîtrisé"), Option("PARTIEL", "Partiel"), Option("A_DEVELOPPER", "À développer"))

JALONS = (
    Option("J0", "J0 (appel publié)"),
    Option("J1", "J1 (dépôt du sujet)"),
    Option("J2", "J2 (cadrage validé)"),
    Option("J3", "J3 (revue mi-parcours)"),
    Option("J4", "J4 (mémoire déposé)"),
    Option("J5", "J5 (soutenance)"),
    Option("J6", "J6 (décision rendue)"),
)


def _check_status_consistency(answers: dict, context: dict) -> list[tuple[str, str]]:
    """Section 2 : l'inscription universitaire active distingue les deux statuts de la section 1."""
    statut = context.get("statut_academique")
    if not statut:
        return []
    if context.get("candidate_status") == INDEPENDENT and statut in ("LICENCE", "MASTER", "DOCTORAT"):
        return [("statut_academique", "Un chercheur indépendant n'a pas d'inscription universitaire active : « Diplômé(e), non réinscrit(e) ».")]
    if context.get("candidate_status") == STUDENT and statut == "DIPLOME":
        return [("statut_academique", "Un étudiant est actuellement inscrit : précisez son niveau d'inscription.")]
    return []


def _check_publications(answers: dict, context: dict) -> list[tuple[str, str]]:
    """2.1 : publications principales, ou case « Aucune publication à ce jour » (Master et Doctorat)."""
    if context.get("statut_academique") not in ("MASTER", "DOCTORAT"):
        return []
    if (answers.get("publications") or "").strip() or "AUCUNE" in (answers.get("publications_etat") or []):
        return []
    return [("publications", "Publications principales, ou cochez « Aucune publication à ce jour »")]


def _check_age(answers: dict, context: dict) -> list[tuple[str, str]]:
    """Section 1 : la déclaration de majorité doit concorder avec la date de naissance."""
    from datetime import date

    birth, majority = context.get("date_naissance"), answers.get("majorite")
    if not birth or not majority:
        return []
    try:
        born = date.fromisoformat(str(birth)[:10])
    except ValueError:
        return []
    today = context.get("today") or date.today()
    age = today.year - born.year - ((today.month, today.day) < (born.month, born.day))
    if majority == "MAJEUR" and age < 18:
        return [("majorite", "D'après votre date de naissance, vous êtes mineur(e) : une recommandation parentale est requise")]
    if majority == "MINEUR" and age >= 18:
        return [("majorite", "D'après votre date de naissance, vous êtes majeur(e)")]
    return []


DEFINITION = FicheDefinition(
    kind="ETUDIANT",
    slug="etudiant",
    form_code="FE-GCL-ETUDIANT-2026",
    version="2026.10",
    reference_prefix="FE-ETU",
    title="Fiche d'enregistrement étudiant-chercheur ou chercheur indépendant",
    subtitle="Voie Recherche, Triade d'Innovation : Programme Génération Contenu Local (GCL)",
    confidentiality=(
        "Les informations fournies dans cette fiche sont traitées de façon confidentielle par GCL et utilisées exclusivement "
        "pour l'examen de votre candidature, la constitution de binômes et le suivi de votre parcours dans la Triade d'Innovation."
    ),
    roles=("STUDENT", "RESEARCHER"),
    source_options=(
        Option("ATELIER_VERROUS", "Atelier de Dépôt de Verrous"),
        Option("PORTAIL", "Portail en ligne"),
        Option("RECOMMANDATION_UNIVERSITAIRE", "Recommandation d'un partenaire universitaire"),
        OTHER,
    ),
    has_application_type=True,
    display_name_field="nom_prenom",
    domain_field="domaine",
    sections=(
        Section(
            "1",
            "1. Identification personnelle",
            badge="Obligatoire",
            notes=(
                Note(
                    "Ce qui change selon votre statut",
                    "Le parcours et les exigences de cette fiche sont identiques pour les deux statuts : même processus de "
                    "candidature, même présentation de sujet, mêmes recommandations requises. Un chercheur indépendant bénéficie, "
                    "comme un étudiant, de l'accompagnement de la Triade d'Innovation pour créer ou structurer son entreprise. "
                    "Seule la section 2 (parcours académique) s'adapte à l'absence d'inscription universitaire active.",
                ),
            ),
            fields=(
                Field(
                    "statut_candidat",
                    "Statut du candidat",
                    CHOICE,
                    source="fiche.candidate_status",
                    options=(
                        Option(STUDENT, "Étudiant actuellement inscrit dans une université partenaire"),
                        Option(INDEPENDENT, "Chercheur indépendant, sans affiliation universitaire active au moment de la candidature"),
                    ),
                    help="Statut de votre compte (étudiant ou chercheur indépendant).",
                ),
                full_name_field(),
                Field("date_naissance", "Date de naissance", DATE, source="kyu.birth_date"),
                Field(
                    "majorite",
                    "Majorité",
                    CHOICE,
                    options=(
                        Option("MAJEUR", "Je certifie être majeur(e) à la date de dépôt de cette candidature"),
                        Option(
                            "MINEUR",
                            "Je suis mineur(e) : une lettre de recommandation parentale ou du tuteur légal est requise (section 7.3)",
                        ),
                    ),
                ),
                Field("genre", "Genre", CHOICE, options=(Option("FEMME", "Femme"), Option("HOMME", "Homme")), source="kyu.sex"),
                Field("nationalite", "Nationalité", max_length=100, source="kyu.nationality"),
                Field(
                    "eligibilite",
                    "Je certifie être de nationalité congolaise ou résider légalement en RDC, condition d'éligibilité à la Voie "
                    "Recherche du dispositif GCL",
                    CHECKBOX,
                ),
                Field("numero_piece", "Numéro de carte d'étudiant ou d'identité", max_length=60, source="kyu.student_number"),
                phone_field("kyu.phone"),
                email_field(),
                Field("adresse", "Adresse actuelle (ville, commune)", max_length=255, source="kyu.address"),
                Field("contact_urgence", "Contact d'urgence : nom, lien de parenté, téléphone", max_length=300),
                Field(
                    "mobilite",
                    "Mobilité : pouvez-vous vous déplacer à Kinshasa ou en province pour la phase d'immersion (bootcamp) ?",
                    CHOICE,
                    options=(
                        Option("SANS_CONTRAINTE", "Oui, sans contrainte"),
                        Option("AVEC_CONTRAINTES", "Oui, avec certaines contraintes à préciser", precision=True),
                        Option("DIFFICILEMENT", "Difficilement"),
                    ),
                ),
            ),
        ),
        Section(
            "2",
            "2. Parcours académique",
            badge="Obligatoire",
            intro=(
                "Pour un étudiant actuellement inscrit : université et faculté d'inscription active. Pour un chercheur "
                "indépendant : dernière institution fréquentée et diplôme le plus élevé obtenu."
            ),
            fields=(
                Field(
                    "universite",
                    "Université d'origine ou dernière institution fréquentée",
                    CHOICE,
                    options=(*UNIVERSITIES, OTHER, Option("SANS_OBJET", "Sans objet, préciser le parcours", precision=True)),
                    source="kyu.university",
                ),
                Field("faculte", "Faculté / département", max_length=200, source="kyu.faculty"),
                Field(
                    "statut_academique",
                    "Statut académique actuel",
                    CHOICE,
                    options=(
                        Option("LICENCE", "Inscrit(e) en Licence"),
                        Option("MASTER", "Inscrit(e) en Master"),
                        Option("DOCTORAT", "Inscrit(e) en Doctorat"),
                        Option(
                            "DIPLOME",
                            "Diplômé(e), non réinscrit(e) (préciser le dernier diplôme et l'année)",
                            precision=True,
                        ),
                    ),
                    source="kyu.level",
                ),
                Field("filiere", "Filière ou spécialité précise", max_length=200),
                Field("moyenne", "Moyenne générale ou mention obtenue au dernier diplôme (si disponible)", required=False, max_length=120),
                # Module Sujets, Lot 2a (decision Q6 du 8 novembre 2026) : niveau precis, facultatif, pour le routage des
                # sujets (130 sujets exigent le master 2). Ajout en fin de section : aucune fiche existante invalidee.
                Field(
                    "niveau_etudes_precis",
                    "Niveau d'études précis (facultatif)",
                    CHOICE,
                    required=False,
                    options=tuple(Option(code, NIVEAUX_ETUDES[code]) for code in ("LICENCE", "M1", "M2", "ING5", "DOCTORANT", "POSTDOC")),
                    help="Sert à vous proposer les sujets de recherche ouverts à votre niveau (master 1, master 2, ingénieur, doctorat).",
                ),
            ),
        ),
        Section(
            "2.1",
            "2.1 Travaux de recherche antérieurs",
            level=2,
            badge="Obligatoire pour Master, Doctorat et Post-doctorat",
            intro=(
                "Cette sous-section permet à GCL d'apprécier votre profil de recherche déjà constitué, particulièrement "
                "déterminant pour l'orientation des candidats de niveau Master, Doctorat ou Post-doctorat."
            ),
            fields=(
                Field("memoire_master", "Sujet du mémoire de Master, si soutenu ou en cours", TEXTAREA, required=MASTER_OR_PHD, max_length=2000),
                Field(
                    "these_doctorale",
                    "Sujet de thèse doctorale, si soutenue ou en cours (candidats Doctorat / Post-doctorat)",
                    TEXTAREA,
                    required=When("statut_academique", ("DOCTORAT",)),
                    max_length=2000,
                ),
                Field("postdoc", "Thématique(s) de recherche post-doctorale, le cas échéant", TEXTAREA, required=False, max_length=2000),
                Field(
                    "publications",
                    "Publications principales (revues, actes de conférence, ouvrages) : titre, année, support",
                    TEXTAREA,
                    required=False,
                    max_length=5000,
                ),
                Field(
                    "publications_etat",
                    "Publications",
                    MULTI,
                    required=False,
                    options=(
                        Option("AUCUNE", "Aucune publication à ce jour"),
                        Option("EN_COURS", "Publications en cours de soumission ou d'évaluation"),
                    ),
                ),
            ),
        ),
        Section(
            "3",
            "3. Filière et positionnement dans le dispositif",
            badge="Obligatoire",
            notes=(
                Note(
                    "Pourquoi ce champ compte",
                    "Chaque binôme de la Triade d'Innovation associe deux filières complémentaires (Manuel de la Méthodologie "
                    "GCL, 15.4). Ce champ détermine avec quel profil vous serez orienté pour former un binôme.",
                ),
            ),
            fields=(
                Field("domaine", "Domaine de compétence principal", CHOICE, options=DOMAINS),
                # Plan d'integration (6 novembre 2026, §2.2 point 5) : domaines complementaires, pris en compte par le
                # matching avec les professeurs referents, les problematiques et les guichets.
                Field(
                    "domaines_secondaires",
                    "Autres domaines de compétence (facultatif)",
                    MULTI,
                    required=False,
                    options=SECONDARY_DOMAINS,
                    help="Énergie, environnement, agriculture, technologie... Cochez les domaines dans lesquels vous pouvez aussi travailler : "
                    "ils servent à vous proposer un professeur référent, des problématiques et des guichets.",
                ),
            ),
        ),
        Section(
            "4",
            "4. Binôme",
            badge="Obligatoire, selon situation",
            fields=(
                Field(
                    "binome_situation",
                    "Situation actuelle",
                    CHOICE,
                    options=(
                        Option("RECHERCHE", "Je recherche un binôme"),
                        Option("IDENTIFIE", "J'ai déjà identifié un partenaire"),
                        Option("CONSTITUE", "Mon binôme est déjà constitué"),
                    ),
                ),
                Field(
                    "binome_partenaire",
                    "Si un partenaire est déjà identifié ou le binôme déjà constitué, nom et filière du partenaire",
                    required=When("binome_situation", ("IDENTIFIE", "CONSTITUE")),
                    show_if=When("binome_situation", ("IDENTIFIE", "CONSTITUE")),
                    max_length=300,
                ),
                Field(
                    "binome_filiere_recherchee",
                    "Filière complémentaire recherchée, si vous êtes en recherche de binôme",
                    required=When("binome_situation", ("RECHERCHE",)),
                    show_if=When("binome_situation", ("RECHERCHE",)),
                    max_length=200,
                ),
            ),
        ),
        Section(
            "5",
            "5. Sujet et rattachement sectoriel",
            badge="Obligatoire si sujet déjà identifié",
            fields=(
                Field(
                    "sujet",
                    "Sujet de recherche envisagé, ou verrou auquel vous souhaitez répondre",
                    TEXTAREA,
                    required=NO_SUBJECT,
                    max_length=3000,
                ),
                Field(
                    "secteur",
                    "Secteur du besoin",
                    CHOICE,
                    required=NO_SUBJECT,
                    options=(
                        Option("MINES", "Mines"),
                        Option("AGRICULTURE", "Agriculture"),
                        Option("CONSTRUCTION", "Construction"),
                        Option("SANTE", "Santé"),
                        Option("NUMERIQUE", "Numérique"),
                        OTHER,
                    ),
                ),
                Field(
                    "reference_verrou", "Référence du verrou déposé, si connue (cf. Fiche de Dépôt de Verrou)", required=False, max_length=100
                ),
                Field(
                    "sans_sujet",
                    "Aucun sujet identifié à ce stade, je souhaite être orienté(e) par GCL vers un verrou disponible",
                    CHECKBOX,
                    required=False,
                ),
                Field(
                    "interet_financier",
                    "Vous-même ou un membre de votre famille proche avez-vous un intérêt financier (emploi, actionnariat, contrat) "
                    "dans l'entreprise ou l'institution à l'origine du verrou visé ?",
                    CHOICE,
                    required=NO_SUBJECT,
                    options=(Option("OUI", "Oui, préciser", precision=True), NO),
                ),
            ),
        ),
        Section(
            "6",
            "6. Intention entrepreneuriale",
            badge="Obligatoire",
            intro=(
                "Le Mémoire de Projet d'Entreprise n'est pas un exercice académique classique : il est conçu comme le premier "
                "acte d'une entreprise congolaise, non comme une fin en soi (Manuel de la Méthodologie GCL, Chapitre 2). Cette "
                "section est volontairement la plus exigeante de la présente fiche. Elle ne mesure pas votre compétence "
                "académique (déjà couverte en section 2) mais votre préparation réelle à devenir entrepreneur, avec la même "
                "rigueur que celle demandée aux MPME déjà en activité du dispositif GCL. Une réponse honnête et incomplète sur "
                "certains points vaut mieux qu'une réponse de complaisance : GCL calibre son accompagnement sur votre situation "
                "réelle, pas sur une candidature idéalisée."
            ),
        ),
        Section(
            "6.1",
            "6.1 Motivation et vision entrepreneuriale",
            level=2,
            fields=(
                Field(
                    "motivation",
                    "Pourquoi souhaitez-vous transformer ce projet de recherche en entreprise, plutôt que de vous limiter à un "
                    "mémoire académique classique",
                    TEXTAREA,
                    max_length=4000,
                ),
                Field(
                    "vision",
                    "Décrivez votre vision de la future MPME à horizon trois ans : quel produit ou service, quelle taille d'équipe, "
                    "quel positionnement sur son marché",
                    TEXTAREA,
                    max_length=4000,
                ),
                Field(
                    "chiffre_affaires_durable",
                    "Au-delà de la première commande ferme, comment envisagez-vous que la MPME génère durablement du chiffre "
                    "d'affaires (nouveaux clients, diversification, exportation sous-régionale, autre)",
                    TEXTAREA,
                    max_length=4000,
                ),
            ),
        ),
        Section(
            "6.2",
            "6.2 Connaissance du marché visé",
            level=2,
            fields=(
                Field(
                    "client_pressenti",
                    "Client ou donneur d'ordres pressenti pour la première commande, même non encore contractualisé",
                    TEXTAREA,
                    max_length=2000,
                ),
                Field(
                    "offre_existante",
                    "Une offre locale ou importée existe-t-elle déjà sur ce segment de marché ?",
                    CHOICE,
                    options=(
                        Option("OUI", "Oui, laquelle", precision=True),
                        Option("NON", "Non, à votre connaissance"),
                        Option("NSP", "Je ne sais pas encore"),
                    ),
                ),
                Field(
                    "avantage_competitif",
                    "Quel avantage compétitif votre future MPME aurait-elle par rapport à cette offre existante (coût, délai, "
                    "qualité, proximité, autre)",
                    TEXTAREA,
                    max_length=3000,
                ),
            ),
        ),
        Section(
            "6.3",
            "6.3 Répartition des rôles et compétences au sein du binôme",
            level=2,
            fields=(
                Field(
                    "role_pme",
                    "Rôle envisagé dans la future MPME",
                    CHOICE,
                    options=(
                        Option("DIRIGEANT_GENERAL", "Dirigeant général"),
                        Option("DIRIGEANT_TECHNIQUE", "Dirigeant technique"),
                        Option("ASSOCIE", "Associé, rôle à définir avec le binôme"),
                        Option("NSP", "Je ne sais pas encore"),
                    ),
                ),
                Field(
                    "competences",
                    "Compétences entrepreneuriales",
                    MATRIX,
                    row_header="Compétence entrepreneuriale",
                    rows=(
                        Row("gestion_financiere", "Gestion financière et comptable"),
                        Row("negociation", "Négociation commerciale"),
                        Row("production", "Gestion de production ou d'opérations"),
                        Row("reglementaire", "Connaissance réglementaire (Lois n° 26/017 et 26/018)"),
                        Row("communication", "Communication et représentation externe"),
                    ),
                    columns=(
                        Column("niveau", "Niveau de maîtrise (vous-même)", LEVEL),
                        Column("binome", "Couverte par le binôme ?", COVERED),
                    ),
                ),
                Field(
                    "experience_entrepreneuriale",
                    "Avez-vous déjà une expérience entrepreneuriale, même informelle (petit commerce, activité indépendante, "
                    "projet associatif) ? Si oui, précisez laquelle et ce qu'elle vous a appris.",
                    TEXTAREA,
                    max_length=3000,
                ),
            ),
        ),
        Section(
            "6.4",
            "6.4 Auto-évaluation face aux exigences d'un projet industriel",
            level=2,
            intro=(
                "Cette grille reflète les exigences habituelles d'un cahier des charges de grande entreprise (cf. Fiche "
                "d'Enregistrement MPME, section 5). Elle vous permet de vous situer honnêtement, sans que cela ne conditionne la "
                "recevabilité de votre candidature."
            ),
            fields=(
                Field(
                    "auto_evaluation",
                    "Auto-évaluation",
                    MATRIX,
                    row_header="Critère",
                    rows=(
                        Row("delais", "Compréhension des délais contractuels et de leurs conséquences"),
                        Row("volume", "Capacité à envisager une production ou un service en volume constant"),
                        Row("normes", "Connaissance des normes ou standards du secteur visé"),
                        Row("offre_chiffree", "Capacité à structurer une offre commerciale chiffrée"),
                    ),
                    columns=(Column("niveau", "Auto-évaluation", SELF_EVAL),),
                ),
            ),
        ),
        Section(
            "6.5",
            "6.5 Ressources et disponibilité",
            level=2,
            fields=(
                Field(
                    "ambition_marche",
                    "Ambition de marché pour la future MPME",
                    CHOICE,
                    options=(
                        Option("LOCAL", "Marché local congolais uniquement"),
                        Option("NATIONAL", "Marché national"),
                        Option("SOUS_REGIONAL", "Ambition sous-régionale à terme"),
                        Option("SANS_AVIS", "Pas encore d'avis"),
                    ),
                ),
                Field(
                    "engagement_incubation",
                    "Confirmez-vous votre disponibilité à vous engager au-delà de la soutenance du mémoire, dans la phase "
                    "d'incubation et de recherche de commande ferme (généralement 12 mois supplémentaires ou plus) ?",
                    CHOICE,
                    options=(YES, NO, Option("A_DECIDER", "À décider selon l'issue du mémoire")),
                ),
                Field(
                    "disponibilite",
                    "Disponibilité envisagée pour le projet une fois le mémoire soutenu",
                    CHOICE,
                    options=(
                        Option("TEMPS_PLEIN", "Temps plein"),
                        Option("TEMPS_PARTIEL", "Temps partiel, en parallèle d'une autre activité"),
                        Option("A_DETERMINER", "À déterminer"),
                    ),
                ),
                Field(
                    "reseau",
                    "Réseau, contact ou ressource déjà mobilisable pour appuyer le démarrage de la MPME (mentor, contact "
                    "commercial, accès à un local ou un équipement, autre)",
                    TEXTAREA,
                    max_length=3000,
                ),
                Field(
                    "contraintes",
                    "Contraintes actuelles susceptibles d'affecter votre disponibilité pour le projet (obligations "
                    "professionnelles, familiales, autres engagements), à titre indicatif, pour calibrer l'accompagnement",
                    TEXTAREA,
                    max_length=3000,
                ),
            ),
        ),
        Section(
            "6.6",
            "6.6 Risques et résilience",
            level=2,
            fields=(
                Field(
                    "comprehension_risques",
                    "Je comprends que la création d'une entreprise comporte des risques réels, et que l'Attestation GCL "
                    "reconnaît la conformité du parcours sans garantir le succès commercial de la future MPME (cf. Manuel MPME GCL, "
                    "section « Ce que l'attestation n'est pas »).",
                    CHECKBOX,
                ),
                Field(
                    "suite_envisagee",
                    "Si la commande ferme visée n'aboutit pas à l'issue de l'incubation, quelle serait votre suite envisagée "
                    "(autre débouché, poursuite académique, autre)",
                    TEXTAREA,
                    max_length=3000,
                ),
            ),
        ),
        Section(
            "6.7",
            "6.7 Engagement chiffré à 12 mois après l'Attestation GCL",
            level=2,
            intro=(
                "Comme pour les MPME déjà en activité du dispositif GCL, vous êtes invité(e) à vous fixer, dès à présent, des "
                "objectifs chiffrés indicatifs pour les douze mois suivant l'obtention éventuelle de l'Attestation GCL par votre MPME. Ces "
                "objectifs ne sont pas contraignants à ce stade mais serviront de point de repère lors du suivi GCL."
            ),
            fields=(
                Field(
                    "objectifs_12_mois",
                    "Objectif indicatif à 12 mois",
                    TABLE,
                    row_header="Indicateur",
                    rows=(
                        Row("statut_pme", "Statut de la MPME (créée, en cours de structuration)"),
                        Row("chiffre_affaires_usd", "Premier chiffre d'affaires visé (USD)", NUMBER),
                        Row("emplois", "Nombre d'emplois créés au-delà des membres du binôme", NUMBER),
                        Row("clients", "Nombre de clients ou donneurs d'ordres visé (pour limiter la dépendance à un seul client)", NUMBER),
                    ),
                ),
            ),
        ),
        Section(
            "6.8",
            "6.8 Obligations préexistantes de propriété intellectuelle",
            level=2,
            notes=(
                Note(
                    "Pourquoi ce champ compte",
                    "Le Manuel de la Méthodologie GCL prévoit un régime de propriété intellectuelle propre au Mémoire de Projet "
                    "d'Entreprise. Une clause préexistante avec un autre employeur pourrait entrer en conflit avec ce régime ; GCL "
                    "doit en être informé avant, non après, la constitution du binôme.",
                ),
            ),
            fields=(
                Field(
                    "clause_pi",
                    "Êtes-vous actuellement salarié(e) ou lié(e) par un contrat (emploi, stage, consultance) comportant une clause "
                    "de propriété intellectuelle susceptible de concerner vos travaux de recherche ?",
                    CHOICE,
                    options=(Option("OUI", "Oui, préciser l'employeur et la nature de la clause", precision=True), NO),
                ),
            ),
        ),
        Section(
            "7",
            "7. Recommandations",
            badge="Obligatoire",
            intro=(
                "Deux recommandations distinctes sont exigées pour toute candidature. Elles n'ont pas la même fonction et ne "
                "doivent pas être confondues : la première évalue votre sérieux académique et technique, la seconde votre sérieux "
                "personnel dans un contexte non académique."
            ),
        ),
        Section(
            "7.1",
            "7.1 Recommandation d'un professeur : potentiel encadreur scientifique référent",
            level=2,
            intro=(
                "Ce professeur doit vous connaître directement (cours suivi, mémoire ou travaux antérieurs encadrés) et être en "
                "mesure d'évaluer votre rigueur académique et technique. Il peut, s'il l'accepte, devenir votre encadreur "
                "scientifique référent pour le présent Mémoire de Projet d'Entreprise (cf. section 6)."
            ),
            fields=(
                Field("prof_nom_fonction", "Nom et fonction du professeur", max_length=200),
                Field("prof_institution", "Université ou institution d'affiliation", max_length=200),
                Field("prof_contact", "Téléphone / e-mail", max_length=200),
                Field(
                    "prof_lien",
                    "Nature du lien avec le candidat (cours suivi, mémoire antérieur encadré, autre : préciser la durée de la relation)",
                    TEXTAREA,
                    max_length=2000,
                ),
                Field(
                    "prof_encadreur",
                    "Ce professeur accepte-t-il d'être pressenti comme encadreur scientifique référent du présent projet ?",
                    CHOICE,
                    options=(YES, Option("NON", "Non, recommandation seule"), Option("A_CONFIRMER", "À confirmer directement avec GCL")),
                ),
            ),
        ),
        Section(
            "7.2",
            "7.2 Recommandation d'une deuxième personne, hors cadre académique",
            level=2,
            intro=(
                "Cette seconde recommandation ne doit pas provenir du monde académique : elle vise à obtenir un regard différent "
                "sur votre sérieux, votre fiabilité et votre capacité d'engagement, dans un contexte professionnel, associatif, "
                "communautaire ou autre."
            ),
            notes=(
                Note(
                    "Pourquoi deux recommandations de nature différente",
                    "Un binôme d'étudiants-chercheurs qui échoue le fait rarement pour des raisons académiques : le manque de "
                    "discipline personnelle, de fiabilité ou de capacité à tenir des engagements sur la durée pèse au moins autant "
                    "que la compétence technique. La seconde recommandation cherche précisément ce que la première ne peut pas "
                    "révéler.",
                ),
            ),
            fields=(
                Field("reco2_nom_fonction", "Nom et fonction de cette personne", max_length=200),
                Field(
                    "reco2_structure",
                    "Structure ou contexte (employeur, association, église, structure communautaire, autre)",
                    max_length=200,
                ),
                Field("reco2_contact", "Téléphone / e-mail", max_length=200),
                Field("reco2_relation", "Nature et durée de la relation avec le candidat", TEXTAREA, max_length=2000),
            ),
        ),
        Section(
            "7.3",
            "7.3 Recommandation parentale ou du tuteur légal",
            level=2,
            badge="Obligatoire si mineur",
            intro=(
                "Si vous avez déclaré être mineur(e) en section 1, une troisième recommandation est requise, émanant d'un parent "
                "ou du tuteur légal."
            ),
            fields=(
                Field("tuteur_nom", "Nom et lien de parenté ou de tutelle", required=MINOR, show_if=MINOR, max_length=200),
                Field("tuteur_contact", "Téléphone / e-mail", required=MINOR, show_if=MINOR, max_length=200),
                Field(
                    "tuteur_sans_objet",
                    "Sans objet : le candidat est majeur à la date de dépôt de la candidature",
                    CHECKBOX,
                    required=ADULT,
                    show_if=ADULT,
                ),
            ),
        ),
        Section(
            "8",
            "8. Encadrement",
            badge="Facultatif à ce stade",
            intro=(
                "Ces champs restent facultatifs au moment de l'inscription : GCL peut proposer un encadreur scientifique et un "
                "parrain institutionnel si vous n'en avez pas encore identifié."
            ),
            fields=(
                Field("encadreur_pressenti", "Encadreur scientifique pressenti, si déjà identifié", required=False, max_length=200),
                Field("parrain_pressenti", "Parrain institutionnel pressenti, si déjà identifié", required=False, max_length=200),
            ),
        ),
        Section(
            "10",
            "10. Coordonnées de versement de la bourse d'accompagnement",
            fields=payment_fields(),
        ),
    ),
    documents_title="11. Documents à joindre",
    documents=(
        DocumentSlot("carte_ou_diplome", "Copie de la carte d'étudiant ou du diplôme le plus récent", kyu_reuse=True),
        DocumentSlot("releve_notes", "Relevé de notes du dernier cycle achevé", kyu_reuse=True),
        DocumentSlot("cv", "Curriculum vitae"),
        DocumentSlot("lettre_motivation", "Lettre de motivation précisant le domaine d'intérêt et, le cas échéant, le sujet envisagé"),
        DocumentSlot("recommandation_professeur", "Lettre de recommandation signée du professeur mentionné en section 7.1"),
        DocumentSlot("recommandation_seconde", "Lettre de recommandation signée de la seconde personne mentionnée en section 7.2"),
        DocumentSlot(
            "recommandation_parentale",
            "Lettre de recommandation parentale ou du tuteur légal, si le candidat est mineur (section 7.3)",
            required=MINOR,
        ),
    ),
    declarations_title="12. Déclaration et engagement",
    declarations=(
        Declaration("decl_devise", f"J'accepte la devise {DEVISE} et le principe de transparence du Programme GCL."),
        Declaration(
            "decl_disponibilite",
            "Je confirme ma disponibilité pour m'engager dans le parcours complet de la Triade d'Innovation, des jalons J0 à J6.",
        ),
        Declaration(
            "decl_honneur",
            "Je certifie sur l'honneur l'exactitude et l'originalité des informations et travaux déclarés dans la présente fiche, "
            "notamment en section 2.1, et l'absence de toute sanction académique pour plagiat ou fraude à ce jour.",
        ),
        Declaration(
            "decl_verification",
            "J'autorise GCL à vérifier les informations fournies dans ce dossier, y compris en contactant directement les "
            "personnes mentionnées aux sections 7.1, 7.2 et 7.3.",
        ),
        Declaration(
            "decl_donnees",
            "J'autorise GCL à traiter mes données personnelles aux fins décrites dans l'encadré de confidentialité en tête de document.",
        ),
    ),
    signature_label="Nom et signature",
    review_fields=(
        Field("filiere_confirmee", "Filière confirmée", required=False, max_length=200),
        Field(
            "binome",
            "Binôme",
            CHOICE,
            required=False,
            options=(Option("A_CONSTITUER", "À constituer"), Option("CONSTITUE", "Constitué", precision=True, precision_label="partenaire")),
        ),
        Field("encadreur_assigne", "Encadreur scientifique assigné", required=False, max_length=200),
        Field("parrain_assigne", "Parrain institutionnel assigné", required=False, max_length=200),
        Field("verrou_rattache", "Verrou rattaché", required=False, max_length=200),
        Field("jalon", "Statut dans le parcours : Jalon actuel", CHOICE, required=False, options=JALONS),
    ),
    checks=(_check_status_consistency, _check_publications, _check_age),
    public_review_fields=("jalon",),
    declaration_fields=(
        # Consentement facultatif : deux cases exclusives, aucune pre-cochee ; sans reponse, pas de consentement.
        Field(
            "consentement_temoignage",
            "Utilisation de votre témoignage (facultatif)",
            CHOICE,
            required=False,
            options=(
                Option(
                    "OUI",
                    "J'autorise GCL, à titre facultatif, à utiliser mon témoignage, mon image ou le récit de mon parcours dans ses "
                    "supports de communication (Sommet des Trophées, publications).",
                ),
                Option("NON", "Je n'y consens pas."),
            ),
        ),
    ),
)
