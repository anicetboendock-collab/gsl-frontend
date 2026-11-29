# Foi et Prospérité : Dimanche, Vendredi et Sabbat du Contenu Local

Foi et Prospérité est le volet du Programme qui s'adresse aux communautés de foi. Il permet à un fidèle de transformer une idée en entreprise : son projet est étudié gratuitement par GCL, puis financé par sa propre communauté, de fidèle à fidèle, et accompagné pendant vingt-quatre mois. C'est aussi le volet qui suscitera le plus de questions sur l'argent et la religion : ce chapitre vous donne les règles qui permettent d'y répondre sans hésiter.

## 1. Pourquoi un volet Foi et Prospérité

### 1.1 Le contenu local concerne toute la société

Le Programme part d'un constat simple : le contenu local ne concerne pas seulement les entreprises et les universités, il concerne toute la société. Le projet Foi et Prospérité permet aux hommes, aux femmes et aux jeunes croyants de bénéficier des avantages de la loi sur le contenu local, en s'appuyant sur les enseignements bibliques et coraniques. Il est ouvert à toutes les communautés de foi qui le souhaitent.
<!-- src: dossier-v7.5 p.25 -->

La page publique du volet le résume en une phrase : « Informer ne suffit pas. » La Loi n° 26/018 du 30 juin 2026 sur le contenu local et la Loi n° 26/017 du 30 juin 2026 sur la sous-traitance ouvrent aux Congolais l'accès à la richesse produite sur leur sol ; mais un fidèle bien informé reste bloqué s'il n'a pas de quoi créer son entreprise. Le Dimanche du Contenu Local (et ses équivalents du vendredi et du samedi) réunit donc trois choses que l'on trouve rarement ensemble : l'enseignement, l'accompagnement et le financement communautaire. L'Église finance les premiers pas de ses fidèles, et GCL les accompagne jusqu'à ce que leur entreprise tienne debout.
<!-- src: Module_FP 05_Contenus_page_site_DCL « Informer ne suffit pas » -->

### 1.2 Sa place dans la stratégie

Foi et Prospérité n'est pas un à-côté. Dans le Plan stratégique 2027-2031, il fait partie de la cinquième des sept solutions phares, « Trésorerie et financement de fidèle à fidèle », aux côtés de Cash-Flow Direct. La synthèse du Plan cite les communautés de foi parmi les partenaires avec lesquels le Programme travaille, au même titre que les universités, les banques, la diaspora et les partenaires internationaux.
<!-- src: Synthese_Plan_Strategique p.3 et p.4 -->

Le volet relie aussi plusieurs autres dispositifs : la Charte du Collège des Parrains prévoit un front d'engagement « Communautés de foi », par lequel un parrain accompagne le projet auprès des communautés qui le souhaitent ; la page « À propos » cite Foi et Prospérité parmi les réponses du Programme à l'enjeu « emploi et égalité des chances ».
<!-- src: Charte_College_Parrains p.2 ; dossier-v7.5 p.29 -->

Vous devrez souvent le dire : Foi et Prospérité ne fait pas de GCL une organisation religieuse. Le Programme reste une initiative privée d'intérêt public. Il propose aux communautés un outil, que chacune adopte librement, et il ne cite nominativement aucune communauté ni aucune personnalité sur la page publique qui présente le volet.
<!-- src: dossier-v7.5 p.26 (note d'intégration) ; Synthese_Plan_Strategique p.4 -->

## 2. Trois sous-entrées, un seul moteur

### 2.1 Le principe

L'entrée « Foi et Prospérité » du site et de la plateforme compte trois sous-entrées, qui partagent le même moteur : même parcours de projet, mêmes règles de collecte, même accompagnement, même Prix. Seuls changent le jour de culte, les libellés et les contenus spirituels.
<!-- src: Module_FP README §1 ; 01_Specification_fonctionnelle §0 -->

| Sous-entrée | Public | Jour de culte | Rendez-vous mensuel | Levée de fonds |
|---|---|---|---|---|
| Dimanche du Contenu Local | Églises qui célèbrent le dimanche | dimanche | dernier dimanche du mois | dernier dimanche du trimestre |
| Vendredi du Contenu Local | Mosquées et communautés musulmanes | vendredi | dernier vendredi du mois, après la prière | dernier vendredi du trimestre |
| Sabbat du Contenu Local | Églises adventistes | samedi | dernier samedi du mois (horaire paramétrable) | dernier samedi du trimestre (horaire paramétrable) |
<!-- src: Module_FP README §1 ; 05_Contenus_page_site_DCL page d'entrée -->

Depuis le 13 novembre 2026, le site fait **choisir le volet avant l'inscription**. Les boutons « Je suis fidèle, je m'inscris » et « Je représente une communauté » menaient tous deux au parcours du Dimanche ; ils ouvrent désormais un choix entre le Dimanche du Contenu Local (Églises qui célèbrent le dimanche), le Vendredi du Contenu Local (mosquées) et le Sabbat du Contenu Local (communautés adventistes). Le volet choisi est enregistré dans le profil du fidèle ou dans la fiche de la communauté. La devise affichée, « Pour tous les croyants : la foi au lieu de culte, le travail toute la semaine », n'est plus suivie de la mention « (devise à valider) » ; si l'Incubateur ne la retient pas, elle sera remplacée par le thème « Croire et bâtir ».
<!-- src: Note_corrections_site GCL-SITE-2026-11-COR §4.1 et §4.2 ; src/components/dcl/volet-choice.tsx ; page /foi-et-prosperite -->

Ce choix d'un moteur unique est important à expliquer. Il garantit qu'aucune tradition n'est traitée mieux qu'une autre : les mêmes règles de transparence, les mêmes contrôles et les mêmes délais s'appliquent à une Église, à une mosquée ou à une Église adventiste. Il évite aussi de multiplier les dispositifs, donc les coûts et les erreurs.

### 2.2 Des mots adaptés à chaque tradition

La plateforme adapte ses libellés à la tradition de la communauté :

| Notion | Dimanche | Vendredi | Sabbat |
|---|---|---|---|
| Communauté | Église | Mosquée / communauté | Église adventiste |
| Responsable religieux | Pasteur / prêtre | Imam | Pasteur / ancien |
| Rendez-vous | Dimanche du Contenu Local | Vendredi du Contenu Local | Sabbat du Contenu Local |
| Culte | Culte | Prière du vendredi | Culte du sabbat |
| Kit du responsable | Kit Pasteur | Kit de l'Imam | Kit Pasteur adventiste |
| Contribution | Don | Aumône volontaire (sadaqa) | Don |
<!-- src: Module_FP 01_Specification_fonctionnelle §0.1 -->

Dans ce chapitre, comme dans les documents techniques du module, « Église » désigne par commodité toute communauté de foi partenaire, et « Dimanche » tout jour de rendez-vous, quelle que soit la tradition.
<!-- src: Module_FP README §1 -->

### 2.3 Le respect des convictions

Trois règles traduisent le respect des convictions de chaque tradition :

- **Vendredi du Contenu Local** : le rendez-vous a lieu après la prière du vendredi ; aucun instrument ne porte d'intérêt (c'est d'ailleurs la règle générale du volet) ; la contribution est une aumône volontaire, distincte de la zakat.
- **Sabbat du Contenu Local** : aucune collecte n'est planifiable pendant les heures du sabbat. Un paramètre fixe l'horaire de la Session et de la collecte : soit le samedi soir après le coucher du soleil (réglage par défaut), soit le lendemain, dimanche. Ce choix est à trancher avec les responsables adventistes. Pendant les heures du sabbat, aucune notification de collecte ni d'inscription n'est envoyée aux membres d'une communauté adventiste.
- **Activités exclues** : chaque communauté peut déclarer une liste libre d'activités qu'elle refuse de financer ; un projet relevant d'une activité exclue ne peut pas lui être envoyé.
<!-- src: Module_FP 01_Specification_fonctionnelle §0.2 ; README §5 ; 07_Kit_Foi_et_Prosperite §4 -->

L'Assistant plan d'affaires applique la même logique : l'élevage de porcs n'est proposé qu'aux communautés du Dimanche, puisque les règles alimentaires des communautés du Vendredi et du Sabbat excluent le porc.
<!-- src: Assistant_Plan_Affaires p.19 (AGR-05) -->

La page publique résume ces engagements : aucun intérêt ; aucune collecte pendant les heures du sabbat sans l'accord des responsables adventistes.
<!-- src: Module_FP 05_Contenus_page_site_DCL « Nos engagements » -->

## 3. Les acteurs

### 3.1 Qui fait quoi

| Acteur | Rôle dans le volet |
|---|---|
| Fidèle | S'inscrit librement, déclare sa communauté, dépose son projet avec le code de son Église, suit son accompagnement |
| Communauté de foi partenaire (compte « Foi et Prospérité ») | Reçoit les fiches-projets, organise les collectes, enregistre les montants, rend compte |
| Responsable religieux (pasteur, prêtre, imam, ancien) | Administrateur du compte de la communauté |
| Ambassadeur GCL (titulaire et suppléant) | Gère le compte au quotidien par délégation du responsable religieux ; valide sous 5 jours la qualité de membre des fidèles qui déposent un projet |
| Référent local | Calendrier, annonces, relances |
| Trésorier | Saisie des collectes, des procès-verbaux et des tranches |
| Membre extérieur du comité de comptage | Co-signe les procès-verbaux de comptage |
| Donateur | Consulte la page de transparence d'un projet, donne par Mobile Money |
| Équipe GCL | Étudie, structure, valide et envoie les projets ; atteste les jalons |
| Responsable suivi-évaluation GCL | Indicateurs, rapports, score du Prix du Bon Berger |
| Jury indépendant de la conférence | Consulte les scores du Prix, en lecture seule |
<!-- src: Module_FP 01_Specification_fonctionnelle §1 -->

Une même personne peut cumuler plusieurs rôles : un fidèle peut aussi être le trésorier de son Église.
<!-- src: Module_FP 01_Specification_fonctionnelle §1 -->

### 3.2 L'entrée d'une communauté

Une communauté devient partenaire en ouvrant un compte « Foi et Prospérité » et en choisissant sa sous-entrée. Le formulaire d'inscription demande notamment la tradition, la dénomination, les activités exclues éventuelles, l'adresse, le responsable religieux, le référent local, le trésorier, le membre extérieur du comité de comptage et les références du compte « Fonds des Bâtisseurs » de la communauté (banque ou Mobile Money). L'Incubateur vérifie ensuite la communauté (appel du responsable, contrôle des pièces) avant de l'activer.
<!-- src: Module_FP 01_Specification_fonctionnelle §2 -->

| Statut | Signification |
|---|---|
| En attente | Inscription reçue, vérification en cours ; la communauté n'est pas visible des fidèles |
| Active | Vérifiée ; elle apparaît dans la liste proposée aux fidèles, reçoit des projets et participe aux levées de fonds |
| Suspendue | Abus signalé, ou rapport en retard de plus de 60 jours ; elle ne reçoit plus de fiches-projets |
| Retirée | Elle a quitté le volet ou en a été retirée |
<!-- src: Module_FP 01_Specification_fonctionnelle §2 ; 06_Tests_acceptation A1, A4 -->

À l'activation, la communauté reçoit un **code de l'Église**, par exemple `FP-DIM-KIN-0042` : « FP » pour Foi et Prospérité, « DIM », « VEN » ou « SAB » pour la sous-entrée, « KIN » pour la ville et un numéro d'ordre. Ce code n'est jamais affiché publiquement : le responsable religieux, l'Ambassadeur ou le référent le remet au fidèle qui veut déposer un projet. Le code seul ne valide rien : il rattache la demande à la bonne communauté, qui doit encore la valider. Il peut être renouvelé à tout moment sans toucher les membres déjà validés ni les demandes en attente.
<!-- src: Module_FP 01_Specification_fonctionnelle §2 bis « Le code de l'Église » -->

### 3.3 L'Ambassadeur GCL

L'Ambassadeur GCL est une innovation du volet : un membre de confiance de la communauté, à qui le responsable religieux délègue la gestion quotidienne du compte. Le responsable religieux n'a pas toujours le temps de traiter les demandes, les annonces et les rapports ; l'Ambassadeur le décharge sans lui retirer sa responsabilité.
<!-- src: Module_FP 05_Contenus_page_site_DCL page d'entrée ; 01_Specification_fonctionnelle §2 bis -->

- **Désignation** : par le responsable religieux, depuis son tableau de bord ; un titulaire et un suppléant au plus ; révocable à tout moment.
- **Conditions** : être membre validé de la communauté, avoir une identité vérifiée par GCL, accepter la charte de l'Ambassadeur.
- **Ce qu'il peut faire** : valider ou refuser la qualité de membre des fidèles qui déposent un projet, gérer et renouveler le code de l'Église, tenir le calendrier, les annonces, les relances et les rapports trimestriels, suivre les projets des fidèles.
- **Ce qu'il ne peut pas faire** : désigner un autre Ambassadeur, signer les tranches ou les procès-verbaux de comptage (réservés au responsable religieux et au trésorier), valider sa propre demande, modifier ses propres données de membre.
- **Conflit d'intérêts** : il se déclare et s'abstient pour un proche ; la demande est alors traitée par le responsable religieux ou par le suppléant.
- **Traçabilité et responsabilité** : chaque décision est enregistrée avec son auteur ; le responsable religieux reçoit un récapitulatif hebdomadaire et reste responsable des validations faites en son nom. Une validation de complaisance (non-membre, prête-nom) peut entraîner la suspension de l'Ambassadeur, voire de la communauté.
<!-- src: Module_FP 01_Specification_fonctionnelle §2 bis « L'Ambassadeur GCL » -->

> [!attention]
> L'Ambassadeur ne touche jamais à l'argent. Il ne signe ni les procès-verbaux de comptage ni les tranches : ces signatures sont réservées au responsable religieux et au trésorier. Cette séparation est voulue : celui qui atteste qu'une personne est membre ne doit pas être celui qui décaisse.

## 4. Le parcours du fidèle

### 4.1 L'inscription est libre

Le fidèle s'inscrit librement sur la plateforme, en déclarant sa communauté, sans code et sans validation. Il fournit son identité (qui devra correspondre à sa pièce d'identité lorsqu'elle sera vérifiée), son sexe et son année de naissance (pour suivre les cibles femmes et jeunes), son téléphone confirmé par SMS (un numéro, un compte), sa commune, son ancienneté dans la communauté, sa responsabilité dans la communauté et, s'il le souhaite, ses départements ou ministères et sa profession. Il donne son consentement au traitement de ses données, avec la mention que l'appartenance religieuse est une donnée sensible.
<!-- src: Module_FP 01_Specification_fonctionnelle §2 bis « Étape 1 » -->

Si sa communauté n'est pas encore partenaire, il peut l'indiquer (« Ma communauté n'est pas encore partenaire ») et s'inscrire quand même. Son compte est actif dès la confirmation du téléphone : il a son tableau de bord, son QR code d'accès à la Session, les enseignements du mois et l'accès aux parcours GCL (Parcours MPME, Bootcamp, Mémoire-projet). La communauté voit le nombre de ses inscrits déclarés et leurs départements, pour mobiliser, sans avoir à les valider.
<!-- src: Module_FP 01_Specification_fonctionnelle §0 bis et §2 bis -->

Sur la plateforme, le fidèle relève du profil « Particuliers » : « Fidèle Foi et Prospérité » est l'un des cinq usages que l'on peut cocher sur la fiche d'inscription FE-GCL-PARTICULIER-2026 (voir le chapitre 12).
<!-- src: dossier-v7.5 p.207-208 ; Fiche_Inscription_Particuliers p.1 -->

### 4.2 La vérification intervient au dépôt du projet

Le principe est de ne vérifier qu'au moment où cela compte. Quand le fidèle veut déposer un projet, il demande à son responsable religieux (ou à l'Ambassadeur, ou au référent) le code de son Église et le saisit. Une demande de validation est créée ; le responsable religieux ou l'Ambassadeur voit la fiche du fidèle et le titre du projet, puis atteste, ou refuse avec un motif, que cette personne est membre de la communauté. Une lettre de recommandation signée et cachetée peut être jointe au dossier.
<!-- src: Module_FP 01_Specification_fonctionnelle §2 bis « Étape 2 » -->

Le délai est de **5 jours**, avec une relance automatique au troisième jour. Sans réponse au cinquième jour, la demande est signalée au responsable religieux et au référent GCL : elle n'est **jamais** validée automatiquement. Une fois validé, le fidèle devient « membre validé » et n'a plus à ressaisir le code pour ses projets suivants dans la même communauté.
<!-- src: Module_FP 01_Specification_fonctionnelle §2 bis ; 06_Tests_acceptation J5, J7 -->

Deux autres paliers de vérification s'ajoutent : l'identité du porteur doit être vérifiée par GCL sur pièce pour déposer un projet ; le nom du porteur doit correspondre au titulaire du compte de l'entreprise pour recevoir des fonds.
<!-- src: Module_FP 01_Specification_fonctionnelle §2 bis « Règles générales » -->

Pourquoi ce double filtre ? Le code rattache le projet à la bonne communauté ; la validation par la communauté en garantit la sincérité. Le Programme se protège ainsi contre deux risques : qu'une personne extérieure se présente au nom d'une communauté pour en capter la collecte, et qu'une communauté gonfle artificiellement le nombre de ses membres pour le Prix du Bon Berger.

Des garde-fous techniques complètent le dispositif : blocage de 30 minutes après 5 codes erronés ; alerte si de nombreuses demandes viennent d'un même appareil ou si une communauté valide un nombre anormal de membres en peu de temps ; changement de numéro de téléphone jamais en libre-service, mais confirmé par la communauté et vérifié par GCL, suivi de 48 heures sans versement.
<!-- src: Module_FP 01_Specification_fonctionnelle §2 bis « Règles générales » -->

### 4.3 Les étapes d'un projet

| Étape | Statut | Qui agit | Ce qui se passe |
|---|---|---|---|
| 1 | Brouillon | Fidèle | Rédaction : idée, marché visé, besoin estimé, pièces |
| 1 bis | En attente de la communauté | Fidèle puis communauté | Dépôt avec le code ; validation de la qualité de membre sous 5 jours |
| 2 | Soumis | Plateforme | Le projet entre dans la file d'étude de GCL |
| 3 | En étude | GCL | Viabilité, marché, conformité, absence de prête-nom |
| 4 | En structuration | GCL et fidèle | Plan d'affaires, forme juridique, budget détaillé, jalons |
| 5a | Validé | GCL | Avis écrit ; génération de la fiche-projet |
| 5b | À retravailler | GCL | Retour écrit motivé ; le fidèle peut resoumettre |
| 6 | Envoyé à l'Église | GCL | Fiche-projet transmise au compte de la communauté, au plus tard 7 jours avant la levée de fonds |
| 7 | En collecte | Communauté | Présentation au jour de la levée de fonds |
| 8a / 8b | Financé / partiellement financé | Plateforme | Montant cible atteint ; sinon report au trimestre suivant ou réorganisation par phases |
| 9 | En accompagnement | GCL | 24 mois, jalons M3, M6, M12, M18, M24 |
| 10 | Mature | GCL | Les quatre conditions de maturité sont remplies |
| Sans objet | Abandonné | GCL | Projet arrêté ; fonds non versés réaffectés |
<!-- src: Module_FP 01_Specification_fonctionnelle §3 -->

Deux transitions sont interdites par le système : un projet ne peut pas être envoyé à une communauté s'il n'a pas été validé par GCL, et aucune tranche ne peut être enregistrée en dehors de la phase d'accompagnement (sauf la première, déclenchée au financement). Chaque changement de statut est historisé avec son auteur et sa date.
<!-- src: Module_FP 01_Specification_fonctionnelle §3 ; 06_Tests_acceptation B2, B5 -->

L'étude par GCL est gratuite. Le formulaire de dépôt affiche en permanence : « L'étude de votre projet par GCL est gratuite. Personne ne peut vous demander d'argent pour la soumettre. »
<!-- src: Module_FP 04_Ecrans_et_tableaux_de_bord §1.2 -->

### 4.4 Le tableau de bord du fidèle

Chaque fidèle inscrit dispose de son propre tableau de bord, au même titre que le responsable de sa communauté. Il y retrouve sa communauté et son statut (déclaré ou membre validé), ses prochains rendez-vous, son QR code de Session, son parcours GCL, la frise de son projet et l'avis de GCL, son financement (montant visé, montant réuni publié, tranches versées et à venir), son accompagnement (mentor, prochains jalons, pièces à déposer, cellule SOS-Dirigeant), ses contributions et leurs reçus, les projets validés de sa communauté à soutenir, l'enseignement du mois et ses échanges avec l'équipe GCL. Il n'y voit que ses propres données et les projets validés de sa communauté.
<!-- src: Module_FP 01_Specification_fonctionnelle §2 ter ; 06_Tests_acceptation J14 -->

## 5. L'Assistant plan d'affaires

### 5.1 À quoi il sert

Beaucoup de fidèles ont une idée solide mais n'ont jamais écrit de plan d'affaires. L'Assistant plan d'affaires transforme leurs réponses à des questions simples en un plan d'affaires simplifié de deux pages et une fiche financière (besoin de démarrage, montant demandé, ventes et charges sur 24 mois, seuil de rentabilité). Le plan est joint automatiquement au dépôt du projet. Le principe directeur est clair : le fidèle reste l'auteur de son projet ; l'outil l'aide à structurer et à chiffrer, il ne décide pas à sa place.
<!-- src: Assistant_Plan_Affaires p.2 (§1, 1.2) -->

L'Assistant est destiné à tout fidèle inscrit dans le parcours, avant le dépôt. Aucun niveau d'études n'est exigé : chaque question a une aide et un exemple. Il fonctionne sur téléphone, avec saisie au clavier ou dictée ; il sauvegarde chaque réponse et permet de reprendre plus tard. Huit étapes de 5 à 10 minutes chacune, pour une durée totale indicative de 45 à 75 minutes. La langue de départ est le français ; le lingala, le swahili, le kikongo et le tshiluba pourront être ajoutés (l'ordre de mise en service reste à décider).
<!-- src: Assistant_Plan_Affaires p.2 (1.1, 1.3) et p.17 (8.6) -->

### 5.2 Les huit étapes

| Étape | Titre | Ce qu'elle établit |
|---|---|---|
| 1 | Moi et mon projet | Qui porte le projet et ce qu'il veut faire, en une phrase ; choix du métier |
| 2 | Mes clients et mon marché | L'existence de clients prêts à acheter, le lien avec une grande entreprise ou un marché public, le pôle ou la zone économique |
| 3 | Mes concurrents et ma différence | Qui vend déjà, à quel prix, et pourquoi les clients viendront |
| 4 | Ce que je vends et mes prix | Pour chaque produit, un prix qui couvre son coût |
| 5 | Ce dont j'ai besoin pour démarrer | Le montant à financer et l'apport éventuel du fidèle |
| 6 | Mes charges et mes ventes chaque mois | La capacité de l'entreprise à vivre seule, et à partir de quand |
| 7 | Mon organisation et mon équipe | Le lieu, l'équipe, les emplois créés (dont femmes et jeunes), la forme juridique |
| 8 | Mes risques et mon calendrier | Ce qui peut mal tourner, les solutions, et les étapes des 24 mois |
<!-- src: Assistant_Plan_Affaires p.4-8 -->

À la fin, le fidèle relit le plan, coche ses engagements (informations sincères, projet en son nom propre sans prête-nom, acceptation de l'étude par GCL et de l'accompagnement de 24 mois), le télécharge, puis le dépose avec le code de sa communauté.
<!-- src: Assistant_Plan_Affaires p.8 -->

### 5.3 Les 27 métiers et le montant demandé

À la première étape, le fidèle choisit le métier le plus proche de son projet parmi **27 métiers répartis en 7 familles** : alimentation (4 métiers, de la boulangerie à la transformation du manioc et du maïs), agriculture et élevage (5), confection et artisanat (5, dont la couture d'uniformes et de tenues de travail, la menuiserie et la soudure), commerce (4), transport et logistique (2), services aux entreprises (5, dont le nettoyage, le gardiennage et la blanchisserie industrielle) et services aux personnes (2). L'Assistant pré-remplit alors des listes types (matériel, stock, charges, unité de vente, points de vigilance), que le fidèle corrige : aucune liste ne fixe de prix. Un projet hors liste reste possible sous « Autre activité ».
<!-- src: Assistant_Plan_Affaires p.2 (1.4) et p.18-25 (§9) -->

Plusieurs fiches métiers soulignent le lien avec le contenu local : restauration des bases vie et des chantiers, uniformes et vêtements de sécurité des entreprises, nettoyage des sites industriels, linge des hôtels, hôpitaux et bases vie, sous-traitance logistique.
<!-- src: Assistant_Plan_Affaires p.18-24 -->

> [!chiffre]
> Décision GCL : le montant demandé à la levée de fonds est compris entre **10 000 et 25 000 USD par projet** (ou l'équivalent en francs congolais au taux du jour). **Aucun apport n'est exigé** du porteur ; un apport éventuel est mis en valeur comme un signe d'engagement.

Ce montant n'a pas été choisi au hasard : il correspond à une petite entreprise qui emploie du personnel. L'Assistant oriente donc vers des projets de taille MPME plutôt que vers une activité individuelle. En dessous de 10 000 USD, il propose d'élargir le projet ou de s'associer avec d'autres fidèles porteurs d'un projet voisin ; au-dessus de 25 000 USD, il propose de découper le projet en phases. La fiche « flotte de motos ou de tricycles » le dit explicitement : un seul véhicule ne suffit pas à atteindre le montant minimum.
<!-- src: Assistant_Plan_Affaires p.3 (1.5) et p.22 (TRA-01) -->

### 5.4 Les calculettes

L'Assistant calcule pour le fidèle, en expliquant chaque résultat par une phrase : le coût de revient et la marge de chaque produit ; le besoin total (matériel, stock de départ, frais de démarrage, fonds de roulement) et le montant demandé (besoin total moins apport éventuel) ; le seuil de rentabilité (charges fixes mensuelles divisées par la marge unitaire moyenne) ; le plan de trésorerie sur 24 mois, avec un signal rouge pour tout mois où la trésorerie deviendrait négative.
<!-- src: Assistant_Plan_Affaires p.9-10 (§3) -->

Le document de conception illustre l'outil par un exemple **fictif**, un atelier de confection de six couturières : besoin total de 13 400 USD, apport de la porteuse de 1 400 USD, montant demandé de 12 000 USD, seuil de rentabilité de 250 pièces par mois pour 300 pièces prévues au début. Si vous l'utilisez en présentation, précisez toujours qu'il s'agit d'un exemple inventé : ses montants ne sont ni des prix de référence ni des recommandations.
<!-- src: Assistant_Plan_Affaires p.13-14 (§6) -->

### 5.5 Le mode accompagné et les garde-fous

Le mode accompagné permet à l'Ambassadeur GCL ou à un volontaire formé (séance de 2 heures animée par GCL) de remplir l'Assistant avec le fidèle, au stand d'inscription, après la Session ou sur rendez-vous. Le fidèle se connecte sur son propre compte ; l'accompagnateur pose les questions et aide à chiffrer, mais les réponses restent celles du fidèle. L'aide est gratuite ; aucun accompagnateur ne peut demander d'argent ni de faveur ; un accompagnateur proche du fidèle ne peut pas valider sa qualité de membre.
<!-- src: Assistant_Plan_Affaires p.15 (§7) -->

Les garde-fous visent un objectif résumé par le document : « une aide utile, jamais une fabrique de faux plans ». L'aide automatique à la rédaction peut reformuler et corriger l'orthographe, mais n'invente jamais un chiffre, un client, une promesse de commande ou une expérience ; le fidèle approuve chaque reformulation. L'analyste GCL voit le plan et les réponses brutes avec l'historique ; les plans trop semblables entre porteurs sont signalés (contrôle anti-copie). Avant le dépôt, un message rappelle : « Votre plan sera étudié par GCL. Il peut être validé, à retravailler ou refusé. Aucun montant n'est garanti. » Le pied de page du plan précise qu'il ne vaut pas validation.
<!-- src: Assistant_Plan_Affaires p.11 et p.16 (8.1 à 8.3) -->

Le document de conception indique que l'aide automatique est retenue dès la première version ; sur la plateforme, elle reste désactivée tant qu'aucun service n'a été choisi. Ce point est à préciser par la direction.
<!-- src: Assistant_Plan_Affaires p.16 (8.1) ; comparatif-v3.1-v7.5 §4 -->

Les réponses sont des données personnelles : seuls le fidèle, son accompagnateur pendant la séance et l'équipe GCL chargée de l'étude y ont accès. La communauté ne voit le projet qu'une fois validé par GCL et envoyé pour la levée de fonds, sous forme de fiche-projet.
<!-- src: Assistant_Plan_Affaires p.16 (8.4) -->

## 6. Les deux rendez-vous

### 6.1 Le rendez-vous mensuel

Chaque mois, le dernier jour de culte (dernier dimanche, dernier vendredi ou dernier samedi), une communauté hôte, qui change chaque mois dans chaque tradition, accueille un culte thématique et une **Session** après le culte : la loi expliquée simplement, les opportunités du moment, l'orientation et l'inscription. La Session est réservée aux fidèles inscrits sur la plateforme, contrôlés à l'entrée par le QR code de leur compte ; un non-inscrit peut créer son compte sur place. Les présences alimentent les indicateurs de la communauté.
<!-- src: Module_FP 01_Specification_fonctionnelle §4.1 et §5 ; 05_Contenus_page_site_DCL « Les deux rendez-vous » -->

### 6.2 La levée de fonds trimestrielle

Le dernier jour de culte de mars, juin, septembre et décembre, **toutes les communautés actives d'une même tradition** tiennent leur levée de fonds le même jour. Chacune présente les projets validés de ses propres fidèles et collecte pour eux.
<!-- src: Module_FP 01_Specification_fonctionnelle §4.2 -->

Le calendrier est strict : les soumissions éligibles sont closes 21 jours avant la levée de fonds (paramètre réglable) ; les fiches-projets sont envoyées aux communautés au plus tard 7 jours avant ; un projet validé après la clôture, ou encore en attente de validation par sa communauté à la clôture, passe automatiquement au trimestre suivant. La page publique le dit ainsi : les projets doivent être soumis au plus tard trois semaines avant la fin du trimestre.
<!-- src: Module_FP 01_Specification_fonctionnelle §2 bis et §4.2 ; 05_Contenus_page_site_DCL -->

Une levée de fonds d'une tradition n'affiche que les communautés de cette tradition, et une communauté suspendue n'y participe pas.
<!-- src: Module_FP 06_Tests_acceptation A4, C5 -->

Les dates de 2027 sont publiées sur la page Foi et Prospérité depuis le 13 novembre 2026 :

| Trimestre | Dimanche | Vendredi | Sabbat |
|---|---|---|---|
| 1er trimestre | 28 mars 2027 | 26 mars 2027 | 27 mars 2027 |
| 2e trimestre | 27 juin 2027 | 25 juin 2027 | 26 juin 2027 |
| 3e trimestre | 26 septembre 2027 | 24 septembre 2027 | 25 septembre 2027 |
| 4e trimestre | 19 décembre 2027 | 17 décembre 2027 | 18 décembre 2027 |
<!-- src: Note_corrections_site GCL-SITE-2026-11-COR §4.3 ; page /foi-et-prosperite (LEVEES_2027, identiques à backend/dcl/calendar.py) -->

## 7. L'argent : des règles qui ne se discutent pas

### 7.1 GCL ne détient jamais les fonds

> [!attention]
> **GCL ne détient jamais les fonds.** La plateforme enregistre et affiche les flux ; l'argent est sur le compte « Fonds des Bâtisseurs » de chaque communauté. **Aucun paiement à GCL** n'est possible dans le volet : l'inscription, l'étude du projet et le Parcours MPME sont gratuits. **L'accès au dépôt de projet ne dépend jamais des dons** du fidèle.
<!-- src: Module_FP README §4 ; 06_Tests_acceptation E7 -->

> [!attention]
> La rubrique publique « Comment fonctionne le financement ? », ajoutée le 13 novembre 2026 sur le texte définitif de la note de corrections, dit : « Les fidèles d'une communauté financent, par leurs dons, les projets des membres de leur propre communauté. Le fidèle bénéficiaire reçoit un don : il ne rembourse rien. Les dons sont versés sur un compte cogéré par le bénéficiaire et l'Incubateur, qui rend compte à la communauté. L'Incubateur n'apporte pas d'argent : il apporte l'étude du projet et l'accompagnement pendant deux ans. » La mention d'un **compte cogéré par le bénéficiaire et l'Incubateur** ne concorde pas avec la règle du module, appliquée par la plateforme (fonds sur le compte « Fonds des Bâtisseurs » de la communauté, que GCL ne détient jamais). Ce point est soumis à la direction (voir le fichier des contradictions) ; d'ici sa réponse, ne vous engagez pas sur le titulaire du compte et tenez-vous aux deux idées communes : le fidèle reçoit un don qu'il ne rembourse pas, et l'Incubateur n'apporte pas d'argent.
<!-- src: Note_corrections_site GCL-SITE-2026-11-COR §4.3 ; page /foi-et-prosperite (#financement) ; Module_FP README §4 -->

C'est la réponse à la question que l'on vous posera le plus souvent. Chaque page de transparence d'un projet porte d'ailleurs la mention : « GCL ne reçoit pas cet argent. Il est versé sur le compte "Fonds des Bâtisseurs" de l'Église et décaissé par tranches après vérification des jalons par GCL. »
<!-- src: Module_FP 04_Ecrans_et_tableaux_de_bord §3 -->

### 7.2 La collecte et le comptage

Chaque projet envoyé à une communauté reçoit une **référence de collecte unique**, utilisée sur l'urne et pour le Mobile Money. Le jour même, le trésorier saisit le procès-verbal de comptage (montants en espèces par projet, en USD et en CDF). Le procès-verbal doit être signé électroniquement par **au moins trois personnes, dont le membre extérieur** du comité de comptage, extérieur à la communauté et à GCL. Un procès-verbal non co-signé dans les 48 heures déclenche une alerte au référent GCL et au responsable religieux. Une fois signé, il est verrouillé : aucune modification n'est possible, sauf par un procès-verbal rectificatif motivé. Seuls les montants des procès-verbaux verrouillés sont comptés.
<!-- src: Module_FP 01_Specification_fonctionnelle §6.1-6.2 ; 05_Contenus_page_site_DCL « Où va l'argent ? » ; 06_Tests_acceptation E1-E4 -->

Les dons par Mobile Money et les virements sont enregistrés par projet avec la même référence. L'intégration aux opérateurs reste à préciser selon les opérateurs retenus ; à défaut, le trésorier importe les relevés.
<!-- src: Module_FP 01_Specification_fonctionnelle §6.3 -->

La Politique anticorruption confirme ce principe : les collectes Foi et Prospérité suivent une procédure tracée, avec reçu.
<!-- src: Politique_Anticorruption p.3 (« Zéro espèce ») -->

### 7.3 La publication

Le montant réuni par projet est publié automatiquement **7 jours après** la levée de fonds, sur la page de transparence du projet et dans le compte de la communauté, pas avant. Le nom d'un donateur n'est affiché que s'il a coché « J'accepte que mon nom soit affiché » ; les montants et la liste nominative des donateurs ne sont jamais publics sans son accord.
<!-- src: Module_FP 01_Specification_fonctionnelle §6.4 ; README §4 ; 06_Tests_acceptation E5-E6 -->

### 7.4 Excédent, insuffisance, abandon

| Situation | Règle |
|---|---|
| Excédent | Affecté au prochain projet validé de la même communauté ; la règle est affichée avant la collecte |
| Insuffisance | Projet « partiellement financé » : représenté au trimestre suivant, ou plan réorganisé par phases par GCL |
| Abandon | Solde non versé affecté au prochain projet validé de la même communauté |
<!-- src: Module_FP 01_Specification_fonctionnelle §6.5 -->

### 7.5 Le décaissement par tranches

L'argent n'est pas remis en une fois. Le plan de financement validé contient des tranches liées à des jalons. **Une tranche ne peut être marquée « versée » qu'après une attestation de jalon par GCL**, horodatée et signée électroniquement, puis la double signature du responsable religieux et du trésorier. Le paiement direct au fournisseur est recommandé.
<!-- src: Module_FP 01_Specification_fonctionnelle §6.6 ; 06_Tests_acceptation F1-F3 -->

Cette règle protège tout le monde : le donateur, qui sait que son argent sert au projet ; le porteur, qui ne subit pas la pression de son entourage sur une somme reçue d'un coup ; la communauté, qui garde la main sur le décaissement ; et GCL, qui atteste des faits sans jamais toucher l'argent.

### 7.6 Solidarité, pas semence

Les engagements publics du volet sont formulés ainsi :

- **Gratuité** : l'étude du projet, le Parcours MPME et l'inscription sont gratuits. Personne ne peut vous demander d'argent pour y accéder.
- **Solidarité, pas semence** : donner au projet d'un frère ou d'une sœur n'est jamais présenté comme une promesse de retour.
- **Liberté** : aucun montant minimum, aucune pression.
- **Ouverture** : toute communauté de foi peut devenir partenaire.
- **Respect des convictions** : aucun intérêt ; aucune collecte pendant les heures du sabbat sans l'accord des responsables adventistes.
<!-- src: Module_FP 05_Contenus_page_site_DCL « Nos engagements » -->

L'engagement « solidarité, pas semence » mérite d'être bien compris : le volet refuse explicitement toute présentation du don comme une semence qui rapporterait au donateur. Le kit commun contient d'ailleurs une fiche « Ce qu'il faut dire et ne pas dire », destinée aux responsables religieux.
<!-- src: Module_FP 05_Contenus_page_site_DCL ; 07_Kit_Foi_et_Prosperite §1 (KC-05) -->

## 8. Vingt-quatre mois d'accompagnement

Le financement n'est que le début. Chaque projet financé est accompagné par GCL pendant 24 mois, jusqu'à la maturité de l'entreprise, avec un mentor et l'accès à la cellule SOS-Dirigeant.
<!-- src: Module_FP 01_Specification_fonctionnelle §7 ; 04_Ecrans_et_tableaux_de_bord §1.3 -->

| Jalon | Échéance | Résultat attendu | Pièce |
|---|---|---|---|
| M3 | 3 mois après la première tranche | Entreprise formalisée, compte de l'entreprise ouvert | Statuts, RCCM, attestation bancaire |
| M6 | 6 mois | Activité démarrée, premiers clients | Factures, registre des ventes |
| M12 | 12 mois | Diagnostic IVP-MPME en classe A ou B, Attestation GCL | Attestation GCL (QR code) |
| M18 | 18 mois | Référencement chez un donneur d'ordre, premier marché | Bon de commande ou contrat |
| M24 | 24 mois | Bilan de maturité | Rapport de maturité |
<!-- src: Module_FP 01_Specification_fonctionnelle §7 -->

Une entreprise classée C au diagnostic reçoit un plan de mise à niveau, puis repasse le diagnostic ; le jalon M12 est alors prolongé. Une entreprise est dite mature lorsque quatre conditions, paramétrables, sont réunies : elle est formalisée et active ; son Attestation GCL est en cours de validité ; elle a au moins un client régulier ; elle couvre ses charges sans nouveau soutien de la communauté sur les trois derniers mois.
<!-- src: Module_FP 01_Specification_fonctionnelle §7 et §7.1 -->

Ces jalons font le lien avec le reste du Programme : le fidèle entre dans le Parcours MPME, vise l'Attestation GCL comme toute MPME, puis les marchés des donneurs d'ordre. Le volet Foi et Prospérité est ainsi une porte d'entrée supplémentaire vers la même chaîne : du projet à l'entreprise, de l'entreprise au marché. Depuis la mise à jour du 30 octobre 2026, les projets de start-up sont également admis.
<!-- src: Assistant_Plan_Affaires p.8 (étape 8) ; lisez-moi pack v7.5 §3 -->

## 9. Le Prix du Bon Berger du Contenu Local

### 9.1 L'idée

Le Prix du Bon Berger du Contenu Local, dont la devise est « sur la terre comme au ciel », honore chaque année, lors de la Conférence annuelle « Foi et Prospérité », le responsable religieux et la communauté qui ont conduit le plus de fidèles vers une entreprise solide. Il est ouvert aux pasteurs, prêtres, imams et anciens des trois sous-entrées. La page publique le résume ainsi depuis le 13 novembre 2026 : « Il distingue chaque année le responsable de communauté qui a le plus aidé ses fidèles à sortir de la pauvreté par le travail et l'entreprise. Il est remis lors de la Conférence. Il ne comporte aucune récompense en argent. » Cette rubrique tient lieu de règlement résumé ; les termes de référence du Prix ne sont pas publiés.
<!-- src: dossier-v7.5 p.25-26 ; Note_corrections_site GCL-SITE-2026-11-COR §4.3 ; page /foi-et-prosperite (#prix-du-bon-berger) -->

La **première Conférence Foi et Prospérité se tient du 22 au 25 novembre 2027 à Kinshasa**, sur le thème « Croire et bâtir : les communautés de foi, moteur du contenu local et de la prospérité partagée » (et non plus en juillet 2027, comme l'annonçaient les documents d'octobre). Elle est sur invitation, avec inscription obligatoire sur la plateforme ; les candidatures, toutes catégories, sont reçues jusqu'au 30 juillet 2027, et l'appel à candidatures se télécharge sur la page Foi et Prospérité. Le premier Prix y sera remis, avec un lauréat par volet.
<!-- src: Note_corrections_site GCL-SITE-2026-11-COR §4.3 et §5 ; TDR_Prix_du_Bon_Berger (fiche) et annexe point 6 ; Appel_a_candidatures_Conference_Foi_et_Prosperite_2027 -->

### 9.2 Des règles qui changent avec la maturité du volet

Le classement est calculé **uniquement à partir des données de la plateforme**, jamais à partir de déclarations, et séparément pour chaque sous-entrée : un lauréat par sous-entrée.
<!-- src: Module_FP 01_Specification_fonctionnelle §8 -->

| Édition | Ce qui est compté | Date d'arrêt | Départage, dans l'ordre |
|---|---|---|---|
| 2027 | **80 %** : les fidèles **membres validés** (confirmés) par la communauté au dépôt d'un projet, encore rattachés à la date d'arrêt ; les simples inscrits déclarés, les demandes en attente ou refusées et les comptes annulés pour fraude ne comptent pas. **20 %** : la désignation du responsable religieux par ses propres fidèles | 30 juin 2027, 23 h 59, heure de Kinshasa, selon la spécification du module ; les termes de référence du Prix proposent le 15 septembre 2027, à valider | Projets validés par GCL ; projets entièrement financés ; date d'atteinte du total (critères de départage 2027 encore à valider) |
| 2028 | Les **entreprises créées** : projet validé par GCL, financé en tout ou partie par la communauté, jalon M3 attesté, entreprise toujours active ; une entreprise ne compte qu'une fois | 30 juin 2028, 23 h 59 | Emplois déclarés ; entreprises ayant l'Attestation GCL ; part des entreprises portées par des femmes |
<!-- src: Module_FP 01_Specification_fonctionnelle §8.1-8.2 ; 06_Tests_acceptation G1-G4 ; Note_corrections_site GCL-SITE-2026-11-COR §4.3 ; TDR_Prix_du_Bon_Berger §12 (part de 20 % validée le 12 novembre 2026 ; date d'arrêt proposée) -->

### La désignation du responsable religieux par ses fidèles

La part de 20 % est nouvelle, et elle a été validée le 12 novembre 2026 avec un seuil de 20 fidèles confirmés pour la calculer. Le principe : tout fidèle inscrit sur la plateforme et confirmé par sa communauté peut désigner le responsable religieux de sa communauté, au regard de son implication dans le projet et de l'impact qu'il a eu dans sa vie, en répondant à **trois questions courtes**. Les règles sont contrôlées par le serveur : formulaire accessible aux seuls fidèles confirmés, **une seule fois par fidèle**, qui ne propose que le responsable de la communauté qui a confirmé le fidèle, trois réponses obligatoires, fermeture automatique le **30 juillet 2027 à 23 h 59**, heure de Kinshasa.
<!-- src: Note_corrections_site GCL-SITE-2026-11-COR §4.3 (Règle du Programme) ; TDR_Prix_du_Bon_Berger §12 ; src/components/dcl/designation.tsx ; backend/dcl/api.py -->

La désignation est **confidentielle** : le responsable religieux ne sait ni qui l'a désigné ni ce qui a été écrit ; il ne voit, dans son tableau de bord et seulement après le 30 juillet 2027, que le nombre de désignations reçues. Les témoignages sont lus par le **Comité du Prix**, sans l'identité de leurs auteurs, dans une rubrique de l'espace du jury du Prix ; chaque lecture est journalisée. Côté responsables religieux, la règle publiée est nette : aucune consigne en chaire ou en assemblée, aucun cadeau, aucune pression pour obtenir des désignations ; **toute campagne entraîne l'exclusion du Prix** pour l'édition en cours.
<!-- src: Note_corrections_site GCL-SITE-2026-11-COR §4.3 ; src/components/dcl/designation.tsx (TemoignagesComite) ; backend/dcl/api.py -->

La logique est progressive : la première année, on récompense la mobilisation ; dès 2028, les résultats économiques. Les règles par édition restent paramétrables, sans redéploiement de la plateforme.
<!-- src: dossier-v7.5 p.26 ; Module_FP README §5 -->

### 9.3 Les contrôles

Avant la publication des finalistes, un échantillon de fidèles (2027) ou d'entreprises (2028) des communautés finalistes est vérifié par sondage ; au-delà de 10 % de cas non confirmés, la communauté est retirée du classement de l'édition. Une alerte signale les hausses anormales de validations dans les semaines précédant la date d'arrêt. Les trois finalistes de chaque sous-entrée sont publiés environ deux semaines avant la conférence ; les réclamations sont reçues pendant 5 jours ; le jury indépendant contrôle la régularité. Les termes de référence (version de travail) prévoient un Comité du Prix comprenant un représentant de chaque tradition et une personnalité indépendante ; sa composition reste à valider. Ce jury a un accès en lecture seule : aucune saisie manuelle de score n'est possible.
<!-- src: Module_FP 01_Specification_fonctionnelle §8.3 ; 06_Tests_acceptation G5-G6 -->

## 10. Le Kit Foi et Prospérité

Le volet met à la disposition des communautés une bibliothèque de ressources, le Kit Foi et Prospérité :

- **le kit commun**, pour toutes les traditions : le projet en une page et les trois messages clés, le parcours du fidèle et le rôle de chacun, la conduite du rendez-vous mensuel, la conduite de la levée de fonds (dont les règles du comptage), ce qu'il faut dire et ne pas dire, la foire aux questions ;
- **des modèles** pré-remplis, aux libellés adaptés : annonce au culte ou à la prière, message WhatsApp, affiche d'inscription, procès-verbal de comptage, rapport trimestriel à afficher, lettre de recommandation, charte de l'Ambassadeur GCL ;
- **douze guides mensuels par tradition**, un par mois du cycle, qui associent un thème spirituel à un thème de Session sur le Programme.
<!-- src: Module_FP 01_Specification_fonctionnelle §12.1 ; 07_Kit_Foi_et_Prosperite §1-3 -->

Les guides suivent une progression commune aux trois traditions : présentation du Programme le premier mois, Loi n° 26/018 le deuxième, femmes entrepreneures le quatrième, Bootcamp le cinquième, étudiants et Mémoire-projet le sixième, Loi n° 26/017 et Parcours MPME le septième, intégrité et refus du prête-nom le huitième, commande publique et marchés des grandes entreprises le onzième, préparation de la Conférence le douzième. Par exemple, le septième mois associe la parabole des talents (Matthieu 25.14-30) pour le Dimanche et le Sabbat, et le commerce licite par consentement mutuel (2:275 ; 4:29) pour le Vendredi, à la sous-traitance.
<!-- src: Module_FP 07_Kit_Foi_et_Prosperite §3.1-3.3 -->

GCL fixe chaque année le calendrier des thèmes : toutes les communautés d'une même tradition traitent le même thème le même mois. Le fidèle ne voit qu'une version courte (thème, références, idée centrale, thème de la Session) ; le plan de prédication et les consignes de collecte restent réservés à la communauté. Les citations portent leur source (Louis Segond pour la Bible, traduction de Muhammad Hamidullah pour le Coran), et la mention « sens » d'une citation reformulée est conservée. Pour le Sabbat, les guides distinguent ce qui se dit « pendant le sabbat » et ce qui se fait « après le sabbat ».
<!-- src: Module_FP 01_Specification_fonctionnelle §12.2-12.4 ; 07_Kit_Foi_et_Prosperite §4 -->

> [!attention]
> Les guides du Vendredi ne sont publiés qu'après une **validation religieuse** enregistrée par un validateur désigné par GCL, avec son nom et la date ; tant que les imams partenaires ne les ont pas validés, ils restent « à valider ». Aucune ressource non validée n'est visible des communautés ni des fidèles. Ne diffusez jamais un guide du Vendredi en cours de validation.
<!-- src: Module_FP README §5 ; 01_Specification_fonctionnelle §12.3 ; 06_Tests_acceptation K1-K2 -->

## 11. Signalement et protection des personnes

Chaque page de projet et chaque compte de communauté comporte un bouton « Signaler un abus » : pression sur les fidèles, faux agent GCL, détournement. Le signalement crée un ticket visible du back-office GCL ; le numéro du Programme, +243 82 999 0005, est affiché.
<!-- src: Module_FP 01_Specification_fonctionnelle §11 ; 05_Contenus_page_site_DCL « Contacts » -->

La Politique de tolérance zéro contre le harcèlement sexuel s'applique expressément aux rencontres Foi et Prospérité, et cite les responsables de communauté parmi les personnes de confiance qui transmettent un signalement à la Cellule Éthique et Équité, sans enquêter elles-mêmes. La Politique environnementale demande aux rendez-vous Foi et Prospérité de limiter le plastique à usage unique et de trier leurs déchets.
<!-- src: Politique_Tolerance_Zero_Harcelement p.2-3 ; Politique_Engagement_Environnemental p.4 -->

Les données personnelles relèvent de l'Incubateur Génération Contenu Local, responsable du traitement (contact : protection.donnees@generationcontenulocal.cd). Le consentement est explicite à l'inscription. Un trésorier ne voit jamais les données d'une autre communauté ; le membre extérieur du comité de comptage ne voit que les procès-verbaux qu'il doit signer ; un fidèle peut demander l'export de ses données.
<!-- src: Module_FP README §4 ; 06_Tests_acceptation H1-H4 -->

## 12. Ce qui reste à trancher

Plusieurs paramètres sont volontairement laissés ouverts et réglables sans redéploiement :

- la règle du Prix par édition et la date d'arrêt des chiffres ;
- les quatre conditions de maturité ;
- le délai de clôture des soumissions (3 semaines par défaut) ;
- l'option « prise de participation » des fidèles, désactivée par défaut, en attente d'une revue juridique ;
- l'abondement par les partenaires de l'Incubateur, désactivé par défaut ;
- l'horaire du Sabbat du Contenu Local, à trancher avec les responsables adventistes ;
- le nom du Prix et la devise affichée (« Pour tous les croyants : la foi au lieu de culte, le travail toute la semaine », publiée depuis le 13 novembre 2026 sans la mention « devise à valider » ; à défaut d'accord, le thème « Croire et bâtir ») ;
- le titulaire du compte qui reçoit les dons (compte « Fonds des Bâtisseurs » de la communauté selon le module, compte cogéré par le bénéficiaire et l'Incubateur selon la page publique) ;
- la date d'arrêt des données du Prix 2027, les critères de départage et la composition du Comité du Prix ;
- le contenu des guides du kit, toujours chargé dans la bibliothèque et jamais figé dans le code.
<!-- src: Module_FP README §5 ; 05_Contenus_page_site_DCL ; Note_corrections_site GCL-SITE-2026-11-COR §4.2-4.3 ; TDR_Prix_du_Bon_Berger §12 -->

Retenez surtout le quatrième point : aujourd'hui, un fidèle **donne** au projet d'un autre fidèle ; il ne prend aucune part au capital de l'entreprise financée. Toute évolution sur ce point attend un avis juridique.

> [!retenir]
> - Foi et Prospérité permet à un fidèle de créer une entreprise : projet étudié gratuitement par GCL, financé par sa communauté de fidèle à fidèle, accompagné 24 mois.
> - Trois sous-entrées (Dimanche, Vendredi, Sabbat du Contenu Local), un seul moteur et les mêmes règles ; seuls changent le jour, les mots et les contenus spirituels.
> - Inscription libre ; le code de l'Église et la validation de la qualité de membre (5 jours, jamais automatique) n'interviennent qu'au dépôt du projet.
> - GCL ne détient jamais les fonds : l'argent est sur le compte « Fonds des Bâtisseurs » de la communauté, compté par au moins trois personnes dont un membre extérieur, publié à J+7 et décaissé par tranches après attestation de jalon.
> - Montant demandé entre 10 000 et 25 000 USD par projet, sans apport exigé ; l'Assistant plan d'affaires guide le fidèle en 8 étapes, avec 27 métiers en 7 familles.
> - Le Prix du Bon Berger, sans récompense en argent, récompense en 2027 la mobilisation (fidèles confirmés, 80 %) et la désignation confidentielle du responsable par ses fidèles (20 %, jusqu'au 30 juillet 2027), puis à partir de 2028 les entreprises créées ; il est remis lors de la première Conférence Foi et Prospérité, du 22 au 25 novembre 2027 à Kinshasa.
> - Le volet se choisit avant l'inscription (Dimanche, Vendredi, Sabbat) ; les levées de fonds de 2027 sont fixées et publiées.

> [!questions]
> **« GCL veut-il récupérer l'argent des Églises ? »** Non, et le système le rend impossible : aucun paiement à GCL n'est prévu dans le volet. L'argent reste sur le compte « Fonds des Bâtisseurs » de la communauté ; GCL étudie les projets et atteste les jalons, mais ne reçoit ni ne gère les fonds. Chaque page de transparence le rappelle.
>
> **« N'est-ce pas un "évangile de la prospérité" qui exploite la foi des pauvres ? »** Le volet affirme l'inverse : « solidarité, pas semence ». Un don n'est jamais présenté comme une promesse de retour ; il n'y a ni montant minimum ni pression ; l'accès au dépôt d'un projet ne dépend jamais des dons. Le kit contient une fiche « Ce qu'il faut dire et ne pas dire » destinée aux responsables religieux, et un bouton « Signaler un abus » permet de dénoncer toute pression.
>
> **« Et si un pasteur détourne la collecte ? »** Plusieurs verrous l'en empêchent : procès-verbal signé par au moins trois personnes dont un membre extérieur à la communauté et à GCL, verrouillé après signature ; montants publiés à J+7 ; tranches versées seulement après attestation de jalon par GCL et double signature ; paiement direct au fournisseur recommandé. Un abus signalé peut entraîner la suspension de la communauté.
>
> **« Pourquoi des mosquées et des Églises adventistes ? GCL a-t-il une religion ? »** Le Programme est une initiative privée d'intérêt public, ouverte à toutes les communautés de foi qui le souhaitent. Le même moteur s'applique à toutes, avec des règles qui respectent leurs convictions : aumône volontaire (sadaqa) sans intérêt pour le Vendredi, aucune collecte pendant les heures du sabbat, activités exclues déclarées par chaque communauté, guides du Vendredi validés par un validateur religieux.
>
> **« Que se passe-t-il si l'entreprise échoue ? »** Le risque est réduit, pas supprimé : étude préalable, décaissement par tranches liées à des jalons vérifiés, accompagnement de 24 mois avec mentor. Si le projet est abandonné, le solde non versé est affecté au prochain projet validé de la même communauté. Le plan d'affaires le dit d'emblée : aucun montant n'est garanti.
>
> **« Un fidèle peut-il devenir actionnaire de l'entreprise qu'il finance ? »** Pas aujourd'hui. L'option « prise de participation » est désactivée par défaut, en attente d'une revue juridique. Le fidèle fait un don au projet.
>
> **« Pourquoi faut-il le code de l'Église, et pourquoi pas dès l'inscription ? »** L'inscription libre permet à chacun d'accéder aux enseignements et aux parcours sans formalité. La vérification n'intervient qu'au moment où elle compte, au dépôt d'un projet : le code rattache le projet à la bonne communauté, la validation de la qualité de membre en garantit la sincérité et protège la collecte contre les personnes extérieures.
>
> **« Mon pasteur nous a demandé de le désigner pour le Prix. Est-ce permis ? »** Non. Toute consigne en chaire, tout cadeau, toute pression pour obtenir des désignations entraîne l'exclusion du Prix pour l'édition en cours. La désignation est libre et confidentielle : le responsable ne saura ni qui l'a désigné ni ce qui a été écrit, et il ne verra que le nombre de désignations, après le 30 juillet 2027. Un abus se signale par le bouton « Signaler un abus ».
>
> **« Pourquoi au moins 10 000 USD ? C'est beaucoup pour un fidèle. »** C'est une décision de GCL : le volet vise des entreprises qui emploient du personnel, pas des activités individuelles. L'Assistant aide à élargir un projet trop petit ou à s'associer avec d'autres fidèles ; aucun apport personnel n'est exigé.
