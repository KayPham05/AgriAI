# Staging performance testing with k6 (AGRI-221)

Run PowerShell from the repository root. The first two sections work offline.

## Local machine — Open the E.6 report

Open the saved AGRI-221 E.6 report offline. The fallback uses the local performance worktree if the current checkout lacks the report.

~~~powershell
$e6 = 'docs/reports/AGRI-221/e6'
if (!(Test-Path "$e6/report.html")) {
    $e6 = "$HOME/.codex/worktrees/agri-221-perf/AgriAI/docs/reports/AGRI-221/e6"
}
Start-Process "$e6/report.html"
~~~

## Local machine — Build an HTML table from CSV

To generate a simple HTML table from the saved CSV without sending requests, reuse `$e6` above. This leaves the full report untouched.

~~~powershell
New-Item -ItemType Directory -Force tmp/agri221 | Out-Null
Import-Csv "$e6/stages.csv" -ErrorAction Stop |
    Select-Object stage,vu,predict,http_201,success_pct,http_429,http_5xx,timeouts,success_p50_ms,success_p95_ms,success_per_min,get_p95_ms |
    ConvertTo-Html -Title 'AGRI-221 E.6' |
    Set-Content tmp/agri221/e6-table.html -Encoding utf8
Start-Process tmp/agri221/e6-table.html
~~~

## Load generator — Run the live Staging test and export a dashboard

**This sends live traffic for 15 minutes.** Only run on the approved load generator after staging preflight, with `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET` and `TEST_ACCOUNTS` supplied securely. Use a fresh PowerShell session with the default scenario and no stage overrides.

~~~powershell
k6 inspect tools/perf/staging_load_test.js
if ($LASTEXITCODE) { throw 'k6 inspect failed' }
$dir = New-Item -ItemType Directory -Path "tmp/agri221/$(Get-Date -Format yyyyMMdd-HHmmss)" -ErrorAction Stop
$env:K6_WEB_DASHBOARD = 'true'
$env:K6_WEB_DASHBOARD_PORT = '-1'
$env:K6_WEB_DASHBOARD_EXPORT = Join-Path $dir.FullName 'dashboard.html'
k6 run tools/perf/staging_load_test.js
~~~

Port `-1` disables the HTTP listener. Save `dashboard.html` before deleting the generator. Follow the [staging plan](../../docs/plans/AGRI-221-staging-performance-test-plan.md) for monitoring, cleanup and acceptance. Check Predict 201, 429, 5xx and recovery separately even when k6 exits successfully.
