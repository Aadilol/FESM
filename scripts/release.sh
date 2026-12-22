#!/usr/bin/env bash
# Runs on the deployment host from a fresh release directory.
set -euo pipefail
umask 077
target=$1
revision=$2
case "$target" in
  staging) project=fesm-staging ;;
  production) project=fesm ;;
  *) exit 2 ;;
esac
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
root="$HOME/fesm/$target"
config="$root/host.env"
[[ -f "$config" && "$PWD" == "$root"/release.* ]]
exec 9>"$root/deploy.lock"
flock -n 9
export FESM_ENV="$target"
if [[ "$target" == staging ]]; then
  grep -q "^FESM_STAGE_HASH='\\\$2[aby]\\\$" "$config" || { echo "Staging requires a bcrypt hash"; exit 1; }
fi
domain=$(sed -n 's/^FESM_DOMAIN=//p' "$config")
[[ "$domain" =~ ^[a-z0-9][a-z0-9.-]+$ ]]
export FESM_DOMAIN="$domain"
if [[ ! -f "$root/current" ]]; then
  existing=$(docker ps -aq --filter "label=com.docker.compose.project=$project")
  if [[ -n "$existing" ]]; then
    echo "Unmanaged Compose project found. Back up and migrate it before deploying." >&2
    exit 1
  fi
fi
compose() {
  local dir=$1
  shift
  FESM_IMAGE="fesm:$(cat "$dir/revision")" docker compose --project-name "$project" \
    --env-file "$config" -f "$dir/compose.yaml" "$@"
}
activate() {
  local dir=$1 code expected=200
  compose "$dir" up -d --no-build --pull never --wait --wait-timeout 600 || return 1
  compose "$dir" exec -T app node scripts/smoke.mjs || return 1
  compose "$dir" exec -T collector node server/collector-status.ts || return 1
  [[ "$target" != staging ]] || expected=401
  for attempt in {1..24}; do
    code=$(curl -s --max-time 5 --resolve "$domain:443:127.0.0.1" -o /dev/null -w '%{http_code}' "https://$domain/healthz") || code=0
    if [[ "$code" == "$expected" ]]; then return 0; fi
    sleep 5
  done
  echo "HTTPS check failed ($code)"
  return 1
}
printf '%s\n' "$revision" > revision
compose "$PWD" config --quiet
docker load -i image.tar.gz
docker image inspect "fesm:$revision" >/dev/null
rm -f image.tar.gz
docker pull caddy:2-alpine
compose "$PWD" run --rm --no-deps proxy caddy validate --config /etc/caddy/Caddyfile
previous=''
if [[ -f "$root/current" ]]; then
  previous=$(cat "$root/current")
  [[ "$previous" == "$root"/release.* && -d "$previous" ]]
  compose "$previous" exec -T backup node server/backup-cli.ts save
  compose "$previous" exec -T backup node server/backup-cli.ts verify
fi
if activate "$PWD"; then
  printf '%s\n' "$PWD" > "$root/next"
  mv -Tf "$root/next" "$root/current"
  echo "Released $revision on $target"
else
  echo "Release failed" >&2
  if [[ -n "$previous" ]]; then
    echo "Restoring previous release" >&2
    activate "$previous" || { echo "Rollback failed, check services immediately" >&2; exit 2; }
  else
    compose "$PWD" stop
  fi
  exit 1
fi
