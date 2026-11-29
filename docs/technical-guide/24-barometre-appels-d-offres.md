# 24. Baromètre citoyen de l'acceptabilité et page Appels d'offres

Envoi du 14 novembre 2026 (commit `f0092f3`). Sources : notes de contenu `GCL-SITE-2026-11-BAR` (Baromètre citoyen de
l'acceptabilité) et `GCL-SITE-2026-11-AO` (page Appels d'offres), appel à candidatures `GCL-AC-PIONNIERS-2026`
(`docs/contenus/mises-a-jour-2026-11-14/`). Ce lot :

- transforme les anciennes doléances citoyennes en **signalements du Baromètre citoyen de l'acceptabilité** : nouvelle
  rubrique publique `/barometre`, formulaire renommé « Faire entendre votre voix », dix catégories, choix « Autre
  entreprise ou site », photo facultative jamais transmise à l'entreprise visée, suivi du dossier en quatre étapes ;
- remplace la page **Actualités** par la page **Appels d'offres** (`/appels-d-offres`) : sous-rubriques « Jobs,
  carrières et stages » et « Appels d'offres », publications gérées dans l'administration, statut calculé, alerte aux
  MPME inscrites selon leur secteur, offre `GCL-AC-PIONNIERS-2026` chargée à la mise en production.

> [!ATTENTION]
> État en production :
> - le **canal d'alerte éthique** sécurisé (portail isolé `signalement.generationcontenulocal.cd`, rôle Ansible
>   `infra/ansible/roles/globaleaks`) n'est pas encore en ligne : tant que la variable de construction
>   `NEXT_PUBLIC_ALERTE_ETHIQUE_URL` n'est pas renseignée, le lien mène à `/contact?objet=manquement#ecrivez-nous`
>   (formulaire de contact, objet « Signaler un manquement », traité de façon confidentielle) ;
> - l'**enquête** (« Donner votre avis ») et les **résultats** du Baromètre ne sont pas ouverts : les pages affichent un
>   message d'attente (constantes `ENQUETE_OUVERTE` et `RESULTATS_PUBLIES` à `false` dans `src/lib/barometre.ts`) ;
> - l'**alerte aux MPME** et les adresses `carriere@`, `appels.offres@` et `protection.donnees@generationcontenulocal.cd`
>   dépendent de la messagerie : l'alerte part par courriel (canal `EMAIL`), qui ne part pas tant que l'envoi depuis le
>   serveur est refusé par la messagerie LWS (§25.9) ; l'existence des trois boîtes est à faire confirmer par la
>   direction (le courrier entrant du domaine fonctionne depuis l'ajout de l'enregistrement de messagerie chez
>   Cloudflare).

## 24.1 Baromètre citoyen de l'acceptabilité (`backend/doleances`)

### Objet

Le Baromètre donne aux habitants des villes et des territoires où opèrent les grandes entreprises (mine, usine,
chantier, plantation, supermarché, grand magasin) trois façons d'agir : **faire entendre leur voix** (signaler une
mauvaise pratique, une promesse non tenue, ou saluer une bonne pratique), **donner leur avis** (enquête annuelle) et
**consulter les résultats** (indicateurs par entreprise et par province, puis l'Index public des Licences Sociales
d'Opérer, dont la première édition sera dévoilée le 30 juin 2028, chapitre 22).

Techniquement, « Faire entendre votre voix » est l'ancien formulaire de doléances : même application Django
(`backend/doleances`), même table `grievances`, même adresse d'API `/api/v1/doleances` (l'application mobile des
brigades continue de l'appeler). Les signalements restent comptés dans le critère IAC `AC5.1` du moteur d'arbitrage
(chapitre 7).

### Modèle de données (migration `doleances/0004_barometre_citoyen.py`)

| Champ de `Grievance` | Avant le 14 novembre 2026 | Depuis |
|---|---|---|
| `entity` | concession obligatoire (`arb_entities`) | **facultative** (`null=True`) : concession ou donneur d'ordre enregistré |
| `other_entity` | absent | nom libre (200 caractères) quand le citoyen choisit « Autre entreprise ou site » |
| `chefferie` | 120 caractères | 200 caractères : « Province, ville ou territoire, commune, quartier, chefferie ou village » (nom de colonne historique) |
| `photo` | absent | pièce `documents.Document` facultative (`SET_NULL`), confidentialité `CONFIDENTIAL` |
| `category` | 7 codes | 10 codes (tableau ci-dessous) |
| `status` | libellés « Reçue », « Prise en compte », « Résolue », « Non recevable » | mêmes codes, libellés alignés sur les étapes publiques |

Contrainte `grievance_entity_or_other` : `entity` renseignée **ou** `other_entity` non vide. La propriété
`entity_label` renvoie le nom de l'entité ou, à défaut, le nom libre ; c'est ce que l'API expose dans `entityName`.

Les dix catégories (`GrievanceCategory`, libellés de la note mot pour mot) :

| Code | Libellé |
|---|---|
| `EMPLOI` | Emploi local |
| `SALAIRES` | Salaires et conditions de travail |
| `SOUS_TRAITANCE` | Sous-traitance et achats locaux |
| `PRETE_NOM` | Prête-nom |
| `ENGAGEMENTS` | Engagements envers la communauté |
| `ENVIRONNEMENT` | Environnement et santé |
| `TERRES` | Terres et ressources |
| `SECURITE` | Sécurité et respect des personnes |
| `BONNE_PRATIQUE` | Bonne pratique à saluer |
| `AUTRE` | Autre |

Correspondance des anciennes catégories, appliquée par la migration (`RunPython`) et, à l'entrée de l'API, par
`LEGACY_CATEGORIES` (`doleances/models.py`) et le champ `CategoryField` (`doleances/api.py`) :

| Ancien code | Ancien libellé | Nouveau code |
|---|---|---|
| `EAU` | Eau et santé | `ENVIRONNEMENT` |
| `NUISANCES` | Nuisances, pollution, tirs de mines | `ENVIRONNEMENT` |
| `INFRASTRUCTURES` | Ouvrages RSE (écoles, forages, routes) | `ENGAGEMENTS` |
| `EMPLOI`, `TERRES`, `SECURITE`, `AUTRE` | libellés plus étroits | même code, libellé élargi |

La conversion à l'entrée de l'API sert aux dépôts encore en file d'attente dans les anciennes versions de
l'application des brigades : l'application Flutter (`mobile/lib/data/models.dart`, `mobile/README.md`) propose
toujours l'ancienne liste et n'a pas été mise à jour dans ce lot. Un dépôt `EAU` reçu de l'application est donc
enregistré en `ENVIRONNEMENT`.

Retour arrière de la migration : les nouvelles catégories retombent sur la plus proche de l'ancienne liste
(`ENVIRONNEMENT` vers `NUISANCES`, `ENGAGEMENTS` vers `INFRASTRUCTURES`, `SALAIRES` et `SOUS_TRAITANCE` vers `EMPLOI`,
`PRETE_NOM` et `BONNE_PRATIQUE` vers `AUTRE`) ; il est **refusé** dès qu'un signalement vise une entreprise hors liste
(`entity` vide).

Statuts (`GrievanceStatus`) et ce que voit chacun :

| Code | Libellé des tableaux de bord | Étape montrée au citoyen (`grievance-tracker.tsx`) |
|---|---|---|
| `RECEIVED` | Réception | Réception |
| `ACKNOWLEDGED` | Pris en compte par l'entreprise | Transmission |
| `IN_PROGRESS` | En traitement | Transmission |
| `RESOLVED` | Clôture : résolu | Clôture |
| `REJECTED` | Clôture : non recevable | Clôture |

La page de suivi affiche les quatre étapes de la note (réception, transmission, réponse de l'entreprise, clôture),
avec leur date quand elle existe. Les transitions autorisées et la réponse motivée obligatoire pour clore sont
inchangées (chapitre 7, section 7.8.2).

### Photo jointe

`doleances/services.py` (`_store_photo`, `photo`) reprend la chaîne de téléversement de « Signaler une sollicitation
suspecte » (chapitre 23) : JPEG, PNG ou PDF, 10 Mo au plus (`PHOTO_MAX_BYTES`, borné par `MAX_UPLOAD_SIZE_BYTES`), type
réel vérifié, neutralisation, chiffrement au repos, analyse antivirale. Le propriétaire technique du document est le
premier administrateur actif (le citoyen n'a pas de compte) ; sans administrateur actif, le dépôt avec photo est refusé
(409) et le citoyen est invité à envoyer son signalement sans photo.

La photo n'est **jamais transmise à l'entreprise visée** : `GET /doleances/<id>/photo` exige `grievance:manage-all`
(rôle `ADMIN` seul depuis la décision du 14 novembre 2026, voir l'encadré plus bas), renvoie 409 tant que l'analyse antivirale n'est pas terminée, et chaque téléchargement est journalisé
(`grievance.photo`). L'API de liste n'expose que `hasPhoto`. Côté entreprise, l'écran indique seulement « Une photo est
jointe ; elle reste consultable par le Programme seulement », ce qui correspond désormais aux droits réels.

### Routes (`doleances/urls.py`, préfixe `/api/v1`)

| Route | Accès | Règles |
|---|---|---|
| `POST /doleances` | public (ALTCHA, 5 dépôts / 10 min / IP) ou brigade (`grievance:submit`) | JSON ou `multipart/form-data` (champ `photo`) ; `entityId` (liste `GET /doleances/concessions`) **ou** `otherEntity` ; corps de plus de 10 Mo refusé d'emblée (413) |
| `GET /doleances/concessions` | public, 60 / min / IP | concessions et donneurs d'ordre proposés dans « Entreprise ou site concerné » |
| `GET /doleances/suivi/<code>` | public, 60 / min / IP | code `DOL-XXXX-XXXX` ; ni description, ni contact, ni photo |
| `GET /doleances` | `grievance:manage-own` ou `grievance:manage-all` | signalements visibles du compte |
| `POST /doleances/<id>/traiter` | idem | verrou sur la seule ligne du signalement (`select_for_update(of=("self",))`, l'entité étant une jointure externe) |
| `GET /doleances/<id>/photo` | `grievance:manage-all` | voir plus haut |
| `GET /doleances/statistiques` | idem | indicateurs de traitement (critère IAC `AC5.1`) |

Qui traite quoi :

- l'**entreprise concernée** (rôle `PRINCIPAL`, permission `grievance:manage-own`) voit et traite les signalements qui
  visent ses concessions, dans « Baromètre citoyen » de son espace (`/tableau-de-bord/donneur-ordre/doleances`, titre
  « Baromètre citoyen : signalements ») ;
- la permission `grievance:manage-all`, détenue par le seul rôle `ADMIN`, donne accès à tous les signalements, y
  compris ceux qui visent une entreprise hors liste (qu'aucune entreprise ne peut traiter : le Programme les traite
  lui-même), et aux photos. L'administration du Programme les traite dans `/admin/barometre` (menu « Baromètre
  citoyen » de l'administration, `src/app/(dashboard)/admin/barometre/page.tsx`, même composant `GrievancesPanel` que
  l'espace de l'entreprise, avec la colonne de l'entreprise visée et le lien de la photo).
- le profil d'autorité « Régulateur (ARSP / Mines) » (rôle technique `REGULATOR`) ne lit plus les signalements :
  la permission `grievance:manage-all` lui a été retirée (`core/permissions.py`), et la page
  `/tableau-de-bord/regulateur/doleances` ainsi que son entrée de menu ont été supprimées.

> [!ATTENTION]
> Décision du client du 14 novembre 2026 (commits 12a4590 et e6f9b6e). Les signalements du Baromètre et leurs photos
> sont lus par le Programme seul (`ADMIN`, écran `/admin/barometre`). L'entreprise concernée voit et traite ses
> signalements sans photo ni coordonnées du citoyen. Aucun autre profil, y compris « Régulateur (ARSP / Mines) », n'y a
> accès. Toute route de l'API protégée par `grievance:manage-all` répond 403 pour les autres rôles.

### Front

| Adresse | Fichier | Contenu |
|---|---|---|
| `/barometre` | `src/app/(public)/barometre/page.tsx` | accueil de la rubrique : « Votre voix pèse », ce que votre voix change, trois façons d'agir, catégories, règles, questions fréquentes, lien vers le canal d'alerte éthique |
| `/barometre/faire-entendre-votre-voix` | `barometre/faire-entendre-votre-voix/page.tsx`, `src/components/doleances/grievance-form.tsx` | formulaire sans compte : entreprise ou site (liste, ou « Autre entreprise ou site » avec nom libre), lieu, catégorie, description (20 caractères au moins), contact facultatif chiffré, photo facultative ; code de suivi affiché et bouton « Suivre mon dossier » |
| `/barometre/donner-votre-avis` | `barometre/donner-votre-avis/page.tsx` | présentation de l'enquête ; tant que `ENQUETE_OUVERTE` est faux : « La première enquête du Baromètre sera bientôt ouverte » et inscription à la lettre d'information existante (double consentement) |
| `/barometre/resultats` | `barometre/resultats/page.tsx` | tant que `RESULTATS_PUBLIES` est faux : message d'attente et renvoi vers l'Index public des LSO |
| `/admin/barometre` | `src/app/(dashboard)/admin/barometre/page.tsx`, `src/components/arbitrage/grievances.tsx` | écran du Programme (rôle `ADMIN`) : indicateurs, tous les signalements, filtre par statut, traitement, téléchargement de la photo |
| `/barometre/suivi` | `barometre/suivi/page.tsx`, `src/components/doleances/grievance-tracker.tsx` | suivi par code (`?code=DOL-…`), quatre étapes ; page non indexée |

Composants partagés : `src/components/barometre/barometre-blocks.tsx` (navigation de la rubrique, encadrés),
`src/lib/barometre.ts` (adresses, titre, constantes d'ouverture, lien d'alerte éthique, numéro `+243 82 999 0005` de
l'encadré « Gratuit, toujours »). Les tableaux de bord utilisent `src/components/arbitrage/grievances.tsx` et
`src/lib/arbitrage.ts` (`GRIEVANCE_CATEGORY_LABELS`, `GRIEVANCE_STATUS_LABELS`).

Menu et pied de page : dans le menu « Participer » (`navbar.tsx`), l'entrée « Baromètre citoyen de l'acceptabilité »
et, en retrait, ses trois entrées ; dans le groupe « Plateforme » du pied de page (`footer.tsx`), le lien « Baromètre
citoyen de l'acceptabilité » remplace l'ancien lien de dépôt des doléances, au même emplacement. Le plan du
site (`src/lib/seo.ts`) contient l'accueil et les trois entrées, pas la page de suivi.

Redirections permanentes (`next.config.ts`, code 301) : `/doleances` vers `/barometre/faire-entendre-votre-voix`,
`/doleances/suivi` vers `/barometre/suivi`. La chaîne de requête est transmise : un ancien lien
`/doleances/suivi?code=DOL-…` reste valable.

![Figure : Accueil de la rubrique Baromètre citoyen de l'acceptabilité (/barometre)](images/barometre.png)

![Figure : Formulaire « Faire entendre votre voix » (/barometre/faire-entendre-votre-voix) : entreprise ou site, lieu, catégorie, description, contact et photo facultatifs](images/barometre-faire-entendre.png)

![Figure : Suivi d'un dossier par son code (/barometre/suivi) : les quatre étapes publiques](images/barometre-suivi.png)

![Figure : Accusé du dépôt : code de suivi DOL et lien « Suivre mon dossier » ; signalement de démonstration](images/barometre-envoye.png)

![Figure : Écran du Programme « Baromètre citoyen : signalements » (/admin/barometre, compte d'administration) : indicateurs, concessions enregistrées et « Autre entreprise ou site », lien de la photo jointe ; données de démonstration](images/barometre-signalements-programme.png)

## 24.2 Page Appels d'offres (`backend/appels_offres`)

### Objet

La page `/appels-d-offres` remplace « Actualités » au même emplacement du menu principal. Deux sous-rubriques, ouvertes
par des ancres en haut de page :

- **A. « Jobs, carrières et stages »** (`#jobs-carrieres-stages`) : candidatures spontanées, emplois et stages,
  volontariat, comment candidater, bloc **« Offres en cours »** ;
- **B. « Appels d'offres »** (`#appels-d-offres`) : achats du Programme (principes, qui peut répondre, comment répondre,
  documents généralement demandés, réclamations), bloc **« Appels en cours »**.

Les textes de la note sont repris à l'identique ; ses encadrés « Instructions pour le développeur » et « Note pour
l'intégration » ne sont pas publiés.

### Modèle de données (migration `appels_offres/0001_initial.py`)

| Modèle (table) | Contenu |
|---|---|
| `Publication` (`appels_offres_publications`) | `reference` unique, `objet`, `rubrique` (`CARRIERES`, `ACHATS`), `type_publication`, description, date de publication, date limite des questions (rubrique B), date et heure limites de dépôt, `dossier` (pièce `documents.Document`) et son libellé, `domaines` visés par l'alerte (référentiel `matching.domains`, vide = tous les secteurs), résultat d'attribution et date, `est_publie`, `publie_le`, `alerte_envoyee_le`, `alerte_destinataires`, auteur |
| `QuestionReponse` (`appels_offres_questions`) | question reçue par écrit et sa réponse, publiées pour tous les candidats (principe d'égalité) |

Types par rubrique (`TYPES_PAR_RUBRIQUE`) : `CARRIERES` : Emploi, Stage, Volontariat ; `ACHATS` : Appel d'offres,
Demande de cotation, Appel à manifestation d'intérêt, Résultats d'attribution. Un type hors de sa rubrique est refusé.

**Statut calculé, jamais stocké** (`services.statut`) : « Attribué » si un résultat d'attribution est publié (ou si la
publication est de type Résultats d'attribution), « Clôturé » dès que la date et l'heure limites de dépôt sont
passées, « En cours » sinon. Les dates se saisissent et s'affichent en heure de Kinshasa.

### Dossier à télécharger

`attach_dossier` exige un PDF (`%PDF`) et le fait passer par la chaîne des documents (type réel, PDF reconstruit,
chiffrement au repos, antivirus) avec la confidentialité `PUBLIC`. `GET /appels-d-offres/<id>/dossier` le sert sans
compte, gratuitement (30 requêtes par minute et par IP), seulement si la publication est en ligne et le fichier sain ;
404 dans tous les autres cas.

### Alerte aux MPME selon leur secteur

À la **première** mise en ligne d'un appel de la rubrique B qui ouvre une mise en concurrence (Appel d'offres,
Demande de cotation, Appel à manifestation d'intérêt), `planifier_alerte` programme la tâche Celery
`appels_offres.tasks.alerter_mpme` après validation de la transaction. `envoyer_alerte` verrouille la ligne et n'envoie
qu'une fois :

- destinataires : comptes actifs de rôle `SME` dont le secteur croise les `domaines` de l'appel (tous si aucun domaine
  n'est visé). Le secteur d'une MPME est lu dans sa déclaration « Services et compétences » (domaines, et domaines des
  guichets déclarés), sinon dans le secteur de sa fiche entreprise (même règle que le routage des sujets,
  `sujets.capacite.cles_routage`) ;
- message : référence, objet, dates limites, lien vers la page, et rappel que les dossiers et la participation sont
  gratuits et que le Programme ne demande jamais d'argent ;
- canal : **courriel** (`NotificationChannel.EMAIL`) ; le nombre de destinataires et la date sont enregistrés, et
  l'envoi est journalisé (`appel_offre.alerte_mpme`).

En l'absence de serveur de messagerie, l'alerte est enregistrée mais n'atteint personne : il n'y a pas de doublon
dans la cloche de la plateforme.

### Routes (`appels_offres/urls.py`, préfixe `/api/v1`)

| Route | Accès | Rôle |
|---|---|---|
| `GET /appels-d-offres` | public (limite des lectures publiques) | publications en ligne, filtres rubrique, type et statut |
| `GET /appels-d-offres/<id>/dossier` | public, 30 / min / IP | dossier PDF |
| `GET`, `POST /admin/appels-d-offres` | `appel-offre:manage` | liste (avec référentiels) et création, hors ligne par défaut |
| `PATCH`, `DELETE /admin/appels-d-offres/<id>` | idem | modification, mise en ligne ou retrait, attribution ; suppression |
| `POST /admin/appels-d-offres/<id>/dossier` | idem | dépôt du PDF |
| `POST /admin/appels-d-offres/<id>/questions`, `DELETE …/questions/<question_id>` | idem | questions et réponses publiées |

Permission (`core/permissions.py`) : `appel-offre:manage` est donnée au seul rôle `ADMIN`, faute de rôle interne
dédié aux achats (à confier à un futur rôle « achats » si le Programme en crée un). Chaque écriture est journalisée
(`appel_offre.*`, état avant et après).

### Chargement de l'offre du Corps des Pionniers

La commande `manage.py load_appels_offres` publie l'appel `GCL-AC-PIONNIERS-2026` (rubrique A, type Volontariat :
120 volontaires experts et bénévoles, 80 en RDC et 40 dans la diaspora, répartis en six pôles), date de publication
20 novembre 2026, date limite de dépôt 18 décembre 2026 à 23 h 59 (heure de Kinshasa), avec son PDF
(`backend/appels_offres/dossiers/`). Elle est idempotente (une publication enregistrée n'est jamais réécrite ; seul un
dossier manquant est joint) et exige un compte `ADMIN` actif, propriétaire du PDF ; sans lui, rien n'est chargé.
`infra/vps-mono/release.sh` la lance à chaque mise en production (« Offres de la page Appels d'offres »), sans
bloquer le déploiement en cas d'échec. Le même document est publié par son code sur `/ressources/GCL-AC-PIONNIERS-2026`
(`src/lib/resource-codes.ts`) et dans `public/telechargements/`.

> [!ATTENTION]
> L'objet de l'offre, repris à l'identique du tableau A.6 de la note, contient un tiret long (texte du client, dans
> `load_appels_offres.py`) : il s'affiche sur la page publique. À modifier dans l'administration si la règle « pas de
> tiret long » doit s'appliquer aussi à ce texte.

### Front

| Adresse | Fichier | Contenu |
|---|---|---|
| `/appels-d-offres` | `src/app/(public)/appels-d-offres/page.tsx` (rendu dynamique), `src/components/public/publications-block.tsx`, `src/lib/appels-offres.ts` | deux sous-rubriques, blocs « Offres en cours » et « Appels en cours » (filtres par type et statut, dossier, questions et réponses, résultat d'attribution) ; adresses `carriere@`, `appels.offres@` et `protection.donnees@generationcontenulocal.cd` |
| `/admin/appels-d-offres` | `src/app/(dashboard)/admin/appels-d-offres/page.tsx` | menu « Appels d'offres et emplois » : créer hors ligne, joindre le PDF, mettre en ligne, répondre aux questions, publier l'attribution, retirer |

Redirection permanente (`next.config.ts`, code 301) : la liste `/actualites` vers `/appels-d-offres` ; le plan du site
cite `/appels-d-offres` (fréquence hebdomadaire). L'administration des articles (`/admin/actualites`, API `/actualites`)
existe toujours. Depuis le 19 novembre 2026, la page `/actualites/<slug>` est rétablie : les articles publiés, cités par
l'accueil, se lisent de nouveau (§26.6) ; la redirection `/actualites/<…>` a été retirée.

Depuis le 19 novembre 2026, la page **Carrières et engagement** (`/carrieres`, §26.3) porte le formulaire de
candidature en ligne : la partie A renvoie vers elle, chaque offre en cours a un bouton « Postuler sur la page
Carrières », et les offres portent leur entité, leur service et leur zone.

![Figure : Page Appels d'offres (/appels-d-offres) : boutons d'accès aux deux sous-rubriques et début de la partie A « Jobs, carrières et stages »](images/appels-d-offres.png)

![Figure : Bloc « Offres en cours » : filtres par type et statut, offre GCL-AC-PIONNIERS-2026 et son PDF ; l'objet reprend le texte du client avec un tiret long](images/offres-en-cours.png)

![Figure : Administration de la page Appels d'offres (/admin/appels-d-offres, menu « Appels d'offres et emplois ») : nouvelle publication et offre GCL-AC-PIONNIERS-2026 en ligne. Poste de développement : antivirus non branché (mention NOT_SCANNED) et entrées Sujets visibles dans le menu, fermées en production](images/admin-appels-d-offres.png)

```mermaid
%% Figure : Cycle d'une publication de la page Appels d'offres
flowchart LR
  A[Création hors ligne<br/>POST /admin/appels-d-offres] --> B[Dossier PDF<br/>contrôlé, chiffré, antivirus]
  B --> C[Mise en ligne<br/>est_publie]
  C -->|1re mise en ligne d'un appel B| D[Tâche alerter_mpme<br/>courriel aux MPME du secteur]
  C --> E[Questions et réponses<br/>publiées pour tous]
  C --> F{Statut calculé}
  F -->|date limite à venir| G[En cours]
  F -->|date limite passée| H[Clôturé]
  F -->|résultat publié| I[Attribué]
```

## 24.3 Tests

- Back : `backend/doleances/tests/test_api.py` (catégories, « Autre entreprise ou site », photo et droits de lecture),
  `backend/doleances/tests/test_migration_0004.py` (correspondance des anciennes catégories, aller et retour),
  `backend/appels_offres/tests/test_appels_offres.py` (statut, dossier public, alerte unique, permissions).
- Front : `src/lib/appels-offres.test.ts` ; parcours E2E `tests/e2e/barometre-citoyen.spec.ts` et
  `tests/e2e/appels-offres.spec.ts`.
