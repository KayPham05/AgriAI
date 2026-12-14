#!/usr/bin/env bash
# Staging only. stdout is a single JSON receipt for staging.py.
set -euo pipefail
umask 077
kind=${1:-manual}
revision=${2:-local}
case "$kind" in
  daily|manual|pre-migration|pre-deploy) ;;
  *) echo "Invalid backup type" >&2; exit 2 ;;
esac
[[ "$revision" == local || "$revision" =~ ^[a-f0-9]{40}$ ]] || exit 2
[[ $(hostname -s) == tomari-staging-vm ]] || exit 2
cd "$HOME/agrivision"
config="$HOME/.config/tomari-backup"
state="$HOME/.local/state/tomari-staging"
mkdir -p "$state"
work=$(mktemp -d "$state/dump.XXXXXXXX")
trap 'rm -f -- "$work/db.dump" "$work/db.dump.age"; rmdir -- "$work"' EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
trap 'exit 129' HUP

dc=(docker compose -p agrivision -f docker-compose.yml -f docker-compose.prod.yml)
if [[ -f docker-compose.security.local.yml ]]; then
  dc+=(-f docker-compose.security.local.yml)
fi
pg=("${dc[@]}" exec -T postgres)
archive="$work/db.dump"
: > "$archive"
chmod 600 "$archive"
"${pg[@]}" sh -ec '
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
    export PGPASSFILE="$passfile" PGREQUIREAUTH=scram-sha-256
    pg_dump -w -h postgres -U tomari_backup -d agrivision_db -Fc
' < "$config/pgpass" > "$archive"
[[ $(head -c 5 "$archive") == PGDMP ]] || { echo "Invalid PostgreSQL archive" >&2; exit 1; }
"${pg[@]}" pg_restore --list < "$archive" > /dev/null
age -R "$config/public-key.txt" -o "$archive.age" "$archive"
rm -f -- "$archive"

object="$kind/$revision-$(date -u +%Y%m%dT%H%M%SZ)-${work##*.}.dump.age"
remote="r2-staging:agrivision-backups-staging/$object"
storage=(rclone --config "$config/rclone.conf" --s3-no-check-bucket)
checksum=$(sha256sum < "$archive.age")
"${storage[@]}" copyto --immutable "$archive.age" "$remote" >&2
readback=$("${storage[@]}" cat "$remote" | sha256sum)
[[ "$checksum" == "$readback" ]] || { echo "R2 checksum mismatch" >&2; exit 1; }
printf '{"object":"%s","sha256":"%s"}\n' "$object" "${checksum%% *}"
