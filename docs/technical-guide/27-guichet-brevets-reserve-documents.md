# 27. Guichet Brevets Clé en Main, Réserve des ingénieurs et module Documents

Envoi du 23 novembre 2026 (commit `234faf2`). Sources : note au développeur « Réserve des ingénieurs et documents du
Guichet Brevets » `GCL-SITE-2026-11-RIT`, note au développeur « Module Documents de la plateforme »
`GCL-SITE-2026-11-DOC`, lettres d'accompagnement du Pack Bienvenue `GCL-GBC-2026-03` et demandes du client du
23 novembre 2026 (`docs/contenus/mises-a-jour-2026-11-23/txt/`). Ce lot ajoute :

- la page publique **Guichet Brevets Clé en Main** en français et en anglais, ses onze fichiers publiés en quatre
  langues et le **compteur commun des canaux** `?canal=` (`backend/canaux`) ;
- la **Réserve des ingénieurs du transfert technologique** (`backend/reserve_ingenieurs`) : page publique, fiche
  FE-GCL-INGENIEUR-2026 en huit étapes avec la recommandation d'une PME, pièces chiffrées, numéro `RIT-000001`, accusé de
  réception, tableau de bord de l'ingénieur et écran minimal de l'administration ;
- la sous-rubrique **« Appels à candidatures »** de la page Appels d'offres et le **bandeau d'accueil** de la Réserve ;
- les **lettres d'accompagnement du Pack Bienvenue** dans les espaces des donneurs d'ordre et des institutions ;
- le **module Documents** (`backend/gestion_documentaire`) : registre, fiches et versions, cycle de vie, droits par
  niveau et par espace, espace des administrateurs, filigranes, QR code de vérification, accusés de lecture, journal et
  chargement initial de 28 fiches ;
- la **Note technique GCL-NT-2026-01 de nouveau publique**.

> [!ATTENTION]
> État en production au 23 novembre 2026 (version `20261123-115454`) : la page de la Réserve est en ligne, mais la
> **soumission des dossiers n'ouvre que le 30 novembre 2026 à 00 h 00, heure de Kinshasa** (`RESERVE_INGENIEURS_FORCE_OPEN`
> reste faux en production) ; un ingénieur peut créer son compte et préparer son brouillon avant. Le bandeau d'accueil
> n'apparaît qu'à partir de cette date. L'accusé de réception par courriel **ne part pas** tant que l'envoi depuis le
> serveur est refusé par la messagerie LWS (§25.9) ; le numéro `RIT-…` s'affiche dans le tableau de bord et la
> notification de la cloche fonctionne. Le registre documentaire est chargé à chaque mise en production (28 fiches,
> étape « Registre documentaire » de `release.sh`) ; aucun document n'est encore adopté, et les deux fichiers fournis
> ne sont déposés qu'en présence d'un compte actif du Secrétariat Général (§27.4).

## 27.1 Guichet Brevets Clé en Main

### Pages et documents

| Élément | Fichier |
|---|---|
| Page française `/guichet-brevets`, page anglaise `/en/guichet-brevets` | `src/app/(public)/guichet-brevets/page.tsx`, `src/app/(public)/en/guichet-brevets/page.tsx` |
| Rendu commun et textes (FR, EN) | `src/components/guichet-brevets/guichet-page.tsx` |
| Bloc « Documents » à quatre onglets (Français, English, العربية, 中文) | `src/components/guichet-brevets/document-tabs.tsx` |
| Adresses, dates, liste des documents | `src/lib/guichet-brevets.ts` (test `src/lib/guichet-brevets.test.ts`) |

- La page reprend la note et les versions courtes du Pack Bienvenue (`GCL-GBC-2026-01`) et du Welcome Pack
  (`GCL-GBC-2026-01-EN`) : ce que le guichet résout, trois formules (licence, cession, société commune), sept étapes de
  l'inscription à la production, documents, « Comprendre » (note `GCL-GBC-2026-04`), renvoi vers la Réserve, contact
  `brevets@generationcontenulocal.cd`. **Aucun montant** : les conditions financières sont négociées partenariat par
  partenariat.
- Bouton « Je dépose ma technologie » : inscription existante avec le profil Détenteur de technologie
  (`/inscription?profil=detenteur`, rôle `TECH_HOLDER`), puis fiche FE-GCL-BREVET-2026 (chapitre 15). Aucun nouveau
  formulaire de dépôt.
- Sélecteur de langue en haut de page (convention de `/guichet-international`) ; les deux pages déclarent leurs
  alternatives (`hreflang`). Un lien vers le guichet a été ajouté au Guichet international (FR et EN,
  `src/components/public/international-desk.tsx`).
- Menu « Le Programme » : entrée « Guichet Brevets Clé en Main » sous « Guichet international »
  (`src/components/layout/navbar.tsx`). `sitemap.xml` : `/guichet-brevets`, `/en/guichet-brevets` et
  `/reserve-ingenieurs` (`src/lib/seo.ts`, `PUBLIC_ROUTES`).

**Fichiers publiés** dans `public/telechargements/` (copie à l'octet près du dossier du 23 novembre 2026, déclarés dans
`VALIDATED_DOCS` de `src/lib/public-downloads.ts` et, pour la lettre de la PME, dans `src/lib/resource-codes.ts`) ; ils
figurent aussi sur `/ressources`, rubrique des détenteurs de technologies, avec leurs aperçus
(`public/telechargements/apercus/*.webp`) :

| Document | Référence | Fichier |
|---|---|---|
| Pack Bienvenue (59 p.) et version courte (10 p.) | GCL-GBC-2026-01 | `Pack_Bienvenue_Detenteurs_Technologies_Brevets_GCL.pdf`, `Pack_Bienvenue_Brevets_GCL_Version_Courte.pdf` |
| Welcome Pack (58 p.) et version courte (10 p.) | GCL-GBC-2026-01-EN | `Welcome_Pack_Technology_Patent_Holders_GCL.pdf`, `Welcome_Pack_Patents_GCL_Short_Version.pdf` |
| Synthèses en arabe et en chinois (4 p. chacune) | – | `Pack_Bienvenue_Synthese_Arabe_GCL.pdf`, `Pack_Bienvenue_Synthese_Chinois_GCL.pdf` |
| Le transfert de technologie expliqué (13 p.) | GCL-GBC-2026-04 | `Note_Transfert_Technologie_Investisseur_Detenteur_GCL.pdf` |
| Note de cadrage de la Réserve | GCL-RIT-2026-01 | `Reserve_Ingenieurs_Transfert_Technologique_GCL.pdf` |
| Appel à candidatures de la Réserve | GCL-RIT-2026-02 | `Appel_Candidatures_Reserve_Ingenieurs_GCL-RIT-2026-02.pdf` |
| Modèle de lettre de recommandation de la PME (Word et PDF) | GCL-RIT-2026-03 | `Modele_Lettre_Recommandation_PME_Reserve_Ingenieurs_GCL-RIT-2026-03.docx` et `.pdf` |

![Figure : Page publique du Guichet Brevets Clé en Main (/guichet-brevets) : en-tête, formules, sept étapes, documents par langue](images/guichet-brevets.png)

### Compteur commun des canaux (`backend/canaux`)

Chaque document du guichet et de la Réserve porte un QR code vers `/guichet-brevets?canal=<code>` ou
`/reserve-ingenieurs?canal=<code>`. L'adresse n'est ni redirigée ni réécrite : la page répond avec ou sans paramètre.

- `src/components/guichet-brevets/canal-recorder.tsx` (`PageCanalRecorder`) envoie `POST /canaux/visite` (canal, page)
  **une fois par session de navigation et par page** (`sessionStorage`). Public, 30 appels / 10 min / IP.
- Modèle `CanalVisit` (table `canal_visits`, migration `canaux/0001_initial.py`) : compteur agrégé **par canal, page et
  jour** (heure de Kinshasa), sans adresse IP ni donnée personnelle. Pages suivies (`CanalPage`) : `GUICHET_BREVETS`,
  `GUICHET_BREVETS_EN`, `RESERVE_INGENIEURS` (front : `src/lib/canal-public.ts`). Mécanisme distinct de celui d'Elle
  Fournit (§26.1), qui n'est pas modifié.
- Codes connus (`canaux/services.CANAUX`) : `NC-RIT`, `AP-RIT`, `LT-RIT`, `DEV-RIT` (Réserve) ; `PB-FR`, `PBC-FR`,
  `PB-EN`, `PBC-EN`, `SY-AR`, `SY-ZH`, `TT-FR` (guichet). Un code bien formé (1 à 16 lettres, chiffres, `-` ou `_`) mais
  inconnu est compté quand même et signalé « Canal non répertorié ».
- Sur `/reserve-ingenieurs`, le canal suit le candidat jusqu'au formulaire (`withCanal`) ; le **premier canal reçu** est
  conservé sur le dossier (`EngineerDossier.canal`).
- Statistiques : `GET /admin/canaux` (`reporting:read-all`, `ADMIN`), affichées dans `/admin/elle-fournit`, onglet
  « Canaux d'accès », bloc « Guichet Brevets et Réserve des ingénieurs » (`src/components/guichet-brevets/admin-canal-stats.tsx`) :
  par canal, document d'origine, page visée, visites (total et par page) et colonne **« Dossiers Réserve »** (dossiers
  soumis et commencés venus de ce canal). Les inscriptions de détenteurs de technologies par canal ne sont pas encore
  comptées. Tests : `backend/canaux/tests/test_canaux.py`.

![Figure : Statistiques des canaux du Guichet Brevets et de la Réserve dans l'administration (/admin/elle-fournit, onglet « Canaux d'accès ») ; visites de démonstration](images/admin-canaux-pages.png)

### Lettres d'accompagnement du Pack Bienvenue

Demande du 23 novembre 2026 : les donneurs d'ordre et les institutions **signent ou relaient** ces lettres ; elles sont
donc dans leurs tableaux de bord, pas sur le site public.

- Fichier `Lettres_Accompagnement_Pack_Bienvenue_GCL.pdf` (`GCL-GBC-2026-03`, projet v1.0, neuf modèles en français et
  en anglais : donneur d'ordre et message à ses fournisseurs étrangers, Affaires étrangères, ambassades, chambres de
  commerce, détenteurs de technologies, Industrie, ANAPI, universités). Déclaré dans `documents/library_files.py`
  (rubrique `guichet-brevets-lettres`, `verbatim=True`), servi chiffré par la bibliothèque protégée, **jamais sous
  `public/`** (copie dans `backend/documents/bibliotheque/`).
- Route `GET /guichet-brevets/lettres` (`documents/reference_api.GuichetBrevetsLettersView`), permission
  `guichet-brevets:letters` (`PRINCIPAL`, `INSTITUTION`, `PUBLIC_BUYER`, `ADMIN`).
- Pages `/tableau-de-bord/donneur-ordre/guichet-brevets` et `/institution/guichet-brevets` (menu « Guichet Brevets :
  lettres »), composant `src/components/dashboard/guichet-brevets-letters.tsx` (introduction propre à chaque public).
  Tests : `backend/documents/tests/test_guichet_brevets_lettres.py`.

![Figure : Rubrique « Guichet Brevets : lettres » de l'espace donneur d'ordre ; compte de démonstration](images/do-lettres-guichet-brevets.png)

## 27.2 Réserve des ingénieurs du transfert technologique

### Page publique et accès au formulaire

- `/reserve-ingenieurs` (`src/app/(public)/reserve-ingenieurs/page.tsx`) : texte de l'annexe A de la note, mot pour mot
  (conditions, dates, boutons « Je candidate », appel à candidatures, modèle de lettre de la PME, note de cadrage,
  mention « Personne n'est autorisé à demander de l'argent au nom du Programme »). Fil d'Ariane : sous-page du Guichet
  Brevets.
- `/reserve-ingenieurs/candidature` (`src/components/reserve-ingenieurs/candidature-gate.tsx`) : un ingénieur connecté va
  au formulaire `/ingenieur/candidature` ; un visiteur crée son compte (`/inscription?profil=ingenieur`, profil
  présélectionné) ou se connecte, avec retour au formulaire ; un compte d'un autre profil est invité à créer un compte
  « Ingénieur (Réserve du transfert) » avec une autre adresse. Le canal est gardé dans le navigateur pendant ce temps.
- Rôle **`RESERVE_ENGINEER`** (migration `accounts/0018_role_reserve_engineer.py`), auto-inscriptible
  (`SELF_REGISTRABLE_ROLES`), permissions `reserve-ingenieurs:apply` et `ecoute:request` ; espace `/ingenieur`
  (`src/lib/role-routes.ts`).

![Figure : Page publique de la Réserve des ingénieurs (/reserve-ingenieurs) : conditions, dates, « Je candidate » et documents](images/reserve-ingenieurs.png)

### Fiche FE-GCL-INGENIEUR-2026 en huit étapes

Formulaire `src/components/reserve-ingenieurs/engineer-form.tsx` ; listes et règles `reserve_ingenieurs/catalog.py`,
contrôles `validation.py`. Chaque étape s'enregistre (`PATCH /reserve-ingenieurs/mon-dossier`) ; la liste de ce qui reste
à compléter est recalculée à chaque enregistrement.

| Étape | Contenu | Règles |
|---|---|---|
| 1. Identité et coordonnées | Nom, post-nom, prénom, sexe, date de naissance, nationalité, province, ville, adresse, téléphone, courriel | Nationalité congolaise (au pays ou dans la diaspora) ; âge vraisemblable (18 à 80 ans) ; province non demandée à la diaspora |
| 2. Formation | Diplôme le plus élevé (ingénieur civil, ingénieur technicien, gradué, licence, master, doctorat), discipline, établissement, année, autres diplômes | Année non future |
| 3. Expérience professionnelle | Jusqu'à dix expériences (employeur, poste, durée, réalisations) | Facultative ; toute ligne commencée doit être complète |
| 4. Secteurs, fonctions et langues | Trois secteurs au plus parmi dix, fonctions parmi sept, niveau de français et d'anglais déclarés, huit autres langues au plus | **Aucun score TOEFL à l'inscription** (niveau d'anglais déclaratif) |
| 5. Disponibilité et situation | Passeport (date d'expiration), disponibilité pour une formation à l'étranger, situation (employé, indépendant, sans emploi, diaspora), lauréat du Mémoire-projet ou du NMVF | Entreprise si employé, pays si diaspora |
| 6. Recommandation de la PME | Raison sociale, RCCM, identification nationale, numéro d'impôt, dirigeant signataire et sa fonction, téléphone, courriel, lien avec le candidat, disposition à accueillir | RCCM au format `CD/KNG/RCCM/23-B-01234` (contrôle du Registre, `ownership_registry.controls`) ; identification nationale et numéro d'impôt : contrôle de vraisemblance seulement, faute de format officiel |
| 7. Pièces justificatives | Pièce d'identité, diplôme, CV, lettre de la PME (obligatoires) ; références d'employeurs (si une expérience est déclarée) ; passeport (facultatif) | **PDF seulement**, 10 Mo au plus (`RESERVE_INGENIEURS_MAX_PIECE_MO`), trois fichiers par pièce ; **sans lettre de la PME, pas de soumission** |
| 8. Engagement et signature | Cinq engagements (formation, 24 mois de service au Congo, cinq techniciens formés, confidentialité, TOEFL iBT de 4,0 sur 6 au moins avant le départ), signature, consentement, déclaration d'exactitude, déclaration sur la PME | Cases jamais précochées, **horodatées** (`answers["horodatage"]`, version des textes `TEXTS_VERSION`) |

**Pièces** : `POST /reserve-ingenieurs/mon-dossier/pieces` (type réel vérifié, neutralisation, chiffrement AES-256-GCM,
antivirus par `documents.services.upload_document`, confidentialité `CONFIDENTIAL`) ; l'ingénieur relit ses pièces
(`GET …/pieces/<id>`, lecture journalisée) et peut les retirer.

![Figure : Fiche FE-GCL-INGENIEUR-2026, première étape (/ingenieur/candidature), compte de démonstration sans dossier](images/ingenieur-fiche.png)

### Soumission, PME, correction

- `POST /reserve-ingenieurs/mon-dossier/soumettre` : refusée avant l'ouverture (409 `INSCRIPTIONS_PAS_ENCORE_OUVERTES`,
  ouverture `catalog.OPENS_AT` = 30 novembre 2026 à 00 h 00, heure de Kinshasa, sauf `RESERVE_INGENIEURS_FORCE_OPEN`, vrai
  par défaut avec `DEBUG`), si le dossier est incomplet (400 `DOSSIER_A_COMPLETER`) ou si la PME est exclue (409
  `PME_EXCLUE`). Elle attribue le numéro **`RIT-000001`** (`EngineerCounter`), passe le statut à « Inscrit » et envoie
  l'**accusé de réception** (notification par courriel, qui crée aussi la notification de la cloche : numéro, statut,
  PME, prochaines étapes, rappel de la gratuité et pied de la cellule d'écoute).
- **Fiche PME unique** par RCCM normalisé (`ReservePme`, table `rit_pmes`) : créée ou rattachée à la soumission ;
  compteur des recommandations soumises. Alertes calculées pour l'agent (`PmeRecommendation.alerts`) : nom du candidat
  proche d'un dirigeant signataire (`NOM_CANDIDAT_PROCHE_DU_DIRIGEANT`) ; plus de
  `RESERVE_INGENIEURS_PME_ALERT_THRESHOLD` recommandations (10 par défaut, seuil provisoire à confirmer par le client)
  (`NOMBRE_INHABITUEL_DE_RECOMMANDATIONS`). La confirmation par l'agent (appel à la PME) est modélisée, pas encore
  utilisée.
- Une **PME exclue** bloque la soumission et toute correction qui la désigne ; `reserve_ingenieurs.services.is_pme_excluded`
  est prévue pour les autres parcours du Programme.
- **Correction** : un dossier « Inscrit » reste corrigeable par l'ingénieur jusqu'à la vérification (`EDITABLE` :
  brouillon, inscrit). Chaque correction est journalisée (noms des champs, jamais les valeurs) et doit laisser le dossier
  complet, sinon rien n'est changé (400) ; pour remplacer une pièce, déposer d'abord la nouvelle.
- Statuts modélisés (chapitre 4 de la note) : Brouillon, Inscrit, Vérifié, Qualifié, Mobilisable, En mission, Référent,
  Suspendu, Exclu. Chaque changement passe par `_change_status` (journal `EngineerStatusChange`, journal d'audit,
  notification). **Seule la soumission est ouverte** : le circuit de vérification (agents, entretien, confirmation de la
  PME) est prévu pour le 15 janvier 2027.

### Espace de l'ingénieur (`/ingenieur`)

`src/app/(dashboard)/ingenieur/` : « Mon tableau de bord » (statut, numéro, prochaine étape, parcours dans la Réserve,
étapes de la fiche, recommandation de la PME, pièces, historique), « Ma fiche FE-GCL-INGENIEUR-2026 » et « Mes données »
(`src/components/reserve-ingenieurs/data-rights.tsx`) : consulter, corriger, **exporter** en JSON
(`GET …/mon-dossier/export`, journalisé) et **demander la suppression** (`POST …/mon-dossier/suppression`,
`EngineerDataRequest`, message transmis à `protection.donnees@generationcontenulocal.cd`, une demande en cours à la fois).
Bouton « Parler à quelqu'un » de la cellule d'écoute (`src/lib/ecoute.ts`).

![Figure : Tableau de bord de l'ingénieur (/ingenieur) : statut « Inscrit », numéro RIT-000001, PME, pièces et historique ; dossier de démonstration](images/ingenieur-tableau-de-bord.png)

### Écran de l'administration (`/admin/reserve-ingenieurs`)

Permission `reserve-ingenieurs:review`, rôle `ADMIN` seul (les agents de vérification et le responsable du guichet
n'existent pas encore) ; vues `InternalApiView`. Composant `src/components/reserve-ingenieurs/admin.tsx`.

| Route | Usage |
|---|---|
| `GET /admin/reserve-ingenieurs/dossiers` | Dossiers soumis (jamais les brouillons, seulement comptés) ; filtres statut, province, secteur ; recherche par numéro, nom ou PME ; 50 par page (100 au plus) |
| `GET …/dossiers/<id>` | Dossier complet, PME (compteur, alertes, confirmation), historique, demandes de suppression ; lecture journalisée |
| `GET …/dossiers/<id>/pieces/<piece>` | Pièce déchiffrée, lecture journalisée |
| `GET /admin/reserve-ingenieurs/pme` | Fiches PME (filtre « exclues », recherche) |
| `POST /admin/reserve-ingenieurs/pme/exclusion` | Exclure une PME ou lever l'exclusion, motif obligatoire ; crée la fiche si le RCCM est inconnu ; journalisé |

![Figure : Administration de la Réserve des ingénieurs (/admin/reserve-ingenieurs), onglet « Dossiers » ; dossier de démonstration](images/admin-reserve-ingenieurs.png)

### Données

Application `reserve_ingenieurs`, migration `0001_initial.py` : `rit_engineer_dossiers` (une fiche par compte, réponses
JSON, colonnes de résumé indexées pour les filtres, dont deux index GIN sur les secteurs et les fonctions),
`rit_status_changes`, `rit_pieces`, `rit_pmes`, `rit_pme_recommendations`, `rit_counters`, `rit_data_requests`.
Jeu de démonstration : `backend/core/demo/reserve_ingenieurs_seed.py` (§27.6). Tests :
`backend/reserve_ingenieurs/tests/test_reserve_ingenieurs.py`, `tests/e2e/guichet-brevets-reserve.spec.ts`.

## 27.3 « Appels à candidatures » et bandeau d'accueil

- **Sous-rubrique C « Appels à candidatures »** de `/appels-d-offres` (ancre `#appels-a-candidatures`, troisième lien en
  haut de page) : annonces courtes de `src/lib/appels-offres.ts` (`APPELS_A_CANDIDATURES`) : Réserve des ingénieurs
  (GCL-RIT-2026-02, ouverture le 30 novembre 2026, première vague avant le 31 janvier 2027) et Elle Fournit 2027
  (GCL-EF-2027-AC). Le dépôt se fait sur la page de chaque appel ; pour un nouvel appel, ajouter une entrée.
- **Bandeau d'accueil** `src/components/guichet-brevets/reserve-home-banner.tsx` : « Nouveau : Réserve des ingénieurs,
  candidatez », du **30 novembre 2026 à 0 h au 31 janvier 2027 inclus** (heure de Kinshasa, `reserveBannerVisible`),
  contrôlé par le serveur à chaque requête ; hors période, rien n'est rendu. Il s'affiche sous le bandeau Elle Fournit.

![Figure : Sous-rubrique « Appels à candidatures » de la page Appels d'offres](images/appels-a-candidatures.png)

## 27.4 Module Documents (`backend/gestion_documentaire`)

### Modèle

| Table | Contenu | Règle |
|---|---|---|
| `gd_fiches` (`FicheDocument`) | Référence GCL-…, titre, famille (douze), rubrique (01 à 10), niveau (public, interne, confidentiel, strictement confidentiel), espaces de destination, profils autorisés ou exclus, fonction propriétaire et ses titulaires, instance d'adoption (AG, CA, CG), résumé public, date de révision, lecture obligatoire, taille maximale | Jamais supprimée ; référence **non modifiable** et jamais réutilisée (déclencheur) ; référence contrôlée sur les formats de la politique d'archivage GCL-ARC-2026-01 (`references.py`) |
| `gd_versions` (`VersionDocument`) | Numéro X.Y (ou « Projet »), statut, adoption (date, délibération), entrée en vigueur, remplace / remplacée par, PDF obligatoire, source Word facultative, empreinte SHA-256, pages, taille, notes, texte extrait | Jamais supprimée ; numéro, PDF, source et empreinte **figés** (déclencheur) ; **un seul « adopté » par fiche** (index unique partiel) |
| `gd_designations` | Liste nominative : lecteur, relecteur, exclu | Complète ou restreint la matrice |
| `gd_accuses_lecture` | « J'ai lu et j'accepte » : personne, date et heure, version | **Ajout seul** (déclencheur) ; survit à la suppression d'un compte |
| `gd_relances_lecture` | Relance unique par personne et par version | |

Les fichiers sont des pièces `documents.Document` (type réel, PDF reconstruit, chiffrement, antivirus) appartenant à un
compte système (`registre-documentaire@systeme.invalid`) ; elles ne sont **jamais servies par les routes génériques
`/documents/*`**, pas même à l'`ADMIN` (`documents.services._refuse_module_documentaire`). Les déclencheurs PostgreSQL
sont posés par la migration **`gestion_documentaire/0002_regles_imposees_par_la_base.py`** ; une destruction après
l'échéance de conservation passera par une procédure journalisée de l'administrateur de base, jamais par l'application.

### Cycle de vie et dépôt

- Dépôt (`POST /documentaire/registre/<id>/versions`) : PDF de 10 Mo au plus (40 Mo sur décision motivée du Secrétariat
  Général), source `.docx` facultative ; numéro supérieur aux versions existantes ; statut initial brouillon (titulaire
  de la fonction ou Secrétariat Général), projet ou remplacé (reprise d'anciennes versions, Secrétariat Général).
- Transitions (`services.TRANSITIONS`, Secrétariat Général seul) : brouillon → projet ; projet → adopté ou brouillon ;
  adopté → abrogé. L'adoption exige la date et la délibération (`GCL/CA/DEL/AAAA/NN` ou procès-verbal
  `GCL/[INSTANCE]/PV/AAAA/NN`) et un numéro X.Y ; la version adoptée précédente passe automatiquement à « remplacé ».

### Droits (`gestion_documentaire/access.py`)

Une seule fonction, `decide(lecteur, fiche, version)`, décide de l'accès au contenu, pour toutes les routes (fiche, PDF,
lecture à l'écran, recherche, listes, accusés). Ordre des règles :

1. **F4** (`IT_ADMIN`) n'a **aucun accès au contenu strictement confidentiel**, même désigné nommément ou titulaire d'un
   autre rôle ; il règle les droits sur les métadonnées.
2. **Statut** : brouillon (titulaires de la fonction et Secrétariat Général) ; projet (espace des administrateurs :
   administrateurs du Conseil, Secrétariat Général, relecteurs désignés) ; adopté (espaces de la fiche, selon le
   niveau) ; remplacé et abrogé (Secrétariat Général, audit interne, Référent protection des données).
3. **Niveau** (matrice du chapitre 3.2 de la note, rôles reliés aux profils par `ROLE_PROFILS`), complété ou restreint
   par la fiche. **Confidentiel et strictement confidentiel : double authentification obligatoire.**
4. **Engagement de confidentialité** : si la fiche `GCL-PDS-2026-01` (`GD_REFERENCE_PDS`) est adoptée avec lecture
   obligatoire, une personne concernée qui n'en a pas accusé lecture n'ouvre aucun autre document non public
   (`ACCUSE_PDS_REQUIS`).

Tout refus d'une personne connectée est journalisé (`gd.acces.refuse`), jamais avec le contenu.

### Copies diffusées : filigranes et QR code (`pdf.py`)

Le fichier déposé n'est jamais modifié ; chaque copie est produite **à la volée** (pypdf, reportlab, qrcode) :

| Cas | Ajout |
|---|---|
| Version « projet » | « PROJET, non adopté » en diagonale sur chaque page |
| Projet et adopté | **QR code de vérification** en bas de la première page, légende « Vérifier : <référence> v<numéro> » |
| Confidentiel téléchargé | Nom du lecteur, date et heure, « confidentiel » en bas de chaque page |
| Confidentiel et strictement confidentiel lus à l'écran | Nom, date et heure répétés en diagonale |
| Strictement confidentiel | **Lecture à l'écran seulement** (téléchargement refusé, 403 `LECTURE_ECRAN_SEULEMENT`) ; copie chiffrée qui interdit l'impression, la copie et la modification |

La lecture à l'écran (`src/components/documentaire/lecteur-pdf.tsx`) charge le PDF en mémoire et l'affiche par une
adresse `blob:` locale : la politique de sécurité du contenu autorise désormais **`frame-src 'self' blob:`**
(`src/middleware.ts`).

### Adresses et vérification

| Adresse | Usage |
|---|---|
| `/documents/<référence>` et `/documents/<référence>/v/<version>` | Adresses stables (fiche et version en vigueur, ou version précise) ; contenu selon la session (`src/app/(public)/documents/[...reference]/page.tsx`) |
| `/verifier/<référence>/<version>/<code>` | Vérification publique d'un PDF par son QR code ; `<code>` = 10 premiers caractères de l'empreinte SHA-256 du PDF déposé (`verification.py`, `GET /documentaire/verifier/…`, 30 / min / IP) |

Résultats de la vérification : « Document authentique : version en vigueur », « remplacé par la version X du … »,
« abrogé », « projet soumis à l'adoption, non adopté », ou « Document non reconnu : ne vous y fiez pas et signalez-le à
ethique@generationcontenulocal.cd ». Jamais le contenu ; le titre seulement pour un document public ; un brouillon n'est
jamais reconnu. Les adresses `/verifier/<code>` des attestations (chapitre 10) ne changent pas.

### Écrans

| Écran | Rôles | Contenu |
|---|---|---|
| `/documentaire` « Registre documentaire » | `SECRETARIAT_GENERAL` (`gd:manage`), `IT_ADMIN` (`gd:rights`) | Liste des fiches, filtres, « Nouvelle fiche » |
| `/documentaire/fiches/<id>` | Mêmes rôles | Versions, « Déposer une version », changement de statut, droits (profils, liste nominative), titulaires, fiche, accusés de lecture |
| `/espace-administrateurs` « Documents du Conseil d'Administration » | `BOARD_MEMBER`, `SECRETARIAT_GENERAL` | Projets soumis au Conseil et documents adoptés destinés à cet espace, par rubrique ; fiche à `/espace-administrateurs/documents/<référence>` |
| `/documentaire/journal` « Journal du module Documents » | `IT_ADMIN`, `DATA_PROTECTION_OFFICER`, `INTERNAL_AUDITOR` (`gd:journal`) | Consultations, téléchargements, refus, dépôts, statuts, droits, accusés, alertes ; filtres |

Les cinq rôles du module (migration `accounts/0019_roles_module_documents.py`) sont des **comptes internes créés par
l'administration**, double authentification obligatoire (`core/internal_access.py`, `src/components/internal/mfa-gate.tsx`).
`BOARD_MEMBER` n'a que `notification:read-own` : ses lectures sont décidées document par document. L'API sert aussi la
liste des autres espaces (`GET /documentaire/espaces/<espace>` : site public, bénéficiaires, partenaires, intranet,
réservé) et la recherche plein texte (`GET /documentaire/recherche`, filtrée par la même règle) ; aucune page ne les
affiche encore, aucun document n'étant adopté.

![Figure : Registre documentaire (/documentaire), compte de démonstration du Secrétariat Général : les 28 fiches du chargement initial](images/documentaire-registre.png)

![Figure : Fiche d'un document dans le registre (/documentaire/fiches/<id>) : versions, dépôt, droits, accusés de lecture](images/documentaire-fiche.png)

![Figure : Espace des administrateurs (/espace-administrateurs) : documents soumis au Conseil, compte de démonstration d'un administrateur](images/espace-administrateurs.png)

![Figure : Journal du module Documents (/documentaire/journal), compte de démonstration de l'audit interne](images/documentaire-journal.png)

![Figure : Vérification publique d'un PDF par son QR code (/verifier/<référence>/<version>/<code>) : version « projet » reconnue](images/verifier-document-qr.png)

### Notifications et tâches planifiées

- Adoption d'une version : notification (plateforme et courriel) aux personnes concernées qui peuvent la lire, avec les
  notes de version ; les usagers ne sont pas notifiés un par un.
- `gestion_documentaire.tasks.alertes_revision` (quotidienne, `documentaire-alertes-revision`) : alerte aux titulaires et
  au Secrétariat Général 30 jours avant la date de révision.
- `gestion_documentaire.tasks.relances_lecture` (toutes les six heures, `documentaire-relances-lecture`) : relance unique
  d'un accusé de lecture attendu depuis sept jours.
- Alertes de sécurité à F4 et au Référent : document strictement confidentiel ouvert hors des heures de travail (avant
  7 h, après 18 h ou le week-end) ; plus de 30 documents non publics téléchargés en une heure par une même personne.
- Les courriels ne partent pas tant que l'envoi est bloqué (§25.9) ; la cloche fonctionne.

### Chargement initial : `manage.py charger_documents_gcl`

`gestion_documentaire/chargement.py` crée les **28 fiches** du tableau du chapitre 12 de la note, au statut « projet »
dans l'espace des administrateurs ; les espaces de destination ne s'ouvrent qu'à l'adoption. Deux fichiers seulement ont
été remis par le Secrétariat Général : la politique d'archivage `GCL-ARC-2026-01` et la politique des données
`GCL-PDS-2026-01`, déposées en version 2.0 « projet » (`fichiers_initiaux/`) ; les 26 autres fiches sont marquées
« fichier attendu du Secrétariat Général ». Fonction propriétaire par défaut : « Secrétaire Général », à corriger fiche par
fiche. Commande **idempotente** (une fiche existante n'est jamais modifiée, une version jamais redéposée) ; option
`--compte <adresse>` pour choisir le compte du Secrétariat Général qui dépose. Sans compte actif du Secrétariat Général,
les fiches sont créées et les dépôts reportés au passage suivant. `infra/vps-mono/release.sh` la lance à chaque mise en
production (étape « Registre documentaire ») ; un échec n'interrompt pas le déploiement.

Tests : `backend/gestion_documentaire/tests/test_recettes.py` (recettes de la note).

## 27.5 Note technique GCL-NT-2026-01 de nouveau publique

Décision du propriétaire du 23 novembre 2026, qui lève la restriction aux partenaires du 12 novembre (§23.3) : le lien
« Explorer notre modèle économique et l'Indice de Valeur Partagée » de `/a-propos` ouvre
`/telechargements/GCL_Note_technique_modele_economique_v2_nov2026.pdf` dans un nouvel onglet (`data-testid`
`lien-modele-economique`), et le bloc des téléchargements propose la Note à côté du Manifeste
(`src/lib/reference-documents.ts`, `NOTE_TECHNIQUE`). Elle figure de nouveau en accès « Libre » sur `/ressources`. Le
fichier est identique, octet pour octet, à celui de la bibliothèque des partenaires ; la page `/verification?ref=GCL-NT-2026-01`
donne de nouveau le lien public (`documents/reference_documents.py`, plus de `library_code`). Le modèle de simulation
économique (classeurs Excel) reste réservé.

## 27.6 Comptes de démonstration

Comptes du jeu de démonstration (`seed_demo`), jamais en production ; mot de passe commun des comptes de démonstration,
remis séparément. Les comptes internes exigent la double authentification.

| Compte | Rôle | Contenu |
|---|---|---|
| `ingenieur@gcl.demo.cd` | `RESERVE_ENGINEER` | Dossier soumis `RIT-000001`, statut « Inscrit », pièces PDF fictives, PME de démonstration, canal `DEV-RIT` |
| `ingenieur.brouillon@gcl.demo.cd` | `RESERVE_ENGINEER` | Compte sans dossier, pour essayer la fiche depuis le début |
| `secretariat.general@gcl.demo.cd` | `SECRETARIAT_GENERAL` | Registre documentaire, espace des administrateurs |
| `administrateur.conseil@gcl.demo.cd` | `BOARD_MEMBER` | Espace des administrateurs |
| `f4.technique@gcl.demo.cd` | `IT_ADMIN` | Droits des fiches, journal |
| `referent.donnees@gcl.demo.cd` | `DATA_PROTECTION_OFFICER` | Journal |
| `audit.interne@gcl.demo.cd` | `INTERNAL_AUDITOR` | Journal |

Les comptes de la Réserve sont créés par `core/demo/reserve_ingenieurs_seed.py` et retirés par `seed_demo --reset-demo` ;
ceux du module Documents par `core/demo/internal_accounts.py`.
