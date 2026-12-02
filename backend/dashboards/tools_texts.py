"""
Rubrique « Vos outils » : textes du dossier des contenus v7.5 (Partie C, p. 167 a 206), repris a l'identique.

Fichier genere a partir du texte du dossier (`docs/contenus/dossier-v7.5.txt`) puis relu ; la conformite mot pour
mot est verifiee par `dashboards/tests/test_v75.py`. Aucune logique ici : liens, statut personnel et badge « Nouveau »
sont dans `dashboards/tools.py`.

- `TOOLS_WELCOME[profil]` : message d'accueil de la rubrique (titre, paragraphe, regle commune).
- `TOOL_CARDS[profil]` : une carte par outil, (code, titre, sept rubriques dans l'ordre de `RUBRIQUES`).
"""

RUBRIQUES = (
    "Sigle et signification",
    "À quoi ça sert",
    "Ce que ça mesure",
    "Qui renseigne, qui vérifie",
    "Qui voit quoi",
    "Quand",
    "Pourquoi c'est utile pour vous",
)

TOOLS_WELCOME: dict[str, dict] = {
    "candidat": {
        "title": "Vos outils, {prenom}",
        "paragraphs": [
            "Voici les outils de votre parcours. Chacun vous dit ce qu'il mesure, qui le remplit, qui voit vos résultats et pourquoi "
            "il vous est utile. Vos données ne servent qu'à votre projet et à l'amélioration du Programme.",
        ],
    },
    "pme": {
        "title": "Vos outils, {entreprise}",
        "paragraphs": [
            "Ces outils vous aident à prouver que vous êtes une entreprise congolaise réelle, conforme et fiable, à défendre votre "
            "prix et à être traitée équitablement par vos grands clients.",
        ],
    },
    "donneur-ordre": {
        "title": "Vos outils, {entreprise}",
        "paragraphs": [
            "Ces outils vous aident à décider quoi localiser et avec qui, à prouver votre conformité aux Lois n° 26/017 et n° 26/018 "
            "et à entendre ce que vivent vos fournisseurs et les communautés autour de vos sites.",
        ],
    },
    "encadreur": {
        "title": "Vos outils, Professeur {nom}",
        "paragraphs": [
            "Ces outils vous aident à suivre la progression de vos étudiants et à améliorer votre encadrement.",
        ],
    },
    "laboratoire": {
        "title": "Vos outils, {laboratoire}",
        "paragraphs": [
            "Ces outils vous permettent de suivre les projets que vous accueillez et de documenter leur maturité.",
        ],
    },
    "detenteur": {
        "title": "Vos outils, {nom_detenteur}",
        "paragraphs": [
            "Ces outils vous aident à vérifier qu'une production locale sous licence serait compétitive et à choisir des partenaires "
            "congolais fiables.",
        ],
    },
    "partenaire": {
        "title": "Vos outils, {partenaire}",
        "paragraphs": [
            "Les entreprises accompagnées peuvent partager avec vous, par un lien sécurisé, les preuves de leur sérieux.",
        ],
    },
    "institution": {
        "title": "Vos outils, {institution}",
        "paragraphs": [
            "Les autorités ont un accès permanent aux indicateurs agrégés du Programme. Les acheteurs publics disposent en plus des "
            "outils d'achat, pour leurs propres achats. Aucun de ces outils ne se substitue aux contrôles de l'ARSP ni des autres "
            "autorités.",
        ],
    },
    "particulier": {
        "title": "Vos outils, {prenom}",
        "paragraphs": [
            "Votre profil ne comporte pas de classeur d'évaluation. Vous pouvez suivre les résultats du Programme que vous soutenez "
            "et vérifier les documents qu'on vous présente.",
        ],
    },
    "parrain": {
        "title": "Vos outils, {titre_nom}",
        "paragraphs": [
            "Conformément à la Charte du Collège, vous n'avez accès à aucun dossier individuel. Vous disposez des indicateurs qui "
            "vous permettent de veiller sur le Programme.",
        ],
    },
}

COMMON_RULE = (
    "Règle commune : celui qui est évalué fournit les données, un tiers les vérifie, un organe distinct décide ; aucun "
    "résultat portant sur moins de 5 personnes ou entreprises n'est communiqué en dehors de l'équipe chargée du suivi."
)

TOOL_CARDS: dict[str, list[tuple[str, str, tuple[str, ...]]]] = {
    "candidat": [
        (
            "viabilite",
            "Calculateur de viabilité (TCO étudiant)",
            (
                "Calculateur de viabilité (TCO étudiant)",
                "Estimer si la solution que vous étudiez serait compétitive face à l'importé.",
                "Le coût de production local estimé comparé au coût complet de l'importé.",
                "Vous le remplissez ; votre encadreur le consulte et le commente.",
                "Vous, votre encadreur et le laboratoire d'accueil du projet.",
                "Pendant l'année de recherche ; il nourrit la section 10 du plan de recherche et la section 8 du mémoire.",
                "Vous saurez tôt si votre solution a une chance face à l'importé, et vous aurez un argument chiffré devant le Jury Spécial.",
            ),
        ),
        (
            "trl-dti",
            "Grille TRL (GCL-TRL-2026-01) et Modèle de DTI (GCL-DTI-2026-01)",
            (
                "Grille TRL (GCL-TRL-2026-01) et Modèle de DTI (GCL-DTI-2026-01)",
                "Établir, preuves à l'appui, le niveau de maturité réel de la solution (TRL), et décrire comment elle sera produite ou "
                "délivrée (DTI).",
                "Grille TRL : 9 niveaux, chacun avec ses critères (version produit ou service) ; un niveau est atteint quand tous ses "
                "critères et ceux des niveaux inférieurs sont remplis. DTI : implantation, description technique, nomenclature avec part "
                "locale, gamme, plan de contrôle qualité, AMDEC, sécurité et environnement, mise en service, coût d'industrialisation.",
                "L'étudiant-chercheur remplit la grille, le registre des preuves, le modèle de DTI et son classeur ; l'encadreur valide ;"
                " le cabinet indépendant, désigné et payé par l'Incubateur, certifie le TRL dans la feuille « Certification » ; le Jury "
                "Spécial évalue.",
                "L'équipe du projet, l'entreprise partenaire, le cabinet indépendant et le Jury Spécial ; le DTI est protégé par le "
                "Règlement de la propriété intellectuelle.",
                "TRL de départ à la note de cadrage (J2) ; TRL 5 et DTI préliminaire au mois 12 (J4) ; TRL 6 et DTI complet en année 2, "
                "avant la commande ferme.",
                "Le niveau TRL rend votre progression visible et crédible ; le DTI prépare la création de votre entreprise.",
            ),
        ),
        (
            "evaluation-encadrement",
            "Évaluation anonyme de l'encadrement",
            (
                "Évaluation anonyme de l'encadrement",
                "Dire, sans risque, si l'encadrement, le laboratoire, la bourse et l'Incubateur ont été à la hauteur.",
                "Huit questions de 1 à 5 : disponibilité, conseils, accès au terrain, essais, respect, bourse, réactivité de "
                "l'Incubateur, recommandation.",
                "Les étudiants répondent sur la plateforme, sans lien avec leur identifiant.",
                "Un encadreur reçoit sa moyenne à partir de 3 répondants ; l'université, à partir de 5. Personne ne voit une réponse "
                "individuelle.",
                "En fin d'année 1 et en fin de parcours.",
                "Votre avis améliore l'encadrement des étudiants qui viendront après vous, sans aucun risque pour vous.",
            ),
        ),
        (
            "enquete-anciens",
            "Enquête de suivi des anciens bénéficiaires",
            (
                "Enquête de suivi des anciens bénéficiaires",
                "Mesurer ce que le Programme a réellement changé dans votre parcours, et l'améliorer pour les suivants.",
                "Votre situation à 12, 24 et 36 mois : entreprise, emploi, études ; pour une MPME, effectif, activité, commande ferme.",
                "Vous répondez volontairement ; la Cellule suivi-évaluation met à jour les données.",
                "La Cellule seule pour les réponses ; seuls des indicateurs agrégés sont publiés, jamais pour un groupe de moins de 5.",
                "12, 24 et 36 mois après la décision du Jury Spécial ou la sortie du Parcours MPME.",
                "Vos réponses montrent ce que vaut le Programme et nous aident à mieux accompagner les promotions suivantes.",
            ),
        ),
        (
            "rup",
            "RUP : Registre unique des plaintes et signalements (rubrique « Signaler »)",
            (
                "RUP : Registre unique des plaintes et signalements (rubrique « Signaler »)",
                "Signaler un problème (harcèlement, corruption, retard de paiement, nuisance, qualité, données) et savoir qu'il sera "
                "suivi dans des délais connus.",
                "Le délai d'accusé de réception (48 heures) et le délai de traitement de chaque dossier ; le bilan annuel par catégorie.",
                "Un référent plaintes enregistre ; l'organe compétent traite (Cellule Éthique et Équité, Cellule anticorruption, Cellule "
                "du Registre, équipe du Label, Incubateur).",
                "Aucun nom n'apparaît dans le registre. Seul l'organe compétent connaît votre identité ; vous pouvez signaler "
                "anonymement. Le rapport annuel publie un bilan anonymisé.",
                "À tout moment. Pour une personne majeure victime de harcèlement, la plainte pénale reste à son choix ; si un mineur est "
                "concerné, les faits sont signalés aux autorités.",
                "Vous êtes protégé : aucune difficulté ne reste sans réponse, et vous n'êtes jamais seul. La ligne d'écoute reste ouverte"
                " 24 h/24.",
            ),
        ),
    ],
    "pme": [
        (
            "ivp-mpme",
            "Grille IVP-MPME version 4 : diagnostic de la MPME",
            (
                "Grille IVP-MPME version 4 : diagnostic de la MPME",
                "Connaître votre niveau, vos points forts et vos priorités ; c'est la porte d'entrée de l'Attestation GCL.",
                "Cinq piliers sur 100 points : capital et gouvernance (20), emploi et travail décent (25), capacité industrielle (20), "
                "chaîne de valeur locale (20), santé, sécurité et communautés (15) ; classes A ≥ 85, B 60-84, C 35-59, D < 35.",
                "Vous faites l'autodiagnostic ; les auditeurs de l'Incubateur vérifient sur pièces et sur site ; le Jury Spécial décide "
                "l'Attestation (classes A et B).",
                "Vous voyez votre autodiagnostic et votre rapport d'audit complet. Vos clients voient seulement votre classe et la "
                "validité de votre Attestation. Le public peut vérifier l'Attestation en ligne. Votre autodiagnostic reste privé tant que"
                " vous ne le soumettez pas.",
                "À l'entrée du Parcours MPME, à l'audit d'Attestation, puis à chaque suivi annuel ; renouvellement tous les deux ans.",
                "Vous savez exactement ce qui vous sépare de l'Attestation GCL, et vos clients ont une preuve indépendante de votre sérieux.",
            ),
        ),
        (
            "rpr",
            "RPR : Registre GCL de la propriété réelle",
            (
                "RPR : Registre GCL de la propriété réelle",
                "Prouver que votre entreprise est réellement détenue et dirigée par des Congolais, et écarter tout soupçon de prête-nom.",
                "La chaîne complète de détention, la part congolaise réelle (51 % au moins, ou le seuil de votre secteur), la direction "
                "effective et le versement des dividendes.",
                "Vous déclarez sous serment ; la Cellule du Registre vérifie ; un Comité de recours examine les contestations.",
                "Le public voit une fiche sans aucun nom de personne. Un donneur d'ordre ne voit votre dossier complet que pour un marché"
                " précis, sous engagement de confidentialité, et vous en êtes informé. Vous pouvez demander la liste des consultations.",
                "À l'inscription ; toute modification dans les 30 jours ; confirmation chaque année.",
                "Votre fiche publique rassure les acheteurs et les banques ; elle vous protège contre la concurrence déloyale des prête-noms.",
            ),
        ),
        (
            "tco-mpme",
            "Argumentaire TCO MPME : coût total de possession",
            (
                "Argumentaire TCO MPME : coût total de possession",
                "Comparer le coût réel d'un produit importé et d'un produit local, et non seulement le prix sur facture.",
                "Six facteurs du Livre Blanc et quatre surcoûts : pertes et attentes aux frontières, contrôle qualité et lots refusés, "
                "acompte, risque de change.",
                "Vous la remplissez avec vos propres prix ; outil indicatif, en attente de revue indépendante.",
                "Vous seul : elle contient vos prix. Vous pouvez joindre son rapport à une offre ou à un dossier.",
                "Avant chaque décision d'achat ou chaque offre ; à refaire quand les prix ou le change évoluent.",
                "Vous montrez à l'acheteur ce que votre offre lui fait économiser par rapport à l'importé, au-delà du prix affiché.",
            ),
        ),
        (
            "bdf",
            "BDF : Baromètre des fournisseurs",
            (
                "BDF : Baromètre des fournisseurs",
                "Donner votre avis, sans risque, sur vos grands clients : paiement, respect du contrat, loyauté, accompagnement, dialogue.",
                "Douze questions notées de 1 à 5 ; retard moyen de paiement ; une question de signalement qui n'entre pas dans la note.",
                "Vous répondez anonymement ; la Cellule suivi-évaluation de l'Incubateur tient les réponses.",
                "Le donneur d'ordre ne sait jamais qui a répondu ; il reçoit sa note seulement à partir de 5 réponses. Personne ne voit "
                "vos réponses individuelles.",
                "Une fois par an, et à tout moment après la fin d'un contrat.",
                "Pour la première fois, vous pouvez dire comment vos clients vous traitent, sans craindre de perdre un marché ; un client"
                " mal noté est audité.",
            ),
        ),
        (
            "feq",
            "FEQ : Fiche annuelle environnement et qualité",
            (
                "FEQ : Fiche annuelle environnement et qualité",
                "Suivre vos consommations, vos déchets et la qualité livrée à vos clients, pour progresser et rassurer vos clients.",
                "Électricité, gazole, solaire, eau, déchets, CO2 du gazole estimé ; lots refusés, réclamations, retours sous garantie, "
                "durée de vie des produits. Ces mesures n'entrent dans aucun score.",
                "Vous la remplissez ; les auditeurs vérifient un échantillon de pièces au suivi annuel.",
                "Vous et les auditeurs. Avec votre accord, un client voit les indicateurs de qualité qui le concernent. Le Programme ne "
                "publie que des totaux par secteur et par province.",
                "Une fois par an, avec le dossier de suivi annuel de l'Attestation.",
                "Vous réduisez vos coûts d'énergie et vos pertes, et vous montrez à vos clients la qualité que vous livrez.",
            ),
        ),
        (
            "qsp",
            "QSP : Questionnaire anonyme des salariés",
            (
                "QSP : Questionnaire anonyme des salariés",
                "Vérifier auprès de vos salariés ce que vous déclarez sur l'emploi et le travail décent.",
                "Dix questions : salaire à date et au bon montant, paiement traçable, CNSS, contrat, heures supplémentaires, équipements "
                "de protection, formation, liberté de parole, respect.",
                "Les auditeurs le recueillent hors de la présence de la direction ; vous n'y participez pas. Dans une MPME de moins de 10"
                " salariés, il est remplacé par des entretiens confidentiels.",
                "Vous recevez la note globale et les points à améliorer, jamais les réponses. Vos clients ne voient rien.",
                "Pendant l'audit d'Attestation, puis à chaque suivi annuel.",
                "Des salariés bien traités restent et travaillent mieux ; le questionnaire confirme ce que vous déclarez et renforce "
                "votre Attestation.",
            ),
        ),
        (
            "iit",
            "IIT : Indice d'intégrité et de transparence",
            (
                "IIT : Indice d'intégrité et de transparence",
                "Écarter la corruption, les prête-noms et la fraude avant toute commande ferme : c'est un disjoncteur.",
                "Cinq piliers sur 100 points : bénéficiaires effectifs (25), passation des marchés (20), traçabilité bancaire (20), "
                "dispositif d'alerte (20), antécédents et audits (15). Deux verrous rendent la note nulle : prête-nom, paiement occulte. "
                "Moins de 35 : bloqué ; 35 à 59 : recevable sous condition ; 60 et plus : recevable.",
                "Vous fournissez les pièces ; un auditeur indépendant, désigné par la Coordination et payé par l'Incubateur, attribue les"
                " notes. Les critères inadaptés à une petite MPME sont marqués « sans objet ».",
                "Vous et l'auditeur voyez le détail ; l'organe qui instruit voit la note et la décision ; votre partenaire voit seulement"
                " la décision. Rien n'est publié.",
                "À l'instruction d'un dossier de commande ferme, de Cash-Flow Direct ou de Label ; puis tous les deux ans.",
                "Une note d'intégrité solide vous ouvre la commande ferme et Cash-Flow Direct, et vous distingue des concurrents douteux.",
            ),
        ),
        (
            "isf-mpme",
            "ISF : Indice de Solidité et de Fiabilité (vu par la MPME)",
            (
                "ISF : Indice de Solidité et de Fiabilité (vu par la MPME)",
                "Comprendre comment les grandes entreprises évaluent leurs fournisseurs, et vous y préparer.",
                "Une note sur 100 : conformité, finances, capacité, exécution, valeur locale.",
                "Le donneur d'ordre la remplit pour ses propres achats.",
                "Le donneur d'ordre seul ; vous pouvez lui demander votre note et ses motifs, pour pouvoir les corriger.",
                "Au référencement, avant un marché, après exécution.",
                "Vous savez ce que les acheteurs regardent, et vous pouvez corriger une note injuste.",
            ),
        ),
        (
            "rup",
            "RUP : Registre unique des plaintes et signalements (rubrique « Signaler »)",
            (
                "RUP : Registre unique des plaintes et signalements (rubrique « Signaler »)",
                "Signaler un problème (harcèlement, corruption, retard de paiement, nuisance, qualité, données) et savoir qu'il sera "
                "suivi dans des délais connus.",
                "Le délai d'accusé de réception (48 heures) et le délai de traitement de chaque dossier ; le bilan annuel par catégorie.",
                "Un référent plaintes enregistre ; l'organe compétent traite (Cellule Éthique et Équité, Cellule anticorruption, Cellule "
                "du Registre, équipe du Label, Incubateur).",
                "Aucun nom n'apparaît dans le registre. Seul l'organe compétent connaît votre identité ; vous pouvez signaler "
                "anonymement. Le rapport annuel publie un bilan anonymisé.",
                "À tout moment. Pour une personne majeure victime de harcèlement, la plainte pénale reste à son choix ; si un mineur est "
                "concerné, les faits sont signalés aux autorités.",
                "Un retard de paiement, une pression, une demande de pot-de-vin : vous pouvez le signaler, anonymement si vous le souhaitez.",
            ),
        ),
    ],
    "donneur-ordre": [
        (
            "tco-donneur-ordre",
            "Calculateur TCO donneur d'ordre (biens, services, consultance)",
            (
                "Calculateur TCO donneur d'ordre (biens, services, consultance)",
                "Comparer le coût réel d'un produit importé et d'un produit local, et non seulement le prix sur facture.",
                "Six facteurs du Livre Blanc et quatre surcoûts : pertes et attentes aux frontières, contrôle qualité et lots refusés, "
                "acompte, risque de change.",
                "Vous la remplissez avec vos propres prix ; outil indicatif, en attente de revue indépendante.",
                "Vous seul : elle contient vos prix. Vous pouvez joindre son rapport à une offre ou à un dossier.",
                "Avant chaque décision d'achat ou chaque offre ; à refaire quand les prix ou le change évoluent.",
                "Vous défendez vos achats locaux devant votre direction financière avec un coût réel, et non un prix facial.",
            ),
        ),
        (
            "iiac",
            "IIAC : Matrice d'Intégration industrielle, d'Absorption et de Capacité",
            (
                "IIAC : Matrice d'Intégration industrielle, d'Absorption et de Capacité",
                "Savoir quoi localiser, combien et quand, pour bâtir votre plan triennal.",
                "Chaque catégorie d'achat : potentiel de localisation, capacité locale, trajectoire sur trois ans.",
                "Vous la remplissez, avec l'appui du Programme si vous le souhaitez.",
                "Vous seul. Les autorités n'ont pas accès aux classeurs IIAC.",
                "À la préparation du plan triennal ; mise à jour au moins une fois par an.",
                "Votre plan triennal repose sur des achats réellement localisables, au bon rythme.",
            ),
        ),
        (
            "isf",
            "ISF : Indice de Solidité et de Fiabilité des sous-traitants",
            (
                "ISF : Indice de Solidité et de Fiabilité des sous-traitants",
                "Choisir avec qui sous-traiter, fournisseur par fournisseur.",
                "Une note sur 100 : conformité, finances, capacité, exécution, valeur locale.",
                "Votre service achats la remplit et justifie chaque note par écrit ; aucune décision défavorable ne repose sur le seul "
                "ISF, qui ne vaut jamais preuve d'une infraction.",
                "Vous seul. Le fournisseur noté peut vous demander sa note et ses motifs. Les autorités n'ont pas accès aux classeurs ISF.",
                "Au référencement, avant l'attribution d'un marché, après exécution ; au moins une fois par an (proposition).",
                "Vous réduisez le risque de défaillance de vos sous-traitants et vous documentez vos choix.",
            ),
        ),
        (
            "score-gcl",
            "Score GCL : Grille IVP du plan de conformité",
            (
                "Score GCL : Grille IVP du plan de conformité",
                "Mesurer et prouver votre conformité aux Lois n° 26/017 et n° 26/018 ; c'est la base du Label Génération Contenu Local.",
                "Quatre piliers de 25 points, dont les cadres nationaux et la diaspora, les marchés inclusifs (jeunes, femmes, personnes "
                "vivant avec un handicap), la sous-traitance locale et les délais de paiement.",
                "Vous la renseignez ; des auditeurs indépendants, désignés et payés par l'Incubateur, vérifient ; l'Incubateur délivre le"
                " Label aux classes A et B.",
                "Vous et les auditeurs voyez tout ; vos pièces commerciales restent confidentielles. Le public voit le statut de votre "
                "Label (valide, suspendu, retiré, expiré). Les autorités voient des données agrégées par secteur.",
                "À la demande de Label, au suivi annuel, au renouvellement tous les deux ans.",
                "Le Label prouve votre engagement auprès des autorités, de vos actionnaires et de vos financeurs ; il est exigé pour "
                "Cash-Flow Direct.",
            ),
        ),
        (
            "iit",
            "IIT : Indice d'intégrité et de transparence",
            (
                "IIT : Indice d'intégrité et de transparence",
                "Écarter la corruption, les prête-noms et la fraude avant toute commande ferme : c'est un disjoncteur.",
                "Cinq piliers sur 100 points : bénéficiaires effectifs (25), passation des marchés (20), traçabilité bancaire (20), "
                "dispositif d'alerte (20), antécédents et audits (15). Deux verrous rendent la note nulle : prête-nom, paiement occulte. "
                "Moins de 35 : bloqué ; 35 à 59 : recevable sous condition ; 60 et plus : recevable.",
                "Vous fournissez les pièces ; un auditeur indépendant, désigné par la Coordination et payé par l'Incubateur, attribue les"
                " notes. Les critères inadaptés à une petite MPME sont marqués « sans objet ».",
                "Vous et l'auditeur voyez le détail de votre propre évaluation ; pour vos fournisseurs, vous ne voyez que la décision "
                "(recevable, recevable sous condition, bloqué). Rien n'est publié.",
                "À l'instruction d'un dossier de commande ferme, de Cash-Flow Direct ou de Label ; puis tous les deux ans.",
                "Vous vous protégez contre la corruption dans votre chaîne d'achats, et vous protégez votre réputation.",
            ),
        ),
        (
            "bdf-resultats",
            "Vos résultats au BDF : Baromètre des fournisseurs",
            (
                "Vos résultats au BDF : Baromètre des fournisseurs",
                "Savoir ce que vos fournisseurs pensent de vous : paiements, respect des contrats, loyauté, accompagnement.",
                "Votre note sur 100, vos notes par axe et le retard moyen de paiement déclaré.",
                "Les MPME répondent anonymement ; l'Incubateur calcule.",
                "Vous recevez votre résultat à partir de 5 réponses ; jamais l'identité des MPME. Les auditeurs du Label reçoivent le "
                "même résultat.",
                "Une fois par an, trois mois avant le suivi annuel de votre Label.",
                "Vous repérez les pratiques internes qui fragilisent vos fournisseurs (retards de paiement, annulations) avant qu'elles "
                "ne vous coûtent des défaillances.",
            ),
        ),
        (
            "iac-resultats",
            "Vos résultats à l'IAC : Baromètre citoyen",
            (
                "Vos résultats à l'IAC : Baromètre citoyen",
                "Entendre ce que vivent les communautés autour de vos sites, avant que les tensions ne s'aggravent.",
                "Cinq axes sur 100 : confiance et consentement, engagements sociaux, emploi des jeunes riverains, nuisances et terres, "
                "doléances.",
                "Riverains et ouvriers répondent à des enquêteurs bénévoles ; un superviseur indépendant, payé par l'Incubateur, garantit"
                " la collecte.",
                "Vous recevez votre note et vos résultats par axe, jamais les réponses individuelles. Après 30 jours de procédure "
                "contradictoire, la classe (A à D) de chaque site est publiée si plus de 30 ménages ont été interrogés.",
                "Une campagne par an et par site (proposition).",
                "Vous anticipez les conflits sociaux et vous mesurez l'effet réel de vos engagements sociaux.",
            ),
        ),
        (
            "confrontations",
            "Les confrontations automatiques",
            (
                "Les confrontations automatiques",
                "Vérifier que ce que vous déclarez correspond à ce que vivent vos fournisseurs et les communautés.",
                "L'écart entre votre Score GCL et vos notes au BDF et à l'IAC.",
                "Calculées par le Programme.",
                "Vous et les auditeurs du Label.",
                "Au suivi annuel ; un écart d'au moins 30 points déclenche un audit approfondi, après que vous avez pu vous expliquer.",
                "Vous savez où votre perception diffère de celle de vos partenaires, et vous pouvez agir avant l'audit.",
            ),
        ),
        (
            "rpr",
            "RPR : Registre GCL de la propriété réelle",
            (
                "RPR : Registre GCL de la propriété réelle",
                "Vérifier qu'un sous-traitant est une société à capitaux congolais réelle.",
                "La chaîne complète de détention, la part congolaise réelle (51 % au moins, ou le seuil de votre secteur), la direction "
                "effective et le versement des dividendes.",
                "Vous déclarez sous serment ; la Cellule du Registre vérifie ; un Comité de recours examine les contestations.",
                "Vous voyez la fiche publique de chaque MPME ; le dossier complet seulement pour un marché précis, sous engagement de "
                "confidentialité, la MPME en étant informée.",
                "À l'inscription ; toute modification dans les 30 jours ; confirmation chaque année.",
                "Vous vérifiez la propriété réelle de vos sous-traitants avant de leur confier un marché réservé.",
            ),
        ),
        (
            "rup",
            "RUP : Registre unique des plaintes et signalements (rubrique « Signaler »)",
            (
                "RUP : Registre unique des plaintes et signalements (rubrique « Signaler »)",
                "Signaler un problème (harcèlement, corruption, retard de paiement, nuisance, qualité, données) et savoir qu'il sera "
                "suivi dans des délais connus.",
                "Le délai d'accusé de réception (48 heures) et le délai de traitement de chaque dossier ; le bilan annuel par catégorie.",
                "Un référent plaintes enregistre ; l'organe compétent traite (Cellule Éthique et Équité, Cellule anticorruption, Cellule "
                "du Registre, équipe du Label, Incubateur).",
                "Aucun nom n'apparaît dans le registre. Seul l'organe compétent connaît votre identité ; vous pouvez signaler "
                "anonymement. Le rapport annuel publie un bilan anonymisé.",
                "À tout moment. Pour une personne majeure victime de harcèlement, la plainte pénale reste à son choix ; si un mineur est "
                "concerné, les faits sont signalés aux autorités.",
                "Vous pouvez signaler une tentative de corruption ou une fraude, y compris d'un fournisseur.",
            ),
        ),
    ],
    "encadreur": [
        (
            "viabilite",
            "Calculateur de viabilité (TCO étudiant)",
            (
                "Calculateur de viabilité (TCO étudiant)",
                "Estimer si la solution que vous étudiez serait compétitive face à l'importé.",
                "Le coût de production local estimé comparé au coût complet de l'importé.",
                "Vos étudiants le remplissent ; vous le consultez et le commentez.",
                "Vos étudiants, vous-même et le laboratoire d'accueil.",
                "Pendant l'année de recherche ; il nourrit la section 10 du plan de recherche et la section 8 du mémoire.",
                "Vous aidez vos étudiants à confronter leur solution à la réalité économique.",
            ),
        ),
        (
            "trl-dti",
            "Grille TRL (GCL-TRL-2026-01) et Modèle de DTI (GCL-DTI-2026-01)",
            (
                "Grille TRL (GCL-TRL-2026-01) et Modèle de DTI (GCL-DTI-2026-01)",
                "Établir, preuves à l'appui, le niveau de maturité réel de la solution (TRL), et décrire comment elle sera produite ou "
                "délivrée (DTI).",
                "Grille TRL : 9 niveaux, chacun avec ses critères (version produit ou service) ; un niveau est atteint quand tous ses "
                "critères et ceux des niveaux inférieurs sont remplis. DTI : implantation, description technique, nomenclature avec part "
                "locale, gamme, plan de contrôle qualité, AMDEC, sécurité et environnement, mise en service, coût d'industrialisation.",
                "L'étudiant-chercheur remplit la grille, le registre des preuves, le modèle de DTI et son classeur ; l'encadreur valide ;"
                " le cabinet indépendant, désigné et payé par l'Incubateur, certifie le TRL dans la feuille « Certification » ; le Jury "
                "Spécial évalue.",
                "L'équipe du projet, l'entreprise partenaire, le cabinet indépendant et le Jury Spécial ; le DTI est protégé par le "
                "Règlement de la propriété intellectuelle.",
                "TRL de départ à la note de cadrage (J2) ; TRL 5 et DTI préliminaire au mois 12 (J4) ; TRL 6 et DTI complet en année 2, "
                "avant la commande ferme.",
                "Vous validez une progression mesurable ; la certification indépendante protège la valeur de votre encadrement.",
            ),
        ),
        (
            "evaluation-encadrement",
            "Évaluation anonyme de l'encadrement",
            (
                "Évaluation anonyme de l'encadrement",
                "Dire, sans risque, si l'encadrement, le laboratoire, la bourse et l'Incubateur ont été à la hauteur.",
                "Huit questions de 1 à 5 : disponibilité, conseils, accès au terrain, essais, respect, bourse, réactivité de "
                "l'Incubateur, recommandation.",
                "Les étudiants répondent sur la plateforme, sans lien avec leur identifiant.",
                "Vous recevez votre moyenne à partir de 3 répondants, cumulés sur plusieurs promotions si nécessaire ; jamais une réponse"
                " individuelle.",
                "En fin d'année 1 et en fin de parcours.",
                "Vous recevez un retour honnête et anonyme pour améliorer votre encadrement.",
            ),
        ),
        (
            "rup",
            "RUP : Registre unique des plaintes et signalements (rubrique « Signaler »)",
            (
                "RUP : Registre unique des plaintes et signalements (rubrique « Signaler »)",
                "Signaler un problème (harcèlement, corruption, retard de paiement, nuisance, qualité, données) et savoir qu'il sera "
                "suivi dans des délais connus.",
                "Le délai d'accusé de réception (48 heures) et le délai de traitement de chaque dossier ; le bilan annuel par catégorie.",
                "Un référent plaintes enregistre ; l'organe compétent traite (Cellule Éthique et Équité, Cellule anticorruption, Cellule "
                "du Registre, équipe du Label, Incubateur).",
                "Aucun nom n'apparaît dans le registre. Seul l'organe compétent connaît votre identité ; vous pouvez signaler "
                "anonymement. Le rapport annuel publie un bilan anonymisé.",
                "À tout moment. Pour une personne majeure victime de harcèlement, la plainte pénale reste à son choix ; si un mineur est "
                "concerné, les faits sont signalés aux autorités.",
                "Vous pouvez signaler une difficulté, une pression ou un manquement à l'intégrité académique.",
            ),
        ),
    ],
    "laboratoire": [
        (
            "viabilite",
            "Calculateur de viabilité (TCO étudiant)",
            (
                "Calculateur de viabilité (TCO étudiant)",
                "Estimer si la solution que vous étudiez serait compétitive face à l'importé.",
                "Le coût de production local estimé comparé au coût complet de l'importé.",
                "Les étudiants le remplissent ; vous le consultez.",
                "L'équipe du projet et votre laboratoire.",
                "Pendant l'année de recherche ; il nourrit la section 10 du plan de recherche et la section 8 du mémoire.",
                "Vous voyez l'intérêt économique des projets dont vous réalisez les essais.",
            ),
        ),
        (
            "trl-dti",
            "Grille TRL (GCL-TRL-2026-01) et Modèle de DTI (GCL-DTI-2026-01)",
            (
                "Grille TRL (GCL-TRL-2026-01) et Modèle de DTI (GCL-DTI-2026-01)",
                "Établir, preuves à l'appui, le niveau de maturité réel de la solution (TRL), et décrire comment elle sera produite ou "
                "délivrée (DTI).",
                "Grille TRL : 9 niveaux, chacun avec ses critères (version produit ou service) ; un niveau est atteint quand tous ses "
                "critères et ceux des niveaux inférieurs sont remplis. DTI : implantation, description technique, nomenclature avec part "
                "locale, gamme, plan de contrôle qualité, AMDEC, sécurité et environnement, mise en service, coût d'industrialisation.",
                "L'étudiant-chercheur remplit la grille, le registre des preuves, le modèle de DTI et son classeur ; l'encadreur valide ;"
                " le cabinet indépendant, désigné et payé par l'Incubateur, certifie le TRL dans la feuille « Certification » ; le Jury "
                "Spécial évalue.",
                "L'équipe du projet, l'entreprise partenaire, le cabinet indépendant et le Jury Spécial ; le DTI est protégé par le "
                "Règlement de la propriété intellectuelle.",
                "TRL de départ à la note de cadrage (J2) ; TRL 5 et DTI préliminaire au mois 12 (J4) ; TRL 6 et DTI complet en année 2, "
                "avant la commande ferme.",
                "Vos protocoles et rapports d'essais sont les preuves du niveau TRL : ils valorisent votre laboratoire.",
            ),
        ),
        (
            "sim-laboratoire",
            "Indicateurs agrégés de votre laboratoire (SIM)",
            (
                "Indicateurs agrégés de votre laboratoire (SIM)",
                "Suivre les résultats réels du Programme, comparés à la situation de départ.",
                "25 indicateurs : étudiants engagés, TRL atteints, issues du Jury Spécial, MPME attestées, survie à 24 mois, emplois "
                "(dont femmes, jeunes, personnes vivant avec un handicap), importations remplacées (estimations), répartition sur les 26 "
                "provinces de la RDC, provinces non couvertes signalées, délais de traitement des plaintes.",
                "La Cellule suivi-évaluation de l'Incubateur.",
                "Des indicateurs agrégés uniquement, jamais pour un groupe de moins de 5.",
                "Mise à jour à chaque jalon ; synthèse annuelle au 31 décembre.",
                "Vous suivez les résultats agrégés des projets que vous avez accueillis.",
            ),
        ),
        (
            "rup",
            "RUP : Registre unique des plaintes et signalements (rubrique « Signaler »)",
            (
                "RUP : Registre unique des plaintes et signalements (rubrique « Signaler »)",
                "Signaler un problème (harcèlement, corruption, retard de paiement, nuisance, qualité, données) et savoir qu'il sera "
                "suivi dans des délais connus.",
                "Le délai d'accusé de réception (48 heures) et le délai de traitement de chaque dossier ; le bilan annuel par catégorie.",
                "Un référent plaintes enregistre ; l'organe compétent traite (Cellule Éthique et Équité, Cellule anticorruption, Cellule "
                "du Registre, équipe du Label, Incubateur).",
                "Aucun nom n'apparaît dans le registre. Seul l'organe compétent connaît votre identité ; vous pouvez signaler "
                "anonymement. Le rapport annuel publie un bilan anonymisé.",
                "À tout moment. Pour une personne majeure victime de harcèlement, la plainte pénale reste à son choix ; si un mineur est "
                "concerné, les faits sont signalés aux autorités.",
                "Vous pouvez signaler un incident, une pression ou un problème de sécurité.",
            ),
        ),
    ],
    "detenteur": [
        (
            "tco-detenteur",
            "Calculateur TCO : simulation de production locale",
            (
                "Calculateur TCO : simulation de production locale",
                "Comparer le coût réel d'un produit importé et d'un produit local, et non seulement le prix sur facture.",
                "Six facteurs du Livre Blanc et quatre surcoûts : pertes et attentes aux frontières, contrôle qualité et lots refusés, "
                "acompte, risque de change.",
                "Vous la remplissez avec vos propres prix ; outil indicatif, en attente de revue indépendante.",
                "Vous seul : elle contient vos prix. Vous pouvez joindre son rapport à une offre ou à un dossier.",
                "Avant chaque décision d'achat ou chaque offre ; à refaire quand les prix ou le change évoluent.",
                "Vous savez, chiffres à l'appui, si votre technologie peut être produite en RDC à un coût compétitif.",
            ),
        ),
        (
            "trl-dti",
            "Grille TRL (GCL-TRL-2026-01) et Modèle de DTI (GCL-DTI-2026-01)",
            (
                "Grille TRL (GCL-TRL-2026-01) et Modèle de DTI (GCL-DTI-2026-01)",
                "Établir, preuves à l'appui, le niveau de maturité réel de la solution (TRL), et décrire comment elle sera produite ou "
                "délivrée (DTI).",
                "Grille TRL : 9 niveaux, chacun avec ses critères (version produit ou service) ; un niveau est atteint quand tous ses "
                "critères et ceux des niveaux inférieurs sont remplis. DTI : implantation, description technique, nomenclature avec part "
                "locale, gamme, plan de contrôle qualité, AMDEC, sécurité et environnement, mise en service, coût d'industrialisation.",
                "L'étudiant-chercheur remplit la grille, le registre des preuves, le modèle de DTI et son classeur ; l'encadreur valide ;"
                " le cabinet indépendant, désigné et payé par l'Incubateur, certifie le TRL dans la feuille « Certification » ; le Jury "
                "Spécial évalue.",
                "L'équipe du projet, l'entreprise partenaire, le cabinet indépendant et le Jury Spécial ; le DTI est protégé par le "
                "Règlement de la propriété intellectuelle.",
                "TRL de départ à la note de cadrage (J2) ; TRL 5 et DTI préliminaire au mois 12 (J4) ; TRL 6 et DTI complet en année 2, "
                "avant la commande ferme.",
                "Vous situez votre technologie et le chemin restant jusqu'à la production.",
            ),
        ),
        (
            "rpr",
            "RPR : Registre GCL de la propriété réelle",
            (
                "RPR : Registre GCL de la propriété réelle",
                "Prouver que votre entreprise est réellement détenue et dirigée par des Congolais, et écarter tout soupçon de prête-nom.",
                "La chaîne complète de détention, la part congolaise réelle (51 % au moins, ou le seuil de votre secteur), la direction "
                "effective et le versement des dividendes.",
                "Vous déclarez sous serment ; la Cellule du Registre vérifie ; un Comité de recours examine les contestations.",
                "Vous voyez la fiche publique de la MPME ; le dossier complet seulement dans le cadre d'un projet de licence identifié, "
                "sous engagement de confidentialité.",
                "À l'inscription ; toute modification dans les 30 jours ; confirmation chaque année.",
                "Vous vérifiez que la MPME licenciée est réellement congolaise et que la licence ne sert pas un montage.",
            ),
        ),
        (
            "iit",
            "IIT : Indice d'intégrité et de transparence",
            (
                "IIT : Indice d'intégrité et de transparence",
                "Écarter la corruption, les prête-noms et la fraude avant toute commande ferme : c'est un disjoncteur.",
                "Cinq piliers sur 100 points : bénéficiaires effectifs (25), passation des marchés (20), traçabilité bancaire (20), "
                "dispositif d'alerte (20), antécédents et audits (15). Deux verrous rendent la note nulle : prête-nom, paiement occulte. "
                "Moins de 35 : bloqué ; 35 à 59 : recevable sous condition ; 60 et plus : recevable.",
                "Vous fournissez les pièces ; un auditeur indépendant, désigné par la Coordination et payé par l'Incubateur, attribue les"
                " notes. Les critères inadaptés à une petite MPME sont marqués « sans objet ».",
                "Vous voyez la décision concernant votre partenaire ; le détail reste entre lui et l'auditeur.",
                "À l'instruction d'un dossier de commande ferme, de Cash-Flow Direct ou de Label ; puis tous les deux ans.",
                "Vous transférez votre technologie à un partenaire qui a passé un contrôle d'intégrité.",
            ),
        ),
    ],
    "partenaire": [
        (
            "verification",
            "Vérification publique des Attestations, des Labels et du Baromètre citoyen",
            (
                "Vérification publique des Attestations, des Labels et du Baromètre citoyen",
                "Vérifier qu'une entreprise est bien attestée ou labellisée, et connaître la classe publiée de chaque site au Baromètre "
                "citoyen.",
                "Le statut (valide, expiré, suspendu, retiré) de chaque document officiel et la classe IAC de chaque site.",
                "L'Incubateur publie ; la page est accessible sans connexion.",
                "Tout le monde, sans aucune donnée personnelle.",
                "En permanence, mise à jour en temps réel.",
                "Vous vérifiez en quelques secondes l'authenticité d'une Attestation ou d'un Label.",
            ),
        ),
        (
            "rpr",
            "RPR : Registre GCL de la propriété réelle",
            (
                "RPR : Registre GCL de la propriété réelle",
                "Prouver que votre entreprise est réellement détenue et dirigée par des Congolais, et écarter tout soupçon de prête-nom.",
                "La chaîne complète de détention, la part congolaise réelle (51 % au moins, ou le seuil de votre secteur), la direction "
                "effective et le versement des dividendes.",
                "Vous déclarez sous serment ; la Cellule du Registre vérifie ; un Comité de recours examine les contestations.",
                "Ce que l'entreprise choisit de vous partager dans son dossier de financement (lien sécurisé, durée limitée, chaque "
                "ouverture notifiée) ; sinon, la fiche publique.",
                "À l'inscription ; toute modification dans les 30 jours ; confirmation chaque année.",
                "Vous connaissez la propriété réelle de l'entreprise que vous financez.",
            ),
        ),
        (
            "ivp-mpme",
            "Grille IVP-MPME version 4 : diagnostic de la MPME",
            (
                "Grille IVP-MPME version 4 : diagnostic de la MPME",
                "Connaître votre niveau, vos points forts et vos priorités ; c'est la porte d'entrée de l'Attestation GCL.",
                "Cinq piliers sur 100 points : capital et gouvernance (20), emploi et travail décent (25), capacité industrielle (20), "
                "chaîne de valeur locale (20), santé, sécurité et communautés (15) ; classes A ≥ 85, B 60-84, C 35-59, D < 35.",
                "Vous faites l'autodiagnostic ; les auditeurs de l'Incubateur vérifient sur pièces et sur site ; le Jury Spécial décide "
                "l'Attestation (classes A et B).",
                "Le rapport, seulement si la MPME le partage avec vous ; sinon, sa classe et la validité de son Attestation.",
                "À l'entrée du Parcours MPME, à l'audit d'Attestation, puis à chaque suivi annuel ; renouvellement tous les deux ans.",
                "Le rapport d'audit vous donne une lecture indépendante de l'organisation et de la capacité de la MPME.",
            ),
        ),
        (
            "sim",
            "SIM : Indicateurs d'impact du Programme",
            (
                "SIM : Indicateurs d'impact du Programme",
                "Suivre les résultats réels du Programme, comparés à la situation de départ.",
                "25 indicateurs : étudiants engagés, TRL atteints, issues du Jury Spécial, MPME attestées, survie à 24 mois, emplois "
                "(dont femmes, jeunes, personnes vivant avec un handicap), importations remplacées (estimations), répartition sur les 26 "
                "provinces de la RDC, provinces non couvertes signalées, délais de traitement des plaintes.",
                "La Cellule suivi-évaluation de l'Incubateur.",
                "Des indicateurs agrégés uniquement, jamais pour un groupe de moins de 5.",
                "Mise à jour à chaque jalon ; synthèse annuelle au 31 décembre.",
                "Vous suivez l'impact global du Programme que vous soutenez.",
            ),
        ),
    ],
    "institution": [
        (
            "sim",
            "SIM : Indicateurs d'impact du Programme",
            (
                "SIM : Indicateurs d'impact du Programme",
                "Suivre les résultats réels du Programme, comparés à la situation de départ.",
                "25 indicateurs : étudiants engagés, TRL atteints, issues du Jury Spécial, MPME attestées, survie à 24 mois, emplois "
                "(dont femmes, jeunes, personnes vivant avec un handicap), importations remplacées (estimations), répartition sur les 26 "
                "provinces de la RDC, provinces non couvertes signalées, délais de traitement des plaintes.",
                "La Cellule suivi-évaluation de l'Incubateur.",
                "Accès permanent aux indicateurs agrégés (décision du 29 octobre 2026) ; dossiers individuels seulement sur demande "
                "écrite et motivée d'une autorité habilitée.",
                "Mise à jour à chaque jalon ; synthèse annuelle au 31 décembre.",
                "Vous suivez, par guichet et par province, sur les 26 provinces, ce que le Programme produit réellement : emplois, "
                "entreprises, importations remplacées.",
            ),
        ),
        (
            "iac-rapports",
            "Rapports du Baromètre citoyen (IAC) de votre ressort",
            (
                "Rapports du Baromètre citoyen (IAC) de votre ressort",
                "Entendre ce que vivent les communautés autour de vos sites, avant que les tensions ne s'aggravent.",
                "Cinq axes sur 100 : confiance et consentement, engagements sociaux, emploi des jeunes riverains, nuisances et terres, "
                "doléances.",
                "Riverains et ouvriers répondent à des enquêteurs bénévoles ; un superviseur indépendant, payé par l'Incubateur, garantit"
                " la collecte.",
                "Le rapport des sites de votre ressort ; la classe de chaque site est publique après procédure contradictoire.",
                "Une campagne par an et par site (proposition).",
                "Vous disposez d'une mesure indépendante de l'acceptabilité des sites de votre ressort.",
            ),
        ),
        (
            "verification",
            "Vérification publique des Attestations, des Labels et du Baromètre citoyen",
            (
                "Vérification publique des Attestations, des Labels et du Baromètre citoyen",
                "Vérifier qu'une entreprise est bien attestée ou labellisée, et connaître la classe publiée de chaque site au Baromètre "
                "citoyen.",
                "Le statut (valide, expiré, suspendu, retiré) de chaque document officiel et la classe IAC de chaque site.",
                "L'Incubateur publie ; la page est accessible sans connexion.",
                "Tout le monde, sans aucune donnée personnelle.",
                "En permanence, mise à jour en temps réel.",
                "Vous vérifiez les Attestations et les Labels présentés par les entreprises.",
            ),
        ),
        (
            "outils-achat",
            "Outils d'achat des acheteurs publics : TCO, ISF, IIAC, IIT",
            (
                "Outils d'achat des acheteurs publics : TCO, ISF, IIAC, IIT",
                "Les mêmes usages que les entreprises donneuses d'ordre, pour vos propres achats.",
                "Six facteurs du Livre Blanc et quatre surcoûts : pertes et attentes aux frontières, contrôle qualité et lots refusés, "
                "acompte, risque de change.",
                "Vous la remplissez avec vos propres prix ; outil indicatif, en attente de revue indépendante.",
                "Vous seul, pour vos propres achats. Les autorités de contrôle n'ont pas accès aux classeurs ISF et IIAC, outils privés "
                "et indicatifs.",
                "Avant chaque décision d'achat ou chaque offre ; à refaire quand les prix ou le change évoluent.",
                "Acheteurs publics seulement : vous comparez les offres locales et importées sur leur coût réel.",
            ),
        ),
    ],
    "particulier": [
        (
            "verification",
            "Vérification publique des Attestations, des Labels et du Baromètre citoyen",
            (
                "Vérification publique des Attestations, des Labels et du Baromètre citoyen",
                "Vérifier qu'une entreprise est bien attestée ou labellisée, et connaître la classe publiée de chaque site au Baromètre "
                "citoyen.",
                "Le statut (valide, expiré, suspendu, retiré) de chaque document officiel et la classe IAC de chaque site.",
                "L'Incubateur publie ; la page est accessible sans connexion.",
                "Tout le monde, sans aucune donnée personnelle.",
                "En permanence, mise à jour en temps réel.",
                "Vous vérifiez qu'une entreprise de votre quartier est réellement attestée, et vous connaissez la classe publiée des "
                "sites au Baromètre citoyen.",
            ),
        ),
        (
            "sim",
            "SIM : Indicateurs d'impact du Programme",
            (
                "SIM : Indicateurs d'impact du Programme",
                "Suivre les résultats réels du Programme, comparés à la situation de départ.",
                "25 indicateurs : étudiants engagés, TRL atteints, issues du Jury Spécial, MPME attestées, survie à 24 mois, emplois "
                "(dont femmes, jeunes, personnes vivant avec un handicap), importations remplacées (estimations), répartition sur les 26 "
                "provinces de la RDC, provinces non couvertes signalées, délais de traitement des plaintes.",
                "La Cellule suivi-évaluation de l'Incubateur.",
                "Des indicateurs agrégés uniquement, jamais pour un groupe de moins de 5.",
                "Mise à jour à chaque jalon ; synthèse annuelle au 31 décembre.",
                "Vous voyez à quoi servent vos dons et ce que le Programme change réellement.",
            ),
        ),
        (
            "rup",
            "RUP : Registre unique des plaintes et signalements (rubrique « Signaler »)",
            (
                "RUP : Registre unique des plaintes et signalements (rubrique « Signaler »)",
                "Signaler un problème (harcèlement, corruption, retard de paiement, nuisance, qualité, données) et savoir qu'il sera "
                "suivi dans des délais connus.",
                "Le délai d'accusé de réception (48 heures) et le délai de traitement de chaque dossier ; le bilan annuel par catégorie.",
                "Un référent plaintes enregistre ; l'organe compétent traite (Cellule Éthique et Équité, Cellule anticorruption, Cellule "
                "du Registre, équipe du Label, Incubateur).",
                "Aucun nom n'apparaît dans le registre. Seul l'organe compétent connaît votre identité ; vous pouvez signaler "
                "anonymement. Le rapport annuel publie un bilan anonymisé.",
                "À tout moment. Pour une personne majeure victime de harcèlement, la plainte pénale reste à son choix ; si un mineur est "
                "concerné, les faits sont signalés aux autorités.",
                "Vous pouvez signaler un abus, une nuisance ou une fraude, anonymement si vous le souhaitez.",
            ),
        ),
    ],
    "parrain": [
        (
            "sim",
            "SIM : Indicateurs d'impact du Programme",
            (
                "SIM : Indicateurs d'impact du Programme",
                "Suivre les résultats réels du Programme, comparés à la situation de départ.",
                "25 indicateurs : étudiants engagés, TRL atteints, issues du Jury Spécial, MPME attestées, survie à 24 mois, emplois "
                "(dont femmes, jeunes, personnes vivant avec un handicap), importations remplacées (estimations), répartition sur les 26 "
                "provinces de la RDC, provinces non couvertes signalées, délais de traitement des plaintes.",
                "La Cellule suivi-évaluation de l'Incubateur.",
                "Des indicateurs agrégés uniquement, jamais pour un groupe de moins de 5.",
                "Mise à jour à chaque jalon ; synthèse annuelle au 31 décembre.",
                "Vous jugez sur des faits l'efficacité et l'équité du Programme, y compris sa répartition sur les 26 provinces.",
            ),
        ),
        (
            "rup-bilan",
            "Bilan anonymisé du RUP : Registre unique des plaintes",
            (
                "Bilan anonymisé du RUP : Registre unique des plaintes",
                "Signaler un problème (harcèlement, corruption, retard de paiement, nuisance, qualité, données) et savoir qu'il sera "
                "suivi dans des délais connus.",
                "Le délai d'accusé de réception (48 heures) et le délai de traitement de chaque dossier ; le bilan annuel par catégorie.",
                "Un référent plaintes enregistre ; l'organe compétent traite (Cellule Éthique et Équité, Cellule anticorruption, Cellule "
                "du Registre, équipe du Label, Incubateur).",
                "Le bilan annuel par catégorie et par origine, les délais et les principales mesures ; aucun dossier individuel.",
                "À tout moment. Pour une personne majeure victime de harcèlement, la plainte pénale reste à son choix ; si un mineur est "
                "concerné, les faits sont signalés aux autorités.",
                "Le bilan anonymisé des plaintes vous permet de veiller à l'éthique du Programme.",
            ),
        ),
        (
            "verification",
            "Vérification publique des Attestations, des Labels et du Baromètre citoyen",
            (
                "Vérification publique des Attestations, des Labels et du Baromètre citoyen",
                "Vérifier qu'une entreprise est bien attestée ou labellisée, et connaître la classe publiée de chaque site au Baromètre "
                "citoyen.",
                "Le statut (valide, expiré, suspendu, retiré) de chaque document officiel et la classe IAC de chaque site.",
                "L'Incubateur publie ; la page est accessible sans connexion.",
                "Tout le monde, sans aucune donnée personnelle.",
                "En permanence, mise à jour en temps réel.",
                "Vous vérifiez ce que le Programme affirme publiquement.",
            ),
        ),
    ],
}
