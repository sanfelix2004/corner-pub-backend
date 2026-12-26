#!/usr/bin/env bash
# Passi del deploy che girano SUL VPS. Li usano sia scripts/deploy-aruba.sh (via SSH)
# sia il deploy automatico (check-main.sh).
# Esce con 3 se la versione nuova è stata avviata ma non risponde.
# Non usare "docker-compose up" o "down": con la 1.29 l'app inciampa nel bug ContainerConfig.

set -euo pipefail

APP_DIR="${APP_DIR:-/opt/corner}"
REPO_URL="${REPO_URL:-https://github.com/sanfelix2004/corner-pub-backend.git}"
BRANCH="${BRANCH:-main}"
SKIP_SYNC="${SKIP_SYNC:-0}"
SKIP_BUILD="${SKIP_BUILD:-0}"
STATE_DIR="${STATE_DIR:-/var/lib/corner-autodeploy}"
LOCK_FILE="${LOCK_FILE:-/run/lock/corner-deploy.lock}"
SRC_DIR=""
SRC_SHA=""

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
  SRC_DIR=$(mktemp -d /tmp/corner-src.XXXXXX)
  trap 'rm -rf "$SRC_DIR"' EXIT
  git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$SRC_DIR"
  SRC_SHA=$(git -C "$SRC_DIR" rev-parse HEAD)
  echo "Clone: $(git -C "$SRC_DIR" log -1 --oneline)"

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
    "$SRC_DIR/" "$APP_DIR/"

  test -f "$APP_DIR/src/main/java/com/corner/pub/PubApplication.java"
  echo "Sync ok"
}

build_app() {
  echo "==> docker-compose build app"
  # docker-compose 1.29 va bene per BUILD; evita "up" (bug ContainerConfig)
  docker-compose build app
  docker image ls corner_app:latest --format '{{.ID}} {{.CreatedSince}} {{.Size}}'
}

prepare_restart() {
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

  # Immagine in uso adesso: serve per tornare indietro se quella nuova non parte
  PREVIOUS_IMAGE=$(docker inspect -f '{{.Image}}' corner_app_1 2>/dev/null || true)
  if [[ -n "$PREVIOUS_IMAGE" ]]; then
    docker tag "$PREVIOUS_IMAGE" corner_app:previous
  fi
}

start_app() {
  local image="$1"
  echo "==> Avvio app da $image (docker run, bypass compose up)"

  # Pulisci vecchi container app (anche quelli rinominati tipo HASH_corner_app_1)
  ids=$(docker ps -aq --filter name=corner_app || true)
  if [[ -n "${ids:-}" ]]; then
    docker rm -f $ids >/dev/null || return 1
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
    "$image" >/dev/null || return 1

  echo "container corner_app_1 avviato"
}

wait_healthy() {
  echo "==> Attendo API (via rete docker → app:8080)"
  ok=0
  for i in $(seq 1 50); do
    booking=$(docker run --rm --network "$net" curlimages/curl:8.5.0 \
      -sS -o /tmp/bs.out -w '%{http_code}' http://app:8080/api/booking-settings 2>/dev/null || echo 000)
    advent=$(docker run --rm --network "$net" curlimages/curl:8.5.0 \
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
    return 1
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
}

main() {
  # Un deploy alla volta, manuale o automatico
  exec 9>"$LOCK_FILE"
  if ! flock -w 1800 9; then
    echo "ERRORE: un altro deploy è ancora in corso" >&2
    exit 2
  fi

  cd "$APP_DIR"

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

  prepare_restart

  if ! { start_app corner_app:latest && wait_healthy; }; then
    if [[ -z "$PREVIOUS_IMAGE" ]]; then
      echo "ERRORE: deploy fallito e nessuna versione precedente da ripristinare" >&2
      exit 2
    fi
    echo "==> La versione nuova non parte: ripristino la precedente" >&2
    docker tag corner_app:previous corner_app:latest
    if start_app corner_app:previous && wait_healthy; then
      echo "ERRORE: deploy fallito, sito tornato alla versione precedente." >&2
    else
      echo "ERRORE: deploy fallito e anche la versione precedente non risponde." >&2
    fi
    exit 3
  fi

  if [[ -n "$SRC_SHA" && "$SKIP_BUILD" != "1" ]]; then
    mkdir -p "$STATE_DIR"
    echo "$SRC_SHA" > "$STATE_DIR/deployed-sha"
  fi

  verify_public || echo "ATTENZIONE: verifica pubblica non riuscita" >&2
  # Ogni build lascia un'immagine orfana: tolgo solo quelle vecchie di una settimana
  docker image prune -f --filter until=168h >/dev/null || true
  echo "OK: deploy completato."
}

main
