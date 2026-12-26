#!/usr/bin/env bash
# =============================================================================
# Deploy Corner Pub su VPS Aruba — USO LOCALE / AGENT ONLY
# NON committare e NON pushare questo file (né .aruba.env).
#
# Cosa fa:
#   1) sync di GitHub main → /opt/corner (preserva .env e uploads)
#   2) docker build dell'immagine app
#   3) riavvio app bypassando il bug docker-compose 1.29 (ContainerConfig)
#   4) verifica API pubbliche
#
# Credenziali (in ordine di priorità):
#   - env: ARUBA_SSH_PASSWORD / SSHPASS, ARUBA_SSH_USER, ARUBA_SSH_HOST, ARUBA_APP_DIR
#   - file: scripts/.aruba.env  (stessa cartella di questo script)
#
# Uso:
#   bash scripts/deploy-aruba.sh
#   bash scripts/deploy-aruba.sh --skip-sync          # solo rebuild/restart
#   bash scripts/deploy-aruba.sh --skip-build         # sync + restart su image già buildata
# =============================================================================

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/.aruba.env"

SKIP_SYNC=0
SKIP_BUILD=0
for arg in "$@"; do
  case "$arg" in
    --skip-sync) SKIP_SYNC=1 ;;
    --skip-build) SKIP_BUILD=1 ;;
    -h|--help)
      sed -n '2,25p' "$0"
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

REMOTE_SCRIPT=$(cat <<'EOS'
set -euo pipefail

APP_DIR="__APP_DIR__"
REPO_URL="__REPO_URL__"
BRANCH="__BRANCH__"
SKIP_SYNC="__SKIP_SYNC__"
SKIP_BUILD="__SKIP_BUILD__"

cd "$APP_DIR"

ensure_services() {
  # Ripristina nomi "puliti" se docker-compose li ha prefixati
  for c in $(docker ps -aq --filter name=corner_db); do
    name=$(docker inspect -f '{{.Name}}' "$c" | sed 's#^/##')
    if [[ "$name" != "corner_db_1" ]]; then
      docker rename "$c" corner_db_1 2>/dev/null || true
    fi
  done
  for c in $(docker ps -aq --filter name=corner_mail); do
    name=$(docker inspect -f '{{.Name}}' "$c" | sed 's#^/##')
    if [[ "$name" != "corner_mail_1" ]]; then
      docker rename "$c" corner_mail_1 2>/dev/null || true
    fi
  done

  docker start corner_db_1 corner_mail_1 corner_caddy_1 >/dev/null 2>&1 || true

  for i in $(seq 1 30); do
    if docker exec corner_db_1 pg_isready -U corner -d corner >/dev/null 2>&1; then
      echo "db ready"
      return 0
    fi
    sleep 2
  done
  echo "ERRORE: Postgres non pronto" >&2
  exit 2
}

sync_code() {
  echo "==> Backup .env"
  cp -a .env "/root/corner.env.bak.$(date +%Y%m%d%H%M%S)"

  echo "==> Clone ${BRANCH} da GitHub"
  rm -rf /tmp/corner-src
  git clone --depth 1 --branch "$BRANCH" "$REPO_URL" /tmp/corner-src
  echo "Clone: $(git -C /tmp/corner-src log -1 --oneline)"

  echo "==> rsync → ${APP_DIR} (preserva .env / uploads / data / logs)"
  rsync -a --delete \
    --exclude ".env" \
    --exclude ".git" \
    --exclude "uploads/" \
    --exclude "data/" \
    --exclude "logs/" \
    --exclude "target/" \
    --exclude "corner-frontend/" \
    --exclude "corner-pub-backend/" \
    --exclude "scripts/.aruba.env" \
    --exclude "scripts/deploy-aruba.sh" \
    /tmp/corner-src/ "$APP_DIR/"

  test -f "$APP_DIR/src/main/java/com/corner/pub/PubApplication.java"
  echo "Sync ok"
}

build_app() {
  echo "==> docker-compose build app"
  # docker-compose 1.29 va bene per BUILD; evita "up" (bug ContainerConfig)
  docker-compose build app
  docker image ls corner_app:latest --format '{{.ID}} {{.CreatedSince}} {{.Size}}'
}

restart_app() {
  echo "==> Restart app (docker run, bypass compose up)"
  ensure_services

  net=$(docker inspect corner_db_1 --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}')
  echo "network=$net"

  set -a
  # shellcheck disable=SC1091
  source "$APP_DIR/.env"
  set +a

  # Controllo prima di toccare il container: senza password il back office resterebbe chiuso
  if [[ -z "${ADMIN_PASSWORD:-}" || -z "${RUNCLUB_ADMIN_PASSWORD:-}" ]]; then
    echo "ERRORE: imposta ADMIN_PASSWORD e RUNCLUB_ADMIN_PASSWORD in $APP_DIR/.env" >&2
    echo "Il sito attuale non è stato toccato." >&2
    exit 2
  fi

  # Pulisci vecchi container app (anche quelli rinominati tipo HASH_corner_app_1)
  ids=$(docker ps -aq --filter name=corner_app || true)
  if [[ -n "${ids:-}" ]]; then
    docker rm -f $ids >/dev/null
  fi

  docker run -d --name corner_app_1 --restart unless-stopped \
    --network "$net" \
    --network-alias app \
    -e SPRING_DATASOURCE_URL="jdbc:postgresql://db:5432/${POSTGRES_DB:-corner}" \
    -e SPRING_DATASOURCE_USERNAME="${POSTGRES_USER:-corner}" \
    -e SPRING_DATASOURCE_PASSWORD="${POSTGRES_PASSWORD}" \
    -e APP_UPLOAD_DIR=/app/uploads \
    -e MAIL_HOST="${MAIL_HOST:-smtp.gmail.com}" \
    -e MAIL_PORT="${MAIL_PORT:-587}" \
    -e MAIL_SMTP_AUTH="${MAIL_SMTP_AUTH:-true}" \
    -e MAIL_STARTTLS="${MAIL_STARTTLS:-true}" \
    -e MAIL_USERNAME="${MAIL_USERNAME:-}" \
    -e MAIL_PASSWORD="${MAIL_PASSWORD:-}" \
    -e MAIL_FROM="${MAIL_FROM:-}" \
    -e MAIL_TO_ADMIN="${MAIL_TO_ADMIN:-}" \
    -e GOOGLE_CLIENT_ID="${GOOGLE_CLIENT_ID:-}" \
    -e ADMIN_PASSWORD="${ADMIN_PASSWORD}" \
    -e RUNCLUB_ADMIN_PASSWORD="${RUNCLUB_ADMIN_PASSWORD}" \
    -v corner_uploads:/app/uploads \
    corner_app:latest >/dev/null

  echo "container corner_app_1 avviato"
}

wait_healthy() {
  echo "==> Attendo API (via rete docker → app:8080)"
  ok=0
  for i in $(seq 1 50); do
    booking=$(docker run --rm --network corner_default curlimages/curl:8.5.0 \
      -sS -o /tmp/bs.out -w '%{http_code}' http://app:8080/api/booking-settings 2>/dev/null || echo 000)
    advent=$(docker run --rm --network corner_default curlimages/curl:8.5.0 \
      -sS -o /tmp/advent.out -w '%{http_code}' http://app:8080/api/advent/oggi 2>/dev/null || echo 000)
    echo "  tentativo $i booking=$booking advent=$advent"
    if [[ "$booking" == "200" && ( "$advent" == "204" || "$advent" == "200" ) ]]; then
      ok=1
      break
    fi
    sleep 5
  done
  if [[ "$ok" != "1" ]]; then
    echo "ERRORE: app non risponde" >&2
    docker logs --tail=120 corner_app_1 || true
    exit 2
  fi
}

verify_public() {
  echo "==> Verifica pubblica"
  curl -sS -o /dev/null -w "PUB booking:%{http_code}\n" https://cornerpubgiovinazzo.com/api/booking-settings
  curl -sS -o /dev/null -w "PUB advent:%{http_code}\n" https://cornerpubgiovinazzo.com/api/advent/oggi || true
  curl -sS -o /dev/null -w "PUB home:%{http_code}\n" https://cornerpubgiovinazzo.com/
  hits=$(curl -sS "https://cornerpubgiovinazzo.com/js/corner.js?v=4" | grep -c "api/advent" || true)
  echo "corner.js advent refs: $hits"
  docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Image}}'
  echo "OK: deploy completato."
}

if [[ "$SKIP_SYNC" != "1" ]]; then
  sync_code
else
  echo "==> skip sync"
fi

if [[ "$SKIP_BUILD" != "1" ]]; then
  build_app
else
  echo "==> skip build"
fi

restart_app
wait_healthy
verify_public
EOS
)

# Inject parameters into remote script
REMOTE_SCRIPT="${REMOTE_SCRIPT//__APP_DIR__/$APP_DIR}"
REMOTE_SCRIPT="${REMOTE_SCRIPT//__REPO_URL__/$REPO_URL}"
REMOTE_SCRIPT="${REMOTE_SCRIPT//__BRANCH__/$BRANCH}"
REMOTE_SCRIPT="${REMOTE_SCRIPT//__SKIP_SYNC__/$SKIP_SYNC}"
REMOTE_SCRIPT="${REMOTE_SCRIPT//__SKIP_BUILD__/$SKIP_BUILD}"

echo "==> Eseguo deploy remoto…"
"${SSH[@]}" bash -s <<<"$REMOTE_SCRIPT"
