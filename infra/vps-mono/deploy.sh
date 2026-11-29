#!/usr/bin/env bash
# Deploiement de la plateforme GCL sur un VPS unique, depuis le poste de travail.
#
#   SSHPASS='<mot de passe root>' infra/vps-mono/deploy.sh <ip> [--seed]
#
# Envoie la version commitee (git archive : rien de non versionne, aucun .env),
# prepare le serveur (idempotent) puis met la version en ligne.
# Aucune synchronisation de fichiers (rsync) : les donnees du serveur
# (base, stockage objet, cles) ne sont jamais touchees par l'envoi.
set -euo pipefail

IP="${1:?adresse IP requise}"
SEED="${2:-}"
: "${SSHPASS:?exporter SSHPASS (mot de passe root du serveur)}"
DOMAIN="${GCL_DOMAIN:-${IP//./-}.sslip.io}"
ROOT="$(git rev-parse --show-toplevel)"
SSH=(sshpass -e ssh -o StrictHostKeyChecking=accept-new -o PubkeyAuthentication=no "root@${IP}")
SCP=(sshpass -e scp -o StrictHostKeyChecking=accept-new -o PubkeyAuthentication=no)
ARCHIVE="/tmp/gcl-$(git -C "$ROOT" rev-parse --short HEAD).tar"

cd "$ROOT"
git archive -o "$ARCHIVE" HEAD -- backend src public scripts tests infra/docker/gunicorn.conf.py \
  package.json package-lock.json next.config.ts tsconfig.json tailwind.config.ts postcss.config.js \
  eslint.config.mjs playwright.config.ts playwright.visual.config.ts

"${SCP[@]}" "$ARCHIVE" infra/vps-mono/provision.sh infra/vps-mono/release.sh infra/vps-mono/nginx-admin.conf.template "root@${IP}:/tmp/"
# Isolation du back-office (audit F1) : inactive tant que GCL_ADMIN_DOMAIN et GCL_ADMIN_ALLOWED_IPS sont vides.
ADMIN_ENV="GCL_ADMIN_DOMAIN='${GCL_ADMIN_DOMAIN:-}' GCL_ADMIN_ALLOWED_IPS='${GCL_ADMIN_ALLOWED_IPS:-}'"
"${SSH[@]}" "GCL_DOMAIN=${DOMAIN} ${ADMIN_ENV} bash /tmp/provision.sh"
"${SSH[@]}" "GCL_DOMAIN=${DOMAIN} ${ADMIN_ENV} bash /tmp/release.sh /tmp/$(basename "$ARCHIVE") ${SEED}"
echo "Deploye : https://${DOMAIN}"
