# KYU Étudiant — contrat d'API pour le front

Référence fonctionnelle : *GCL — Spécification fonctionnelle du KYU (Know Your User) — Profil Étudiant* (6 octobre 2026).
Implémentation : `backend/kyu/` (Django). Spécification OpenAPI à jour : `GET /api/docs/openapi.json` (tags `KYU - …`).
Conformité exigence par exigence : [`conformite.md`](conformite.md).

## 1. Conventions

- Préfixe `/api/v1`. Clés JSON en **camelCase** dans les deux sens (le serveur les convertit). Exception : le contenu de
  `metadata` (pièces) est rendu tel quel (`make`, `captured_at`…).
- Session par cookies httpOnly (`/auth/login`, `/auth/refresh`) comme le reste de la plateforme.
- Enveloppe d'erreur inchangée, avec un champ facultatif `details` :
  ```json
  {"error": {"code": "KYU_SUBMISSION_BLOCKED", "message": "…", "details": {"issues": [{"field": "birthDate", "message": "…"}]}}, "correlationId": "…"}
  ```
- **En-tête `X-Device-Id`** : identifiant aléatoire de l'appareil, généré une fois par le front (ex. `crypto.randomUUID()`
  sans tirets ou 32 octets base64url, 16 à 128 caractères `[A-Za-z0-9_-]`) et conservé dans `localStorage`. À envoyer sur
  `POST /kyu/inscription`, `POST /auth/register` (rôle STUDENT), `POST /kyu/demandeur/soumission`,
  `POST /kyu/demandeur/nouveau-dossier` (on peut l'envoyer partout). Le serveur n'en garde que des empreintes (SHA-256,
  et SHA-256 combiné au user-agent) pour la limite d'inscriptions (SEC-04), la détection multi-comptes (AUTO-06) et la
  liste d'exclusion (EXC-01).
- Dates `AAAA-MM-JJ`, horodatages ISO 8601 UTC.

## 2. Vocabulaire de statut montré au demandeur (KYU-NOT-04)

Le demandeur ne voit **jamais** les états internes, les alertes, les motifs de rejet ni la grille.

| `status` (demandeur) | `label` (à afficher)                         | États internes                                        |
|----------------------|----------------------------------------------|-------------------------------------------------------|
| `BROUILLON`          | Dossier en cours de saisie                   | DRAFT                                                 |
| `SOUMIS`             | Dossier soumis, en cours de traitement       | SUBMITTED, IN_REVIEW, PENDING_COUNTER_VALIDATION      |
| `COMPLEMENT_DEMANDE` | Complément demandé                           | COMPLEMENT_REQUESTED                                  |
| `VALIDE`             | Dossier validé : votre compte est actif      | VALIDATED                                             |
| `REJETE`             | Votre dossier n'a pas pu être validé.        | REJECTED                                              |
| `CLOS`               | Dossier clos                                 | CLOSED (brouillon expiré, complément sans réponse)    |
| `DESACTIVE`          | Compte désactivé                             | REVOKED (en pratique invisible : la session est fermée) |

États internes (vus par les agents) : `DRAFT, SUBMITTED, IN_REVIEW, COMPLEMENT_REQUESTED, PENDING_COUNTER_VALIDATION,
VALIDATED, REJECTED, CLOSED, REVOKED`.

## 3. Accès du compte étudiant (KYU-INS-11, ETA-02)

- Tout **nouvel** étudiant (via `POST /kyu/inscription` ou `POST /auth/register` avec `role=STUDENT`) a un dossier KYU.
  Les étudiants créés avant le KYU (sans dossier) gardent un accès complet.
- Tant qu'aucun dossier n'est `VALIDATED`, toute route authentifiée hors liste ci-dessous répond
  **403 `KYU_PENDING`** → rediriger vers le parcours KYU. Routes ouvertes : `/auth/me`, `/auth/logout`, `/auth/refresh`,
  `/auth/mfa/setup`, `/auth/mfa/verify`, `/auth/change-password`, `/notifications*`, `/kyu/demandeur/*`, routes
  publiques (`/anti-robot/defi`, `/kyu/referentiels/*`, `/guichets`…).
- `GET /auth/me` contient désormais `kyu: {required, status, dossierId, approvedAgentRoles}` : si `required` est vrai,
  afficher le parcours/la page de statut uniquement.
- Révocation (T13) : toute requête suivante est traitée comme non authentifiée (**401**), refresh compris → page de connexion.
- **Connexion avant confirmation de l'e-mail** : **403 `EMAIL_NOT_VERIFIED`** (après vérification du mot de passe).
  Après l'enrôlement TOTP, la connexion exige `mfaCode` (401 `MFA_REQUIRED` sinon) — comportement existant.

## 4. Machine à étapes du demandeur (section 4)

`GET /kyu/demandeur/dossier` → `data.steps[]` : `{step, code, label, complete, locked, issues[], items}`.

| step | code             | Contenu                                                                    | Endpoints |
|------|------------------|----------------------------------------------------------------------------|-----------|
| 1    | `COMPTE`         | e-mail confirmé → téléphone vérifié (OTP) → TOTP enrôlé ; politique de données acceptée. `items` = `{emailVerified, phoneVerified, totpEnrolled, dataPolicyAccepted}` | `POST /kyu/inscription`, `POST /auth/verify-email`, `POST /kyu/demandeur/telephone/code`, `POST /kyu/demandeur/telephone/verification`, `POST /auth/mfa/setup` + `/auth/mfa/verify`, `POST /kyu/demandeur/politique-donnees` |
| 2    | `IDENTITE`       | Identité, localisation, pièce d'identité (saisie manuelle)                 | `PATCH /kyu/demandeur/identite` |
| 3    | `PIECE_IDENTITE` | Recto `ID_FRONT` + verso `ID_BACK` (caméra)                                | téléversement |
| 4    | `PRESENCE`       | Vidéo 5 s `VIDEO` avec geste tiré par le serveur                           | `POST /kyu/demandeur/video/defi` + téléversement |
| 5    | `UNIVERSITE`     | Établissement du référentiel ou fiche nouvelle ; faculté, filière, niveau, matricule, année | `GET /kyu/demandeur/universites?q=`, `PATCH /kyu/demandeur/parcours` |
| 6    | `LEGITIMITE`     | Carte d'étudiant recto/verso, attestation (1–2 pages), relevés (nombre selon le niveau) | téléversement |
| 7    | `RECAPITULATIF`  | Récapitulatif, déclaration sur l'honneur, TOTP                             | `POST /kyu/demandeur/soumission` |

Règles imposées par le serveur :
- Ordre de l'étape 1 : `POST /auth/mfa/setup` répond **409 `KYU_STEP_LOCKED`** tant que le téléphone n'est pas vérifié ;
  toute écriture des étapes 2 à 6 répond **409 `KYU_STEP_LOCKED`** (`details.missing` ⊂ `EMAIL, PHONE, TOTP, DATA_POLICY`)
  tant que l'étape 1 n'est pas complète. Les étapes 2 à 6 se remplissent ensuite dans n'importe quel ordre,
  enregistrement partiel permis (brouillon), reprise à tout moment.
- Après soumission, plus aucune modification (**409 `KYU_DOSSIER_LOCKED`**), sauf les pièces listées dans une demande
  de complément (`data.editablePieces`).
- Brouillon non soumis : rappel par e-mail 7 jours avant, clôture et suppression après `DUREE_BROUILLON` (30 j).

### 4.1 Étape 1 — inscription

`POST /kyu/inscription` (public, `X-Device-Id`)
```json
{"email": "grace@unikin.ac.cd", "phone": "0812345678", "password": "…", "acceptDataPolicy": true, "altcha": "<solution>"}
```
→ 201 `{"message", "userId"}`. Erreurs : 400 `DISPOSABLE_EMAIL`, 400 `VALIDATION_ERROR` (mot de passe < 12 car., sans
les 4 classes ou **présent dans la liste locale de mots de passe compromis** — règle appliquée à toute la plateforme),
409 (e-mail existant), 429 `RATE_LIMITED` (`SEUIL_INSCRIPTIONS` = 3 par IP et par appareil et par heure).

- Contrôle à la saisie (KYU-INS-03) : `GET /kyu/verification-email?email=` → `{valid, disposable}`.
- Renvoi du lien : `POST /kyu/inscription/renvoi-lien {email, altcha}` (réponse identique que le compte existe ou non).
- Le lien `…/verifier-email/<jeton>` est valable `VALIDITE_LIEN` (24 h) → `POST /auth/verify-email {token}` (existant).
- Téléphone : `POST /kyu/demandeur/telephone/code {phone?}` → `{phone, expiresInSeconds: 600, resendAfterSeconds: 60, demoCode?}`
  (`demoCode` uniquement si le serveur a `SMS_DEMO_ECHO=true` — serveurs de démonstration). Erreurs : 429
  `OTP_RESEND_TOO_SOON` (60 s entre deux envois, 5/heure). Puis `POST /kyu/demandeur/telephone/verification {code}`
  → erreurs `OTP_INVALID`, `OTP_EXPIRED`, 429 `OTP_TOO_MANY_ATTEMPTS` (5 essais). Changer de numéro = redemander un code avec `phone`.
- TOTP : routes existantes `/auth/mfa/setup` (QR code) puis `/auth/mfa/verify {code}`.

### 4.2 Étape 2 — identité (`PATCH /kyu/demandeur/identite`)

Tous les champs facultatifs (seuls les champs fournis changent) ; réponse = dossier complet (`GET /kyu/demandeur/dossier`).

| Champ | Règle |
|-------|-------|
| `lastName` (2–60), `postName` (2–60, si sur la pièce), `firstNames` (2–80) | lettres (accents admis), espaces, tirets, apostrophes |
| `sex` | `M` / `F` |
| `birthDate` | date ; âge ≥ `AGE_MIN` (18) vérifié à la soumission |
| `birthPlace` (2–80), `address` (10–200) | texte |
| `nationality` | code ISO 3166-1 alpha-2 (`GET /kyu/referentiels/nationalites`, noms français) |
| `provinceId`, `cityId`, `communeId` | `GET /kyu/referentiels/divisions` (sans `parentId` : provinces ; puis `?parentId=`). Hiérarchie vérifiée (400). |
| `communeText` (2–80) | **seulement si** la ville/territoire choisi a `childrenCount = 0` (référentiel partiel, à valider) |
| `idType` | code de `GET /kyu/referentiels/configuration` → `idTypes[]` (`VOTER_CARD`, `PASSPORT`, `NATIONAL_ID`, paramétrable) |
| `idNumber` | normalisé (majuscules, sans espaces/tirets/points) puis contrôlé par `idTypes[].numberPattern` |
| `idIssueDate` | après la naissance, non future |
| `idExpiryDate` | obligatoire si `expiryRequired` ; ≥ soumission + `MARGE_EXPIRATION` (30 j) |
| `idIssuingAuthority`, `idIssuePlace` | texte |

Les contrôles de complétude sont listés dans `steps[1].issues` (mêmes messages qu'à la soumission).

### 4.3 Étape 5 — université (`PATCH /kyu/demandeur/parcours`)

- D'abord **chercher** : `GET /kyu/demandeur/universites?q=` (nom, sigle, ville ; fiches vérifiées + la fiche proposée par
  le demandeur lui-même). La recherche est obligatoire avant une fiche nouvelle (sinon 409 `KYU_STEP_LOCKED`, `missing: ["UNIVERSITY_SEARCH"]`).
- Puis soit `universityId`, soit `newUniversity` (fiche complète, section 9) :
  `{name, acronym?, foundedYear, officialCode, provinceId, cityId, communeId | communeText, address, officialEmail, website, phone}`.
  La fiche est créée « à vérifier », invisible des autres demandeurs et de `/universites` ; le demandeur la voit avec
  `status: "PENDING"` (jamais « rejetée »).
- Autres champs : `faculty`, `department`, `level` (code de `terminalLevels[]` : seules les années terminales
  configurées sont sélectionnables ; `transcripts` = nombre de relevés exigés), `studentNumber`, `academicYear` (`AAAA-AAAA`,
  année en cours).

### 4.4 Récapitulatif et soumission (`POST /kyu/demandeur/soumission`, `X-Device-Id`)

```json
{"totpCode": "123456", "declarationAccepted": true, "declarationVersion": "2026-10-v1"}
```
- Afficher le texte exact `data.declaration.text` (ou `GET /kyu/referentiels/configuration` → `declarationText`) et la
  case « je certifie… » ; envoyer sa `version`.
- Ré-authentification TOTP (400 `TOTP_INVALID`, un code ne sert qu'une fois).
- Contrôles bloquants AUTO-01 à 03 : 400 `KYU_SUBMISSION_BLOCKED`, `details.issues[]` = `{field, message}` avec
  `field` en camelCase, `pieces.<KIND>` ou `account.<ELEMENT>`.
- Succès → `data` = statut (`SOUMIS`). Notification e-mail + SMS « délai de 72 h ».
- Même route pour répondre à un complément (T6) : 400 `KYU_SUBMISSION_BLOCKED` tant que chaque pièce demandée n'a pas été
  renvoyée.

### 4.5 Statut, nouveau dossier, recours

`GET /kyu/demandeur/statut` →
```json
{"dossierId", "reference": "KYU-2026-4F2A1C", "status": "COMPLEMENT_DEMANDE", "label", "updatedAt",
 "complement": {"pieces": [{"kind": "ID_FRONT", "label": "Pièce d'identité (recto)"}], "deadline": "…"} | null,
 "newDossierAllowed": false, "newDossierAllowedAt": "…" | null,
 "appeal": {"possible": true, "deadline": "…", "filedAt": null, "state": null | "EN_COURS" | "EXAMINE"}}
```
- `POST /kyu/demandeur/nouveau-dossier` (après `CLOS`, `VALIDE` pour modifier son identité, ou `REJETE` une fois
  `DELAI_RESOUMISSION` écoulé ; jamais si exclu) → 403 `KYU_RESUBMISSION_FORBIDDEN` (`details.availableAt`).
  Les saisies sont reprises, pas les pièces.
- **Recours** (ajout au cahier des charges) : `POST /kyu/demandeur/recours {text}` (20–2000 caractères), un seul, dans
  `DELAI_RECOURS` (30 j) après le rejet. Le demandeur ne voit que `EN_COURS` puis `EXAMINE` (ou le dossier repasse
  `SOUMIS` s'il est rouvert) ; jamais le motif interne.

## 5. Protocole de téléversement résumable (KYU-CAP-06 à 10)

Natures (`kind`) et formats (`GET /kyu/referentiels/configuration` → `pieceKinds`) :

| kind | Formats | Emplacements (`slot`) | Caméra seule |
|------|---------|-----------------------|--------------|
| `ID_FRONT`, `ID_BACK` | JPEG | 1 | oui |
| `STUDENT_CARD_FRONT`, `STUDENT_CARD_BACK` | JPEG | 1 | oui |
| `ATTESTATION` | JPEG ou PDF | 1–2 (pages) | non |
| `TRANSCRIPT` | JPEG ou PDF | 1..n, avec `academicYear` obligatoire | non |
| `VIDEO` | MP4 (H.264) ou WebM | 1, avec `challengeId` | oui (caméra frontale) |

1. **Ouvrir** : `POST /kyu/demandeur/televersements`
   `{kind, slot?, academicYear?, sizeBytes, sha256 (hex du fichier complet), mimeType, challengeId?, declaredDurationMs?, declaredHasAudio?}`
   → 201 `{uploadId, chunkSize (524288), totalChunks, receivedChunks: [], complete, expiresInSeconds}`.
   Erreurs : 413 (> `TAILLE_MAX_FICHIER`, 3 Mio), 400 `KYU_FILE_TYPE_NOT_ALLOWED`, 409 `KYU_DOSSIER_LOCKED`
   (pièce non modifiable), 409 `KYU_CHALLENGE_INVALID` (vidéo).
2. **Envoyer** chaque morceau : `PUT /kyu/demandeur/televersements/{uploadId}/morceaux/{index}` (index 0…), corps binaire
   brut `Content-Type: application/octet-stream`, taille exacte `chunkSize` (sauf le dernier), en-tête facultatif
   `X-Chunk-Sha256`. Renvoyer un morceau le remplace.
3. **Reprendre** après coupure : `GET /kyu/demandeur/televersements/{uploadId}` → `receivedChunks` ; renvoyer les manquants.
   La session vit 24 h (prolongée à chaque morceau).
4. **Finaliser** : `POST /kyu/demandeur/televersements/{uploadId}/finalisation` → 201 pièce
   `{id, kind, slot, academicYear, mimeType, sizeBytes, sha256, uploadedAt, pageCount, gestureLabel}`.
   Erreurs : 409 `KYU_UPLOAD_INCOMPLETE`, 400 `KYU_UPLOAD_CHECKSUM`, 400 `KYU_FILE_TYPE_MISMATCH` (signature binaire ≠ type
   annoncé), 400 `KYU_RESOLUTION_TOO_LOW` (pièces caméra < `RESOLUTION_MIN_PIECE`, 1600 px grand côté), 400
   `KYU_VIDEO_INVALID` (durée lue ≠ 5 s ±1/1,5 s, piste audio détectée), 422 `KYU_FILE_QUARANTINED` (antivirus) → proposer
   de recommencer la capture.
- Une nouvelle pièce au même `kind`/`slot` remplace la précédente (reprise de capture). Brouillon : `DELETE /kyu/demandeur/pieces/{id}`.
- Aperçu pour le récapitulatif : `GET /kyu/demandeur/pieces/{id}/contenu` (contenu neutralisé, `no-store`, à afficher en `blob:`).

**Vidéo** : `POST /kyu/demandeur/video/defi` → `{challengeId, gesture, gestureLabel, issuedAt, expiresAt, durationSeconds: 5}`.
Afficher le geste **avant** de démarrer l'enregistrement ; un nouveau défi à chaque tentative ; validité
`VALIDITE_DEFI_VIDEO` (10 min) et usage unique (consommé à la finalisation).

## 6. Ce que le front doit faire lui-même (non vérifiable par le serveur)

- **Caméra seule** (CAP-01, VID-05) : pour `ID_*`, `STUDENT_CARD_*` et `VIDEO`, capturer par `getUserMedia` + `<canvas>`
  (ou `MediaRecorder`), **jamais** de `<input type="file">` ni d'accès à la galerie. Attestation et relevés : caméra ou PDF.
- Cadre de positionnement aux proportions de la pièce (CAP-02 ; carte ID-1 ≈ 85,6 × 54 mm).
- Contrôles sur l'appareil avant envoi (CAP-03) : netteté (variance du laplacien), luminosité, reflets (pixels saturés),
  avec message d'aide et refus de la capture ; reprises illimitées (CAP-05).
- Résolution ≥ `minPieceResolutionPx` sur le grand côté, compression JPEG qualité 0,85 (CAP-04).
- Vidéo (VID-02/03) : caméra frontale, 720p, 30 i/s, ~1,5 Mbit/s, **sans piste audio** (`audio: false`), arrêt
  automatique à `videoDurationSeconds` (5 s), format MP4 H.264 ou WebM. Envoyer `declaredDurationMs` et
  `declaredHasAudio`. Le serveur ne peut pas toujours lire la durée (WebM de `MediaRecorder` sans `Duration` : il lit
  alors les horodatages des blocs ; sinon il le signale au vérificateur).
- Calculer le SHA-256 du fichier final (`crypto.subtle.digest`) avant l'ouverture du téléversement.
- Récapitulatif complet avant soumission (INS-07) ; cocher la déclaration ; saisir le TOTP.
- Écran vérificateur : filigrane superposé à la vidéo (nom + horodatage) — les images et PDF arrivent déjà filigranés
  du serveur ; pas de bouton de téléchargement, `contextmenu` désactivé, affichage par `blob:` uniquement (SEC-07).

## 7. Agents KYU : prérequis et WebAuthn

Rôles `KYU_VERIFIER` et `KYU_SUPERVISOR`, distincts de `ADMIN` (un administrateur ne peut pas les recevoir : 409).
Chaque route de revue vérifie dans l'ordre :
1. permission du rôle (403 `FORBIDDEN`) ;
2. pas de rôle ADMIN (403 `KYU_ACCESS_DENIED`) ;
3. **rôle approuvé par un autre superviseur** (403 `KYU_AGENT_NOT_APPROVED`) — un rôle attribué par un administrateur est
   inactif jusqu'à `POST /kyu/supervision/agents/{assignmentId}/approbation` ; amorçage du premier superviseur par la
   commande serveur `manage.py kyu_bootstrap_supervisor` ;
4. **clé de sécurité** : 403 `WEBAUTHN_ENROLLMENT_REQUIRED` (aucune clé) ou 403 `WEBAUTHN_REQUIRED` (pas présentée dans
   cette session).

Flux WebAuthn (navigateur, champs binaires en base64url) :
- Enregistrement : `POST /kyu/webauthn/enregistrement/options` → `data.publicKey` (options `PublicKeyCredentialCreationOptions`
  JSON : décoder `challenge`, `user.id`, `excludeCredentials[].id`) → `navigator.credentials.create({publicKey})` →
  `POST /kyu/webauthn/enregistrement {credential: JSON.stringify(<PublicKeyCredential encodé base64url>), name}`.
  Utiliser de préférence `PublicKeyCredential.parseCreationOptionsFromJSON()` / `credential.toJSON()`.
  Par défaut (`KYU_WEBAUTHN_CROSS_PLATFORM_ONLY`) seules les clés physiques sont demandées et un authentificateur
  `platform` est refusé. Ajouter une 2e clé exige une session déjà vérifiée.
- À chaque session : `POST /kyu/webauthn/authentification/options` → `navigator.credentials.get({publicKey})` →
  `POST /kyu/webauthn/authentification {credential}` → `{verified, expiresInSeconds: 43200}`. La vérification est liée à
  la session (famille du jeton de rafraîchissement) : une nouvelle connexion exige une nouvelle présentation.
- `credential` est une **chaîne** JSON (pour que la conversion camelCase/snake_case ne l'altère pas).
- `GET /kyu/webauthn/cles` ; perte de clé : l'administrateur appelle `DELETE /kyu/admin/agents/{userId}/cles-securite`.

## 8. Endpoints agents

### Revue (`kyu:review`)
| Méthode | Route | Rôle |
|---------|-------|------|
| GET | `/kyu/revue/file` | compteurs `{waiting, escalated, supervisorQueue, currentDossierId, currentLockedUntil}` — **aucune liste** (REV-03) |
| POST | `/kyu/revue/prendre` | T3 : dossier suivant (escalades d'abord, puis échéance SLA) verrouillé `DUREE_VERROU` ; `data: null` si file vide |
| GET | `/kyu/revue/dossiers/{id}` | détail (détenteur du verrou ou superviseur) |
| POST / DELETE | `/kyu/revue/dossiers/{id}/verrou` | prolonger / rendre à la file (T4) |
| POST | `/kyu/revue/dossiers/{id}/conflit` | `{reason}` ACT-02 : retour en file, dossier inaccessible à jamais |
| PUT | `/kyu/revue/dossiers/{id}/grille/{G1..G8}` | `{verdict: CONFORME|NON_CONFORME, comment}` (commentaire obligatoire si NC) |
| POST | `/kyu/revue/dossiers/{id}/alertes/{alertId}/examen` | `{comment, dismissed}` (G8 ; `dismissed` = alerte levée) |
| POST | `/kyu/revue/dossiers/{id}/decision` | `{decision: VALIDATE|REJECT|REQUEST_COMPLEMENT, reasonCode?, comment?, isFraud?, pieces?}` |
| POST | `/kyu/revue/dossiers/{id}/universite` | `{decision: CONFIRM|REJECT, source, registrarContacts?}` (UNI-03/04) |
| GET | `/kyu/revue/dossiers/{id}/pieces/{pieceId}/contenu?page=` | image/page filigranée (JPEG) ou vidéo (Range) |

Chaque action du détenteur prolonge son verrou. Erreurs : 403 `KYU_LOCK_REQUIRED`, 409 `KYU_GRID_INCOMPLETE`
(`details.missing`), 409 `KYU_ALERTS_UNREVIEWED` (`details.alertIds`), 409 `KYU_TRANSITION_FORBIDDEN`, 409 (identité déjà
validée, DON-02), 503 `KYU_PDF_RENDER_UNAVAILABLE`.

Règles de décision (section 8) : `VALIDATE` exige les 8 points CONFORME, chaque alerte examinée **et levée**, une université
vérifiée ; sans alerte et instruit par un vérificateur → `VALIDATED` (T8) ; avec alerte ou instruit par un superviseur →
`PENDING_COUNTER_VALIDATION` (T9). `REJECT` exige ≥ 1 point NC, `reasonCode` ∈ `INVALID_DOCUMENT, IDENTITY_MISMATCH,
PRESENCE_FAILURE, STUDENT_STATUS_NOT_PROVEN, DOCUMENT_FRAUD, DUPLICATE, EXCLUSION` et un commentaire (≥ 10 car.) → T9
(fraude implicite pour `DOCUMENT_FRAUD`/`EXCLUSION`). `REQUEST_COMPLEMENT` exige `pieces` (kinds), au plus `MAX_COMPLEMENTS` → T5.

**Détail du dossier** (`KyuReviewerDossier`) : `alerts[]` en tête (exclusion d'abord) `{code, label, control, explanation,
details, review}` ; `identity` (saisi + normalisé), `location`, `contact`, `idDocument`, `academic.university`
(fiche, `applicantSupplied`, `warning` à afficher : « ne jamais utiliser ces coordonnées », `similar[]` UNI-07,
`registrarContacts`) ; `pieces[]` (`metadata`, `retouchFlags`, `phash`, `gesture`, `gestureLabel`, `pageCount`) ;
`grid[]` (8 points avec `expected`) ; `sla` ; `proposal` ; `complements` ; `history` ; `appeal`.
Écran attendu : champs saisis à côté de l'image de la pièce correspondante avec zoom (REV-04) ; vidéo, geste demandé et
photo de la pièce côte à côte (REV-05).

**Rendu des pièces** : images re-rendues en JPEG avec filigrane (nom de l'agent + horodatage UTC) ; PDF : une page par
appel (`?page=1..`, en-tête `X-Page-Count`) ; vidéo : octets bruts avec `Accept-Ranges`/206. Toujours
`Cache-Control: no-store`, `Content-Disposition: inline`. Chaque consultation est tracée (SEC-08). Charger en `fetch` →
`URL.createObjectURL`.

### Supervision (`kyu:supervise`)
| Méthode | Route | |
|---------|-------|---|
| GET | `/kyu/supervision/file` | `{counterValidation, supervisorQueue, escalated, inReview, appeals}` (le superviseur peut ouvrir ces dossiers par id) |
| POST | `/kyu/supervision/dossiers/{id}/contre-validation` | `{decision: CONFIRM|RETURN, comment}` — T10/T11/T12 ; 403 `KYU_SAME_AGENT` si instructeur |
| POST | `/kyu/supervision/dossiers/{id}/reaffectation` | `{agentId}` |
| POST | `/kyu/supervision/dossiers/{id}/revocation` | `{reasonCode, comment}` — T13 |
| POST | `/kyu/supervision/dossiers/{id}/recours` | `{decision: MAINTAIN|REOPEN, comment, agentId?}` — REOPEN = T14 (ajout), autre agent |
| GET | `/kyu/supervision/exclusions?includeRemoved=` | valeurs masquées |
| POST | `/kyu/supervision/exclusions/{entryId}/retrait` | `{reason}` (EXC-02) |
| GET | `/kyu/supervision/agents` | agents et approbations |
| POST | `/kyu/supervision/agents/{assignmentId}/approbation` | approuver un rôle (pas le sien) |
| GET | `/kyu/tableau-de-bord?jours=30` | SLA-04 (superviseurs et administrateurs) |

Le superviseur reçoit via « prendre » d'abord sa file propre (alertes exclusion, dossiers à 72 h). Il ne valide jamais
seul ce qu'il a instruit.

### Administration (`kyu:configure`, ADMIN — aucune pièce, aucune décision)
| Méthode | Route | |
|---------|-------|---|
| GET / PATCH | `/kyu/admin/parametres`, `/kyu/admin/parametres/{cle}` | `{value}` ; effet immédiat ; tracé |
| GET / POST / PATCH | `/kyu/admin/divisions`, `/kyu/admin/divisions/{id}` | référentiel administratif |
| GET / POST | `/kyu/admin/agents` | `{email, fullName, phone?, role}` : compte nominatif + lien de mot de passe (48 h) |
| DELETE | `/kyu/admin/agents/{userId}/cles-securite` | perte de clé |
| GET | `/kyu/admin/universites?statut=` | toutes les fiches |
| PATCH | `/universites/{id}` | modification d'une fiche (UNI-05, tracée) |
| POST | `/admin/users/{id}/roles` | existant : accepte `KYU_VERIFIER` / `KYU_SUPERVISOR` (inactifs jusqu'à approbation) |

## 9. Notifications (section 10)

E-mail (+ SMS selon le tableau) via la file existante ; le contenu ne reprend que le prénom et le statut.
Types : `KYU_SUBMITTED` (e-mail + SMS), `KYU_COMPLEMENT_REQUESTED` (e-mail + SMS : pièces + date limite),
`KYU_COMPLEMENT_REMINDER` (mi-délai et veille), `KYU_VALIDATED` (e-mail + SMS + lien de connexion), `KYU_REJECTED`
(« Votre dossier n'a pas pu être validé. », identique quel que soit le motif), `KYU_CLOSED`, `KYU_DRAFT_REMINDER`,
`KYU_APPEAL_DECIDED`, `KYU_ESCALATION` (cloche des superviseurs). Elles apparaissent aussi dans `GET /notifications`.

## 10. Codes d'erreur KYU

`KYU_PENDING`, `EMAIL_NOT_VERIFIED`, `DISPOSABLE_EMAIL`, `KYU_STEP_LOCKED`, `KYU_DOSSIER_LOCKED`, `KYU_SUBMISSION_BLOCKED`,
`TOTP_INVALID`, `OTP_INVALID`, `OTP_EXPIRED`, `OTP_TOO_MANY_ATTEMPTS`, `OTP_RESEND_TOO_SOON`, `KYU_FILE_TYPE_NOT_ALLOWED`,
`KYU_FILE_TYPE_MISMATCH`, `KYU_UPLOAD_CHECKSUM`, `KYU_UPLOAD_INCOMPLETE`, `KYU_RESOLUTION_TOO_LOW`, `KYU_VIDEO_INVALID`,
`KYU_FILE_QUARANTINED`, `KYU_CHALLENGE_INVALID`, `KYU_RESUBMISSION_FORBIDDEN`, `KYU_AGENT_NOT_APPROVED`,
`WEBAUTHN_REQUIRED`, `WEBAUTHN_ENROLLMENT_REQUIRED`, `WEBAUTHN_INVALID`, `KYU_ACCESS_DENIED`, `KYU_LOCK_REQUIRED`,
`KYU_SAME_AGENT`, `KYU_GRID_INCOMPLETE`, `KYU_ALERTS_UNREVIEWED`, `KYU_TRANSITION_FORBIDDEN`, `KYU_PDF_RENDER_UNAVAILABLE`,
plus les codes génériques (`VALIDATION_ERROR`, `CONFLICT`, `PAYLOAD_TOO_LARGE`, `RATE_LIMITED`…).

## 11. Données de démonstration et tests E2E

- `manage.py seed_demo` crée en plus (mot de passe `SEED_DEMO_PASSWORD`) : `superviseur.kyu@kyu.demo.cd`,
  `verificateur.kyu@kyu.demo.cd` (approuvés, **sans clé** : à enregistrer à la première connexion), et 4 demandeurs :
  `divine.mukendi@` (soumis, alertes « document suspect » + « université à vérifier »), `josue.kabeya@` (complément
  demandé), `ruth.ngalula@` (validé), `cedric.lukusa@` (rejeté) — domaine `@kyu.demo.cd`. Ces demandeurs ont TOTP enrôlé
  avec le secret de démonstration `SEED_KYU_TOTP_SECRET` (défaut `GCLKYUDEMOTOTPSECRETAAAAAAAAAAAA`, à saisir dans une
  application d'authentification). Pour jouer le parcours complet, créer un compte neuf (avec `SMS_DEMO_ECHO=true`).
  Les vidéos du jeu de démonstration sont des conteneurs MP4 synthétiques (non lisibles).
- Les étudiants historiques du seed n'ont pas de dossier KYU : accès inchangé.
- Étudiant validé en une commande (E2E) : `manage.py kyu_create_validated_student --email … --password …`
  (`KYU_TEST_TOOLS_ENABLED=true` requis ; par défaut = `DJANGO_DEBUG`).
- E2E qui inscrivent de nombreux étudiants : relever `SEUIL_INSCRIPTIONS` via `PATCH /kyu/admin/parametres/SEUIL_INSCRIPTIONS`.
- E2E des écrans agents : `KYU_WEBAUTHN_REQUIRED=false` (tests automatisés uniquement) ou authentificateur virtuel du
  navigateur (Playwright/CDP `WebAuthn.addVirtualAuthenticator`, `transport: "usb"`).
