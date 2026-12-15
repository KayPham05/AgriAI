#!/usr/bin/env bash
# Cron helper: logs to syslog only when a Compose service container restarts abnormally.
set -euo pipefail
umask 077

PROJECT="${TOMARI_COMPOSE_PROJECT:-agrivision}"
STATE_DIR="${TOMARI_RESTART_STATE_DIR:-$HOME/.local/state/tomari-staging/restarts}"
mkdir -p "$STATE_DIR"

exec 9>"$STATE_DIR/.lock"
flock -n 9 || exit 0

raw_ids="$(
  timeout 50 docker ps -a -q \
    --filter "label=com.docker.compose.project=$PROJECT" \
    --filter "label=com.docker.compose.oneoff=False"
)"
[[ -n "$raw_ids" ]] || exit 0
mapfile -t ids <<< "$raw_ids"

rows="$(timeout 50 docker inspect --format '{{index .Config.Labels "com.docker.compose.service"}} {{.Id}} {{.RestartCount}}' "${ids[@]}")"

while read -r service cid count; do
  [[ "$service" =~ ^[A-Za-z0-9][A-Za-z0-9_.-]*$ ]] || continue
  [[ "$count" =~ ^[0-9]+$ ]] || continue

  state_file="$STATE_DIR/$service"
  if [[ -f "$state_file" ]]; then
    read -r prev_cid prev_count < "$state_file" || { prev_cid=""; prev_count=0; }
    [[ "$prev_count" =~ ^[0-9]+$ ]] || prev_count=0
    if [[ "$cid" == "$prev_cid" && "$count" -gt "$prev_count" ]]; then
      logger -t tomari-restart "$service restarts=$count"
    elif [[ "$cid" != "$prev_cid" && "$count" -gt 0 ]]; then
      logger -t tomari-restart "$service restarts=$count"
    fi
  fi

  tmp="$state_file.tmp.$$"
  printf '%s %s\n' "$cid" "$count" > "$tmp"
  mv -f "$tmp" "$state_file"
done <<< "$rows"
