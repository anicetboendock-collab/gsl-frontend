#!/usr/bin/env bash
# Preparation d'un VPS unique (demonstration / recette) pour la plateforme GCL.
# Execute en root sur le serveur ; idempotent : peut etre relance sans risque.
# Les secrets sont generes UNE SEULE FOIS dans /etc/gcl et jamais regeneres
# (regenerer FILE_ENCRYPTION_KEY rendrait illisibles les pieces deja stockees).
set -euo pipefail

DOMAIN="${GCL_DOMAIN:?GCL_DOMAIN requis (ex. 143-244-171-146.sslip.io)}"
# Noms supplementaires (ex. www.generationcontenulocal.cd), rediriges en 301 vers ${DOMAIN} et couverts par le certificat.
EXTRA_DOMAINS="$(printf '%s' "${GCL_EXTRA_DOMAINS:-}" | tr ',' ' ')"
# Site derriere le mandataire de Cloudflare : l'adresse du visiteur est lue dans CF-Connecting-IP, et seulement
# quand la connexion vient d'une plage officielle de Cloudflare (sinon l'en-tete serait falsifiable).
BEHIND_CLOUDFLARE="${GCL_BEHIND_CLOUDFLARE:-}"
ETC=/etc/gcl
DATA=/var/lib/gcl

log() { printf '\n== %s\n' "$*"; }

log "Memoire d'echange (3 Go)"
# Un conteneur (LXC, OpenVZ) n'a pas le droit d'activer une memoire d'echange : l'etape est alors ignoree.
if systemd-detect-virt --container -q; then
  echo "Conteneur $(systemd-detect-virt) : memoire d'echange geree par l'hote, etape ignoree"
elif ! swapon --show | grep -q /swapfile; then
  fallocate -l 3G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  sysctl -q vm.swappiness=20 && echo 'vm.swappiness=20' > /etc/sysctl.d/90-gcl-swap.conf
fi

log "Paquets systeme"
export DEBIAN_FRONTEND=noninteractive
# Un conteneur LXC non privilegie refuse l'isolation par espace de noms utilisateur que demande l'unite Redis
# d'Ubuntu (PrivateUsers) : sans ce correctif, redis-server echoue au demarrage (status=217/USER).
if systemd-detect-virt --container -q; then
  install -d /etc/systemd/system/redis-server.service.d
  printf '[Service]\nPrivateUsers=false\n' > /etc/systemd/system/redis-server.service.d/90-gcl-conteneur.conf
  systemctl daemon-reload
fi
apt-get update -q
apt-get install -y -q postgresql postgresql-contrib redis-server nginx python3-venv python3-dev \
  build-essential libpq5 poppler-utils certbot python3-certbot-nginx curl ufw ca-certificates gnupg >/dev/null
if ! command -v node >/dev/null || ! node -v | grep -q '^v22'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y -q nodejs >/dev/null
fi

log "Compte de service et repertoires"
id gcl >/dev/null 2>&1 || useradd --system --home /opt/gcl --shell /usr/sbin/nologin gcl
install -d -o gcl -g gcl -m 750 /opt/gcl /opt/gcl/releases "$DATA" "$DATA/seaweedfs"
install -d -o root -g gcl -m 750 "$ETC" "$ETC/keys"

gen() { openssl rand -base64 32 | tr -d '\n'; }
hex() { openssl rand -hex 32; }

log "Secrets (generes une seule fois)"
if [ ! -f "$ETC/secrets.env" ]; then
  umask 077
  cat > "$ETC/secrets.env" <<EOF
DJANGO_SECRET_KEY=$(openssl rand -base64 48 | tr -d '\n/+=')
FILE_ENCRYPTION_KEY=$(gen)
AUDIT_LOG_SIGNING_KEY=$(gen)
ALTCHA_HMAC_KEY=$(hex)
USSD_MSISDN_HASH_KEY=$(gen)
USSD_CALLBACK_SECRET=$(hex)
DB_PASSWORD=$(hex)
STORAGE_ACCESS_KEY_ID=gcl$(openssl rand -hex 8)
STORAGE_SECRET_ACCESS_KEY=$(hex)
SEED_ADMIN_PASSWORD=Gcl!$(openssl rand -base64 12 | tr -d '\n/+=')#2026
EOF
  umask 022
fi
chown root:gcl "$ETC/secrets.env" && chmod 640 "$ETC/secrets.env"
if [ ! -f "$ETC/keys/jwt_private.pem" ]; then
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out "$ETC/keys/jwt_private.pem" 2>/dev/null
  openssl pkey -in "$ETC/keys/jwt_private.pem" -pubout -out "$ETC/keys/jwt_public.pem"
fi
chown root:gcl "$ETC/keys"/*.pem && chmod 640 "$ETC/keys"/*.pem
# shellcheck disable=SC1091
set -a; . "$ETC/secrets.env"; set +a

log "PostgreSQL"
sudo -u postgres psql -qtAc "SELECT 1 FROM pg_roles WHERE rolname='gcl'" | grep -q 1 \
  || sudo -u postgres psql -qc "CREATE ROLE gcl LOGIN PASSWORD '${DB_PASSWORD}'"
sudo -u postgres psql -qtAc "SELECT 1 FROM pg_database WHERE datname='gcl_platform'" | grep -q 1 \
  || sudo -u postgres createdb -O gcl gcl_platform

log "Redis (ecoute locale uniquement)"
sed -i 's/^# *bind 127.0.0.1 -::1$/bind 127.0.0.1 -::1/' /etc/redis/redis.conf
systemctl enable --now redis-server >/dev/null

log "Stockage objet S3 (SeaweedFS, local)"
if [ ! -x /usr/local/bin/weed ]; then
  curl -fsSL -o /tmp/weed.tgz https://github.com/seaweedfs/seaweedfs/releases/latest/download/linux_amd64.tar.gz
  tar -xzf /tmp/weed.tgz -C /usr/local/bin weed && rm /tmp/weed.tgz
fi
cat > "$ETC/s3.json" <<EOF
{"identities":[{"name":"gcl","credentials":[{"accessKey":"${STORAGE_ACCESS_KEY_ID}","secretKey":"${STORAGE_SECRET_ACCESS_KEY}"}],"actions":["Read","Write","List","Tagging","Admin"]}]}
EOF
chown root:gcl "$ETC/s3.json" && chmod 640 "$ETC/s3.json"
cat > /etc/systemd/system/gcl-storage.service <<EOF
[Unit]
Description=GCL stockage objet S3 (SeaweedFS)
After=network.target

[Service]
User=gcl
Group=gcl
ExecStart=/usr/local/bin/weed server -dir=${DATA}/seaweedfs -ip=127.0.0.1 -ip.bind=127.0.0.1 -master.volumeSizeLimitMB=256 -volume.max=20 -s3 -s3.port=9000 -s3.config=${ETC}/s3.json
Restart=on-failure
MemoryMax=300M

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload && systemctl enable --now gcl-storage >/dev/null

log "Pare-feu (SSH, HTTP, HTTPS uniquement)"
ufw allow OpenSSH >/dev/null && ufw allow 80/tcp >/dev/null && ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null

log "Nginx"
# Audit F4 : limites de debit et de connexions par IP au reverse proxy (en plus des limites de l'API).
# Genereuses (reseaux partages : campus, NAT des operateurs) ; les limites fines restent dans Django.
cat > /etc/nginx/conf.d/gcl-limits.conf <<'EOF'
limit_req_zone $binary_remote_addr zone=gcl_api:10m rate=20r/s;
limit_req_zone $binary_remote_addr zone=gcl_web:10m rate=30r/s;
limit_conn_zone $binary_remote_addr zone=gcl_conn:10m;
limit_req_status 429;
limit_conn_status 429;
# Aucun intermediaire (Cloudflare : masquage des adresses electroniques, Rocket Loader) ne doit reecrire les pages :
# le script injecte serait bloque par la CSP et la page ne correspondrait plus au rendu React (erreur #418).
# La duree de mise en cache fixee par l'application est conservee ; seul no-transform est ajoute.
map $upstream_http_cache_control $gcl_cache_control {
    ""      "no-transform";
    default "$upstream_http_cache_control, no-transform";
}
EOF
if [ -n "$BEHIND_CLOUDFLARE" ]; then
  {
    echo "# Adresse reelle du visiteur derriere Cloudflare (plages publiees par Cloudflare, lues a la preparation)."
    for range in $(curl -fsS https://www.cloudflare.com/ips-v4) $(curl -fsS https://www.cloudflare.com/ips-v6); do
      case "$range" in
        *[!0-9a-fA-F.:/]*) echo "plage Cloudflare invalide : $range" >&2; exit 1 ;;
      esac
      echo "set_real_ip_from ${range};"
    done
    echo "real_ip_header CF-Connecting-IP;"
  } > /etc/nginx/conf.d/gcl-cloudflare.conf.new
  grep -q set_real_ip_from /etc/nginx/conf.d/gcl-cloudflare.conf.new
  mv /etc/nginx/conf.d/gcl-cloudflare.conf.new /etc/nginx/conf.d/gcl-cloudflare.conf
else
  rm -f /etc/nginx/conf.d/gcl-cloudflare.conf
fi
# Audit F1 : isolation du back-office, active seulement si GCL_ADMIN_DOMAIN et GCL_ADMIN_ALLOWED_IPS sont fournis
# (liste separee par des virgules ou des espaces). Le site public refuse alors /admin et /api/v1/admin/.
ADMIN_DOMAIN="${GCL_ADMIN_DOMAIN:-}"
ADMIN_IPS="$(printf '%s' "${GCL_ADMIN_ALLOWED_IPS:-}" | tr ',' ' ')"
PUBLIC_ADMIN_BLOCK=""
if [ -n "$ADMIN_DOMAIN" ] && [ -n "$ADMIN_IPS" ]; then
  PUBLIC_ADMIN_BLOCK='    location ^~ /api/v1/admin/ { return 404; }
    location ^~ /admin { return 404; }'
fi
cat > /etc/nginx/sites-available/gcl <<EOF
server {
    listen 80;
    server_name ${DOMAIN};
    client_max_body_size 52m;
    # Audit F6 : redirections emises par Nginx lui-meme en chemin relatif (jamais d'adresse interne).
    absolute_redirect off;
    limit_conn gcl_conn 40;
${PUBLIC_ADMIN_BLOCK}

    location /api/ {
        limit_req zone=gcl_api burst=60 nodelay;
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host \$host;
        # Ecrase la valeur fournie par le client : pas d'usurpation d'IP (limites de debit, audit).
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_read_timeout 120s;
        proxy_hide_header Cache-Control;
        add_header Cache-Control "no-store, no-transform" always;
        add_header X-Content-Type-Options "nosniff" always;
    }

    location / {
        limit_req zone=gcl_web burst=120 nodelay;
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
        # Audit F6 : hote public pour les redirections du middleware (src/lib/public-origin.ts) ; adresse du
        # client ecrasee (isolement optionnel de /admin, ADMIN_ALLOWED_IPS : src/lib/admin-access.ts).
        proxy_set_header X-Forwarded-Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_hide_header Cache-Control;
        add_header Cache-Control \$gcl_cache_control always;
        # Filet : une Location vers le serveur Next interne est ramenee a un chemin relatif.
        proxy_redirect http://localhost:3000/ /;
        proxy_redirect http://127.0.0.1:3000/ /;
    }
}
EOF
if [ -n "$EXTRA_DOMAINS" ]; then
  cat >> /etc/nginx/sites-available/gcl <<EOF

server {
    listen 80;
    server_name ${EXTRA_DOMAINS};
    return 301 https://${DOMAIN}\$request_uri;
}
EOF
fi
ln -sf /etc/nginx/sites-available/gcl /etc/nginx/sites-enabled/gcl
if [ -n "$ADMIN_DOMAIN" ] && [ -n "$ADMIN_IPS" ]; then
  RULES=""
  # « \n » litteral : awk -v le convertit en fin de ligne.
  for ip in $ADMIN_IPS; do RULES="${RULES}    allow ${ip};\n"; done
  awk -v d="$ADMIN_DOMAIN" -v r="$RULES" '{ gsub("__ADMIN_DOMAIN__", d); if ($0 ~ /__ALLOW_RULES__/) { printf "%s", r } else print }' \
    "$(dirname "$0")/nginx-admin.conf.template" > /etc/nginx/sites-available/gcl-admin
  ln -sf /etc/nginx/sites-available/gcl-admin /etc/nginx/sites-enabled/gcl-admin
else
  rm -f /etc/nginx/sites-enabled/gcl-admin
fi
rm -f /etc/nginx/sites-enabled/default
nginx -t -q && systemctl reload nginx
# La configuration ci-dessus est reecrite a chaque deploiement : on y reinstalle
# le certificat existant (sinon le HTTPS disparait), ou on en obtient un.
CERT_NAMES="-d ${DOMAIN}"
for extra in $EXTRA_DOMAINS; do CERT_NAMES="${CERT_NAMES} -d ${extra}"; done
if [ -d "/etc/letsencrypt/live/${DOMAIN}" ] && [ -z "$EXTRA_DOMAINS" ]; then
  certbot install --nginx --cert-name "${DOMAIN}" --redirect --non-interactive >/dev/null
else
  # --expand : ajoute les noms supplementaires au certificat existant sans en creer un second.
  # shellcheck disable=SC2086
  certbot --nginx --cert-name "${DOMAIN}" ${CERT_NAMES} --expand --non-interactive --agree-tos \
    --register-unsafely-without-email --redirect >/dev/null
fi
if [ -n "$ADMIN_DOMAIN" ] && [ -n "$ADMIN_IPS" ]; then
  if [ -d "/etc/letsencrypt/live/${ADMIN_DOMAIN}" ]; then
    certbot install --nginx --cert-name "${ADMIN_DOMAIN}" --redirect --non-interactive >/dev/null
  else
    certbot --nginx -d "${ADMIN_DOMAIN}" --non-interactive --agree-tos --register-unsafely-without-email --redirect >/dev/null
  fi
fi
nginx -t -q && systemctl reload nginx

log "Preparation terminee"
