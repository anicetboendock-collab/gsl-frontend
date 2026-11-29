# 5. Déploiement

## 5.1 Environnement de développement local

### Prérequis

| Outil | Version | Usage |
|---|---|---|
| Python | 3.13 | API Django, worker Celery |
| PostgreSQL | 17 (≥ 15 accepté par le MoU) | Base de données |
| Redis | 7 ou plus | Limites de débit, ALTCHA, appareils connus, broker Celery |
| MinIO (ou tout stockage S3) | récent | Pièces chiffrées |
| Node.js | ≥ 20.9 (`package.json`, `engines`) | Front Next.js |
| ClamAV (`clamd`) | facultatif en développement | Analyse antivirale |
| Flutter | stable (voir `mobile/README.md`) | Application des brigades |

### Services de données

Exemple avec Docker ; toute installation native convient.

```bash
docker run -d --name gcl-postgres -p 5432:5432 \
  -e POSTGRES_USER=gcl -e POSTGRES_PASSWORD=changeme -e POSTGRES_DB=gcl_platform postgres:17
docker run -d --name gcl-redis -p 6379:6379 redis:7
docker run -d --name gcl-minio -p 9000:9000 -p 9001:9001 \
  -e MINIO_ROOT_USER=gcl-storage-access-key -e MINIO_ROOT_PASSWORD=gcl-storage-secret-dev \
  minio/minio server /data --console-address :9001
```

Le compartiment n'est **pas** créé par l'application : créez `gcl-documents`
(valeur de `STORAGE_BUCKET`) dans la console MinIO (http://localhost:9001) ou
avec le client `mc` :

```bash
mc alias set gcl-local http://localhost:9000 gcl-storage-access-key gcl-storage-secret-dev
mc mb gcl-local/gcl-documents
```

### API Django

Toutes les commandes se lancent **depuis `backend/`** : les chemins de clés
(`JWT_PRIVATE_KEY_FILE=keys/jwt_private.pem`) et le fichier `.env` sont
relatifs à ce répertoire.

```bash
cd backend
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt

# Paire RS256 (backend/keys/ est ignoré par git)
mkdir -p keys
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out keys/jwt_private.pem
openssl pkey -in keys/jwt_private.pem -pubout -out keys/jwt_public.pem

cp .env.example .env
```

Dans `backend/.env`, pour le développement :

```dotenv
DJANGO_DEBUG=true
DJANGO_SECRET_KEY=<python -c "import secrets; print(secrets.token_urlsafe(50))">
COOKIE_SECURE=false
FILE_ENCRYPTION_KEY=<openssl rand -base64 32>
AUDIT_LOG_SIGNING_KEY=<openssl rand -base64 32>
USSD_MSISDN_HASH_KEY=<openssl rand -base64 32>
USSD_CALLBACK_SECRET=<openssl rand -hex 32>
ALTCHA_HMAC_KEY=<openssl rand -hex 32>
STORAGE_ACCESS_KEY_ID=gcl-storage-access-key
STORAGE_SECRET_ACCESS_KEY=gcl-storage-secret-dev
ANTIVIRUS_BACKEND=disabled          # ou clamd si un clamd local tourne
EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend
```

Puis :

```bash
python manage.py migrate
python manage.py seed_demo          # référentiels du moteur + jeu de démonstration complet
python manage.py runserver 8000     # API sur http://127.0.0.1:8000/api/v1
```

Dans un second terminal (toujours depuis `backend/`, environnement virtuel
activé) :

```bash
celery -A config worker -l info   # sous macOS : ajouter --pool threads
celery -A config beat -l info     # délais et purges du KYU (§8.6), une seule instance
```

Le rendu des PDF KYU aux vérificateurs exige `pdftoppm` (`poppler-utils`, ou
`brew install poppler`). Pour jouer le parcours KYU sans SMS ni clé physique en
local, lancer `runserver` et le worker avec `SMS_DEMO_ECHO=true`
(code affiché à l'écran) et `KYU_WEBAUTHN_ORIGIN=<URL du front>` ; une clé
d'accès du poste n'est acceptée qu'avec `KYU_WEBAUTHN_CROSS_PLATFORM_ONLY=false`.

Sans worker, mettre `CELERY_TASK_ALWAYS_EAGER=true` dans `.env` : les tâches
(e-mails, antivirus, documents de décision) s'exécutent alors dans la requête.

Contrat OpenAPI : http://127.0.0.1:8000/api/docs/openapi.json.

Comptes créés par `seed_demo` : administrateur `admin@gcl.cd` (mot de passe
`SEED_ADMIN_PASSWORD`, à définir dans l'environnement ; la valeur par défaut du
code ne sert qu'en local et doit être remplacée en production) ; tous les comptes de
démonstration utilisent `SEED_DEMO_PASSWORD` (défaut `Decouverte!2026#GCL`),
par exemple `regulateur@arsp.demo.cd`, `auditeur@cabinet.demo.cd`,
`brigade1@collecte.demo.cd`, `dg@nzuri-cuivre.demo.cd`,
`contact@tshikala-mecanique.demo.cd` (liste complète dans
`backend/core/demo/arbitrage_data.py` et `backend/core/demo/legacy_data.py`).
`seed_demo --skip-arbitrage` ne charge que le jeu historique.

### Front Next.js

Depuis la racine du dépôt :

```bash
npm install
cp .env.example .env.local
# Affiche la ligne JWT_PUBLIC_KEY (clé PUBLIQUE, retours à la ligne échappés en \n)
# à substituer à la ligne d'exemple de .env.local :
printf 'JWT_PUBLIC_KEY="%s"\n' "$(awk '{printf "%s\\n", $0}' backend/keys/jwt_public.pem)"
npm run dev                         # http://localhost:3000
```

`COOKIE_SECURE` doit avoir la même valeur que côté Django (il
fixe le nom des cookies). `next dev` relaie `/api/v1/*` vers
`API_INTERNAL_URL` (`http://127.0.0.1:8000`).

### Application mobile

```bash
cd mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000   # émulateur Android → poste hôte
```

Se connecter avec `brigade1@collecte.demo.cd`. Détails, tests et limites :
`mobile/README.md`.

### Tests et contrôles

| Commande | Portée |
|---|---|
| `cd backend && pytest` | Tests Django (base de test PostgreSQL, `--reuse-db`) ; `pytest --cov` pour la couverture |
| `cd backend && ruff check .` | Lint et règles de sécurité (`S`) Python |
| `npm run lint`, `npm run typecheck`, `npm run build` | Front |
| `npm run test:e2e` | Playwright contre un front et une API démarrés et amorcés par `seed_demo` (`E2E_BASE_URL`, défaut `http://localhost:3000`) : 29 tests (authentification, candidature, documents, moteur d'arbitrage, problématiques, contrôle d'accès, responsive) |
| `npm run test:visual` | Captures de référence à 1280 px (`tests/visual/`) ; `--update-snapshots` après un changement d'interface voulu, en vérifiant les différences avant d'accepter |
| `cd mobile && flutter test` | Tests unitaires de l'application |

Les fichiers E2E s'exécutent dans l'ordre alphabétique, avec un seul worker.
Le test de verrouillage de compte (`auth.spec.ts`) suppose une fenêtre de
limite de connexion vierge (5 / 60 s par IP) : tout nouveau fichier qui se
connecte doit être nommé pour passer **après** `auth.spec.ts` et utiliser les
aides de `tests/support/` (`loginViaUi`, `throttle`), sinon les échecs en
cascade (429) touchent toute la suite. Les tests visuels comparent des données
réelles : ils supposent la base amorcée par `seed_demo`.

Tests d'API ajoutés avec les calculateurs TCO, l'encadrement des mémoires et
les nouveaux profils (inclus dans `pytest`) :

| Fichier | Portée |
|---|---|
| `backend/tco/tests/test_engine_parity.py` | Parité numérique et textuelle avec les trois prototypes HTML, sur les fixtures dorées `tco/tests/fixtures/prototype_golden.json` (§9.10) |
| `backend/tco/tests/test_engine.py` | Moteur TCO pur : arithmétique et format « comme JavaScript », empreinte, fonctions financières, schémas, saisies hostiles, conversion CDF, paramètres |
| `backend/tco/tests/test_api.py` | Droits par rôle, concurrence 409, gel après soumission, signature et vérification, Jury Spécial, encadrement, paramètres versionnés, déclencheurs « ajout seul », CSV, PDF, taux de change et tâche BCC |
| `backend/applications/tests/test_endorsements.py` | Accords d'encadrement : double accord exigé de l'étudiant, centre seul exigé du chercheur, visibilité réservée aux destinataires, refus à remplacer, validation des choix, invitation d'un encadreur ou d'un centre par e-mail puis inscription et réponse, rattachement direct d'un compte existant, invitations remplacées ou expirées, accords redemandés après changement de problématique |
| `backend/research/tests/test_research.py` | Recherche d'encadreurs sans e-mail, plafond de 20 résultats, permission et limite de débit, centres vérifiés seuls dans la recherche, administration des centres, fiche modifiable par ses seuls membres, acceptation d'une invitation par un compte connecté, rattachement à la vérification de l'e-mail, masquage de l'adresse |
| `backend/accounts/tests/test_researcher.py` | Inscription d'un chercheur sans KYU avec son profil, rôle obligatoire sans invitation, mise à jour du profil chercheur, profil réservé au rôle `RESEARCHER` |
| `backend/problems/tests/test_principal_problems.py` | Problématiques des donneurs d'ordre : création, liste et lecture des siennes, isolement entre donneurs d'ordre et entreprises, publication au catalogue, profil entreprise créé depuis l'entité, alignement du profil sur l'entité déclarée |

Tests ajoutés avec le dossier des contenus v1.8 (18 octobre 2026) :

| Fichier | Portée |
|---|---|
| `backend/contact/tests/` (`test_public.py`, `test_newsletter_invitations.py`, `test_admin.py`) | Formulaires publics : routage par objet, validation stricte, consentement, ALTCHA, champ piège, limites par route et globale, double consentement, invitations, Pack Maturité, administration, purge à deux ans, tâches beat (§11.3) |
| `backend/technologies/tests/test_technologies.py` | Accord de confidentialité préalable et nouvelle version à signer, brouillon, soumission, revue, appariement, rapport et licence, permissions (§11.6) |
| `backend/problems/tests/test_anonymity.py` | Verrou anonyme : aucune fuite de l'identité, engagement puis consultation journalisée, ajout seul (§11.7) |
| `backend/accounts/tests/test_consent.py` | Consentement obligatoire et journalisé, inscription d'un détenteur et d'un laboratoire (§11.8) |
| `backend/projects/tests/test_events.py` | Agenda public : visibilité, filtres, publication sans date refusée (§11.5) |
| `backend/guichets/tests/test_dossier_v18_migration.py` | Migration des 12 guichets sans suppression (§11.2) |
| `backend/dashboards/tests/`, `backend/documents/tests/test_official.py` | Tableaux de bord, « Mes documents », documents officiels (chapitre 10) |
| `backend/tco/tests/test_sharing.py` | Partage, duplication, comparaison, pré-remplissage, mention « Outil indicatif » (§9.13) |

E2E ajoutés : `site-public.spec.ts`, `formulaires-publics.spec.ts`,
`detenteur-technologie.spec.ts`, `verrou-anonyme.spec.ts`, `mes-documents.spec.ts`,
`cookie-banner.spec.ts`. Les suites Playwright partent avec le choix du bandeau
cookies déjà enregistré (`tests/support/cookie-consent.ts`, `storageState` de
`playwright.config.ts`) ; `cookie-banner.spec.ts` repart sans ce cookie.

Les tests des calculateurs TCO peuvent s'exécuter isolément sur une base de
test et une base Redis dédiées :
`cd backend && DB_TEST_NAME=test_gcl_tco TEST_REDIS_DB=12 .venv/bin/python -m pytest tco --cov=tco`.

## 5.2 Variables d'environnement

Toute variable secrète du backend peut être fournie par fichier :
`<NOM>_FILE=/chemin` (`config/settings.secret`), convention utilisée par les
secrets Docker / Ansible. Aucun fichier `.env` n'est versionné.

### Backend (`backend/.env.example`)

| Variable | Défaut | Rôle |
|---|---|---|
| `DJANGO_DEBUG` | `false` | Mode debug ; active aussi le simulateur USSD par défaut |
| `DJANGO_SECRET_KEY` | aucune (obligatoire) | Clé Django interne |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | Hôtes acceptés |
| `APP_URL`, `APP_NAME` | `http://localhost:3000`, … | Liens des e-mails, URL des QR codes de vérification, émetteur TOTP |
| `LOG_LEVEL` | `info` | Niveau des journaux JSON |
| `DATABASE_URL` | aucune (obligatoire) | `postgres://…` |
| `DB_CONN_MAX_AGE` | `60` | Connexions persistantes (s) |
| `REDIS_URL` | `redis://localhost:6379/0` | Limites de débit, ALTCHA, appareils connus |
| `CELERY_BROKER_URL` | `REDIS_URL` | Broker Celery |
| `CELERY_TASK_ALWAYS_EAGER` | `false` | Exécution synchrone des tâches |
| `JWT_PRIVATE_KEY(_FILE)`, `JWT_PUBLIC_KEY(_FILE)` | aucune (obligatoires) | Paire RS256 |
| `JWT_ACCESS_TTL_MINUTES`, `JWT_REFRESH_TTL_DAYS` | `15`, `7` | Durées des jetons |
| `COOKIE_SECURE` | `not DEBUG` | Cookies `Secure` + préfixe `__Host-` ; `true` en production |
| `FILE_ENCRYPTION_KEY` | aucune (obligatoire) | AES-256 (32 octets en base64) : pièces, secrets MFA, contacts des doléances |
| `AUDIT_LOG_SIGNING_KEY` | aucune (obligatoire) | Clé HMAC du journal chaîné (base64) |
| `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_FORCE_PATH_STYLE` | `http://localhost:9000`, `us-east-1`, `gcl-documents`, `true` | Stockage objet S3 |
| `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` | aucune (obligatoires) | Identifiants S3 |
| `ANTIVIRUS_BACKEND` | `clamd` | `clamd` ou `disabled` (développement seulement) |
| `CLAMD_HOST`, `CLAMD_PORT` | `127.0.0.1`, `3310` | clamd |
| `ALTCHA_ENABLED`, `ALTCHA_HMAC_KEY` | `true`, aucune (obligatoire) | Preuve de travail |
| `EMAIL_BACKEND`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | SMTP `localhost:1025` | Courriel |
| `ACCOUNT_LOCKOUT_MINUTES`, `ACCOUNT_DEFAULT_EXPIRY_DAYS` | `30`, `365` | Verrouillage, durée de vie des comptes |
| `USSD_MSISDN_HASH_KEY` | vide | HMAC des numéros (base64) ; **à renseigner** en production |
| `USSD_CALLBACK_SECRET` | vide | Secret partagé avec l'agrégateur ; vide = callback refusé |
| `USSD_SIMULATOR_ENABLED` | `DJANGO_DEBUG` | Simulateur USSD ; `false` en production |
| `RATE_LIMIT_USER_PER_MINUTE` | `50` | Requêtes par minute et par utilisateur authentifié ; ne la relever que pour une recette automatisée |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT` | vide, `production` | Supervision des erreurs (facultative) |
| `SMS_DEMO_ECHO` | `false` | KYU : renvoie le code SMS dans la réponse (serveur de démonstration sans agrégateur) ; **jamais en production** |
| `DEMO_FEATURES_ENABLED` | `false` | Calculateurs TCO : exemples fictifs des prototypes et bouton « Charger l'exemple » (serveur de démonstration) ; **jamais en production**, un utilisateur réel ne voit jamais ces exemples (dossier des contenus, Partie C) |
| `KYU_WEBAUTHN_REQUIRED` | `true` | Clé de sécurité exigée des agents KYU ; `false` réservé aux tests automatisés |
| `KYU_WEBAUTHN_CROSS_PLATFORM_ONLY` | `true` | Clés physiques seulement ; `false` admet les capteurs du poste ou du téléphone (démonstration) |
| `KYU_WEBAUTHN_RP_ID`, `KYU_WEBAUTHN_ORIGIN` | déduits de `APP_URL` | Domaine et origine exacts servis au navigateur |
| `KYU_WEBAUTHN_SESSION_HOURS` | `12` | Durée de validité de la clé présentée |
| `KYU_TEST_TOOLS_ENABLED` | `DJANGO_DEBUG` | Commande `kyu_create_validated_student` ; `false` en production |
| `KYU_PDFTOPPM_PATH` | `pdftoppm` | Rendu des PDF KYU pour les vérificateurs (paquet `poppler-utils`) |
| `OWNERSHIP_REGISTRY_ENABLED` | `DJANGO_DEBUG` | Registre de la propriété réelle (chapitre 19) ; `false` en production |
| `SUJETS_ENABLED` | `DJANGO_DEBUG` | Module Sujets (routes en 404 quand il est fermé) ; `false` en production tant que la recette n'est pas faite |
| `CLASSEURS_ENABLED` | `DJANGO_DEBUG` | Contrôle des classeurs (chapitre 22) ; fermé en production (non positionné par `release.sh`) |
| `CLASSEURS_TAILLE_MAX_MO`, `CLASSEURS_ANALYSE_ISOLEE`, `CLASSEURS_ANALYSE_MEMOIRE_MO`, `CLASSEURS_ANALYSE_DELAI_S` | `10`, `true`, `512`, `30` | Dépôt des classeurs : taille et analyse en processus isolé |
| `CLASSEURS_MOTEUR_RECALCUL`, `CLASSEURS_SOFFICE`, `CLASSEURS_RECALCUL_DELAI_S` | `aucun`, `soffice`, `120` | Recalcul par la plateforme (`libreoffice` pour l'activer) |
| `CLASSEURS_VERIFICATION_BASE_URL`, `CLASSEURS_VERIFICATIONS_PAR_MINUTE`, `CLASSEURS_DELAI_VERSION_PRECEDENTE_JOURS`, `CLASSEURS_CONSERVATION_ANNEES` | `APP_URL`, `30`, `90`, `10` | Adresse des QR codes, limite de la vérification publique, délai d'une version remplacée, conservation |
| `ELLE_FOURNIT_FORCE_OPEN` | `DJANGO_DEBUG` | Force l'ouverture des dépôts Elle Fournit hors période (essais) ; **jamais en production** : la période (20 novembre 2026 au 5 février 2027) est contrôlée par le serveur |
| `ELLE_FOURNIT_MAX_PIECE_MO` | `10` | Taille maximale d'une pièce Elle Fournit |
| `RESERVE_INGENIEURS_FORCE_OPEN` | `DJANGO_DEBUG` | Force l'ouverture de la soumission des dossiers de la Réserve des ingénieurs avant le 30 novembre 2026 à 0 h, heure de Kinshasa (essais, démonstration) ; **jamais en production** |
| `RESERVE_INGENIEURS_MAX_PIECE_MO` | `10` | Taille maximale d'une pièce PDF de la Réserve |
| `RESERVE_INGENIEURS_PME_ALERT_THRESHOLD` | `10` | Au-delà de ce nombre de recommandations soumises par une même PME, alerte « nombre inhabituel » pour l'agent (seuil provisoire, à confirmer par le client) |
| `ENUMERATION_GUARD_ENABLED` | `true` | Détection d'énumération (§4.4) |

Lues par le code mais absentes de l'exemple : `SENTRY_TRACES_SAMPLE_RATE`
(`0.0`) ; pour `seed_demo`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`,
`SEED_DEMO_PASSWORD`, `SEED_KYU_TOTP_SECRET` (secret TOTP des demandeurs KYU de
démonstration) ; pour les calculateurs TCO, `TCO_BCC_RATE_URL` (vide :
mise à jour automatique du taux BCC désactivée) et `TCO_BCC_RATE_PARSER`
(défaut `tco.tasks.parse_json_rate`), voir §9.9. Les paramètres métier du KYU
(délais, seuils, conservations) et les paramètres de référence des calculateurs
TCO ne sont pas des variables d'environnement : ils sont en base (§8.8, §9.8).

Les formulaires publics n'ajoutent aucune variable : ils utilisent `APP_URL`
(liens des courriels), `DJANGO_SECRET_KEY` (signature des liens, empreinte des IP),
`ALTCHA_*` et la configuration SMTP ; les adresses internes de routage sont en base
(`/admin/routage`, §11.3). Les versions des textes légaux acceptés à l'inscription
sont lues dans les réglages Django `LEGAL_TERMS_VERSION` et `LEGAL_PRIVACY_VERSION`,
absents de `settings.py` (valeur appliquée : `1.0`, §11.4).

### Front (`.env.example` → `.env.local`)

| Variable | Rôle |
|---|---|
| `APP_URL`, `APP_NAME`, `DEFAULT_LOCALE` | URL publique, nom, langue |
| `API_INTERNAL_URL` | URL de Django vue du serveur Next (Server Components, relais `/api/v1` en développement) |
| `COOKIE_SECURE` | Même valeur que côté Django (nom des cookies) |
| `JWT_PUBLIC_KEY` | Clé **publique** RS256, `\n` échappés |
| `STORAGE_PUBLIC_HOSTNAME` | Hôte autorisé pour `next/image` |
| `NEXT_PUBLIC_ALERTE_ETHIQUE_URL` | Adresse du canal d'alerte éthique sécurisé (portail isolé prévu, chapitre 24). **Variable de construction**. Non positionnée par `release.sh` : tant qu'elle est vide, le lien du Baromètre citoyen mène à `/contact?objet=manquement#ecrivez-nous` |

### Mobile

`--dart-define=API_BASE_URL=<racine du backend sans /api/v1>` ; HTTPS
obligatoire en release (`mobile/README.md`).

## 5.3 Production

L'infrastructure de production est décrite par le code dans `infra/`
(Ansible et Docker pour OVHcloud), **en cours de rédaction à la date de ce
guide** : la procédure de référence est [`infra/README.md`](../../infra/README.md).
Ce qui suit résume l'architecture retenue par le dossier « GCL Infrastructure
Hébergement » (v2.0, 27 septembre 2026) et le MoU §11 ; les valeurs exactes
sont celles de `infra/`.

- **Phase 1 (VPS OVHcloud à coût fixe)** : deux nœuds de production portant
  chacun la pile complète (Nginx, Django/Gunicorn, Celery, PgBouncer, Redis,
  PostgreSQL primaire ou réplique), un témoin (Sentinel, supervision, bastion
  WireGuard), répartis sur trois datacentres ; Load Balancer OVHcloud en
  entrée ; maillage WireGuard chiffré entre nœuds ; aucun service de données
  exposé sur Internet.
- **Phase 2 (Public Cloud OVHcloud)** : même découpage sur réseau privé vRack.
- **Stockage objet** : OVH Object Storage (API S3) ; réplique nocturne des
  pièces avec empreintes SHA-256.
- **Sauvegardes** : réplication en flux PostgreSQL, archivage continu du WAL par
  pgBackRest chiffré vers l'Object Storage d'une seconde région, sauvegarde
  complète hebdomadaire et différentielle quotidienne, restauration à un
  instant donné sur 30 jours, restauration complète testée (§6.2).
- **Entrée** : Nginx avec terminaison TLS, filtrage applicatif Coraza (règles
  OWASP), limitation de débit ; `/api/` routé vers Django, le reste vers
  Next.js (`output: "standalone"`).
- **Signalement** : instance GlobaLeaks isolée, avec sa propre base et ses
  propres clés (MoU §14.1), sans liaison avec la base principale.
- **Images** : `infra/docker/api.Dockerfile` (cibles API, worker, migrate) et
  `infra/docker/web.Dockerfile` ; en recette, `infra/docker/compose.yml`
  (Nginx, web, api, worker, beat, migrate, PostgreSQL 17, Redis, ClamAV,
  stockage objet S3).

Exigences applicatives à respecter quel que soit le déploiement :

| Exigence | Pourquoi |
|---|---|
| `DJANGO_DEBUG=false`, `COOKIE_SECURE=true`, HTTPS de bout en bout côté client | Cookies `__Host-…; Secure` |
| `ANTIVIRUS_BACKEND=clamd` avec un clamd joignable | Sinon les pièces restent `NOT_SCANNED` (téléchargeables sans analyse) |
| `ALTCHA_ENABLED=true`, `USSD_SIMULATOR_ENABLED=false` | Anti-robot actif, simulateur fermé |
| `USSD_MSISDN_HASH_KEY` et `USSD_CALLBACK_SECRET` renseignés | Hachage des numéros, authentification de l'agrégateur |
| Nginx **remplace** `X-Forwarded-For` par l'IP du client (ou par l'IP transmise par le seul équilibreur de charge de confiance) | Django retient la **première** adresse de l'en-tête pour les limites par IP et le journal d'audit |
| Nginx pose les en-têtes de sécurité et `Cache-Control: no-store` sur `/api/` | Django ne les pose pas |
| Migrations (`python manage.py migrate`) avant démarrage de la nouvelle version ; `load_arbitrage_referentials` au premier déploiement | Schéma et référentiels du moteur |
| **Une et une seule** instance de `celery -A config beat` | Délais du KYU : verrous, escalade à 48 h, affectation à 72 h, compléments, brouillons, purges (§8.6). Sans beat, aucun délai n'est appliqué ; deux instances doublent les rappels |
| `poppler-utils` installé sur les serveurs d'API | `pdftoppm` rend les PDF KYU aux vérificateurs (503 `KYU_PDF_RENDER_UNAVAILABLE` sinon) |
| `SMS_DEMO_ECHO=false`, `DEMO_FEATURES_ENABLED=false`, `KYU_TEST_TOOLS_ENABLED=false`, `KYU_WEBAUTHN_REQUIRED=true`, `KYU_WEBAUTHN_RP_ID`/`ORIGIN` = domaine public | Aucun code SMS affiché, aucun dossier validé sans revue, clé exigée et valide pour le domaine |
| Premier superviseur KYU amorcé sur le serveur (`kyu_bootstrap_supervisor`) et référentiel chargé (`kyu_load_referentials`) | Sans superviseur approuvé, aucun agent ne peut être approuvé (§6.10) |
| Compartiment S3 créé à l'avance | L'application ne le crée pas |
| Clés et secrets sauvegardés hors de la base (§6.2) | Une sauvegarde sans `FILE_ENCRYPTION_KEY` est illisible |

### Serveur unique de démonstration (`infra/vps-mono/`)

> [!NOTE]
> Depuis le 18 novembre 2026, la plateforme tourne sur le serveur `192.162.71.153` (conteneur LXC, 16 Go), installé
> avec ces mêmes scripts et mis en ligne par `infra/vps-mono/deploy-sudo.sh` : voir le chapitre 25, qui décrit
> l'architecture de déploiement, la reprise des données du serveur de test et l'exploitation courante.

Pour la démonstration et la recette, `infra/vps-mono/` installe toute la pile
sur un seul VPS : `deploy.sh <ip> [--seed]` envoie la version commitée (`git
archive`, aucun fichier non versionné, aucune synchronisation de fichiers :
base, stockage et clés du serveur ne sont jamais touchés), `provision.sh`
prépare le serveur de façon idempotente (paquets dont `poppler-utils`,
PostgreSQL, Redis, stockage objet S3 SeaweedFS local, Nginx, certificat HTTPS) et `release.sh`
extrait la version dans son propre répertoire, construit API et front, applique
les migrations, écrit `/etc/gcl/backend.env` puis bascule le lien
`/opt/gcl/current`. Services systemd : `gcl-api`, `gcl-worker`, **`gcl-beat`**
(Celery beat, fichier d'état `/var/lib/gcl/celerybeat-schedule`) et `gcl-web`.

Réglages KYU de ce serveur, propres à la démonstration : `SMS_DEMO_ECHO=true`
(pas d'agrégateur SMS : le code s'affiche dans un bandeau « Mode
démonstration »), `KYU_WEBAUTHN_CROSS_PLATFORM_ONLY=false` (capteur
d'empreinte du téléphone ou du poste accepté en plus des clés physiques),
`KYU_WEBAUTHN_RP_ID`/`ORIGIN` sur le domaine du serveur,
`KYU_TEST_TOOLS_ENABLED=false`. Ces valeurs ne doivent pas être reprises en
production.

État des drapeaux de mise en service écrits par `release.sh` au 13 novembre 2026 : `OWNERSHIP_REGISTRY_ENABLED=false`,
`SUJETS_ENABLED=false` ; `CLASSEURS_ENABLED`, `ELLE_FOURNIT_FORCE_OPEN` et `RESERVE_INGENIEURS_FORCE_OPEN` absents,
donc faux (`DJANGO_DEBUG=false`) ;
la page Santé mentale est publiée à `/ecoute` sans drapeau depuis le 19 novembre 2026. **Aucun courriel automatique ne
part** : `release.sh` sait écrire un envoi SMTP quand `SMTP_HOST` est défini dans `/etc/gcl/secrets.env` (sinon
`EMAIL_BACKEND` console, courriels écrits dans le journal), mais la messagerie LWS du domaine refuse l'authentification
SMTP depuis le serveur `192.162.71.153` (§25.9). Le courrier entrant du domaine, lui, fonctionne. Aucun **agrégateur
SMS** n'est branché (les SMS, dont les accusés de réception Elle Fournit, ne partent pas ; `ussd.sms.send_sms` n'écrit
qu'une ligne de journal). Adresse de référence du site : `https://www.generationcontenulocal.cd` (§25.6).
Le serveur de test garde `DEMO_FEATURES_ENABLED=true` et `SMS_DEMO_ECHO=true`, qui ne doivent pas être repris en
production.

Depuis le 14 novembre 2026, `release.sh` lance aussi `load_appels_offres` après `load_sujets` (étape « Offres de la
page Appels d'offres ») : publication idempotente de l'appel `GCL-AC-PIONNIERS-2026` et de son PDF, qui exige un compte
`ADMIN` actif ; un échec n'interrompt pas le déploiement (relancer `manage.py load_appels_offres`). Les boîtes
`carriere@`, `appels.offres@` et `protection.donnees@generationcontenulocal.cd`, citées par les pages Appels d'offres
et Carrières, sont à faire confirmer par la direction chez le fournisseur de messagerie (chapitres 24 et 26).

Depuis le 23 novembre 2026, `release.sh` lance aussi `charger_documents_gcl` après `load_reference_documents` (étape
« Registre documentaire ») : création idempotente des 28 fiches du module Documents et dépôt, au statut « projet », des
deux politiques fournies ; sans compte actif du Secrétariat Général, le dépôt est reporté au passage suivant. Un échec
n'interrompt pas le déploiement (relancer `manage.py charger_documents_gcl`, chapitre 27).

Le répertoire `docker/` à la racine appartient à l'ancienne pile
(Next.js / Prisma / MySQL) et n'est plus la référence.

## 5.4 Intégration continue

`.github/workflows/ci.yml` est **en cours de réécriture** pour la nouvelle
pile à la date de ce guide (modification non encore validée dans le dépôt ;
la version validée décrit encore l'ancienne pile Prisma / MySQL). La version
en cours prévoit : recherche de secrets (gitleaks), lint, vérification de
types et build du front, SBOM et `npm audit` du front, `ruff` et `pytest`
pour Django, `flutter analyze` et `flutter test`, lint Ansible et Dockerfile
(`ansible-lint`, `yamllint`, hadolint), construction des images avec analyse
Trivy et signature cosign, et tests E2E Playwright contre Django. Elle ne
contient pas d'audit des dépendances Python (type `pip-audit`) ni de mesure de
couverture. Le modèle de revue `.github/pull_request_template.md` reste
applicable (il cite encore des chemins de l'ancienne pile).
