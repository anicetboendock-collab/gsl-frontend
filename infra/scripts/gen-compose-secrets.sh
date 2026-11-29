#!/usr/bin/env bash
# =============================================================================
# Genere les secrets de la pile compose (infra/docker/compose.yml) pour un
# lancement MANUEL sur un poste de developpement. Sur les serveurs, c'est
# Ansible (role compose_stack) qui les depose depuis le coffre.
#
#   infra/scripts/gen-compose-secrets.sh infra/docker/secrets
#
# Ne remplace jamais un fichier existant (supprimer d'abord pour regenerer).
# Changer FILE_ENCRYPTION_KEY rend illisibles les pieces deja chiffrees.
# =============================================================================
set -euo pipefail

DIR="${1:?Usage: gen-compose-secrets.sh <repertoire des secrets>}"
mkdir -p "$DIR"
chmod 700 "$DIR"

write() {
  local name="$1" value="$2"
  if [ -e "$DIR/$name" ]; then
    echo "  = $name (existant, conserve)"
    return
  fi
  printf '%s' "$value" > "$DIR/$name"
  chmod 0444 "$DIR/$name"
  echo "  + $name"
}

rand() { openssl rand -base64 48 | tr -d '\n=+/' | cut -c1-"${1:-48}"; }

pg_password="$(rand 32)"
if [ -e "$DIR/postgres_password.txt" ]; then
  pg_password="$(cat "$DIR/postgres_password.txt")"
fi

write django_secret_key.txt "$(rand 64)"
write postgres_password.txt "$pg_password"
write database_url.txt "postgres://gcl_app:${pg_password}@postgres:5432/gcl"
write file_encryption_key.txt "$(openssl rand -base64 32)"
write audit_log_signing_key.txt "$(openssl rand -base64 32)"
write altcha_hmac_key.txt "$(rand 48)"
write ussd_msisdn_hash_key.txt "$(rand 48)"
write ussd_callback_secret.txt "$(rand 48)"
write storage_access_key_id.txt "gcl-local"
write storage_secret_access_key.txt "$(rand 32)"
write smtp_password.txt ""

if [ ! -e "$DIR/jwt_private.pem" ]; then
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out "$DIR/jwt_private.pem" 2>/dev/null
  openssl pkey -in "$DIR/jwt_private.pem" -pubout -out "$DIR/jwt_public.pem"
  chmod 0444 "$DIR/jwt_private.pem" "$DIR/jwt_public.pem"
  echo "  + jwt_private.pem / jwt_public.pem (RSA 3072)"
fi

CERTS="$(dirname "$DIR")/certs"
if [ ! -e "$CERTS/fullchain.pem" ]; then
  mkdir -p "$CERTS"
  openssl req -x509 -nodes -newkey rsa:2048 -days 365 -subj "/CN=localhost" \
    -keyout "$CERTS/privkey.pem" -out "$CERTS/fullchain.pem" 2>/dev/null
  echo "  + certificat auto-signe dans $CERTS"
fi
echo "Termine. Ne jamais commiter $DIR (exclu par infra/.gitignore)."
