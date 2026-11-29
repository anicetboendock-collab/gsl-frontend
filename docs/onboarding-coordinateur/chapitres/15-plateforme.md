# La plateforme numérique vue par le Coordonnateur

La plateforme www.generationcontenulocal.cd n'est pas un simple site vitrine : c'est l'outil qui rend le Programme vérifiable. Elle relie les profils entre eux, conserve les preuves, délivre des documents que chacun peut authentifier en quelques secondes et applique automatiquement les règles de séparation des tâches et de confidentialité. Ce chapitre explique ce qu'elle fait, pour qui et avec quelles garanties ; la manière de s'en servir, écran par écran, relève du guide d'utilisation.

## 1. Pourquoi une plateforme

La synthèse du Plan stratégique range la **digitalisation** parmi les trois leviers qui accélèrent les sept solutions phares, aux côtés de l'innovation stratégique et du financement du développement : plateforme, signatures et sceaux électroniques, vérification par code QR.
<!-- src: Synthese_Plan_Strategique p.3 -->

Trois idées justifient ce choix, et vous pouvez les formuler ainsi :

- **Remplacer la méfiance par des preuves.** « Chaque document remplace une méfiance par une preuve, et cette preuve rapporte quelque chose à celui qui la détient. » Une Attestation, un Label ou une fiche du Registre ne valent que s'ils peuvent être vérifiés par un acheteur, une banque ou un bailleur, sans appeler personne.
- **Remplir une fois, servir partout.** Les formulaires sont pré-remplis ; une même information sert au Registre, à l'Attestation, à Cash-Flow Direct et à la préparation des démarches auprès de l'ARSP. Le message permanent de l'espace « Mes documents » le rappelle : « Vous remplissez une fois, vous vous en servez partout. »
- **Faire respecter les règles par le système.** Séparation des tâches, seuil d'anonymat, cloisonnement de l'écoute, accès limités au besoin d'en connaître : la plateforme ne se contente pas de les recommander, elle les applique.
<!-- src: Fiche_A_quoi_servent_nos_documents p.1 ; dossier-v7.5 p.160, p.235 -->

## 2. Le site public

### 2.1 Son rôle

Le site public présente le Programme à tous les publics et oriente chacun vers le bon parcours et la bonne fiche d'enregistrement. Il est organisé en six menus et un pied de page.
<!-- src: dossier-v7.5 p.5-6 (arborescence) -->

| Menu | Pages | Ce qu'elles font |
|---|---|---|
| Accueil | Accueil | Porte d'entrée vers tous les publics |
| Le Programme | À propos ; Guichets sectoriels ; Guichet international ; Bootcamps ; Nos piliers (avec la commande ferme, Cash-Flow Direct, IS-Santé GCL) ; Gouvernance ; Transparence et équité (avec l'Index public des Licences Sociales d'Opérer, écrit en toutes lettres depuis le 19 novembre 2026) | Expliquer le Programme, son cadre légal, ses dispositifs et ses règles |
| Participer | Étudiants et chercheurs ; MPME ; Elle Fournit (depuis le 19 novembre 2026) ; Entreprises donneuses d'ordre ; Universités, encadreurs et laboratoires ; Détenteurs de technologies (renvoi vers le Guichet international) ; Investisseurs ; Signer le Manifeste (depuis le 6 novembre 2026) ; Baromètre citoyen de l'acceptabilité, avec ses trois entrées (depuis le 14 novembre 2026) ; Santé mentale et bien-être et Carrières et engagement (depuis le 19 novembre 2026) | Présenter à chaque public ce que le Programme lui apporte et le conduire à sa fiche d'enregistrement ; recueillir les signatures du Manifeste ; donner la parole aux habitants |
| Événements | Campus Tour ; Agenda des événements (depuis le 19 novembre 2026, le mot « Événements » du menu mène lui-même à l'agenda) | Annoncer les rendez-vous |
| Elle Fournit (lien mis en avant dans la barre du menu depuis le 19 novembre 2026) | Elle Fournit ; Devenir partenaire ; Acheteurs ; Indice Genre du Contenu Local, en français, anglais et chinois | Le parcours des entreprises de femmes (chapitre 7, section 7.12) |
| Appels d'offres (depuis le 14 novembre 2026, à la place de « Actualités ») | Jobs, carrières et stages ; Appels d'offres | Publier les recrutements et les achats du Programme (section 2.3) |
| Ressources | Ressources à télécharger | Bibliothèque des textes de référence, guides, manuels, TDR et modèles |
| Pied de page | Pages légales (mentions légales, confidentialité, conditions d'utilisation, charte de confidentialité) ; Contact | Le cadre juridique du site et les coordonnées |
<!-- src: dossier-v7.5 p.5-6 ; src/components/layout/navbar.tsx ; Page_Appels_d_offres GCL-SITE-2026-11-AO (instructions) ; GCL-SITE-2026-11-BAR (instructions) -->

Le volet Foi et Prospérité dispose de sa propre entrée, avec une page d'entrée et une page par sous-entrée (Dimanche, Vendredi et Sabbat du Contenu Local), chacune offrant deux portes : « Je représente une communauté » et « Je suis fidèle, je m'inscris ». Une page publique « Vérifier une attestation » (/verifier) permet à quiconque d'authentifier un document officiel, sans connexion.
<!-- src: Module_FP 05_Contenus_page_site_DCL ; 04_Ecrans_et_tableaux_de_bord §0 bis ; dossier-v7.5 p.6, p.161-162 -->

La bibliothèque « Ressources » classe chaque document selon trois niveaux d'accès : **libre** (téléchargement direct), **sur demande** (après saisie du nom, de l'organisation et du courriel) et **tableau de bord** (après connexion, selon le profil). Chaque document indique sa version et sa date ; seule la version publiée fait foi. Les classeurs d'évaluation, par exemple, ne sont jamais téléchargeables sur le site public : une copie vierge n'est disponible que dans l'espace du profil concerné.
<!-- src: dossier-v7.5 p.111 ; decisions-v3.1 (Classeurs Excel) ; comparatif-v3.1-v7.5 §5 -->

Depuis le 6 novembre 2026, la page Ressources est une véritable **bibliothèque** : une recherche par mot, des filtres par rubrique et, pour chaque document, une fiche avec un résumé tiré du document, le public visé (« Pour qui »), le niveau d'accès, la version et la date. Vous pouvez y renvoyer tout interlocuteur qui cherche un texte : il le trouvera sans connaître sa référence.
<!-- src: src/app/(public)/ressources/page.tsx ; src/components/public/resources-library.tsx -->

Le 13 novembre 2026, plusieurs pages publiques ont été ajoutées ou refondues ; vous devez les connaître, car vos interlocuteurs y arriveront souvent par le QR code d'une affiche ou d'un document :

| Page | Ce qu'elle fait |
|---|---|
| Transparence et équité (/transparence) | Refondue : règles, contrôles et garanties d'équité, sans aucun montant ; rubrique « Attention aux escroqueries » mise en évidence (chapitre 14) |
| Signaler une sollicitation suspecte (/transparence/signaler) | Formulaire, anonyme si on le souhaite, transmis à la Coordination Générale (chapitres 13 et 14) |
| Agenda et pages d'événements (/agenda/cap-contenu-local-2027, /agenda/elle-fournit-2027, /agenda/local-content-share-award-2028) | Grands rendez-vous programmés, à adresse stable imprimée dans les QR codes des affiches ; la Conférence sur la recherche en santé est présentée sur la page IS-Santé GCL (chapitre 16) |
| Documents par leur code (/ressources/ suivie du code du document) | L'adresse exacte imprimée dans le QR code « Vérifier la version officielle » de chaque document du Programme. Un document publié s'y télécharge ; un document en attente de sa version définitive ou de sa validation y est présenté sans aucun fichier, avec la mention « Ce document sera publié ici après sa validation » : les versions de travail ne sont jamais mises en ligne |
| Index public des Licences Sociales d'Opérer (/index-lso) | État « avant publication » : méthode, règles de rigueur et mention « Premier index : 30 juin 2028 » ; vérification d'une attestation LSO désactivée (chapitre 8) |
| Vérifier une attestation (/verifier) | Liste désormais les documents vérifiables : Attestation GCL des MPME, Label Génération Contenu Local, Attestation GCL de niveau de maturité, attestation LSO (GCL-LSO-AAAA-NNNNN), exemplaires de classeurs (GCL-CLS-…) |
| Rapport annuel de résultats (/resultats) | Emplacement réservé : « Premier rapport publié après l'audit de l'exercice 2027 » |
| Santé mentale et bien-être | Publiée le 19 novembre 2026 à l'adresse /ecoute (l'ancienne adresse /sante-mentale y mène) ; voir le tableau suivant (chapitre 13) |
<!-- src: src/app/(public)/transparence/page.tsx et signaler/page.tsx ; src/lib/agenda-programme.ts ; src/lib/resource-codes.ts ; src/app/(public)/index-lso/page.tsx ; src/app/(public)/verifier/page.tsx ; src/app/(public)/resultats/page.tsx ; src/lib/ecoute.ts ; Note_corrections_site GCL-SITE-2026-11-COR §7 -->

Le 14 novembre 2026, deux autres changements ont suivi :

| Page | Ce qu'elle fait |
|---|---|
| Baromètre citoyen de l'acceptabilité (/barometre et ses pages « Faire entendre votre voix », « Donner votre avis », « Les résultats », « Suivre mon dossier ») | Remplace l'ancienne page des doléances ; les anciennes adresses /doleances et /doleances/suivi y renvoient. Le formulaire et le suivi sont ouverts ; l'enquête et les résultats affichent un message d'attente (chapitre 14, section 3.11) |
| Appels d'offres (/appels-d-offres) | Remplace « Actualités » ; l'ancienne adresse /actualites y renvoie (section 2.3). Depuis le 19 novembre 2026, les articles publiés se lisent de nouveau à leur adresse /actualites/ suivie de leur titre abrégé |
<!-- src: next.config.ts (redirections 301) ; src/lib/barometre.ts ; src/app/(public)/appels-d-offres/page.tsx -->

Les 18 et 19 novembre 2026, une nouvelle série de pages et de changements a été mise en ligne :

| Page ou élément | Ce qu'il fait |
|---|---|
| Elle Fournit (/elle-fournit, /elle-fournit/partenaires, /elle-fournit/acheteurs, /elle-fournit/indice ; en anglais /en/elle-fournit/… ; en chinois /zh/elle-fournit/…) | Le parcours Elle Fournit 2027, avec un compte à rebours jusqu'à la clôture des candidatures, les formulaires « Je deviens partenaire » et « Je suis acheteur », la méthode de l'Indice Genre ; aucun montant ni partenaire non confirmé (chapitres 7, 8 et 14) |
| Candidature Elle Fournit (/elle-fournit/candidature) | Mène au formulaire en huit étapes de l'espace connecté, après connexion ou inscription (chapitre 7) |
| Carrières et engagement (/carrieres) | Emplois, stages et Corps des Pionniers GCL : offres en cours (celles de la page Appels d'offres), candidatures spontanées et **formulaire de candidature en ligne**, sans compte (section 2.3) |
| Gouvernance (/gouvernance) | S'ouvre sur « Le Conseil d'Administration », « La Coordination » et « Rencontrer notre équipe », présentés par fonctions ; aucun nom ni photo sans accord écrit daté (chapitre 4) |
| Santé mentale et bien-être (/ecoute) | Page de la cellule d'écoute, publiée ; un **bandeau** en tête de toutes les pages publiques rappelle « Besoin de parler ? » et le numéro WhatsApp (chapitre 13) |
| Accueil | Bloc « À la une » (Elle Fournit et santé mentale) ; bandeau Elle Fournit pendant la période de candidature ; liste des 12 guichets affichée une seule fois |
| Illustrations | Dessins au trait et carte de la RDC (contour officiel tiré d'une source cartographique du domaine public) dans les espaces vides des pages ; purement décoratifs |
<!-- src: src/lib/elle-fournit-public.ts ; src/app/(public)/carrieres/page.tsx ; src/app/(public)/gouvernance/page.tsx ; src/app/(public)/ecoute/page.tsx ; src/components/layout/ecoute-bar.tsx ; src/components/public/home-a-la-une.tsx ; src/components/public/guichets-marquee.tsx ; src/components/public/visuels/index.tsx -->

L'**adresse de référence du site** est **www.generationcontenulocal.cd**. L'adresse sans « www » mène automatiquement à la même page, avec ses paramètres : les QR codes déjà imprimés sans « www » (affiche Elle Fournit, documents du Programme) restent valables.
<!-- src: docs/technical-guide/25-architecture-deploiement.md §25.6 ; infra/vps-mono/provision.sh (redirection 301) -->

Le 23 novembre 2026, une nouvelle série a été mise en ligne :

| Page ou élément | Ce qu'il fait |
|---|---|
| Guichet Brevets Clé en Main (/guichet-brevets, en anglais /en/guichet-brevets ; menu « Le Programme », sous « Guichet international ») | La porte d'entrée des détenteurs de technologies et de brevets : trois formules (licence, cession, société commune), sept étapes, aucun montant ; Pack Bienvenue en français, anglais, arabe et chinois, note « Le transfert de technologie expliqué » ; bouton « Je dépose ma technologie » vers l'inscription du profil Détenteur de technologie (chapitre 9) |
| Réserve des ingénieurs du transfert technologique (/reserve-ingenieurs) | Appel aux ingénieurs, techniciens supérieurs et spécialistes congolais, recommandés par une PME ; candidature gratuite, uniquement en ligne, **soumission ouverte le 30 novembre 2026** (chapitre 9) |
| Appels d'offres, troisième sous-rubrique « Appels à candidatures » | Annonces courtes des appels ouverts (Réserve des ingénieurs, Elle Fournit 2027), chacune renvoyant à la page de l'appel |
| Accueil | Bandeau « Nouveau : Réserve des ingénieurs, candidatez », du 30 novembre 2026 au 31 janvier 2027 |
| À propos | Le lien « Explorer notre modèle économique » ouvre de nouveau la Note technique GCL-NT-2026-01, téléchargeable sans compte (chapitre 3) |
| Vérifier un document (/verifier/ suivi de la référence, de la version et d'un code) | Vérification, par le QR code imprimé sur leur première page, des documents internes gérés par le nouveau module Documents (section 4) |
<!-- src: src/lib/guichet-brevets.ts ; src/components/guichet-brevets/guichet-page.tsx ; src/app/(public)/reserve-ingenieurs/page.tsx ; src/lib/appels-offres.ts (APPELS_A_CANDIDATURES) ; src/components/guichet-brevets/reserve-home-banner.tsx ; src/app/(public)/a-propos/page.tsx ; src/app/(public)/verifier/[code]/[version]/[empreinte]/page.tsx ; GCL-SITE-2026-11-RIT chapitres 1 et 2 -->

Chaque document du Guichet Brevets et de la Réserve porte un QR code qui ouvre la page avec un code propre au document (par exemple /guichet-brevets?canal=PB-FR pour le Pack Bienvenue en français). La plateforme compte ainsi les visites venues de chaque document et de chaque langue, sans aucune donnée personnelle, et l'administration voit combien de dossiers de la Réserve sont arrivés par chaque canal.
<!-- src: backend/canaux/services.py (CANAUX) ; src/components/guichet-brevets/admin-canal-stats.tsx -->

### 2.3 La page « Appels d'offres » : recruter et acheter au grand jour

La page « Appels d'offres » a pris, le 14 novembre 2026, la place de la page « Actualités » dans le menu principal et dans le pied de page. Elle applique aux recrutements et aux achats du Programme les règles qu'il demande aux entreprises : publier, mettre tout le monde à égalité, ne jamais faire payer. Elle comporte deux sous-rubriques, accessibles par deux liens en haut de page.
<!-- src: Page_Appels_d_offres GCL-SITE-2026-11-AO (instructions) ; src/components/layout/navbar.tsx ; src/components/layout/footer.tsx -->

**A. Jobs, carrières et stages.** Sous le titre « Rejoindre les bâtisseurs du contenu local », elle présente quatre façons de s'engager. Les **emplois** sont publiés au fur et à mesure des besoins, chaque offre précisant le poste, les missions, le profil, le lieu et la date limite. Les **stages**, ouverts aux étudiants et jeunes diplômés de toutes les filières, ne sont pas rémunérés et ne donnent lieu à aucune indemnité ; une collation est offerte et une attestation de stage est délivrée. Le **volontariat** a deux formes : les **volontaires experts**, profils qualifiés (recherche et développement industriel, chefs de projet industriels, ingénieurs, financiers, juristes, qualité, achats) qui appuient les MPME, les étudiants-chercheurs, les cahiers des charges, les formations et les bootcamps ; et les **bénévoles**, qui donnent de leur temps aux événements, à l'information du public et aux activités en province. Tous les recrutements du Programme, y compris ceux de GCL Group SAS, sont conduits par l'Incubateur (IGCL-ASBL), à une seule adresse : carriere@generationcontenulocal.cd. Les candidatures spontanées sont ouvertes (emploi, stage, volontaire expert, bénévole). La page rappelle l'égalité des chances (aucune distinction de sexe, d'origine, de province, de religion ou de handicap ; candidatures féminines vivement encouragées) et donne une adresse pour les questions de données personnelles : protection.donnees@generationcontenulocal.cd.
<!-- src: GCL-SITE-2026-11-AO partie A (A.1 à A.8) -->

**B. Appels d'offres.** Le Programme y publie ses propres achats (événements, impression, équipements, prestations techniques, études, formation, transport) sous quatre formes : l'**appel d'offres** (mise en concurrence ouverte pour un achat important), la **demande de cotation** (achat courant ou de faible montant), l'**appel à manifestation d'intérêt** (recensement avant une consultation restreinte) et les **résultats d'attribution**. Cinq principes y sont affichés : priorité au contenu local (à qualité et prix comparables, les MPME et start-up congolaises sont privilégiées, selon des critères précisés dans chaque dossier), transparence, égalité de traitement (les réponses aux questions sont publiées pour tous), gratuité des dossiers et de la participation, intégrité (retrait en cas de conflit d'intérêts, exclusion en cas de tentative de corruption). Les questions s'adressent par écrit à appels.offres@generationcontenulocal.cd ; une réclamation motivée est examinée par une personne qui n'a pas participé à l'évaluation.
<!-- src: GCL-SITE-2026-11-AO partie B (B.1 à B.8) -->

Chaque publication est gérée par l'administration de la plateforme : elle la crée, joint le dossier en PDF (téléchargeable sans compte), la met en ligne, publie les questions et les réponses, puis le résultat d'attribution. Le **statut** n'est jamais saisi à la main : une publication est « En cours », devient « Clôturée » dès que la date et l'heure limites de dépôt sont passées, et « Attribuée » dès qu'un résultat d'attribution est publié. Les visiteurs peuvent filtrer par type et par statut. À la première mise en ligne d'un appel de la partie B, une **alerte** est préparée pour les MPME inscrites dont le secteur correspond aux domaines visés (toutes les MPME si aucun domaine n'est indiqué). Cette alerte part **par courriel** : tant que la plateforme n'a pas de serveur de messagerie en production, elle n'arrive pas (section 5.3).
<!-- src: backend/appels_offres/models.py ; backend/appels_offres/services.py (statut, planifier_alerte, destinataires, envoyer_alerte : canal EMAIL) ; src/app/(dashboard)/admin/appels-d-offres/page.tsx -->

#### Le premier appel publié : le Corps des Pionniers GCL (GCL-AC-PIONNIERS-2026)

Une seule offre est publiée au départ, dans le bloc « Offres en cours » : l'appel à candidatures du **Corps des Pionniers GCL**, daté du 20 novembre 2026 et chargé automatiquement à chaque mise en production. L'Incubateur y cherche **120 volontaires experts et bénévoles** pour la première cohorte : 80 en RDC (Kinshasa, Haut-Katanga, Lualaba et Kongo Central) et 40 dans la diaspora, à distance. L'engagement est bénévole et non rémunéré.
<!-- src: GCL-AC-PIONNIERS-2026 p.1 (L'essentiel) ; backend/appels_offres/management/commands/load_appels_offres.py ; infra/vps-mono/release.sh -->

| Pôle | RDC | Diaspora | Total |
|---|---|---|---|
| 1. Recherche appliquée, universités et Campus Tour | 20 | 10 | 30 |
| 2. Bootcamp et accompagnement des MPME | 15 | 5 | 20 |
| 3. Vulgarisation des lois et Foi et Prospérité | 15 | 5 | 20 |
| 4. Adolescents : Imagine Ton Congo 2035 | 10 | 5 | 15 |
| 5. Grands événements | 10 | 5 | 15 |
| 6. Communication, médias et numérique | 10 | 10 | 20 |
| Total | 80 | 40 | 120 |
<!-- src: GCL-AC-PIONNIERS-2026 §3 -->

Les conditions : avoir au moins 18 ans ; résider dans l'une des quatre provinces de la première cohorte, ou à l'étranger pour la diaspora ; pouvoir consacrer un temps régulier au Programme ; pour un volontaire expert, justifier d'une expérience dans le domaine choisi ; adhérer à la charte d'engagement du Corps (intégrité, neutralité politique, confidentialité, refus de tout prête-nom, interdiction de demander ou d'accepter de l'argent au nom du Programme). Le pôle 4, qui travaille avec des adolescents, exige en plus une vérification d'honorabilité et l'adhésion à la charte de protection des mineurs. Le dossier (curriculum vitae, lettre de motivation d'une page indiquant un ou deux pôles, copie d'une pièce d'identité, et pour les experts copies des diplômes et résumé des expériences) s'envoie à carriere@generationcontenulocal.cd avant le vendredi 18 décembre 2026 à 23 h 59, heure de Kinshasa.
<!-- src: GCL-AC-PIONNIERS-2026 §3 (pôle 4), §4 et §5 -->

En contrepartie, l'Incubateur offre ce que l'appel appelle un « certificat d'engagement citoyen », signé par le Président du Conseil d'Administration, et une lettre de recommandation à l'issue d'une mission accomplie ; une priorité d'examen pour les postes salariés que le Programme ouvrira ; des formations et des rencontres avec les entreprises, les institutions et les partenaires ; la prise en charge des frais de mission (forfait de communication, logistique, déplacements lors des missions de terrain validées). La sélection, conduite par une commission de l'Incubateur sur les mêmes critères pour tous (compétences, motivation, disponibilité, adhésion aux valeurs), suit ce calendrier : présélection au plus tard le mardi 29 décembre 2026 ; entretiens et vérifications du 4 au 15 janvier 2027 ; résultats le vendredi 22 janvier 2027 ; journée d'intégration le samedi 30 janvier 2027.
<!-- src: GCL-AC-PIONNIERS-2026 §6 et §7 -->

> [!attention]
> Les trois adresses de la page (carriere@, appels.offres@ et protection.donnees@generationcontenulocal.cd) dépendent de la messagerie du domaine. Depuis l'ajout de l'enregistrement de messagerie du domaine, le **courrier entrant fonctionne** ; l'existence de chacune des trois boîtes reste à confirmer auprès de la direction. Depuis le 19 novembre 2026, la page **Carrières et engagement** (/carrieres) offre en plus un **formulaire de candidature en ligne** (CV et lettre en PDF), qui ne dépend pas de la messagerie : c'est la voie à recommander pour le Corps des Pionniers. En revanche, l'accusé de réception que ce formulaire prévoit par courriel ne part pas encore (section 5). Et rappelez partout la règle de la page : le recrutement, les dossiers et la participation sont gratuits ; quiconque demande de l'argent pour un poste ou un marché commet une fraude (signalement au +243 82 999 0005).
<!-- src: message de la direction du 14 novembre 2026 (adresses à créer) ; GCL-SITE-2026-11-AO A.6 et B.7 (règles du Programme) ; GCL-AC-PIONNIERS-2026 §7 -->

### 2.2 Les règles éditoriales qui vous engagent

Les règles du site sont aussi celles de votre discours public :

> [!attention]
> - Toujours « **initiative privée d'intérêt public** », jamais « programme national » ni « programme du gouvernement ». Le Programme ne délivre aucun agrément.
> - Tout objectif chiffré est accompagné de la mention « **projections** » ; aucun compteur animé, aucun résultat affiché avant qu'il soit réel.
> - Les mentions de **gratuité** (inscription, Parcours MPME, Campus Tour, bootcamps) restent visibles.
> - Aucune modification de texte, de chiffre, de nom de partenaire ou de logo sans validation écrite de la direction ; toute modification de texte est validée par le Président du Conseil d'Administration.
> - **Aucun montant du budget** n'apparaît sur le site, ni dans les documents téléchargeables librement (note du 12 novembre 2026).
> - Jamais « régulateur » pour désigner le Programme, jamais « certificat » ni « certification » pour ses documents : le Programme délivre des attestations.
> - Aucun partenaire institutionnel nommé avant son accord écrit (par exemple l'ARSP et l'ARMP pour Cap Contenu Local).
<!-- src: dossier-v7.5 p.3 et p.8 ; Contenu_page_Transparence GCL-SITE-2026-11-TRA §3 ; Specification_page_Index_LSO GCL-LSO-2026-01-DEV §2 ; src/lib/agenda-programme.ts -->

Le pied de page de toutes les pages porte : « Génération Contenu Local est une initiative portée par l'Incubateur Génération Contenu Local », les liens vers les quatre pages légales, contact@generationcontenulocal.cd, +243 82 999 0005, l'adresse Boulevard Sendwe n° 5058, Kalamu, Kinshasa, et la ligne d'écoute 24 h/24. Depuis le 12 novembre 2026, la cellule d'écoute a son propre numéro, 0999 900 057 (WhatsApp, 24 h/24), affiché sur une ligne distincte de la page Contact. Les formulaires comportent une case non pré-cochée d'acceptation des conditions d'utilisation et de la politique de confidentialité, et le bandeau des cookies propose « Accepter » et « Refuser » avec la même visibilité.
<!-- src: dossier-v7.5 p.3-4, p.78 ; Contenu_page_Sante_mentale GCL-SITE-2026-11-SM fiche et §2 ; src/app/(public)/contact/page.tsx -->

Les pages légales fixent ce que la plateforme ne garantit pas : la mise en relation n'est ni automatique ni garantie ; le Programme ne garantit ni l'obtention d'un marché, ni un financement, ni une embauche ; les outils de calcul et d'évaluation sont indicatifs ; les calculateurs TCO ne constituent ni un avis fiscal, ni un avis juridique, ni une décision d'attribution de marché. L'éditeur du site est l'Incubateur Génération Contenu Local (IGCL-ASBL) ; le directeur de la publication est le Président du Conseil d'Administration.
<!-- src: dossier-v7.5 p.67-68, p.73 -->

## 3. Les profils et leurs tableaux de bord

### 3.1 Qui a un espace

Chaque utilisateur connecté dispose d'un tableau de bord adapté à son profil. Le dossier développeur rédige un message de présentation pour neuf profils et prévoit aussi un espace pour les détenteurs de technologies, ainsi que les comptes du volet Foi et Prospérité.
<!-- src: dossier-v7.5 p.6, p.131-140, p.150 ; Module_FP 04_Ecrans_et_tableaux_de_bord -->

| Profil | Ce que l'espace lui permet, pour l'essentiel | Devise du message |
|---|---|---|
| Étudiants et chercheurs | Suivre son parcours jusqu'au Jury Spécial, explorer les verrous, déposer ses livrables, suivre sa bourse, accéder à l'écoute | « De l'université à chef d'entreprise : fini le "J'ai l'honneur de solliciter un emploi". » |
| MPME et start-up | Diagnostic IVP-MPME, plan de mise à niveau, Attestation GCL, Registre, verrous du secteur, Cash-Flow Direct à partir du 31 décembre 2027 | « Produire ici ce que nous achetons ailleurs. » |
| Professeurs et encadreurs | Suivre ses étudiants, valider les livrables (qui conditionnent les tranches de bourse), siéger au Jury Spécial | « Derrière chaque bâtisseur, un encadreur. » |
| Centres de recherche et laboratoires | Demandes d'accueil, conventions, essais, fiche d'équipements | « Produire ici ce que nous achetons ailleurs. » |
| Entreprises donneuses d'ordre | Verrous, co-incubation, fournisseurs préparés, Score GCL et Label, Cash-Flow Direct | « De la responsabilité à la performance. » |
| Partenaires financiers | Suivi de leurs fonds et des résultats, conformément au Protocole de transparence financière | « Chaque dollar confié doit pouvoir être suivi. » |
| Institutions | Dépôt de leurs verrous, indicateurs nationaux agrégés, outils d'achat pour les acheteurs publics | « Montrer l'exemple : confier nos besoins à notre jeunesse. » |
| Particuliers | Dons, projet Foi et Prospérité, idée, mentorat, Guichet Adolescent | « Le contenu local, l'affaire de chaque Congolais. » |
| Parrains | Indicateurs agrégés, documents du Collège, déclarations, frais | « Ouvrir les portes, jamais les forcer. » |
| Détenteurs de technologies | Présenter sa technologie, consulter les verrous, structurer une licence | « Votre technologie, produite au Congo, par des Congolais. » |
| Communautés de foi et fidèles | Compte « Foi et Prospérité » de la communauté ; tableau de bord du fidèle | Aucune devise propre |
<!-- src: dossier-v7.5 p.131-140, p.142-152 ; Module_FP 01_Specification_fonctionnelle §2 ter et 04_Ecrans §2.1 -->

Les chapitres consacrés à chaque public détaillent ces espaces. Ce qui compte ici est la structure commune.

### 3.2 Une structure commune à tous les espaces

Chaque tableau de bord comporte les mêmes briques, ce qui facilite la formation des utilisateurs et la cohérence du discours :

- **Un message de présentation**, qui dit ce qu'est le Programme et ce que l'utilisateur trouvera, dans un style adapté à son public ; il reste accessible par le lien « À propos de mon espace ».
- **Un message de bienvenue** à la première connexion, avec quatre premières actions, puis un message court à chaque connexion suivante, qui rappelle où en est l'utilisateur et lui donne **une seule** action à faire.
- **L'espace « Mes documents »**, en trois rubriques : « À consulter » (ce que le Programme met à disposition), « À déposer » (les pièces à fournir, avec leur statut : à déposer, en vérification, validée, à corriger avec le motif) et « Mes documents officiels » (ce que l'Incubateur délivre).
- **La rubrique « Vos outils »**, qui explique chaque outil de mesure en langage simple : son sigle, ce qu'il sert à faire, ce qu'il mesure, qui le renseigne et qui le vérifie, qui voit quoi, quand, et pourquoi il est utile. Un glossaire des sigles est affiché dans chaque tableau de bord.
- **La rubrique « Signaler »**, accessible en un clic, qui alimente le registre unique des plaintes.
- **La rubrique « Écoute et soutien »**, dans les tableaux de bord des étudiants et chercheurs, des encadreurs et des laboratoires.
<!-- src: dossier-v7.5 p.131, p.141, p.153, p.160, p.162, p.167-169, p.213 -->

Le message des étudiants, des encadreurs et des laboratoires dit d'emblée la vérité : une obligation de résultats, un chemin difficile, et en contrepartie tous les moyens nécessaires, y compris une cellule d'écoute en santé mentale. Ce ton, exigeant et bienveillant, est celui que vous pouvez reprendre devant ces publics.
<!-- src: dossier-v7.5 p.131, p.134-135, p.141 -->

### 3.3 Les outils intégrés

Les classeurs d'évaluation et les calculateurs du coût complet de possession (TCO) font partie intégrante de chaque tableau de bord. Ce ne sont pas de simples fichiers à télécharger : l'utilisateur les ouvre et les remplit dans son espace, selon son profil, et ses résultats y sont conservés, datés et versionnés. Chaque résultat validé produit un rapport PDF rangé dans « Mes documents », avec l'empreinte et la version de l'outil utilisé.
<!-- src: dossier-v7.5 p.163, p.165 -->

Deux règles méritent d'être connues. La **fidélité aux sources** : les formules, pondérations et barèmes sont repris à l'identique des fichiers de référence, et aucun coefficient ne peut être modifié sans validation écrite de la direction. La **mention obligatoire** : les calculateurs TCO affichent en permanence « Outil indicatif, en attente de revue indépendante ». Chaque utilisateur ne voit que les outils de son profil ; un donneur d'ordre ne voit les résultats d'une MPME que si celle-ci les lui partage.
<!-- src: dossier-v7.5 p.165-166 -->

### 3.4 Les tableaux de bord internes

En plus des espaces des utilisateurs, la plateforme comporte des tableaux de bord réservés à l'équipe de l'Incubateur : gestion financière ; chef de projet (un par projet) ; coordonnateur de l'Incubateur ; responsable du suivi du Mémoire-projet (qui valide chaque tranche de bourse sur la base des livrables) ; responsable du suivi-évaluation du Parcours MPME ; responsable du suivi-évaluation et de l'organisation des jurys ; équipe d'écoute et de soutien. Chacun n'affiche que ce dont la fonction a besoin, et toutes les actions sont enregistrées dans le journal d'audit.
<!-- src: dossier-v7.5 p.210 -->

Le dossier développeur parle d'un « coordonnateur de l'Incubateur » ; la correspondance exacte entre cette fonction de la plateforme et celle de Coordonnateur national est à préciser par la direction. Son tableau de bord offre la vue consolidée de tous les projets et de toutes les conventions : exécution budgétaire, trésorerie, alertes, dépenses en attente de validation, état de la mobilisation des fonds. Le coordonnateur assure la validation finale des dépenses au-delà du seuil de double signature et le paramétrage des conventions. Les statistiques anonymes de l'équipe d'écoute sont les seules données de ce dispositif qui puissent lui être partagées.
<!-- src: dossier-v7.5 p.213, p.229, p.233 -->

Depuis le 6 novembre 2026, un rôle interne s'y ajoute : l'**Économiste en chef du projet** (M. Elvis Ndombi, chapitre 4). Son espace donne accès à la version interne du modèle de simulation économique, annexe chiffrée de la Note technique GCL-NT-2026-01, qui n'est ouverte qu'à l'administration et à lui ; les partenaires et les investisseurs consultent, dans la rubrique « Documents du Programme » de leur tableau de bord, la version destinée aux bailleurs. Son compte est créé par l'administration et exige la double authentification.
<!-- src: backend/core/enums.py (CHIEF_ECONOMIST) ; backend/core/permissions.py ; backend/documents/library_files.py -->

Depuis le 13 novembre 2026, deux fonctions internes s'ajoutent encore : le **Comité d'évaluation LSO**, qui instruit les dossiers de Licence Sociale d'Opérer jusqu'à la décision motivée (chapitre 8), et le **comité de sélection Elle Fournit**, tenu par le responsable du suivi-évaluation et des jurys, qui consulte les candidatures en lecture seule (chapitre 7). Tous deux exigent la double authentification. L'administration voit en outre la liste des **sollicitations suspectes** signalées par le public.

Trois règles s'appliquent à tous les tableaux de bord internes : droits attribués par fonction et, le cas échéant, par projet, avec double authentification obligatoire ; aucune validation par la personne qui a déposé ou préparé l'élément validé ; accès aux données personnelles limité aux fonctions qui en ont besoin.
<!-- src: dossier-v7.5 p.214 -->

### 3.5 Les modules spécialisés

Plusieurs modules complètent ces espaces. Vous devez savoir qu'ils existent et à quoi ils servent :

- **Les modèles téléchargeables** (Partie D du dossier) : le plan de recherche du mémoire-projet (D1) et la convention d'accueil en laboratoire (D2), proposés au format Word dans les tableaux de bord concernés.
- **L'espace partenaire « Réseau de transparence »** (Partie E), qui permet aux partenaires de suivre leurs fonds selon le Protocole de transparence financière (voir le chapitre 14).
- **Le Registre GCL de la propriété réelle des MPME** (Partie F), pour la déclaration et la vérification des bénéficiaires effectifs (voir le chapitre 7). Il reste désactivé en production jusqu'à l'adoption de son règlement et à un avis juridique sur la protection des données.
- **Cash-Flow Direct**, opéré par GCL Group SAS, visible dans les tableaux de bord MPME et donneurs d'ordre avec la mention « Le service Cash-Flow Direct ouvrira le 31 décembre 2027. Vous serez informé dès son ouverture. » ; le bouton « Soumettre une facture » est désactivé, aucun formulaire de demande n'est actif et aucun décaissement n'est possible avant cette date (voir le chapitre 10).
- **Le moteur d'évaluation et d'arbitrage**, issu du Mémorandum d'entente, avec les espaces du régulateur, des auditeurs et des brigades de collecte du Baromètre citoyen (voir le chapitre 12).
<!-- src: dossier-v7.5 p.2, p.7, p.215, p.217 ; comparatif-v3.1-v7.5 §4 ; technical-guide 01-architecture-fonctionnelle §1.1 -->

Trois modules ont été ajoutés le 6 novembre 2026 :

- **La messagerie d'encadrement**, entre l'étudiant ou le chercheur et son professeur référent. Elle s'ouvre lorsque l'encadrement est accepté et passe en lecture seule quand il prend fin ; les messages sont chiffrés, l'historique est conservé et ne peut être ni modifié ni supprimé ; les notifications ne reproduisent jamais le contenu des messages ; un message signalé par un participant est déposé au registre unique des plaintes et orienté vers l'organe compétent (Cellule Éthique et Équité, cellule anticorruption ou Incubateur), et seul ce message, avec les quelques messages qui le précèdent, devient lisible par le responsable du suivi du Mémoire-projet, sous double authentification et avec journalisation de chaque lecture. L'administration n'a aucun accès aux conversations. La conversation entre l'étudiant et son binôme, prévue par le plan d'intégration, n'est pas encore ouverte (voir les chapitres 5 et 6).
- **Le matching**, qui suggère aux étudiants et chercheurs des professeurs référents, des problématiques et des guichets, et aux professeurs des candidats et des problématiques, selon le profil, le domaine de compétence, l'université et la disponibilité. Chaque suggestion est explicable (un score et ses raisons) ; rien n'est attribué automatiquement. Il s'appuie sur une liste unique de domaines de compétence (énergie, environnement, agriculture, technologie et les autres domaines de la plateforme), désormais commune aux étudiants, aux professeurs, aux laboratoires et aux guichets.
- **La campagne « Signer le Manifeste »** : signature en ligne du Manifeste des Transformateurs et Pionniers Industriels du Congo, confirmée par courriel puis validée par l'Incubateur avant publication, avec la première signature permanente de M. Henrys ZAWADI ZAGABE, Président du Conseil d'Administration (voir le chapitre 4).
<!-- src: backend/messagerie/models.py et services.py ; backend/matching/engine.py et domains.py ; backend/manifeste/models.py et catalog.py ; Plan d'intégration du 2 novembre 2026 §2.2 -->

Les mises à jour des 12 et 13 novembre 2026 ont ajouté :

- **L'index public des Licences Sociales d'Opérer** et la délivrance des attestations GCL-LSO, avec une activation à double validation impossible avant le 30 juin 2028 (chapitre 8).
- **Le contrôle des classeurs** (spécification GCL-CLS-2026-01-DEV) : chaque utilisateur télécharge depuis son compte un exemplaire numéroté de l'outil (par exemple le classeur du DTI), identifié par un numéro GCL-CLS et un QR code ; au dépôt, la plateforme compare l'exemplaire au modèle, signale toute modification de structure ou de formule et ne retient que les résultats qu'elle recalcule ; toute personne peut vérifier un exemplaire en ligne, sans voir son contenu ni aucun montant.
- **Le formulaire de candidature Elle Fournit 2027** et la vue du comité de sélection (chapitre 7).
- **Le budget prévisionnel et les documents chiffrés** (Note technique, protocole de transparence financière, synthèse du Plan stratégique) dans les « Documents du Programme » de l'espace partenaire, réservés aux comptes validés par la Coordination Générale (chapitre 14). La Note technique est de nouveau publique depuis le 23 novembre 2026, sur décision du propriétaire (chapitre 3).
- **Le bouton « Parler à quelqu'un »** dans les espaces des bénéficiaires, qui affiche les coordonnées de la cellule d'écoute (chapitre 13).
- **Pour Foi et Prospérité**, le choix du volet avant l'inscription, la désignation du responsable religieux par ses fidèles et la lecture des témoignages par le Comité du Prix (chapitre 11).

Les envois des 18 et 19 novembre 2026 ont ajouté, côté espaces connectés :

- **le formulaire Elle Fournit en huit étapes** (il remplace le formulaire en onze sections du 13 novembre), le **back-office de l'équipe de sélection** (statuts avec motif, exports par dossier et agrégé, données sensibles réservées aux comptes habilités) et, dans l'administration, le **suivi des demandes de partenariat et d'acheteurs** avec les statistiques du QR code de l'affiche (chapitre 7) ;
- **la rubrique « Elle Fournit » de l'espace donneur d'ordre**, avec le Calculateur TCO Elle Fournit (chapitre 8) ;
- **l'espace de recrutement** de l'administration, qui reçoit les candidatures de la page Carrières : CV et lettre, statut, notes, export ; CV, lettre et données personnelles supprimés ou anonymisés **douze mois** après le dépôt, sauf nouvel accord du candidat ;
- **la gestion des fiches de la page Gouvernance** (fonctions, noms, photos, accord écrit daté) par l'administration (chapitre 4) ;
- le déménagement de l'espace de l'équipe d'écoute à une nouvelle adresse interne, pour laisser /ecoute à la page publique.
<!-- src: src/components/elle-fournit/committee.tsx ; src/app/(dashboard)/admin/elle-fournit/page.tsx ; src/app/(dashboard)/tableau-de-bord/donneur-ordre/elle-fournit/page.tsx ; backend/carrieres/models.py et tasks.py ; backend/equipe/models.py ; src/app/(dashboard)/espace-ecoute/layout.tsx -->
<!-- src: backend/arbitrage/lso.py ; backend/classeurs/services.py ; Specification_controle_classeurs GCL-CLS-2026-01-DEV ; backend/elle_fournit/services.py ; backend/documents/partner_access.py et library_files.py ; src/lib/ecoute.ts ; src/components/dcl/volet-choice.tsx et designation.tsx -->

L'envoi du 23 novembre 2026 a ajouté, côté espaces connectés :

- **l'espace de l'ingénieur de la Réserve** (profil « Ingénieur (Réserve du transfert) ») : la fiche d'enregistrement FE-GCL-INGENIEUR-2026 en huit étapes, le statut et le numéro du dossier (RIT- suivi de six chiffres), et la rubrique « Mes données », qui permet à l'ingénieur d'exporter ses données ou d'en demander la suppression (chapitre 9) ;
- **la liste des dossiers de la Réserve** dans l'administration, avec les fiches des PME qui recommandent et la liste des PME exclues ; elle est réservée à l'administration jusqu'à la mise en place du circuit de vérification, prévue le 15 janvier 2027 ;
- **les lettres d'accompagnement du Pack Bienvenue** (GCL-GBC-2026-03) dans les espaces des donneurs d'ordre et des institutions, qui les signent ou les relaient (chapitres 8 et 12) ;
- **le module Documents**, qui gère les documents internes de l'Incubateur (statuts, règlements, politiques, procédures, plans) : chaque document a une fiche et des versions, passe de « projet » à « adopté » par une délibération, et n'est lisible que par les fonctions autorisées ; un **espace des administrateurs** présente aux membres du Conseil d'Administration les projets qui leur sont soumis (chapitre 4). Cinq fonctions internes, toutes à double authentification, y ont été créées : le Secrétariat Général (gestionnaire), les administrateurs du Conseil, l'administrateur technique (appelé « F4 »), le Référent protection des données et l'audit interne.
<!-- src: src/app/(dashboard)/ingenieur/ ; src/components/reserve-ingenieurs/admin.tsx ; src/components/dashboard/guichet-brevets-letters.tsx ; backend/gestion_documentaire/models.py et access.py ; backend/core/enums.py ; GCL-SITE-2026-11-DOC chapitres 2 et 3 -->

## 4. Les documents officiels

### 4.1 Ce qui les rend fiables

Les documents officiels (Attestation GCL des MPME, Label Génération Contenu Local, attestations de participation, d'encadrement, de laboratoire partenaire, de renforcement des capacités, reçus de dons, etc.) sont délivrés par l'Incubateur via la plateforme, au format numérique, **numérotés, datés et non modifiables** par l'utilisateur. Chacun porte un **QR code de vérification** et un **code-barres Code 128** reprenant son numéro unique.
<!-- src: dossier-v7.5 p.160-161, p.208 -->

Toute personne peut en vérifier l'authenticité sur la page publique « Vérifier une attestation » (generationcontenulocal.cd/verifier), **sans connexion**. La page affiche le titulaire, l'objet, la date de délivrance, la validité et le statut : valide, expiré, suspendu, retiré ou révoqué. Une attestation révoquée ou expirée reste vérifiable, avec son statut ; la page n'affiche aucune autre donnée personnelle. Pour le Label, le QR code contient l'adresse de vérification, le numéro et une clé de contrôle signée par le serveur, et le statut est affiché en temps réel.
<!-- src: dossier-v7.5 p.161-162 ; p.196 -->

| Document | Numérotation | Particularités |
|---|---|---|
| Label Génération Contenu Local (donneurs d'ordre) | LGCL-AAAA-NNNNNN | Document A4 paysage : scores des quatre piliers, Score GCL, classe ; fond guilloché, rosaces, micro-texte ; sceau de classe (A : or, B : bleu) ; valable 2 ans |
| Attestation GCL (MPME) | AGCL-AAAA-NNNNNN | Même famille graphique, en rouge et cuivre ; classe et score IVP-MPME, statut au Registre, trois indicateurs de conformité du capital ; délivrée aux classes A et B pour deux ans, avec suivi annuel |
| Attestation LSO (par site) | GCL-LSO-AAAA-NNNNN, attribué par le système à la publication | Classes A et B seulement ; valable deux ans ; aucune ne peut être délivrée avant l'ouverture de l'index, le 30 juin 2028 |
| Exemplaire de classeur | GCL-CLS-… | Numéro et QR code de l'exemplaire, vérification publique sans contenu ni montant ; module fermé en production |
<!-- src: dossier-v7.5 p.161 ; backend/arbitrage/lso.py ; backend/classeurs/services.py ; src/app/(public)/verifier/page.tsx -->

Les entreprises reçoivent des **sceaux** (A ou B, avec ou sans QR code) à afficher sur leurs documents, leur site ou leurs véhicules ; ils renvoient à la même vérification. La mention « SPÉCIMEN » des modèles ne figure jamais sur un document délivré.
<!-- src: dossier-v7.5 p.160-161 ; Fiche_A_quoi_servent_nos_documents p.1 -->

Les **documents de référence** publiés par l'Incubateur suivent la même logique depuis le 6 novembre 2026. La Note technique GCL-NT-2026-01 et le Manifeste GCL-MAN-2026-01, par exemple, portent un numéro, un QR code et un code-barres Code 128. Leur numéro se saisit, ou leur code se scanne, sur la page publique **« Vérifier un document »** (generationcontenulocal.cd/verification). La page affiche le titre, la version, la date, le statut (« En vigueur » ou « Remplacé ») et l'**empreinte SHA-256** du fichier authentique, calculée à partir du fichier publié : chacun peut ainsi comparer le fichier qu'il a reçu à l'original. Un numéro inconnu affiche « Document inconnu ». Comme le rappelle le pied de page de ces documents, « seule la version affichée par la page de vérification fait foi ».
<!-- src: backend/documents/reference_documents.py ; src/app/(public)/verification/page.tsx ; src/components/verification/reference-result.tsx ; Note_Technique GCL-NT-2026-01 p.22 ; Manifeste GCL-MAN-2026-01 p.6 -->

Depuis le 23 novembre 2026, les **documents internes** gérés par le module Documents suivent une règle voisine. Le fichier déposé n'est jamais modifié ni remplacé : toute correction devient une nouvelle version, et une référence n'est jamais réutilisée, même après abrogation. Chaque copie diffusée reçoit, au moment du téléchargement, un **QR code de vérification** sur sa première page et, selon le cas, des filigranes : « PROJET, non adopté » sur un document pas encore adopté, le nom du lecteur avec la date et l'heure sur un document confidentiel. Le QR code ouvre une page publique qui répond, sans montrer le contenu : « version en vigueur », « remplacé par la version… », « abrogé », « projet soumis à l'adoption, non adopté », ou « Document non reconnu : ne vous y fiez pas », avec l'adresse ethique@generationcontenulocal.cd pour le signaler. Un document strictement confidentiel ne se télécharge pas : il se lit à l'écran seulement.
<!-- src: backend/gestion_documentaire/pdf.py, verification.py et api.py ; migration gestion_documentaire 0002 ; GCL-SITE-2026-11-DOC chapitres 6 à 8 -->

### 4.2 La signature électronique

Le dossier développeur prévoit que chaque document délivré soit un PDF signé au format PAdES (norme de signature des PDF, avec horodatage et conservation à long terme), vérifiable dans tout lecteur PDF, toute modification du fichier rendant la signature invalide. Il porte la signature électronique du ou des signataires (le Président du Conseil d'Administration et, selon le document, le président du comité du Label, le responsable du Parcours MPME ou le responsable du suivi du Mémoire-projet) et le cachet électronique de l'Incubateur, apposés une fois la décision validée par le signataire avec double authentification. L'image de la signature n'est qu'une représentation : seule la signature cryptographique fait foi. Les clés privées sont conservées dans un module de sécurité matériel (HSM), jamais dans un fichier ni sur un poste de travail ; chaque signature est inscrite au journal d'audit ; la page de vérification affiche l'empreinte du document authentique.
<!-- src: dossier-v7.5 p.161 -->

> [!attention]
> Deux points restent ouverts : le cadre légal de la signature électronique en RDC (Code du numérique de 2023, conditions de validité, éventuel agrément des prestataires) doit être confirmé par le conseil juridique avant la délivrance des premiers documents, et l'acquisition du certificat de signature est encore à décider. Présentez la signature électronique comme prévue, pas comme acquise.
<!-- src: dossier-v7.5 p.161 (note d'intégration) ; comparatif-v3.1-v7.5 §3 -->

### 4.3 Le dossier à partager

Depuis « Mes documents », une MPME ou un donneur d'ordre peut composer un **dossier de financement** (par exemple Attestation GCL, fiche du Registre, rapport IVP-MPME, états financiers) et le partager par un lien sécurisé, à durée limitée, avec la banque, l'investisseur ou le bailleur de son choix. Chaque ouverture du lien est notifiée et journalisée, et le partage peut être révoqué à tout moment. C'est ce mécanisme qui permet de dire aux financeurs : moins de vérifications, des décisions plus rapides. Ces documents complètent, sans les remplacer, les diligences propres des financeurs ; ils ne sont ni des certifications de l'État ni des agréments.
<!-- src: dossier-v7.5 p.160 ; Fiche_A_quoi_servent_nos_documents p.1 -->

## 5. La sécurité et la protection des données

### 5.1 Les garanties prévues

| Garantie | Ce qu'elle signifie |
|---|---|
| Accès nominatifs et limités | Chaque utilisateur ne voit que ce que son profil autorise ; les verrous et dossiers techniques ne sont visibles que des personnes autorisées, et chaque consultation est enregistrée |
| Double authentification | Obligatoire pour les tableaux de bord internes, pour l'espace partenaire et pour les signataires des documents officiels |
| Chiffrement | Échanges chiffrés (HTTPS) et données sensibles chiffrées au repos ; notes et messages de l'écoute chiffrés, inaccessibles aux administrateurs techniques ; messages de la messagerie d'encadrement chiffrés ; courriel et téléphone des signataires du Manifeste chiffrés |
| Journal d'audit | Toutes les actions importantes (validations, changements de statut, accès aux données sensibles) sont horodatées ; le journal est en ajout seul et chaîné, ce qui rend toute altération détectable |
| Séparation des tâches | Personne ne peut engager, valider et payer une même dépense ; aucune validation par celui qui a préparé l'élément ; le système refuse les exceptions |
| Sauvegardes | Quotidiennes, chiffrées, sur un site distinct, avec un test de restauration trimestriel (exigence de l'espace partenaire) |
<!-- src: dossier-v7.5 p.71, p.81, p.161, p.213-214, p.229, p.232, p.234-235 ; backend/messagerie/models.py ; backend/manifeste/models.py -->

Sur la plateforme, l'équipe d'écoute, la Cellule Éthique et Équité et la cellule chargée de l'anticorruption disposent de comptes qui ne peuvent se cumuler avec aucun autre rôle, administrateur compris : un administrateur ne peut donc jamais s'attribuer l'accès à leur contenu. Les mots de passe sont stockés sous forme hachée, et un compte est verrouillé 30 minutes après cinq échecs de connexion consécutifs.
<!-- src: technical-guide 18-ecoute-signalements §1 ; technical-guide 04-securite §4.1 -->

### 5.2 Ce qu'il faut savoir dire honnêtement

La documentation technique recense elle-même ses limites, et il vaut mieux les connaître que les découvrir devant un interlocuteur averti. Par exemple, à ce jour, la double authentification reste facultative pour les comptes d'administration, de régulateur et pour les profils externes, alors que le dossier développeur l'exige pour tous les rôles de l'espace partenaire ; le pays d'hébergement des serveurs, à inscrire dans les pages légales, doit encore être communiqué à la direction. Ces points sont à préciser par la direction avec l'équipe technique.
<!-- src: technical-guide 04-securite §4.11 ; dossier-v7.5 p.7, p.67, p.234 -->

### 5.3 Ce qui est développé mais fermé, ou qui ne fonctionne pas encore réellement

Plusieurs fonctions existent dans la plateforme mais **ne sont pas ouvertes en production**, par décision ou faute de service externe. Ne les présentez jamais comme disponibles :

| Fonction | État en production | Pourquoi |
|---|---|---|
| Module Sujets (catalogue, campagnes, candidatures aux sujets, comité technique) | Fermé : les pages répondent « introuvable » | Recette non terminée |
| Contrôle des classeurs (« Mes classeurs », vérification d'un classeur) | Fermé | Recette non terminée |
| Registre de la propriété réelle | Fermé | En attente du règlement GCL-RPR-2026-01 et de l'avis juridique |
| Index public LSO, attestations GCL-LSO, vérification d'une attestation LSO | Non publiés | Pas avant le 30 juin 2028, puis activation à double validation ; seule une répétition est possible |
| Dépôt d'une facture Cash-Flow Direct | Fermé | Ouverture le 31 décembre 2027 |
| Candidatures Elle Fournit 2027 | Ouvertes depuis le 20 novembre 2026 à 0 h | Clôture automatique le 5 février 2027 à 23 h 59, heure de Kinshasa |
| Parcours Elle Fournit après la candidature (espace participante, répertoire, Engagements signés en ligne, rendez-vous d'affaires, calcul de l'Indice Genre) | Pas encore développé | Phases prévues par la note GCL-SITE-2026-11-EF, de février 2027 au 30 juin 2028 |
| Soumission des dossiers de la Réserve des ingénieurs | Ouverte le 30 novembre 2026 à 0 h, heure de Kinshasa | Avant cette date, un ingénieur peut créer son compte et préparer son dossier, sans pouvoir le soumettre ; le circuit de vérification (diplômes, expérience, appel de la PME, entretien) est prévu pour le 15 janvier 2027 |
| Module Documents | Ouvert, aucun document adopté | 28 fiches créées au statut « projet » ; seuls deux fichiers (politique d'archivage, politique de protection des données) ont été remis, les 26 autres sont attendus du Secrétariat Général |
| Courriels automatiques (accusés de réception, confirmations, invitations, « mot de passe oublié ») | Ne partent pas | L'hébergeur de la messagerie du domaine refuse pour l'instant l'envoi depuis le serveur de la plateforme ; le courrier entrant du domaine, lui, fonctionne ; les notifications dans la plateforme fonctionnent |
| SMS (codes à usage unique, accusés de réception) | Ne partent pas | Pas encore d'agrégateur SMS en production |
| Paiements | Aucun paiement en ligne | Les écrans « versement » ou « paiement » enregistrent des opérations faites ailleurs |
| Baromètre citoyen : enquête « Donner votre avis » et page « Les résultats » | Messages d'attente | Enquête pas encore ouverte, aucun résultat publié ; le formulaire de signalement et le suivi par code fonctionnent |
| Canal d'alerte éthique sécurisé (portail signalement.generationcontenulocal.cd) | Pas encore en service | Le lien mène en attendant au formulaire « Signaler un manquement » de la page Contact |
| Adresses carriere@, appels.offres@, protection.donnees@ | À confirmer | Le courrier entrant du domaine fonctionne ; l'existence de ces trois boîtes est à confirmer par la direction. L'alerte aux MPME sur les nouveaux appels d'offres part par courriel et n'arrive donc pas encore |
<!-- src: fonctions-plateforme-2026-11-25 §0, §1.5 et §3 ; infra/vps-mono/release.sh (SUJETS_ENABLED, OWNERSHIP_REGISTRY_ENABLED) ; docs/technical-guide/25-architecture-deploiement.md §25.9 ; backend/config/settings.py (CLASSEURS_ENABLED, ELLE_FOURNIT_FORCE_OPEN) ; backend/arbitrage/lso.py ; src/lib/barometre.ts ; backend/appels_offres/services.py -->

> [!attention]
> L'absence de courriels et de SMS a des effets concrets que vous devez connaître avant toute démonstration : un nouvel étudiant ne peut pas se connecter tant qu'il n'a pas cliqué sur le lien reçu par courriel ; une signature du Manifeste reste « en attente de confirmation » ; les invitations (institutions, parrains, agents KYU) n'arrivent pas. Utilisez des comptes de démonstration, et ne promettez aucun accusé de réception par courriel ou par SMS tant que la direction n'a pas confirmé le branchement de ces services.
<!-- src: fonctions-plateforme-2026-11-25 §0 et §3.C -->

## 6. Le KYU : vérifier qui sont les étudiants

Le KYU (Know Your User, « connaître son utilisateur ») est un filtre d'entrée propre au profil Étudiant, défini par une spécification fonctionnelle du 6 octobre 2026. Son principe : un compte étudiant créé depuis sa mise en service n'accède à la plateforme qu'une fois son dossier **validé par un humain**, au plus tard 72 heures après la soumission. Le KYU vérifie l'identité du demandeur et son statut d'étudiant en année terminale.
<!-- src: technical-guide 01-architecture-fonctionnelle §1.1 ; 08-kyu (introduction) -->

Pourquoi ce filtre ? Parce que le Programme verse des bourses et confie des verrous confidentiels d'entreprises : il doit savoir que l'étudiant est bien celui qu'il prétend être et qu'il remplit les conditions. La vérification est encadrée par des règles d'intégrité qui ressemblent à celles des autres dispositifs : un vérificateur ne choisit pas les dossiers qu'il traite et ne peut pas traiter le sien ; il déclare ses conflits d'intérêts, et le dossier lui devient alors inaccessible ; un rejet ou une validation avec alerte exige une contre-validation par un superviseur distinct ; aucune tâche automatique ne valide jamais un dossier ; chaque décision est tracée ; un recours est examiné par un autre agent. Aucun agent ne cumule les fonctions d'administrateur et de vérificateur.
<!-- src: technical-guide 08-kyu §8.6 ; docs/kyu/conformite §2-3 -->

Plusieurs points restent ouverts et sont à trancher par la maîtrise d'ouvrage, notamment les durées légales de conservation des pièces et la source officielle des établissements agréés. Les étudiants inscrits avant la mise en service du KYU conservent leur accès.
<!-- src: technical-guide 08-kyu §8.10 et introduction -->

## 7. Ce que fait l'administration, et ce qu'elle ne peut pas faire

L'administration de la plateforme (le back-office) gère le fonctionnement courant : les guichets et leurs ressources, le référentiel des universités et des centres de recherche, la modération des candidatures et des verrous, les utilisateurs et leurs rôles, les invitations des comptes « Institutions » et la création des comptes « Parrains », la revue des fiches d'enregistrement des profils, les pièces déposées, la bibliothèque et la délivrance des documents officiels, l'agenda, les formulaires publics et leur routage, les paramètres des calculateurs TCO, le journal d'audit. Pour le volet Foi et Prospérité, l'équipe GCL vérifie et active les communautés, tient le planning des communautés hôtes et des thèmes, étudie et valide les projets et atteste les jalons. Depuis le 6 novembre 2026, l'administration valide aussi les signatures du Manifeste avant leur publication.
<!-- src: technical-guide 01-architecture-fonctionnelle §1.4 (rôle ADMIN) ; dossier-v7.5 p.162, p.166 ; Module_FP 04_Ecrans_et_tableaux_de_bord §4 ; backend/core/permissions.py (manifeste:manage) -->

> [!attention]
> L'administration **ne peut pas** tout. Elle n'a accès ni aux demandes et dossiers de l'équipe d'écoute, ni aux signalements traités par la Cellule Éthique et Équité ou par la cellule anticorruption, ni aux pièces et décisions du KYU, ni aux conversations de la messagerie d'encadrement ; elle n'a aucun droit de saisie, de validation ou de paiement dans le module financier ; elle ne peut pas modifier un coefficient d'un outil sans validation écrite de la direction. Cette limitation est volontaire : elle protège les personnes et protège l'administration elle-même contre tout soupçon.
<!-- src: technical-guide 01-architecture-fonctionnelle §1.4 ; 18-ecoute-signalements §1 et §3 ; dossier-v7.5 p.165 et p.229 ; backend/messagerie/services.py -->

## 8. Ce que la plateforme ne fait pas

Pour éviter les malentendus, retenez ce que la plateforme ne fait jamais :

- elle ne délivre **aucun agrément** et ne remplace aucune démarche auprès de l'ARSP ou d'une autre autorité ;
- elle ne reçoit **aucun paiement** pour l'inscription, le Parcours MPME ou l'étude d'un projet Foi et Prospérité, et ne détient jamais les fonds collectés par les communautés ;
- elle ne propose **aucun placement** aux particuliers ;
- elle ne publie **aucun nom** de donateur, de parrain ou de partenaire sans accord écrit, et **aucun résultat** portant sur moins de 5 personnes ou entreprises ;
- elle ne garantit **ni marché, ni financement, ni embauche**.
<!-- src: dossier-v7.5 p.67, p.73, p.208 ; Module_FP README §4 ; DMI v1.2 §2.4 ; Protocole_Transparence_Financiere art. 12 ; Charte_College_Parrains p.2 -->

## 9. Pour la pratique : le guide d'utilisation

Ce chapitre vous donne la logique de la plateforme. Pour savoir comment l'utiliser (se connecter, remplir une fiche, déposer un verrou, délivrer un document, consulter les indicateurs), reportez-vous au **guide d'utilisation** de la plateforme, qui décrit chaque parcours écran par écran et chaque profil, y compris le KYU. Si une question technique dépasse le guide, l'assistance technique répond à support@generationcontenulocal.cd.
<!-- src: technical-guide 08-kyu (renvoi au guide utilisateur) ; dossier-v7.5 p.67, p.76 -->

> [!retenir]
> - La plateforme rend le Programme vérifiable : chaque document officiel est numéroté, porte un QR code et un code-barres Code 128, et s'authentifie sans connexion sur /verifier ; les documents de référence (Note technique, Manifeste) se vérifient sur /verification, qui affiche leur statut et l'empreinte SHA-256 du fichier authentique.
> - Chaque profil a son espace, avec une structure commune : message de présentation, message de bienvenue, « Mes documents » (à consulter, à déposer, documents officiels), « Vos outils », « Signaler » et, pour les publics de la recherche, « Écoute et soutien ».
> - Les outils sont intégrés aux tableaux de bord, fidèles aux fichiers de référence, et les calculateurs TCO restent indicatifs en attendant leur revue indépendante.
> - La sécurité repose sur des accès nominatifs et limités, la double authentification des fonctions internes, le chiffrement, un journal d'audit infalsifiable et une séparation des tâches imposée par le système.
> - Le KYU impose une vérification humaine de chaque nouvel étudiant, au plus tard 72 heures après la soumission.
> - L'administration gère la plateforme mais n'accède ni à l'écoute, ni aux signalements des cellules, ni aux décisions du KYU, ni à la messagerie d'encadrement, et n'a aucun droit de paiement ; le matching suggère, il n'attribue jamais.
> - Plusieurs fonctions sont développées mais fermées en production (Sujets, classeurs, Registre, index LSO avant le 30 juin 2028, dépôt Cash-Flow Direct avant le 31 décembre 2027) ; les courriels automatiques et les SMS ne partent pas encore (le courrier entrant du domaine fonctionne) : ne les présentez jamais comme disponibles.
> - Depuis le 14 novembre 2026, la page « Appels d'offres » remplace « Actualités » : recrutements et achats du Programme, publiés avec un statut calculé ; depuis le 19 novembre 2026, la page « Carrières et engagement » reçoit les candidatures en ligne.
> - Depuis le 19 novembre 2026 : parcours Elle Fournit en trois langues, page Santé mentale publiée à /ecoute et bandeau de la cellule d'écoute sur toutes les pages, Gouvernance présentée par fonctions ; adresse de référence www.generationcontenulocal.cd.
> - Depuis le 23 novembre 2026 : Guichet Brevets Clé en Main (français et anglais, Pack Bienvenue en quatre langues), Réserve des ingénieurs (soumission ouverte le 30 novembre 2026), module Documents avec espace des administrateurs, Note technique de nouveau publique.

> [!questions]
> **« Comment un acheteur peut-il savoir qu'une Attestation GCL n'est pas un faux ? »** En scannant le QR code ou en saisissant le numéro sur la page publique /verifier, sans compte : la page affiche le titulaire, l'objet, la date, la validité et le statut en temps réel (valide, expiré, suspendu, retiré). Le document est numéroté, non modifiable, et une Attestation retirée y apparaît comme telle.
>
> **« Vos documents ont-ils une valeur juridique ? »** Ce sont des preuves délivrées par une initiative privée d'intérêt public, pas des certifications de l'État ni des agréments. Ils complètent les diligences des acheteurs et des financeurs sans les remplacer. La signature électronique au format PAdES est prévue ; son cadre légal en RDC doit être confirmé par le conseil juridique avant la délivrance des premiers documents.
>
> **« Où sont hébergées nos données ? Sont-elles en sécurité ? »** Les données sont protégées par des accès nominatifs, le chiffrement des échanges et des données sensibles, un journal d'audit infalsifiable et des sauvegardes. Le nom de l'hébergeur et le pays des serveurs doivent encore être inscrits dans les pages légales : c'est un point à préciser par la direction, à ne pas improviser.
>
> **« Un administrateur de la plateforme peut-il lire les plaintes ou les confidences faites à la ligne d'écoute ? »** Non. Les comptes de l'équipe d'écoute et des cellules de signalement ne se cumulent avec aucun autre rôle, administrateur compris ; les contenus sont chiffrés ; l'administration n'a aucun accès à ces dossiers. C'est une règle non négociable du dossier développeur.
>
> **« Pourquoi faire vérifier les étudiants par un humain ? Ce n'est pas trop lourd ? »** Parce que le Programme verse des bourses et confie aux étudiants des verrous confidentiels d'entreprises. La vérification humaine, encadrée par un délai de 72 heures, des règles de conflit d'intérêts et une contre-validation pour les cas difficiles, protège à la fois les entreprises, le Programme et les étudiants honnêtes.
>
> **« La plateforme est-elle accessible à ceux qui n'ont qu'un téléphone ? »** Le dossier développeur l'exige : affichage vérifié sur téléphone, tablette et ordinateur, pages légères adaptées aux connexions lentes. Le volet Foi et Prospérité est conçu pour fonctionner sur téléphone, la majorité des fidèles se connectant sur mobile ; l'Assistant plan d'affaires accepte la saisie vocale ; le Baromètre citoyen utilise une application qui fonctionne hors ligne et des micro-sondages par code court.
>
> **« J'ai reçu par courriel une copie de votre Note technique : comment savoir si c'est la bonne ? »** La Note technique se télécharge de nouveau librement depuis la page « À propos » (depuis le 23 novembre 2026), et toute copie se vérifie : saisissez son numéro, GCL-NT-2026-01, sur la page publique /verification, ou scannez son QR code. La page affiche le titre, la version, la date, le statut et l'empreinte SHA-256 du fichier authentique : si l'empreinte de votre copie est différente, le fichier a été modifié. Un numéro qui n'existe pas affiche « Document inconnu ».
>
> **« Je vois des pages d'événements avec des salles « à préciser ». Pourquoi les publier ? »** Parce que ces pages ont une adresse stable, imprimée dans les QR codes des affiches, et que les dates connues méritent d'être annoncées tôt. Ce qui n'est pas fixé est écrit « à préciser », et aucune inscription n'est ouverte tant que les jours ou la salle ne sont pas arrêtés.
>
> **« Où sont passées vos actualités ? »** La liste « Actualités » a été remplacée le 14 novembre 2026 par la page « Appels d'offres », au même endroit du menu ; son ancienne adresse y renvoie. Le Programme y publie ce qui engage concrètement le public : ses offres d'emploi, de stage et de volontariat, et ses propres achats. Les articles publiés restent présentés sur la page d'accueil et, depuis le 19 novembre 2026, chacun se lit de nouveau à sa propre adresse.
>
> **« Je veux postuler chez vous : à qui envoyer mon CV ? »** Sur la page « Carrières et engagement » (www.generationcontenulocal.cd/carrieres), sans créer de compte : choisissez la voie (offre publiée, candidature spontanée, stage ou Corps des Pionniers), joignez votre CV et une lettre d'une page en PDF. Une référence s'affiche à l'écran. Le recrutement est gratuit : personne n'a le droit de vous demander de l'argent. Vos pièces sont conservées douze mois, puis supprimées, sauf si vous renouvelez votre accord.
>
> **« Comment être sûr que vos achats ne vont pas à des proches ? »** Par les règles affichées sur la page : avis, critères, délais et résultats publiés ; mêmes informations pour tous, réponses aux questions publiées pour tous ; retrait de toute personne en conflit d'intérêts ; exclusion de l'entreprise qui tente de corrompre ; réclamation examinée par une personne qui n'a pas participé à l'évaluation. Le statut de chaque appel (en cours, clôturé, attribué) est calculé par la plateforme, pas saisi à la main.
>
> **« Pourquoi tant de profils différents ? »** Parce que chacun doit voir ce dont il a besoin, et rien de plus : un donneur d'ordre ne voit pas les réponses des salariés de ses fournisseurs, une autorité ne voit pas les classeurs d'achat privés, un parrain ne voit aucun dossier individuel. La multiplicité des profils est la traduction technique du principe « qui voit quoi » du Dispositif de mesure d'impact.
