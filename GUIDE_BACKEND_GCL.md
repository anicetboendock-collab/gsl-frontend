# Guide de lancement du backend GCL

Guide d'installation, de configuration et de lancement du **backend** de la plateforme
**Génération Contenu Local (GCL)** : en local, avec Docker, et sur un serveur.

> **Comment ce guide a été écrit.** Il est tiré de la lecture du dépôt `glc-main` :
> `README.md`, `backend/.env.example`, `backend/config/settings.py`, `infra/docker/*`,
> `infra/vps-mono/*` et `docs/technical-guide/05-deploiement.md`.
> Les commandes n'ont **pas** été exécutées (pas de Docker ni de réseau dans l'environnement
> de rédaction). Les points non vérifiés sont regroupés en [section 10](#10-points-à-vérifier-au-premier-lancement).

---

## Sommaire

1. [Vue d'ensemble](#1-vue-densemble)
2. [Prérequis](#2-prérequis)
3. [Méthode A — Développement local (recommandée pour commencer)](#3-méthode-a--développement-local)
4. [Méthode B — Tout dans Docker (docker compose)](#4-méthode-b--tout-dans-docker)
5. [Méthode C — Serveur (VPS, Ansible)](#5-méthode-c--serveur)
6. [Variables d'environnement](#6-variables-denvironnement)
7. [Commandes de gestion utiles](#7-commandes-de-gestion-utiles)
8. [Tests et contrôles](#8-tests-et-contrôles)
9. [Dépannage](#9-dépannage)
10. [Points à vérifier au premier lancement](#10-points-à-vérifier-au-premier-lancement)
11. [Checklist avant la production](#11-checklist-avant-la-production)

---

## 1. Vue d'ensemble

Le dépôt contient trois parties. Ce guide traite surtout la première.

| Partie | Dossier | Technologie |
|---|---|---|
| **API et moteur (backend)** | `backend/` | Django 5.2, Django REST Framework, Celery |
| Portail web (front) | racine + `src/` | Next.js 15, React 19 |
| Application mobile des brigades | `mobile/` | Flutter |
| Infrastructure | `infra/` | Docker, Ansible, scripts VPS |

> Le dossier `docker/` à la racine, s'il existe chez toi, appartient à l'**ancienne** pile
> (Next.js / Prisma / MySQL). Il n'est pas la référence : ignore-le. Il n'est pas dans l'archive fournie.

### Ce dont le backend a besoin pour tourner

```
                 ┌──────────────┐
  Navigateur ───►│ Next.js :3000│──┐
                 └──────────────┘  │  /api/v1/*
                                   ▼
                          ┌──────────────────┐        ┌──────────────┐
                          │ Django/Gunicorn  │───────►│ PostgreSQL 17│  base de données
                          │      :8000       │───────►│ Redis        │  limites, ALTCHA, broker Celery
                          └──────────────────┘───────►│ Stockage S3  │  pièces chiffrées (bucket à créer)
                                   ▲                  │ ClamAV       │  antivirus (facultatif en dev)
                          ┌────────┴─────────┐        └──────────────┘
                          │ Celery worker    │  e-mails, antivirus, documents
                          │ Celery beat (×1) │  délais et purges (KYU, formulaires)
                          └──────────────────┘
```

| Service | Obligatoire ? | Rôle |
|---|---|---|
| PostgreSQL 17 | oui | Données |
| Redis | oui | Limites de débit, anti-robot ALTCHA, broker Celery (la sonde `/api/v1/health` le teste) |
| Stockage S3 (MinIO, SeaweedFS, OVH…) | oui pour les dépôts de pièces | Le **bucket n'est pas créé par l'application** |
| Celery worker | oui (ou mode « eager » en dev) | Tâches asynchrones |
| Celery beat | oui en production, **une seule instance** | Sans lui, aucun délai KYU n'est appliqué |
| ClamAV (`clamd`) | oui en production | Sinon les pièces restent `NOT_SCANNED` |
| `poppler-utils` | pour le KYU | Rendu des PDF aux vérificateurs (`pdftoppm`) |

---

## 2. Prérequis

| Outil | Version | Pour quoi |
|---|---|---|
| Python | **3.13** | API Django, Celery |
| Docker + Docker Compose v2 | récent | Services de données (méthode A) ou pile complète (méthode B) |
| Git | — | Récupérer le code |
| OpenSSL | — | Générer les clés et secrets |
| Node.js | ≥ 20.9 (22 dans l'image Docker) | Front Next.js (pas nécessaire pour l'API seule) |
| `poppler-utils` | — | Parcours KYU (`sudo apt install poppler-utils` ; `brew install poppler` sur macOS) |
| `libpq` | — | Chargée par psycopg 3 (`libpq5` sur Debian/Ubuntu) |

**Windows** : les commandes de ce guide sont écrites pour bash. Utilise **WSL2** (Ubuntu) ou Git Bash,
et lance Docker Desktop avec l'intégration WSL. Celery fonctionne mal en natif sous Windows.

Vérifier :

```bash
python3.13 --version
docker --version && docker compose version
openssl version
node --version        # seulement si tu lances aussi le front
```

---

## 3. Méthode A — Développement local

Principe : Python tourne **sur ta machine**, les services de données (PostgreSQL, Redis, stockage S3)
tournent **dans Docker**. C'est la méthode la plus simple pour développer et déboguer.

### 3.1 Récupérer le code

```bash
unzip glc-main.zip && cd glc-main      # ou : git clone <url-du-depot> && cd glc
```

### 3.2 Démarrer les services de données

Le dépôt ne fournit pas de compose de développement. Crée ce fichier **à la racine du dépôt**
(`docker-compose.dev.yml`) : c'est une proposition de ce guide, qui reprend les valeurs de
`backend/.env.example` et du chapitre 5 du guide technique.

```yaml
# docker-compose.dev.yml — services de données pour le développement local
name: gcl-dev

services:
  postgres:
    image: postgres:17
    environment:
      POSTGRES_USER: gcl
      POSTGRES_PASSWORD: changeme
      POSTGRES_DB: gcl_platform
    ports: ["5432:5432"]
    volumes: [postgres-data:/var/lib/postgresql/data]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U gcl -d gcl_platform"]
      interval: 5s
      retries: 10

  redis:
    image: redis:7
    ports: ["6379:6379"]
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      retries: 10

  # Stockage objet compatible S3. SeaweedFS est celui qu'utilise le compose du dépôt
  # (infra/docker/compose.yml) : l'édition communautaire de MinIO est archivée.
  s3:
    image: chrislusf/seaweedfs:4.48
    command: ["server", "-dir=/data", "-s3", "-s3.port=8333"]
    ports: ["8333:8333"]
    volumes: [s3-data:/data]

  # Antivirus : facultatif en développement (ANTIVIRUS_BACKEND=disabled).
  # Démarrage : docker compose -f docker-compose.dev.yml --profile av up -d
  clamav:
    image: clamav/clamav:1.4.6-debian13-slim
    profiles: ["av"]
    ports: ["3310:3310"]

volumes:
  postgres-data: {}
  s3-data: {}
```

```bash
docker compose -f docker-compose.dev.yml up -d
docker compose -f docker-compose.dev.yml ps        # postgres et redis doivent être "healthy"
```

**Alternative MinIO** (celle du guide technique) :

```bash
docker run -d --name gcl-minio -p 9000:9000 -p 9001:9001 \
  -e MINIO_ROOT_USER=gcl-storage-access-key -e MINIO_ROOT_PASSWORD=gcl-storage-secret-dev \
  minio/minio server /data --console-address :9001
```

Avec MinIO, `STORAGE_ENDPOINT=http://localhost:9000` ; avec SeaweedFS ci-dessus, `http://localhost:8333`.
Si l'image `minio/minio` n'est plus téléchargeable, prends SeaweedFS.

### 3.3 Environnement Python

**Toutes les commandes suivantes se lancent depuis `backend/`** : le fichier `.env` et les chemins
de clés (`keys/jwt_private.pem`) sont relatifs à ce dossier.

```bash
cd backend
python3.13 -m venv .venv
source .venv/bin/activate                      # Windows/WSL : même commande
pip install --upgrade pip
pip install -r requirements.txt -r requirements-dev.txt
```

### 3.4 Clés JWT (RS256)

```bash
mkdir -p keys
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out keys/jwt_private.pem
openssl pkey -in keys/jwt_private.pem -pubout -out keys/jwt_public.pem
```

`backend/keys/` est ignoré par git. La clé **privée** ne quitte jamais le backend ; le front reçoit
seulement la clé **publique**.

### 3.5 Fichier `backend/.env`

Ce bloc crée un `.env` de développement complet avec des secrets générés au hasard.
Il **écrase** un `.env` existant.

```bash
cat > .env <<EOF
DJANGO_DEBUG=true
DJANGO_SECRET_KEY="$(python -c 'import secrets; print(secrets.token_urlsafe(50))')"
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
APP_URL=http://localhost:3000
APP_NAME="Generation Contenu Local"
LOG_LEVEL=info

DATABASE_URL=postgres://gcl:changeme@localhost:5432/gcl_platform
REDIS_URL=redis://localhost:6379/1
CELERY_BROKER_URL=redis://localhost:6379/2
CELERY_TASK_ALWAYS_EAGER=false

JWT_PRIVATE_KEY_FILE=keys/jwt_private.pem
JWT_PUBLIC_KEY_FILE=keys/jwt_public.pem
COOKIE_SECURE=false

FILE_ENCRYPTION_KEY="$(openssl rand -base64 32)"
AUDIT_LOG_SIGNING_KEY="$(openssl rand -base64 32)"
USSD_MSISDN_HASH_KEY="$(openssl rand -base64 32)"
USSD_CALLBACK_SECRET="$(openssl rand -hex 32)"
ALTCHA_HMAC_KEY="$(openssl rand -hex 32)"

# Stockage S3 : 8333 pour SeaweedFS (3.2), 9000 pour MinIO
STORAGE_ENDPOINT=http://localhost:8333
STORAGE_REGION=us-east-1
STORAGE_BUCKET=gcl-documents
STORAGE_ACCESS_KEY_ID=gcl-storage-access-key
STORAGE_SECRET_ACCESS_KEY=gcl-storage-secret-dev
STORAGE_FORCE_PATH_STYLE=true

# Développement : pas d'antivirus, e-mails écrits dans la console
ANTIVIRUS_BACKEND=disabled
EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend
EOF
```

> ⚠️ **Ne change plus `FILE_ENCRYPTION_KEY` une fois des données chargées** : les pièces déjà
> chiffrées deviendraient illisibles. Ne commite jamais `.env` ni `keys/`.

### 3.6 Créer le bucket S3

L'application ne crée pas le compartiment. Avec l'environnement virtuel activé, depuis `backend/` :

```bash
python manage.py shell -c "from core import storage; from django.conf import settings; storage._s3().create_bucket(Bucket=settings.STORAGE_BUCKET); print('bucket OK:', settings.STORAGE_BUCKET)"
```

Avec MinIO, tu peux aussi utiliser la console http://localhost:9001 ou le client `mc` :
`mc alias set gcl-local http://localhost:9000 gcl-storage-access-key gcl-storage-secret-dev && mc mb gcl-local/gcl-documents`.

### 3.7 Base de données et données de démonstration

```bash
python manage.py migrate
python manage.py seed_demo          # référentiels du moteur + jeu de démonstration complet
```

`seed_demo` est idempotent (il crée ce qui manque) ; `--reset-demo` supprime ce qu'il a créé ;
`--skip-arbitrage` ne charge que le jeu historique.
**Ne jamais l'exécuter en production.**

### 3.8 Lancer l'API

```bash
python manage.py runserver 8000       # http://127.0.0.1:8000
```

Dans un **deuxième terminal** (depuis `backend/`, environnement activé) :

```bash
celery -A config worker -l info                  # macOS : ajouter --pool threads
```

Dans un **troisième terminal** (utile pour le KYU : verrous, escalades, purges ; une seule instance) :

```bash
celery -A config beat -l info
```

Raccourci sans worker : mets `CELERY_TASK_ALWAYS_EAGER=true` dans `.env`. Les tâches (e-mails,
antivirus, documents) s'exécutent alors dans la requête.

### 3.9 Vérifier que ça marche

```bash
curl http://127.0.0.1:8000/api/v1/health
# attendu : {"status":"ok","checks":{"database":true,"redis":true}}
```

- `503` et `"degraded"` : la base ou Redis est injoignable (voir [section 9](#9-dépannage)).
- Contrat OpenAPI : http://127.0.0.1:8000/api/docs/openapi.json (public seulement quand `DJANGO_DEBUG=true`).

### 3.10 Comptes de démonstration

| Compte | Mot de passe |
|---|---|
| `admin@gcl.cd` | `SEED_ADMIN_PASSWORD` (défaut du code : `ChangeMoi!2026#Admin`) |
| `regulateur@arsp.demo.cd`, `dg@nzuri-cuivre.demo.cd`, `brigade1@collecte.demo.cd`, `auditeur@cabinet.demo.cd`, `contact@tshikala-mecanique.demo.cd` | `SEED_DEMO_PASSWORD` (défaut : `Decouverte!2026#GCL`) |

Pour imposer tes propres mots de passe : `SEED_ADMIN_PASSWORD='…' SEED_DEMO_PASSWORD='…' python manage.py seed_demo`.

### 3.11 Lancer le front (optionnel)

Depuis la **racine** du dépôt :

```bash
npm install
cp .env.example .env.local
# Remplace la ligne JWT_PUBLIC_KEY de .env.local par la clé publique (retours à la ligne échappés) :
printf 'JWT_PUBLIC_KEY="%s"\n' "$(awk '{printf "%s\\n", $0}' backend/keys/jwt_public.pem)"
npm run dev                          # http://localhost:3000
```

`COOKIE_SECURE` doit avoir **la même valeur** côté Django et côté Next (il fixe le nom des cookies).
`next dev` relaie `/api/v1/*` vers `API_INTERNAL_URL` (`http://127.0.0.1:8000`).

### 3.12 Parcours KYU en local (sans SMS ni clé physique)

Dans `backend/.env`, puis redémarre `runserver` **et** le worker :

```dotenv
SMS_DEMO_ECHO=true                         # le code SMS s'affiche à l'écran
KYU_WEBAUTHN_ORIGIN=http://localhost:3000
KYU_WEBAUTHN_CROSS_PLATFORM_ONLY=false     # accepte Windows Hello / Touch ID / clé d'accès
```

Le rendu des PDF aux vérificateurs exige `pdftoppm` (`poppler-utils`).
**Jamais en production** : `SMS_DEMO_ECHO`, `KYU_WEBAUTHN_CROSS_PLATFORM_ONLY=false`.

---

## 4. Méthode B — Tout dans Docker

Principe : **toute** la pile tourne dans des conteneurs, comme sur le serveur de recette
(`infra/docker/compose.yml`) : Nginx, front Next.js, API Django/Gunicorn, worker et beat Celery,
PostgreSQL 17, Redis, ClamAV et stockage S3 (SeaweedFS).

### 4.1 Ce que fait la pile

| Service | Rôle | Réseau |
|---|---|---|
| `nginx` | TLS, limitation de débit, routage : `/api/*` → Django, le reste → Next.js. **Seul service qui publie des ports** (80 et 443) | `edge` |
| `web` | Front Next.js (rendu serveur) | `edge` |
| `api` | Django + Gunicorn, port 8000 interne | `edge`, `data` |
| `worker` | Celery worker | `data`, `egress` |
| `beat` | Celery beat (une seule instance) | `data` |
| `migrate` | Job ponctuel : `migrate` puis `load_arbitrage_referentials` (profil `tools`) | `data` |
| `postgres`, `redis`, `s3` | Données, dans des **volumes nommés** Docker | `data` (réseau interne, sans accès Internet) |
| `clamav` | Antivirus `clamd` (premier chargement des signatures : 1 à 3 minutes) | `data`, `egress` |

Les conteneurs applicatifs sont durcis : système de fichiers en lecture seule, `cap_drop: ALL`,
`no-new-privileges`, utilisateur non root.

### 4.2 Lancement pas à pas

Toutes les commandes depuis `infra/docker/` :

```bash
cd infra/docker

# 1. Variables non sensibles
cp recette.env.example recette.env
```

Édite `recette.env` pour un essai **en local** :

```dotenv
GCL_ENV=recette
GCL_DOMAIN=localhost            # obligatoire : sans lui, compose s'arrête avec "GCL_DOMAIN manquant"
GCL_VERSION=local               # construit les images sur place
GCL_REGISTRY=ghcr.io/gcl        # nom de préfixe des images ; sans importance en local
```

Laisse le reste (SeaweedFS local, `STORAGE_BUCKET=gcl-documents-recette`). Puis :

```bash
# 2. Secrets (clés JWT, mots de passe, clés AES/HMAC) + certificat TLS auto-signé
mkdir -p acme
../scripts/gen-compose-secrets.sh secrets

# 3. Construire et démarrer
docker compose --env-file recette.env up -d --build

# 4. Migrations + référentiels du moteur (job ponctuel)
docker compose --env-file recette.env run --rm migrate

# 5. Créer le bucket S3 (l'application ne le fait pas)
docker compose --env-file recette.env exec api python manage.py shell -c \
  "from core import storage; from django.conf import settings; storage._s3().create_bucket(Bucket=settings.STORAGE_BUCKET); print('bucket OK:', settings.STORAGE_BUCKET)"

# 6. (Démo / recette seulement) données de démonstration
docker compose --env-file recette.env exec \
  -e SEED_ADMIN_PASSWORD='MotDePasseAdminFort!2026' -e SEED_DEMO_PASSWORD='MotDePasseDemoFort!2026' \
  api python manage.py seed_demo
```

Le script `gen-compose-secrets.sh` ne remplace **jamais** un fichier existant. Il crée dans `secrets/` :
`django_secret_key.txt`, `postgres_password.txt`, `database_url.txt`, `file_encryption_key.txt`,
`audit_log_signing_key.txt`, `altcha_hmac_key.txt`, `ussd_*`, `storage_*`, `smtp_password.txt`,
`jwt_private.pem`, `jwt_public.pem`, et un certificat dans `certs/`.
Pour tout régénérer, supprime d'abord les fichiers concernés — mais pas `file_encryption_key.txt`
si des données existent déjà.

### 4.3 Vérifier

```bash
docker compose --env-file recette.env ps            # tous "healthy" (clamav : patienter 1 à 3 min)
curl -k https://localhost/api/v1/health             # {"status":"ok","checks":{...}}
```

Ouvre **https://localhost** (accepte l'avertissement du certificat auto-signé).
En Docker, `COOKIE_SECURE=true` est imposé : les cookies `__Host-…` exigent HTTPS,
la connexion **ne fonctionnera pas** en `http://`.

### 4.4 Commandes Docker courantes

```bash
# Alias pour raccourcir (depuis infra/docker)
alias gcl='docker compose --env-file recette.env'

gcl logs -f api                     # journaux de l'API (idem : worker, beat, web, nginx)
gcl logs --tail=100 worker
gcl restart api worker beat         # après modification d'une variable d'environnement
gcl up -d --build api worker beat   # après modification du code backend
gcl up -d --build web               # après modification du front
gcl exec api python manage.py shell # console Django dans le conteneur
gcl run --rm migrate                # rejouer les migrations après une mise à jour
gcl stop                            # arrêter sans rien supprimer
gcl down                            # supprimer les conteneurs, GARDER les données (volumes)
gcl down -v                         # ⚠️ supprime aussi les volumes : base, Redis, pièces, signatures ClamAV
```

Construire une image seule (depuis la **racine** du dépôt) :

```bash
docker build -f infra/docker/api.Dockerfile --target api     -t gcl-api .
docker build -f infra/docker/api.Dockerfile --target worker  -t gcl-worker .
docker build -f infra/docker/api.Dockerfile --target migrate -t gcl-migrate .
docker build -f infra/docker/web.Dockerfile                  -t gcl-web .
```

### 4.5 Ajustements pour un essai local

Ces réglages ne sont pas dans `compose.yml` ; ajoute-les au bloc `x-django-env` (partagé par `api`, `worker`,
`beat` et `migrate`), puis `gcl up -d api worker beat` :

| Besoin | Ligne à ajouter |
|---|---|
| Lire les e-mails dans les journaux du worker au lieu de les envoyer (le compose cible un SMTP réel, Postmark par défaut) | `EMAIL_BACKEND: django.core.mail.backends.console.EmailBackend` |
| Parcours KYU sans SMS | `SMS_DEMO_ECHO: "true"` |
| Parcours KYU sans clé physique | `KYU_WEBAUTHN_CROSS_PLATFORM_ONLY: "false"` |
| Calculateurs TCO : bouton « Charger l'exemple » | `DEMO_FEATURES_ENABLED: "true"` |

**Jamais** ces quatre lignes en production. Pour activer un module fermé en production
(`SUJETS_ENABLED`, `CLASSEURS_ENABLED`, `OWNERSHIP_REGISTRY_ENABLED`…), voir la [section 6](#6-variables-denvironnement).

### 4.6 Si tu changes de domaine

`GCL_DOMAIN` alimente `DJANGO_ALLOWED_HOSTS`, `APP_URL` (liens des e-mails, QR codes, WebAuthn) et la
construction du front (`APP_URL`). Après changement : `gcl up -d --build`. Pour un vrai domaine, remplace
`certs/fullchain.pem` et `certs/privkey.pem` (Let's Encrypt) ; le répertoire `acme/` sert au défi HTTP-01.

---

## 5. Méthode C — Serveur

Trois niveaux existent dans `infra/`. Ils touchent à de vrais serveurs : lis les READMEs avant de lancer quoi que ce soit.

| Cible | Outil | Où lire |
|---|---|---|
| Recette tout-en-un (un seul hôte, Docker) | `infra/docker/compose.yml` | [section 4](#4-méthode-b--tout-dans-docker) |
| Démo / serveur unique (VPS, services systemd) | `infra/vps-mono/` | `docs/technical-guide/25-architecture-deploiement.md` |
| Production OVHcloud (2 nœuds + témoin) | Ansible, `infra/ansible/` | `infra/README.md` (sections 5 à 8) |

### Serveur unique (`infra/vps-mono/`)

```bash
# Depuis ton poste, dans le dépôt git (la version COMMITÉE est envoyée) :
SSHPASS='<mot de passe root>' infra/vps-mono/deploy.sh <ip> [--seed]
```

- `provision.sh` prépare le serveur de façon idempotente (paquets dont `poppler-utils`, PostgreSQL, Redis,
  stockage S3 local, Nginx, certificat HTTPS) ; `release.sh` construit API et front, applique les migrations,
  écrit `/etc/gcl/backend.env` et bascule `/opt/gcl/current`.
- Services systemd : `gcl-api`, `gcl-worker`, `gcl-beat`, `gcl-web`.
- Domaine par défaut : `<ip-avec-tirets>.sslip.io` ; sinon `GCL_DOMAIN=mondomaine`.
- Les données (base, stockage, clés) ne sont **jamais** écrasées par un redéploiement.

```bash
systemctl status gcl-api gcl-worker gcl-beat gcl-web
journalctl -u gcl-api -f
```

> Le dépôt précise qu'aucune commande d'`infra/` n'a été exécutée contre un serveur réel :
> fais un premier essai sur un serveur jetable.

---

## 6. Variables d'environnement

Toute variable secrète peut être fournie **par fichier** : `<NOM>_FILE=/chemin` (utilisé par les secrets Docker).
Les valeurs par défaut viennent de `backend/config/settings.py`.

### 6.1 Obligatoires (le backend refuse de démarrer sans elles)

| Variable | Valeur / génération |
|---|---|
| `DJANGO_SECRET_KEY` | `python -c "import secrets; print(secrets.token_urlsafe(50))"` |
| `DATABASE_URL` | `postgres://utilisateur:motdepasse@hôte:5432/base` |
| `JWT_PRIVATE_KEY_FILE`, `JWT_PUBLIC_KEY_FILE` | Chemins des clés RS256 (3.4) |
| `FILE_ENCRYPTION_KEY` | `openssl rand -base64 32` (AES-256 : pièces, secrets MFA) |
| `AUDIT_LOG_SIGNING_KEY` | `openssl rand -base64 32` (journal d'audit chaîné) |
| `ALTCHA_HMAC_KEY` | `openssl rand -hex 32` |
| `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` | Identifiants S3 |

### 6.2 Importantes

| Variable | Défaut | Rôle |
|---|---|---|
| `DJANGO_DEBUG` | `false` | `true` en dev : ouvre aussi simulateur USSD, docs OpenAPI et modules fermés |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | Hôtes acceptés (`DisallowedHost` sinon) |
| `APP_URL` | `http://localhost:3000` | URL publique du front : liens d'e-mails, QR codes, WebAuthn |
| `REDIS_URL` | `redis://localhost:6379/0` | Limites de débit, ALTCHA |
| `CELERY_BROKER_URL` | = `REDIS_URL` | Broker Celery |
| `CELERY_TASK_ALWAYS_EAGER` | `false` | `true` : tâches exécutées dans la requête (pas de worker) |
| `COOKIE_SECURE` | `not DEBUG` | `true` en HTTPS ; **identique** côté Next.js |
| `STORAGE_ENDPOINT` / `STORAGE_BUCKET` | `http://localhost:9000` / `gcl-documents` | Stockage S3 |
| `ANTIVIRUS_BACKEND` | `clamd` | `disabled` en développement seulement |
| `CLAMD_HOST`, `CLAMD_PORT` | `127.0.0.1`, `3310` | Adresse de clamd |
| `EMAIL_BACKEND`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | SMTP `localhost:1025` | E-mail ; `…console.EmailBackend` en dev |
| `USSD_MSISDN_HASH_KEY`, `USSD_CALLBACK_SECRET` | vides | À renseigner en production (hachage des numéros, authentification de l'agrégateur) |
| `SENTRY_DSN` | vide | Supervision des erreurs (facultative) |

### 6.3 Drapeaux qui ouvrent ou ferment des modules

Par défaut ils valent `DJANGO_DEBUG` : **ouverts en dev, fermés en production** (les routes répondent 404).

| Variable | Module / effet | En production |
|---|---|---|
| `SUJETS_ENABLED` | Module Sujets | `false` tant que la recette n'est pas faite |
| `CLASSEURS_ENABLED` | Contrôle des classeurs | `false` (non positionné par `release.sh`) |
| `OWNERSHIP_REGISTRY_ENABLED` | Registre de la propriété réelle | `false` |
| `ELLE_FOURNIT_FORCE_OPEN`, `RESERVE_INGENIEURS_FORCE_OPEN` | Force l'ouverture des dépôts hors période | **jamais** |
| `API_DOCS_PUBLIC` | Spécification OpenAPI publique | `false` (réservée à l'administration) |
| `SMS_DEMO_ECHO`, `DEMO_FEATURES_ENABLED`, `KYU_TEST_TOOLS_ENABLED` | Fonctions de démonstration | **`false`** |
| `KYU_WEBAUTHN_REQUIRED` | Clé de sécurité exigée pour le KYU | `true` |

### 6.4 Front Next.js (`.env.local`)

| Variable | Rôle |
|---|---|
| `APP_URL`, `APP_NAME`, `DEFAULT_LOCALE` | URL publique, nom, langue (`fr`) |
| `API_INTERNAL_URL` | URL de Django vue par le serveur Next (`http://127.0.0.1:8000`) |
| `COOKIE_SECURE` | Même valeur que Django |
| `JWT_PUBLIC_KEY` | Clé **publique** RS256, `\n` échappés |
| `STORAGE_PUBLIC_HOSTNAME` | Hôte autorisé pour `next/image` |

Liste complète et rôle de chaque variable : `docs/technical-guide/05-deploiement.md`, section 5.2.

---

## 7. Commandes de gestion utiles

Toutes depuis `backend/` (ou `docker compose exec api python manage.py …` en Docker).

| Commande | Quand |
|---|---|
| `migrate` | À chaque mise à jour, **avant** de démarrer la nouvelle version |
| `load_arbitrage_referentials` | Premier déploiement : référentiels du moteur d'arbitrage (inclus dans le job `migrate` Docker et dans `seed_demo`) |
| `seed_demo [--reset-demo] [--skip-arbitrage]` | Démo et développement uniquement |
| `kyu_load_referentials` | Premier déploiement : découpage administratif (provinces, villes, territoires, communes) |
| `kyu_bootstrap_supervisor --email … --full-name "…"` | Premier déploiement : crée le premier superviseur KYU. Refuse s'il en existe déjà un (sauf `--force`) |
| `load_sujets`, `load_appels_offres`, `charger_documents_gcl`, `load_reference_documents` | Contenus chargés par `release.sh` ; `load_appels_offres` exige un compte `ADMIN` actif ; idempotents |
| `export_data --output <dossier vide>` | Export complet (CSV, JSON, SQL, pièces) ; `--skip-documents`, `--skip-sql` |
| `verify_finance_journal` | Recalcule la chaîne d'empreintes du journal financier et signale la première ligne altérée |
| `shell` | Console Django |

---

## 8. Tests et contrôles

Les tests utilisent une base PostgreSQL de test (`test_gcl_platform`, créée automatiquement : l'utilisateur
`gcl` de l'image Docker est super-utilisateur, donc il en a le droit) et Redis.

```bash
cd backend && source .venv/bin/activate
pytest                      # tests Django (--reuse-db est déjà configuré)
pytest --cov                # avec couverture
ruff check .                # lint + règles de sécurité Python
```

Plusieurs suites en parallèle : `DB_TEST_NAME=test_gcl_tco TEST_REDIS_DB=12 python -m pytest tco`.
Quand le stockage S3 de `.env` ne répond pas, les tests de documents utilisent un double en mémoire.

Front (racine du dépôt) : `npm run lint`, `npm run typecheck`, `npm run test:e2e` (Playwright, front et API démarrés
et amorcés par `seed_demo`).
Avant une démonstration : `SMOKE_BASE_URL=http://localhost:3000 npx tsx scripts/smoke-demo.ts`.

---

## 9. Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| `ImproperlyConfigured: Variable manquante : DJANGO_SECRET_KEY` (ou `FILE_ENCRYPTION_KEY`, `JWT_…`) | `.env` introuvable ou incomplet | Le fichier doit être `backend/.env` ; lance les commandes **depuis `backend/`** |
| `FileNotFoundError: keys/jwt_private.pem` | Chemin relatif, commande lancée d'un autre dossier | Retourne dans `backend/` ou mets un chemin absolu |
| `DisallowedHost` / réponse 400 | Hôte absent de la liste | Ajoute-le à `DJANGO_ALLOWED_HOSTS` |
| `connection refused` sur 5432 | PostgreSQL non démarré | `docker compose -f docker-compose.dev.yml ps` ; vérifie `DATABASE_URL` |
| `password authentication failed` | Mot de passe différent de celui du conteneur | Aligne `DATABASE_URL` et `POSTGRES_PASSWORD` (si le volume existe déjà, le mot de passe d'origine reste : `down -v` pour repartir de zéro) |
| `/api/v1/health` renvoie `degraded` (503) | Base ou Redis injoignable | Le détail est dans `checks` ; regarde les journaux |
| Dépôt de pièce en erreur | Bucket non créé, mauvais `STORAGE_ENDPOINT`, ou clamd injoignable | Crée le bucket (3.6) ; en dev `ANTIVIRUS_BACKEND=disabled` |
| Pièces « NOT_SCANNED » | Antivirus désactivé | Normal en dev ; en production, `ANTIVIRUS_BACKEND=clamd` avec clamd joignable |
| Aucun e-mail reçu | Backend SMTP vers `localhost:1025` sans serveur | `EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend` : les e-mails s'affichent dans le terminal du worker |
| Les tâches ne s'exécutent pas | Worker non lancé | Lance `celery -A config worker -l info` ou `CELERY_TASK_ALWAYS_EAGER=true` |
| Celery plante au démarrage sous macOS | Pool par défaut | Ajoute `--pool threads` |
| Celery échoue à l'import (`packaging`) | `kombu` 5.7.0 | Garde `kombu==5.6.2` (déjà épinglé dans `requirements.txt`) |
| Connexion impossible / boucle de connexion | `COOKIE_SECURE` différent entre Django et Next, ou HTTP avec `COOKIE_SECURE=true` | Même valeur partout ; `true` impose HTTPS |
| `429` à la connexion | Limite de 5 tentatives/minute par IP ; compte verrouillé 30 min après 5 mots de passe erronés | Attends, ou ajuste `LOGIN_RATE_LIMIT_PER_MINUTE` / `ACCOUNT_LOCKOUT_MINUTES` en test |
| `404` sur `/sujets…`, `/classeurs…` (`SUJETS_DISABLED`, `CLASSEURS_DISABLED`) | Module fermé hors `DJANGO_DEBUG` | Active le drapeau voulu (6.3) |
| `/api/docs/openapi.json` inaccessible | `API_DOCS_PUBLIC` faux | `true`, ou connecte-toi en administrateur |
| `503 KYU_PDF_RENDER_UNAVAILABLE` | `pdftoppm` absent | Installe `poppler-utils` ; sinon `KYU_PDFTOPPM_PATH` |
| KYU : la revue réclame une clé de sécurité | `KYU_WEBAUTHN_REQUIRED=true` | Voir 3.12 pour un essai local |
| Docker : `GCL_DOMAIN manquant` | `recette.env` non renseigné ou non passé | `--env-file recette.env` et `GCL_DOMAIN=…` |
| Docker : `no such file … secrets/…txt` | Secrets non générés | `../scripts/gen-compose-secrets.sh secrets` |
| Docker : `permission denied` sur les secrets | Droits des fichiers | Ils doivent être lisibles (`0444`) ; le script s'en charge |
| Docker : `nginx` ne démarre pas | `certs/` vide, ou ports 80/443 occupés | Génère les certificats (script) ; libère les ports |
| Docker : `api` « unhealthy » | Base ou Redis pas prêts, secret illisible | `gcl logs api` |
| Docker : `clamav` reste « starting » | Téléchargement des signatures | Attends 1 à 3 minutes (accès Internet requis via le réseau `egress`) |
| Docker : tout est perdu après un redémarrage | `down -v` exécuté | Les données sont dans des volumes nommés ; `down` seul les conserve |
| Pièces illisibles après un changement de clé | `FILE_ENCRYPTION_KEY` modifiée | Remets l'ancienne clé ; sauvegarde les clés **hors** de la base |

Pour tout problème : `gcl logs --tail=200 <service>` (Docker), `journalctl -u gcl-api -n 200` (serveur),
ou la sortie du terminal de `runserver` (local).

---

## 10. Points à vérifier au premier lancement

Ce que la lecture du code ne permet pas de garantir, à confirmer en lançant :

1. **SeaweedFS** : le compose du dépôt le lance sans fichier d'identités S3. Vérifie que la création du bucket
   (étapes 3.6 et 4.2-5) et un dépôt de pièce fonctionnent avec les clés fournies. Sinon, utilise MinIO ou un bucket OVHcloud
   (`STORAGE_ENDPOINT` dans `recette.env`).
2. **`seed_demo` en conteneur** (`DJANGO_DEBUG=false`) : prévu pour les serveurs de démonstration, mais à confirmer sur ta
   machine. Le plus sûr pour le développement reste la méthode A.
3. **`docker compose run --rm migrate`** : le service est dans le profil `tools`. `docker compose run` active normalement le
   profil du service nommé ; si Compose le refuse, ajoute `--profile tools`.
4. **Compose de développement (3.2)** : c'est une proposition de ce guide, pas un fichier du dépôt.
5. **E-mails** : en Docker, le compose cible un SMTP réel. Sans identifiants, les envois échouent (voir 4.5).
6. **Windows natif** : non testé ; passe par WSL2.

---

## 11. Checklist avant la production

| Exigence | Pourquoi |
|---|---|
| `DJANGO_DEBUG=false`, `COOKIE_SECURE=true`, HTTPS de bout en bout | Cookies `__Host-…; Secure` |
| `ANTIVIRUS_BACKEND=clamd` avec un clamd joignable | Sinon pièces téléchargeables sans analyse |
| `ALTCHA_ENABLED=true`, `USSD_SIMULATOR_ENABLED=false` | Anti-robot actif, simulateur fermé |
| `USSD_MSISDN_HASH_KEY` et `USSD_CALLBACK_SECRET` renseignés | Hachage des numéros, authentification de l'agrégateur |
| `SMS_DEMO_ECHO`, `DEMO_FEATURES_ENABLED`, `KYU_TEST_TOOLS_ENABLED` à `false` ; `KYU_WEBAUTHN_REQUIRED=true` | Aucun code SMS affiché, aucun dossier validé sans revue |
| `KYU_WEBAUTHN_RP_ID` / `KYU_WEBAUTHN_ORIGIN` = domaine public | Clé de sécurité valide pour le domaine |
| Nginx **remplace** `X-Forwarded-For` par l'IP du client | Limites par IP et journal d'audit fiables |
| Nginx pose les en-têtes de sécurité et `Cache-Control: no-store` sur `/api/` | Django ne les pose pas |
| `migrate` **avant** de démarrer la nouvelle version ; `load_arbitrage_referentials` au premier déploiement | Schéma et référentiels |
| **Une seule** instance de `celery beat` | Deux instances doublent les rappels, zéro n'applique aucun délai |
| `poppler-utils` sur les serveurs d'API | Rendu des PDF KYU |
| `kyu_load_referentials` puis `kyu_bootstrap_supervisor` exécutés | Sans superviseur approuvé, aucun agent ne peut être approuvé |
| Bucket S3 créé à l'avance | L'application ne le crée pas |
| Clés et secrets sauvegardés **hors** de la base | Une sauvegarde sans `FILE_ENCRYPTION_KEY` est illisible |
| `seed_demo` jamais exécuté | Données et comptes fictifs |
| Mots de passe de démonstration remplacés ou comptes supprimés | Les défauts sont publics dans le dépôt |

---

### Pour aller plus loin

| Sujet | Document |
|---|---|
| Déploiement complet et variables | `docs/technical-guide/05-deploiement.md` |
| Exploitation, sauvegardes, rotation des clés | `docs/technical-guide/06-exploitation.md` |
| Architecture de déploiement du serveur actuel | `docs/technical-guide/25-architecture-deploiement.md` |
| Infrastructure Ansible et runbooks | `infra/README.md` |
| Contrat de l'API | `docs/api/mobile-integration-guide.md` et `/api/docs/openapi.json` |
| Sécurité et contrôles | `docs/security/security-controls-mapping.md` |
