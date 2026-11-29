# 10. Tableaux de bord : messages de bienvenue, « Mes documents » et outils

Mise en œuvre de la Partie C (et des modèles de la Partie D) du dossier des contenus v1.8
(`docs/contenus/00_Dossier_Complet_Developpeur_v1.8.pdf`, p. 85 à 107).

## 10.1 Espaces concernés

Le dossier décrit six tableaux de bord ; deux d'entre eux sont servis par deux espaces de la
plateforme (`backend/dashboards/spaces.py`).

| Tableau de bord du dossier | Espace (`space`) | Adresse | Rôles | Profil de pièces |
|---|---|---|---|---|
| Étudiants et chercheurs indépendants | `etudiant`, `chercheur` | `/etudiant`, `/chercheur` | STUDENT, RESEARCHER | `candidat` |
| MPME et start-up (dossier v7.5) | `pme` | `/tableau-de-bord/pme` | SME | `pme` |
| Entreprises donneuses d'ordre | `donneur-ordre`, `entreprise` | `/tableau-de-bord/donneur-ordre`, `/entreprise` | PRINCIPAL, COMPANY | `donneur-ordre` |
| Encadreurs scientifiques | `professeur` | `/professeur` | PROFESSOR, EXPERT | `encadreur` |
| Laboratoires et centres de recherche | `centre-recherche` | `/centre-recherche` | RESEARCH_CENTER | `laboratoire` |
| Détenteurs de technologies et de brevets | `detenteur` | `/detenteur` | TECH_HOLDER | `detenteur` |

Chaque route `/api/v1/tableau-de-bord/{espace}/…` vérifie que l'appelant détient l'un des rôles de l'espace (403 sinon).

## 10.2 Messages de bienvenue

- Textes du dossier repris à l'identique dans `backend/dashboards/welcome.py` (`FIRST_LOGIN`) ; les accolades sont remplies par
  le serveur : {Prénom} (premier mot du nom), {Nom de l'entreprise} (profil entreprise, sinon entité évaluée), Professeur {Nom}
  (nom sans le prénom ni « Pr », « Dr »…), {Nom du laboratoire} (centre dont l'utilisateur est membre), {Nom} du détenteur
  (organisation de sa fiche, sinon son nom).
- Le message de première connexion n'est affiché qu'une fois par utilisateur et par espace : `WelcomeState` (table
  `dashboard_welcome_states`) est créé par `POST /tableau-de-bord/{espace}/accueil/vu`, que le composant `WelcomePanel`
  (`src/components/dashboard/welcome-panel.tsx`) appelle à l'affichage. Le lien « Revoir le message de bienvenue » le rouvre.
- Le message des connexions suivantes est calculé par un moteur de règles propre à chaque espace (`rules_candidat`,
  `rules_pme`, `rules_donneur_ordre`, `rules_encadreur`, `rules_laboratoire`, `rules_detenteur`), qui renvoie l'étape
  actuelle, l'action attendue et le lien vers la page où l'accomplir, à partir de l'état réel : complétude du profil, pièce à
  corriger, candidature et accords d'encadrement, plan de recherche déposé, fiche de viabilité et décision du Jury Spécial,
  diagnostic IVP-MPME (classe et score), verrous récents du secteur, propositions reçues sur un verrou, argumentaires TCO
  partagés, évaluation du plan de conformité (PCL), demandes d'encadrement ou d'accueil en attente, étudiants suivis,
  projets accueillis, complétude de la fiche du laboratoire (dont la liste des équipements), accord de confidentialité,
  fiche technologie et appariements publiés. Depuis le 21 octobre 2026, le suivi des boursiers complète ces règles
  (`followup/welcome.py`, §12.8) : étape du projet du boursier et prochain livrable à déposer, livrables à évaluer pour
  l'encadreur et le laboratoire.
- Boutons : « Déposer un verrou » mène à la nouvelle problématique ; « Évaluer ma conformité » à l'évaluation PCL
  (`/tableau-de-bord/donneur-ordre/evaluations`, affiché seulement avec le rôle PRINCIPAL) ; « Lancer mon diagnostic » à
  l'évaluation IVP-MPME ; « Compléter ma fiche » (MPME) à la fiche de l'entreprise de la vue d'ensemble (`#fiche-entreprise`).

## 10.3 Espace « Mes documents »

`GET /tableau-de-bord/{espace}/documents` renvoie les trois rubriques ; la page `…/documents` de chaque espace les affiche
(`src/components/dashboard/my-documents-page.tsx`). Le catalogue est dans `backend/dashboards/catalog.py`.

### À consulter

- **Bibliothèque du Programme** (`LibraryDocument`, table `library_documents`) : fichier téléversé par `POST /documents`
  (type réel, neutralisation, chiffrement, antivirus), version, espaces destinataires, publication. Une ligne du catalogue
  sans fiche publiée s'affiche « Bientôt disponible » (aucun lien mort). Administration : `/admin/bibliotheque`
  (`document:library-manage`). Téléchargement : `GET /bibliotheque/{id}/fichier`, réservé aux espaces concernés.
- **Outils intégrés** : liens vers le calculateur de viabilité, l'argumentaire TCO, le calculateur TCO, la grille IVP-MPME.
- **Modèles Word D1 et D2** (Partie D) : `backend/documents/templates_officiels/`, servis par `GET /modeles/D1` (étudiants,
  chercheurs, encadreurs) et `GET /modeles/D2` (laboratoires). Ils sont extraits du `.docx` du dossier par
  `python manage.py generate_document_templates` (`documents/templates_builder.py`) : styles, tableaux, numérotation,
  consignes en gris, en-tête et pied de page sont conservés ; le bandeau bleu interne et la ligne cuivre « MODÈLE D1 À
  TÉLÉCHARGER » sont retirés. Le corps est découpé élément par élément sans réécrire le XML (les préfixes d'espaces de noms
  nécessaires à Word sont préservés) ; la génération est déterministe et un test vérifie que les fichiers publiés sont à jour.

Documents « Bientôt disponible » tant que la direction ne les a pas fournis : guide « Les marchés qui vous attendent »,
Guide de l'étudiant-chercheur, Manuel de méthodologie du mémoire-projet d'entreprise, Dossier des 12 guichets sectoriels,
Manuel MPME, Pack Maturité 2027, Offre de services conformité contenu local, note méthodologique des calculateurs TCO,
Présentation de la co-incubation, Grille d'évaluation du Jury Spécial, Modèle d'accord de confidentialité.

### À déposer

- Pièces par profil, libellés du dossier (`PIECES`) ; statut « À déposer », « En vérification », « Validée » ou « À corriger »
  avec le motif. Formats : PDF pour les pièces administratives (10 Mo), PDF ou Word pour les travaux (20 Mo), affichés à côté du
  bouton de dépôt. Dépôt en deux temps : `POST /documents`, puis `POST /tableau-de-bord/{espace}/pieces/{code}`
  (`PieceSubmission`, table `dashboard_piece_submissions` ; un nouveau dépôt remplace le précédent non examiné).
- Pièces déjà recueillies ailleurs : la pièce d'identité d'un étudiant au KYU validé s'affiche « Fournie lors de la
  vérification KYU » (aucune pièce KYU n'est exposée) ; l'accord de l'encadreur donné sur la plateforme ; l'accord de
  confidentialité signé en ligne, la fiche et les pièces de la technologie du détenteur. L'accord de confidentialité du
  détenteur doit précéder tout autre dépôt.
- Examen : `/admin/documents-deposes` (`document:review-pieces`), pour valider ou demander une correction motivée ; le déposant
  est notifié. L'encadreur et le centre d'accueil lisent les travaux (plan de recherche, rapports, mémoire, livrable) des
  étudiants qu'ils suivent (« Travaux de vos étudiants », `GET /tableau-de-bord/{espace}/travaux/{id}/fichier`).

![Figure : Espace « Mes documents » de la MPME de démonstration : à consulter, à déposer (pièce validée, pièce à corriger avec motif) et documents officiels](images/pme-mes-documents.png)

### Mes documents officiels

- `OfficialDocument` (table `official_documents`) : numéro `GCL-<préfixe>-<année>-<séquence>` (ATT, ACR, CONV, DEC, RAP,
  TCO, PROP ; compteur `official_document_counters` sous verrou), code de vérification `XXXX-XXXX-XXXX`, titulaire,
  objet, date de délivrance, validité, empreinte des données scellées. **Ajout seul** imposé par la base (migration
  `documents/0003`) ; la révocation est une ligne distincte, elle aussi en ajout seul (`official_document_revocations`).
- PDF régénéré à la demande depuis l'enregistrement figé (`documents/official_pdf.py`) : QR code vers `/verifier/<code>` ;
  un rapport TCO est suivi du rapport complet de la version acceptée.
- Délivrance automatique : accusé de réception à la soumission d'une candidature (`applications.services.submit_application`,
  après validation de la transaction) ; rapport TCO quand le Jury Spécial accepte un dossier (`tco.services.decide`). Les deux
  sont idempotents et ne font jamais échouer l'action qui les déclenche. Le suivi des boursiers (chapitre 12) délivre la
  convention tripartite signée (pièce jointe téléversée, à la signature), l'« Attestation de validation de livrable »
  (`ATTESTATION_LIVRABLE`, à chaque livrable validé) et l'« Attestation de fin de parcours » (`ATTESTATION_FIN_PARCOURS`,
  à la clôture) ; aucun de ces documents vérifiables publiquement ne mentionne de montant.
- Délivrance manuelle et révocation motivée : `/admin/documents-officiels` (`official-document:issue`) ; documents concernés : convention tripartite,
  décision du Jury Spécial, Attestation GCL (2 ans par défaut), attestations de participation, d'encadrement, de laboratoire
  partenaire, etc., avec pièce signée jointe facultative.
- Vérification publique : `/verifier` et `/verifier/<code>` (sans connexion) ; l'API `GET /verification/{code}` (30 req/min/IP)
  n'expose que le titulaire, l'objet, la date de délivrance, la validité et le statut (valide, expirée, révoquée).

![Figure : Page publique /verifier/<code> : document authentique révoqué (attestation de démonstration)](images/verifier-revoque.png)

## 10.4 Outils intégrés

La section « Outils » de chaque vue d'ensemble (`src/components/dashboard/tools-panel.tsx`) reprend le tableau « Quel outil
dans quel tableau de bord ». Les règles propres aux calculateurs (mention obligatoire, exemples de démonstration,
pré-remplissage, duplication, comparaison, partage, rapport rangé dans « Mes documents ») sont décrites dans
[`docs/tco/moteur-tco.md`](../tco/moteur-tco.md), § 10 bis.

## 10.5 Données de démonstration

`backend/core/demo/dashboards_seed.py` (appelé par `seed_demo`) : pièces de la MPME de démonstration (validée, à corriger) et
plan de recherche du chercheur, Attestation GCL, attestation de participation et une attestation révoquée, argumentaire TCO de la
MPME partagé avec Nzuri Cuivre. `--reset-demo` supprime pièces, états de bienvenue et partages ; les documents officiels sont
conservés (ajout seul).

## 10.6 Dossier v3.1 (pack développeur) : ce qui change

Comparaison du texte de la Partie C v3.1 (`docs/contenus/dossier-v3.1.txt`) avec la v1.8 : les messages de bienvenue,
les listes « Mes documents », les règles communes, le tableau « Quel outil dans quel tableau de bord » et les modèles
D1/D2 sont **identiques mot pour mot** (seule la mise en page change). Sont nouveaux :

- **Messages de présentation des sept profils** (`backend/dashboards/presentation.py`, textes à l'identique, vérifiés
  contre le dossier par `dashboards/tests/test_v31.py`) : étudiants et chercheurs, MPME, professeurs, laboratoires,
  entreprises, partenaires, institutions (aucun pour les détenteurs). `GET /tableau-de-bord/{espace}/accueil` renvoie
  `presentation` ; `WelcomePanel` l'affiche à la première connexion au-dessus du message de bienvenue (titre de niveau 3),
  puis par le lien « À propos de mon espace ». Partenaires et institutions n'ont ni message de bienvenue ni message court
  (`welcome` et `short` nuls) : seul le lien « À propos de mon espace » subsiste. Espace `partenaire` (rôle PARTNER) :
  l'espace /partenaire monte `<WelcomePanel space="partenaire" />`.
- **Profil « Institutions »** (rôle INSTITUTION, espace `/institution`, profil d'organisation `CompanyProfile`) :
  **comptes ouverts uniquement par l'administration, sur invitation** (décision de la direction du 25 octobre 2026,
  `docs/contenus/decisions-v3.1.md`) ; aucune inscription libre ; INSTITUTION ne figure plus dans
  `SELF_REGISTRABLE_ROLES` (`POST /auth/register` avec `role: INSTITUTION` → 400) et `/inscription?profil=institution`
  affiche un avis renvoyant vers `/contact?objet=autre`. Page `/admin/institutions` (permission `institution:invite`,
  ADMIN seulement) : formulaire (nom de l'institution, nom et fonction du contact, e-mail), invitations avec leur statut
  (en attente, acceptée, expirée, révoquée) et actions « Renvoyer » (nouveau lien de 30 jours, l'ancien cesse de
  fonctionner) et « Révoquer », comptes « Institutions » existants (lien vers `/admin/utilisateurs?search=…`). Routes
  `GET/POST /admin/institutions/invitations`, `POST /admin/institutions/invitations/{id}/renvoyer`,
  `POST /admin/institutions/invitations/{id}/revoquer`, `GET /admin/institutions/comptes`. L'invitation réutilise
  `research.PlatformInvitation` (type `INSTITUTION`, champs `organization_name` et `contact_title`, migration
  `research/0002`) : la personne de contact s'inscrit par `/inscription?invitation=…` (rôle imposé, institution
  pré-remplie et corrigeable, consentement obligatoire, compte actif et adresse vérifiée d'emblée) ; si l'adresse a
  déjà un compte, elle se connecte puis accepte l'invitation (`POST /invitations/{token}/accepter`), ou l'invitation est
  rattachée à la confirmation de son adresse : le rôle INSTITUTION lui est ajouté et un profil d'organisation au nom de
  l'institution créé s'il n'en a pas. Journal d'audit : `institution.invite`, `institution.invite_resend`,
  `institution.invite_revoke`, `invitation.accept`, `user.role_granted_by_invitation`,
  `institution.profile_create_by_invitation`. Dépôt et suivi de ses verrous avec les
  composants des entreprises (`variant="institution"`), champ `Problem.is_public_institution` (migration
  `problems/0004`, forcé à vrai pour une institution, case cochable par une entreprise publique, masqué du public sur un
  verrou anonyme). Pour le reste, données agrégées seulement : `GET /tableau-de-bord/institution/indicateurs`
  (`dashboards/institution.py`, permission `institution:read-aggregates`) : suivi de ses verrous en nombres
  (propositions, projets en cours, solutions validées) et indicateurs nationaux par guichet, province et université
  (projets de recherche, MPME accompagnées et classe IVP-MPME, emplois, verrous), guichet sensible exclu, **cases de 1 ou 2
  éléments masquées** (« < 3 »). Contrats de sous-traitance : non enregistrés par la plateforme (indicateur nul).
  « Mes documents » de l'institution : pièces du donneur d'ordre utiles au dépôt de verrous, rapports d'activité
  (bientôt disponibles), lien vers les indicateurs.
- **Fichiers fournis** : `documents/library_files.py` copie dans `backend/documents/bibliotheque/`
  (`manage.py prepare_library_files`) la note méthodologique TCO 2026.10 (telle quelle) et les deux classeurs **vidés
  de leur exemple de démonstration** (raisons sociales et numéros fictifs, notes, constats ; formules, barèmes et listes de
  notes admises conservés). `manage.py load_library_documents` les publie dans la bibliothèque (idempotent, lancé par
  `seed_demo` et par `infra/vps-mono/release.sh` ; une fiche créée à la main par l'administration n'est jamais remplacée).
  Liens stables : `GET /bibliotheque/code/{code}/fichier` (`classeur-ivp-pme` : MPME, `classeur-pcl` : donneurs d'ordre,
  `note-methodologique-tco` : donneurs d'ordre), repris dans la section « Outils ». Le type Excel n'est pas accepté par
  le téléversement général : pour remplacer un classeur, mettre à jour le fichier puis relancer la commande.
- **Modèles D1/D2** : générés désormais depuis les fichiers Word fournis (`pack-v3.1/Modeles_a_telecharger/`), dont seule
  la ligne interne « MODÈLE D… À TÉLÉCHARGER SUR LA PLATEFORME » est retirée (`generate_document_templates`).
- Compte de démonstration : `institution@ministere.demo.cd` (mot de passe de démonstration), un verrou publié
  « institution publique » (`core/demo/dashboards_v31_seed.py`, créé directement par le seed, sans invitation).

![Figure : Indicateurs nationaux de l'espace institution : données agrégées, cases de moins de 3 éléments masquées (« < 3 »)](images/institution-indicateurs.png)

## 10.7 Dossier v7.5 (30 octobre 2026) : ce qui change

Le dossier v7.5 (`docs/contenus/dossier-v7.5.txt`, Partie C p. 131 à 217) fait foi. « PME » devient « MPME » dans tous les
textes des tableaux de bord (sauf citations de lois, codes et noms de fichiers : `FE-GCL-PME-2026`, rôle `SME`, espace `pme`) ;
le tableau de bord est intitulé « MPME et start-up » (`spaces.py`, `roleLabel`, en-tête de la vue d'ensemble).

### Messages de présentation et de bienvenue

- `presentation.py` : neuf profils, textes v7.5 à l'identique (obligation de résultats, cellule d'écoute, puces « Vos outils »,
  « Écoute et soutien », Label et Cash-Flow Direct, texte des institutions), plus **Particuliers** et **Parrains**.
- `welcome.py` (`FIRST_LOGIN`) : textes v7.5 (paragraphes obligation de résultats, coordonnées de la cellule d'écoute, lues dans `core/cellule_ecoute.py` depuis le 13 novembre 2026 : WhatsApp 0999 900 057 et ecoute@,
  « Dans la rubrique « Vos outils » … », trois guides pour les étudiants, start-up pour les MPME), plus Particuliers et Parrains.
  Le moteur de règles des connexions suivantes et le lien « Revoir le message de bienvenue » sont inchangés ; ses libellés
  passent à « IVP-MPME » / « MPME ». Particuliers et parrains : information prioritaire tirée de « Mes documents » (reçu de don
  des 30 derniers jours, pièce à corriger, première pièce obligatoire à déposer), `rules_documents_only`.
- Accolades : `presentation.fill` laisse une accolade inconnue telle quelle (jamais d'erreur) ; `{Titre} {Nom}` du parrain =
  nom enregistré par l'équipe (`titre_nom`).
- **Particuliers / Parrains** : textes, pièces, documents et outils prêts sous les profils `particulier` et `parrain` ; ils
  s'affichent dès que l'espace est déclaré dans `spaces.py` (rôles `PARTICULIER`, `PARRAIN` créés par un autre lot ; exemple
  dans la docstring de `spaces.py`).
- Vérification mot pour mot contre le dossier : `dashboards/tests/test_v75.py` (texte normalisé, césures de fin de ligne
  recollées ; cartes « Vos outils » relues colonne par colonne).

### « Mes documents »

- Listes v7.5 par profil dans `catalog.py` (`CONSULT`, `PIECES`, `OFFICIAL_KINDS`), dont MPME (Manuel d'audit, déclaration au
  Registre DBE-GCL, Cash-Flow Direct, fermé jusqu'au 31 décembre 2027, documents Cash-Flow Direct de GCL Group SAS), donneurs d'ordre
  (Charte et engagement des tuteurs, demande du Label LAB-GCL-2026, adhésion CFD-DO-2026, Label et documents Cash-Flow Direct),
  encadreurs (Charte d'intégrité académique et engagement), laboratoires (engagement du responsable), étudiants (acte
  d'engagement PI GCL-PI-2026-01, déclaration d'invention), institutions (autorités et acheteurs publics), particuliers, parrains.
- Nouvelles natures de ligne « À consulter » : `public` (PDF publié sur le site, `public/telechargements/`, lien direct ;
  plusieurs fichiers par ligne via `links`) et `request` (« Sur demande », vers `/contact` : Pack Maturité 2027, offre de
  services conformité, jamais téléchargeables depuis un tableau de bord). Un document absent s'affiche « À paraître ».
- Pièces : `available_from` (dépôt Cash-Flow Direct MPME fermé avant le 31 décembre 2027, `CASH_FLOW_DIRECT_OPENING` ;
  `closed_message` affiche « Le service Cash-Flow Direct ouvrira le 31 décembre 2027. Vous serez informé dès son ouverture. »,
  409 à l'API avec le même texte ; le formulaire CFD-PME-2026 n'est plus proposé au téléchargement) ; `download` (fiche ou formulaire à télécharger pour préparer la pièce).
- **Nouveaux types de documents officiels** (`backend/documents/models.py`, `OfficialDocumentKind` ; migration
  `documents/0006_official_kinds_label_cash_flow_direct`, qui ne modifie que la liste des choix du champ `kind`) :
  `LABEL_GCL` (« Label Génération Contenu Local »), `CASH_FLOW_DIRECT_PME` (« Cash-Flow Direct : offre, avis de
  financement et décompte d'une facture préfinancée », espace MPME) et `CASH_FLOW_DIRECT_DO` (« Cash-Flow Direct :
  convention, relevé des factures cédées et échéancier de paiement », espace donneur d'ordre, et institutions acheteurs
  publics). Ils figurent dans `catalog.OFFICIAL_KINDS` (encadrés `label`, `cash-flow-direct-mpme`, `cash-flow-direct-do`),
  se délivrent manuellement depuis `/admin/documents-officiels` (le formulaire accepte toute valeur de
  `OfficialDocumentKind`) et, absents de `documents/official.py` `PREFIXES`, sont numérotés avec le préfixe par défaut
  `ATT` (`GCL-ATT-<année>-<séquence>`). Aucune délivrance automatique : la rubrique reste vide tant que l'Incubateur
  n'a rien délivré (`dashboards/tests/test_v75.py`).
- Documents officiels encore sans type (documents des institutions, particuliers, parrains, par exemple
  `ACCUSE_RECEPTION_VERROU`, `RAPPORT_INDICATEURS_NATIONAUX`) : simple libellé, rubrique « Pas encore délivré » jusqu'à
  l'ajout du type à `OfficialDocumentKind`.
- Encadré **« À quoi sert ce document ? »** (`PURPOSES`, table p. 160) : bouton sur les pièces et documents concernés des
  tableaux de bord MPME et donneurs d'ordre (Attestation GCL + sceau, Registre, demande Cash-Flow Direct, Label + sceau,
  adhésion Cash-Flow Direct, rapports TCO / diagnostic / Score GCL). Message permanent « Vous remplissez une fois, vous vous en
  servez partout. » et fiche PDF « À quoi servent nos documents ? » en tête de la rubrique (`onceMessage`, `purposeSheet`).
- Statuts : « À déposer », « En vérification », « Validée », « À corriger » avec le motif (inchangé).
- Institutions : autorité par défaut ; acheteur public quand le type est validé (rôle `PUBLIC_BUYER`,
  `research/institution_types.py`) : documents, pièces et outils d'achat en plus (`catalog.institution_audience`).
- **Non fait** : « Dossier à partager » (lien sécurisé à durée limitée vers une banque ou un bailleur), prévu dans un lot ultérieur.

### Documents validés réservés aux tableaux de bord

`docs/contenus/documents-valides/09_Sur_demande_et_tableau_de_bord/` (index p. 3-4) : servis par la bibliothèque (fichier
chiffré, `/api/v1/bibliotheque/code/{code}/fichier`), **jamais sous `public/`**, accès limité aux profils qui les citent
(`catalog.TOOL_DOWNLOADS`, `BUYER_DOWNLOADS` pour les acheteurs publics). Déclarés dans `documents/library_files.py`
(`origin`), copiés par `manage.py prepare_library_files` puis chargés par `load_library_documents` (déjà lancé par
`seed_demo` et `release.sh`). Les classeurs sont publiés vides de leur exemple fictif (`blank_fills` : cellules saumon, ou
jaunes des feuilles de saisie ; formules, listes et paramètres conservés).

| Code | Fichier | Profils |
|---|---|---|
| `grille-trl` | Grille TRL GCL-TRL-2026-01 | étudiants, encadreurs, laboratoires, détenteurs |
| `modele-dti`, `classeur-dti` | Modèle et classeur DTI GCL-DTI-2026-01 | étudiants, encadreurs, laboratoires |
| `classeur-isf`, `classeur-iiac` | Classeurs ISF et IIAC | donneurs d'ordre ; acheteurs publics |
| `classeur-ivp-mpme-v4` | Grille IVP-MPME version 4 | MPME |
| `barometre-fournisseurs`, `fiche-environnement-qualite` | BDF, FEQ | MPME |
| `lettre-plaidoyer-institutions` | Lettre de plaidoyer | institutions |
| `fiche-inscription-particulier` | Fiche FE-GCL-PARTICULIER-2026 | particuliers |

Non publiés dans les tableaux de bord : convention tripartite RSE, offre de services, Pack Maturité 2027 (« sur demande ») ;
questionnaire des salariés, Indice d'intégrité, Baromètre citoyen (outils des auditeurs et du superviseur). Le modèle D1 est
désormais généré depuis le fichier validé (parcours de 24 mois, TRL, DTI ; `templates_builder.SOURCE_DIR`) ; D2 est inchangé.

### Rubrique « Vos outils »

- Textes : `dashboards/tools_texts.py` (message d'accueil, règle commune, une carte par outil et ses sept rubriques, généré
  depuis le dossier et vérifié mot pour mot) et le glossaire des sigles (`tools.GLOSSARY`, 16 sigles). Logique :
  `dashboards/tools.py` ; API `GET /tableau-de-bord/{espace}/outils` (403 hors de son espace).
- Front : page `{base}/outils` de chaque espace (`src/components/dashboard/your-tools-page.tsx`, entrée « Vos outils » du menu),
  cartes repliables (sigle en titre, signification en sous-titre), glossaire en fenêtre accessible depuis chaque carte. La
  section « Outils » de la vue d'ensemble (`tools-panel.tsx`) lit la même API (outils intégrés seulement) : aucun texte dupliqué.
- Lien direct quand l'outil existe : calculateurs de viabilité et TCO, grille IVP-MPME, grille du plan de conformité (rôle
  PRINCIPAL), `/verifier`, indicateurs nationaux des institutions ; fichiers de référence (classeurs vierges, notes
  méthodologiques, Dispositif GCL-DMI-2026-01). Sinon : « Outil en cours d'intégration » (TRL/DTI en ligne, BDF, FEQ, QSP, IIT,
  ISF/IIAC en ligne, RPR, IAC, SIM, RUP, confrontations, évaluation anonyme de l'encadrement, enquête des anciens).
- Statut personnel : dernière évaluation IVP-MPME ou Score GCL (date, classe, score), nombre de dossiers TCO ; rien sinon.
- Badge « Nouveau » : 30 jours après la date de la carte (`tools.UPDATED_ON`, 30 octobre 2026 par défaut) ; avancer la date
  d'une carte quand l'outil, un seuil ou une règle d'accès change.
- Mention « Outil indicatif, en attente de revue indépendante » sur les cartes des calculateurs TCO.
- Institutions : la carte « Outils d'achat des acheteurs publics » n'apparaît qu'aux acheteurs publics (`PUBLIC_BUYER`).
