# 21. Manifeste, documents de référence, messagerie d'encadrement et matching

Intégration du 6 novembre 2026 (commit `714c07f`, plan d'intégration `docs/contenus/integration-2026-11-06/Plan d’intégration.pdf`,
§2.2). Elle ajoute :

- un **registre des documents de référence** vérifiables par leur numéro (Note technique GCL-NT-2026-01, Manifeste
  GCL-MAN-2026-01), sur `/verification?ref=…` ;
- la page publique **« Signer le Manifeste »** et la validation des signatures par l'Incubateur (`backend/manifeste`) ;
- les deux **classeurs du modèle économique** (annexe chiffrée de la Note technique), servis par la bibliothèque protégée,
  et le rôle **`CHIEF_ECONOMIST`** (Économiste en chef du projet) ;
- la **messagerie** entre l'étudiant ou le chercheur et son professeur référent (`backend/messagerie`) ;
- le **matching explicable** (professeurs, problématiques, guichets) et le référentiel unique des domaines de compétence
  (`backend/matching`).

Les trois applications sont déclarées dans `INSTALLED_APPS` (`backend/config/settings.py` : `messagerie.apps.MessagerieConfig`,
`matching`, `manifeste`) et montées dans `backend/config/api_urls.py` (`include("messagerie.urls")`, `include("matching.urls")`,
`include("manifeste.urls")`). Les énumérations exposées au contrat OpenAPI y sont nommées (`ChatConversationStatusEnum`,
`ChatReportStatusEnum`, `ChatReportCategoryEnum`, `ManifestoSignatureCategoryEnum`, `ManifestoSignatureStatusEnum`,
`ReferenceDocumentStatusEnum`).

## 21.1 Documents de référence vérifiables

### Principe

Chaque document de référence publié par l'Incubateur porte un numéro (`GCL-<sigle>-<année>-<séquence>`), un QR code et un
code-barres Code 128 imprimés sur sa dernière page, qui renvoient à
`https://www.generationcontenulocal.cd/verification?ref=<numéro>`. La page affiche le titre, la version, la date, le statut, le
lien du fichier authentique et son **empreinte SHA-256**. Cette empreinte est **calculée au chargement à partir du fichier
publié** (`public/telechargements/`), jamais écrite en dur : chacun peut comparer le fichier qu'il a reçu.

| Numéro | Titre | Version | Date | Fichier authentique |
|---|---|---|---|---|
| `GCL-NT-2026-01` | Note technique : cadre analytique, modèle d'évaluation et simulations de l'approche « Génération Contenu Local » (GCL) | v2 | novembre 2026 | `public/telechargements/GCL_Note_technique_modele_economique_v2_nov2026.pdf` (de nouveau public depuis le 23 novembre 2026 ; copie identique dans `backend/documents/bibliotheque/`) |
| `GCL-MAN-2026-01` | Manifeste des Transformateurs et Pionniers Industriels du Congo | v2 | novembre 2026 | `public/telechargements/GCL_Manifeste_Transformateurs_Pionniers_v2.pdf` |

Le Manifeste se télécharge sans inscription depuis la page À propos (`src/components/public/reference-downloads.tsx`,
attribut `download`, nom de fichier d'origine, taille, numéro et date ; `src/lib/reference-documents.ts`, constante
`MANIFESTE`, qui reprend `VALIDATED_DOCS` de `src/lib/public-downloads.ts`).

> [!ATTENTION]
> Depuis le 13 novembre 2026 (note GCL-SITE-2026-11-TRA), la **Note technique** contient des montants du budget du
> Programme : elle n'est plus publique. Elle reste vérifiable par son numéro (titre, statut, empreinte), mais son lien
> passe par la bibliothèque protégée (`GET /bibliotheque/code/note-technique-modele-economique/fichier`), réservée aux
> comptes validés par la Coordination Générale (`ReferenceSpec.library_code`, champ `restricted` ; chapitre 23).
> L'enregistrement figé de la base garde l'ancienne adresse `public_path` ; l'API sert l'adresse en vigueur.
>
> **Depuis le 23 novembre 2026**, sur décision du propriétaire, la Note technique est **de nouveau publique** : le lien
> « Explorer notre modèle économique et l'Indice de Valeur Partagée » de la page À propos ouvre le PDF, le bloc des
> téléchargements la propose à côté du Manifeste (`NOTE_TECHNIQUE`), et `library_code` est retiré de son
> `ReferenceSpec` : la vérification donne de nouveau le lien public (§27.5).

### Modèle `documents.ReferenceDocument` (table `reference_documents`)

`backend/documents/models.py`, migration `documents/0007_reference_documents.py`.

| Champ | Contenu |
|---|---|
| `ref` | Numéro, unique (40 caractères). |
| `title`, `version`, `date_label` | Titre, version (`v2`), date telle qu'imprimée sur le document (« novembre 2026 »). |
| `status` | `IN_FORCE` « En vigueur » ou `SUPERSEDED` « Remplacé » (`ReferenceDocumentStatus`). |
| `superseded_by` | Document qui le remplace (`PROTECT`), renseigné une seule fois. |
| `file_name`, `public_path` | Nom du fichier et adresse publique (`/telechargements/<fichier>`). |
| `size_bytes`, `sha256` | Taille et empreinte SHA-256 du fichier publié. |
| `registered_at` | Horodatage de l'enregistrement. |

La migration `0007` installe la fonction PostgreSQL `reference_documents_guard()` et le déclencheur
`BEFORE UPDATE OR DELETE` du même nom (mêmes règles que les documents officiels, migration `0003`) :

- `DELETE` refusé (« suppression interdite ») ;
- numéro, titre, version, date, fichier, adresse, taille, empreinte et date d'enregistrement figés (« document figé
  (enregistrer une nouvelle version) ») ;
- un remplacement déjà enregistré ne se modifie plus ;
- statut et remplacement cohérents (`IN_FORCE` sans `superseded_by`, `SUPERSEDED` avec).

### Chargement (`backend/documents/reference_documents.py`)

`REFERENCE_DOCUMENTS` déclare les deux documents (`ReferenceSpec` : numéro, titre, version, date, fichier et, pour une
nouvelle version, le numéro `supersedes` du document remplacé). `load()` est **idempotent** et renvoie un état par numéro :

| État | Signification |
|---|---|
| `created` | Document enregistré, empreinte calculée sur le fichier publié. |
| `unchanged` | Déjà enregistré, fichier identique (ou fichier absent d'un document déjà enregistré). |
| `missing` | Fichier introuvable et document jamais enregistré (avertissement au journal). |
| `file-changed` | Le fichier publié ne correspond plus à l'empreinte enregistrée : erreur au journal, rien n'est modifié. |
| `superseded` | L'ancien document est passé à `SUPERSEDED` et pointe vers la nouvelle version. |

Un document enregistré n'est **jamais modifié** : un fichier corrigé se publie sous un nouveau numéro (ou une nouvelle version
déclarée avec `supersedes`). Le numéro est normalisé (`normalize_ref` : majuscules, espaces retirés, tirets typographiques
ramenés au tiret simple) et contrôlé par `REF_RE`
(`^GCL-[A-Z]{2,10}(?:-[A-Z]{2,10})*-\d{4}-\d{2,3}(?:-[A-Z])?$`).

Commande : `python manage.py load_reference_documents` (`documents/management/commands/load_reference_documents.py`), qui
affiche `<numéro> : <état>` (en rouge pour `missing` et `file-changed`). Elle est lancée à **chaque mise en production** par
`infra/vps-mono/release.sh`, juste après `load_library_documents` :

```bash
log "Documents de reference verifiables"
run load_reference_documents || echo "Documents de reference non charges : relancer manage.py load_reference_documents"
```

Un échec n'interrompt pas la mise en production ; le message invite à relancer la commande. `seed_demo` appelle aussi
`reference_documents.load()` (`core/demo/manifeste_seed.py`).

### Routes et pages

| Route `/api/v1` | Accès | Rôle |
|---|---|---|
| `GET /verification/reference/<ref>` | public, 30 requêtes par minute et par IP | Fiche publique (`public_view` : numéro, titre, version, date, statut et libellé, lien, nom et taille du fichier, SHA-256, date d'enregistrement, remplaçant éventuel). **404 « Document inconnu. »** pour tout numéro non enregistré. |
| `GET /admin/documents-references` | `official-document:issue` | Registre complet, affiché sous le registre des documents officiels de `/admin/documents-officiels` (`src/components/verification/reference-register.tsx`). |

Front (`src/app/(public)/verification/page.tsx`, rendu côté serveur, `dynamic = "force-dynamic"`) : champ de saisie du numéro
(méthode GET, insensible à la casse et aux espaces, même normalisation que l'API dans `normalizeReference`), résultat par
`src/components/verification/reference-result.tsx` :

- **document en vigueur** : « Document authentique, en vigueur », badge du statut, titre, version, date, lien du fichier
  authentique, empreinte SHA-256 et la consigne de comparaison ;
- **document remplacé** : « Document authentique, remplacé par une nouvelle version », avec le lien « Version en vigueur » vers
  le numéro du remplaçant ;
- **« Document inconnu »** : « Aucun document enregistré ne porte le numéro … », avec l'avertissement qu'un document non
  reconnu ne doit pas être considéré comme authentique ;
- service indisponible : message distinct (aucune conclusion sur le document).

`/verifier/[code]` reconnaît aussi un numéro de document de référence (`isReferenceNumber`) et affiche le même résultat ; le
formulaire de vérification des tableaux de bord (`src/components/dashboard/verification-form.tsx`) envoie un numéro vers
`/verification?ref=…` et un code d'attestation `XXXX-XXXX-XXXX` vers `/verifier/<code>` (chapitre 10).

![Figure : Vérification publique /verification?ref=GCL-NT-2026-01 : titre, version, date, statut « En vigueur », fichier authentique et empreinte SHA-256](images/verification-reference.png)

## 21.2 Manifeste des Transformateurs et Pionniers Industriels (`backend/manifeste`)

| Fichier | Rôle |
|---|---|
| `models.py` | `ManifestoSignature`, catégories et statuts. |
| `catalog.py` | Numéro `MANIFESTE_REF = "GCL-MAN-2026-01"`, première signature permanente (`FOUNDER`), intitulés des rubriques (`GROUP_TITLES`), catégories à organisation facultative (`ORGANISATION_OPTIONAL`). |
| `inputs.py` | Validation stricte du formulaire public et des décisions (`StrictSerializer`). |
| `services.py` | Dépôt, confirmation, liste publique, rapprochement de l'Attestation GCL, validation, refus, courriels. |
| `api.py`, `urls.py` | Routes publiques et d'administration. |
| `migrations/0001_initial.py` | Table `manifesto_signatures`. |

### Modèle `ManifestoSignature` (table `manifesto_signatures`)

| Champ | Contenu |
|---|---|
| `full_name`, `quality`, `organisation` | Nom, qualité, organisation (facultative pour un citoyen). |
| `category` | Catégorie (tableau ci-dessous). |
| `province` | Province (liste `contact.catalog.PROVINCES`). |
| `email_encrypted`, `phone_encrypted` | Courriel et téléphone **chiffrés** AES-256-GCM (`core.crypto.encrypt_text`) ; jamais publiés, jamais renvoyés par une route publique. |
| `email_hash` | Empreinte **HMAC-SHA256** du courriel normalisé (clé `SECRET_KEY`, préfixe `manifeste-email:`) : détection des doublons sans conserver l'adresse en clair. |
| `status` | Statut (tableau ci-dessous). |
| `consents_at` | Horodatage des trois cases cochées. |
| `confirm_token_hash`, `confirm_token_expires_at`, `confirmation_sent_at`, `confirmed_at` | Lien de confirmation : seule l'empreinte SHA-256 du jeton est gardée, effacée à l'usage. |
| `identity_verified`, `verification_note`, `attestation_check` | Décision de l'Incubateur : vérification d'identité de l'organisation, note, résultat du rapprochement de l'Attestation GCL (figé à la validation). |
| `rejection_reason`, `decided_by`, `decided_at`, `validated_at` | Refus motivé, auteur et date de la décision, date de publication. |
| `ip_hash` | Empreinte de l'adresse IP du dépôt. |
| `is_demo` | Signature de démonstration (`seed_demo`), supprimée par `--reset-demo`. |

Contrainte `uniq_manifesto_signature_email` : **une seule signature active par courriel** (`UniqueConstraint` sur
`email_hash` avec la condition `status <> 'REJECTED'`) ; une signature refusée peut être déposée de nouveau.

| Catégorie (`SignatureCategory`) | Libellé | Rubrique publique (`GROUP_TITLES`) |
|---|---|---|
| `MPME_ATTESTATION` | MPME titulaire de l'Attestation GCL | Les MPME titulaires de l'Attestation GCL |
| `UNIVERSITE` | Université ou centre de recherche | Les Universités et Centres de Recherche Partenaires |
| `ENTREPRISE_PUBLIQUE` | Entreprise publique | Les Entreprises Publiques Engagées |
| `MULTINATIONALE` | Multinationale ou donneur d'ordres | Les Multinationales et Donneurs d'Ordres Signataires |
| `CONFESSION` | Confession religieuse | Les Confessions Religieuses Partenaires |
| `INSTITUTION_FINANCIERE` | Institution financière | Les Institutions Financières Partenaires |
| `INSTITUTION_PUBLIQUE` | Institution publique partenaire | Les Institutions publiques partenaires |
| `CITOYEN` | Citoyen | Les Citoyens |

| Statut (`SignatureStatus`) | Libellé |
|---|---|
| `PENDING_EMAIL` | En attente de confirmation du courriel |
| `CONFIRMED` | Courriel confirmé, à valider |
| `VALIDATED` | Validée et publiée |
| `REJECTED` | Refusée |

### Parcours

```mermaid
%% Figure : Cycle de vie d'une signature du Manifeste
stateDiagram-v2
    [*] --> PENDING_EMAIL : formulaire public (ALTCHA, champ piège)
    PENDING_EMAIL --> CONFIRMED : lien du courriel (72 h, usage unique)
    PENDING_EMAIL --> REJECTED : refus par l'Incubateur
    CONFIRMED --> VALIDATED : validation (identité vérifiée pour une organisation)
    CONFIRMED --> REJECTED : refus motivé
    VALIDATED --> REJECTED : retrait de la publication (motif)
    REJECTED --> [*]
```

**Dépôt** (`POST /manifeste/signatures`, `services.submit`) :

- anti-abus : preuve de travail ALTCHA, champ piège `website` et limite globale par IP des formulaires publics
  (`contact.services.guard_public_submission`, 20 envois par heure et par IP tous formulaires confondus), plus la limite
  de la route : **5 envois par 10 minutes et par IP** (`SUBMIT_LIMIT`). Champ piège rempli : succès simulé, rien n'est
  enregistré ni envoyé ;
- les trois cases (`accept_oaths` : les quatre serments, `accept_publication` : publication du nom et de la qualité,
  `accept_privacy` : Politique de confidentialité) doivent valoir `true` ; organisation obligatoire (2 caractères au moins)
  sauf pour `CITOYEN` ;
- **réponse identique** (202, « Merci. Un courriel de confirmation vous a été envoyé… ») que l'adresse ait déjà signé ou non :
  aucune énumération des signataires. Pour une adresse déjà en `PENDING_EMAIL`, le lien est renvoyé au plus une fois par
  10 minutes (`RESEND_DELAY`) ; un dépôt concurrent de la même adresse est absorbé (`IntegrityError`).

**Confirmation** (`POST /manifeste/signatures/confirmer`, page `/manifeste/confirmation?jeton=…`) : jeton
`secrets.token_urlsafe(32)` valable **72 heures** (`TOKEN_TTL`), **usage unique** ; seule son empreinte SHA-256 est en base
(`confirm_token_hash`), effacée à l'usage. Jeton inconnu, expiré ou déjà utilisé : 404 « Lien invalide, expiré ou déjà
utilisé. » La signature passe à `CONFIRMED` et attend l'Incubateur. Limite : 20 requêtes par 10 minutes et par IP.

**Validation** (`POST /admin/manifeste/signatures/<id>/valider`, `manifeste:manage`) : seulement depuis `CONFIRMED` (409
sinon). Pour toute catégorie autre que `CITOYEN` (une organisation), la case **`identityVerified`** et une **note** d'au moins
3 caractères sont obligatoires (400 sinon). Pour `MPME_ATTESTATION`, `attestation_check` rapproche automatiquement une
Attestation GCL (`documents.OfficialDocument`, type `ATTESTATION_GCL`) dont le titulaire a le courriel de la signature, ou
dont le nom du titulaire ou la raison sociale du profil entreprise est l'organisation déclarée ; l'attestation valable est
préférée, sinon la plus récente (numéro, titulaire, dates, statut « valable », « expirée » ou « révoquée », critère du
rapprochement). Sans correspondance : « Aucune Attestation GCL ne correspond : vérification manuelle par l'Incubateur. » Le
résultat est figé dans `attestation_check`. Un courriel « Votre signature du Manifeste est publiée » part au signataire.

**Refus** (`POST /admin/manifeste/signatures/<id>/rejeter`) : motif de 5 caractères au moins, depuis tout statut sauf
`REJECTED` (409). Il sert aussi à **retirer une signature déjà publiée** (bouton « Retirer la publication » de l'écran). Un
courriel donnant le motif part au signataire, sauf si son adresse n'avait jamais été confirmée.

Tous les courriels passent par `notifications.services.enqueue_external_email`.

### Liste publique, première signature et compteur

`GET /manifeste/signataires` (public, 60 requêtes par minute et par IP, `services.public_list`) renvoie les signatures
`VALIDATED` groupées par catégorie, dans l'ordre de la dernière page du Manifeste (`GROUP_TITLES`), avec **seulement** nom,
qualité, organisation, catégorie, province et date de validation.

La **première signature** n'est pas un enregistrement : c'est la constante `FOUNDER` (Henrys ZAWADI ZAGABE, Président du
Conseil d'Administration, Incubateur Génération Contenu Local, rubrique « Les Pionniers Fondateurs (initiateurs du
Programme GCL) »), toujours affichée, **impossible à supprimer**, et **comptée** : `count = signatures validées + 1`.

Page `src/app/(public)/manifeste/page.tsx` (lien « Signer le Manifeste » du menu principal, `src/components/layout/navbar.tsx`) :
texte intégral, quatre serments, compteur (`data-testid="manifeste-compteur"`), première signature, signataires par rubrique,
formulaire `src/components/manifeste/sign-form.tsx` (champs étiquetés, ALTCHA). Si l'API ne répond pas, la page affiche la
première signature, un compteur à 1 et « La liste des signataires est momentanément indisponible. »

### Journal d'audit

| Action (`core.audit.write_audit_log`) | Contenu consigné |
|---|---|
| `manifeste.signature.submitted` | Catégorie et province (aucune coordonnée). |
| `manifeste.signature.confirmed` | Identifiant de la signature. |
| `manifeste.signature.validated` | Auteur, statut avant et après, catégorie, identité vérifiée, note, résumé du rapprochement de l'Attestation (trouvée, numéro, statut, critère). |
| `manifeste.signature.rejected` | Auteur, statut avant, motif. |

Le courriel et le téléphone ne sont jamais écrits au journal.

### Routes (`manifeste/urls.py`, préfixe `/api/v1`)

| Méthode et route | Accès | Rôle |
|---|---|---|
| `POST /manifeste/signatures` | public | Déposer une signature (202). |
| `POST /manifeste/signatures/confirmer` | public | Confirmer par le jeton du courriel. |
| `GET /manifeste/signataires` | public | Liste publique et compteur. |
| `GET /admin/manifeste/signatures?status=…` | `manifeste:manage` | 500 signatures au plus, les plus récentes d'abord, compteurs par statut, **coordonnées déchiffrées** pour la vérification, rapprochement de l'Attestation. |
| `POST /admin/manifeste/signatures/<id>/valider` | `manifeste:manage` | Valider et publier. |
| `POST /admin/manifeste/signatures/<id>/rejeter` | `manifeste:manage` | Refuser ou retirer la publication. |

`manifeste:manage` est attribuée à `ADMIN` seulement (`core/permissions.py`).

### Écran d'administration `/admin/manifeste`

`src/app/(dashboard)/admin/manifeste/page.tsx` (entrée « Signatures du Manifeste » du menu de l'administration) : quatre
onglets « À valider » (`CONFIRMED`, ouvert par défaut), « Courriel non confirmé », « Publiées », « Refusées » ; pour chaque
signature, coordonnées, catégorie, badge de l'Attestation GCL rapprochée ; bouton de validation actif seulement quand la case
de vérification d'identité est cochée et la note saisie (organisations) ; « Refuser » ou « Retirer la publication » avec
motif.

![Figure : Écran /admin/manifeste, onglet « À valider » : signatures de démonstration confirmées en attente de validation](images/admin-manifeste.png)

### Démonstration (`backend/core/demo/manifeste_seed.py`)

`seed_manifeste(log)` charge les documents de référence puis crée, si elles n'existent pas, **deux signatures confirmées en
attente de validation**, libellées « (démonstration) » : un citoyen (`signature.citoyen@gcl.demo.cd`) et la gérance de
l'Atelier Mécanique Tshikala, catégorie `MPME_ATTESTATION` (`contact@tshikala-mecanique.demo.cd`, courriel de la MPME du
Parcours MPME : son Attestation GCL est rapprochée automatiquement). **Aucune n'est validée** : la liste publique ne montre
jamais de signataire fictif. `core/demo/reset.py` supprime les signatures `is_demo`.

## 21.3 Bibliothèque protégée et classeurs du modèle économique

Le modèle de simulation économique (annexe chiffrée de la Note technique GCL-NT-2026-01) existe en deux classeurs, fournis
dans `docs/contenus/integration-2026-11-06/` et copiés **à l'identique** (octet pour octet, `verbatim=True`, aucune cellule
vidée) dans `backend/documents/bibliotheque/` par `library_files.prepare()`. Ils sont chargés chiffrés dans le stockage par
`load_library_documents` (`release.sh`), comme les autres fiches de la bibliothèque (chapitre 10).

| Code (`documents/library_files.py`) | Fichier | Rubrique | Rôles admis (`roles`) |
|---|---|---|---|
| `modele-economique-bailleurs` | `GCL_Modele_economique_simulation_annexe_bailleurs_v2.xlsx` | `documents-programme` « Documents du Programme » | `PARTNER`, `INVESTOR`, `ADMIN` |
| `modele-economique-interne` | `GCL_Modele_economique_simulation_interne_v2.xlsx` | `economiste` | `ADMIN`, `CHIEF_ECONOMIST` |
| `note-technique-modele-economique`, `protocole-transparence`, `synthese-plan-strategique` (13 novembre 2026) | Note technique GCL-NT-2026-01, PTF-GCL-2026, GCL-PS-2026-01-S (PDF) | `documents-programme` | `PARTNER`, `INVESTOR`, `INSTITUTION`, `ADMIN`, **et** compte validé par la Coordination Générale (`validated=True`, §23.3) |

Le classeur interne reste réservé à l'administration et à l'Économiste en chef ; il n'apparaît dans aucun autre espace.

Les deux fiches portent la version « v2 (novembre 2026) ». Champs ajoutés à `LibraryFile` : `verbatim` (copie à
l'identique), `roles` (accès restreint à ces rôles, quel que soit l'espace) et `rubrique` (rubrique dédiée d'un tableau de
bord, jamais listée dans « À consulter »). `RESTRICTED_CODES` (`{code: rôles}`) et `rubrique_codes(rubrique)` en découlent.

**Règles d'accès** (`backend/dashboards/documents.py`) :

- `can_read_library` vérifie `RESTRICTED_CODES` **avant toute autre règle** : un rôle non cité est refusé, `ADMIN` compris
  s'il n'est pas cité ; puis `enforce_internal_mfa` exige la double authentification des rôles internes
  (`CHIEF_ECONOMIST`) ;
- `consult_items` exclut ces codes des documents « À consulter » de tous les espaces : la version interne n'est **jamais
  listée ailleurs** que dans la rubrique de l'Économiste en chef.

Comportement des téléchargements (`GET /api/v1/bibliotheque/code/<code>/fichier` ou `/bibliotheque/<id>/fichier`) :

| Appelant | Classeur « bailleurs » | Classeur interne |
|---|---|---|
| Sans session | 401 | 401 |
| `PARTNER`, `INVESTOR` | 200 | 403 |
| `ADMIN` | 200 | 200 |
| `CHIEF_ECONOMIST` sans MFA active | 403 | 403 `MFA_REQUIRED` |
| `CHIEF_ECONOMIST` avec MFA | 403 | 200 |
| Tout autre rôle | 403 | 403 (404 si la fiche n'est pas publiée) |

Chaque téléchargement est journalisé (`library.download`). Les rubriques se listent par :

| Route `/api/v1` | Accès |
|---|---|
| `GET /documents-du-programme` | `PARTNER`, `INVESTOR`, `ADMIN` (même liste que l'accès au fichier) ; 403 « Cette rubrique est réservée aux partenaires et investisseurs du Programme. » sinon. |
| `GET /economiste/documents` | `economist:read` (`ADMIN`, `CHIEF_ECONOMIST`) ; `InternalApiView` : 403 `MFA_REQUIRED` pour l'Économiste en chef sans MFA. |

Chaque élément (`rubrique_items`) donne code, titre, description, version, `available` (faux : « Bientôt disponible »), lien
protégé, nom, taille et date du fichier. Pages : `/partenaire/documents-programme` et `/investisseur/documents-programme`
(entrée « Documents du Programme » des menus), `/economiste-en-chef` ; composant commun
`src/components/dashboard/programme-documents.tsx`.

> **Aucun classeur sous `/telechargements`.** Les deux fichiers ne sont jamais placés dans `public/` : le test
> `test_files_are_byte_identical_and_never_under_public` échoue si un `.xlsx` du modèle économique ou un fichier contenant
> « simulation » y apparaît. Seuls les deux PDF de référence y sont publiés.

## 21.4 Rôle `CHIEF_ECONOMIST` (Économiste en chef du projet)

| Élément | Fichier |
|---|---|
| Valeur `CHIEF_ECONOMIST` de `RoleName` (42 rôles) | `backend/core/enums.py` ; migration `accounts/0015_role_chief_economist.py` (choix du champ `UserRoleAssignment.role`) |
| Permissions `notification:read-own`, `economist:read` | `backend/core/permissions.py` (`ADMIN` reçoit aussi `economist:read` et `manifeste:manage`) |
| Rôle interne, **double authentification obligatoire** | `backend/core/internal_access.py` (`INTERNAL_ROLES += ("CHIEF_ECONOMIST",)`), front `src/components/internal/mfa-gate.tsx` |
| Espace `/economiste-en-chef`, réservé à `CHIEF_ECONOMIST` et `ADMIN` | `src/lib/role-routes.ts` (accueil du rôle et `RESTRICTED_SPACES`), `src/middleware.ts` |

L'espace (`src/app/(dashboard)/economiste-en-chef/layout.tsx`) enveloppe la page dans `InternalMfaGate` : sans MFA active,
l'écran d'activation commun s'affiche. La page unique « Modèle économique interne » liste la rubrique
`GET /economiste/documents` avec la mention « Document confidentiel : réservé à l'Économiste en chef du projet et à
l'administration, ne pas diffuser ». L'Économiste en chef n'a **ni la version des bailleurs ni aucune autre rubrique**.

Le compte réel reçoit le rôle par l'administration (attribution de rôle habituelle). Compte de démonstration, créé par
`seed_internal_officers` (`backend/core/demo/internal_accounts.py`) avec les autres comptes internes, mot de passe de
démonstration et MFA à secret TOTP connu (comptes fictifs, jamais en production ; voir § 13.5) :

| Compte | Rôle | Secret TOTP (base32) |
|---|---|---|
| `economiste@gcl.demo.cd` | `CHIEF_ECONOMIST` | `GCLDEMOECONOMISTEENCHEFAAAAAAAAA` |

## 21.5 Messagerie d'encadrement (`backend/messagerie`)

Messagerie entre l'étudiant (`STUDENT`) ou le chercheur (`RESEARCHER`) et son **professeur référent** (`PROFESSOR`).
Plan d'intégration, §2.2 points 1 et 3.

| Fichier | Rôle |
|---|---|
| `models.py` | `Conversation`, `Message`, `ParticipantState`, `MessageReport`, constante `CONTEXT_MESSAGES`. |
| `migrations/0001_initial.py`, `0002_append_only.py` | Tables `chat_*` ; déclencheur d'ajout seul. |
| `links.py` | Lien d'encadrement actif et synchronisation des conversations. |
| `signals.py` | Synchronisation après enregistrement d'une demande d'encadrement, d'une candidature ou d'un dossier de suivi (chargé par `MessagerieConfig.ready`). |
| `services.py` | Accès, lecture, envoi, accusés de lecture, pièces jointes, signalement, lecture des messages signalés, récapitulatif e-mail. |
| `api.py`, `schemas.py`, `urls.py` | Routes `/api/v1/messagerie/*`. |
| `tasks.py` | Tâche Celery `send_unread_digests`. |

### Modèle de données

| Modèle (table) | Contenu |
|---|---|
| `Conversation` (`chat_conversations`) | `kind` (`REFERENT` seulement ; prépare la conversation étudiant et binôme, non ouverte), `candidate`, `professor`, `status` (`OPEN` « Ouverte », `CLOSED` « Fermée (lecture seule) »), `subject` (problématique ou guichet de l'encadrement, recalculé à chaque synchronisation), `opened_at`, `closed_at`, `closed_reason`, `last_message_at`. Contrainte `uniq_chat_conversation_pair` : **une conversation par paire** (type, candidat, professeur). |
| `Message` (`chat_messages`) | `conversation`, `author`, `body_encrypted` (texte chiffré AES-256-GCM, base64), `attachment` (`documents.Document`, `PROTECT`), `created_at`. Contrainte `uniq_chat_attachment` : une pièce jointe n'est rattachée qu'à un seul message. |
| `ParticipantState` (`chat_participant_states`) | Un par participant et conversation (`uniq_chat_participant_state`) : `last_read_at` (accusé de lecture), `last_digest_at` (dernier récapitulatif e-mail). |
| `MessageReport` (`chat_message_reports`) | `message`, `reporter`, `category` (catégorie du RUP), `reason_encrypted`, `rup_tracking_code`, `status` (`RECEIVED` « Reçu », `REVIEWED` « Examiné par le responsable du suivi »), `review_note_encrypted`, `reviewed_by`, `reviewed_at`. Contrainte `uniq_chat_message_report` : un signalement par message et par auteur. |

**Ajout seul imposé par la base** (migration `0002_append_only`) : fonction `chat_messages_append_only()` et déclencheur
`BEFORE UPDATE OR DELETE ON chat_messages`, qui lèvent « chat_messages est en ajout seul (UPDATE interdit) » ou
« (DELETE interdit) », même pour l'application ou un administrateur passant par l'ORM. L'historique fait foi en cas de
différend ou de signalement ; une erreur se corrige par un nouveau message. `TRUNCATE` (base de test) n'est pas concerné.

**Chiffrement** : texte des messages, motif d'un signalement et note d'examen sont chiffrés au repos (`core.crypto`,
AES-256-GCM) ; la base ne contient que du chiffré. Les pièces jointes sont des `documents.Document` ordinaires : chiffrées
dans le stockage et analysées par l'antivirus comme toute pièce (chapitre 4). Un déchiffrement impossible (clé tournée,
donnée altérée) rend un texte vide, jamais une erreur 500.

### Ouverture et fermeture d'une conversation (`links.py`)

Le lien d'encadrement est **actif** lorsque :

- une demande d'encadrement `ApplicationEndorsement` de type `SUPERVISOR` adressée au professeur est `ACCEPTED`, sur une
  candidature du candidat qui n'est pas `REJECTED`, et dont le dossier de suivi éventuel n'est ni `TERMINE`, ni `ABANDONNE`,
  ni confié à un autre encadreur ;
- ou le professeur est l'encadreur (`FollowUp.supervisor`) d'un dossier de suivi du candidat non terminé (chapitre 12).

`sync_pair` crée la conversation à la première activation du lien (avec un `ParticipantState` par participant), la **ferme
en lecture seule** quand le lien prend fin (« L'encadrement a pris fin : la conversation reste consultable, en lecture
seule. ») et la **rouvre** s'il est rétabli. La synchronisation est déclenchée par les signaux (`safe_sync_pair` : une
erreur de la messagerie ne fait jamais échouer l'encadrement) et répétée à chaque ouverture de la liste des conversations
(`sync_user`), ce qui reprend les liens antérieurs au module ou écrits sans signal. Journal : `messagerie.conversation_open`,
`messagerie.conversation_close`, `messagerie.conversation_reopen`.

```mermaid
%% Figure : Lien d'encadrement et conversation
flowchart LR
    A[Demande d'encadrement acceptée<br/>ou encadreur du dossier de suivi] -->|signal ou ouverture de la messagerie| S[links.sync_pair]
    S -->|lien actif, pas de conversation| O[Conversation OPEN]
    S -->|lien terminé| C[Conversation CLOSED<br/>lecture seule]
    C -->|lien rétabli| O
```

### Règles d'accès (`services.py`, contrôle objet par objet)

| Appelant | Accès |
|---|---|
| Les **deux participants** (`messagerie:use` : `STUDENT`, `RESEARCHER`, `PROFESSOR`) | Lecture et écriture de leurs conversations. Leurs lectures ne sont pas journalisées : leur propre conversation ne laisse pas de trace lisible par l'administration. Conversation fermée : lecture seule (409 « Cet encadrement a pris fin : la conversation est en lecture seule. »). |
| Tout autre étudiant, chercheur ou professeur | **404** « Conversation introuvable. », sans distinction entre inexistante et interdite. |
| `ADMIN` | **403** : aucun droit `messagerie:*` n'est attribué à l'administration (cloisonnement, comme le dispositif d'écoute, chapitre 18). |
| `FOLLOWUP_OFFICER` (`messagerie:review-reported`, MFA obligatoire, `InternalApiView`) | **Seulement les messages signalés** et les `CONTEXT_MESSAGES` (5) messages qui les précèdent dans la conversation ; pièce jointe d'un message signalé. **Chaque lecture est journalisée** (`messagerie.reported_message_read` avec le nombre de messages de contexte, `messagerie.reported_attachment_read`). Sans MFA : 403. |
| Tout autre rôle | 403. |

### Envoi, notifications, accusés de lecture, pièces jointes

- **Envoi** (`POST /messagerie/conversations/<id>/messages`, 201) : texte de **4 000 caractères au plus** (`MAX_BODY`) et/ou
  pièce jointe ; message vide refusé (400). Limites par compte, en plus de la limite générale de l'API : **20 messages par
  minute et 300 par jour** (`SEND_LIMITS`). Écrire vaut lecture de ce qui précède. Journal : `messagerie.message_send`
  (identifiants, jamais le texte).
- **Pièce jointe** : document téléversé au préalable par l'auteur (`POST /documents`), puis cité par
  `attachment_document_id`. Refus si le document appartient à un autre compte (404), est en cours d'analyse antivirale ou
  bloqué (409), ou est déjà joint à un message (409). Téléchargement par `GET /messagerie/messages/<id>/piece-jointe`,
  journalisé (`messagerie.attachment_read`).
- **Notification dans l'application** à chaque nouveau message, **sans son contenu** : « Nouveau message de <auteur> » et un
  lien vers la conversation (`/etudiant`, `/chercheur` ou `/professeur` selon le rôle du destinataire).
- **Récapitulatif e-mail** (`send_unread_digests`) : au plus **un e-mail par heure et par conversation** et par participant
  qui a des messages non lus arrivés depuis le précédent récapitulatif ; délai de grâce de 10 minutes (un message lu dans
  l'application entre-temps ne déclenche rien) ; nombre de messages et auteur seulement, avec la mention « le contenu des
  messages n'est pas repris dans cet e-mail ». Tâche Celery beat `messagerie-recapitulatif-non-lus`
  (`messagerie.tasks.send_unread_digests`, toutes les 600 secondes, `backend/config/celery.py`).
- **Accusés de lecture** : `POST /messagerie/conversations/<id>/lu` avance `last_read_at` au dernier message ; chaque message
  de l'auteur porte `read_by_other` quand l'autre participant l'a lu.
- **Fil** (`GET /messagerie/conversations/<id>`) : les 50 derniers messages (`PAGE_SIZE`), ou ceux postérieurs à `apres`
  (rafraîchissement toutes les 10 secondes, `THREAD_POLL_MS`), ou antérieurs à `avant` (historique).
- **Non-lus** : `GET /messagerie/non-lus` (total et nombre de conversations) alimente la pastille du menu « Messages »
  (`src/components/messagerie/unread-badge.tsx`, « 99+ » au-delà de 99, rafraîchie toutes les 30 secondes, `BADGE_POLL_MS`).

### Signalement (« Signaler ce message »)

Un participant signale un message **de l'autre participant** (`POST /messagerie/messages/<id>/signalement`, 201 ; pas ses
propres messages : 400 ; un seul signalement par message : 409 ; 10 signalements par jour et par compte). Motifs
(`REPORT_CATEGORIES`) et organe compétent du RUP (`doleances.rup.organ_for`, chapitre 18) :

| Catégorie | Libellé (`src/lib/messagerie.ts`) | Organe compétent |
|---|---|---|
| `HARASSMENT` | Harcèlement ou propos humiliants | Cellule Éthique et Équité |
| `CORRUPTION` | Corruption, demande d'argent ou de faveur | Cellule anticorruption |
| `DATA` | Données personnelles | Incubateur Génération Contenu Local |
| `NUISANCE` | Propos inappropriés ou nuisance | Incubateur Génération Contenu Local |

Le signalement est déposé au RUP en mode **nominatif** (`rup.submit`), avec l'auteur, la date et un extrait du message signalé
(1 500 caractères) et le motif éventuel ; le code de suivi (`rup_tracking_code`) est rendu au signalant avec l'organe
compétent. Les responsables du suivi actifs reçoivent une notification sans contenu (« Un participant a signalé un
message… »). Journal : `messagerie.message_report` (catégorie, identifiant du message).

Le responsable du suivi consulte la liste (`GET /messagerie/signalements`, 200 au plus, **sans contenu**), lit le détail
(`GET /messagerie/signalements/<id>` : message signalé et contexte, journalisé), puis le marque examiné avec une note chiffrée
(`POST /messagerie/signalements/<id>/examen`, `messagerie.report_review`).

```mermaid
%% Figure : Signalement d'un message de la messagerie d'encadrement
sequenceDiagram
    participant P as Participant
    participant M as Messagerie
    participant R as RUP (doleances.rup)
    participant F as Responsable du suivi
    P->>M: Signaler ce message (motif)
    M->>R: signalement nominatif (organe selon la catégorie)
    R-->>M: code de suivi
    M-->>F: notification sans contenu
    F->>M: lecture du message signalé et de 5 messages de contexte
    M->>M: journal (reported_message_read)
    F->>M: examen (note chiffrée)
```

### Routes (`messagerie/urls.py`, préfixe `/api/v1`)

| Méthode et route | Permission | Rôle |
|---|---|---|
| `GET /messagerie/conversations` | `messagerie:use` | Conversations de l'appelant (après synchronisation), non-lus, aperçu du dernier message. |
| `GET /messagerie/non-lus` | `messagerie:use` | Total des non-lus (pastille). |
| `GET /messagerie/conversations/<id>` | `messagerie:use` | Fil (`apres`, `avant`), `can_write`, motifs de signalement. |
| `POST /messagerie/conversations/<id>/messages` | `messagerie:use` | Envoyer (201). |
| `POST /messagerie/conversations/<id>/lu` | `messagerie:use` | Accusé de lecture. |
| `GET /messagerie/messages/<id>/piece-jointe` | participants, ou `messagerie:review-reported` pour un message signalé | Télécharger la pièce jointe (journalisé). |
| `POST /messagerie/messages/<id>/signalement` | `messagerie:use` | Signaler (201). |
| `GET /messagerie/signalements` | `messagerie:review-reported` (MFA) | Liste sans contenu, filtre de statut. |
| `GET /messagerie/signalements/<id>` | `messagerie:review-reported` (MFA) | Message signalé et contexte (journalisé). |
| `POST /messagerie/signalements/<id>/examen` | `messagerie:review-reported` (MFA) | Marquer examiné. |

### Front

| Page | Composant |
|---|---|
| `/etudiant/messages`, `/etudiant/messages/[id]` | `src/components/messagerie/messages-workspace.tsx` |
| `/chercheur/messages`, `/chercheur/messages/[id]` | idem |
| `/professeur/messages`, `/professeur/messages/[id]` | idem |
| `/suivi-memoire/messages-signales` (entrée « Messages signalés ») | `src/components/messagerie/reported-messages.tsx` |

Entrée « Messages » avec pastille de non-lus dans les menus des trois espaces ; client et types dans `src/lib/messagerie.ts`.
Sur téléphone, la liste des conversations et le fil sont deux écrans distincts. Chaque message de l'interlocuteur porte un
bouton « Signaler ce message » (choix du motif, précisions facultatives).

![Figure : Fil de la conversation de l'étudiante avec son professeur référent (/etudiant/messages)](images/messagerie-fil.png)

![Figure : Le responsable du suivi lit un message signalé et les messages qui le précèdent (/suivi-memoire/messages-signales)](images/messagerie-signalement-suivi.png)

### Démonstration (`backend/core/demo/messagerie_seed.py`)

`seed_messagerie(admin, log)` (appelé par `seed_demo`) :

- ouvre (`links.sync_pair`) la conversation de **Grace Kalala** (`grace.kalala@etu.unikin.ac.cd`) avec son professeur
  référent, le **Prof. Albert Mbaya** (`albert.mbaya@unikin.ac.cd`, encadrement accepté par le seed de la recherche) et y
  écrit cinq messages suffixés « (démonstration) » ; le professeur a tout lu, l'étudiante n'a pas lu le dernier (pastille
  « Messages ») ;
- complète les « Autres domaines de compétence » des fiches de démonstration qui n'en ont pas (Grace Kalala, Prof. Albert
  Mbaya, `ruth.ngalula@kyu.demo.cd`, `dr.kalombo@recherche.demo.cd`).

Idempotent : une conversation qui contient déjà des messages n'est pas complétée. `reset_messagerie` (appelé par
`--reset-demo`) **conserve** conversations et messages (ajout seul), fermés à la prochaine synchronisation faute
d'encadrement, et renvoie les pièces jointes qu'ils citent pour qu'elles ne soient pas supprimées.

## 21.6 Matching explicable (`backend/matching`)

Plan d'intégration, §2.2 points 4 et 5, et critère de validation 3 : « le matching tient compte du profil, du domaine, du
professeur référent, de la problématique et du guichet ». Chaque suggestion porte un **score sur 100** et la **liste de ses
raisons**, chacune avec ses points : l'utilisateur voit pourquoi elle lui est proposée.

> **Le matching suggère seulement.** Rien n'est attribué automatiquement : la demande d'encadrement et la candidature restent
> décidées par les circuits existants (`applications.endorsements`, chapitre 1). Aucune table de score : les suggestions
> sont recalculées à chaque lecture à partir des fiches, des profils, des problématiques publiées et des liens d'encadrement.

### Référentiel unique des domaines (`matching/domains.py`)

Une seule liste partagée par les fiches FE-GCL-ETUDIANT-2026, ENCADREUR-2026 et LABORATOIRE-2026, les problématiques et les
guichets. Les six codes historiques des fiches sont conservés à l'identique (les fiches déjà remplies restent valides) ; s'y
ajoutent les domaines nommés par le client (énergie, environnement, agriculture, technologie) et ceux des 12 guichets
sectoriels. Ordre des cases dans les fiches (`fiche_choices`) : les six codes historiques (`LEGACY_CODES`) d'abord, puis les
autres ; « Autre » (`AUTRE`) reste proposé pour le domaine principal.

| Code | Libellé | Origine |
|---|---|---|
| `INGENIERIE_MINES` | Ingénierie / Mines | code historique des fiches |
| `INFORMATIQUE` | Informatique | code historique |
| `AGRONOMIE` | Agronomie | code historique |
| `CHIMIE_ENVIRONNEMENT` | Chimie / Environnement | code historique |
| `GESTION_FINANCE` | Gestion / Finance | code historique |
| `GENIE_CIVIL` | Génie civil | code historique |
| `ENERGIE` | Énergie | nommé par le client |
| `ENVIRONNEMENT` | Environnement | nommé par le client |
| `AGRICULTURE` | Agriculture et agro-industrie | nommé par le client |
| `TECHNOLOGIE` | Technologie et numérique | nommé par le client |
| `SANTE` | Santé | guichets sectoriels |
| `BIOTECHNOLOGIES` | Biotechnologies et sciences de laboratoire | guichets sectoriels |
| `TOURISME_HOTELLERIE` | Hôtellerie, gastronomie et tourisme | guichets sectoriels |
| `DESIGN_ARCHITECTURE` | Économie créative, design et architecture | guichets sectoriels |
| `SPORT` | Sport et performance physique | guichets sectoriels |
| `SCIENCES_SOCIALES` | Sciences sociales, ESG et engagement communautaire | guichets sectoriels |
| `DEFENSE_SECURITE` | Défense et sécurité | guichets sectoriels |

Chaque domaine porte des mots-clés (sans accents, en majuscules) qui permettent de le reconnaître dans un texte libre
(`infer` : profil, verrou, sous-spécialité ; recherche en début de mot). **Domaines proches** (`RELATED`, comptent à moitié
environ) : Technologie et Informatique ; Agriculture et Agronomie ; Environnement et Chimie / Environnement ;
Chimie / Environnement et Biotechnologies ; Énergie et Environnement ; Génie civil et Design / architecture ;
Ingénierie / Mines et Chimie / Environnement ; Santé et Biotechnologies ; Santé et Sport.

`GUICHET_DOMAINS` fixe les domaines de chacun des 12 guichets (par exemple `GCL-MVCS` : Ingénierie / Mines,
Chimie / Environnement, Technologie ; `GCL-GIC` : Énergie, Environnement, Agriculture, Génie civil ; `GCL-DSEC` : Défense et
sécurité). Le domaine d'une problématique est celui de son guichet, complété par les mots du verrou (titre, compétences
recherchées). `GET /matching/domaines` publie le référentiel (codes, libellés, domaines proches, guichets qui couvrent
chaque domaine) à toute session.

### Saisie des domaines (fiches d'enregistrement, chapitre 15)

`backend/registration/definitions/base.py` construit `DOMAINS` (choix unique, avec « Autre ») et `SECONDARY_DOMAINS` (cases
à cocher, sans « Autre ») à partir de `matching.domains.fiche_choices`.

| Fiche | Champ `domaine` | Champ `domaines_secondaires` (facultatif, `MULTI`) |
|---|---|---|
| FE-GCL-ETUDIANT-2026 (`etudiant.py`) | « Domaine de compétence principal » | « Autres domaines de compétence (facultatif) » : « Énergie, environnement, agriculture, technologie… », sert à proposer un professeur référent, des problématiques et des guichets. |
| FE-GCL-ENCADREUR-2026 (`encadreur.py`) | « Domaine principal » | « Autres domaines d'expertise (facultatif) » : sert à suggérer des étudiants et des problématiques. |
| FE-GCL-LABORATOIRE-2026 | « Domaine principal » | non |

### Profils (`matching/profiles.py`)

Lus dans les données existantes, sans saisie supplémentaire :

- **candidat** : domaines de la fiche étudiant (principal et autres), à défaut déduits du profil (filière, compétences,
  domaines de recherche) ; université (profil, dossier KYU validé ou fiche ; clés `UNIKIN`, `UNILU`, `UPC`, `UNIGA`,
  `UNIKIS`) ; filière ; niveau (`LICENCE`, `MASTER`, `DOCTORAT`) ; mots significatifs (filière, sujet, mémoire, profil, sans
  mots vides) ; professeur référent actuel, encadreurs ayant décliné, guichets et problématiques de ses candidatures ;
- **professeur** : domaines de la fiche encadreur (principal, autres, sous-spécialité), à défaut domaines d'expertise et titre
  du profil ; université ; niveaux déjà encadrés ; **capacité déclarée** (`capacite_binomes`, **5 par défaut**,
  `DEFAULT_CAPACITY`) et **charge actuelle** (candidats dont le lien d'encadrement est actif, `messagerie.links`) ;
- **problématique** : domaines du guichet et du verrou, mots du verrou, échéance.

Domaine principal manquant : le panneau invite à le renseigner dans la fiche d'enregistrement.

### Poids (`matching/engine.py`)

Correspondance de domaine (`domain_points`) : domaine principal commun (le principal de l'un est dans les domaines de
l'autre) > autre domaine commun > domaine proche ; seule la meilleure correspondance compte.

**Candidat → professeur référent** (`score_professor`, 5 suggestions au plus)

| Critère | Points |
|---|---|
| Domaine : principal commun / autre domaine commun / domaine proche | 40 / 30 / 15 |
| Problématique et guichet : un domaine du professeur couvre un guichet ou une problématique des candidatures du candidat | 15 |
| Même université | 15 |
| Filière : mots communs entre filière ou sujet du candidat et spécialité du professeur | 5 par mot, 10 au plus |
| Niveau : le professeur a déjà encadré des travaux de ce niveau | 5 |
| Disponibilité : 15 × places libres / capacité ; capacité atteinte : 0 et la mention « Capacité d'encadrement déclarée atteinte » | 15 au plus |

**Candidat → problématique** (`score_problem`, 6 au plus ; problématiques échues ou déjà visées exclues)

| Critère | Points |
|---|---|
| Domaine (guichet et verrou) : principal / autre / proche | 40 / 30 / 15 |
| Professeur référent : le domaine du verrou est aussi celui du professeur référent du candidat | 15 |
| Guichet d'une candidature du candidat | 15 |
| Compétences : mots communs entre profil et verrou | 7 par mot, 20 au plus |
| Échéance : aucune ou plus de 30 jours / 7 à 30 jours / moins de 7 jours | 10 / 5 / 0 |

**Candidat → guichet** (`score_guichet`, 3 au plus ; guichets actifs et non sensibles)

| Critère | Points |
|---|---|
| Domaine : principal couvert / autre domaine / domaine proche | 60 / 45 / 20 |
| Candidature en cours dans ce guichet | 20 |
| Problématiques publiées du guichet dans ses domaines | 10 par problématique, 20 au plus |

**Professeur → étudiant ou chercheur en recherche d'encadreur** (`score_student_for_professor`, 8 au plus)

| Critère | Points |
|---|---|
| Domaine : principal / autre / proche | 50 / 35 / 20 |
| Même université | 20 |
| Problématique ou guichet visé dans un domaine du professeur | 20 |
| Niveau déjà encadré | 10 |

Candidats concernés : étudiants et chercheurs actifs ayant un **brouillon de candidature sans encadreur** (aucune demande
`SUPERVISOR` en attente ou acceptée), hors ceux qui ont déjà été déclinés par ce professeur et ceux dont il est déjà le
référent (300 brouillons au plus).

**Professeur → problématique** (`score_problem_for_professor`, 6 au plus)

| Critère | Points |
|---|---|
| Domaine : principal / autre / proche | 60 / 45 / 25 |
| Spécialité : mots communs | 8 par mot, 25 au plus |
| Échéance : aucune ou plus de 30 jours / 7 à 30 jours / moins de 7 jours | 15 / 8 / 0 |

**Seuil d'éligibilité** (`Scored.eligible`, `ELIGIBLE`) : une suggestion n'est retenue que pour une **raison de fond**
(domaine commun ou proche, même université, problématique ou guichet visés, professeur référent, candidature dans le guichet,
compétences ou spécialité communes). La disponibilité, le niveau, l'échéance ou le nombre de problématiques seuls ne suffisent
pas. **Départage** (`services._rank`) : score décroissant, puis ordre alphabétique du nom ou du titre. Le score affiché est
plafonné à 100.

Le professeur référent actuel est présenté à part (« Votre professeur référent ») et exclu des suggestions, comme les
encadreurs qui ont décliné. Un professeur qui s'est dit disponible pour le candidat porte la mention « S'est dit disponible
pour encadrer votre mémoire ».

### « Signaler ma disponibilité » (`matching/models.py`)

Le professeur peut signaler sa disponibilité à un candidat **qui figure dans ses suggestions**
(`POST /matching/professeur/candidats/<id>/disponibilite`) : notification au candidat (« <professeur> est disponible pour vous
encadrer », lien vers ses candidatures), journal `matching.interest`. Seule trace conservée par le matching :
`SupervisionInterest` (table `matching_supervision_interests`, professeur, candidat, date ; contrainte `uniq_matching_interest`,
**une fois par paire** : 409 ensuite ; 20 signalements par jour et par professeur). Candidat hors suggestions : 404. Le
candidat reste libre de son choix.

### Routes (`matching/urls.py`, préfixe `/api/v1`)

| Méthode et route | Permission | Rôle |
|---|---|---|
| `GET /matching/domaines` | toute session | Référentiel des domaines. |
| `GET /matching/recommandations` | `matching:candidate` (`STUDENT`, `RESEARCHER`) | Profil (domaines, éléments manquants), référents, professeurs, problématiques et guichets suggérés, avec score et raisons. |
| `GET /matching/professeur` | `matching:professor` (`PROFESSOR`) | Profil (domaines, capacité, charge), étudiants et problématiques suggérés, méthode. |
| `POST /matching/professeur/candidats/<id>/disponibilite` | `matching:professor` | Signaler sa disponibilité. |

### Front (`src/components/matching/matching-panels.tsx`, client `src/lib/matching.ts`)

| Composant | Où | Contenu |
|---|---|---|
| `CandidateMatchingPanel` | accueil de l'étudiant et du chercheur (`src/components/candidate/overview-page.tsx`) | « Suggestions pour votre parcours » : domaines, « Votre professeur référent », « Professeurs référents suggérés », « Guichets correspondant à vos domaines ». |
| `RecommendedProblems` | problématiques du candidat (`src/components/candidate/problems-page.tsx`) | « Recommandé pour vous ». |
| `ProfessorMatchingPanel` | accueil du professeur (`/professeur`) | Étudiants et chercheurs suggérés, bouton « Signaler ma disponibilité » (« Disponibilité signalée » ensuite). |
| `ProfessorRecommendedProblems` | `/professeur/problematiques` | « Recommandé pour vous ». |

Chaque suggestion affiche son score sur 100 et la liste de ses raisons avec leurs points (`ReasonList`).

![Figure : Panneau « Suggestions pour votre parcours » de l'étudiante : professeurs et guichets suggérés, score et raisons](images/matching-suggestions.png)

## 21.7 Tests

| Fichier | Tests | Couverture |
|---|---|---|
| `backend/documents/tests/test_reference_and_economics.py` | 8 | Empreinte SHA-256 du fichier publié, numéro insensible à la casse et aux espaces, 404 « Document inconnu », registre figé et remplacement unique, registre de l'administration, classeurs identiques aux sources et absents de `public/`, accès au classeur interne (ADMIN, CHIEF_ECONOMIST avec MFA, 401, 403), jamais listé ailleurs, classeur « bailleurs » pour partenaires et investisseurs seulement. |
| `backend/manifeste/tests/test_manifeste.py` | 9 | Parcours complet dépôt, confirmation, validation, publication ; courriel et téléphone chiffrés et jamais publics ; jeton expiré ; doublon avec réponse identique ; limite par IP ; champ piège et cases obligatoires ; vérification d'identité des organisations et refus motivé ; rapprochement automatique de l'Attestation GCL ; routes d'administration réservées. |
| `backend/messagerie/tests/test_messagerie.py` | 17 | Ouverture et fermeture avec l'encadrement, changement d'encadreur, resynchronisation, parcours réel de la demande d'encadrement, refus des autres rôles, 404 des tiers, aucun accès de l'ADMIN, chiffrement et ajout seul, migrations, non-lus et accusés de lecture, notification sans contenu, récapitulatif horaire, limite d'envoi, validation, pièces jointes, signalement au RUP et lecture par le responsable du suivi, refus sans MFA. |
| `backend/matching/tests/test_matching.py` | 13 | Liste unique couvrant les domaines du client et chaque guichet, fiches partageant la liste, route du référentiel, poids par critère, capacité atteinte, score des problématiques, universités et mots, classement et explications, référent à part et aucune affectation, disponibilité signalée, routes réservées, domaine manquant. |

Tests de bout en bout (Playwright) :

- `tests/e2e/manifeste-verification.spec.ts` : téléchargement du Manifeste sans inscription sous son nom d'origine (la Note technique, réservée depuis le 13 novembre 2026, ne l'est plus) ; texte
  intégral, quatre serments, première signature et compteur ; menu et formulaire étiqueté ; courriel de confirmation annoncé
  et rien de publié ; QR code de chaque numéro (document en vigueur, empreinte) ; saisie manuelle et numéro inconnu ;
  `/verifier/<numéro>` et formulaire des attestations ; aucun classeur sous `/telechargements` et téléchargement refusé sans
  session ; un investisseur voit « Documents du Programme » mais jamais la version interne.
- `tests/e2e/messagerie-matching.spec.ts` : échange entre l'étudiante et son professeur référent avec accusé de lecture ;
  liste et fil en deux écrans sur téléphone ; message signalé lisible du seul responsable du suivi, jamais de
  l'administration ; explications du matching pour l'étudiante et le professeur ; domaine de compétence renseigné dans la fiche
  d'enregistrement.
