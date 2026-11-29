#!/usr/bin/env bash
# Met en ligne une version a partir d'une archive du depot (git archive).
# Execute en root sur le serveur : release.sh /tmp/gcl-<version>.tar [--seed]
# Chaque version est extraite dans son propre repertoire ; le lien
# /opt/gcl/current ne bascule qu'une fois l'API et le front construits.
# Les donnees (PostgreSQL, stockage objet, cles) vivent hors des versions.
set -euo pipefail

ARCHIVE="${1:?archive requise}"
SEED="${2:-}"
DOMAIN="${GCL_DOMAIN:?GCL_DOMAIN requis}"
ETC=/etc/gcl
# Isolation du back-office (audit F1) : vide = desactivee (comportement actuel).
ADMIN_DOMAIN="${GCL_ADMIN_DOMAIN:-}"
ADMIN_IPS="$(printf '%s' "${GCL_ADMIN_ALLOWED_IPS:-}" | tr ' ' ',' | sed 's/,,*/,/g; s/^,//; s/,$//')"
[ -n "$ADMIN_IPS" ] || ADMIN_DOMAIN=""
VERSION="$(date +%Y%m%d-%H%M%S)"
REL="/opt/gcl/releases/${VERSION}"
VENV=/opt/gcl/venv
# Dimensionnement : valeurs par defaut pour le serveur de demonstration de 1 Go ; a relever sur un serveur plus
# grand (ex. GCL_API_WORKERS=6 GCL_API_MEM=3G GCL_WORKER_CONCURRENCY=4 GCL_WORKER_MEM=1G GCL_WEB_HEAP=1024 GCL_WEB_MEM=1536M).
API_WORKERS="${GCL_API_WORKERS:-2}"
API_MEM="${GCL_API_MEM:-450M}"
WORKER_CONCURRENCY="${GCL_WORKER_CONCURRENCY:-2}"
WORKER_MEM="${GCL_WORKER_MEM:-300M}"
BEAT_MEM="${GCL_BEAT_MEM:-150M}"
WEB_HEAP="${GCL_WEB_HEAP:-256}"
WEB_MEM="${GCL_WEB_MEM:-400M}"

log() { printf '\n== %s\n' "$*"; }
# shellcheck disable=SC1091
set -a; . "$ETC/secrets.env"; set +a

log "Extraction de la version ${VERSION}"
install -d -o gcl -g gcl "$REL"
tar -xf "$ARCHIVE" -C "$REL"
chown -R gcl:gcl "$REL"

log "Configuration de l'API"
# Messagerie : SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD et SMTP_FROM dans /etc/gcl/secrets.env (compte d'envoi
# du domaine, STARTTLS sur le port 587). Sans SMTP_HOST, les courriels sont seulement ecrits dans le journal.
if [ -n "${SMTP_HOST:-}" ]; then
  MAIL_CONFIG="EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
SMTP_HOST=${SMTP_HOST}
SMTP_PORT=${SMTP_PORT:-587}
SMTP_SECURE=true
SMTP_USER=${SMTP_USER}
SMTP_PASSWORD='${SMTP_PASSWORD}'
SMTP_FROM=${SMTP_FROM}"
else
  MAIL_CONFIG="# Aucun serveur de messagerie configure : les e-mails sont ecrits dans le journal.
EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend
SMTP_FROM=GCL <no-reply@gcl.cd>"
fi
cat > "$ETC/backend.env" <<EOF
DJANGO_DEBUG=false
DJANGO_SECRET_KEY=${DJANGO_SECRET_KEY}
DJANGO_ALLOWED_HOSTS=${DOMAIN},127.0.0.1,localhost${ADMIN_DOMAIN:+,${ADMIN_DOMAIN}}
# Audit F1 : back-office reserve au sous-domaine et aux adresses listees (vides : isolation desactivee).
ADMIN_HOSTS=${ADMIN_DOMAIN}
ADMIN_ALLOWED_IPS=${ADMIN_IPS}
APP_URL=https://${DOMAIN}
APP_NAME=Generation Contenu Local
LOG_LEVEL=info
DATABASE_URL=postgres://gcl:${DB_PASSWORD}@127.0.0.1:5432/gcl_platform
DB_CONN_MAX_AGE=60
REDIS_URL=redis://127.0.0.1:6379/1
CELERY_BROKER_URL=redis://127.0.0.1:6379/2
CELERY_TASK_ALWAYS_EAGER=false
JWT_PRIVATE_KEY_FILE=${ETC}/keys/jwt_private.pem
JWT_PUBLIC_KEY_FILE=${ETC}/keys/jwt_public.pem
COOKIE_SECURE=true
FILE_ENCRYPTION_KEY=${FILE_ENCRYPTION_KEY}
AUDIT_LOG_SIGNING_KEY=${AUDIT_LOG_SIGNING_KEY}
STORAGE_ENDPOINT=http://127.0.0.1:9000
STORAGE_REGION=us-east-1
STORAGE_BUCKET=gcl-documents
STORAGE_ACCESS_KEY_ID=${STORAGE_ACCESS_KEY_ID}
STORAGE_SECRET_ACCESS_KEY=${STORAGE_SECRET_ACCESS_KEY}
STORAGE_FORCE_PATH_STYLE=true
# ClamAV demande ~1 Go de memoire : impossible sur ce serveur de 1 Go.
ANTIVIRUS_BACKEND=disabled
ALTCHA_ENABLED=true
# Connexion : 30 tentatives par minute et par adresse IP (equipes derriere une meme connexion, double authentification).
LOGIN_RATE_LIMIT_PER_MINUTE=${GCL_LOGIN_RATE_LIMIT:-30}
ALTCHA_HMAC_KEY=${ALTCHA_HMAC_KEY}
${MAIL_CONFIG}
USSD_MSISDN_HASH_KEY=${USSD_MSISDN_HASH_KEY}
USSD_CALLBACK_SECRET=${USSD_CALLBACK_SECRET}
# Pas d'agregateur USSD : le simulateur sert aux demonstrations.
USSD_SIMULATOR_ENABLED=true
# KYU — serveur de demonstration : sans agregateur SMS, le code OTP est affiche
# a l'ecran (bandeau « mode demonstration »). JAMAIS en production.
SMS_DEMO_ECHO=true
# Exemples fictifs des calculateurs TCO (« Charger l'exemple ») : serveur de demonstration seulement.
DEMO_FEATURES_ENABLED=true
# Registre de la propriete reelle (dossier v7.5, Partie F) : ferme en production tant que le reglement
# GCL-RPR-2026-01 n'est pas adopte et que l'avis juridique n'est pas rendu.
OWNERSHIP_REGISTRY_ENABLED=false
# Module Sujets (livrable du 7 novembre 2026) : ferme tant que la recette n'est pas faite (routes en 404).
SUJETS_ENABLED=false
KYU_WEBAUTHN_REQUIRED=true
# Demonstration : capteur d'empreinte du telephone ou de l'ordinateur accepte en
# plus des cles physiques (la specification exige une cle physique en production).
KYU_WEBAUTHN_CROSS_PLATFORM_ONLY=false
KYU_WEBAUTHN_RP_ID=${DOMAIN}
KYU_WEBAUTHN_ORIGIN=https://${DOMAIN}
KYU_TEST_TOOLS_ENABLED=false
KYU_PDFTOPPM_PATH=pdftoppm
SEED_ADMIN_EMAIL=admin@gcl.cd
SEED_ADMIN_PASSWORD=${SEED_ADMIN_PASSWORD}
EOF
chown root:gcl "$ETC/backend.env" && chmod 640 "$ETC/backend.env"
ln -sf "$ETC/backend.env" "$REL/backend/.env"

log "Environnement Python"
[ -x "$VENV/bin/python" ] || sudo -u gcl python3 -m venv "$VENV"
sudo -u gcl "$VENV/bin/pip" install -q --upgrade pip
sudo -u gcl "$VENV/bin/pip" install -q -r "$REL/backend/requirements.txt"

log "Base de donnees et stockage"
run() { (cd "$REL/backend" && sudo -u gcl "$VENV/bin/python" manage.py "$@"); }
run migrate --noinput -v0
run load_arbitrage_referentials
(cd "$REL/backend" && sudo -u gcl "$VENV/bin/python" - <<'PY')
import os, django
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()
from django.conf import settings
from core import storage
s3 = storage._s3()
names = [b["Name"] for b in s3.list_buckets().get("Buckets", [])]
if settings.STORAGE_BUCKET not in names:
    s3.create_bucket(Bucket=settings.STORAGE_BUCKET)
print("bucket ok :", settings.STORAGE_BUCKET)
PY
if [ "$SEED" = "--seed" ]; then
  log "Donnees de demonstration"
  run seed_demo
fi
# TDR officiels des 12 guichets (dossier v3.1, fiche B14), livres avec l'API dans backend/guichets/tdr/ :
# idempotent (un fichier deja charge n'est pas recharge). Il faut un compte ADMIN (SEED_ADMIN_EMAIL) :
# sur une installation neuve sans compte, la mise en ligne continue et la commande sera relancee.
log "TDR des guichets"
run load_guichet_tdr || echo "TDR non charges (aucun compte administrateur ?) : relancer manage.py load_guichet_tdr"
# Bibliotheque du Programme (dossier v3.1, Partie C) : note methodologique TCO et classeurs vierges,
# livres dans backend/documents/bibliotheque/ ; idempotent, sans effet tant qu'aucun ADMIN n'existe.
log "Bibliotheque des tableaux de bord"
run load_library_documents || echo "Bibliotheque non chargee : relancer manage.py load_library_documents"
# Registre des documents de reference (GCL-NT-2026-01, GCL-MAN-2026-01) : page publique /verification?ref=...
# Empreinte SHA-256 calculee sur public/telechargements/ de la version ; idempotent, un document enregistre reste fige.
log "Documents de reference verifiables"
run load_reference_documents || echo "Documents de reference non charges : relancer manage.py load_reference_documents"
# Module Sujets (livrable du 7 novembre 2026) : 464 cahiers des charges livres avec l'API (backend/sujets/data/).
# Idempotent (upsert par code, version du cahier creee seulement si son contenu change, statut jamais reecrit) ;
# publies a la creation sans notification (decision Q11), invisibles tant que SUJETS_ENABLED est faux.
# Module « Documents » (note GCL-SITE-2026-11-DOC) : 28 fiches du chargement initial au statut « projet » (politiques
# d'archivage et des donnees deposees, 26 fichiers attendus du Secretariat General). Idempotent ; sans compte actif du
# Secretariat General, les depots sont reportes au passage suivant.
log "Registre documentaire"
run charger_documents_gcl || echo "Registre documentaire non charge : relancer manage.py charger_documents_gcl"
log "Catalogue des sujets"
run load_sujets --dry-run && run load_sujets || echo "Sujets non charges : relancer manage.py load_sujets --dry-run puis load_sujets"
# Page « Appels d'offres » (note GCL-SITE-2026-11-AO) : offre GCL-AC-PIONNIERS-2026 et son PDF (backend/appels_offres/dossiers/).
# Idempotent (une publication enregistree n'est jamais reecrite) ; sans effet tant qu'aucun ADMIN n'existe.
log "Offres de la page Appels d'offres"
run load_appels_offres || echo "Offres non chargees : relancer manage.py load_appels_offres"

log "Construction du front (plusieurs minutes sur 1 processeur)"
PUB=$(awk '{printf "%s\\n", $0}' "$ETC/keys/jwt_public.pem")
cat > "$REL/.env.production.local" <<EOF
API_INTERNAL_URL=http://127.0.0.1:8000
APP_URL=https://${DOMAIN}
COOKIE_SECURE=true
JWT_PUBLIC_KEY="${PUB}"
STORAGE_PUBLIC_HOSTNAME=${DOMAIN}
ADMIN_HOSTS=${ADMIN_DOMAIN}
ADMIN_ALLOWED_IPS=${ADMIN_IPS}
EOF
chown gcl:gcl "$REL/.env.production.local" && chmod 600 "$REL/.env.production.local"
(cd "$REL" && sudo -u gcl env HOME=/opt/gcl PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 HUSKY=0 npm ci --no-audit --no-fund --loglevel=error)
(cd "$REL" && sudo -u gcl env HOME=/opt/gcl NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=1536 npm run build)
cp -r "$REL/public" "$REL/.next/standalone/public"
cp -r "$REL/.next/static" "$REL/.next/standalone/.next/static"
cp "$REL/.env.production.local" "$REL/.next/standalone/.env.production.local"
chown -R gcl:gcl "$REL/.next/standalone"

log "Services systemd"
cat > /etc/systemd/system/gcl-api.service <<EOF
[Unit]
Description=GCL API Django (Gunicorn)
After=network.target postgresql.service redis-server.service gcl-storage.service

[Service]
User=gcl
Group=gcl
WorkingDirectory=/opt/gcl/current/backend
Environment=GUNICORN_BIND=127.0.0.1:8000 GUNICORN_WORKERS=${API_WORKERS} GUNICORN_THREADS=2
ExecStart=${VENV}/bin/gunicorn config.wsgi -c /opt/gcl/current/infra/docker/gunicorn.conf.py
Restart=on-failure
MemoryMax=${API_MEM}

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/gcl-worker.service <<EOF
[Unit]
Description=GCL taches asynchrones (Celery)
After=network.target redis-server.service gcl-api.service

[Service]
User=gcl
Group=gcl
WorkingDirectory=/opt/gcl/current/backend
ExecStart=${VENV}/bin/celery -A config worker -l info --pool threads --concurrency ${WORKER_CONCURRENCY}
Restart=on-failure
MemoryMax=${WORKER_MEM}

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/gcl-beat.service <<EOF
[Unit]
Description=GCL taches planifiees (Celery beat : delais KYU, verrous, purges)
After=network.target redis-server.service gcl-api.service

[Service]
User=gcl
Group=gcl
WorkingDirectory=/opt/gcl/current/backend
ExecStart=${VENV}/bin/celery -A config beat -l info --schedule /var/lib/gcl/celerybeat-schedule
Restart=on-failure
MemoryMax=${BEAT_MEM}

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/gcl-web.service <<EOF
[Unit]
Description=GCL front Next.js
After=network.target gcl-api.service

[Service]
User=gcl
Group=gcl
WorkingDirectory=/opt/gcl/current/.next/standalone
Environment=NODE_ENV=production PORT=3000 HOSTNAME=127.0.0.1 NODE_OPTIONS=--max-old-space-size=${WEB_HEAP}
ExecStart=/usr/bin/node server.js
Restart=on-failure
MemoryMax=${WEB_MEM}

[Install]
WantedBy=multi-user.target
EOF

log "Bascule vers la version ${VERSION}"
ln -sfn "$REL" /opt/gcl/current
systemctl daemon-reload
systemctl enable gcl-api gcl-worker gcl-beat gcl-web >/dev/null
systemctl restart gcl-api gcl-worker gcl-beat gcl-web

log "Nettoyage : 3 dernieres versions conservees"
ls -1dt /opt/gcl/releases/*/ | tail -n +4 | xargs -r rm -rf

log "Version ${VERSION} en ligne"
