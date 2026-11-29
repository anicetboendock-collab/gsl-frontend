#!/usr/bin/env bash
# Deploiement sur un serveur ou l'on se connecte avec un compte ordinaire (cle SSH) qui a les droits sudo,
# sans acces root direct (serveur de production du 18 novembre 2026 : jlucas@192.162.71.153).
#
#   ssh-add ~/.ssh/gcl_vps2_ed25519          # une fois par session : la phrase de la cle est demandee
#   GCL_SUDO_PASSWORD='<mot de passe sudo>' infra/vps-mono/deploy-sudo.sh jlucas@192.162.71.153 [--seed]
#
# Meme principe que deploy.sh : envoi de la version commitee (git archive), aucun rsync, donnees du serveur
# (base, stockage objet, cles) jamais touchees. provision.sh puis release.sh sont lances detaches du terminal
# (une coupure SSH n'interrompt pas la mise en ligne) ; le journal est /root/gcl-deploiement-<version>.log.
# Dimensionnement : GCL_API_WORKERS, GCL_API_MEM, GCL_WORKER_CONCURRENCY, GCL_WORKER_MEM, GCL_WEB_HEAP,
# GCL_WEB_MEM (valeurs du serveur de 16 Go par defaut ci-dessous). Domaine : GCL_DOMAIN, GCL_EXTRA_DOMAINS (redirigés
# vers GCL_DOMAIN), GCL_BEHIND_CLOUDFLARE=1 quand le site passe par le mandataire de Cloudflare.
set -euo pipefail

TARGET="${1:?compte@adresse requis (ex. jlucas@192.162.71.153)}"
SEED="${2:-}"
: "${GCL_SUDO_PASSWORD:?exporter GCL_SUDO_PASSWORD (mot de passe sudo du compte)}"
IP="${TARGET#*@}"
DOMAIN="${GCL_DOMAIN:-${IP//./-}.sslip.io}"
ROOT="$(git rev-parse --show-toplevel)"
SHA="$(git -C "$ROOT" rev-parse --short HEAD)"
ARCHIVE="/tmp/gcl-${SHA}.tar"
SSH=(ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 "$TARGET")
SCP=(scp -o StrictHostKeyChecking=accept-new)

cd "$ROOT"
git archive -o "$ARCHIVE" HEAD -- backend src public scripts tests infra/docker/gunicorn.conf.py \
  package.json package-lock.json next.config.ts tsconfig.json tailwind.config.ts postcss.config.js \
  eslint.config.mjs playwright.config.ts playwright.visual.config.ts
"${SCP[@]}" "$ARCHIVE" infra/vps-mono/provision.sh infra/vps-mono/release.sh infra/vps-mono/nginx-admin.conf.template \
  "${TARGET}:/tmp/"

RUNNER="/tmp/gcl-deploiement-${SHA}.sh"
"${SSH[@]}" "cat > ${RUNNER}" <<EOF
#!/usr/bin/env bash
set -euo pipefail
export GCL_DOMAIN='${DOMAIN}' GCL_ADMIN_DOMAIN='${GCL_ADMIN_DOMAIN:-}' GCL_ADMIN_ALLOWED_IPS='${GCL_ADMIN_ALLOWED_IPS:-}'
export GCL_EXTRA_DOMAINS='${GCL_EXTRA_DOMAINS:-}' GCL_BEHIND_CLOUDFLARE='${GCL_BEHIND_CLOUDFLARE:-}'
export GCL_API_WORKERS='${GCL_API_WORKERS:-6}' GCL_API_MEM='${GCL_API_MEM:-3G}'
export GCL_WORKER_CONCURRENCY='${GCL_WORKER_CONCURRENCY:-4}' GCL_WORKER_MEM='${GCL_WORKER_MEM:-1G}'
export GCL_WEB_HEAP='${GCL_WEB_HEAP:-1024}' GCL_WEB_MEM='${GCL_WEB_MEM:-1536M}'
bash /tmp/provision.sh
bash /tmp/release.sh ${ARCHIVE} ${SEED}
echo "DEPLOIEMENT TERMINE"
EOF
printf '%s\n' "$GCL_SUDO_PASSWORD" | "${SSH[@]}" \
  "sudo -S -p '' bash -c 'nohup setsid bash ${RUNNER} > /root/gcl-deploiement-${SHA}.log 2>&1 < /dev/null &'"
echo "Deploiement lance sur ${TARGET} (version ${SHA}) : https://${DOMAIN}"
echo "Suivi : ssh ${TARGET} 'sudo tail -f /root/gcl-deploiement-${SHA}.log'"
