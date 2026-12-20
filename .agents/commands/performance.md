# Performance testing with k6 (AGRI-221, AGRI-222)

Copy one complete block into the indicated terminal. The Windows blocks work offline.
Both the Staging run and the direct export example send traffic.

## Windows PowerShell · Open the E.6 report offline

Run from anywhere on the local machine. If your checkout is elsewhere, start
PowerShell at its repository root. The HTML includes its charts and dashboard images.

~~~powershell
& {
    $root = 'E:\AgriAI'
    if (Test-Path 'docs/reports/AGRI-221/e6') { $root = (Get-Location).Path }
    $report = Join-Path $root 'docs/reports/AGRI-221/e6/report.html'
    if (!(Test-Path -LiteralPath $report -PathType Leaf)) { throw 'Open the AGRI-221 checkout containing report.html.' }
    Start-Process -FilePath $report
}
~~~

## Windows PowerShell · Build and open a table from the E.6 CSV offline

The generated table goes to a new file under `tmp/agri221`. The saved report is unchanged.

~~~powershell
& {
    $ErrorActionPreference = 'Stop'
    $root = 'E:\AgriAI'
    if (Test-Path 'docs/reports/AGRI-221/e6') { $root = (Get-Location).Path }
    $csv = Join-Path $root 'docs/reports/AGRI-221/e6/stages.csv'
    $rows = Import-Csv -LiteralPath $csv
    $dir = New-Item -ItemType Directory -Force -Path (Join-Path $root 'tmp/agri221')
    $table = Join-Path $dir.FullName "e6-table-$(Get-Date -Format yyyyMMdd-HHmmssfff).html"
    $rows | Select-Object stage,vu,predict,http_201,success_pct,http_429,http_5xx,timeouts,success_p50_ms,success_p95_ms,success_per_min,get_p95_ms |
        ConvertTo-Html -Title 'AGRI-221 E.6' -Head '<meta charset="utf-8">' |
        Set-Content -LiteralPath $table -Encoding UTF8
    Start-Process -FilePath $table
}
~~~

## Linux VM · Bash · Inspect the scenario offline

Use the approved Singapore **load generator**, not the Staging application VM.
Start in the directory containing `tools/` and `ai/` with the original script and
fixture. Provide k6 v2.4.0 as `./k6` or on PATH. Expect 1 → 2 → 3 → 4 → 1 VU,
180 seconds per step and 19 thresholds. No credentials are needed for inspection.

~~~bash
(
  set -eu
  bin=./k6
  [[ -x "$bin" ]] || bin=$(command -v k6) || { echo 'Missing k6' >&2; exit 1; }
  env -i HOME="$HOME" PATH="$PATH" K6_NO_USAGE_REPORT=true "$bin" inspect tools/perf/staging_load_test.js
)
~~~

## Linux VM · Bash · Run the live 15-minute Staging test once

**Live traffic and data writes.** On the approved Singapore load generator, start in the directory containing
`tools/` and `ai/` with the script, fixture and k6 v2.4.0 (`./k6` or on PATH).
Run only after approval and [Staging preflight](../../docs/plans/AGRI-221-staging-performance-test-plan.md).
Confirm the four dedicated accounts are empty and monitoring is active.
Stop with Ctrl+C on OOM or restart.

Paste the entire block into an interactive, private Bash terminal. Enter the
Staging Access client ID, client secret and shared test password **only at the
hidden prompts**. Press Enter after each. The block builds `TEST_ACCOUNTS` for
`agri221-vu1@example.com` through `agri221-vu4@example.com`. The script uses commas
between accounts, so the password cannot contain a comma. Never put credentials
in commands, shell history, screenshots or Git. Use a dedicated VM because
process environments can be read by privileged users.

~~~bash
(
  set +x
  set -eu
  [[ -t 0 ]] || { echo "Use an interactive Bash terminal" >&2; exit 1; }
  umask 077
  bin=./k6
  [[ -x "$bin" ]] || bin=$(command -v k6) || { echo 'Missing k6' >&2; exit 1; }
  env -i HOME="$HOME" PATH="$PATH" K6_NO_USAGE_REPORT=true "$bin" inspect tools/perf/staging_load_test.js
  env -i HOME="$HOME" PATH="$PATH" bash --noprofile --norc -c '
set -eu
for key in CF_ACCESS_CLIENT_ID CF_ACCESS_CLIENT_SECRET password; do
  IFS= read -rs -p "$key: " "$key"
  printf "\n"
  [[ -n "${!key}" ]] || { echo "Empty credential" >&2; exit 1; }
done
[[ "$password" != *,* ]] || { echo "Comma in password" >&2; exit 1; }
TEST_ACCOUNTS=
for i in 1 2 3 4; do
  TEST_ACCOUNTS+="${TEST_ACCOUNTS:+,}agri221-vu$i@example.com:$password"
done
unset password
IFS= read -r -p "Type RUN to start the 15-minute Staging test: " answer
[[ "$answer" == RUN ]] || { echo "Cancelled"; exit 1; }
mkdir -p tmp/agri221
dir=$(mktemp -d "$PWD/tmp/agri221/run-XXXXXXXX")
echo "Dashboard: $dir/dashboard.html"
export CF_ACCESS_CLIENT_ID CF_ACCESS_CLIENT_SECRET TEST_ACCOUNTS
export BASE_URL=https://staging.tomari.id.vn K6_NO_USAGE_REPORT=true
export K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_PORT=-1 K6_WEB_DASHBOARD_EXPORT="$dir/dashboard.html"
exec "$1" run tools/perf/staging_load_test.js
' bash "$bin"
)
~~~

The credentials leave scope when the child shell exits. Port `-1` disables the
dashboard listener. Save the exported HTML privately before deleting the VM.
Check 201, 429, 5xx, timeouts and recovery separately even on exit 0. Follow the
[cleanup plan](../../docs/plans/AGRI-221-staging-performance-test-plan.md) after
success or interruption, including verification of remaining predictions, the
image deletion worker, alert snooze and temporary resources.

## Export k6 HTML

**Direct export during an approved run (Bash).** The Staging command above
already exports HTML. For another approved profile, set `script` to its path
and supply the approved environment and options. Use this in place of the
run command. Running it again generates new traffic.

~~~bash
(
  set -eu
  umask 077
  : "${script:?Set script to the approved k6 script path}"
  mkdir -p tmp
  dir=$(mktemp -d "$PWD/tmp/k6-XXXXXXXX")
  echo "HTML: $dir/dashboard.html"
  K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_PORT=-1 \
    K6_WEB_DASHBOARD_EXPORT="$dir/dashboard.html" \
    k6 run --out "json=$dir/points.ndjson" "$script"
)
~~~

Port `-1` disables the HTTP listener. The optional `--out json=...` saves
metric definitions and points for later processing. Keep raw files private
and check tags and URLs for sensitive data before sharing any export.

**Offline export (Bash).** With Grafana's standalone `k6-web-dashboard`
v0.8.1 on PATH, use an existing dashboard event file with aggregate labels
and aligned metric columns. Choose a fresh output path for each run.

~~~bash
k6-web-dashboard replay --port -1 --export replay.html dashboard.events
~~~

For complete k6 JSON output, start with
`k6-web-dashboard aggregate --period 5s points.ndjson dashboard.events`.
Check the event metadata before replay and verify charts and HTTP counts
after export. Missing aggregate labels can leave the report blank. The filtered
[AGRI-222 recordings](../../docs/reports/AGRI-222/README.md#báo-cáo-html-ngoại-tuyến)
required extra metadata and interval alignment before replay. The two commands
alone cannot reconstruct that bundle from the committed summary.
