# GCL Brigades — application Flutter des enquêteurs de terrain

Application mobile des brigades de collecte citoyenne du baromètre IAC
(rôle `FIELD_SURVEYOR`). Elle fonctionne **entièrement hors ligne** : les
campagnes affectées sont mises en cache, les formulaires sont saisis et
chiffrés sur l'appareil, puis synchronisés avec le backend Django dès que le
réseau le permet.

Paquet Dart : `gcl_brigades` · identifiant d'application : `cd.gcl.gcl_brigades`.

## Parcours

1. **Connexion** (réseau requis la première fois) : e-mail, mot de passe, code
   MFA si le compte l'exige. La connexion n'exige pas de preuve anti-robot
   (limite de débit et verrouillage de compte côté serveur) ; l'application
   la calcule malgré tout, le serveur l'ignore. Un compte sans le rôle
   `FIELD_SURVEYOR` est refusé.
2. **Mes campagnes** : campagnes OPEN affectées, téléchargées avec leur détail
   (polygone, chefferies, questions, règles). Tirer vers le bas pour actualiser.
3. **Détail d'une campagne** : avancement (ménages, chefferies, quorum) au
   dernier téléchargement, formulaires en attente, règles de recevabilité.
4. **Nouveau formulaire** (assistant en 6 étapes) :
   - *Information et consentement* (MoU ch. 26) : l'enquêteur lit au ménage un
     court texte (objet : baromètre citoyen IAC de la concession ; anonymat, aucun
     nom, identifiant de ménage seulement ; photos des lieux et ouvrages, pas des
     personnes ; droit de refuser) puis coche « Le ménage a été informé et accepte
     de répondre ». En cas de refus, l'assistant s'arrête sans rien enregistrer.
     Le drapeau est conservé avec le formulaire et envoyé comme
     `informedConsent: true` (hors `contentHash`) ; un formulaire sans
     consentement est bloqué localement et jamais envoyé ;
   - *Ménage* : identifiant saisi par l'enquêteur + chefferie de la campagne ;
   - *GPS* : précision affichée en direct ; la position n'est retenue que si la
     précision ≤ `maxGpsAccuracyM`, le point est dans le polygone, la position
     n'est pas simulée, et aucun autre formulaire en attente de la même
     chefferie n'est à moins de `duplicateRadiusM` (3 m) ;
   - *Réponses* : échelle de Likert 0–4 pour chaque question (libellé + barème) ;
   - *Photos* : caméra intégrée uniquement, au moins `minPhotos` ; un bandeau
     (campagne, concession, GPS, précision, date/heure UTC) est incrusté dans les
     pixels ;
   - *Récapitulatif* puis **Enregistrer** : le formulaire est scellé par son
     empreinte SHA-256 (`contentHash`) et chiffré dans la base locale.
5. **Doléance** (depuis le détail d'une campagne) : chefferie, catégorie
   (EAU, TERRES, EMPLOI, NUISANCES, INFRASTRUCTURES, SECURITE, AUTRE),
   description (20–3000 caractères), contact facultatif. Enregistrée chiffrée,
   envoyée à la synchronisation (`POST /doleances`) ; le **code de suivi**
   s'affiche ensuite dans la file d'envoi, et la description / le contact sont
   effacés de l'appareil.
6. **File d'envoi** : formulaires et doléances en attente ou bloqués, bouton
   **Synchroniser**, verdicts du serveur avec les motifs de rejet, codes de
   suivi des doléances.

## Installation et commandes

Prérequis : Flutter stable (testé avec Flutter 3.47.5 / Dart 3.13.4), et pour
construire un APK le SDK Android (ou Xcode pour iOS).

```sh
cd mobile
flutter pub get
flutter analyze
flutter test                      # tests unitaires (sans appareil ni réseau)
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000     # émulateur Android
flutter build apk --release --dart-define=API_BASE_URL=https://<domaine-de-prod>
```

### Configuration

| Variable (`--dart-define`) | Défaut | Rôle |
|---|---|---|
| `API_BASE_URL` | `http://10.0.2.2:8000` | Racine du backend (sans `/api/v1`). `10.0.2.2` est la machine hôte vue depuis l'émulateur Android. |

- En **release**, une adresse non HTTPS est refusée à la connexion, et le
  manifeste Android interdit le trafic en clair (`usesCleartextTraffic=false`).
- En **debug**, le HTTP clair est autorisé uniquement vers `10.0.2.2`,
  `localhost` et `127.0.0.1`
  (`android/app/src/debug/res/xml/network_security_config_debug.xml`) ; pour un
  appareil physique sur le réseau local, y ajouter l'adresse IP du poste.
- iOS : `NSAllowsLocalNetworking` seulement (HTTPS obligatoire ailleurs).
- Backend local : lancer `backend/.venv/bin/python manage.py runserver 8000`
  (cookies sans préfixe `__Host-` en développement ; en production les cookies
  `__Host-…; Secure` exigent HTTPS).

### Test de bout en bout contre un vrai backend

`integration_live/live_sync_test.dart` (hors `test/`, donc non lancé par
`flutter test`) se connecte, télécharge une campagne, produit deux formulaires
avec photos incrustées, synchronise, vérifie l'idempotence et le
rafraîchissement de session :

```sh
E2E_BASE_URL=http://127.0.0.1:8000 E2E_EMAIL=... E2E_PASSWORD=... E2E_CAMPAIGN=<uuid> \
  flutter test integration_live/live_sync_test.dart
```

Le compte doit être `FIELD_SURVEYOR`, affecté à une campagne OPEN dont le
polygone contient (-10.70, 25.45) (polygone de `backend/collecte/tests/test_api.py`).
Utiliser une base jetable : le test crée des soumissions, des photos et des
entrées du journal d'audit chaîné (qu'il ne faut pas supprimer à la main).

## Architecture

```
lib/
  config.dart                 API_BASE_URL, refus du HTTP en release
  main.dart                   câblage (stockage sécurisé, cookie jar, connectivité)
  app_state.dart              session, ouverture de la base de l'enquêteur, déconnexion
  api/api_client.dart         Dio, enveloppes {data}/{error}, refresh unique sur 401, ALTCHA
  core/canonical.dart         chaîne canonique + contentHash (réplique de canonical_submission)
  core/formatting.dart        formats envoyés (6/2 décimales, UTC à la seconde)
  core/geo.dart               point dans polygone (lancer de rayon), précision, doublon de position
  core/form_rules.dart        photos min/max, Likert 0..4, identifiant ménage
  core/altcha.dart            preuve de travail anti-robot
  data/key_manager.dart       clé SQLCipher 256 bits par enquêteur
  data/store_manager.dart     ouverture/destruction de la base chiffrée
  data/sqlcipher_opener.dart  ouverture sqflite_sqlcipher (appareil)
  data/local_store.dart       SQL : campagnes, formulaires, photos (BLOB), historique
  data/secure_cookie_storage.dart  cookies de session dans le Keystore/Keychain
  sync/sync_service.dart      file de synchronisation
  photo/overlay.dart          incrustation du bandeau, JPEG sans EXIF, SHA-256
  ui/                         écrans
```

### Contrat avec le backend

- `contentHash` = SHA-256 de
  `clientSubmissionId|campaignId|householdId|chefferie|lat(6)|lon(6)|précision(2)|deviceCapturedAt|ref=v,…(triées)|empreintes photos triées`.
  Les valeurs décimales sont envoyées **sous forme de chaînes exactes** : la même
  chaîne est hachée par l'application et relue par le serveur, sans écart
  d'arrondi possible. L'identifiant du ménage est rogné comme le fait DRF.
  Le test `test/canonical_test.dart` compare avec deux vecteurs produits par la
  vraie fonction Python `collecte.services.canonical_submission`.
- `deviceCapturedAt` = heure de l'appareil au moment où la position est
  retenue, UTC, `YYYY-MM-DDTHH:MM:SSZ`. L'heure serveur fait foi ; l'application
  avertit si l'horloge diffère de plus de 5 minutes (en-tête `Date`).
- Photos : `POST /collecte/photos` (multipart `file`) ; l'empreinte locale des
  octets finaux doit être égale à `originalSha256` renvoyé, sinon le formulaire
  est bloqué.

### Synchronisation

Déclenchée par le bouton **Synchroniser**, après chaque enregistrement, au
retour du réseau (`connectivity_plus`), et par un nouvel essai différé d'une
minute après une erreur réseau / 429 / 5xx.

1. contrôle d'intégrité local (empreinte recalculée) ;
2. envoi des photos non encore reçues, identifiant serveur enregistré aussitôt
   (une reprise ne renvoie jamais une photo déjà reçue) ;
3. envoi des formulaires par lots de 50 avec `photoIds`, `photoHashes`,
   `contentHash`. Le serveur est idempotent sur `clientSubmissionId` : renvoyer
   après une coupure rend le verdict existant (`alreadyReceived`) ;
4. verdict ACCEPTED ou REJECTED : formulaire et photos effacés, seule une trace
   sans donnée personnelle est gardée (identifiant, campagne, verdict, motifs).

Les doléances sont envoyées après les formulaires, une par une. Un jeton expiré
sur `POST /doleances` produit une 401 comme ailleurs ; l'application vérifie en
plus la session par `GET /auth/me` avant l'envoi. Chaque doléance porte
`clientGrievanceId` (identifiant local) : un renvoi après coupure ne crée pas
de doublon.

Erreurs : 401 → un seul `POST /auth/refresh` (mutualisé entre requêtes
concurrentes, car réutiliser un refresh consommé révoque la session) puis une
seule nouvelle tentative ; échec → « session expirée », les formulaires restent
et la saisie hors ligne continue. Un refus global d'un lot (400/403/404/409) est
isolé en renvoyant les formulaires un par un ; le fautif passe en « bloqué »
(relance ou suppression manuelle).

## Sécurité

- **Base locale chiffrée** SQLCipher (`sqflite_sqlcipher`). Clé de 256 bits
  tirée de `Random.secure()`, conservée uniquement dans `flutter_secure_storage`
  (Keystore Android AES-GCM / Keychain iOS `first_unlock_this_device`), sous une
  entrée liée à l'UUID de l'enquêteur ; un fichier de base par enquêteur.
  `PRAGMA secure_delete = ON`.
- **Photos** stockées en BLOB dans la base chiffrée, jamais en fichier clair ;
  le fichier temporaire du plugin caméra est supprimé dès sa lecture.
  Aucune dépendance de galerie (`image_picker`, `file_picker`…), aucune
  permission de lecture des médias — vérifié par un test.
- **Effacement** après accusé de réception serveur. À la déconnexion sans
  formulaire en attente, la base et sa clé sont détruites ; avec des formulaires
  en attente, elles restent chiffrées jusqu'à la reconnexion du même enquêteur.
- **Cookies de session** (httpOnly) rejoués par un `PersistCookieJar` dont le
  magasin est le stockage sécurisé : jamais en clair sur le disque.
- **Aucune journalisation** de données personnelles (pas d'intercepteur de log
  HTTP, pas de `print`).
- Sauvegardes Android désactivées (`allowBackup=false`,
  `data_extraction_rules.xml`) ; position simulée (`isMocked`) refusée.
- **Épinglage de certificat : non fait.** Étape de production recommandée :
  épingler la clé publique (SPKI) du certificat du serveur de production via un
  `HttpClientAdapter` (`IOHttpClientAdapter.createHttpClient` +
  `badCertificateCallback`/`SecurityContext` restreint) avec au moins deux
  empreintes (courante + secours) et une procédure de rotation.
- Autres étapes de production non faites : obfuscation
  (`flutter build apk --obfuscate --split-debug-info=…`), `FLAG_SECURE` contre
  les captures d'écran, détection root/jailbreak, attestation d'appareil,
  signature release (le build release utilise encore la clé de debug générée par
  `flutter create`).

## Tests

`flutter test` (59 tests) : point dans polygone (intérieur, extérieur, arête,
sommet, trou, polygone concave), porte de précision GPS (arrondi au centième),
doublon de position, chaîne canonique et `contentHash` contre les vecteurs
Python, formats, règle du minimum de photos, absence d'import galerie, clé de
chiffrement (faux stockage sécurisé en mémoire), base locale (SQLite en mémoire
via `sqflite_common_ffi`, même schéma), cookies dans le stockage sécurisé,
incrustation et empreinte des photos, ALTCHA, file de synchronisation contre un
faux serveur HTTP (verdicts par formulaire, renvoi idempotent après coupure,
refresh unique sur 401, session expirée, hors ligne, empreinte de photo
incohérente, isolement d'un lot refusé, 429, lots de 50, reprise au retour du
réseau), doléances (code de suivi, effacement des données personnelles,
refresh préalable, blocage sur refus, hors ligne, migrations du schéma v1 → v2 → v3),
consentement éclairé (texte lu, drapeau stocké et envoyé, formulaire sans
consentement bloqué).

## Ce qui n'est pas fait / non vérifié

- **Aucun APK ni build iOS produit** : le SDK Android et Xcode ne sont pas
  installés sur le poste de développement. Les manifestes et `Info.plist` sont
  configurés (permissions caméra/GPS, `minSdk 24`) mais non compilés.
- **Caméra et GPS réels non testés** sur appareil ; le chiffrement SQLCipher
  réel non plus (les tests utilisent SQLite en mémoire avec le même schéma).
- Pas de brouillon persistant : un formulaire interrompu avant « Enregistrer »
  est perdu (volontairement, rien de personnel n'est écrit avant scellement).
- Le flux doléance n'a pas été testé contre le vrai backend (seulement contre
  le faux serveur), pas plus que l'étape de consentement sur appareil.
- L'avancement d'une campagne n'est pas recalculé hors ligne (valeur du dernier
  téléchargement).
- Épinglage de certificat et durcissements listés ci-dessus.
