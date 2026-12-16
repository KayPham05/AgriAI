#!/usr/bin/env bash
# Scheduled separately from deployment. The cleanup passfile lives only in a one-off
# container's private /tmp, never in the long-running HTTP backend that runs as tomari_runtime.
set -euo pipefail
umask 077
case "$(hostname -s)" in
    tomari-staging-vm) state="$HOME/.local/state/tomari-staging" ;;
    tomari-prod-vm) state="$HOME/.local/state/tomari-prod" ;;
    *) exit 2 ;;
esac
cd "$HOME/agrivision"
mkdir -p "$state"

exec 9>>"$state/lock"
flock -n 9 || { echo "Another operation holds the lock, skipping" >&2; exit 0; }

[[ -f docker-compose.security.local.yml && -f "$state/active.json" ]] || exit 2
# active.json pins the deployed release, so the run uses the same backend image as the HTTP service.
dc=(docker compose -p agrivision -f docker-compose.yml -f docker-compose.prod.yml
    -f docker-compose.security.local.yml -f "$state/active.json")
"${dc[@]}" run --rm --no-deps --pull never -T --entrypoint sh backend -ec '
    umask 077
    passfile=$(mktemp /tmp/tomari-XXXXXXXX)
    remove_passfile() { rm -f -- "$passfile"; }
    trap remove_passfile EXIT
    trap "exit 143" TERM
    trap "exit 130" INT
    trap "exit 129" HUP
    cat > "$passfile"
    test -s "$passfile"
    unset PGPASSWORD
    export ConnectionStrings__DefaultConnection="Host=postgres;Database=agrivision_db;Username=tomari_cleanup;Passfile=$passfile"
    dotnet AgriVision.API.dll --expire-images
' < "$HOME/.config/tomari-cleanup/pgpass"
