"""
Jeu de demonstration : textes des problematiques publiees correctement accentues (dossier des
contenus v1.8, Partie A, section 2 : « tracabilite », « numerique »... deviennent « traçabilité »,
« numérique »...).

Ne modifie QUE les problematiques dont le titre ET la description sont exactement ceux du jeu de
demonstration historique ; une problematique reelle ou deja modifiee n'est jamais touchee. Les
rattachements (guichet, entreprise, candidatures) et les statuts restent inchanges. Placee dans
l'application guichets car elle accompagne la refonte des guichets (0004) ; sans effet au retour arriere.
"""

from django.db import migrations

DEMO_PROBLEM_TEXTS = [
    (
        {
            "title": "Optimisation de la maintenance predictive des concasseurs primaires",
            "description": "Nos concasseurs primaires subissent des arrets non planifies qui impactent la production de "
            "plus de 8% par trimestre.",
            "challenge": "Concevoir un systeme de maintenance predictive (capteurs vibratoires + analyse de donnees) "
            "permettant d'anticiper les pannes des concasseurs primaires avant qu'elles ne surviennent.",
            "constraints": "Solution devant fonctionner avec une connectivite internet intermittente sur site.",
            "required_skills": ["Maintenance industrielle", "IoT", "Analyse de donnees"],
            "deliverables": "Prototype fonctionnel + protocole de deploiement sur au moins un concasseur pilote.",
            "location": "Lubumbashi, Haut-Katanga",
        },
        {
            "title": "Optimisation de la maintenance prédictive des concasseurs primaires",
            "description": "Nos concasseurs primaires subissent des arrêts non planifiés qui pèsent sur la production de "
            "plus de 8 % par trimestre.",
            "challenge": "Concevoir un système de maintenance prédictive (capteurs vibratoires et analyse de données) "
            "permettant d'anticiper les pannes des concasseurs primaires avant qu'elles ne surviennent.",
            "constraints": "Solution devant fonctionner avec une connectivité internet intermittente sur site.",
            "required_skills": ["Maintenance industrielle", "Objets connectés", "Analyse de données"],
            "deliverables": "Prototype fonctionnel et protocole de déploiement sur au moins un concasseur pilote.",
            "location": "Lubumbashi, Haut-Katanga",
        },
    ),
    (
        {
            "title": "Tracabilite numerique de la chaine d'approvisionnement en minerais",
            "description": "Nous devons demontrer a nos clients internationaux l'origine responsable de nos minerais.",
            "challenge": "Developper une solution de tracabilite (du site d'extraction jusqu'au point d'exportation) "
            "resistante a la falsification, exploitable meme en zone peu connectee.",
            "constraints": None,
            "required_skills": ["Tracabilite", "Blockchain ou registres distribues", "Developpement mobile"],
            "deliverables": "Cahier des charges detaille + maquette fonctionnelle.",
            "location": "Haut-Katanga",
        },
        {
            "title": "Traçabilité numérique de la chaîne d'approvisionnement en minerais",
            "description": "Nous devons démontrer à nos clients internationaux l'origine responsable de nos minerais.",
            "challenge": "Développer une solution de traçabilité (du site d'extraction jusqu'au point d'exportation) "
            "résistante à la falsification, exploitable même en zone peu connectée.",
            "constraints": None,
            "required_skills": ["Traçabilité", "Registres distribués", "Développement mobile"],
            "deliverables": "Cahier des charges détaillé et maquette fonctionnelle.",
            "location": "Haut-Katanga",
        },
    ),
    (
        {
            "title": "Traitement des eaux industrielles issues du processus d'hydrometallurgie",
            "description": "Le volume d'eaux usees issues de nos bassins de lixiviation augmente avec la production.",
            "challenge": "Proposer un procede de traitement des eaux industrielles conforme aux normes environnementales, "
            "a cout d'exploitation maitrise.",
            "constraints": None,
            "required_skills": ["Traitement des eaux", "Genie des procedes", "Conformite environnementale"],
            "deliverables": "Etude technico-economique comparant au moins 3 procedes de traitement.",
            "location": "Lubumbashi, Haut-Katanga",
        },
        {
            "title": "Traitement des eaux industrielles issues du processus d'hydrométallurgie",
            "description": "Le volume d'eaux usées issues de nos bassins de lixiviation augmente avec la production.",
            "challenge": "Proposer un procédé de traitement des eaux industrielles conforme aux normes environnementales, "
            "à coût d'exploitation maîtrisé.",
            "constraints": None,
            "required_skills": ["Traitement des eaux", "Génie des procédés", "Conformité environnementale"],
            "deliverables": "Étude technico-économique comparant au moins trois procédés de traitement.",
            "location": "Lubumbashi, Haut-Katanga",
        },
    ),
    (
        {
            "title": "Solution de micro-assurance recolte pour les cooperatives agricoles du Kwilu",
            "description": "Les cooperatives partenaires perdent chaque saison une part importante de leurs recoltes face "
            "aux alea climatiques, sans filet de securite financier.",
            "challenge": "Concevoir un produit de micro-assurance parametrique accessible par mobile money, active "
            "automatiquement en cas de secheresse ou d'inondation.",
            "constraints": None,
            "required_skills": ["Micro-assurance", "Donnees climatiques", "Mobile money"],
            "deliverables": "Modele actuariel simplifie + parcours de souscription mobile.",
            "location": "Province du Kwilu",
        },
        {
            "title": "Solution de micro-assurance récolte pour les coopératives agricoles du Kwilu",
            "description": "Les coopératives partenaires perdent chaque saison une part importante de leurs récoltes face "
            "aux aléas climatiques, sans filet de sécurité financier.",
            "challenge": "Concevoir un produit de micro-assurance paramétrique accessible par Mobile Money, activé "
            "automatiquement en cas de sécheresse ou d'inondation.",
            "constraints": None,
            "required_skills": ["Micro-assurance", "Données climatiques", "Mobile Money"],
            "deliverables": "Modèle actuariel simplifié et parcours de souscription mobile.",
            "location": "Province du Kwilu",
        },
    ),
    (
        {
            "title": "Systeme de purification d'eau pour l'unite de transformation de manioc",
            "description": "Notre unite de transformation consomme un volume d'eau important dont la qualite doit etre "
            "garantie pour la securite alimentaire.",
            "challenge": "Concevoir un systeme de purification d'eau low-cost, adapte a une unite agro-industrielle de taille moyenne.",
            "constraints": None,
            "required_skills": ["Purification d'eau", "Securite alimentaire", "Capteurs connectes"],
            "deliverables": "Plan d'installation + estimation des couts d'exploitation.",
            "location": "Kinshasa/Mont-Ngafula",
        },
        {
            "title": "Système de purification d'eau pour l'unité de transformation de manioc",
            "description": "Notre unité de transformation consomme un volume d'eau important dont la qualité doit être "
            "garantie pour la sécurité alimentaire.",
            "challenge": "Concevoir un système de purification d'eau à bas coût, adapté à une unité agro-industrielle de taille moyenne.",
            "constraints": None,
            "required_skills": ["Purification d'eau", "Sécurité alimentaire", "Capteurs connectés"],
            "deliverables": "Plan d'installation et estimation des coûts d'exploitation.",
            "location": "Kinshasa/Mont-Ngafula",
        },
    ),
    (
        {
            "title": "Interoperabilite des API de paiement mobile money entre operateurs",
            "description": "Nos utilisateurs ne peuvent pas transferer facilement des fonds entre operateurs mobile money concurrents.",
            "challenge": "Concevoir une couche d'interoperabilite (API unifiee) permettant des transferts inter-operateurs "
            "securises et tracables.",
            "constraints": None,
            "required_skills": ["API financieres", "Cybersecurite", "Architecture microservices"],
            "deliverables": "Specification technique de l'API + preuve de concept.",
            "location": "Kinshasa/Gombe",
        },
        {
            "title": "Interopérabilité des API de paiement Mobile Money entre opérateurs",
            "description": "Nos utilisateurs ne peuvent pas transférer facilement des fonds entre opérateurs Mobile Money concurrents.",
            "challenge": "Concevoir une couche d'interopérabilité (API unifiée) permettant des transferts inter-opérateurs "
            "sécurisés et traçables.",
            "constraints": None,
            "required_skills": ["API financières", "Cybersécurité", "Architecture en microservices"],
            "deliverables": "Spécification technique de l'API et preuve de concept.",
            "location": "Kinshasa/Gombe",
        },
    ),
    (
        {
            "title": "Renforcement de la cybersecurite des transactions de paiement marchand",
            "description": "Une hausse des tentatives de fraude sur nos terminaux marchands nous impose de renforcer nos "
            "dispositifs de securite.",
            "challenge": "Auditer et renforcer le dispositif de detection de fraude en temps reel sur les transactions marchandes.",
            "constraints": "Information sensible, a ne pas diffuser publiquement avant la mise en oeuvre des correctifs.",
            "required_skills": ["Cybersecurite", "Detection de fraude", "Architecture financiere"],
            "deliverables": "Rapport d'audit confidentiel + plan de remediation priorise.",
            "location": "Kinshasa/Gombe",
        },
        {
            "title": "Renforcement de la cybersécurité des transactions de paiement marchand",
            "description": "Une hausse des tentatives de fraude sur nos terminaux marchands nous impose de renforcer nos "
            "dispositifs de sécurité.",
            "challenge": "Auditer et renforcer le dispositif de détection de fraude en temps réel sur les transactions marchandes.",
            "constraints": "Information sensible, à ne pas diffuser publiquement avant la mise en œuvre des correctifs.",
            "required_skills": ["Cybersécurité", "Détection de fraude", "Architecture financière"],
            "deliverables": "Rapport d'audit confidentiel et plan de remédiation priorisé.",
            "location": "Kinshasa/Gombe",
        },
    ),
    (
        {
            "title": "Chaine du froid pour la distribution de vaccins en zones rurales",
            "description": "Les ruptures de chaine du froid provoquent une perte significative de doses vaccinales dans "
            "les zones de sante eloignees.",
            "challenge": "Concevoir un dispositif de suivi de temperature en temps reel, low-cost, avec alerte automatique en cas de rupture.",
            "constraints": None,
            "required_skills": ["Chaine du froid", "IoT sante", "Logistique pharmaceutique"],
            "deliverables": "Prototype de capteur connecte + tableau de bord de suivi.",
            "location": "Tshopo et zones de sante rurales",
        },
        {
            "title": "Chaîne du froid pour la distribution de vaccins en zones rurales",
            "description": "Les ruptures de chaîne du froid provoquent une perte significative de doses vaccinales dans "
            "les zones de santé éloignées.",
            "challenge": "Concevoir un dispositif de suivi de température en temps réel, à bas coût, avec alerte automatique en cas de rupture.",
            "constraints": None,
            "required_skills": ["Chaîne du froid", "Objets connectés en santé", "Logistique pharmaceutique"],
            "deliverables": "Prototype de capteur connecté et tableau de bord de suivi.",
            "location": "Tshopo et zones de santé rurales",
        },
    ),
    (
        {
            "title": "Protocole de rehabilitation ergonomique post-traumatique pour sportifs de haut niveau",
            "description": "Nos centres de sante manquent de protocoles standardises de rehabilitation adaptes aux sportifs de haut niveau.",
            "challenge": "Elaborer un protocole de rehabilitation ergonomique fonde sur des donnees locales, applicable "
            "dans nos centres partenaires.",
            "constraints": None,
            "required_skills": ["Ergonomie", "Rehabilitation", "Medecine du sport"],
            "deliverables": "Protocole clinique valide + guide de formation du personnel.",
            "location": "Kinshasa/Lemba",
        },
        {
            "title": "Protocole de réhabilitation ergonomique post-traumatique pour sportifs de haut niveau",
            "description": "Nos centres de santé manquent de protocoles standardisés de réhabilitation adaptés aux sportifs de haut niveau.",
            "challenge": "Élaborer un protocole de réhabilitation ergonomique fondé sur des données locales, applicable "
            "dans nos centres partenaires.",
            "constraints": None,
            "required_skills": ["Ergonomie", "Réhabilitation", "Médecine du sport"],
            "deliverables": "Protocole clinique validé et guide de formation du personnel.",
            "location": "Kinshasa/Lemba",
        },
    ),
    (
        {
            "title": "Solution hybride solaire-diesel pour l'electrification des sites isoles du Nord-Kivu",
            "description": "Plusieurs localites du territoire de Rutshuru restent non raccordees au reseau electrique national.",
            "challenge": "Dimensionner et proposer une architecture de mini-reseau hybride solaire-diesel, avec un modele "
            "de gestion communautaire.",
            "constraints": None,
            "required_skills": ["Energie hybride", "Systemes photovoltaiques", "Gestion communautaire"],
            "deliverables": "Etude de dimensionnement + plan de gestion communautaire du mini-reseau.",
            "location": "Territoire de Rutshuru, Nord-Kivu",
        },
        {
            "title": "Solution hybride solaire-diesel pour l'électrification des sites isolés du Nord-Kivu",
            "description": "Plusieurs localités du territoire de Rutshuru restent non raccordées au réseau électrique national.",
            "challenge": "Dimensionner et proposer une architecture de mini-réseau hybride solaire-diesel, avec un modèle "
            "de gestion communautaire.",
            "constraints": None,
            "required_skills": ["Énergie hybride", "Systèmes photovoltaïques", "Gestion communautaire"],
            "deliverables": "Étude de dimensionnement et plan de gestion communautaire du mini-réseau.",
            "location": "Territoire de Rutshuru, Nord-Kivu",
        },
    ),
    (
        {
            "title": "Design de mobilier urbain en eco-materiaux recycles",
            "description": "Dans le cadre de nos sites d'implantation, nous souhaitons integrer du mobilier urbain "
            "valorisant les dechets de nos chantiers.",
            "challenge": "Concevoir une gamme de mobilier urbain fabrique a partir de materiaux recycles issus de nos chantiers energetiques.",
            "constraints": None,
            "required_skills": ["Design produit", "Eco-materiaux", "Fabrication locale"],
            "deliverables": "Portfolio de concepts + prototype d'un element de mobilier.",
            "location": "Goma, Nord-Kivu",
        },
        {
            "title": "Design de mobilier urbain en éco-matériaux recyclés",
            "description": "Dans le cadre de nos sites d'implantation, nous souhaitons intégrer du mobilier urbain "
            "valorisant les déchets de nos chantiers.",
            "challenge": "Concevoir une gamme de mobilier urbain fabriqué à partir de matériaux recyclés issus de nos chantiers énergétiques.",
            "constraints": None,
            "required_skills": ["Conception de produits", "Éco-matériaux", "Fabrication locale"],
            "deliverables": "Portfolio de concepts et prototype d'un élément de mobilier.",
            "location": "Goma, Nord-Kivu",
        },
    ),
    (
        {
            "title": "Etude d'impact social et gouvernance communautaire autour des sites miniers",
            "description": "Nos sites d'exploitation sont situes a proximite de communautes locales dont les attentes "
            "doivent etre mieux documentees.",
            "challenge": "Realiser une etude d'impact social et proposer un dispositif de gouvernance communautaire perenne.",
            "constraints": "Donnees communautaires sensibles, diffusion restreinte aux evaluateurs et candidats presélectionnés.",
            "required_skills": ["Gouvernance publique", "Mediation sociale", "Etudes d'impact"],
            "deliverables": "Rapport d'etude d'impact + dispositif de gouvernance propose.",
            "location": "Haut-Katanga",
        },
        {
            "title": "Étude d'impact social et gouvernance communautaire autour des sites miniers",
            "description": "Nos sites d'exploitation sont situés à proximité de communautés locales dont les attentes "
            "doivent être mieux documentées.",
            "challenge": "Réaliser une étude d'impact social et proposer un dispositif de gouvernance communautaire pérenne.",
            "constraints": "Données communautaires sensibles, diffusion restreinte aux évaluateurs et candidats présélectionnés.",
            "required_skills": ["Gouvernance publique", "Médiation sociale", "Études d'impact"],
            "deliverables": "Rapport d'étude d'impact et dispositif de gouvernance proposé.",
            "location": "Haut-Katanga",
        },
    ),
    (
        {
            "title": "Recuperation du cobalt residuel dans les rejets de lixiviation du site de Kolwezi",
            "description": "Nos rejets de lixiviation contiennent encore une fraction de cobalt que le circuit actuel ne "
            "recupere pas, et leur volume croit avec la production de cathodes de cuivre.",
            "challenge": "Concevoir et chiffrer un procede de recuperation du cobalt residuel (precipitation selective, "
            "resines ou bio-lixiviation) adapte aux teneurs et aux volumes du site, avec un bilan "
            "environnemental favorable.",
            "constraints": "Integration au circuit hydrometallurgique existant sans arret de production ; reactifs "
            "disponibles aupres de fournisseurs du Lualaba.",
            "required_skills": ["Hydrometallurgie", "Genie des procedes", "Analyse technico-economique"],
            "deliverables": "Etude de faisabilite, essais de laboratoire sur echantillons fournis et chiffrage d'une unite pilote.",
            "location": "Kolwezi, Lualaba",
        },
        {
            "title": "Récupération du cobalt résiduel dans les rejets de lixiviation du site de Kolwezi",
            "description": "Nos rejets de lixiviation contiennent encore une fraction de cobalt que le circuit actuel ne "
            "récupère pas, et leur volume croît avec la production de cathodes de cuivre.",
            "challenge": "Concevoir et chiffrer un procédé de récupération du cobalt résiduel (précipitation sélective, "
            "résines ou bio-lixiviation) adapté aux teneurs et aux volumes du site, avec un bilan "
            "environnemental favorable.",
            "constraints": "Intégration au circuit hydrométallurgique existant sans arrêt de production ; réactifs "
            "disponibles auprès de fournisseurs du Lualaba.",
            "required_skills": ["Hydrométallurgie", "Génie des procédés", "Analyse technico-économique"],
            "deliverables": "Étude de faisabilité, essais de laboratoire sur échantillons fournis et chiffrage d'une unité pilote.",
            "location": "Kolwezi, Lualaba",
        },
    ),
    (
        {
            "title": "Fabrication locale des pieces d'usure des broyeurs a boulets",
            "description": "Les revetements et boulets de broyage sont importes, avec des delais de livraison de 10 a 14 "
            "semaines qui imposent des stocks de securite couteux.",
            "challenge": "Identifier les pieces d'usure fabricables par des ateliers et fonderies de la province et "
            "definir le cahier des charges, les controles qualite et l'accompagnement necessaires pour les "
            "qualifier.",
            "constraints": "Tenue a l'abrasion au moins equivalente aux pieces importees ; tracabilite des coulees.",
            "required_skills": ["Metallurgie", "Maintenance industrielle", "Sous-traitance locale"],
            "deliverables": "Cartographie des fournisseurs locaux, cahier des charges technique et plan de qualification.",
            "location": "Kolwezi, Lualaba",
        },
        {
            "title": "Fabrication locale des pièces d'usure des broyeurs à boulets",
            "description": "Les revêtements et boulets de broyage sont importés, avec des délais de livraison de 10 à 14 "
            "semaines qui imposent des stocks de sécurité coûteux.",
            "challenge": "Identifier les pièces d'usure fabricables par des ateliers et fonderies de la province et "
            "définir le cahier des charges, les contrôles qualité et l'accompagnement nécessaires pour les "
            "qualifier.",
            "constraints": "Tenue à l'abrasion au moins équivalente aux pièces importées ; traçabilité des coulées.",
            "required_skills": ["Métallurgie", "Maintenance industrielle", "Sous-traitance locale"],
            "deliverables": "Cartographie des fournisseurs locaux, cahier des charges technique et plan de qualification.",
            "location": "Kolwezi, Lualaba",
        },
    ),
]


def accentuate_demo_problems(apps, schema_editor):
    Problem = apps.get_model("problems", "Problem")
    updated = 0
    for before, after in DEMO_PROBLEM_TEXTS:
        updated += Problem.objects.filter(title=before["title"], description=before["description"]).update(**after)
    if updated:
        print(f"\n  Problematiques de demonstration : {updated} texte(s) accentue(s).")  # noqa: T201


class Migration(migrations.Migration):
    dependencies = [
        ("guichets", "0004_dossier_v18_guichets"),
        ("problems", "0001_initial"),
    ]

    operations = [migrations.RunPython(accentuate_demo_problems, migrations.RunPython.noop)]
