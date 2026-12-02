"""
Messages de presentation des tableaux de bord (dossier des contenus v7.5 du 30 octobre 2026, Partie C,
p. 131 a 140 ; v3.1 auparavant).

Chaque profil recoit un message de presentation : ce qu'est le Programme et ce qu'il trouvera dans
son tableau de bord. Il s'affiche dans l'encadre d'accueil a la premiere connexion, au-dessus des
premieres actions (message de bienvenue), puis reste accessible a tout moment par le lien
« A propos de mon espace ». Textes repris a l'identique ; les accolades sont remplies par la
plateforme (`welcome.placeholders`). Le dossier v7.5 prevoit neuf profils : etudiants et chercheurs,
MPME et start-up, professeurs, laboratoires, entreprises, partenaires, institutions, particuliers et
parrains (aucun pour les detenteurs de technologies, qui n'ont que leur message de bienvenue).

Cle : profil de l'espace (`Space.profile`). Les profils « particulier » et « parrain » (roles PARTICULIER
et PARRAIN, crees par un autre lot) sont prets : leurs textes s'affichent des que l'espace correspondant
est declare dans `dashboards/spaces.py`.
"""

SIGNATURE = "L'équipe de l'Incubateur Génération Contenu Local"
LIST_INTRO = "Dans votre tableau de bord :"

PRESENTATION: dict[str, dict] = {
    "candidat": {
        "heading": "Tableau de bord Étudiants et chercheurs",
        "title": "Bienvenue, {prenom} !",
        "paragraphs": [
            "Génération Contenu Local est une initiative privée d'intérêt public, portée par l'Incubateur Génération Contenu Local. "
            "Notre conviction est simple : la RDC peut produire elle-même ce qu'elle importe, et c'est sa jeunesse formée qui le fera.",
            "Ici, votre mémoire n'est pas un exercice de plus. Il part d'un vrai besoin d'entreprise, il est financé, encadré par votre "
            "professeur et par une entreprise, et il peut devenir votre entreprise, un emploi ou une avancée scientifique. Les lois sur "
            "la sous-traitance, le contenu local et la recherche vous ouvrent des marchés : à vous de les saisir.",
            "Soyons clairs dès le départ : vous avez une obligation de résultats, et le chemin ne sera pas facile. Mais vous n'y serez "
            "pas seul : nous mettons à votre service tous les moyens nécessaires à votre réussite, y compris une cellule d'écoute en "
            "santé mentale, joignable 24 h/24.",
        ],
        "items": [
            "Votre parcours, étape par étape, de la candidature au Jury Spécial, avec la prochaine action à faire.",
            "Les verrous des entreprises dans votre filière et les 12 guichets sectoriels.",
            "Vos documents : convention, plan de recherche, livrables, et l'état de paiement de votre bourse, versée au fil des "
            "livrables validés.",
            "Vos outils : modèle de plan de recherche, calculateur de viabilité, grille TRL et modèle de DTI, évaluation anonyme de "
            "l'encadrement, avec, pour chacun, ce qu'il mesure et qui voit quoi.",
            "Vos échanges avec votre directeur de mémoire, votre tuteur en entreprise et l'Incubateur.",
            "Vos attestations, délivrées par l'Incubateur et vérifiables en ligne.",
            "Écoute et soutien : les psychologues et les assistants sociaux du Programme, 24 h/24, en toute confidentialité.",
        ],
        "closing": "De l'université à chef d'entreprise : fini le « J'ai l'honneur de solliciter un emploi ».",
    },
    "pme": {
        "heading": "Tableau de bord MPME et start-up",
        "title": "Bienvenue, {entreprise} !",
        "paragraphs": [
            "Génération Contenu Local est une initiative privée d'intérêt public, portée par l'Incubateur Génération Contenu Local, "
            "qui contribue à la mise en œuvre des lois sur la sous-traitance et le contenu local. Notre objectif : que les grandes "
            "entreprises achètent davantage aux MPME congolaises, et que ces MPME soient prêtes à les servir.",
            "Le Parcours MPME, entièrement gratuit, vous aide à mesurer votre niveau, à vous mettre à niveau, à obtenir l'Attestation "
            "GCL et à intégrer les circuits fournisseurs des donneurs d'ordre.",
        ],
        "items": [
            "Votre diagnostic IVP-MPME : votre classe (A, B, C ou D), vos points forts et vos priorités.",
            "Votre plan de mise à niveau et les formations proposées.",
            "Les verrous et opportunités de votre secteur publiés par les grandes entreprises.",
            "Vos outils : argumentaire TCO pour défendre votre offre face à l'importé ; Grille IVP-MPME, Registre de la propriété "
            "réelle (RPR), Baromètre des fournisseurs (BDF), Fiche environnement et qualité (FEQ), Indice d'intégrité (IIT).",
            "Vos documents : pièces administratives, Attestation GCL et son échéance, dossier de référencement.",
            "Vos rendez-vous : journées fournisseurs et rencontres avec les acheteurs.",
            "Cash-Flow Direct (à partir du 31 décembre 2027) : faire préfinancer vos factures validées et suivre vos opérations.",
        ],
        "closing": "Produire ici ce que nous achetons ailleurs.",
    },
    "encadreur": {
        "heading": "Tableau de bord Professeurs et encadreurs scientifiques",
        "title": "Bienvenue, Professeur {nom}.",
        "paragraphs": [
            "Génération Contenu Local est une initiative privée d'intérêt public, portée par l'Incubateur Génération Contenu Local. "
            "Elle relie la recherche universitaire aux besoins réels des entreprises, dans le cadre de la Loi n° 26/031 relative à la "
            "recherche scientifique, technologique et à l'innovation.",
            "Votre rôle est central dans la Triade d'Innovation : vous garantissez la rigueur scientifique des projets, vous validez "
            "les étapes de vos étudiants et vous siégez au Jury Spécial. Le mémoire reste soutenu devant votre université ; le "
            "Programme y ajoute un besoin industriel concret et des moyens.",
            "Chaque Triade est soumise à une obligation de résultats, et le chemin ne sera facile ni pour vos étudiants ni pour vous. "
            "Nous mettons à votre service tous les moyens nécessaires, y compris une cellule d'écoute en santé mentale ouverte à vous "
            "comme à vos étudiants.",
        ],
        "items": [
            "Vos étudiants et l'avancement de chacun de leurs projets.",
            "Les livrables à valider : votre validation conditionne le versement des tranches de bourse.",
            "Les verrous de vos domaines, pour proposer de nouveaux sujets.",
            "Vos ressources : Manuel de méthodologie, modèle de plan de recherche, grille du Jury Spécial.",
            "Vos échanges avec les entreprises, les laboratoires et l'Incubateur.",
            "Vos conventions et votre attestation d'encadrement.",
            "Vos outils : calculateur de viabilité de vos étudiants, grille TRL et modèle de DTI, moyenne anonyme de l'évaluation de "
            "votre encadrement.",
            "Écoute et soutien : la cellule d'écoute en santé mentale du Programme (psychologues et assistants sociaux), 24 h/24, en "
            "toute confidentialité, pour vous et pour les étudiants-chercheurs.",
        ],
        "closing": "Derrière chaque bâtisseur, un encadreur.",
    },
    "laboratoire": {
        "heading": "Tableau de bord Centres de recherche et laboratoires",
        "title": "Bienvenue, {laboratoire}.",
        "paragraphs": [
            "Génération Contenu Local est une initiative privée d'intérêt public, portée par l'Incubateur Génération Contenu Local. "
            "Elle transforme les besoins techniques des entreprises en projets de recherche menés par des étudiants-chercheurs, dans "
            "le cadre de la Loi n° 26/031.",
            "Vos équipements et votre expertise sont le lieu où les idées deviennent des preuves. En accueillant nos "
            "étudiants-chercheurs, vous contribuez à faire naître une industrie congolaise fondée sur la science, et vous valorisez "
            "vos capacités.",
            "Les projets accueillis sont soumis à une obligation de résultats, et le chemin ne sera pas facile. Nous mettons à votre "
            "service tous les moyens nécessaires, y compris une cellule d'écoute en santé mentale ouverte à vos équipes et aux "
            "étudiants que vous accueillez.",
        ],
        "items": [
            "Les demandes d'accueil d'étudiants-chercheurs et vos conventions d'accueil.",
            "Les projets en cours dans vos locaux et leur calendrier d'essais.",
            "Les verrous correspondant à vos domaines de compétence.",
            "Votre fiche : équipements, analyses réalisables, capacités d'accueil et grille tarifaire.",
            "Vos rapports d'essais à déposer et le suivi de la prise en charge des analyses.",
            "Votre attestation de laboratoire partenaire.",
            "Vos outils : calculateur de viabilité des projets accueillis, grille TRL et modèle de DTI, indicateurs agrégés de votre "
            "laboratoire.",
            "Écoute et soutien : la cellule d'écoute en santé mentale du Programme (psychologues et assistants sociaux), 24 h/24, en "
            "toute confidentialité, pour vous et pour les étudiants-chercheurs.",
        ],
        "closing": "Produire ici ce que nous achetons ailleurs.",
    },
    "donneur-ordre": {
        "heading": "Tableau de bord Entreprises donneuses d'ordre",
        "title": "Bienvenue, {entreprise}.",
        "paragraphs": [
            "Génération Contenu Local est une initiative privée d'intérêt public, portée par l'Incubateur Génération Contenu Local. "
            "Elle aide les entreprises à mettre en œuvre la Loi n° 26/017 relative à la sous-traitance et la Loi n° 26/018 relative "
            "au contenu local, sans perdre en qualité, en délai ni en coût.",
            "Concrètement, vos importations deviennent des sujets de recherche, des fournisseurs congolais préparés et des contrats "
            "documentés. Le Programme ne délivre aucun agrément : il vous aide à construire et à démontrer votre démarche.",
        ],
        "items": [
            "Vos verrous : dépôt (y compris anonyme, identité déclarée au Programme), propositions reçues et projets en cours.",
            "La co-incubation : suivi des projets de recherche que vous financez et de leurs résultats.",
            "Vos fournisseurs potentiels : MPME préparées et leur niveau IVP-MPME.",
            "Vos outils : TCO, IIAC, ISF, Score GCL et Label, Indice d'intégrité (IIT), résultats des baromètres des fournisseurs "
            "(BDF) et citoyen (IAC).",
            "Vos rapports : diagnostic, Score GCL et IVP, plan triennal, pour documenter votre conformité.",
            "Le Pack Maturité 2027 et les rendez-vous du Jury Spécial auxquels vous participez.",
            "Le Label Génération Contenu Local : demande en ligne (LAB-GCL-2026), suivi de l'audit, échéances du suivi annuel et du "
            "renouvellement.",
            "Cash-Flow Direct : adhésion à la convention (Label obligatoire), validation des factures cédées de vos sous-traitants et "
            "échéancier de paiement.",
        ],
        "closing": "De la responsabilité à la performance.",
    },
    "partenaire": {
        "heading": "Tableau de bord Partenaires financiers",
        "title": "Bienvenue, {partenaire}.",
        "paragraphs": [
            "Génération Contenu Local est une initiative privée d'intérêt public, portée par l'Incubateur Génération Contenu Local. "
            "Les fonds que vous nous confiez financent le Mémoire-projet d'entreprise, qui transforme des besoins d'entreprises en "
            "recherches menées par des étudiants congolais, et le Parcours MPME, qui prépare les MPME à servir les grandes "
            "entreprises.",
            "Merci de votre confiance. Cet espace est notre engagement de transparence : vous y suivez, au fur et à mesure de leur "
            "enregistrement, l'utilisation de vos fonds et les résultats qu'ils permettent, conformément au Protocole de "
            "transparence financière.",
        ],
        "items": [
            "Vos fonds : reçus, engagés, décaissés et solde disponible.",
            "Le budget prévu et réalisé, par dispositif et par ligne, selon votre niveau d'accès.",
            "Les résultats : projets de recherche, MPME accompagnées et attestées, entreprises créées, contrats signés.",
            "Les rapports mensuels et trimestriels, et les états financiers audités.",
            "Les alertes et l'espace d'échange du comité de suivi.",
            "La date et l'heure de la dernière mise à jour, toujours affichées.",
            "Vos outils : vérification des Attestations et des Labels, dossiers de financement partagés par les entreprises, "
            "indicateurs d'impact.",
        ],
        "closing": "Chaque dollar confié doit pouvoir être suivi.",
    },
    "institution": {
        "heading": "Tableau de bord Institutions",
        "title": "Bienvenue, {institution}.",
        "paragraphs": [
            "Génération Contenu Local est une initiative privée d'intérêt public, portée par l'Incubateur Génération Contenu Local. "
            "Elle contribue à la mise en œuvre des Lois n° 26/017 (sous-traitance), n° 26/018 (contenu local) et n° 26/031 "
            "(recherche scientifique, technologique et innovation), sans se substituer à aucune autorité.",
            "Votre institution a une responsabilité particulière : accompagner cette initiative et faire confiance à la jeunesse "
            "congolaise. Trop souvent, nos jeunes diplômés sont sous-estimés, et nos besoins confiés d'office à l'étranger. Ils ont "
            "pourtant les compétences pour concevoir, produire et servir. Ils attendent qu'on leur en donne l'occasion.",
            "L'État et ses institutions ne peuvent demander au secteur privé une rigueur qu'ils ne s'appliquent pas d'abord à "
            "eux-mêmes. Montrez l'exemple : déposez vos propres verrous, ces produits, services ou problèmes techniques que vous "
            "achetez aujourd'hui à l'étranger, et confiez-les à nos étudiants-chercheurs et à nos MPME.",
        ],
        "items": [
            "Le dépôt de vos verrous : vos besoins deviennent des sujets de recherche et des opportunités pour les MPME congolaises. "
            "Pour les achats publics, l'attribution des marchés reste soumise aux procédures prévues par la législation sur les "
            "marchés publics.",
            "Le suivi de vos verrous : propositions reçues, projets de recherche en cours, solutions validées.",
            "Les indicateurs nationaux du Programme : projets de recherche, MPME accompagnées, emplois, contrats de sous-traitance, "
            "par guichet, par province et par université.",
            "Les rapports d'activité et les publications du Programme.",
            "L'agenda des événements et des sessions du Jury Spécial auxquels vous êtes invités.",
            "Un espace d'échange avec la coordination de l'Incubateur.",
            "Vos outils : accès permanent aux indicateurs agrégés (SIM), rapports du Baromètre citoyen de votre ressort, "
            "vérification des Attestations et des Labels ; outils d'achat pour les acheteurs publics.",
        ],
        "closing": "Montrer l'exemple : confier nos besoins à notre jeunesse.",
    },
    "particulier": {
        "heading": "Tableau de bord Particuliers",
        "title": "Bienvenue, {prenom}.",
        "paragraphs": [
            "Génération Contenu Local est une initiative privée d'intérêt public, portée par l'Incubateur Génération Contenu Local. "
            "Elle aide les entreprises congolaises, les jeunes chercheurs et les MPME à produire au pays ce que nous achetons "
            "ailleurs, en s'appuyant sur les Lois n° 26/017, n° 26/018 et n° 26/031.",
            "Chaque Congolais peut y contribuer : par un don, par un projet porté avec sa communauté de foi, par ses compétences ou "
            "en encourageant ses enfants vers les métiers techniques. Cet espace vous permet de le faire simplement, en toute "
            "transparence.",
        ],
        "items": [
            "Vos dons : historique, reçus et utilisation des fonds, selon le Protocole de transparence financière.",
            "Votre projet Foi et Prospérité ou votre idée d'entreprise : étapes, décisions et accompagnement.",
            "Votre mentorat : les MPME ou les jeunes chercheurs que vous accompagnez.",
            "Le Guichet Adolescent, si vous êtes parent ou tuteur : autorisation et suivi de la participation de votre enfant.",
            "Les grands rendez-vous du Programme et les publications ouvertes à tous.",
            "Vos documents : reçus, attestations et autorisations, vérifiables en ligne.",
            "Vos outils : vérification des Attestations et des Labels, classe publiée des sites au Baromètre citoyen, indicateurs d'impact.",
        ],
        "closing": "Le contenu local, l'affaire de chaque Congolais.",
    },
    "parrain": {
        "heading": "Tableau de bord Parrains",
        "title": "Bienvenue, {titre_nom}.",
        "paragraphs": [
            "Génération Contenu Local est une initiative privée d'intérêt public, portée par l'Incubateur Génération Contenu Local. "
            "Le Collège des Parrains institutionnels en est le gardien moral : il veille à son éthique, lui ouvre des portes et "
            "assure sa continuité, à titre personnel et sans aucun pouvoir de décision sur les dossiers.",
            "Cet espace est le vôtre : vous y suivez le Programme, vous y préparez les travaux du Collège et vous y rendez compte de "
            "votre engagement, en toute transparence.",
        ],
        "items": [
            "Le Programme en chiffres : indicateurs nationaux par guichet, par province et par université, en données agrégées.",
            "Le Collège : calendrier, ordres du jour, comptes rendus, avis et réponses du Conseil d'Administration.",
            "Votre engagement : vos fronts, vos actions, votre contribution au rapport annuel.",
            "Vos déclarations : déclaration d'intérêts et signalement d'un conflit d'intérêts.",
            "Vos frais et, s'il y a lieu, les résultats convenus dans votre convention.",
            "L'agenda : lancement, sessions du Jury Spécial en qualité d'observateur, Local Content Share Award (Trophées du Contenu Local).",
            "Vos outils : indicateurs d'impact (SIM) et bilan anonymisé des plaintes et signalements.",
        ],
        "closing": "Ouvrir les portes, jamais les forcer.",
    },
}


class _Values(dict):
    """Accolade inconnue (profil dont les donnees ne sont pas encore disponibles) : laissee telle quelle."""

    def __missing__(self, key):
        return "{" + key + "}"


def fill(text: str, values: dict) -> str:
    return text.format_map(_Values(values))


def presentation_message(profile: str, values: dict) -> dict | None:
    """Message de presentation du profil, accolades remplies ; None si le dossier n'en prevoit pas."""
    text = PRESENTATION.get(profile)
    if text is None:
        return None
    return {
        "heading": text["heading"],
        "title": fill(text["title"], values),
        "paragraphs": text["paragraphs"],
        "items_intro": LIST_INTRO,
        "items": text["items"],
        "closing": text["closing"],
        "signature": SIGNATURE,
    }
