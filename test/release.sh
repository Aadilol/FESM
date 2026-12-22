#!/usr/bin/env bash
# Exercise the release controller without a Docker daemon or network.
set -euo pipefail
script=$PWD/scripts/release.sh
export HOME
HOME=$(mktemp -d)
scratch=$HOME
trap '[[ -n "$scratch" && "$scratch" == */tmp.* ]] && rm -rf -- "$scratch"' EXIT
export LOG="$HOME/commands"
flock() { return 0; }
sleep() { return 0; }
docker() {
  echo "$FESM_ENV $*" >> "$LOG"
  case "$*" in
    *"backup-cli.ts save") [[ "$PWD" != */release.badbackup ]];;
    *"node scripts/smoke.mjs") [[ "$*" != *release.failed* ]];;
    *) return 0 ;;
  esac
}
curl() {
  if [[ "$FESM_ENV" == staging && "$PWD" != */release.exposed ]]; then echo 401; else echo 200; fi
}
export -f docker flock curl sleep
deploy() {
  local root="$HOME/fesm/$1"
  mkdir -p "$root/release.$2"
  (cd "$root/release.$2" && bash "$script" "$1" 1234567890123456789012345678901234567890)
}
stage="$HOME/fesm/staging"
prod="$HOME/fesm/production"
mkdir -p "$stage" "$prod"
echo FESM_DOMAIN=test.example > "$stage/host.env"
echo FESM_DOMAIN=live.example > "$prod/host.env"
if deploy staging missing; then exit 1; fi
echo "FESM_STAGE_HASH='\$2a\$12\$test'" >> "$stage/host.env"
if deploy staging exposed; then exit 1; fi
grep -q 'release.exposed/compose.yaml stop' "$LOG"
deploy staging good
deploy production first
if deploy production badbackup; then exit 1; fi
if grep -q 'release.badbackup/compose.yaml up' "$LOG"; then exit 1; fi
if deploy production failed; then exit 1; fi
[[ $(cat "$prod/current") == "$prod/release.first" ]]
[[ $(grep -c 'release.first/compose.yaml up' "$LOG") == 2 ]]
grep -q 'staging compose --project-name fesm-staging ' "$LOG"
grep -q 'production compose --project-name fesm ' "$LOG"
deploy production next
[[ $(cat "$stage/current") == "$stage/release.good" ]]
[[ $(cat "$prod/current") == "$prod/release.next" ]]
echo "Deployment simulation passed"
