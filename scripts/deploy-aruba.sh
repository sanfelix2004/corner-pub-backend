#!/usr/bin/env bash
# =============================================================================
# Deploy manuale di Corner Pub sul VPS Aruba, da un computer con la password SSH.
# NON committare scripts/.aruba.env.
#
# Di norma non serve: il VPS pubblica da solo ogni modifica di GitHub main
# (vedi scripts/autodeploy/README.md).
#
# Cosa fa (i passi sul server sono in scripts/autodeploy/server-deploy.sh):
#   1) sync di GitHub main → /opt/corner (preserva .env e uploads)
#   2) docker build dell'immagine app
#   3) riavvio app bypassando il bug docker-compose 1.29 (ContainerConfig)
#   4) verifica API pubbliche; se l'app nuova non parte, torna alla versione precedente
#
# Credenziali (in ordine di priorità):
#   - env: ARUBA_SSH_PASSWORD / SSHPASS, ARUBA_SSH_USER, ARUBA_SSH_HOST, ARUBA_APP_DIR
#   - file: scripts/.aruba.env  (stessa cartella di questo script)
#
# Uso:
#   bash scripts/deploy-aruba.sh
#   bash scripts/deploy-aruba.sh --skip-sync          # solo rebuild/restart
#   bash scripts/deploy-aruba.sh --skip-build         # sync + restart su image già buildata
#   bash scripts/deploy-aruba.sh --install-auto       # installa/aggiorna il deploy automatico sul VPS
# =============================================================================

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/.aruba.env"

SKIP_SYNC=0
SKIP_BUILD=0
INSTALL_AUTO=0
for arg in "$@"; do
  case "$arg" in
    --skip-sync) SKIP_SYNC=1 ;;
    --skip-build) SKIP_BUILD=1 ;;
    --install-auto) INSTALL_AUTO=1 ;;
    -h|--help)
      sed -n '2,24p' "$0"
      exit 0
      ;;
    *)
      echo "Argomento sconosciuto: $arg (usa --help)" >&2
      exit 1
      ;;
  esac
done

if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  set -a
  source "$ENV_FILE"
  set +a
fi

HOST="${ARUBA_SSH_HOST:-188.213.170.194}"
USER="${ARUBA_SSH_USER:-root}"
APP_DIR="${ARUBA_APP_DIR:-/opt/corner}"
REPO_URL="${ARUBA_REPO_URL:-https://github.com/sanfelix2004/corner-pub-backend.git}"
BRANCH="${ARUBA_BRANCH:-main}"

if [[ -n "${ARUBA_SSH_PASSWORD:-}" ]]; then
  export SSHPASS="$ARUBA_SSH_PASSWORD"
fi

if [[ -z "${SSHPASS:-}" ]]; then
  echo "ERRORE: manca la password SSH." >&2
  echo "Imposta ARUBA_SSH_PASSWORD / SSHPASS oppure crea $ENV_FILE" >&2
  exit 1
fi

if ! command -v sshpass >/dev/null 2>&1; then
  echo "==> Installo sshpass…"
  sudo apt-get update -qq
  sudo apt-get install -y -qq sshpass >/dev/null
fi

SSH=(sshpass -e ssh
  -o StrictHostKeyChecking=accept-new
  -o PreferredAuthentications=password
  -o PubkeyAuthentication=no
  -o ConnectTimeout=25
  "${USER}@${HOST}"
)

echo "==> Host ${USER}@${HOST}  dir=${APP_DIR}  branch=${BRANCH}"
"${SSH[@]}" 'echo CONNECTED; hostname; test -d "'"$APP_DIR"'" && echo "app_dir_ok"'

AUTO_DIR="$ROOT/scripts/autodeploy"

if [[ "$INSTALL_AUTO" == "1" ]]; then
  echo "==> Installo il deploy automatico sul VPS"
  COPYFILE_DISABLE=1 tar -C "$AUTO_DIR" -cf - \
    server-deploy.sh check-main.sh corner-autodeploy.service corner-autodeploy.timer |
    "${SSH[@]}" 'set -e
      for cmd in git flock rsync docker docker-compose systemctl; do
        command -v "$cmd" >/dev/null || { echo "ERRORE: sul VPS manca $cmd" >&2; exit 2; }
      done
      tmp=$(mktemp -d)
      trap "rm -rf $tmp" EXIT
      tar -C "$tmp" -xf -
      install -d -m 755 /usr/local/lib/corner-autodeploy
      install -m 755 "$tmp/server-deploy.sh" "$tmp/check-main.sh" /usr/local/lib/corner-autodeploy/
      install -m 644 "$tmp/corner-autodeploy.service" "$tmp/corner-autodeploy.timer" /etc/systemd/system/
      systemctl daemon-reload
      systemctl enable corner-autodeploy.timer
      systemctl restart corner-autodeploy.timer
      systemctl list-timers corner-autodeploy.timer --no-pager'
  echo "OK: deploy automatico installato."
  exit 0
fi

echo "==> Eseguo deploy remoto…"
{
  printf 'export APP_DIR=%q REPO_URL=%q BRANCH=%q SKIP_SYNC=%q SKIP_BUILD=%q\n' \
    "$APP_DIR" "$REPO_URL" "$BRANCH" "$SKIP_SYNC" "$SKIP_BUILD"
  cat "$AUTO_DIR/server-deploy.sh"
} | "${SSH[@]}" bash -s
