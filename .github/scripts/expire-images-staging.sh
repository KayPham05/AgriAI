#!/usr/bin/env bash
# Scheduled separately from staging deployment. Uses the runtime database account.
set -euo pipefail
umask 077
[[ $(hostname -s) == tomari-staging-vm ]] || exit 2
cd "$HOME/agrivision"
state="$HOME/.local/state/tomari-staging"
mkdir -p "$state"

exec 9>>"$state/lock"
flock -n 9 || { echo "Another staging operation holds the lock, skipping" >&2; exit 0; }

dc=(docker compose -p agrivision -f docker-compose.yml -f docker-compose.prod.yml)
[[ -f docker-compose.security.local.yml ]] || exit 2
dc+=(-f docker-compose.security.local.yml)
# Exec uses the already deployed and healthy backend image, including an auto-deployed image.
exec "${dc[@]}" exec -T backend dotnet AgriVision.API.dll --expire-images
