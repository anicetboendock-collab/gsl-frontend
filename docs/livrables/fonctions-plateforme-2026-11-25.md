# Fonctions de la plateforme réellement en service

Programme Génération Contenu Local · liste destinée au studio vidéo · échéance du 25 novembre 2026

Plateforme de test : https://143-244-171-146.sslip.io
État vérifié dans le code le 13 novembre 2026 (routes, vues, permissions et drapeaux de mise en ligne de `infra/vps-mono/release.sh`).

Règle pour le studio : **ne filmer que la catégorie A**. La catégorie B ne doit jamais apparaître comme disponible. La catégorie C peut apparaître à l'écran, mais sans laisser croire que le message, le SMS ou le paiement part réellement.

---

## 0. À savoir avant de filmer

- **Courriels** : aucun courriel ne part (serveur sans messagerie, les messages sont seulement écrits dans le journal du serveur). Les notifications **dans la plateforme** (la cloche) fonctionnent, elles.
- **SMS** : aucun SMS ne part. Sur le serveur de test, le code à usage unique s'affiche à l'écran avec la mention « démonstration ».
- **Comptes** : seuls ces profils peuvent créer leur compte eux-mêmes : étudiant, chercheur, professeur, expert, entreprise, MPME, donneur d'ordre, investisseur, partenaire, détenteur de technologie, laboratoire ou centre de recherche, particulier. Tous les autres rôles (finances, coordination, jurys, cellules, écoute, comité LSO, etc.) sont attribués par l'administration.
- **Inscription étudiante** : un nouvel étudiant **ne peut pas se connecter** tant qu'il n'a pas cliqué sur le lien reçu par courriel. Comme aucun courriel ne part, une inscription étudiante filmée « en direct » s'arrête à l'écran « Vérifiez votre e-mail ». Pour filmer l'espace étudiant, utiliser un compte de démonstration déjà validé.
- **Autres profils** : ils peuvent se connecter sans vérifier leur adresse (la connexion active le compte).
- **« Mot de passe oublié »** : le lien de réinitialisation part par courriel, donc il n'arrive pas. Ne pas filmer.
- **Paiement** : la plateforme ne contient **aucun paiement en ligne** (ni carte, ni mobile money). Les écrans « paiement », « versement » ou « dons » enregistrent une opération faite ailleurs.

---

## 1. Site public

### 1.1 Pages d'information (lecture seule, catégorie A)

- Accueil, À propos, Piliers, Gouvernance, Transparence, Méthode contenu local, Résultats du Programme.
- Pages par public : MPME, Entreprises, Étudiants et chercheurs, Universités et laboratoires, Investisseurs.
- Les 12 guichets : liste et page de chaque guichet, avec ses verrous publiés et ses ressources.
- Verrous publiés (`/verrous`), filtrables par guichet.
- Actualités et Agenda, avec la page de chaque article et de chaque événement.
- Bootcamps, Campus Tour, IS Santé, Commande ferme, Guichet international (pages française et anglaise).
- Foi et Prospérité : présentation, Dimanche, Vendredi et Sabbat du Contenu Local, liste publique des projets.
- Textes légaux : mentions légales, confidentialité, charte de confidentialité, conditions d'utilisation.

### 1.2 Téléchargements (catégorie A)

- **Ressources** : 46 documents PDF servis directement par le site (TDR des 12 guichets, manuels, guides, notes méthodologiques, chartes, politiques, recueils des cahiers des charges, formulaires Cash-Flow Direct).
- **Documents de référence vérifiables** : Note technique et Manifeste, avec leur numéro de vérification.

### 1.3 Formulaires (enregistrés et visibles par l'administration)

Chaque envoi est enregistré, et un **numéro de référence s'affiche à l'écran**. L'accusé de réception par courriel et l'alerte courriel à l'équipe ne partent pas : l'équipe voit la demande dans l'administration.

- **Catégorie A** :
  - contact ;
  - demande de présentation, diagnostic, rendez-vous investisseur, présentation du Programme, Campus Tour, ambassadeur, NMVF, partenariat, investisseurs Cash-Flow Direct ;
  - demande d'invitation à un événement de l'agenda ;
  - fiche Contributeur santé (engagement déclaré, sans paiement) ;
  - candidature partenaire ou sponsor ;
  - signalement d'une fiche guichet (`/signaler-une-fiche`) ;
  - doléances : dépôt, puis **code de suivi affiché à l'écran**, puis suivi public avec ce code (`/doleances/suivi`) ;
  - Foi et Prospérité : inscription d'un fidèle (code SMS affiché à l'écran, voir C) et inscription d'une communauté.
- **Pack Maturité 2027** : le lien de téléchargement s'affiche à l'écran **seulement si l'administration a déjà déposé le fichier**. Sinon, un message d'attente s'affiche. Vérifier avant de filmer.

### 1.4 Vérifications publiques

- **Catégorie A** :
  - vérification d'un document officiel par son code (`/verifier`), y compris une Attestation GCL délivrée à une MPME ;
  - vérification d'un document de référence (`/verification?ref=GCL-NT-2026-01`) ;
  - vérification d'un rapport TCO par son empreinte (`/tco/verification`).
- **Catégorie B** :
  - vérification d'une attestation LSO (`/lso/verifier`) : formulaire désactivé tant que l'index n'est pas publié, et aucune attestation GCL-LSO n'existe encore ;
  - vérification d'un classeur (`/verifier/classeur/...`) : module des classeurs fermé.

### 1.5 Pages fermées ou en attente (catégorie B)

| Page | État |
|---|---|
| `/index-lso` | Page d'attente « Premier index : 30 juin 2028 ». Ne pas présenter l'index comme consultable. |
| `/cash-flow-direct` | Page d'information. Le bouton « Soumettre une facture » est désactivé jusqu'au 31 décembre 2027. |
| `/sujets`, `/sujets/...`, `/campagnes-sujets/...` | Module Sujets fermé : page introuvable (404). |
| `/sante-mentale` | Page masquée (404) en attendant la décision du client. |
| `/consentement/...` | Registre de la propriété réelle fermé. |
| `/manifeste` (signature) | Voir C : la signature exige la confirmation par courriel. |

### 1.6 Connexion et création de compte

- **Catégorie A** : connexion, création de compte pour les profils listés au point 0, double authentification par application (TOTP).
- **Catégorie C** : vérification de l'adresse étudiante et « mot de passe oublié », qui passent par un courriel.

---

## 2. Espaces connectés

Chaque espace n'est ouvert qu'aux rôles indiqués. Le contrôle se fait sur le jeton signé à l'affichage, puis à nouveau dans chaque route de l'API. Sauf mention contraire, tous les espaces offrent aussi : « Mes documents » (dépôt de pièces, documents officiels en PDF), changement du mot de passe, notifications.

Le bouton **« Parler à quelqu'un »** est actif dans les espaces étudiant, KYU, chercheur, professeur, centre de recherche, MPME, fidèle, particulier et détenteur de technologie. Il affiche les coordonnées de la cellule d'écoute (WhatsApp, téléphone, courriel) et n'envoie rien.

### Étudiant (`/etudiant`)
Accès : compte étudiant dont le dossier KYU est validé (compte de démonstration conseillé, voir point 0).
- Consulter les problématiques (verrous) publiées.
- Créer, modifier et soumettre une candidature. La soumission exige qu'un encadreur et un centre de recherche actif aient accepté.
- Suivre son dossier de bourse, déposer ses livrables, échanger dans le fil du projet. Le suivi n'existe que si l'administration l'a ouvert.
- Calculer la viabilité avec le calculateur TCO étudiant et soumettre le dossier au Jury spécial.
- Remplir et soumettre sa fiche d'enregistrement.
- Voir ses recommandations, utiliser la messagerie et demander un rappel de l'équipe d'écoute.
- Consulter son binôme de co-recherche (créé par l'administration).
- Fermé : page Sujets, invitations de binôme MPME, carte « Mes classeurs ».

### Parcours KYU du demandeur (`/kyu`)
Accès : étudiant en cours d'inscription.
- Vérifier son téléphone par code (code affiché à l'écran, catégorie C).
- Activer l'application d'authentification.
- Saisir son identité et son université, téléverser ses pièces et la vidéo de présence.
- Soumettre le dossier, suivre son statut, faire un recours.
- Attention : impossible d'y entrer avec un compte neuf, faute de courriel de vérification (point 0).

### Revue KYU (`/kyu-revue`)
Accès : vérificateur et superviseur KYU, avec une clé de sécurité. Sur le serveur de test, l'empreinte du téléphone ou de l'ordinateur est acceptée.
- Enregistrer sa clé de sécurité.
- Prendre un dossier dans la file, remplir la grille, examiner les alertes, décider, confirmer l'université.
- Superviseur : contre-valider, réaffecter, révoquer, trancher les recours, gérer les exclusions, approuver les agents, consulter le tableau de bord.
- Un nouvel agent reçoit son lien de mot de passe par courriel (catégorie C) : utiliser les comptes de démonstration.

### Professeur et expert (`/professeur`)
Accès : professeur, expert. L'expert a moins de droits : la plupart des actions ci-dessous lui sont refusées.
- Accepter ou décliner une demande d'encadrement.
- Voir les candidats recommandés et déclarer sa disponibilité.
- Lire et commenter les dossiers TCO de ses étudiants.
- Donner son avis sur les livrables des boursiers encadrés.
- Fiche d'enregistrement, messagerie, écoute.
- Fermé : Sujets, classeurs.

### Chercheur (`/chercheur`)
Accès : chercheur (pas de KYU, pas d'encadreur obligatoire, centre de recherche obligatoire).
- Mêmes actions que l'étudiant : candidatures, problématiques, TCO, suivi et livrables, fiche, messagerie, co-recherche, écoute, profil.
- Fermé : Sujets, classeurs.

### Laboratoire ou centre de recherche (`/centre-recherche`)
Accès : responsable d'un centre. Un centre inscrit de lui-même reste « en attente » jusqu'à sa vérification par l'administration.
- Gérer la fiche du centre.
- Accepter ou décliner l'accueil d'un mémoire.
- Consulter les verrous publiés.
- Commenter les dossiers TCO rattachés et donner un avis sur les livrables.
- Fiche d'enregistrement, écoute.
- Fermé : Sujets, classeurs.

### Jury spécial TCO (`/jury`)
Accès : membre du Jury spécial.
- Lister les dossiers TCO soumis.
- Lire les versions et les comparaisons, commenter.
- Accepter un dossier ou demander une correction motivée.

### Jurys de l'Incubateur (`/espace-jury`)
Accès : tout compte désigné membre d'une session par le responsable des jurys.
- Accuser réception de la convocation, signer l'engagement de confidentialité, déclarer ses conflits d'intérêts.
- Noter les dossiers selon la grille et télécharger les pièces.
- Signer le procès-verbal et le télécharger.

### Suivi des mémoires (`/suivi-memoire`)
Accès : responsable du suivi des mémoires, administration. Double authentification obligatoire.
- Lister les projets, voir leurs indicateurs, consulter l'annuaire.
- Échanger dans le fil de chaque projet.
- Valider la conformité d'une tranche. Cela crée une demande de paiement dans le module financier, sans paiement réel.
- Examiner les messages signalés.
- Fermé : page Sujets et portefeuilles.

### Suivi des jurys (`/suivi-jurys`)
Accès : responsable des jurys, administration. Double authentification obligatoire.
- Créer, ouvrir ou annuler une session, composer ses membres et ses dossiers.
- Envoyer les convocations (dans la plateforme seulement).
- Enregistrer la délibération, préparer le procès-verbal, publier les décisions.
- Suivre la revue par un cabinet externe.
- Consulter le suivi-évaluation et produire un rapport d'activité.

### Comité technique (`/comite-technique`)
Accès : comité technique, administration.
- **Aucune action possible** : tout l'espace dépend du module Sujets, fermé (catégorie B).

### Entreprise (`/entreprise`)
Accès : entreprise.
- Créer et suivre ses problématiques (verrous), pièces jointes comprises.
- Utiliser le calculateur TCO donneur d'ordre : calcul, versions, export PDF et CSV, comparaison, soumission signée au Jury spécial.
- Lire et commenter les dossiers TCO qu'une MPME lui a partagés.
- Remplir sa fiche d'enregistrement.
- Suivre les projets qu'elle finance.
- Fermé : Sujets, propriété réelle.

### MPME (`/tableau-de-bord/pme`)
Accès : MPME.
- Remplir et soumettre son auto-évaluation, contester une évaluation.
- Utiliser le calculateur TCO MPME : versions, export PDF, partage à un donneur d'ordre, soumission au Jury spécial.
- Consulter les verrous publiés.
- Gérer « Mes documents » et recevoir son rapport de diagnostic.
- Fermé : Sujets, propriété réelle, dépôt Cash-Flow Direct (avant le 31 décembre 2027). La messagerie binôme sera vide sans le module Sujets.

### Donneur d'ordre (`/tableau-de-bord/donneur-ordre`)
Accès : donneur d'ordre.
- Publier des problématiques.
- Remplir les évaluations de son entité (bénéficiaires, responsabilité sociale) et les soumettre.
- Consulter ses projets de décision LSO, télécharger le PDF, déposer ses observations pendant les 30 jours de contradiction.
- Traiter ses doléances.
- Utiliser le calculateur TCO donneur d'ordre et lire les TCO partagés par les MPME.
- Suivre les projets financés.
- Fermé : Sujets, propriété réelle.

### Régulateur (`/tableau-de-bord/regulateur`)
Accès : régulateur, comité LSO.
- Lire le tableau de bord des entités et de leurs évaluations.
- Valider ou réviser une évaluation, trancher une contestation, déclencher un audit.
- Inviter un auditeur ou révoquer l'invitation (notification dans la plateforme).
- Traiter toutes les doléances.
- Lire les décisions (lecture seule).

### Auditeur (`/tableau-de-bord/auditeur`)
Accès : auditeur invité par un régulateur.
- Voir ses invitations et consulter les entités pendant sa mission.
- Rendre un avis d'audit.

### Brigade de collecte (`/tableau-de-bord/brigade`)
Accès : enquêteur de terrain.
- Consulter, en lecture seule, les campagnes qui lui sont affectées et leur avancement.
- La saisie se fait dans l'application mobile hors ligne, pas sur le site.

### Comité LSO (`/comite-lso`)
Accès : comité d'évaluation LSO. Double authentification obligatoire.
- Lister et compléter les dossiers LSO.
- Notifier le projet de décision, ce qui ouvre 30 jours de contradiction.
- Enregistrer puis valider la décision motivée, revenir à l'étape précédente.
- **Aucune attestation GCL-LSO ne peut être délivrée** : la publication exige l'index ouvert, ce qui est impossible avant le 30 juin 2028 (catégorie B).

### Investisseur (`/investisseur`)
Accès : investisseur.
- Consulter les problématiques publiques et les documents du Programme. L'espace est en lecture seule.

### Partenaire (`/partenaire`)
Accès : partenaire, administration.
- Lire les indicateurs globaux du Programme.
- Consulter la transparence des fonds de son organisation, l'exporter, accepter ou refuser une réaffectation. Il faut que le compte soit rattaché à son organisation par la coordination.
- Attention : les chiffres financiers viennent d'un connecteur comptable de démonstration (données « EXEMPLE »).
- Fermé : « Sujets associés ».

### Institution et acheteur public (`/institution`)
Accès : institution ou acheteur public. Compte ouvert uniquement sur invitation de l'administration, et l'invitation part par courriel (catégorie C) : utiliser un compte de démonstration.
- Déposer et suivre des verrous.
- Lire ses indicateurs.
- Remplir sa fiche d'enregistrement et gérer « Mes documents ».
- Calculateur TCO donneur d'ordre : acheteur public seulement.
- Fermé : Sujets, y compris les sujets « à valider ».

### Détenteur de technologie (`/detenteur`)
Accès : détenteur de technologie.
- Compléter son profil, accepter l'accord de confidentialité.
- Déclarer une technologie, joindre des pièces, renseigner la licence et la soumettre.
- Voir les verrous compatibles et son binôme de co-recherche.
- Utiliser le calculateur TCO donneur d'ordre.
- Lire le rapport d'appariement produit par l'administration.

### Suivi des MPME (`/suivi-pme`)
Accès : responsable du suivi des MPME, administration. Double authentification obligatoire.
- Lister les parcours MPME, les indicateurs et les alertes.
- Clôturer les étapes sur pièces, ce qui place le rapport de diagnostic dans « Mes documents » de la MPME.
- Gérer le plan, les actions, les formations, les suivis annuels, les contrats et les emplois.
- Préparer et soumettre un dossier d'Attestation GCL.
- L'administration décide. Si elle accorde l'attestation, un document officiel « Attestation GCL » valable 2 ans est créé, avec PDF et vérification publique. **Cette chaîne fonctionne réellement.**

### Registre de la propriété réelle (`/registre`)
Accès : agents, responsable et comité de recours du Registre.
- **Espace entièrement fermé** (catégorie B), en attente du règlement GCL-RPR-2026-01 et de l'avis juridique.

### Finances (`/finances`)
Accès : responsable financier. Rôle attribué par l'administration, double authentification obligatoire.
- Engager une dépense et joindre les pièces.
- Enregistrer un paiement ou le contre-passer. C'est une saisie : aucun argent ne bouge.
- Saisir une recette, importer un relevé bancaire ou mobile money (fichier CSV ou Excel), affecter les lignes à une convention.
- Lancer la synchronisation comptable, importer et exporter la comptabilité. **Les données comptables synchronisées sont fictives** (connecteur de démonstration, marqué « EXEMPLE »).

### Chef de projet (`/chef-projet`)
Accès : chef de projet affecté à un projet par la coordination.
- Voir le tableau de bord de son projet.
- Engager une dépense de son projet et joindre les pièces.

### Validation des dépenses (`/validation-depenses`)
Accès : valideur des dépenses.
- Voir la file des dépenses à valider.
- Valider ou rejeter une dépense, avec une déclaration de conflit d'intérêts. Une dépense qu'on a soi-même engagée ne peut pas être validée.
- Consulter toutes les dépenses et l'exécution budgétaire.

### Coordination (`/coordination`)
Accès : coordination générale.
- Donner la validation finale au-delà du seuil de double signature.
- Modifier une convention, enregistrer une réaffectation, définir le routage des paiements.
- Gérer les accès : chefs de projet, auditeurs (accès limité dans le temps), comptes partenaires.
- Lire le journal d'audit et vérifier son intégrité, lancer le rapport de concordance.
- Voir les statistiques anonymes de l'écoute.

### Audit financier (`/audit-financier`)
Accès : auditeur financier, pendant la période ouverte par la coordination.
- Consulter dépenses, pièces et paiements, en lecture seule.
- Lire le journal d'audit et vérifier sa chaîne d'empreintes.
- Consulter la concordance.

### Économiste en chef (`/economiste-en-chef`)
Accès : économiste en chef, administration. Double authentification obligatoire.
- Consulter et télécharger les documents du modèle économique interne (seule action de l'espace).

### Foi et Prospérité : espace du fidèle (`/foi-et-prosperite/espace`)
Accès : fidèle inscrit (inscription publique avec code SMS affiché à l'écran), ou particulier.
- Voir son tableau de bord.
- Créer un projet, joindre des pièces, vérifier le code de son église et déposer le projet.
- Échanger des messages avec l'équipe GCL.
- Changer de communauté.
- Rédiger un plan d'affaires avec l'assistant (questionnaire, brouillon, PDF). La reformulation automatique est désactivée (catégorie B).

### Foi et Prospérité : espace de la communauté (`/foi-et-prosperite/communaute`)
Accès : responsables d'une église inscrite, après activation par GCL.
- Décider des demandes d'adhésion, retirer un adhérent, renouveler le code de l'église.
- Établir et signer un procès-verbal de comptage.
- Enregistrer les dons (saisie ou import CSV) et les présences.
- Signer une tranche à deux signatures (pasteur et trésorier) et la marquer « versée ». Seul le statut change.
- Gérer les rôles et les ambassadeurs, accepter la charte, produire les rapports trimestriels.

### Foi et Prospérité : équipe GCL (`/foi-et-prosperite/gcl`)
Accès : responsable GCL du module, valideur religieux, administration. Double authentification obligatoire.
- Activer ou suspendre une église.
- Suivre les projets : avis, statut, mentor, maturité, emplois, attestation d'un jalon.
- Vérifier l'identité des fidèles, traiter les signalements et les retraits.
- Planifier le calendrier, gérer le kit de ressources, régler les paramètres, saisir les sondages du Prix.

### Foi et Prospérité : jury du Prix (`/foi-et-prosperite/jury`)
Accès : jury du Prix, responsable GCL, administration.
- Consulter le classement du Prix (lecture seule).

### Parrain (`/parrain`)
Accès : membre du Collège des parrains. Invitation par courriel (catégorie C) : utiliser un compte de démonstration.
- Signer l'acte d'acceptation, rendre compte de son engagement, déclarer ses intérêts.
- Déposer une note de frais avec justificatif (l'administration décide, aucun remboursement par la plateforme).
- Consulter et télécharger les réunions et documents du Collège.
- Lire le bilan annuel anonymisé des signalements.

### Particulier (`/particulier`)
Accès : particulier (inscription libre).
- Remplir sa fiche.
- Proposer une idée (orientée ensuite par l'administration) ou une offre de mentorat.
- Demander une autorisation pour un mineur.
- Consulter ses engagements de contribution (sans paiement).
- S'inscrire pour être informé de l'ouverture de Cash-Flow Direct.
- Déposer des pièces, accéder à l'espace fidèle, faire un signalement.

### Écoute (`/ecoute`)
Accès : équipe d'écoute. Double authentification obligatoire.
- Traiter les demandes de rappel venues des espaces : statut, attribution, thème.
- Consigner les rappels, les notes et les orientations.
- Gérer l'annuaire d'orientation.
- Créer des ateliers, pointer les présences, clore un atelier, voir les statistiques.
- Le contact avec la personne se fait par téléphone, hors plateforme.

### Cellule éthique (`/cellule-ethique`) et Cellule anticorruption (`/cellule-anticorruption`)
Accès : membres de chaque cellule, cloisonnés, double authentification obligatoire.
- Consulter le registre des signalements de sa catégorie (harcèlement ou corruption). Chaque consultation est journalisée.
- Accuser réception, changer le statut, clore avec une réponse motivée.
- Recevoir une notification dans la plateforme à chaque nouveau signalement. Le déclarant suit son dossier avec son code.

### Administration (`/admin`)
Accès : administration.
- **Comptes** :
  - rechercher les utilisateurs, changer le statut d'un compte, ajouter un rôle ;
  - consulter le journal d'audit.
- **Contenus** : actualités, événements de l'agenda, demandes d'invitation, bibliothèque, guichets et leurs ressources, Pack Maturité.
- **Manifeste** : validation des signatures. Impossible en pratique, faute de signatures confirmées par courriel.
- **Demandes reçues** : messages de contact et leur routage, formulaires (avec export), abonnements (liste et export seulement : aucun envoi de lettre d'information n'existe), contributeurs santé, partenaires et sponsors.
- **Programme** : candidatures, problématiques, suivis des bourses, paramètres et taux de change TCO, technologies et appariements, co-recherche, centres de recherche, documents officiels (délivrance et révocation), pièces déposées, fiches d'enregistrement, parrains, particuliers.
- **Moteur d'arbitrage** :
  - versions des grilles et seuils ;
  - campagnes de collecte ;
  - index LSO : seule la **répétition** de l'activation est possible avant le 30 juin 2028.
- **KYU** : paramètres, divisions, universités, agents, tableau de bord.
- **Fermé** : pages Sujets (8 pages) et Classeurs.
- **Ce qui ne marche pas** :
  - la création directe d'un compte n'existe pas ;
  - les invitations d'institution et la création d'un agent KYU passent par un lien envoyé par courriel, qui n'est pas affiché à l'écran.

---

## 3. Classement

### A. En service et utilisable aujourd'hui sur la plateforme de test

- Site public d'information, guichets, verrous publiés, actualités, agenda, téléchargement des 46 documents PDF.
- Formulaires publics avec numéro de référence à l'écran, doléances avec code de suivi.
- Vérification publique d'un document officiel, d'une Attestation GCL, d'un document de référence, d'un rapport TCO.
- Connexion, double authentification, création de compte pour les profils non étudiants.
- Calculateurs TCO (MPME, donneur d'ordre, étudiant), versions, export PDF, partage, soumission et décision du Jury spécial.
- Candidatures étudiant et chercheur, encadrement, accueil par un centre, suivi des bourses et livrables.
- Revue KYU par les agents (avec clé de sécurité).
- Moteur d'arbitrage : auto-évaluation MPME, évaluations du donneur d'ordre, décisions du régulateur, audit, contestations, doléances.
- Comité LSO : instruction des dossiers jusqu'à la décision motivée, sans publication.
- Parcours MPME de l'Incubateur et **délivrance de l'Attestation GCL**.
- Jurys de l'Incubateur : sessions, notation, procès-verbal signé.
- Détenteurs de technologie, co-recherche, appariements.
- Finances : engagement, validation à plusieurs niveaux, saisie des paiements, journal d'audit vérifiable, transparence partenaire. La comptabilité synchronisée est fictive (voir « À ne pas montrer »).
- Foi et Prospérité : fidèles, communautés, projets, procès-verbaux, dons saisis, Prix, transparence publique.
- Parrains, particuliers, écoute, cellules éthique et anticorruption, signalements.
- Messagerie interne et notifications dans la plateforme.

### B. Développé mais fermé ou en attente : ne pas montrer comme disponible

| Fonction | Raison |
|---|---|
| Module Sujets : catalogue public, campagnes, candidatures aux sujets, comité technique, pages Sujets des espaces et de l'administration | Fermé (`SUJETS_ENABLED=false`) tant que la recette n'est pas faite. Toutes les routes répondent 404. |
| Registre de la propriété réelle (espace `/registre`, pages « propriété réelle » des MPME et donneurs d'ordre, consentements) | Fermé (`OWNERSHIP_REGISTRY_ENABLED=false`) en attendant le règlement GCL-RPR-2026-01 et l'avis juridique. |
| Contrôle des classeurs (« Mes classeurs », vérification d'un classeur) | Fermé (`CLASSEURS_ENABLED` faux) tant que la recette n'est pas faite. |
| Index LSO public, publication des décisions, numéros et attestations GCL-LSO, vérification d'une attestation LSO | Date fixée dans le code : pas avant le 30 juin 2028, puis activation à double validation par deux comptes de la coordination. Seule une répétition est possible. |
| Dépôt d'une facture Cash-Flow Direct | Fermé jusqu'au 31 décembre 2027 (bouton désactivé, dépôt refusé). |
| Page publique « Santé mentale et bien-être » | Masquée en attendant la décision du client sur les conseillers spirituels. Le bouton « Parler à quelqu'un » reste actif. |
| Reformulation automatique de l'assistant plan d'affaires | Aucun service choisi : désactivée. |
| Saisie de collecte sur le terrain | Se fait par l'application mobile, pas par le site. Le site montre seulement l'avancement. |

### C. Dépend d'un service externe non branché : peut être montré à l'écran, mais ne fonctionne pas encore réellement

| Fonction | Service manquant | Effet sur la plateforme de test |
|---|---|---|
| Vérification de l'adresse à l'inscription, « mot de passe oublié » | Courriel | Le lien n'arrive pas. Un étudiant neuf ne peut pas se connecter. |
| Accusés de réception des formulaires, alertes à l'équipe, convocations, notifications par courriel | Courriel | Rien n'est reçu. La notification dans la plateforme fonctionne. |
| Signature du Manifeste | Courriel | La signature reste « en attente de confirmation » et ne peut être ni validée ni publiée. |
| Inscription à la lettre d'information et alerte « index LSO » | Courriel | L'inscription n'est jamais confirmée. Aucun envoi de lettre n'existe. |
| Invitations : institutions, parrains, encadreurs ou centres sans compte, agents KYU | Courriel | Le lien d'inscription n'est pas reçu ni affiché. |
| Lien de téléchargement de l'attestation Contributeur santé, demandes de pièces | Courriel | Le lien n'est pas reçu. |
| Codes à usage unique (téléphone KYU, inscription d'un fidèle) | SMS | Le code s'affiche à l'écran avec la mention « démonstration ». |
| Sondage des ménages par USSD (`*404#`) | Agrégateur USSD | Seul un simulateur technique existe, sans écran. |
| Paiements, versements, tranches, remboursements | Paiement | Aucun paiement en ligne n'existe. Ce sont des saisies d'opérations faites ailleurs. |
| Synchronisation avec le logiciel comptable | Connecteur comptable | Données fictives marquées « EXEMPLE ». |
| Analyse antivirus des pièces | Antivirus | Les pièces sont acceptées avec la mention « non analysé ». |

---

## 4. À ne pas montrer dans la vidéo

- **Données de démonstration** : comptes en `@gcl.demo.cd`, `@kyu.demo.cd`, `@recherche.demo.cd`, etc., avec les entités, évaluations, décisions, dépenses, suivis, jurys, églises et projets qui vont avec. Si on les filme, masquer les noms ou prévenir qu'il s'agit d'exemples.
- **Bouton « Charger l'exemple » des calculateurs TCO** : raisons sociales et chiffres fictifs, servis uniquement sur le serveur de démonstration. Saisir des chiffres neutres à la main.
- **Mode démonstration KYU et Foi et Prospérité** : bandeau « Aucun SMS n'est envoyé sur ce serveur de démonstration. Code : … ». Ne pas le filmer : en production, le code arrive par SMS.
- **Clé de sécurité** : sur le serveur de test, l'empreinte du téléphone ou de l'ordinateur remplace la clé physique exigée en production.
- **Comptabilité et transparence financière** : chiffres « EXEMPLE » du connecteur de démonstration.
- **Modules fermés** (catégorie B) : Sujets, comité technique, registre de la propriété réelle, classeurs, index LSO publié, attestations GCL-LSO, dépôt Cash-Flow Direct, page Santé mentale.
- **Parcours qui s'arrêtent faute de courriel** (catégorie C) : inscription étudiante en direct, mot de passe oublié, signature du Manifeste, lettre d'information.
- **Pièces « non analysé »** : mention visible faute d'antivirus.

---

## Points non vérifiés sur le serveur lui-même

Ce document repose sur le code et la configuration de mise en ligne, pas sur une visite du serveur. À contrôler avant le tournage :

1. Les données de démonstration sont bien chargées. La mise en ligne ne les charge qu'avec l'option `--seed`.
2. Le Pack Maturité 2027 a été déposé par l'administration. Sinon, le formulaire affiche un message d'attente.
3. Les services de tâches (Celery) tournent. Ils sont prévus par la mise en ligne, et les notifications dans la plateforme en dépendent.
