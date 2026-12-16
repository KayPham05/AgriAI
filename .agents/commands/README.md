# Commands

Run from the repository root in PowerShell with the existing .env and locked dependencies.

For the shared Vietnamese migration workflow, see [Docker and database guide](../../docs/docker_database_guide.md); section 5 covers re-running the main DB after a catalog migration or content change (backup, `--migrate`, content dry-run/import, UI check, restore).

| Area | Guide |
|---|---|
| Docker startup, status and health | [Docker](docker.md) |
| Backup, explicit migrations and image expiry | [Database](database.md) |
| Unit, integration and live API/DB tests | [Backend](backend.md) |
| Next.js development and tests | [Frontend](frontend.md) |
| Expo / React Native mobile app | [Mobile](mobile.md) |
| Python unit tests | [AI](ai.md) |
| Open or generate a performance report | [k6 reports](#k6-reports) |
| Git diff and commit-message checks | [Change checks](checks.md) |

## Run one use case

Use the registered testcase ID when you need evidence for a specific case. Run from the repository root with dependencies installed:

~~~powershell
python tools/testcase-workflow/workflow.py run-case API-HEALTH-05
python tools/testcase-workflow/workflow.py run-case E2E-AUTH-01
~~~

The runner resolves each ID from the registry and selects the corresponding .NET, Vitest, Playwright, or live HTTP command. The Playwright case needs a reachable frontend as described in [Frontend](frontend.md). These commands record local testcase evidence. To run an unregistered test, use the native filters in the [Backend](backend.md), [Frontend](frontend.md), or [AI](ai.md) guide.

For live HTTP cases, start the [test stack](docker.md) first and use its URLs:

~~~powershell
python tools/testcase-workflow/workflow.py run-case API-HEALTH-01 --health-url http://127.0.0.1:5080/api/health
python tools/testcase-workflow/workflow.py run-case API-PRED-GUEST-01 --guest-url http://127.0.0.1:5080/api/predictions --guest-image frontend/src/assets/diagnosis/ca_chua_chay_la_som.jpg
~~~

To open the application itself, use [Docker](docker.md) or the [Next.js dev server](frontend.md), then visit `http://localhost:3000` with the default port. For an interactive test runner, use [Playwright UI mode](frontend.md#playwright-e2e).

Normal backend startup does not migrate or seed. For a new database or schema change: validate Compose, build, start PostgreSQL, run migration explicitly, then start the application. Review the migration and back up an existing database first.

Run tests separately. [verify_database.ps1](verify_database.ps1) checks the real backend image against PostgreSQL and cleans its own fixtures.

Keep DB/uploads volumes; do not delete them without explicit authorization. Tests, health checks and AI mocks do not validate real inference.

See [migration workflow](../../docs/notes/database_migrations.md) and [project rules](../rules/project_rules.md). These guides do not imply every command has been executed.


## Run the full test suites

Run from the repository root after installing the locked dependencies. Backend integration and API tests require Docker. The AI suites require the project's Python dependencies.

~~~powershell
dotnet test backend/AgriVision.sln --no-restore --filter 'Category!=RealCheckpoint&Category!=RealR2'
pnpm --dir frontend test
python -m unittest discover -s ai/tests/unit -t . -p "test_*.py"
python -m unittest discover -s ai/tests/integration -t . -p "test_*.py"
~~~

For the full automated browser suite, start the frontend as described in [Frontend](frontend.md), install Playwright Chromium, then run:

~~~powershell
pnpm --dir frontend test:e2e
~~~

To run the registered API, Screen and Playwright groups plus configured live health and guest prediction cases, start the test stack and run:

~~~powershell
python tools/testcase-workflow/workflow.py run-all
~~~

`run-all` records local testcase results and syncs local state. Google Sheets publishing requires the separate `--sheets` opt-in and configured authorization. Real R2 and real checkpoint tests are separate opt-in runs documented in the [Backend](backend.md) and [AI](ai.md) guides.

## k6 reports

Open the saved AGRI-221 E.6 report offline. The fallback uses the local performance worktree if the current checkout lacks the report.

~~~powershell
$e6 = 'docs/reports/AGRI-221/e6'
if (!(Test-Path "$e6/report.html")) {
    $e6 = "$HOME/.codex/worktrees/agri-221-perf/AgriAI/docs/reports/AGRI-221/e6"
}
Start-Process "$e6/report.html"
~~~

To generate a simple HTML table from the saved CSV without sending requests, reuse `$e6` above. This leaves the full report untouched.

~~~powershell
New-Item -ItemType Directory -Force tmp/agri221 | Out-Null
Import-Csv "$e6/stages.csv" -ErrorAction Stop |
    Select-Object stage,vu,predict,http_201,success_pct,http_429,http_5xx,timeouts,success_p50_ms,success_p95_ms,success_per_min,get_p95_ms |
    ConvertTo-Html -Title 'AGRI-221 E.6' |
    Set-Content tmp/agri221/e6-table.html -Encoding utf8
Start-Process tmp/agri221/e6-table.html
~~~

### Export a dashboard during a new staging run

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
