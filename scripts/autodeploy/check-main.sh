#!/usr/bin/env bash
# Lanciato ogni minuto da corner-autodeploy.timer sul VPS:
# se GitHub main è cambiato rispetto all'ultimo deploy riuscito, pubblica.

set -euo pipefail

export REPO_URL="${REPO_URL:-https://github.com/sanfelix2004/corner-pub-backend.git}"
export BRANCH="${BRANCH:-main}"
export STATE_DIR="${STATE_DIR:-/var/lib/corner-autodeploy}"
MAX_ATTEMPTS=3

mkdir -p "$STATE_DIR"

remote=$(timeout 30 git ls-remote "$REPO_URL" "refs/heads/$BRANCH" | cut -f1)
if [[ -z "$remote" ]]; then
  echo "ERRORE: non riesco a leggere $BRANCH da GitHub" >&2
  exit 1
fi

deployed=$(cat "$STATE_DIR/deployed-sha" 2>/dev/null || true)
if [[ "$remote" == "$deployed" ]]; then
  exit 0
fi

# Build o rete fallite: fino a 3 tentativi. App che non parte: uno solo, perché ogni
# prova ferma il sito. Poi si aspetta il commit successivo.
failed_sha=""
attempts=0
if [[ -f "$STATE_DIR/attempts" ]]; then
  read -r failed_sha attempts < "$STATE_DIR/attempts" || true
fi
if [[ "$failed_sha" != "$remote" ]]; then
  attempts=0
fi
if (( attempts >= MAX_ATTEMPTS )); then
  exit 0
fi
attempts=$((attempts + 1))
echo "$remote $attempts" > "$STATE_DIR/attempts"

echo "==> Nuovo $BRANCH: ${remote:0:7} (tentativo $attempts di $MAX_ATTEMPTS)"
status=0
"$(dirname "${BASH_SOURCE[0]}")/server-deploy.sh" || status=$?
if [[ "$status" == "3" ]]; then
  echo "$remote $MAX_ATTEMPTS" > "$STATE_DIR/attempts"
fi
if [[ "$status" != "0" ]]; then
  exit "$status"
fi
rm -f "$STATE_DIR/attempts"
