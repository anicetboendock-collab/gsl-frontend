# 23. Elle Fournit, Transparence et équité, agenda, documents par code et Foi et Prospérité

Envoi du 13 novembre 2026 (commit `5e60d65`). Sources : note de transparence `GCL-SITE-2026-11-TRA` (12 novembre 2026),
note de corrections `GCL-SITE-2026-11-COR` (version 2), appel à candidatures et modèle de formulaire Elle Fournit
2027 (`GCL-EF-2027-AC`, `GCL-EF-2027-FC`) et message du client du 13 novembre 2026 (`docs/contenus/`). Ce lot ajoute :

- la **candidature en ligne au Bootcamp Elle Fournit 2027** (application `backend/elle_fournit`) et la vue du comité de
  sélection ;
- la page **Transparence et équité** refondue, sans aucun montant, et le formulaire **« Signaler une sollicitation
  suspecte »** ;
- le **budget du Programme** et les documents chiffrés, réservés aux comptes validés dans l'espace partenaire ;
- les **grands rendez-vous de l'agenda** et leurs pages à adresse stable ;
- les pages **`/ressources/<code>`** imprimées dans les QR codes des documents ;
- dans **Foi et Prospérité** : le choix du volet, de nouvelles rubriques et la désignation du responsable religieux
  pour le Prix du Bon Berger ;
- les corrections de la note COR v2 (organes, Jury Spécial, maturité TRL et DTI, bourses).

> [!ATTENTION]
> État en production : les dépôts Elle Fournit sont acceptés du **20 novembre 2026 à 00 h 00** au **5 février 2027 à
> 23 h 59** (heure de Kinshasa), contrôle fait par le serveur ; `ELLE_FOURNIT_FORCE_OPEN` (vrai en développement, faux
> par défaut en production) ne doit pas être activé en production. Les accusés de réception par courriel et par SMS ne
> partent pas réellement (envoi des courriels refusé par la messagerie LWS depuis le serveur, §25.9 ; aucun agrégateur
> SMS) : le numéro de dossier
> s'affiche toutefois à l'écran.

## 23.1 Candidature Elle Fournit 2027 (`backend/elle_fournit`)

> [!NOTE]
> Ce paragraphe décrit l'état du 13 novembre 2026. Depuis le 19 novembre 2026 (commit `e1f1b88`, chapitre 26), le
> formulaire suit les **huit étapes** de la note `GCL-SITE-2026-11-EF` : numéros `EF27-000001` (les numéros
> `GCL-EF-2027-NNNNN` de démonstration ont été renumérotés), statuts de l'annexe C.4 changés par l'équipe avec un
> motif, modification du dossier soumis jusqu'à la clôture, doublons sur le téléphone et le courriel, handicap et
> peuple autochtone chiffrés, déclaration de propriété GCL-EF-FORM-2026-01, exports par dossier et agrégé. Les
> sections 1 à 11 ci-dessous, la règle « une seule validation, plus aucune modification » et le statut `SUBMITTED`
> « validée » ne valent plus que pour l'historique. Le comité, les pièces chiffrées, la période de dépôt et
> `ELLE_FOURNIT_FORCE_OPEN` restent tels que décrits.

### Objet

Formulaire de candidature au Bootcamp Elle Fournit 2027 (modèle `GCL-EF-2027-FC`, sections 1 à 11) et règles de
l'appel `GCL-EF-2027-AC` : catégorie A (entreprise de femmes, au moins un an d'activité) ou B (jeune femme
entrepreneure de 18 à 35 ans, activité de moins de deux ans), édition de Kolwezi (8 au 12 mars 2027), de Kinshasa (29 au
31 mars 2027) ou les deux. Résultats au plus tard le 19 février 2027. La candidature est gratuite.

Le référentiel (`catalog.py`) reprend les libellés du modèle mot pour mot. Les séparateurs « tiret long » du modèle
sont rendus en deux parties (`label`, `description`) : aucun tiret long ne s'affiche.

### Modèle de données (migration `elle_fournit/0001_initial.py`)

| Modèle | Contenu |
|---|---|
| `ElleFournitApplication` | Compte, campagne (`2027`), statut (`DRAFT` brouillon, `SUBMITTED` validée), numéro de dossier unique (`GCL-EF-2027-NNNNN`), catégorie, édition, réponses (JSON), nom de la dirigeante, entreprise, province, secteur, clés normalisées RCCM, identification nationale et numéro d'impôt, date de validation |
| `ElleFournitPiece` | Pièce jointe (`documents.Document` chiffré) et son emplacement (`slot`) |
| `ElleFournitCounter` | Séquence des numéros de dossier par campagne |

Contraintes : **une candidature par compte et par campagne** ; **une candidature validée par entreprise** (contraintes
partielles sur les numéros RCCM, d'identification nationale et d'impôt normalisés ; 409 `ENTREPRISE_DEJA_CANDIDATE`).

### Règles (`services.py`, `validation.py`)

- **Période de dépôt** contrôlée par le serveur, heure de Kinshasa (`services.window`) : avant l'ouverture et après la
  clôture, ni brouillon, ni pièce, ni validation (409). `ELLE_FOURNIT_FORCE_OPEN` force l'ouverture (essais,
  démonstration).
- **Brouillon** : contrôle strict des types et des listes de choix à chaque enregistrement (`clean_answers` : champ
  inconnu, valeur hors liste ou texte trop long refusés, 400) ; aucun champ obligatoire à ce stade.
- **Validation** (`issues`) : champs obligatoires du modèle, obligations par catégorie, pièces, et conditions de
  l'appel (nationalité congolaise, 18 ans au moins ; catégorie B : 35 ans au plus et activité de moins de deux ans ;
  catégorie A : au moins un an d'activité et 51 % du capital et des droits de vote détenus par des femmes ; participation
  à toute l'édition ; quatre déclarations). Le même calcul s'affiche sur le brouillon pour dire ce qui reste à compléter.
- **Pièces** (`catalog.SLOTS`, 5 fichiers au plus par emplacement, `ELLE_FOURNIT_MAX_PIECE_MO`, 10 Mo par défaut) :
  pièce d'identité et description des produits toujours ; RCCM, identification nationale et numéro d'impôt, statuts
  et quitus fiscal pour la catégorie A ; certificat ARSP, attestation CNSS, références clients et certificats de normes
  selon le cas. Elles passent par `documents.services.upload_document` (type réel, chiffrement, antivirus). Les pièces
  d'identité et fiscales sont marquées sensibles.
- **Accusés de réception** après validation de la transaction : courriel (notification `EMAIL`) et SMS au téléphone
  déclaré (tâche Celery `elle_fournit.tasks.send_ack_sms`, cinq nouvelles tentatives, sans le numéro dans les
  journaux). Texte : numéro de dossier, date des résultats, gratuité.
- **Journal** : enregistrement, pièces, validation (`elle_fournit.submit`), lectures de pièces et exports du comité.

### Comité de sélection

Permission `elle-fournit:review`, accordée aux seuls rôles `JURY_OFFICER` (responsable du suivi-évaluation et des
jurys, qui organise les comités de sélection) et `ADMIN`. Vues `InternalApiView` : **double authentification
obligatoire**. Le comité lit les dossiers en **lecture seule** (aucune évaluation automatique), télécharge les pièces
déchiffrées à la demande et exporte la liste en CSV (filtres catégorie et édition) ; chaque lecture de pièce et chaque
export sont journalisés. Les pièces ne sortent jamais du comité (appel, section 10).

### Routes (`elle_fournit/urls.py`, préfixe `/api/v1`)

| Route | Accès |
|---|---|
| `GET /elle-fournit/<campagne>` | Tout compte connecté : période, état de sa candidature, ce qui reste à compléter |
| `PATCH /elle-fournit/<campagne>/candidature` | Enregistrement du brouillon de la candidate |
| `POST /elle-fournit/<campagne>/candidature/pieces`, `DELETE …/pieces/<id>` | Pièces |
| `POST /elle-fournit/<campagne>/candidature/valider` | Validation, numéro de dossier |
| `GET /comite/elle-fournit/<campagne>/candidatures[.csv]` | Comité (`elle-fournit:review`, MFA) |
| `GET /comite/elle-fournit/<campagne>/candidatures/<id>`, `…/pieces/<piece_id>` | Comité |

### Front

- `/candidatures/elle-fournit-2027` (`src/app/(dashboard)/candidatures/`, `src/components/elle-fournit/application-form.tsx`) :
  espace ouvert à **toute personne inscrite**, quel que soit son profil (MPME, Particulier, entreprise…), qui renvoie
  vers le tableau de bord du rôle principal. Le bouton « Candidater » de la page `/agenda/elle-fournit-2027`
  (`candidater-button.tsx`) mène à la connexion ou à l'inscription avec retour au formulaire.
- `/suivi-jurys/elle-fournit` (`src/components/elle-fournit/committee.tsx`) : liste, filtres, dossier complet par
  section, pièces, export CSV.
- Client : `src/lib/elle-fournit.ts`. Tests : `backend/elle_fournit/tests/test_elle_fournit.py`,
  `tests/e2e/elle-fournit-2027.spec.ts`.

Les figures du formulaire et du comité, à jour du 19 novembre 2026, sont au §26.2.

## 23.2 Transparence et équité, signalement des sollicitations suspectes

### Page `/transparence`

`src/app/(public)/transparence/page.tsx`, refondue selon la note `GCL-SITE-2026-11-TRA`. **Aucun montant** n'y figure
plus. Sections : « Le Programme ne distribue pas d'argent sur demande », « À quoi servent les fonds confiés au
Programme », « Comment l'argent est contrôlé », « Les garanties d'équité », « Attention aux escroqueries », « Ce que
les donateurs et partenaires peuvent consulter », « Soutenir le Programme », « Contacts ». La page `/resultats` annonce
un **rapport annuel de résultats** publié après l'audit (premier rapport après l'audit de l'exercice 2027), qui
présente des résultats et jamais de montants. Tests : `tests/e2e/transparence-equite.spec.ts`.

### Formulaire « Signaler une sollicitation suspecte »

Page `/transparence/signaler` (`src/components/public-forms/solicitation-report-form.tsx`). Pour qui se voit promettre
une aide du Programme contre de l'argent, ou rencontre une personne qui se présente comme son représentant pour en
demander.

- Modèle `contact.SolicitationReport` (migration `contact/0009_signalement_sollicitation.py`, table
  `contact_solicitation_reports`) : référence `SIG-AAAA-XXXXXX`, nom et coordonnées **facultatifs et chiffrés**
  (signalement anonyme possible), lieu, date, description, nom ou numéro utilisé par la personne, pièce jointe
  facultative, empreinte de l'IP, statut, notes de l'administration.
- Protections des formulaires publics (`contact.services.guard_public_submission`) : limite par IP, preuve de travail
  ALTCHA, champ piège. Pièce jointe : capture d'écran ou photo (JPEG, PNG) ou PDF, 10 Mo au plus, type réel vérifié,
  chiffrement et antivirus ; son propriétaire technique est le premier administrateur actif.
- Transmission à la **Coordination Générale** : notification dans l'application à chaque compte `ADMIN` actif,
  courriel à l'adresse de routage `FORM` / `SOLLICITATION` (ligne ajoutée par la migration), liste dans
  l'administration. **Aucun accusé de réception** n'est envoyé (le déclarant peut n'avoir laissé aucune adresse ; le
  formulaire ne doit pas servir de relais de courriels).
- Conservation : 2 ans après le dernier échange, comme les autres formulaires ; la pièce jointe est alors supprimée
  (`contact.sollicitations.anonymize_expired`, appelée par la purge des formulaires de `contact/tasks.py`).
- Routes : `POST /formulaires/sollicitation-suspecte` (public), `GET /admin/sollicitations`,
  `PATCH /admin/sollicitations/<id>` (statut, notes), `GET /admin/sollicitations/<id>/piece-jointe` (`contact:manage`).
- Front administration : `/admin/sollicitations` (`src/app/(dashboard)/admin/sollicitations/page.tsx`). Tests :
  `backend/contact/tests/test_sollicitations.py`.

![Figure : Formulaire public « Signaler une sollicitation suspecte » (/transparence/signaler)](images/transparence-signaler.png)

![Figure : Administration, sollicitations suspectes signalées (/admin/sollicitations) : référence SIG, statut, lieu et nom utilisé ; signalement de démonstration](images/admin-sollicitations.png)

## 23.3 Budget et documents chiffrés réservés aux comptes validés

La note `GCL-SITE-2026-11-TRA` réserve le budget prévisionnel du Programme, sa répartition et les documents qui en
contiennent les montants **aux donateurs, partenaires et autorités validés par la Coordination Générale**. Ils ont
quitté le site public.

- **Compte validé** (`backend/documents/partner_access.py`, `is_validated_partner`) : administration ; autorité (rôle
  `INSTITUTION`, comptes ouverts uniquement sur invitation) ; donateur ou partenaire **rattaché** par l'Incubateur à un
  partenaire financier (adhésion `finance.PartnerMember` active, accordée depuis « Accès financiers »). Un compte
  `PARTNER` ou `INVESTOR` créé par inscription libre, sans ce rattachement, **n'est pas validé**.
- **Budget** : `backend/documents/programme_budget.py` contient les postes et montants ; ils ne sont **jamais embarqués
  dans le code du site** (paquets JavaScript publics). Ils sont servis par `GET /documents-du-programme/budget`
  (`reference_api.ProgrammeBudgetView`, rôles `PARTNER`, `INVESTOR`, `INSTITUTION`, `ADMIN`, puis 403 avec le message
  `NOT_VALIDATED_MESSAGE` pour un compte non validé). Composant `src/components/dashboard/programme-budget.tsx`, affiché
  dans « Documents du Programme » (`/partenaire/documents-programme`, `/investisseur/documents-programme`).
- **Documents chiffrés** : Protocole de transparence financière (PTF-GCL-2026), Note technique du modèle économique
  (GCL-NT-2026-01) et Synthèse du Plan stratégique 2027-2031 (GCL-PS-2026-01-S) sont retirés de
  `public/telechargements/` et de `/ressources`. Ils sont déclarés dans `documents.library_files` (`validated=True`,
  `VALIDATED_CODES`) et ne se téléchargent qu'après connexion, par la bibliothèque protégée (« Documents du Programme »
  pour les partenaires et investisseurs, « À consulter » pour les autorités). Fichiers publiés à l'identique.
- **Note technique** : elle reste **vérifiable par son numéro** (`/verification?ref=GCL-NT-2026-01` : titre, statut,
  empreinte), mais son lien de téléchargement passe par la bibliothèque protégée (`ReferenceSpec.library_code`,
  champ `restricted` de la réponse). La page À propos ne propose plus que le Manifeste (chapitre 21).
  **Restriction levée le 23 novembre 2026** sur décision du propriétaire : la Note technique est de nouveau publique
  (lien « modèle économique » de la page À propos, `/ressources`) ; le budget et les deux autres documents restent
  réservés (§27.5).
- Tests : `backend/documents/tests/test_budget_partenaires.py`.

![Figure : Documents du Programme vus par un compte partenaire de démonstration non rattaché : message de réservation du budget et seul classeur « annexe bailleurs » proposé](images/partenaire-budget.png)

> [!ATTENTION]
> Aucun montant du budget n'est publié sur le site, dans ce guide ni dans le code du front. Toute nouvelle page
> publique qui afficherait un montant du Programme contredirait la note `GCL-SITE-2026-11-TRA`.

## 23.4 Agenda : grands rendez-vous programmés

`src/lib/agenda-programme.ts` (tests `src/lib/agenda-programme.test.ts`, `tests/e2e/agenda-evenements.spec.ts`).
Contrairement aux événements saisis dans l'administration (`GET /evenements`, publiés seulement avec une date
confirmée, §11.5), ces rendez-vous sont annoncés avec leurs dates connues et la mention « à préciser » pour le reste. Ils
ont chacun une page à **adresse stable**, imprimée dans les QR codes des affiches. Aucune inscription n'est ouverte
tant que les jours ou la salle ne sont pas fixés. Aucun budget n'est publié ; les termes de référence des événements ne
sont jamais mis en ligne.

| Rendez-vous | Page | Date annoncée |
|---|---|---|
| Cap Contenu Local 2027 | `/agenda/cap-contenu-local-2027` | Mardi 29 décembre 2026 |
| Bootcamp Elle Fournit 2027 | `/agenda/elle-fournit-2027` (ancres `#kolwezi`, `#kinshasa`) | Kolwezi du 8 au 12 mars 2027 ; Kinshasa du 29 au 31 mars 2027 |
| Conférence Nationale du Financement Participatif de la Recherche en Santé | `/is-sante#conference-financement-participatif` | Février 2028 (jours à préciser), Lubumbashi |
| Local Content Share Award (Trophées du Contenu Local) | `/agenda/local-content-share-award-2028` | 30 juin 2028 |
| Foi et Prospérité : levées de fonds, désignation, Conférence 2027 | `/foi-et-prosperite#…` | Dates de la note COR (§23.6) |

- **Interrupteurs des partenaires institutionnels** (`PARTENAIRES_CONFIRMES`, tous à `false`) : les noms de l'ARSP et
  de l'ARMP ne s'affichent sur Cap Contenu Local qu'après leur accord, celui de l'ARMP sur Elle Fournit qu'après
  confirmation de sa participation. Passer la valeur à `true` une fois l'accord écrit reçu, puis déployer.
- **Inscriptions à Cap Contenu Local** : fermées par défaut. Elles s'ouvrent en publiant dans l'administration un
  événement de type `CAP_CONTENU_LOCAL`, daté : la page affiche alors « S'inscrire » vers le formulaire de demande
  d'invitation de cet événement. Dépublier l'événement referme les inscriptions. Cet événement n'est pas répété dans la
  liste de l'agenda.
- **Types d'événements** (migration `projects/0003_event_types_conference_trophees.py`) : `FORUM_SANTE` devient
  `CONFERENCE_SANTE` (le mot « Forum » n'est plus employé), `LOCAL_CONTENT_AWARDS` devient
  `LOCAL_CONTENT_SHARE_AWARD`, ajout de `CAP_CONTENU_LOCAL` ; les événements existants sont migrés. Le libellé de
  l'objet de contact « Sponsoring » suit (`contact/0010_libelle_local_content_share_award.py`).
- Le lancement sectoriel du 19 décembre 2026 n'est pas publié (confirmation écrite attendue).

## 23.5 Documents par code : `/ressources/<code>`

Adresse exacte imprimée dans le QR code « Vérifier la version officielle : generationcontenulocal.cd/ressources/<code> »
des documents du Programme (`src/app/(public)/ressources/[code]/page.tsx`, `src/lib/resource-codes.ts`). Trois cas :

- **document publié** : titre, référence, résumé et téléchargement depuis `public/telechargements/` ;
- **document en attente** de sa version définitive (`waiting: "definitive"`) ou de sa validation
  (`waiting: "validation"`) : présentation et mention d'attente, **sans aucun fichier**. Les versions de travail qui
  contiennent encore un encadré « Point à valider » ne sont jamais mises en ligne ;
- **document déjà publié** dans `/ressources` avec une référence : page construite à partir du catalogue
  (`src/lib/public-downloads.ts`, `findCodedDocument`).

Au 13 novembre 2026, sont en attente : l'appel à candidatures Elle Fournit (`GCL-EF-2027-AC`, version définitive), le
guide du bien-être (`GCL-GUIDE-BE-2026-01`, version définitive), la note méthodologique LSO (`GCL-LSO-2026-01`), la
grille de maturité (`GCL-TRL-2026-01`), le référentiel du Mémoire-projet (`GCL-REF-MPE-2026-01`), le modèle de DTI
(`GCL-DTI-2026-01`) et sa note d'utilisation (`GCL-DTI-2026-01-NOTE`), tous en attente de validation. Le modèle de
formulaire Elle Fournit (`GCL-EF-2027-FC`) et l'appel de la Conférence Foi et Prospérité 2027 sont publiés.

**Publier plus tard un document en attente** : déposer le PDF dans `public/telechargements/`, remplacer la ligne
`files: []` du document par la ligne indiquée en commentaire (nom du fichier et taille en octets, `ls -l`), produire
l'aperçu de la page 1 avec `node scripts/generate-resource-thumbnails.mjs`, puis déployer.

![Figure : Page d'un document publié par son code (/ressources/GCL-EF-2027-FC) : référence, public, statut et téléchargements](images/ressources-code.png)

![Figure : Page d'un document en attente de validation (/ressources/GCL-TRL-2026-01) : présentation sans aucun fichier](images/ressources-code-attente.png)

## 23.6 Foi et Prospérité : volet, rubriques, désignation du responsable religieux

Note `GCL-SITE-2026-11-COR`, rubriques 4.1 à 4.3 (chapitre 20 pour le module).

- **Choix du volet avant l'inscription** (`src/components/dcl/volet-choice.tsx`) : `/foi-et-prosperite/inscription`
  (fidèle) et `/foi-et-prosperite/inscrire-ma-communaute` (communauté) proposent Dimanche, Vendredi ou Sabbat ; le volet
  choisi ouvre le formulaire de la sous-entrée, qui l'enregistre (`DeclarationCommunaute.tradition` ou
  `Eglise.tradition`).
- **Rubriques de la page d'entrée** : « Comment fonctionne le financement ? », « Les levées de fonds 2027 » (tableau
  par trimestre et par volet), « La Conférence Foi et Prospérité 2027 » (22 au 25 novembre 2027, Kinshasa ; appel à
  candidatures en PDF ; affiche) et « Le Prix du Bon Berger ». La devise est publiée sans la mention « à valider ».
- **Dates des levées de fonds 2027** : `dcl/calendar.py`, `LEVEES_FIXEES`, qui priment sur la règle du dernier jour de
  culte du trimestre (la levée de décembre est avancée).
- **Désignation du responsable religieux** (Prix du Bon Berger, TDR du Prix section 5.3) :
  - modèle `DesignationBonBerger` (migration `dcl/0006_designation_bon_berger.py`, table `dcl_designations_bon_berger`) :
    édition, fidèle, rattachement qui le rendait éligible, communauté, responsable, trois réponses **chiffrées**
    (AES-256-GCM) ; contraintes : une désignation par fidèle et par édition, jamais soi-même ;
  - règles (`dcl/services/designation.py`) : seuls les fidèles confirmés par leur communauté désignent, une seule fois ;
    seul le responsable religieux (rôle `PASTEUR` actif) de la communauté qui a confirmé le fidèle est proposé ; trois
    réponses obligatoires ; clôture automatique le **30 juillet 2027 à 23 h 59**, heure de Kinshasa, contrôlée par le
    serveur ; le fidèle ne relit pas ses réponses ; le responsable ne voit, après la clôture, que le nombre de
    désignations reçues ;
  - routes : `GET`, `POST /dcl/moi/designation-bon-berger` (fidèle) et `GET /dcl/prix-bon-berger/<edition>/temoignages`
    (permission `dcl:prix-temoignages`, rôle `DCL_JURY` seul, ni `DCL_OFFICER` ni `ADMIN`) ;
  - pages : `/foi-et-prosperite/espace/designation` (fidèle) et `/foi-et-prosperite/jury/temoignages` (Comité du Prix :
    témoignages par communauté et par responsable, sans leur auteur) ; composants `src/components/dcl/designation.tsx` ;
  - la page publique indique la pondération 2027 du Prix (80 % fidèles inscrits et confirmés, 20 % désignation) : c'est
    un texte de la note, le calcul du classement reste celui du chapitre 20 ;
  - tests : `backend/dcl/tests/test_designation.py`.

![Figure : Désignation du responsable religieux (/foi-et-prosperite/espace/designation) après l'envoi, compte de fidèle de démonstration ; bouton « Parler à quelqu'un » dans la barre supérieure](images/fidele-designation.png)

## 23.7 Corrections de la note COR v2

| Sujet | Où | Correction |
|---|---|---|
| Organes | `src/app/(public)/gouvernance/page.tsx` | « Conseil d'Administration » (organe de l'Incubateur : orientations, décisions structurantes, budget, contrôle) et « Coordination Générale » (pilotage quotidien) ; les directions administrative et financière, technologique et numérique sont placées sous la Coordination Générale. Libellés en base : `parrains/0002_libelle_conseil_administration.py` |
| Jury Spécial | `gouvernance/page.tsx`, `etudiants-chercheurs/page.tsx` | Un représentant de l'Incubateur, qui préside ; un représentant de l'entreprise ou de l'institution qui a validé le sujet ; un universitaire indépendant de la discipline, extérieur à l'université du candidat ; un expert sectoriel du guichet concerné ; pour le jury de sortie, un expert financier. L'encadreur assiste sans voix délibérative. Conflits d'intérêts déclarés, retrait des délibérations concernées. La réalité et la qualité des résultats sont vérifiées par le Comité technique de maturité, avec des experts indépendants, selon la grille GCL-TRL-2026-01 |
| Maturité et DTI | `etudiants-chercheurs/page.tsx` | Échelle TRL de 1 à 9 ; niveau visé en fin d'année 1 fixé par le TDR du sujet (repères : TRL 5 à 6 pour un sujet léger, 4 à 5 pour un sujet moyen, 4 pour un sujet lourd) ; Dossier technique d'industrialisation provisoire en fin d'année 1, complet au TRL 7 |
| Bourses | `etudiants-chercheurs/page.tsx` | 20 000 USD (sujet léger), 30 000 USD (sujet moyen) ou 50 000 USD (sujet lourd), en cinq tranches de 20 % sur validation des livrables de chaque jalon |
| Public visé | `etudiants-chercheurs/page.tsx` | D'abord le niveau master ; doctorants et post-doctorants éligibles ; licence ouverte progressivement ; moins de 40 ans au dépôt |
| Notre histoire | `a-propos/page.tsx` | Nouveau texte sur YouthConnekt RDC ; neutralité politique ; téléchargement du seul Manifeste |
| Numérotation | `src/components/public/ui.tsx` (`STEP_LIST`, `StepNumber`) | Numéros décoratifs tirés d'un compteur CSS (plus de « 1. 1. » lu dans le texte) |

> [!ATTENTION]
> Écart connu : les règles de composition des sessions de jury de l'Incubateur (`backend/juries/rules.py`, chapitre
> 13) appliquent encore les anciens collèges (référent scientifique, entreprise partenaire, investisseur, régulateur,
> Programme). Elles sont surchargeables par `settings.JURY_COMPOSITION` ; leur alignement sur la composition validée
> reste à faire.
