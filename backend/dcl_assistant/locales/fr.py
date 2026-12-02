"""
Textes en français de l'assistant plan d'affaires (langue de départ, section 1.3).

Questions, réponses attendues, aides et exemples, contrôles, « Alimente », titres des sections du plan,
phrases des calculettes, pied de page : repris MOT POUR MOT du document de conception (version 2 du
29 octobre 2026). Les rares libellés absents du document (marqués « # ajout ») sont ceux qu'exige
l'outil (nom du projet pour l'en-tête du plan, devise, date de démarrage, coefficients de saisonnalité).

Pour ajouter le lingala, le swahili, le kikongo ou le tshiluba : créer `ln.py`, `sw.py`, `kg.py` ou
`lua.py` avec le même dictionnaire `TEXTS` (mêmes clés) ; toute clé absente retombe sur le français.
"""

TEXTS: dict[str, str] = {
    # --- Généralités ---------------------------------------------------------------------------------
    "assistant.title": "Assistant plan d’affaires",
    "assistant.subtitle": "Questionnaire guidé, calculettes et modèle de plan d’affaires simplifié",
    "assistant.intro": (
        "L’assistant transforme les réponses du fidèle à des questions simples en un plan d’affaires de deux pages et une "
        "fiche financière. Le fidèle reste l’auteur de son projet : l’outil l’aide à structurer et à chiffrer, il ne décide "
        "pas à sa place."
    ),
    "assistant.duration": ("Huit étapes de 5 à 10 minutes ; durée totale indicative : 45 à 75 minutes, en une ou plusieurs fois."),
    "assistant.no_price_list": "Le fidèle les corrige et y ajoute ses propres montants : aucune liste ne fixe de prix.",
    "assistant.autre_activite": (
        "Un métier qui ne figure pas dans la liste peut être choisi sous « Autre activité » ; le fidèle remplit alors les listes lui-même."
    ),
    "assistant.no_guarantee": ("Votre plan sera étudié par GCL. Il peut être validé, à retravailler ou refusé. Aucun montant n’est garanti."),
    "assistant.to_complete": "à compléter",
    # --- Section 1.5 : le montant demandé -------------------------------------------------------------
    "amount.decision": (
        "Décision GCL : le montant demandé à la levée de fonds est compris entre 10 000 et 25 000 USD par projet (ou "
        "l’équivalent en francs congolais au taux du jour)."
    ),
    "amount.below": (
        "En dessous de 10 000 USD, l’assistant propose d’élargir le projet (plus d’équipements, plus d’emplois, une gamme "
        "plus large) ou de s’associer avec d’autres fidèles porteurs d’un projet voisin."
    ),
    "amount.above": (
        "Au-dessus de 25 000 USD, il propose de découper le projet en phases : la première phase est présentée à la levée "
        "de fonds, les suivantes plus tard."
    ),
    "amount.sme": (
        "Ce montant correspond à une petite entreprise qui emploie du personnel : l’assistant oriente donc vers des projets "
        "de taille MPME plutôt que vers une activité individuelle."
    ),
    "amount.apport": (
        "Décision GCL : aucun apport n’est exigé du porteur. S’il apporte quelque chose (argent, matériel, local), c’est un "
        "atout : l’apport est mis en valeur dans son plan et pris en compte comme un signe d’engagement lors de l’étude GCL."
    ),
    # --- Étape 1 --------------------------------------------------------------------------------------
    "step1.title": "Moi et mon projet",
    "step1.objective": "savoir qui porte le projet et ce qu’il veut faire, en une phrase.",
    "step1.controls": (
        "La phrase du projet est obligatoire et ne dépasse pas 200 caractères.|Si l’activité existe, le chiffre de ventes actuel est demandé."
    ),
    "step1.feeds": (
        "section 1 « Le porteur » et section 2 « Le projet en une phrase » du plan ; critère « porteur » de la grille d’évaluation."
    ),
    "q.nom_projet.label": "Nom de votre projet",  # ajout : en-tête du plan « [Nom du projet] »
    "q.nom_projet.answer": "Texte court",
    "q.nom_projet.help": "Il figure en tête de votre plan d’affaires.",  # ajout
    "q.metier_actuel.label": "Quel est votre métier ou votre activité aujourd’hui ?",
    "q.metier_actuel.answer": "Texte court",
    "q.metier_actuel.help": "Ex. : « Couturière depuis 6 ans, je travaille chez moi. »",
    "q.metier_code.label": "Dans quel domaine est votre projet ?",
    "q.metier_code.answer": "Liste des métiers",
    "q.metier_code.help": "Choisissez le plus proche ; vous pourrez tout modifier.",
    "f.metier_autre_libelle.label": "Votre activité",  # ajout : « Autre activité »
    "q.phrase_projet.label": "Décrivez votre projet en une phrase.",
    "q.phrase_projet.answer": "Texte, 200 caractères",
    "q.phrase_projet.help": (
        "Ex. : « Ouvrir un atelier de couture qui fabrique des uniformes pour les écoles et les entreprises de Lubumbashi. »"
    ),
    "q.activite_existante.label": "Votre activité existe-t-elle déjà ?",
    "q.activite_existante.answer": "Oui / Non",
    "q.activite_existante.help": "Si oui : depuis quand, et combien vendez-vous par mois environ ?",
    "f.activite_depuis.label": "Depuis quand ?",
    "f.ventes_actuelles_mois.label": "Combien vendez-vous par mois environ ?",
    "q.apprentissages.label": "Qu’avez-vous appris qui vous aidera à réussir ?",
    "q.apprentissages.answer": "Texte",
    "q.apprentissages.help": "Formation, expérience, apprentissage auprès d’un patron.",
    "q.motivation.label": "Pourquoi voulez-vous créer cette entreprise ?",
    "q.motivation.answer": "Texte",
    "q.motivation.help": "Ce qui vous motive ; ce que l’entreprise changera pour votre famille.",
    # --- Étape 2 --------------------------------------------------------------------------------------
    "step2.title": "Mes clients et mon marché",
    "step2.objective": ("montrer qu’il existe des clients prêts à acheter, et les lier aux opportunités du contenu local."),
    "step2.controls": (
        "Au moins un type de client et un lieu sont obligatoires.|Une pièce jointe est proposée si le fidèle déclare une promesse de commande."
    ),
    "step2.feeds": "section 3 « Mes clients et mon marché » ; critère « marché » de la grille.",
    "q.types_clients.label": "Qui sont vos clients ?",
    "q.types_clients.answer": "Choix multiples",
    "q.types_clients.help": ("Particuliers, écoles, commerçants, entreprises, administrations, grandes entreprises (mines, énergie, télécoms…)"),
    "opt.client.PARTICULIERS": "Particuliers",
    "opt.client.ECOLES": "écoles",
    "opt.client.COMMERCANTS": "commerçants",
    "opt.client.ENTREPRISES": "entreprises",
    "opt.client.ADMINISTRATIONS": "administrations",
    "opt.client.GRANDES_ENTREPRISES": "grandes entreprises (mines, énergie, télécoms…)",
    "q.lieu_clients.label": "Où sont-ils ?",
    "q.lieu_clients.answer": "Commune, ville",
    "q.lieu_clients.help": "Ex. : « Commune de Kampemba et quartiers voisins ».",
    "f.lieu_commune.label": "Commune",
    "f.lieu_ville.label": "Ville",
    "q.clients_par_mois.label": "Combien de clients pensez-vous servir chaque mois au début ?",
    "q.clients_par_mois.answer": "Nombre",
    "q.clients_par_mois.help": "Soyez prudent : mieux vaut un chiffre que vous êtes sûr d’atteindre.",
    "q.promesses.label": "Avez-vous déjà des clients ou des promesses de commande ?",
    "q.promesses.answer": "Oui / Non + texte",
    "q.promesses.help": "Nom du client, quantité, bon de commande s’il existe (pièce jointe possible).",
    "q.grande_entreprise.label": "Votre projet peut-il servir une grande entreprise ou un marché public ?",
    "q.grande_entreprise.answer": "Oui / Non + texte",
    "q.grande_entreprise.help": ("Ex. : « Uniformes pour le personnel d’une société minière ». Lien avec la loi sur le contenu local."),
    "q.pole_zone.label": "Dans quel pôle ou quelle zone économique travaillez-vous ?",
    "q.pole_zone.answer": "Liste",
    "q.pole_zone.help": "Liste des neuf pôles stratégiques et des cinq zones économiques du Programme.",
    # --- Étape 3 --------------------------------------------------------------------------------------
    "step3.title": "Mes concurrents et ma différence",
    "step3.objective": "connaître ceux qui vendent déjà la même chose et ce qui rendra le projet meilleur.",
    "step3.controls": "La question « pourquoi chez vous » est obligatoire.",
    "step3.feeds": "section 3 du plan (concurrence) ; critère « marché » de la grille.",
    "q.concurrents.label": "Qui vend déjà ce que vous voulez vendre, près de vos clients ?",
    "q.concurrents.answer": "Texte",
    "q.concurrents.help": "Ex. : « Trois ateliers au marché Mzee, des uniformes importés vendus en boutique ».",
    "q.prix_concurrents.label": "À quel prix vendent-ils ?",
    "q.prix_concurrents.answer": "Texte ou nombre",
    "q.prix_concurrents.help": "Allez demander les prix : c’est la meilleure information.",
    "f.prix_concurrents.label": "Prix habituel (nombre)",  # ajout : comparaison de l'étape 4
    "q.pourquoi_chez_vous.label": "Pourquoi les clients viendront-ils chez vous plutôt que chez eux ?",
    "q.pourquoi_chez_vous.answer": "Texte",
    "q.pourquoi_chez_vous.help": "Qualité, prix, délai, proximité, service, produit local…",
    # --- Étape 4 --------------------------------------------------------------------------------------
    "step4.title": "Ce que je vends et mes prix",
    "step4.objective": "fixer pour chaque produit un prix qui couvre son coût.",
    "step4.controls": (
        "Alerte si le prix de vente est inférieur au coût de revient.|"
        "Alerte si le prix est très éloigné de celui des concurrents déclaré à l’étape 3.|"
        "Devise au choix : USD ou CDF, la même pour tout le plan."
    ),
    "step4.feeds": ("section 4 « Ce que je vends » et la fiche financière ; critère « viabilité financière » de la grille."),
    "q.devise.label": "Devise du plan",  # ajout
    "q.devise.answer": "USD ou CDF",
    "q.devise.help": "Devise au choix : USD ou CDF, la même pour tout le plan.",
    "q.produits.label": "Quels produits ou services allez-vous vendre ?",
    "q.produits.answer": "Liste (jusqu’à 5)",
    "q.produits.help": "Commencez par le produit qui rapportera le plus.",
    "f.produit.nom.label": "Produit ou service",
    "f.produit.unite.label": "Unité de vente",
    "q.cout_revient.label": "Pour chaque produit : combien coûtent les matières et fournitures pour en fabriquer un ?",
    "q.cout_revient.answer": "Calculette « coût de revient »",
    "q.cout_revient.help": "Ex. : tissu, fil, boutons pour un uniforme.",
    "q.prix_vente.label": "À quel prix allez-vous le vendre ?",
    "q.prix_vente.answer": "Nombre",
    "q.prix_vente.help": "L’assistant affiche la marge et la compare au prix des concurrents.",
    "q.ventes_mois.label": "Combien pensez-vous en vendre par mois ?",
    "q.ventes_mois.answer": "Nombre par mois",
    "q.ventes_mois.help": "Au début, puis après six mois.",
    "f.ventes_debut.label": "Au début",
    "f.ventes_6_mois.label": "Après six mois",
    # --- Étape 5 --------------------------------------------------------------------------------------
    "step5.title": "Ce dont j’ai besoin pour démarrer",
    "step5.objective": "calculer le montant à financer et la part apportée par le fidèle.",
    "step5.controls": (
        "Montant demandé à la levée de fonds = besoin total − apport éventuel du fidèle (zéro accepté).|"
        "Les devis ou photos du matériel peuvent être joints.|"
        "Le montant demandé doit être compris entre 10 000 et 25 000 USD (section 1.5) ; sinon, l’assistant propose "
        "d’élargir le projet, de s’associer ou de le découper en phases."
    ),
    "step5.feeds": "section 6 « Mon besoin de financement » ; tranches et jalons proposés à l’étude GCL.",
    "q.materiel.label": "De quel matériel avez-vous besoin ?",
    "q.materiel.answer": "Liste chiffrée",
    "q.materiel.help": "Pré-remplie selon le métier : machine, outils, mobilier… Indiquez ce que vous avez déjà.",
    "f.materiel.deja.label": "Je l’ai déjà",
    "q.stock.label": "Quel stock de départ faut-il acheter ?",
    "q.stock.answer": "Liste chiffrée",
    "q.stock.help": "Matières premières pour les premières semaines.",
    "q.frais.label": "Quels frais pour démarrer ?",
    "q.frais.answer": "Liste chiffrée",
    "q.frais.help": "Aménagement du local, formalisation de l’entreprise, premier loyer…",
    "q.fonds_roulement.label": "Combien faut-il pour tenir les premiers mois, avant que les ventes suffisent ?",
    "q.fonds_roulement.answer": "Calculé, modifiable",
    "q.fonds_roulement.help": "Fonds de roulement : l’assistant propose un montant à partir de l’étape 6.",
    "q.apport.label": "Apportez-vous vous-même quelque chose (argent, matériel, local) ?",
    "q.apport.answer": "Nombre, facultatif",
    "q.apport.help": "Aucun apport n’est exigé. Si vous en avez un, même petit, c’est un atout pour votre projet.",
    "f.apport_montant.label": "Montant de votre apport",
    "f.apport_detail.label": "Détail (argent, matériel, local)",
    # --- Étape 6 --------------------------------------------------------------------------------------
    "step6.title": "Mes charges et mes ventes chaque mois",
    "step6.objective": "vérifier que l’entreprise peut vivre seule, et à partir de quand.",
    "step6.controls": (
        "L’assistant calcule le seuil de rentabilité et le plan de trésorerie sur 24 mois (section 3).|"
        "Alerte si la trésorerie devient négative un mois donné, avec la proposition d’augmenter le fonds de roulement."
    ),
    "step6.feeds": ("section 7 « Mes chiffres clés » et la fiche financière ; critère « viabilité financière » de la grille."),
    "q.charges.label": "Quelles dépenses aurez-vous chaque mois, que vous vendiez ou non ?",
    "q.charges.answer": "Liste chiffrée",
    "q.charges.help": ("Loyer, électricité, salaires, transport, téléphone, taxes… (pré-remplie selon le métier)."),
    "q.remuneration_porteur.label": "Combien comptez-vous vous verser chaque mois ?",
    "q.remuneration_porteur.answer": "Nombre",
    "q.remuneration_porteur.help": "Une rémunération raisonnable pour vous-même.",
    "q.saisonnalite.label": "Vos ventes vont-elles varier selon les mois ?",
    "q.saisonnalite.answer": "Choix + texte",
    "q.saisonnalite.help": "Ex. : rentrée scolaire, fêtes, saison des pluies.",
    "f.saison_coefficients.label": (
        "Pour chaque mois de l’année : ventes en % d’un mois habituel (100 = mois habituel)"
    ),  # ajout : « avec la saisonnalité déclarée » (3.4)
    # --- Étape 7 --------------------------------------------------------------------------------------
    "step7.title": "Mon organisation et mon équipe",
    "step7.objective": "savoir où et comment l’entreprise fonctionnera, et combien d’emplois elle crée.",
    "step7.controls": "Le nombre d’emplois est obligatoire (zéro accepté).",
    "step7.feeds": "section 5 « Comment je vais travailler » ; critères « faisabilité » et « impact » de la grille.",
    "q.lieu_travail.label": "Où allez-vous travailler ?",
    "q.lieu_travail.answer": "Choix + texte",
    "q.lieu_travail.help": "Chez moi, local loué, marché, sur le site du client…",
    "opt.lieu.CHEZ_MOI": "Chez moi",
    "opt.lieu.LOCAL_LOUE": "local loué",
    "opt.lieu.MARCHE": "marché",
    "opt.lieu.SITE_CLIENT": "sur le site du client",
    "opt.lieu.AUTRE": "autre",
    "q.emplois.label": "Qui travaillera avec vous, et combien d’emplois allez-vous créer ?",
    "q.emplois.answer": "Nombre + texte",
    "q.emplois.help": "Emplois à temps plein, à temps partiel, apprentis. Femmes et jeunes à préciser.",
    "f.emplois_total.label": "Nombre d’emplois",
    "f.emplois_temps_plein.label": "Emplois à temps plein",
    "f.emplois_temps_partiel.label": "à temps partiel",
    "f.emplois_apprentis.label": "apprentis",
    "f.emplois_femmes.label": "Femmes",
    "f.emplois_jeunes.label": "jeunes",
    "q.forme_juridique.label": "Sous quelle forme allez-vous formaliser votre entreprise ?",
    "q.forme_juridique.answer": "Liste + « je ne sais pas »",
    "q.forme_juridique.help": "GCL vous conseille : la formalisation est le jalon M3 de l’accompagnement.",
    "opt.forme.JE_NE_SAIS_PAS": "je ne sais pas",
    "q.fournisseurs.label": "Qui sont vos fournisseurs principaux ?",
    "q.fournisseurs.answer": "Texte",
    "q.fournisseurs.help": "Où achetez-vous vos matières et votre matériel ?",
    # --- Étape 8 --------------------------------------------------------------------------------------
    "step8.title": "Mes risques et mon calendrier",
    "step8.objective": "prévoir ce qui peut mal tourner et fixer les étapes des 24 mois.",
    "step8.controls": "Au moins deux risques avec leur solution.",
    "step8.feeds": ("section 8 « Mes risques » et section 9 « Mon calendrier » ; jalons de décaissement par tranches."),
    "q.risques.label": "Qu’est-ce qui pourrait empêcher votre projet de réussir ?",
    "q.risques.answer": "Liste guidée",
    "q.risques.help": "Panne de matériel, manque de clients, hausse des prix, maladie, vol…",
    "opt.risque.PANNE": "Panne de matériel",
    "opt.risque.CLIENTS": "manque de clients",
    "opt.risque.PRIX": "hausse des prix",
    "opt.risque.MALADIE": "maladie",
    "opt.risque.VOL": "vol",
    "opt.risque.AUTRE": "autre",
    "q.solutions.label": "Que ferez-vous si cela arrive ?",
    "q.solutions.answer": "Texte par risque",
    "q.solutions.help": "Ex. : « contrat d’entretien avec un réparateur », « épargne de sécurité ».",
    "q.jalons.label": "Quand pensez-vous atteindre chaque étape ?",
    "q.jalons.answer": "Dates proposées",
    "q.jalons.help": (
        "Formalisation (M3), premiers clients réguliers (M6), Attestation GCL (M12), premier marché auprès d’une "
        "entreprise (M18), maturité (M24)."
    ),
    "f.date_demarrage.label": "Date de démarrage prévue",  # ajout : base des dates proposées
    "jalon.M3": "Formalisation",
    "jalon.M6": "premiers clients réguliers",
    "jalon.M12": "Attestation GCL",
    "jalon.M18": "premier marché auprès d’une entreprise",
    "jalon.M24": "maturité",
    # --- Dernière étape -------------------------------------------------------------------------------
    "final.title": "Dernière étape : relecture, engagements et dépôt",
    "final.1": "L’assistant affiche le plan généré ; le fidèle peut corriger chaque section.",
    "final.2": (
        "Le fidèle coche ses engagements : informations sincères, projet en son nom propre (pas de prête-nom), "
        "acceptation de l’étude par GCL et de l’accompagnement de 24 mois."
    ),
    "final.3": "Il télécharge son plan en PDF ou le partage.",
    "final.4": ("Bouton « Déposer mon projet » : saisie du code de la communauté, puis validation de la qualité de membre sous 5 jours."),
    "engagement.sincerite": "Informations sincères",
    "engagement.nompropre": "projet en mon nom propre (pas de prête-nom)",
    "engagement.etude": "accepter l’étude de GCL et l’accompagnement de 24 mois",
    "engagement.redevabilite": "rendre compte à ma communauté",
    # --- Section 3 : calculettes ----------------------------------------------------------------------
    "calc.marge_phrase": ("Sur chaque {produit} vendu à {prix}, il vous reste {marge} pour payer vos charges et vous rémunérer."),
    "calc.seuil_phrase": (
        "Vous devez vendre au moins {seuil} {unites} par mois pour couvrir toutes vos charges{remuneration}. Vous en prévoyez {ventes}{suite}"
    ),
    "calc.seuil_remuneration": ", y compris votre propre rémunération",
    "calc.seuil_ok": " au début : votre projet couvre ses charges dès le premier mois, avec une marge de sécurité de {ecart} {unites}.",
    "calc.seuil_plus_tard": " au début : votre projet couvre ses charges à partir du mois {mois}.",  # ajout
    "calc.seuil_ko": (
        " au début : à ce niveau, votre projet ne couvre pas encore ses charges ; revoyez vos prix, vos charges ou vos ventes prévues."
    ),  # ajout
    "calc.tresorerie_rouge": "Le tableau affiche un signal rouge pour tout mois où la trésorerie devient négative.",
    # --- Alertes (contrôles automatiques) -------------------------------------------------------------
    "alert.prix_sous_cout": "Le prix de vente de « {produit} » ({prix}) est inférieur à son coût de revient ({cout}).",
    "alert.prix_concurrents": (
        "Le prix de « {produit} » ({prix}) est très éloigné de celui des concurrents déclaré à l’étape 3 ({concurrent}) : écart de {ecart} %."
    ),
    "alert.tresorerie_negative": (
        "La trésorerie devient négative au mois {mois} ({montant}). Proposition : augmenter le fonds de roulement à {propose}."
    ),
    "alert.ventes_actuelles": "Si l’activité existe, le chiffre de ventes actuel est demandé.",
    "alert.promesse_piece": "Une pièce jointe est proposée si le fidèle déclare une promesse de commande.",
    "alert.emplois_detail": "Le détail des emplois dépasse le nombre d’emplois déclaré.",  # ajout
    "alert.taux_manquant": (
        "Le taux du jour (CDF pour 1 USD) n’est pas encore fixé par GCL : la fourchette de 10 000 à 25 000 USD ne peut "
        "pas être vérifiée pour un plan en francs congolais."
    ),  # ajout
    "alert.montant_dans_fourchette": "dans la fourchette",
    # --- Section 4 : modèle de plan -------------------------------------------------------------------
    "plan.header": "PLAN D’AFFAIRES SIMPLIFIÉ : FOI ET PROSPÉRITÉ",
    "plan.s1": "1. Le porteur",
    "plan.s2": "2. Le projet en une phrase",
    "plan.s3": "3. Mes clients et mon marché",
    "plan.s4": "4. Ce que je vends",
    "plan.s5": "5. Comment je vais travailler",
    "plan.s6": "6. Mon besoin de financement",
    "plan.s7": "7. Mes chiffres clés",
    "plan.s8": "8. Mes risques et mes solutions",
    "plan.s9": "9. Mon calendrier",
    "plan.s10": "10. Mes engagements",
    "plan.s10.text": (
        "Informations sincères ; projet en mon nom propre ; accepter l’étude de GCL et l’accompagnement de 24 mois ; "
        "rendre compte à ma communauté."
    ),
    "plan.activite_existante": "activité existante",
    "plan.activite_nouvelle": "activité nouvelle",
    "plan.s4.cols": "produit|coût de revient|prix de vente|marge|ventes prévues par mois",
    "plan.s6.cols": ("matériel|stock|frais de démarrage|fonds de roulement|besoin total|mon apport|montant demandé à la levée de fonds"),
    "plan.s7.ventes": "Ventes mensuelles (mois 1, 6, 12, 24)",
    "plan.s7.charges": "charges fixes",
    "plan.s7.seuil": "seuil de rentabilité",
    "plan.s7.premier_mois": "premier mois où l’entreprise couvre ses charges",
    "plan.s8.cols": "risque|ce que je ferai",
    "plan.footer": (
        "Plan généré avec l’assistant Foi et Prospérité. Ce plan ne vaut pas validation : chaque projet est étudié par "
        "GCL. Génération Contenu Local est une initiative portée par l’Incubateur Génération Contenu Local."
    ),
    # --- Section 5 : fiche financière -----------------------------------------------------------------
    "fiche.title": "5 · LA FICHE FINANCIÈRE",
    "fiche.51": "5.1. Besoin de démarrage",
    "fiche.51.cols": "Poste|Détail|Montant",
    "fiche.materiel": "Matériel",
    "fiche.stock": "Stock de départ",
    "fiche.frais": "Frais de démarrage",
    "fiche.fdr": "Fonds de roulement",
    "fiche.fdr.detail": "calculé (3.2)",
    "fiche.besoin": "Besoin total",
    "fiche.apport": "Apport du porteur",
    "fiche.montant": "Montant demandé à la levée de fonds",
    "fiche.52": "5.2. Compte d’exploitation prévisionnel",
    "fiche.52.cols": "Rubrique|Mois 1|Mois 6|Mois 12|Mois 24",
    "fiche.ventes": "Ventes",
    "fiche.achats": "Achats de matières",
    "fiche.marge_brute": "Marge brute",
    "fiche.charges_fixes": "Charges fixes",
    "fiche.dont_remuneration": "dont rémunération du porteur",
    "fiche.resultat": "Résultat du mois",
    "fiche.53": "5.3. Plan de trésorerie (extrait affiché ; 24 mois en annexe)",
    "fiche.53.cols": "Mois|Encaissements|Décaissements|Trésorerie fin de mois",
    # --- Section 6 : exemple fictif -------------------------------------------------------------------
    "exemple.title": "Atelier de confection « Mama Esther » (exemple fictif)",
    "exemple.warning": (
        "Exemple inventé pour illustrer le fonctionnement de l’assistant. Les montants (en USD) ne sont ni des prix de "
        "référence ni des recommandations."
    ),
    # --- Section 7 : mode accompagné ------------------------------------------------------------------
    "accomp.intro": (
        "Beaucoup de fidèles auront besoin d’aide. Le mode accompagné permet à l’Ambassadeur GCL ou à un volontaire formé "
        "de remplir l’assistant avec le fidèle, au stand d’inscription, après la Session ou sur rendez-vous."
    ),
    "accomp.rule1": (
        "Le fidèle se connecte sur son propre compte ; l’accompagnateur l’aide, sans jamais utiliser son propre compte à la place du fidèle."
    ),
    "accomp.rule2": ("L’accompagnateur est enregistré comme « aide à la rédaction » ; son nom figure dans le dossier, pas sur le plan."),
    "accomp.rule3": ("L’accompagnateur pose les questions, reformule, aide à chiffrer ; les réponses restent celles du fidèle."),
    "accomp.rule4": "L’aide est gratuite. Aucun accompagnateur ne peut demander d’argent ou de faveur.",
    "accomp.rule5": (
        "Un accompagnateur ne peut pas valider la qualité de membre d’un fidèle qu’il a aidé à rédiger son plan s’il est "
        "aussi son proche (règle de conflit d’intérêts de la Charte)."
    ),
    "accomp.quality.AMBASSADEUR": "Ambassadeur GCL",
    "accomp.quality.VOLONTAIRE": "volontaire formé",
    # --- Section 8 : règles ---------------------------------------------------------------------------
    "rules.rewording1": ("Une aide automatique peut reformuler les réponses du fidèle en phrases claires et corriger l’orthographe."),
    "rules.rewording2": (
        "Elle n’invente jamais un chiffre, un client, une promesse de commande ou une expérience. Toute information absente "
        "reste signalée comme « à compléter »."
    ),
    "rules.rewording3": "Le fidèle voit et approuve chaque reformulation avant qu’elle entre dans son plan.",
    "rules.privacy": (
        "Les réponses sont des données personnelles ; elles ne sont visibles que du fidèle, de son accompagnateur pendant "
        "la séance et de l’équipe GCL chargée de l’étude."
    ),
    "rules.privacy_contact": "Contact : protection.donnees@generationcontenulocal.cd.",
}
