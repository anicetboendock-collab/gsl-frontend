# Guide d'intégration mobile — API GCL

Contrat entre un client natif (l'application Flutter des brigades `mobile/`,
ou tout autre client) et l'API Django. Il complète, sans la remplacer, la
spécification OpenAPI, qui fait foi pour les schémas exacts.

| Source | Contenu |
|---|---|
| `GET /api/docs/openapi.json` | Spécification OpenAPI 3 complète, générée par drf-spectacular depuis le code (`backend/*/schemas.py`, `backend/*/api.py`) ; rendue par la page web `/api-docs` |
| `mobile/README.md` | Fonctionnement de l'application des brigades, stockage local, synchronisation |
| `backend/collecte/services.py` | Règles de synchronisation, chaîne canonique |
| [Chapitre 7 du guide technique](../technical-guide/07-moteur-arbitrage.md) | Règles de recevabilité et calcul de l'IAC |

Les identifiants d'opération OpenAPI (`operationId`) sont indiqués entre
crochets, par exemple [`collecteSync`].

## Sommaire

1. [Conventions](#1-conventions)
2. [Authentification](#2-authentification)
3. [Enveloppe d'erreur](#3-enveloppe-derreur)
4. [Limites de débit](#4-limites-de-débit)
5. [Anti-robot ALTCHA](#5-anti-robot-altcha)
6. [Collecte citoyenne](#6-collecte-citoyenne)
7. [Doléances depuis l'application](#7-doléances-depuis-lapplication)
8. [Exemple de bout en bout](#8-exemple-de-bout-en-bout)
9. [Limites connues](#9-limites-connues)

---

## 1. Conventions

- **Base** : `<API_BASE_URL>/api/v1` ; en production, même hôte que le portail
  (`https://<domaine>/api/v1`). En développement, l'API Django écoute sur
  `http://127.0.0.1:8000` (`http://10.0.2.2:8000` depuis l'émulateur Android).
- **JSON en camelCase** dans les deux sens. Exception : les clés *à l'intérieur*
  des champs JSON libres (`answers`, `polygon`, `metadata`…) sont transmises
  telles quelles (`"AC2.1"` reste `"AC2.1"`).
- **Succès** : `{"data": …}` ; listes paginées : `{"data": [...], "page", "pageSize", "total"}`.
- **Décimaux** (scores, coordonnées, précisions) : renvoyés en **chaînes**
  normalisées (`"10"`, `"4.5"`) ; acceptés en entrée en chaîne ou en nombre.
- **Identifiants** : UUID en chaîne. **Dates** : ISO 8601 UTC avec
  millisecondes (`2026-09-29T08:15:42.000Z`).
- Toute réponse porte l'en-tête `x-correlation-id` ; un client peut fournir le
  sien (UUID) dans `X-Correlation-Id` pour relier ses journaux à ceux du serveur.

## 2. Authentification

### 2.1 Où sont les jetons

L'API émet deux jetons JWT RS256 (`backend/core/tokens.py`) :

| Jeton | Durée | Cookie (développement) | Cookie (production, `COOKIE_SECURE=true`) |
|---|---|---|---|
| Accès | 15 min | `gcl_access_token` | `__Host-gcl_access_token` |
| Rafraîchissement | 7 jours, rotation à chaque usage | `gcl_refresh_token` | `__Host-gcl_refresh_token` |

**Les jetons ne sont renvoyés que dans des en-têtes `Set-Cookie`**
(`HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` en production) ; aucune
réponse ne les contient dans son corps.

L'API accepte le jeton d'accès de deux façons (`backend/core/authentication.py`) :

1. le cookie d'accès ;
2. à défaut de cookie, l'en-tête `Authorization: Bearer <jeton d'accès>`.

Le cookie est prioritaire : si un cookie d'accès expiré est présent, un
en-tête Bearer valide n'est **pas** consulté.

`POST /auth/refresh` et `POST /auth/logout` lisent le jeton de
rafraîchissement **uniquement dans le cookie**. Conséquence pratique : un
client mobile doit tenir un **magasin de cookies** (cookie jar) persistant et
sécurisé, qui rejoue les cookies reçus. C'est l'approche de l'application
Flutter (`PersistCookieJar` adossé au Keystore/Keychain,
`mobile/lib/data/secure_cookie_storage.dart`). L'en-tête Bearer n'apporte rien
de plus à un client qui tient déjà un cookie jar ; il existe pour des outils
qui ne gèrent pas les cookies sur les routes autres que le rafraîchissement.

En production, les cookies `__Host-` exigent HTTPS ; un client en HTTP clair
ne les recevra ni ne les renverra.

### 2.2 Connexion [`authLogin`]

```http
POST /api/v1/auth/login
Content-Type: application/json

{"email": "brigade1@collecte.demo.cd", "password": "…", "mfaCode": "123456"}
```

- `mfaCode` (6 chiffres) seulement si la MFA est active. Sans lui : **401
  `MFA_REQUIRED`** ; redemander le code et renvoyer la requête complète.
- Succès **200** : `{"data": {"user": {"id", "email", "fullName", "roles": ["FIELD_SURVEYOR"]}}}`
  et les deux `Set-Cookie`.
- Échecs : 401 `UNAUTHORIZED` (identifiants invalides, compte désactivé ou
  expiré, code MFA faux), **423 `ACCOUNT_LOCKED`** après 5 échecs (30 min),
  429 au-delà de 5 tentatives par minute et par IP.
- Un compte `PENDING_VERIFICATION` (e-mail non vérifié) peut se connecter, et
  une connexion réussie le fait passer `ACTIVE`
  (`accounts/services._on_successful_login`) : la vérification de l'e-mail
  n'est donc pas un préalable à la connexion.
- **Aucune preuve de travail n'est exigée à la connexion** (§5).

Un client réservé aux brigades doit vérifier que `roles` contient
`FIELD_SURVEYOR` et refuser sinon (l'API refuserait de toute façon les routes
de collecte en 403).

### 2.3 Profil [`authMe`]

`GET /api/v1/auth/me` → `{"data": {"id", "email", "fullName", "phone",
"mfaEnabled", "emailVerifiedAt", "createdAt", "roles": [{"role", "guichetId"}],
"studentProfile", …}}`. Utile pour valider la session au démarrage (et
déclencher un rafraîchissement si elle a expiré).

### 2.4 Rafraîchissement [`authRefresh`]

`POST /api/v1/auth/refresh`, sans corps, avec le cookie de rafraîchissement.
Réponse identique à la connexion, avec **deux nouveaux cookies** : l'ancien
jeton de rafraîchissement est révoqué.

Règles à respecter côté client (`backend/accounts/services.refresh_session`) :

- **un seul rafraîchissement à la fois** : réutiliser un jeton de
  rafraîchissement déjà consommé est traité comme un vol de session et
  **révoque toute la famille** de jetons (l'utilisateur doit se reconnecter).
  Si plusieurs requêtes reçoivent 401 en même temps, elles doivent attendre le
  même rafraîchissement, puis être rejouées une fois ;
- enregistrer les nouveaux cookies **avant** de rejouer quoi que ce soit ;
- 401 sur `/auth/refresh` → session terminée (jeton expiré, révoqué, compte
  non `ACTIVE`) : passer en mode « session expirée », conserver les données
  locales, redemander la connexion.

Algorithme recommandé : sur 401 d'une route autre que `/auth/login` et
`/auth/refresh` → rafraîchissement mutualisé → une seule nouvelle tentative →
si nouvel échec, session expirée. C'est ce que fait
`mobile/lib/api/api_client.dart`.

### 2.5 Déconnexion [`authLogout`]

`POST /api/v1/auth/logout` (session requise, sans corps) : révoque le jeton de
rafraîchissement courant et expire les cookies. Le jeton d'accès déjà émis
reste techniquement valable jusqu'à son expiration (15 min au plus) : effacer
le cookie jar localement.

### 2.6 Comptes des brigades

Le rôle `FIELD_SURVEYOR` n'est pas auto-inscriptible : un administrateur crée
ou désigne le compte, lui attribue le rôle, puis l'affecte à une ou plusieurs
campagnes (chapitre 6 du guide technique, §6.7). Les routes d'inscription et
de mot de passe oublié existent (`authRegister`, `authPasswordResetRequest`)
mais exigent une preuve de travail (§5).

## 3. Enveloppe d'erreur

Toute erreur (`backend/core/errors.py`) :

```json
{"error": {"code": "VALIDATION_ERROR", "message": "Donnees invalides."}, "correlationId": "5b0f…"}
```

| HTTP | `code` | Cas typiques |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Corps invalide (le détail des champs n'est **jamais** renvoyé), preuve de travail manquante ou invalide, photo non JPEG/PNG ou > 8 Mo |
| 401 | `UNAUTHORIZED` | Pas de session, jeton expiré ou invalide, identifiants faux |
| 401 | `MFA_REQUIRED` | Connexion d'un compte à MFA sans `mfaCode` |
| 403 | `FORBIDDEN` | Permission absente, enquêteur non affecté à la campagne |
| 404 | `NOT_FOUND` | Ressource inexistante **ou hors de votre périmètre** (campagne close ou non affectée, entité d'un autre) |
| 405, 406, 415 | `METHOD_NOT_ALLOWED`, `NOT_ACCEPTABLE`, `UNSUPPORTED_MEDIA_TYPE` | Erreur d'intégration |
| 409 | `CONFLICT` | Transition impossible, identifiant client déjà utilisé par un autre compte |
| 413 | `PAYLOAD_TOO_LARGE` | Pièce de plus de 50 Mo (route générique `/documents`) |
| 423 | `ACCOUNT_LOCKED` | Compte verrouillé |
| 429 | `RATE_LIMITED` | Limite de débit (§4) |
| 500 | `INTERNAL_ERROR` | Erreur serveur ; transmettre le `correlationId` |

Le message est rédigé pour un utilisateur francophone mais n'est pas un
contrat : un client décide sur `code` et sur le statut HTTP.

## 4. Limites de débit

`backend/core/ratelimit.py` — fenêtre fixe de 60 s, réponse 429.

| Portée | Limite |
|---|---|
| Utilisateur authentifié, toutes routes | 50 requêtes / min |
| `POST /collecte/photos`, `POST /collecte/synchronisation` | 600 requêtes / min |
| `POST /auth/login` (par IP) | 5 / min |
| `POST /auth/refresh` (par IP) | 30 / min |
| `POST /doleances` anonyme (par IP) | 5 / 10 min |

**Attention** : les deux limites d'un même utilisateur partagent le même
compteur. Une synchronisation qui envoie plus de 50 requêtes dans la minute
(par exemple 60 photos) fait répondre 429 aux autres routes (`/auth/me`,
`/collecte/campagnes`, `/doleances`) jusqu'à la fin de la fenêtre. Ordonner la
synchronisation en conséquence (photos et formulaires d'abord, doléances et
rafraîchissement de la liste des campagnes ensuite, ou après une pause), et
traiter tout 429 par une nouvelle tentative différée d'au moins 60 s.

## 5. Anti-robot ALTCHA

Preuve de travail auto-hébergée (`backend/core/altcha.py`), exigée
**uniquement** sur :

| Route | Quand |
|---|---|
| `POST /auth/register` | toujours |
| `POST /auth/password-reset/request` | toujours |
| `POST /doleances` | dépôt anonyme (pas pour une brigade connectée) |

**La connexion n'en exige pas** : elle est protégée par la limite de 5
requêtes/min par IP et le verrouillage de compte, et doit rester utilisable
depuis l'application sans calcul préalable. Un champ `altcha` envoyé à
`/auth/login` est ignoré.

Protocole : `GET /api/v1/anti-robot/defi` [`antiRobotChallenge`] renvoie
`{"algorithm": "SHA-256", "challenge", "maxnumber": 50000, "salt", "signature"}` ;
trouver `n` (0 ≤ n ≤ maxnumber) tel que `hex(SHA-256(salt + n)) == challenge`,
puis envoyer dans le champ `altcha` la chaîne
`base64(JSON {"algorithm", "challenge", "number": n, "salt", "signature"})`.
Un défi est valable 10 minutes et **une seule fois**.

## 6. Collecte citoyenne

Permission requise : `collecte:submit` (rôle `FIELD_SURVEYOR`).

### 6.1 Campagnes [`collecteCampaignsList`, `collecteCampaignsRetrieve`]

- `GET /api/v1/collecte/campagnes` : pour un enquêteur, les campagnes **`OPEN`**
  auxquelles il est affecté.
- `GET /api/v1/collecte/campagnes/{id}` : détail. Une campagne close ou non
  affectée répond **404** pour un enquêteur.

Champs utiles du détail :

| Champ | Usage côté application |
|---|---|
| `id`, `title`, `period`, `territory`, `entityName`, `status`, `ussdCode` | Affichage |
| `polygon` | GeoJSON `Polygon`, coordonnées **[longitude, latitude]** ; contrôle local « point dans le polygone » |
| `chefferies` | Liste fermée des chefferies acceptées |
| `maxGpsAccuracyM` (`"10"`), `minPhotos` (2), `duplicateRadiusM` (`"3"`), `maxClockSkewMinutes` (1 440), `minHouseholds`, `minChefferies` | Règles à appliquer avant enregistrement |
| `questions` | `[{ref, pillar, label, scale}]` : critères IAC à noter de 0 à 4 (tous sauf `AC1.3`, qui vient de l'USSD) |
| `progress` | `households`, `chefferies`, `quorumReached`, `missing`, `rejected`, `ussd` : état au moment du téléchargement |

### 6.2 Photos [`collectePhotosUpload`]

```http
POST /api/v1/collecte/photos
Content-Type: multipart/form-data; boundary=…

file=<JPEG ou PNG, 8 Mo au plus>
```

Réponse **201** : `{"data": {"id": "<uuid>", "originalSha256": "<64 hex>"}}`.

- Le type est détecté sur le contenu ; seuls JPEG et PNG sont acceptés.
- `originalSha256` est le SHA-256 **des octets reçus**. Le serveur ré-encode
  ensuite l'image (neutralisation) et la chiffre : l'empreinte du fichier
  stocké diffère, c'est pourquoi l'empreinte d'origine est conservée à part.
  L'application compare `originalSha256` à l'empreinte qu'elle a calculée ; un
  écart signifie une altération en transit.
- Une photo n'appartient qu'à l'enquêteur qui l'a envoyée et ne peut être
  rattachée qu'à **un seul** formulaire.
- Envoyer chaque photo **une fois**, puis mémoriser son `id` : une reprise
  après coupure ne doit pas la renvoyer (sinon une photo orpheline est créée).

### 6.3 Chaîne canonique et `contentHash`

Le formulaire est scellé par l'application au moment de son enregistrement.
Le serveur recalcule la même chaîne (`backend/collecte/services.canonical_submission`) :

```python
def canonical_submission(item: dict) -> str:
    """Chaine canonique signee par l'application (memes champs, meme ordre, cote Dart)."""
    answers = ",".join(f"{k}={item['answers'][k]}" for k in sorted(item["answers"]))
    return "|".join(
        [
            str(item["client_submission_id"]),
            str(item["campaign_id"]),
            item["household_id"],
            item["chefferie"],
            f"{Decimal(str(item['latitude'])):.6f}",
            f"{Decimal(str(item['longitude'])):.6f}",
            f"{Decimal(str(item['gps_accuracy_m'])):.2f}",
            item["device_captured_at"].astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            answers,
            ",".join(sorted(item.get("photo_hashes") or [])),
        ]
    )
```

`contentHash = hex(SHA-256(chaîne en UTF-8))`.

| Élément | Format exact |
|---|---|
| Séparateur de champs | `\|` |
| `clientSubmissionId`, `campaignId` | UUID en minuscules avec tirets (forme canonique Python) |
| `householdId`, `chefferie` | Valeurs **après suppression des espaces de début et de fin** (le sérialiseur les rogne) |
| Latitude, longitude | 6 décimales, arrondi décimal (`-10.700000`) |
| Précision GPS | 2 décimales (`4.50`) |
| `deviceCapturedAt` | UTC, **à la seconde**, `YYYY-MM-DDTHH:MM:SSZ` (les millisecondes envoyées sont ignorées dans la chaîne) |
| Réponses | `réf=valeur` triées par référence (tri de chaînes), séparées par `,` : `AC1.1=4,AC1.2=2,AC2.1=3` |
| Photos | empreintes `originalSha256` triées, séparées par `,` ; chaîne vide s'il n'y en a pas |

Exemple calculé avec la fonction Python réelle :

```text
3f0c2a4e-8d1b-4c6a-9e2f-1a2b3c4d5e6f|9b1d7c2e-0f3a-4b5c-8d6e-7f8091a2b3c4|KZI-0042|Kanina|-10.700000|25.450000|4.50|2026-09-29T08:15:42Z|AC1.1=4,AC1.2=2,AC2.1=3|aaaa…aaaa,bbbb…bbbb
```

(les deux empreintes de photo valent 64 fois `a` et 64 fois `b`)
→ `contentHash = fd647beb26f883d1e848cd5da3f5b17b0b35bdf161ecacdfa36f4bc0fa976e06`.

Pièges : envoyer les coordonnées avec **au plus 6 décimales** et la précision
avec **au plus 2** (le sérialiseur rejette sinon **tout le lot** en 400) ;
envoyer les décimaux en chaînes pour que la valeur hachée soit exactement
celle relue ; envoyer les réponses en **entiers** JSON (`3`, pas `3.0` ni `"3"`).
`informedConsent` ne fait **pas** partie de la chaîne. L'application réplique
cette fonction dans `mobile/lib/core/canonical.dart`, testée contre des
vecteurs produits par la fonction Python (`mobile/test/canonical_test.dart`).

### 6.4 Synchronisation [`collecteSync`]

```http
POST /api/v1/collecte/synchronisation
Content-Type: application/json

{
  "submissions": [
    {
      "clientSubmissionId": "3f0c2a4e-8d1b-4c6a-9e2f-1a2b3c4d5e6f",
      "campaignId": "9b1d7c2e-0f3a-4b5c-8d6e-7f8091a2b3c4",
      "householdId": "KZI-0042",
      "chefferie": "Kanina",
      "latitude": "-10.700000",
      "longitude": "25.450000",
      "gpsAccuracyM": "4.50",
      "deviceCapturedAt": "2026-09-29T08:15:42Z",
      "answers": {"AC1.1": 4, "AC1.2": 2, "AC2.1": 3},
      "photoIds": ["<id renvoyé par /collecte/photos>", "<id>"],
      "photoHashes": ["<originalSha256>", "<originalSha256>"],
      "informedConsent": true,
      "contentHash": "fd647beb…6e06"
    }
  ]
}
```

| Champ | Règle |
|---|---|
| `submissions` | 1 à **50** éléments |
| `clientSubmissionId` | UUID généré par l'application, **unique et stable** : clé d'idempotence |
| `answers` | Une entrée par question de la campagne (`questions[].ref`), entier 0 à 4 |
| `photoIds`, `photoHashes` | 10 au plus ; `photoHashes` doit être exactement l'ensemble des `originalSha256` des `photoIds` |
| `informedConsent` | **Obligatoire à `true`** (MoU ch. 26 : le ménage est informé de l'objet de l'enquête et consent). Absent ou `false` : formulaire **rejeté** (motif « Consentement eclaire du menage non recueilli. »), pas une erreur 400 |
| `contentHash` | Facultatif mais recommandé ; s'il est fourni et ne correspond pas à la chaîne recalculée, le formulaire est rejeté |

Réponse **200** : un résultat par formulaire, **dans l'ordre du lot** :

```json
{"data": [
  {"clientSubmissionId": "3f0c…", "id": "<uuid serveur>", "status": "ACCEPTED", "reasons": [], "alreadyReceived": false}
]}
```

- `status` `ACCEPTED` ou `REJECTED` avec `reasons` (liste de motifs lisibles).
  **Un formulaire rejeté est définitif** : le renvoyer tel quel rendra le même
  verdict (`alreadyReceived: true`). Un formulaire corrigé est un nouveau
  formulaire, avec un nouveau `clientSubmissionId`.
- **Idempotence** : un `clientSubmissionId` déjà reçu du même enquêteur rend le
  verdict enregistré avec `alreadyReceived: true`, sans rien recréer. Reçu
  d'un autre compte : **409** pour tout le lot.
- **Heure** : le serveur retient **son** heure de réception. Rejet si l'heure
  du terminal dépasse l'heure du serveur de plus de 5 min, ou si la réception
  a lieu plus de `maxClockSkewMinutes` après la saisie (24 h par défaut) :
  synchroniser au moins une fois par jour.
- Erreurs globales (tout le lot) : 400 (corps invalide), 403 (enquêteur non
  affecté à une campagne du lot), 404 (campagne inconnue **ou close** : un
  enquêteur ne voit que les campagnes `OPEN`), 409 (identifiant d'un autre
  compte). Conséquence : des formulaires saisis hors ligne pour une campagne
  close avant leur synchronisation ne peuvent plus être reçus (404 à chaque
  essai) ; le motif de rejet « Campagne fermee » prévu par le service n'est
  pas atteignable par un enquêteur. **Les formulaires qui
  précèdent l'élément fautif dans le lot ont déjà été enregistrés** : le renvoi
  est sans risque grâce à l'idempotence ; isoler le fautif en renvoyant les
  formulaires un par un.

Motifs de rejet possibles (textes exacts dans `backend/collecte/engine.py` et
`backend/collecte/services.py`) : consentement non recueilli ; précision GPS
insuffisante ; position hors du périmètre ; horodatage incohérent ou écart
horaire excessif ; chefferie non rattachée ; photos insuffisantes ; réponses
manquantes ou hors échelle ; ménage déjà enquêté ; formulaire déjà accepté à
moins de `duplicateRadiusM` dans la même chefferie ; photo
inconnue, d'un autre enquêteur ou déjà rattachée ; empreintes des photos
incohérentes ; empreinte du formulaire incohérente.

### 6.5 Ordre de synchronisation recommandé

1. Recalculer localement `contentHash` (contrôle d'intégrité de la base locale).
2. Envoyer les photos non encore reçues ; enregistrer chaque `id` aussitôt.
3. Envoyer les formulaires par lots de 50 au plus.
4. Sur verdict (accepté ou rejeté) : effacer le formulaire et ses photos de
   l'appareil, garder une trace sans donnée personnelle.
5. Envoyer les doléances en attente (§7).
6. Sur erreur réseau, 429 ou 5xx : nouvelle tentative différée.

## 7. Doléances depuis l'application

`POST /api/v1/doleances` [`doleancesSubmit`], avec la session de l'enquêteur
(permission `grievance:submit`) : canal `APP`, **sans ALTCHA**.

```json
{
  "entityId": "<uuid d'une concession>",
  "chefferie": "Kanina",
  "category": "EAU",
  "description": "Le forage du village est en panne depuis trois semaines…",
  "contact": "+243 81 000 0000",
  "clientGrievanceId": "7a1c…"
}
```

| Champ | Règle |
|---|---|
| `entityId` | Donneur d'ordre existant (`GET /api/v1/doleances/concessions`, public [`doleancesConcessions`]) ; sinon 404 |
| `chefferie` | 2 à 120 caractères |
| `category` | `EAU`, `TERRES`, `EMPLOI`, `NUISANCES`, `INFRASTRUCTURES`, `SECURITE`, `AUTRE` |
| `description` | 20 à 3 000 caractères |
| `contact` | Facultatif, 120 caractères ; chiffré au repos, jamais renvoyé par l'API |
| `clientGrievanceId` | UUID généré par l'application : **renvoi idempotent**. Un second envoi avec le même identifiant par le même compte renvoie la doléance existante (même `trackingCode`) ; par un autre compte, 409 |

Réponse **201** : `{"data": {"trackingCode": "DOL-ABCD-EFGH", "status": "RECEIVED"}}`.
Le code de suivi est remis au citoyen, qui suit sa doléance sur la page
publique `/doleances/suivi` (`GET /api/v1/doleances/suivi/{code}`
[`doleancesTrack`], sans description ni contact).

Session expirée : si la requête porte un jeton (cookie ou Bearer) **invalide
ou expiré**, la route répond **401** au lieu de traiter le dépôt comme anonyme
(qui échouerait faute d'ALTCHA) ; rafraîchir la session et renvoyer, avec le
même `clientGrievanceId`.

## 8. Exemple de bout en bout

Avec `curl` et un cookie jar, contre un environnement de développement amorcé
par `seed_demo` :

```bash
API=http://127.0.0.1:8000/api/v1
JAR=$(mktemp)

# Connexion : les cookies sont écrits dans $JAR
curl -s -c "$JAR" -H 'Content-Type: application/json' \
  -d '{"email":"brigade1@collecte.demo.cd","password":"Decouverte!2026#GCL"}' "$API/auth/login"

# Campagnes affectées
curl -s -b "$JAR" "$API/collecte/campagnes"

# Photo
curl -s -b "$JAR" -F "file=@photo1.jpg;type=image/jpeg" "$API/collecte/photos"

# Synchronisation (corps du §6.4 dans lot.json)
curl -s -b "$JAR" -H 'Content-Type: application/json' -d @lot.json "$API/collecte/synchronisation"

# Rafraîchissement : lit et réécrit $JAR (rotation)
curl -s -b "$JAR" -c "$JAR" -X POST "$API/auth/refresh"

# Déconnexion
curl -s -b "$JAR" -c "$JAR" -X POST "$API/auth/logout"
```

Variante Bearer pour une route authentifiée : extraire la valeur du cookie
`gcl_access_token` de `$JAR` et l'envoyer dans `Authorization: Bearer …`
**sans** envoyer le cookie.

Le test `mobile/integration_live/live_sync_test.dart` exécute ce parcours
(photos incrustées, synchronisation, idempotence, rafraîchissement) contre un
vrai backend.

## 9. Limites connues

- Pas d'identifiant de clé dans les jetons : une rotation de la paire JWT
  déconnecte tous les appareils (les données hors ligne restent).
- Le jeton d'accès reste valable 15 min après une déconnexion ou une
  désactivation du compte.
- Pas de notifications push (le canal `PUSH` n'est pas actif).
- Pas de route de téléchargement des verdicts antérieurs : l'application garde
  sa propre trace des verdicts reçus.
- Les campagnes closes ne sont plus visibles par l'enquêteur (404).
- Compteur de limite de débit partagé entre la synchronisation et les autres
  routes (§4).
