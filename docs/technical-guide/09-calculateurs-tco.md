# 9. Calculateurs TCO

Ce chapitre décrit le module `backend/tco` : les **calculateurs de coût total
de possession** (*Total Cost of Ownership*) mis à la disposition des donneurs
d'ordre, des MPME et des étudiants-chercheurs, leurs dossiers versionnés et
signés, et l'examen de ces dossiers par le **Jury Spécial**.

Les calculateurs ont été ajoutés à la demande du client et remplacent, depuis
le 11 octobre 2026, la fonctionnalité d'appels d'offres et de dépouillement
TCO du moteur d'arbitrage, retirée à la même date (§7.6). Ils reprennent la
logique de calcul des trois prototypes HTML fournis par le Programme
(`docs/tco/prototypes/`), qui restent la **référence des formules** mais ne
sont pas livrés tels quels.

Le détail des formules onglet par onglet, des conventions numériques, des
blocs du rapport et du schéma des formulaires est dans
[`docs/tco/moteur-tco.md`](../tco/moteur-tco.md) ; ce chapitre en donne la vue
d'architecture, de données, de droits et d'exploitation.

## 9.1 Vue d'ensemble

| Outil | Prototype de référence | Onglets | Utilisateurs |
|---|---|---|---|
| `DO` : Calculateur TCO, donneur d'ordre | `calculateur_tco_gcl.html` | `equip` (Équipement, 3 offres), `intrant` (Intrant ou fourniture récurrente), `service` (Service ou consultance) | Donneurs d'ordre (`PRINCIPAL`), entreprises (`COMPANY`) |
| `PME` : Argumentaire TCO, MPME | `argumentaire_tco_pme_gcl.html` | `equip`, `intrant`, `service`, `imp` (MPME importatrice) | MPME (`SME`) |
| `ETU` : Calculateur de viabilité, étudiants-chercheurs | `viabilite_chercheurs_gcl.html` | `etu` (Fiche de viabilité, variantes bien ou service) | Étudiants (`STUDENT`), chercheurs (`RESEARCHER`) |

Principe directeur : **un calcul n'existe qu'à un seul endroit**, le moteur
Python `tco/engine`. Le portail, l'API, l'export CSV et le rapport PDF
affichent ce que le moteur renvoie, y compris les phrases de verdict ; aucun
écran ne recalcule.

```mermaid
flowchart LR
    U[Porteur : DO, MPME, étudiant, chercheur] -->|hypothèses| API["API /api/v1/tco"]
    API --> S["tco/services.py<br/>droits, versions, signature"]
    S <-->|hypothèses, paramètres / résultats, rapport| E["tco/engine<br/>moteur pur"]
    S --> DB[(Tables tco_*<br/>ajout seul)]
    S -->|soumission| J[Jury Spécial]
    J -->|commentaires, décision| S
    ENC[Encadreur, centre de recherche] -->|lecture, commentaires| S
    ADM[Administration] -->|paramètres, taux BCC| S
    S --> X["exports.py (CSV)<br/>pdf.py (PDF + QR)"]
    X -.->|QR code| V["/tco/verification/&lt;empreinte&gt;<br/>page publique"]
```

| Fichier | Rôle |
|---|---|
| `backend/tco/engine/` | Moteur pur, sans dépendance Django : schémas de formulaire, normalisation des saisies, calcul, rapport (`__init__.py` en expose l'API : `TOOLS`, `form_schema`, `blank`, `example`, `normalize`, `compute`, `to_usd`) |
| `backend/tco/engine/jsnum.py` | Arithmétique et mise en forme « comme JavaScript » (`parseFloat`, `Math.round`, `Intl.NumberFormat("fr-FR")`) |
| `backend/tco/engine/fingerprint.py` | JSON canonique et SHA-256 identiques au prototype |
| `backend/tco/models.py` | Paramètres, taux, dossiers, versions, signatures, commentaires, décisions |
| `backend/tco/access.py` | Périmètre de lecture (anti-BOLA), dont `supervised_dossier_ids()` |
| `backend/tco/services.py` | Règles métier : versions, concurrence, soumission, Jury, paramètres, taux |
| `backend/tco/api.py`, `urls.py`, `schemas.py` | Routes `/api/v1/tco` et contrat OpenAPI (étiquettes « Calculateurs TCO » et « Calculateurs TCO - Administration ») |
| `backend/tco/exports.py`, `pdf.py`, `fonts/` | Export CSV ; rapport PDF (reportlab, police DejaVu Sans embarquée) |
| `backend/tco/tasks.py` | Mise à jour automatique du taux BCC (désactivée par défaut) |
| `backend/tco/sharing.py` | Partage d'un argumentaire MPME avec un donneur d'ordre, duplication et comparaison de versions (§9.13) |
| `backend/tco/prefill.py` | Pré-remplissage d'un nouveau dossier depuis le profil du porteur (§9.13) |
| `backend/tco/migrations/` | `0001` modèles · `0002` déclencheurs « ajout seul » · `0003` paramètres de référence v1 · `0004_jury_special_tco_shares` libellé « Soumis au Jury Spécial » du statut `SUBMITTED` et table `tco_shares` |
| `backend/tco/tests/` | Parité avec les prototypes, moteur, API, partage (`test_sharing.py`) ; fixtures dorées |

## 9.2 Rôles, permissions et espaces

Les permissions sont déclarées dans `backend/core/permissions.py`
(`ROLE_PERMISSIONS`) ; l'outil accessible dépend de la permission
`tco:use-*` (`tco/services.TOOL_PERMISSIONS`).

| Permission | Rôles | Ce qu'elle ouvre |
|---|---|---|
| `tco:use-do` | `PRINCIPAL`, `COMPANY`, `TECH_HOLDER` | Calculateur DO : aperçu, dossiers, versions, soumission ; le détenteur de technologie s'en sert pour simuler une production locale sous licence (chapitre 11) |
| `tco:use-pme` | `SME` | Argumentaire MPME |
| `tco:use-etu` | `STUDENT`, `RESEARCHER` | Fiche de viabilité ; rattachement d'un dossier à sa propre candidature |
| `tco:read-supervised` | `PROFESSOR`, `RESEARCH_CENTER` | Lecture et commentaire des dossiers rattachés à une candidature qu'ils encadrent (accord accepté) |
| `tco:review` | `JURY` | Lecture des dossiers soumis, en correction ou acceptés ; commentaires ; décision |
| `tco:read-all` | `ADMIN` | Lecture des dossiers soumis, en correction ou acceptés |
| `tco:configure` | `ADMIN` | Paramètres de référence versionnés, saisie du taux de change |

Le rôle `JURY` (membre du Jury Spécial) n'est pas auto-inscriptible : il est
attribué par un administrateur (`POST /api/v1/admin/users/<id>/roles`).

**Périmètre de lecture** (`tco/access.py`, `can_view`) :

| Qui | Voit | Écrit |
|---|---|---|
| Porteur (permission de l'outil) | Ses dossiers, quel que soit leur statut | Versions (brouillon, correction demandée), soumission, commentaires |
| Jury (`tco:review`) | Dossiers `SUBMITTED`, `CHANGES_REQUESTED`, `ACCEPTED` | Commentaires, décision |
| Administration (`tco:read-all`, `tco:configure`) | Mêmes statuts que le Jury | Paramètres, taux |
| Encadrement (`tco:read-supervised`) | Dossiers rattachés (`TcoDossier.application`) à une candidature portant un accord `ACCEPTED` dont il est l'encadreur, ou membre du centre de recherche (`access.supervised_dossier_ids`) | Commentaires |
| Donneur d'ordre destinataire (`PRINCIPAL` ou `COMPANY`) | Argumentaires MPME partagés avec lui et non révoqués (`access.is_shared_with`), quel que soit leur statut | Commentaires (qualité « Donneur d'ordre destinataire ») |

Un brouillon jamais soumis n'est visible que de son porteur et de son
encadrement. Un dossier hors périmètre répond **404** et non 403, pour ne pas
en révéler l'existence. Seul le titulaire d'une candidature peut y rattacher un
dossier (`applicationId`, 403 sinon).

**Espaces du portail.** Les écrans consomment exclusivement l'API de ce
chapitre :

| Espace | Rôle | Contenu |
|---|---|---|
| `/tableau-de-bord/donneur-ordre/tco` | `PRINCIPAL` | Calculateur DO et dossiers du donneur d'ordre |
| `/entreprise/tco` | `COMPANY` | Calculateur DO de l'entreprise ; liste « Argumentaires partagés par des MPME » (`scope=shared`) |
| `/detenteur/tco` | `TECH_HOLDER` | Calculateur DO du détenteur de technologie |
| `/tableau-de-bord/pme/tco` | `SME` | Argumentaire TCO de la MPME |
| `/etudiant/viabilite`, `/chercheur/viabilite` | `STUDENT`, `RESEARCHER` | Fiche de viabilité, rattachable à une candidature |
| `/professeur/viabilite`, `/centre-recherche/viabilite` | `PROFESSOR`, `RESEARCH_CENTER` | Fiches des mémoires encadrés (lecture, commentaires) |
| `/jury` | `JURY` | File des dossiers soumis, commentaires, décision |
| `/admin/tco`, `/admin/tco/parametres`, `/admin/tco/taux-change` | `ADMIN` | Dossiers soumis, versions des paramètres de référence, taux de change |
| `/tco/verification/[fingerprint]` | public | Vérification d'une version par son empreinte (QR code du PDF) |

## 9.3 Modèle de données

```mermaid
erDiagram
    users ||--o{ tco_dossiers : "porteur"
    applications |o--o{ tco_dossiers : "application_id (facultatif)"
    tco_dossiers ||--o{ tco_versions : "versions"
    tco_parameter_sets ||--o{ tco_versions : "paramètres utilisés"
    tco_exchange_rates |o--o{ tco_versions : "taux figé"
    tco_versions ||--o| tco_signatures : "signature"
    tco_dossiers ||--o{ tco_comments : ""
    tco_versions |o--o{ tco_comments : "version commentée"
    tco_dossiers ||--o{ tco_reviews : "décisions du Jury"
    tco_versions ||--o{ tco_reviews : ""
    tco_dossiers ||--o{ tco_shares : "partages (MPME)"
    users ||--o{ tco_shares : "destinataire"
```

| Modèle (table) | Contenu | Points notables |
|---|---|---|
| `ReferenceParameterSet` (`tco_parameter_sets`) | `version` (unique), `values` JSON, note, auteur, date, `is_active` | Un seul jeu actif (contrainte partielle `uniq_active_tco_parameter_set`) ; déclencheur `tco_parameter_sets_immutable` : seul `is_active` peut changer, suppression interdite |
| `ExchangeRate` (`tco_exchange_rates`) | Date, taux (CDF pour 1 USD, `DECIMAL(18,6)`), source `BCC_MANUAL` ou `BCC_AUTO`, note, auteur | Unicité (date, source) ; sert à la conversion et à l'affichage, **jamais au calcul** |
| `TcoDossier` (`tco_dossiers`) | Porteur, outil (`DO`, `PME`, `ETU`), onglet, titre, statut, `application_id` facultatif, date de soumission | Seule table du module modifiable (statut) ; index (porteur, statut) et (statut) |
| `TcoVersion` (`tco_versions`) | Numéro, hypothèses et finances normalisées, devise de saisie, taux figé (référence, valeur, date, source), jeu de paramètres et son numéro, **résultats calculés**, empreinte (unique), `changes` (différences avec la version précédente), note, nom et organisation de l'auteur | Unicité (dossier, numéro) ; **ajout seul** |
| `TcoSignature` (`tco_signatures`) | Version (1-1), signataire, nom, organisation, date, empreinte, texte de la déclaration | **Ajout seul** |
| `TcoComment` (`tco_comments`) | Dossier, version facultative, auteur, qualité (« Porteur du dossier », « Jury Spécial », « Encadrement », « Administration »), texte, champ commenté (`field_path`, ex. `hypotheses.offers[1].prix`) | **Ajout seul** |
| `TcoReview` (`tco_reviews`) | Dossier, version, membre du Jury, décision `REQUEST_CHANGES` ou `ACCEPT`, motif | **Ajout seul** |
| `TcoShare` (`tco_shares`) | Dossier (PROTECT), destinataire, nom du destinataire, auteur du partage, date, `revoked_at`, `revoked_by` | Contrainte partielle `uniq_active_tco_share` : un seul partage non révoqué par (dossier, destinataire) ; la révocation est une date, la ligne est conservée (migration `tco/0004`) |

**Ajout seul imposé par la base.** La migration `tco/0002_append_only` pose
sur `tco_versions`, `tco_signatures`, `tco_comments` et `tco_reviews` un
déclencheur `BEFORE UPDATE OR DELETE` (fonction `tco_append_only()`) qui
rejette toute modification ou suppression, y compris depuis l'application.
Toutes les références qui portent une preuve sont en `on_delete=PROTECT`. Une
« modification » d'hypothèses est donc toujours une nouvelle version ; une
correction de commentaire, un nouveau commentaire.

Chaque version enregistre le jeu de paramètres utilisé (`parameter_set`,
`params_version`) et les résultats calculés à ce moment : une version calculée
avec la v1 continue d'afficher la v1 après publication d'une v2.

Types de notification ajoutés (`core.enums.NotificationType`) :
`TCO_SUBMITTED`, `TCO_COMMENTED`, `TCO_CHANGES_REQUESTED`, `TCO_ACCEPTED`
(canal in-app).

## 9.4 Cycle de vie d'un dossier

```mermaid
stateDiagram-v2
    [*] --> DRAFT : POST /tco/dossiers
    DRAFT --> DRAFT : nouvelle version
    DRAFT --> SUBMITTED : soumission signée (dernière version)
    SUBMITTED --> CHANGES_REQUESTED : Jury, REQUEST_CHANGES (motif ≥ 10 car.)
    SUBMITTED --> ACCEPTED : Jury, ACCEPT
    CHANGES_REQUESTED --> CHANGES_REQUESTED : nouvelle version
    CHANGES_REQUESTED --> SUBMITTED : nouvelle soumission signée
    ACCEPTED --> [*]
```

- **Aperçu sans enregistrement** : `POST /tco/calcul` calcule et renvoie le
  rapport sans rien écrire (limite propre de 120 requêtes/min).
- **Une sauvegarde = une nouvelle version** (`services.save_version`), seulement
  par le porteur, seulement en `DRAFT` ou `CHANGES_REQUESTED` (409 sinon : le
  dossier soumis est figé).
- **Concurrence optimiste** : le client envoie `baseVersion` (numéro de la
  dernière version connue, 0 au départ) ; si une version plus récente existe,
  409 `CONFLICT` avec `error.details.latestVersion`. Le dossier est verrouillé
  (`select_for_update`) le temps de l'écriture.
- **Historique** : chaque version porte `changes = [{path, label, old, new}]`
  par rapport à la précédente (libellés du schéma, « libellé : colonne » pour
  les matrices ; paramètres financiers, devise et taux inclus) ;
  `GET /historique` les aplatit avec l'auteur et la date.
- **Soumission** (`services.submit`) : déclaration obligatoire
  (`declaration: true`), seule la dernière version est soumissible ;
  l'empreinte est **recalculée** et comparée à celle enregistrée (§9.5) ;
  création de la `TcoSignature` ; dossier `SUBMITTED` ; notification
  `TCO_SUBMITTED` à tous les membres actifs du Jury.
- **Examen** : le Jury commente (éventuellement sur une version et un champ) et
  décide (`services.decide`, dossier `SUBMITTED` seulement) : demande de
  correction motivée (dossier rouvert au porteur, `TCO_CHANGES_REQUESTED`) ou
  acceptation (`TCO_ACCEPTED`, état final). Un commentaire notifie le porteur,
  ou, s'il vient du porteur, les autres participants (`TCO_COMMENTED`).
- **Journal d'audit** : `tco.dossier_created`, `tco.version_saved`,
  `tco.version_submitted`, `tco.fingerprint_mismatch`, `tco.comment_added`,
  `tco.decision`, `tco.parameters_published`, `tco.exchange_rate_recorded`.

Texte de la déclaration signée (`services.DECLARATION`) : « Je certifie que
les hypothèses de cette version sont sincères et établies de bonne foi à
partir des informations dont je dispose, et que je les soumets au Jury
Spécial sous mon nom. Toute modification ultérieure fera l'objet d'une
nouvelle version. »

## 9.5 Empreinte, signature et vérification publique

- **Empreinte** : SHA-256 du JSON canonique (clés triées, nombres écrits comme
  `JSON.stringify`, même fonction `canon()` que le prototype, vérifiée sur une
  empreinte calculée dans Chromium) de `{dossier, outil, onglet, version,
  hypotheses, finances, devise, tauxDeChange {valeur, date, source},
  versionParametres, auteur, organisation}` (`services.fingerprint_payload`,
  `engine/fingerprint.py`). L'identifiant du dossier rend l'empreinte unique
  (contrainte `unique` sur `tco_versions.fingerprint`) : deux dossiers aux
  hypothèses identiques n'ont pas la même empreinte, et la vérification
  publique reste univoque.
- **Contrôle à la soumission** : si l'empreinte recalculée diffère de celle
  enregistrée (ligne altérée en base en contournant le déclencheur), la
  soumission est refusée (409) et la tentative est journalisée
  `tco.fingerprint_mismatch` hors de la transaction annulée.
- **Signature** : la `TcoSignature` fige le nom et l'organisation du
  signataire, la déclaration et l'empreinte. Ce n'est pas une signature
  électronique avancée (hors phase 1, MoU tableau 5) : la preuve repose sur
  l'empreinte, le déclencheur d'ajout seul et le journal d'audit chaîné.
- **Vérification publique** : `GET /tco/verification/{fingerprint}` (sans
  session, 60 requêtes/min/IP ; 404 si l'empreinte n'a pas 64 caractères
  hexadécimaux ou ne correspond à rien). Elle renvoie l'outil, l'onglet, le
  numéro de version, la signature (signataire et date, ou « non signée ») et le
  statut du dossier, **ni hypothèses ni résultats**. Le QR code du PDF pointe
  vers `APP_URL/tco/verification/<empreinte>`.

## 9.6 Routes de l'API

Préfixe `/api/v1`, enveloppe `{"data": …}`, clés camelCase. Toutes les routes
sont décrites dans le contrat OpenAPI.

| Méthode et route | Accès | Rôle |
|---|---|---|
| `GET /tco/outils` | authentifié | Outils et onglets accessibles à l'appelant |
| `GET /tco/formulaires/{tool}/{tab}` | authentifié (le Jury et l'encadrement en ont besoin pour lire un dossier) | `{schema, blank, examples, financesDefault, paramsVersion}` ; `examples` vide hors serveur de démonstration (`DEMO_FEATURES_ENABLED`) ; 404 si l'outil ou l'onglet est inconnu |
| `POST /tco/calcul` | permission de l'outil ; 120/min | Aperçu sans enregistrement : `{results, rows, report, hypotheses, finances, currency, paramsVersion, exchangeRate}` |
| `GET /tco/dossiers?scope=own\|jury\|supervised\|shared&status=` | selon le périmètre (`jury` : `tco:review` ou `tco:read-all` ; `supervised` : `tco:read-supervised` ; `shared` : argumentaires partagés avec l'appelant) | Liste (200 au plus) |
| `POST /tco/dossiers` | permission de l'outil | `{tool, tab, title, applicationId?, hypotheses?, finances?, currency?, exchangeRateId?, note?, organisation?}` ; crée la version 1 si `hypotheses` est fourni |
| `GET /tco/dossiers/{id}` | périmètre de lecture | Dossier, dernière version complète, signatures, décisions, `canEdit`, `canSubmit`, `canComment`, `canDecide`, `prefill` (dossier sans version, porteur seulement), `canShare`, `shares` (porteur seulement), `sharedWithMe` |
| `GET /tco/dossiers/{id}/versions` · `POST` | lecture : périmètre ; écriture : porteur | Liste des versions ; nouvelle version `{baseVersion, hypotheses, finances, currency, exchangeRateId?, note?, organisation?}` |
| `GET /tco/dossiers/{id}/versions/{n}` | périmètre de lecture | Version figée complète |
| `GET /tco/dossiers/{id}/versions/{n}/export.csv` · `export.pdf` | périmètre de lecture | Fichiers en pièce jointe (§9.7) |
| `GET /tco/dossiers/{id}/historique` | périmètre de lecture | Modifications champ par champ |
| `POST /tco/dossiers/{id}/soumettre` | porteur | `{version, declaration: true}` |
| `GET /tco/dossiers/{id}/commentaires` · `POST` | lecture : périmètre ; écriture : porteur, Jury, encadrement | `{body, version?, fieldPath?}` |
| `POST /tco/dossiers/{id}/decision` | `tco:review` | `{decision: REQUEST_CHANGES\|ACCEPT, comment}` |
| `POST /tco/dossiers/{id}/dupliquer` | porteur | `{version, title}` : nouveau dossier dont la version 1 reprend la version choisie |
| `GET /tco/dossiers/{id}/comparer?a=&b=` | périmètre de lecture | Hypothèses différentes et résultats clés de deux versions |
| `GET /tco/dossiers/{id}/partages` · `POST` | porteur d'un argumentaire MPME | Partages avec un donneur d'ordre `{recipientId}` ; `POST …/partages/{partage}/revocation` le révoque |
| `GET /tco/destinataires?q=` | authentifié | Donneurs d'ordre ou entreprises par raison sociale (10 au plus) |
| `GET /tco/verification/{fingerprint}` | public ; 60/min/IP | Vérification d'une version (§9.5) |
| `GET /tco/parametres` · `POST` | `tco:configure` | Versions des paramètres de référence ; publication de la suivante (§9.8) |
| `GET /tco/taux-change` · `POST` | lecture : authentifié ; saisie : `tco:configure` | 60 derniers taux et le plus récent ; saisie d'un taux BCC (§9.9) |

## 9.7 Exports CSV et PDF

- **CSV** (`tco/exports.py`, même structure que `exportCsv()` des prototypes) :
  point-virgule, UTF-8 avec BOM, virgule décimale, fins de ligne CRLF.
  En-tête (outil, dossier, version, onglet, auteur, organisation, date,
  empreinte, signature, version des paramètres, devise, taux), puis sections
  HYPOTHÈSES, PARAMÈTRES FINANCIERS COMMUNS, RÉSULTATS et mention finale. Les
  textes commençant par `=`, `+`, `-` ou `@` sont neutralisés (injection de
  formule dans Excel). La deuxième ligne porte la mention `Avertissement;Outil indicatif, en attente de revue indépendante…`
  et l'en-tête la ligne `Version de l'outil;2026.10` (`exports.INDICATIVE_NOTICE`, `TOOL_VERSION`).
- **PDF** (`tco/pdf.py`, reportlab, généré à la demande de façon synchrone) :
  titre, outil et onglet, porteur, statut, version « n sur N », **empreinte
  complète**, signataire ou bandeau « Version non signée », version des
  paramètres, taux de change, paramètres financiers ; blocs du rapport
  (verdicts, indicateurs, tableaux, barres empilées, courbes et jauges dessinées
  avec `reportlab.graphics`) ; hypothèses par section ; QR code de
  vérification ; pagination et mention de responsabilité. Chaque page porte en haut à droite la mention « Outil indicatif, en attente de revue
  indépendante », reprise dans un encadré sous le titre, avec la version de l'outil (2026.10). La police DejaVu
  Sans (`tco/fonts/`, licence jointe) est embarquée pour les indices et
  symboles (Σ, ≤, −, ⚠).

Les deux exports sont produits depuis la **version figée** et le jeu de
paramètres qu'elle a utilisé : un export ultérieur reproduit exactement ce qui
a été signé.

## 9.8 Paramètres de référence (administration)

Le jeu de paramètres (`ReferenceParameterSet`) porte les fourchettes des
surcoûts d'importation f1 à f10 et des risques locaux r1 à r4 (bornes, source,
note), le seuil IVP (0,65), le coefficient de bonification IVP (20 %), la
retenue sur prestataire non-résident (14 %), l'incertitude par défaut (25 %),
le taux d'apprentissage par défaut (85 %) et la fourchette de décote de risque
de la fiche ETU (3 à 8 %). La version 1 est amorcée par la migration `0003`
avec les valeurs des prototypes (`engine.params.DEFAULT_PARAMS`) ; le tableau
complet est au §5 de [`moteur-tco.md`](../tco/moteur-tco.md).

`POST /tco/parametres` (`tco:configure`, écran `/admin/tco/parametres`) crée la
version suivante et l'active (`services.publish_parameters`, sous verrou) ;
l'ancienne reste consultable et n'est jamais modifiée. Le sérialiseur
(`TcoParameterValuesInput`) impose f1 à f10 et r1 à r4 dans l'ordre, une borne
basse inférieure ou égale à la borne haute, et des plages bornées pour chaque
valeur. Journalisé `tco.parameters_published` (valeurs incluses).

## 9.9 Devise et taux de change

- Les calculs sont faits en **USD**. Une version peut être saisie en CDF
  (`currency = "CDF"`) : les champs monétaires du schéma sont divisés par le
  taux **avant** le calcul ; les hypothèses restent stockées telles que
  saisies ; la réponse porte le taux pour afficher les équivalents en CDF.
- Un taux est obligatoire si la saisie est en CDF ou si l'offre locale est
  payée en CDF (`pay` `CDF_fixe` ou `CDF_indexe`) : le plus récent par défaut,
  ou celui désigné par `exchangeRateId` (`services.resolve_rate`). Il est
  **figé dans la version** (valeur, date, source) : un nouveau taux ne change
  jamais une version enregistrée.
- **Saisie manuelle** : `POST /tco/taux-change` `{date, rate, note}`
  (`tco:configure`, écran `/admin/tco/taux-change`), source `BCC_MANUAL` ;
  409 si un taux de même source existe déjà à cette date. Journalisé
  `tco.exchange_rate_recorded`.
- **Mise à jour automatique facultative** : tâche Celery
  `tco.tasks.refresh_bcc_rate`, planifiée toutes les 6 heures
  (`beat_schedule` de `config/celery.py`, entrée `tco-taux-bcc`), **sans effet
  tant que `TCO_BCC_RATE_URL` n'est pas renseignée**. La Banque Centrale du
  Congo ne publie pas d'API documentée : aucune page n'est lue « à l'aveugle ».
  Pour l'activer : `TCO_BCC_RATE_URL` (adresse HTTPS obligatoire) et
  `TCO_BCC_RATE_PARSER` (chemin pointé d'une fonction
  `parse(body) -> (date, Decimal)` ; par défaut `tco.tasks.parse_json_rate`, qui
  lit un JSON `{"date": "AAAA-MM-JJ", "rate": 2850.5}`). Un échec réseau ou de
  format, ou un taux hors de la plage 100 à 100 000, est journalisé et le
  dernier taux reste en vigueur ; un taux `BCC_AUTO` déjà présent pour la date
  n'est pas réécrit.

## 9.10 Tests de parité avec les prototypes

La fixture `tco/tests/fixtures/prototype_golden.json` a été produite en
exécutant les trois prototypes dans Chromium sans interface (Playwright) :
65 cas (exemples de chaque onglet et variantes : paiement en CDF à prix fixe,
contrat de service pluriannuel, filtre intrant non satisfait, résultat
fragile, absence d'apprentissage, IVP insuffisant, prix MPME hors plafond…),
avec pour chacun l'état saisi, les lignes de résultats en doubles exacts et le
texte affiché.

| Fichier | Ce qu'il vérifie |
|---|---|
| `tco/tests/test_engine_parity.py` | Les 647 valeurs numériques sont identiques à celles des prototypes (tolérance relative 1e-9) et chacune des 327 phrases de verdict ou d'argumentaire produites par le moteur figure mot pour mot dans le texte du prototype |
| `tco/tests/test_engine.py` | Conversions `n()`, format `Intl` fr-FR, arithmétique JavaScript, empreinte identique au prototype, fonctions financières, contrat des schémas et des blocs, saisies hostiles (aucune exception, JSON strict), conversion CDF, effet des paramètres |
| `tco/tests/test_api.py` | Matrice de droits par rôle, concurrence 409, gel après soumission, signature et vérification d'empreinte, Jury (commentaires, correction, acceptation, notifications), encadrement, versions de paramètres, déclencheurs « ajout seul », CSV, PDF de chaque onglet, taux de change et tâche BCC |
| `tco/tests/test_sharing.py` | Partage d'un argumentaire MPME puis révocation, partage réservé à l'outil MPME, duplication et comparaison, pré-remplissage depuis le profil, exemples masqués hors démonstration, mention « Outil indicatif » du CSV et du PDF |

Commande isolée (base de test et base Redis dédiées) :
`cd backend && DB_TEST_NAME=test_gcl_tco TEST_REDIS_DB=12 .venv/bin/python -m pytest tco --cov=tco`.

La parité est conservée volontairement : aucune formule des prototypes n'a été
« corrigée ». Les anomalies relevées (taux de l'exemple Équipement DO, deux
taux d'actualisation dans l'onglet Service, garantie et stock de pièces,
modèle MPME simplifié, onze postes pour dix couleurs…) sont listées au §11 de
[`moteur-tco.md`](../tco/moteur-tco.md), à arbitrer par le Programme.

## 9.11 Exploitation

| Tâche | Comment |
|---|---|
| Désigner un membre du Jury Spécial | `POST /api/v1/admin/users/<id>/roles` avec le rôle `JURY` |
| Publier de nouveaux paramètres de référence | Écran `/admin/tco/parametres` ou `POST /api/v1/tco/parametres` |
| Saisir le taux BCC du jour | Écran `/admin/tco/taux-change` ou `POST /api/v1/tco/taux-change` |
| Activer la mise à jour automatique du taux | Renseigner `TCO_BCC_RATE_URL` (et au besoin `TCO_BCC_RATE_PARSER`), redémarrer le worker et `celery beat` |
| Vérifier une version présentée sur papier | Scanner le QR code du PDF, ou `GET /api/v1/tco/verification/<empreinte>` |

Ne jamais désactiver les déclencheurs de la migration `0002` pour « corriger »
une version : la correction passe par une nouvelle version (ou, après
soumission, par une demande de correction du Jury).

## 9.12 Points à valider juridiquement

Points relevés à l'implémentation, à faire confirmer par le Programme et ses
conseils (repris de [`moteur-tco.md`](../tco/moteur-tco.md), §12) :

- **Retenue sur prestataire non-résident d'environ 14 %** (DGI) : taux et
  assiette (calcul en brut H × t/(1−t) quand le client prend la retenue à sa
  charge).
- **Loi n° 26/017** : éligibilité à la sous-traitance des activités de revente
  d'importé (onglet MPME importatrice) et réservation des prestations aux
  entreprises éligibles (onglet Service) ; avis de l'ARSP.
- **Repères indicatifs GCL** f7 à f10 et r1 à r4 : fourchettes non issues du
  Livre Blanc, à confirmer ou à sourcer.
- **Règle P_local ≤ TCO_import** : doctrine du Livre Blanc GCL (chapitre 9 bis),
  et non norme légale ; seuil IVP de 0,65 et coefficient de bonification de 20 %
  de la grille IVP-MPME.
- **Loi n° 26/031 du 6 août 2026**, citée comme base légale du volet recherche
  (fiche ETU).
- **Portée de la signature** : déclaration sur l'honneur scellée par empreinte,
  et non signature électronique qualifiée ; valeur probante à confirmer pour
  l'usage que le Jury Spécial en fera.

## 9.13 Règles d'intégration du dossier des contenus v1.8 (Partie C)

Ajoutées le 18 octobre 2026. Le détail fonctionnel est dans
[`docs/tco/moteur-tco.md`](../tco/moteur-tco.md), § 10 bis.

- **Mention « Outil indicatif »** : le texte « Outil indicatif, en attente de revue
  indépendante » figure sur la liste des dossiers et dans l'éditeur (`IndicativeNotice`,
  `src/components/tco/dossier-tools.tsx`), dans le panneau des outils des tableaux de
  bord, dans le CSV et dans le PDF (§9.7). La version de l'outil, `TOOL_VERSION` = 2026.10,
  est reprise dans `src/lib/dashboard.ts`.
- **Exemples réservés à la démonstration** :
  - `DEMO_FEATURES_ENABLED` (`backend/config/settings.py`, défaut `false`) ;
  - sans ce réglage, `GET /tco/formulaires/{tool}/{tab}` renvoie `examples` vide ;
  - `GET /auth/me` expose `demoFeaturesEnabled`, et le bouton « Charger l'exemple »
    n'apparaît que si cette valeur est vraie ;
  - le réglage n'est jamais activé en production (§5.2).
- **Pré-remplissage** (`tco/prefill.py`) : à la lecture d'un dossier sans version, le
  porteur reçoit `prefill` à la place du formulaire vierge. Rien n'est enregistré avant
  la première version, et les exemples fictifs ne sont jamais repris. Les champs remplis
  dépendent de l'outil :
  - **DO** : client et filière, tirés du profil entreprise ou de l'entité évaluée ;
  - **MPME** : raison sociale, numéro ARSP et dernier score IVP validé ;
  - **ETU** : porteur, puis, si le dossier est rattaché à une candidature, l'entreprise
    et le verrou de la problématique, l'encadreur et le laboratoire ayant accepté.
- **Duplication** : `POST /tco/dossiers/{id}/dupliquer`, réservé au porteur. Le
  nouveau dossier garde le même outil, le même onglet et la même candidature, et sa
  version 1 reprend la version choisie (audit `tco.dossier_duplicated`).
- **Comparaison** : `GET /tco/dossiers/{id}/comparer?a=&b=`. Elle renvoie les
  hypothèses qui diffèrent et les résultats clés de deux versions, finances et devise
  comprises.
- **Partage MPME → donneur d'ordre** (`tco/sharing.py`) :
  - seul le porteur d'un argumentaire MPME partage (`SHAREABLE_TOOLS`) ; sinon la
    réponse est 403 pour un non-porteur, 400 pour un autre outil ;
  - le destinataire est un compte actif `PRINCIPAL` ou `COMPANY`, trouvé par
    `GET /tco/destinataires?q=` (2 caractères au moins, 10 résultats au plus) ;
  - un doublon répond 409 ;
  - le partage est tracé (`tco.shared`) et notifié au destinataire (in-app,
    `kind: TCO_SHARED`) ;
  - la révocation (`tco.share_revoked`) coupe l'accès immédiatement.
- **Rapport rangé dans « Mes documents »** : l'acceptation par le Jury Spécial délivre
  un document officiel `RAPPORT_TCO` (`documents.official.issue_tco_report`, après
  validation de la transaction ; chapitre 10, §10.3).
- **Terminologie** : « Jury Spécial » remplace l'ancienne appellation du jury dans les textes,
  les notifications, la déclaration et le PDF. La migration `tco/0004` ne change que
  le libellé du statut `SUBMITTED`.
