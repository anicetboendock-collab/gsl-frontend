#!/usr/bin/env bash
# =============================================================================
# SUPPLY-03 : scan de secrets. Utilise gitleaks s'il est installe (recommande,
# voir .github/workflows/ci.yml qui l'installe automatiquement en CI) ; a
# defaut, applique un filet de securite plus simple base sur des motifs
# regex courants, pour ne jamais laisser un commit local completement non
# verifie meme sans outillage installe.
#
# Usage : ./scripts/scan-secrets.sh [--staged]
#   --staged : ne verifie que les fichiers actuellement indexes (pre-commit)
# =============================================================================
set -euo pipefail

MODE="${1:-}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

if command -v gitleaks >/dev/null 2>&1; then
  echo "Analyse avec gitleaks..."
  if [ "$MODE" = "--staged" ]; then
    exec gitleaks protect --staged --redact --verbose
  else
    exec gitleaks detect --redact --verbose
  fi
fi

echo "gitleaks non installe - repli sur un scan par motifs (moins complet)."
echo "Installation recommandee : https://github.com/gitleaks/gitleaks"

if [ "$MODE" = "--staged" ]; then
  FILES="$(git diff --cached --name-only --diff-filter=ACM)"
else
  FILES="$(git ls-files)"
fi

PATTERN='(AKIA[0-9A-Z]{16}|-----BEGIN[ A-Z]*PRIVATE KEY-----|(secret|password|token|api[_-]?key)["'\''\s:=]{1,5}["'\''][A-Za-z0-9+/=_-]{20,}["'\''])'

FOUND=0
while IFS= read -r file; do
  [ -z "$file" ] && continue
  [ -f "$file" ] || continue
  case "$file" in
    *.lock|*package-lock.json|*.png|*.jpg|*.jpeg|*.ico|*.woff*|scripts/scan-secrets.sh) continue ;;
  esac
  if grep -EIn "$PATTERN" "$file" >/tmp/gcl-secret-hits-$$ 2>/dev/null; then
    echo "!! Motif suspect dans $file :"
    sed 's/^/     /' /tmp/gcl-secret-hits-$$
    FOUND=1
  fi
  rm -f /tmp/gcl-secret-hits-$$
done <<< "$FILES"

if [ "$FOUND" -eq 1 ]; then
  echo ""
  echo "Scan de secrets : des motifs suspects ont ete trouves. Verifiez avant de committer."
  exit 1
fi

echo "Scan de secrets : aucun motif suspect detecte."
