"""
Donnees du jeu de demonstration historique, reprises de `prisma/seed.ts`
(memes emails, noms, statuts et relations) : la suite Playwright, les captures
du guide utilisateur et les tests visuels s'appuient dessus.

Dossier des contenus v1.8 (18 octobre 2026) : les 12 guichets sont ceux de la
fiche B14 (anciens sigles ACBA, SSGH, MSPS et TREVT renommes ; IHGE et WASH
rattaches a GIC et HCRC) ; les textes visibles du public (problematiques
publiees, noms d'entreprise, categories d'actualites) sont correctement
accentues ; les actualites fictives presentees comme reelles sont retirees.
"""
from guichets.catalogue import GUICHETS as CATALOGUE_GUICHETS

# Les 12 guichets du dossier des contenus v1.8 (fiche B14) : source unique, guichets/catalogue.py.
GUICHETS = CATALOGUE_GUICHETS

ARTICLE_CATEGORIES = [
    {"name": "Actualités du programme", "slug": "actualites-programme"},
    {"name": "Campus Tour", "slug": "campus-tour"},
    {"name": "Ils ont réussi", "slug": "success-stories"},
    {"name": "Opportunités", "slug": "opportunites"},
]

UNIVERSITIES = [
    {
        "name": "Universite de Kinshasa",
        "city": "Kinshasa",
        "province": "Kinshasa",
        "responsable": "Prof. Leonard Mabiala, Secretaire general academique",
        "contact_email": "secretariat@unikin.ac.cd",
        "faculties": [
            "Faculte Polytechnique",
            "Faculte des Sciences Agronomiques",
            "Faculte des Sciences Economiques et de Gestion",
            "Faculte de Medecine",
        ],
    },
    {
        "name": "Universite de Lubumbashi",
        "city": "Lubumbashi",
        "province": "Haut-Katanga",
        "responsable": "Prof. Odon Kabeya, Doyen de la Faculte Polytechnique",
        "contact_email": "polytechnique@unilu.ac.cd",
        "faculties": [
            "Faculte Polytechnique - Genie des Mines",
            "Faculte des Sciences",
            "Faculte des Sciences Economiques et de Gestion",
        ],
    },
    {
        "name": "Universite de Goma",
        "city": "Goma",
        "province": "Nord-Kivu",
        "responsable": "Prof. Esperance Bahati, Doyenne de la Faculte des Sciences Informatiques",
        "contact_email": "informatique@unigom.ac.cd",
        "faculties": [
            "Faculte des Sciences Informatiques",
            "Faculte des Sciences Agronomiques et Environnement",
            "Faculte des Sciences Economiques",
        ],
    },
    {
        "name": "Universite de Kisangani",
        "city": "Kisangani",
        "province": "Tshopo",
        "responsable": "Prof. Fabrice Lomboto, Doyen de la Faculte de Medecine",
        "contact_email": "medecine@unikis.ac.cd",
        "faculties": ["Faculte des Sciences", "Faculte de Medecine", "Faculte des Sciences Agronomiques"],
    },
]

HUBS = [
    {
        "university_name": "Universite de Kinshasa",
        "name": "Hub d'Innovation de Kinshasa",
        "city": "Kinshasa",
        "province": "Kinshasa",
        "responsable": "Christelle Mavinga",
        "latitude": -4.4419,
        "longitude": 15.2663,
    },
    {
        "university_name": "Universite de Lubumbashi",
        "name": "Hub d'Innovation de Lubumbashi",
        "city": "Lubumbashi",
        "province": "Haut-Katanga",
        "responsable": "Gedeon Kayembe",
        "latitude": -11.6609,
        "longitude": 27.4794,
    },
]

STUDENTS = [
    {
        "email": "grace.kalala@etu.unikin.ac.cd",
        "full_name": "Grace Kalala",
        "university_name": "Universite de Kinshasa",
        "faculty": "Faculte Polytechnique",
        "program": "Genie des Mines",
        "level": "MASTER",
        "skills": ["Hydrometallurgie", "AutoCAD", "Gestion de projet minier"],
        "bio": "Etudiante en genie des mines passionnee par la valorisation locale des minerais et la reduction de l'export de "
        "matiere brute non transformee.",
    },
    {
        "email": "patrick.mukendi@etu.unilu.ac.cd",
        "full_name": "Patrick Mukendi",
        "university_name": "Universite de Lubumbashi",
        "faculty": "Faculte Polytechnique - Genie des Mines",
        "program": "Genie Minier",
        "level": "LICENCE",
        "skills": ["Topographie miniere", "Maintenance industrielle", "Securite HSE"],
        "bio": "Futur ingenieur minier interesse par la maintenance predictive des equipements et la reduction des arrets de production.",
    },
    {
        "email": "chantal.ilunga@etu.unikin.ac.cd",
        "full_name": "Chantal Ilunga",
        "university_name": "Universite de Kinshasa",
        "faculty": "Faculte des Sciences Agronomiques",
        "program": "Agronomie - Transformation Agroalimentaire",
        "level": "MASTER",
        "skills": ["Transformation agroalimentaire", "Controle qualite", "Gestion des cooperatives"],
        "bio": "Ingenieure agronome specialisee dans la transformation post-recolte et l'accompagnement des cooperatives agricoles.",
    },
    {
        "email": "joseph.kabongo@etu.unigom.ac.cd",
        "full_name": "Joseph Kabongo",
        "university_name": "Universite de Goma",
        "faculty": "Faculte des Sciences Informatiques",
        "program": "Informatique de Gestion",
        "level": "LICENCE",
        "skills": ["Developpement web", "Python", "Bases de donnees", "API REST"],
        "bio": "Developpeur autodidacte oriente vers les solutions numeriques pour l'inclusion financiere en zone frontaliere.",
    },
    {
        "email": "esther.ngoyi@etu.unikin.ac.cd",
        "full_name": "Esther Ngoyi",
        "university_name": "Universite de Kinshasa",
        "faculty": "Faculte des Sciences Economiques et de Gestion",
        "program": "Finance et Institutions Financieres",
        "level": "MASTER",
        "skills": ["FinTech", "Analyse financiere", "Mobile money", "RegTech"],
        "bio": "Analyste financiere interessee par l'interoperabilite des services de paiement mobile en RDC.",
    },
    {
        "email": "david.kasongo@etu.unikis.ac.cd",
        "full_name": "David Kasongo",
        "university_name": "Universite de Kisangani",
        "faculty": "Faculte de Medecine",
        "program": "Sante Publique",
        "level": "MASTER",
        "skills": ["Epidemiologie", "Sante communautaire", "Chaine du froid vaccinale"],
        "bio": "Medecin en sante publique concentre sur l'acces aux soins en zone rurale et la logistique vaccinale.",
    },
    {
        "email": "bijoux.mwamba@etu.unigom.ac.cd",
        "full_name": "Bijoux Mwamba",
        "university_name": "Universite de Goma",
        "faculty": "Faculte des Sciences Agronomiques et Environnement",
        "program": "Sciences de l'Environnement",
        "level": "LICENCE",
        "skills": ["Energies renouvelables", "Ecologie industrielle", "Economie circulaire"],
        "bio": "Passionnee par les solutions energetiques hybrides adaptees aux zones non couvertes par le reseau national.",
    },
    {
        "email": "emmanuel.tshimanga@etu.unilu.ac.cd",
        "full_name": "Emmanuel Tshimanga",
        "university_name": "Universite de Lubumbashi",
        "faculty": "Faculte des Sciences",
        "program": "Genie Civil et Hydraulique",
        "level": "MASTER",
        "skills": ["Hydraulique", "Genie civil", "AutoCAD", "Modelisation hydrologique"],
        "bio": "Ingenieur civil specialise dans les infrastructures hydrauliques industrielles et le traitement des eaux.",
    },
    {
        "email": "sarah.kayembe@etu.unikin.ac.cd",
        "full_name": "Sarah Kayembe",
        "university_name": "Universite de Kinshasa",
        "faculty": "Faculte Polytechnique",
        "program": "Genie Electrique",
        "level": "LICENCE",
        "skills": ["Energie hybride", "Electrotechnique", "Systemes photovoltaiques"],
        "bio": "Etudiante en genie electrique interessee par les mini-reseaux solaires-diesel pour sites isoles.",
    },
    {
        "email": "christian.lukusa@etu.unikis.ac.cd",
        "full_name": "Christian Lukusa",
        "university_name": "Universite de Kisangani",
        "faculty": "Faculte des Sciences",
        "program": "Biologie et Pharmacopee Traditionnelle",
        "level": "DOCTORAT",
        "skills": ["Pharmacopee traditionnelle", "Recherche clinique", "Phytotherapie"],
        "bio": "Doctorant en biologie menant des recherches sur la valorisation scientifique de la pharmacopee traditionnelle congolaise.",
    },
    {
        "email": "nadege.mputu@etu.unigom.ac.cd",
        "full_name": "Nadege Mputu",
        "university_name": "Universite de Goma",
        "faculty": "Faculte des Sciences Economiques",
        "program": "Gestion des Organisations",
        "level": "MASTER",
        "skills": ["Gouvernance publique", "Mediation sociale", "Gestion de projets de developpement"],
        "bio": "Specialiste en gouvernance interessee par les etudes d'impact social autour des grands projets industriels.",
    },
    {
        "email": "freddy.kanku@etu.unikin.ac.cd",
        "full_name": "Freddy Kanku",
        "university_name": "Universite de Kinshasa",
        "faculty": "Faculte Polytechnique",
        "program": "Design Industriel",
        "level": "LICENCE",
        "skills": ["Design produit", "Packaging", "Modelisation 3D"],
        "bio": "Designer industriel interesse par la creation d'objets et de packagings valorisant l'artisanat congolais.",
    },
]

MENTORS = [
    {
        "email": "albert.mbaya@unikin.ac.cd",
        "full_name": "Prof. Albert Mbaya",
        "role": "PROFESSOR",
        "organization": "Universite de Kinshasa",
        "department": "Faculte Polytechnique",
        "title": "Professeur associe en hydrometallurgie",
        "expertise_areas": ["Hydrometallurgie", "Maintenance industrielle", "Ingenierie miniere"],
    },
    {
        "email": "beatrice.nsimba@unilu.ac.cd",
        "full_name": "Prof. Beatrice Nsimba",
        "role": "PROFESSOR",
        "organization": "Universite de Lubumbashi",
        "department": "Faculte des Sciences",
        "title": "Professeure titulaire en sciences agronomiques",
        "expertise_areas": ["Agronomie", "Securite alimentaire", "Resilience climatique"],
    },
    {
        "email": "jp.kalonji@consultmines.cd",
        "full_name": "Jean-Pierre Kalonji",
        "role": "EXPERT",
        "organization": "Cabinet ConsultMines RDC",
        "department": None,
        "title": "Expert en chaine de valeur miniere",
        "expertise_areas": ["Sous-traitance miniere", "Tracabilite", "Chaine d'approvisionnement"],
    },
    {
        "email": "mc.odia@fintech-rdc.cd",
        "full_name": "Marie-Claire Odia",
        "role": "EXPERT",
        "organization": "Institut Congolais de Finance Numerique",
        "department": None,
        "title": "Experte en finance numerique et RegTech",
        "expertise_areas": ["Paiements numeriques", "Cybersecurite financiere", "Conformite reglementaire"],
    },
]

COMPANIES = [
    {
        "email": "contact@kivuminingservices.cd",
        "full_name": "Direction Générale - Kivu Mining Services",
        "name": "Kivu Mining Services SARL",
        "rccm": "CD/LSH/RCCM/23-B-01245",
        "nif": "A2301245K",
        "sector": "Exploitation et sous-traitance miniere",
        "address": "Avenue Kasapa, Lubumbashi, Haut-Katanga",
        "website": "https://kivuminingservices.cd",
        "description": "Sous-traitant industriel specialise dans la maintenance des equipements miniers et l'hydrometallurgie du cuivre "
        "et du cobalt.",
    },
    {
        "email": "contact@agrocongo-transformation.cd",
        "full_name": "Direction Générale - AgroCongo Transformation",
        "name": "AgroCongo Transformation SARL",
        "rccm": "CD/KIN/RCCM/22-B-08832",
        "nif": "A2208832G",
        "sector": "Agro-industrie et transformation alimentaire",
        "address": "Route de Kimwenza, Kinshasa/Mont-Ngafula",
        "website": "https://agrocongo-transformation.cd",
        "description": "Unite de transformation du manioc et de cereales locales, travaillant avec plus de 40 cooperatives agricoles du "
        "Kwilu et du Kwango.",
    },
    {
        "email": "contact@mbotepay.cd",
        "full_name": "Direction Générale - Mbote Pay",
        "name": "Mbote Pay SA",
        "rccm": "CD/KIN/RCCM/21-B-05521",
        "nif": "A2105521P",
        "sector": "Paiements numeriques et services financiers",
        "address": "Boulevard du 30 Juin, Kinshasa/Gombe",
        "website": "https://mbotepay.cd",
        "description": "Fintech congolaise operant une plateforme d'agregation de paiements mobile money multi-operateurs.",
    },
    {
        "email": "contact@sanokin-sante.cd",
        "full_name": "Direction Générale - SANOKIN Santé",
        "name": "SANOKIN Sante SARL",
        "rccm": "CD/KIN/RCCM/20-B-04410",
        "nif": "A2004410S",
        "sector": "Sante numerique et logistique pharmaceutique",
        "address": "Avenue de la Sante, Kinshasa/Lemba",
        "website": "https://sanokin-sante.cd",
        "description": "Operateur de solutions de sante numerique et de logistique de la chaine du froid pour vaccins et medicaments.",
    },
    {
        "email": "contact@virunga-energie.cd",
        "full_name": "Direction Générale - Virunga Energie",
        "name": "Virunga Energie SARL",
        "rccm": "CD/GOM/RCCM/22-B-01187",
        "nif": "A2201187V",
        "sector": "Energie hybride et infrastructures vertes",
        "address": "Avenue du Lac, Goma, Nord-Kivu",
        "website": "https://virunga-energie.cd",
        "description": "Developpeur de mini-reseaux solaires-diesel pour l'electrification des sites isoles du Nord-Kivu.",
    },
]

INVESTORS = [
    {
        "email": "contact@congo-impact-capital.cd",
        "full_name": "Directrice des Investissements - Congo Impact Capital",
        "name": "Congo Impact Capital",
        "type": "FUND",
        "focus_sectors": ["Mines", "Agro-industrie", "Energie"],
        "ticket_min": 50000,
        "ticket_max": 2000000,
    },
    {
        "email": "contact@fondation-grandslacs.org",
        "full_name": "Responsable Programmes - Fondation Grands Lacs pour le Développement",
        "name": "Fondation Grands Lacs pour le Developpement",
        "type": "DONOR",
        "focus_sectors": ["Sante", "Eau et assainissement", "Education"],
        "ticket_min": 10000,
        "ticket_max": 500000,
    },
]

PARTNERS = [
    {
        "email": "contact@ccirdc.cd",
        "full_name": "Chargé de partenariats - CCI RDC",
        "organization_name": "Chambre de Commerce et d'Industrie de la RDC",
        "type": "Organisation professionnelle",
    },
    {
        "email": "contact@anapi.cd",
        "full_name": "Chargé de partenariats - ANAPI",
        "organization_name": "Agence Nationale pour la Promotion des Investissements",
        "type": "Agence publique",
    },
]

# Candidatures laissees en brouillon (pas de soumission).
DRAFT_APPLICATIONS = [
    (
        "grace.kalala@etu.unikin.ac.cd",
        "GCL-GIC",
        "Interessee par une double competence mines/energie, je souhaite explorer une candidature complementaire sur ce guichet.",
    ),
    (
        "joseph.kabongo@etu.unigom.ac.cd",
        "GCL-CEIDA",
        "Je prepare un dossier de candidature pour proposer une solution numerique de packaging pour l'artisanat local.",
    ),
    (
        "freddy.kanku@etu.unikin.ac.cd",
        "GCL-HGTT",
        "Brouillon en cours : je souhaite proposer une identite visuelle pour la valorisation de sites ecotouristiques.",
    ),
]

# Candidatures soumises et evaluees, couvrant l'ensemble des issues possibles (ordre d'origine conserve).
SUBMITTED_APPLICATIONS = [
    {
        "student_email": "grace.kalala@etu.unikin.ac.cd",
        "guichet_code": "GCL-MVCS",
        "motivation": "Mon memoire de master porte sur l'optimisation des procedes hydrometallurgiques ; je souhaite mettre ces travaux "
        "au service des operateurs miniers locaux.",
        "memoire": True,
        "review_steps": ["UNDER_REVIEW"],
        "final_status": "VALIDATED",
        "score": 88,
        "decision_comment": "Excellent dossier : le memoire presente une approche rigoureuse de l'hydrometallurgie du cuivre et repond "
        "directement aux besoins exprimes par les operateurs du guichet. Candidature validee.",
    },
    {
        "student_email": "patrick.mukendi@etu.unilu.ac.cd",
        "guichet_code": "GCL-MVCS",
        "motivation": "Je souhaite rejoindre le guichet minier pour approfondir mes competences en maintenance predictive.",
        "final_status": "SUBMITTED",
    },
    {
        "student_email": "patrick.mukendi@etu.unilu.ac.cd",
        "guichet_code": "GCL-GIC",
        "motivation": "Ma formation en topographie miniere me permet aussi de contribuer aux projets d'infrastructures hydrauliques.",
        "final_status": "UNDER_REVIEW",
    },
    {
        "student_email": "chantal.ilunga@etu.unikin.ac.cd",
        "guichet_code": "GCL-ATRC",
        "motivation": "Je travaille avec des cooperatives agricoles exposees aux alea climatiques et souhaite contribuer a des solutions "
        "de micro-assurance recolte.",
        "memoire": True,
        "final_status": "VALIDATED",
        "score": 82,
        "decision_comment": "Profil solide, bonne connaissance du terrain cooperatif. Candidature validee pour la phase de mentorat.",
    },
    {
        "student_email": "chantal.ilunga@etu.unikin.ac.cd",
        "guichet_code": "GCL-HCRC",
        "motivation": "Interessee par les solutions de purification d'eau applicables aux unites de transformation agroalimentaire.",
        "final_status": "REJECTED",
        "decision_comment": "Profil pertinent mais hors coeur de cible du guichet HCRC pour cette session ; a resoumettre sur le guichet ATRC.",
    },
    {
        "student_email": "joseph.kabongo@etu.unigom.ac.cd",
        "guichet_code": "GCL-DFIC",
        "motivation": "Je developpe une application de suivi de tresorerie pour petits commercants transfrontaliers a Goma.",
        "review_steps": ["UNDER_REVIEW"],
        "final_status": "VALIDATED",
        "score": 91,
        "decision_comment": "Prototype deja fonctionnel, tres bonne maitrise technique des API de paiement. Candidature validee.",
    },
    {
        "student_email": "esther.ngoyi@etu.unikin.ac.cd",
        "guichet_code": "GCL-DFIC",
        "motivation": "Mon memoire porte sur l'interoperabilite des services de mobile money en RDC.",
        "final_status": "SUBMITTED",
    },
    {
        "student_email": "esther.ngoyi@etu.unikin.ac.cd",
        "guichet_code": "GCL-SECE",
        "motivation": "Je souhaite egalement contribuer aux etudes d'impact sur la gouvernance des acteurs financiers.",
        "final_status": "INCOMPLETE",
        "decision_comment": "Merci de completer votre dossier avec le detail de vos experiences en gouvernance et une lettre de recommandation.",
    },
    {
        "student_email": "david.kasongo@etu.unikis.ac.cd",
        "guichet_code": "GCL-HCRC",
        "motivation": "Je souhaite ameliorer la chaine du froid vaccinale dans les zones de sante rurales de la Tshopo.",
        "memoire": True,
        "final_status": "VALIDATED",
        "score": 85,
        "decision_comment": "Dossier tres complet, experience de terrain remarquable en sante communautaire. Candidature validee.",
    },
    {
        "student_email": "david.kasongo@etu.unikis.ac.cd",
        "guichet_code": "GCL-SMAP",
        "motivation": "Interet complementaire pour la nutrition de la performance en contexte de rehabilitation medicale.",
        "final_status": "UNDER_REVIEW",
    },
    {
        "student_email": "bijoux.mwamba@etu.unigom.ac.cd",
        "guichet_code": "GCL-GIC",
        "motivation": "Je travaille sur un projet de mini-reseau solaire pour un village non electrifie du Nord-Kivu.",
        "final_status": "VALIDATED",
        "score": 79,
        "decision_comment": "Projet prometteur, budget a affiner. Candidature validee sous reserve d'un plan de financement detaille.",
    },
    {
        "student_email": "emmanuel.tshimanga@etu.unilu.ac.cd",
        "guichet_code": "GCL-GIC",
        "motivation": "Mon memoire modelise le traitement des eaux industrielles issues des sites miniers du Haut-Katanga.",
        "memoire": True,
        "final_status": "VALIDATED",
        "score": 90,
        "decision_comment": "Travail de modelisation hydrologique de tres bon niveau, directement exploitable par les operateurs miniers. "
        "Candidature validee.",
    },
    {
        "student_email": "emmanuel.tshimanga@etu.unilu.ac.cd",
        "guichet_code": "GCL-MVCS",
        "motivation": "Ma specialisation hydraulique peut aussi servir les besoins de traitement d'eau des sites miniers.",
        "final_status": "REJECTED",
        "decision_comment": "Profil interessant mais la specialisation hydraulique correspond mieux au guichet GIC, deja retenu pour ce "
        "candidat.",
    },
    {
        "student_email": "sarah.kayembe@etu.unikin.ac.cd",
        "guichet_code": "GCL-GIC",
        "motivation": "Je souhaite contribuer a la conception de systemes photovoltaiques hybrides pour sites isoles.",
        "final_status": "SUBMITTED",
    },
    {
        "student_email": "christian.lukusa@etu.unikis.ac.cd",
        "guichet_code": "GCL-HCRC",
        "motivation": "Mes travaux de doctorat portent sur la valorisation scientifique de plantes medicinales locales.",
        "final_status": "UNDER_REVIEW",
    },
    {
        "student_email": "nadege.mputu@etu.unigom.ac.cd",
        "guichet_code": "GCL-SECE",
        "motivation": "Je mene des etudes d'impact social autour des grands projets industriels du Nord-Kivu.",
        "memoire": True,
        "final_status": "VALIDATED",
        "score": 87,
        "decision_comment": "Excellente maitrise des methodologies d'etude d'impact social. Candidature validee.",
    },
    {
        "student_email": "freddy.kanku@etu.unikin.ac.cd",
        "guichet_code": "GCL-CEIDA",
        "motivation": "Je developpe une gamme de packagings ecoresponsables valorisant les motifs textiles congolais.",
        "final_status": "VALIDATED",
        "score": 84,
        "decision_comment": "Portfolio convaincant, forte identite visuelle. Candidature validee pour la phase d'incubation design.",
    },
]

# Candidature (etudiant, guichet) -> problematique publiee a laquelle son memoire repond.
APPLICATION_PROBLEM_LINKS = [
    ("patrick.mukendi@etu.unilu.ac.cd", "GCL-MVCS", "Optimisation de la maintenance prédictive des concasseurs primaires"),
    ("chantal.ilunga@etu.unikin.ac.cd", "GCL-ATRC", "Solution de micro-assurance récolte pour les coopératives agricoles du Kwilu"),
    ("esther.ngoyi@etu.unikin.ac.cd", "GCL-DFIC", "Interopérabilité des API de paiement Mobile Money entre opérateurs"),
    ("david.kasongo@etu.unikis.ac.cd", "GCL-HCRC", "Chaîne du froid pour la distribution de vaccins en zones rurales"),
    ("bijoux.mwamba@etu.unigom.ac.cd", "GCL-GIC", "Solution hybride solaire-diesel pour l'électrification des sites isolés du Nord-Kivu"),
    ("sarah.kayembe@etu.unikin.ac.cd", "GCL-GIC", "Solution hybride solaire-diesel pour l'électrification des sites isolés du Nord-Kivu"),
]

PROBLEMS = [
    {
        "company_email": "contact@kivuminingservices.cd",
        "guichet_code": "GCL-MVCS",
        "title": "Optimisation de la maintenance prédictive des concasseurs primaires",
        "description": "Nos concasseurs primaires subissent des arrêts non planifiés qui pèsent sur la production de plus de 8 % par trimestre.",
        "challenge": "Concevoir un système de maintenance prédictive (capteurs vibratoires et analyse de données) permettant d'anticiper "
        "les pannes des concasseurs primaires avant qu'elles ne surviennent.",
        "constraints": "Solution devant fonctionner avec une connectivité internet intermittente sur site.",
        "required_skills": ["Maintenance industrielle", "Objets connectés", "Analyse de données"],
        "deliverables": "Prototype fonctionnel et protocole de déploiement sur au moins un concasseur pilote.",
        "location": "Lubumbashi, Haut-Katanga",
        "budget_indicative": 45000,
        "confidentiality": "PUBLIC",
        "review_steps": ["UNDER_REVIEW"],
        "final_decision": "PUBLISHED",
        "comment": "Problematique bien cadree, publiee pour recueillir des candidatures etudiantes et projets.",
    },
    {
        "company_email": "contact@kivuminingservices.cd",
        "guichet_code": "GCL-MVCS",
        "title": "Traçabilité numérique de la chaîne d'approvisionnement en minerais",
        "description": "Nous devons démontrer à nos clients internationaux l'origine responsable de nos minerais.",
        "challenge": "Développer une solution de traçabilité (du site d'extraction jusqu'au point d'exportation) résistante à la "
        "falsification, exploitable même en zone peu connectée.",
        "required_skills": ["Traçabilité", "Registres distribués", "Développement mobile"],
        "deliverables": "Cahier des charges détaillé et maquette fonctionnelle.",
        "location": "Haut-Katanga",
        "budget_indicative": 60000,
        "confidentiality": "PUBLIC",
        "final_decision": "PUBLISHED",
        "comment": "Publiee directement, sujet prioritaire pour la certification responsable.",
    },
    {
        "company_email": "contact@kivuminingservices.cd",
        "guichet_code": "GCL-GIC",
        "title": "Traitement des eaux industrielles issues du processus d'hydrométallurgie",
        "description": "Le volume d'eaux usées issues de nos bassins de lixiviation augmente avec la production.",
        "challenge": "Proposer un procédé de traitement des eaux industrielles conforme aux normes environnementales, à coût "
        "d'exploitation maîtrisé.",
        "required_skills": ["Traitement des eaux", "Génie des procédés", "Conformité environnementale"],
        "deliverables": "Étude technico-économique comparant au moins trois procédés de traitement.",
        "location": "Lubumbashi, Haut-Katanga",
        "budget_indicative": 30000,
        "confidentiality": "PUBLIC",
        "final_decision": "UNDER_REVIEW",
    },
    {
        "company_email": "contact@agrocongo-transformation.cd",
        "guichet_code": "GCL-ATRC",
        "title": "Solution de micro-assurance récolte pour les coopératives agricoles du Kwilu",
        "description": "Les coopératives partenaires perdent chaque saison une part importante de leurs récoltes face aux aléas "
        "climatiques, sans filet de sécurité financier.",
        "challenge": "Concevoir un produit de micro-assurance paramétrique accessible par Mobile Money, activé automatiquement en cas "
        "de sécheresse ou d'inondation.",
        "required_skills": ["Micro-assurance", "Données climatiques", "Mobile Money"],
        "deliverables": "Modèle actuariel simplifié et parcours de souscription mobile.",
        "location": "Province du Kwilu",
        "budget_indicative": 25000,
        "confidentiality": "PUBLIC",
        "final_decision": "PUBLISHED",
        "comment": "Sujet a fort impact social, publie pour mobiliser les guichets ATRC et DFIC.",
    },
    {
        "company_email": "contact@agrocongo-transformation.cd",
        "guichet_code": "GCL-HCRC",
        "title": "Système de purification d'eau pour l'unité de transformation de manioc",
        "description": "Notre unité de transformation consomme un volume d'eau important dont la qualité doit être garantie pour la "
        "sécurité alimentaire.",
        "challenge": "Concevoir un système de purification d'eau à bas coût, adapté à une unité agro-industrielle de taille moyenne.",
        "required_skills": ["Purification d'eau", "Sécurité alimentaire", "Capteurs connectés"],
        "deliverables": "Plan d'installation et estimation des coûts d'exploitation.",
        "location": "Kinshasa/Mont-Ngafula",
        "budget_indicative": 18000,
        "confidentiality": "PUBLIC",
    },
    {
        "company_email": "contact@mbotepay.cd",
        "guichet_code": "GCL-DFIC",
        "title": "Interopérabilité des API de paiement Mobile Money entre opérateurs",
        "description": "Nos utilisateurs ne peuvent pas transférer facilement des fonds entre opérateurs Mobile Money concurrents.",
        "challenge": "Concevoir une couche d'interopérabilité (API unifiée) permettant des transferts inter-opérateurs sécurisés et "
        "traçables.",
        "required_skills": ["API financières", "Cybersécurité", "Architecture en microservices"],
        "deliverables": "Spécification technique de l'API et preuve de concept.",
        "location": "Kinshasa/Gombe",
        "budget_indicative": 55000,
        "confidentiality": "PUBLIC",
        "final_decision": "PUBLISHED",
        "comment": "Sujet strategique pour l'inclusion financiere, publie en priorite.",
    },
    {
        "company_email": "contact@mbotepay.cd",
        "guichet_code": "GCL-DFIC",
        "title": "Renforcement de la cybersécurité des transactions de paiement marchand",
        "description": "Une hausse des tentatives de fraude sur nos terminaux marchands nous impose de renforcer nos dispositifs de "
        "sécurité.",
        "challenge": "Auditer et renforcer le dispositif de détection de fraude en temps réel sur les transactions marchandes.",
        "constraints": "Information sensible, à ne pas diffuser publiquement avant la mise en œuvre des correctifs.",
        "required_skills": ["Cybersécurité", "Détection de fraude", "Architecture financière"],
        "deliverables": "Rapport d'audit confidentiel et plan de remédiation priorisé.",
        "location": "Kinshasa/Gombe",
        "budget_indicative": 40000,
        "confidentiality": "CONFIDENTIAL",
    },
    {
        "company_email": "contact@sanokin-sante.cd",
        "guichet_code": "GCL-HCRC",
        "title": "Chaîne du froid pour la distribution de vaccins en zones rurales",
        "description": "Les ruptures de chaîne du froid provoquent une perte significative de doses vaccinales dans les zones de santé "
        "éloignées.",
        "challenge": "Concevoir un dispositif de suivi de température en temps réel, à bas coût, avec alerte automatique en cas de rupture.",
        "required_skills": ["Chaîne du froid", "Objets connectés en santé", "Logistique pharmaceutique"],
        "deliverables": "Prototype de capteur connecté et tableau de bord de suivi.",
        "location": "Tshopo et zones de santé rurales",
        "budget_indicative": 35000,
        "confidentiality": "PUBLIC",
        "final_decision": "PUBLISHED",
        "comment": "Enjeu de sante publique majeur, publiee immediatement.",
    },
    {
        "company_email": "contact@sanokin-sante.cd",
        "guichet_code": "GCL-SMAP",
        "title": "Protocole de réhabilitation ergonomique post-traumatique pour sportifs de haut niveau",
        "description": "Nos centres de santé manquent de protocoles standardisés de réhabilitation adaptés aux sportifs de haut niveau.",
        "challenge": "Élaborer un protocole de réhabilitation ergonomique fondé sur des données locales, applicable dans nos centres "
        "partenaires.",
        "required_skills": ["Ergonomie", "Réhabilitation", "Médecine du sport"],
        "deliverables": "Protocole clinique validé et guide de formation du personnel.",
        "location": "Kinshasa/Lemba",
        "budget_indicative": 15000,
        "confidentiality": "PUBLIC",
        "review_steps": ["PUBLISHED"],
        "final_decision": "CLOSED",
        "comment": "Problematique traitee en interne suite a un partenariat direct avec un centre de formation ; appel cloture.",
    },
    {
        "company_email": "contact@virunga-energie.cd",
        "guichet_code": "GCL-GIC",
        "title": "Solution hybride solaire-diesel pour l'électrification des sites isolés du Nord-Kivu",
        "description": "Plusieurs localités du territoire de Rutshuru restent non raccordées au réseau électrique national.",
        "challenge": "Dimensionner et proposer une architecture de mini-réseau hybride solaire-diesel, avec un modèle de gestion "
        "communautaire.",
        "required_skills": ["Énergie hybride", "Systèmes photovoltaïques", "Gestion communautaire"],
        "deliverables": "Étude de dimensionnement et plan de gestion communautaire du mini-réseau.",
        "location": "Territoire de Rutshuru, Nord-Kivu",
        "budget_indicative": 70000,
        "confidentiality": "PUBLIC",
        "final_decision": "PUBLISHED",
        "comment": "Projet phare du guichet GIC, publie pour attirer des projets etudiants et investisseurs.",
    },
    {
        "company_email": "contact@virunga-energie.cd",
        "guichet_code": "GCL-CEIDA",
        "title": "Design de mobilier urbain en éco-matériaux recyclés",
        "description": "Dans le cadre de nos sites d'implantation, nous souhaitons intégrer du mobilier urbain valorisant les déchets "
        "de nos chantiers.",
        "challenge": "Concevoir une gamme de mobilier urbain fabriqué à partir de matériaux recyclés issus de nos chantiers énergétiques.",
        "required_skills": ["Conception de produits", "Éco-matériaux", "Fabrication locale"],
        "deliverables": "Portfolio de concepts et prototype d'un élément de mobilier.",
        "location": "Goma, Nord-Kivu",
        "budget_indicative": 12000,
        "confidentiality": "RESTRICTED",
        "review_steps": ["UNDER_REVIEW"],
        "final_decision": "REJECTED",
        "comment": "Perimetre trop eloigne du coeur de metier energie de l'entreprise pour cette session ; a redeposer avec un "
        "partenaire design identifie.",
    },
    {
        "company_email": "contact@kivuminingservices.cd",
        "guichet_code": "GCL-SECE",
        "title": "Étude d'impact social et gouvernance communautaire autour des sites miniers",
        "description": "Nos sites d'exploitation sont situés à proximité de communautés locales dont les attentes doivent être mieux "
        "documentées.",
        "challenge": "Réaliser une étude d'impact social et proposer un dispositif de gouvernance communautaire pérenne.",
        "constraints": "Données communautaires sensibles, diffusion restreinte aux évaluateurs et candidats présélectionnés.",
        "required_skills": ["Gouvernance publique", "Médiation sociale", "Études d'impact"],
        "deliverables": "Rapport d'étude d'impact et dispositif de gouvernance proposé.",
        "location": "Haut-Katanga",
        "budget_indicative": 28000,
        "confidentiality": "RESTRICTED",
        "final_decision": "PUBLISHED",
        "comment": "Publiee en acces restreint, visible uniquement aux profils habilites.",
    },
]

# Dossier des contenus v1.8 (Partie A, correction n° 2) : aucune actualite fictive publiee. Le jeu ne
# contient que deux articles non publics (brouillon et moderation) pour la demonstration de l'administration.
ARTICLES = [
    {
        "title": "Vers un partenariat renforce avec les hubs universitaires",
        "excerpt": "Un projet de convention-cadre est en cours de redaction pour etendre le reseau de hubs d'innovation.",
        "content": "L'equipe de coordination du programme travaille actuellement sur une convention-cadre destinee a etendre le "
        "reseau de hubs d'innovation au-dela de Kinshasa et Lubumbashi, avec des discussions en cours pour l'ouverture de nouveaux "
        "hubs a Goma et Kisangani. Cet article sera complete et publie une fois les modalites de financement definitivement arretees.",
        "category_slug": "actualites-programme",
        "tags": ["hubs", "partenariat"],
        "status": "DRAFT",
    },
    {
        "title": "Success story : une equipe d'etudiants de Kisangani primee pour son projet WASH",
        "excerpt": "Un projet de purification d'eau porte par des etudiants de l'UNIKIS a retenu l'attention du comite d'evaluation.",
        "content": "Une equipe d'etudiants de l'Universite de Kisangani a presente un prototype de purification d'eau a faible cout "
        "destine aux unites agro-industrielles de la province de la Tshopo. Le projet, encore en cours d'evaluation finale, illustre "
        "la capacite des hubs universitaires a transformer des problematiques industrielles reelles en solutions concretes. "
        "L'article sera publie des la confirmation officielle des resultats par le comite de selection.",
        "category_slug": "success-stories",
        "tags": ["success-story", "wash", "kisangani"],
        "status": "MODERATION",
    },
]

DEMO_EMAILS = [s["email"] for s in STUDENTS + MENTORS + COMPANIES + INVESTORS + PARTNERS]
