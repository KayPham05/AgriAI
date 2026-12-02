# AgriVision testcase workflow

Run from the repository root:

```powershell
python tools/testcase-workflow/workflow.py sync --dry-run
python tools/testcase-workflow/workflow.py sync
python -m pip install -r tools/testcase-workflow/requirements.txt
$env:GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE = "E:/AgriAI/angelic-tracer-477405-b6-4e7d814654bf.json"
$env:AGRIVISION_WRITE_SHEETS = "true"
python tools/testcase-workflow/workflow.py sync --sheets
python tools/testcase-workflow/workflow.py run screen
python tools/testcase-workflow/workflow.py run api
python tools/testcase-workflow/workflow.py run playwright
python tools/testcase-workflow/workflow.py check-health --url http://localhost:5000/api/health
python tools/testcase-workflow/workflow.py check-guest-prediction --url http://localhost:5080/api/predictions --file frontend/src/assets/diagnosis/ca_chua_chay_la_som.jpg
```

The workflow uses stable IDs and preserves summary, template, and legacy tabs. Local state is stored in `.cache/testcase-workflow/state.json`, resolved from `config/runtime.json` against the repository root, and ignored by Git. State writers and locks create missing parent directories. Sync publishes API to `Report bug` and Screen to `Report`. The former Viewpoint workbook is historical.

## Source layout and local checks

For API and Screen testcase CRUD, strict file allowlists, anti-sprawl gates, and verification rules, follow [testcase_workflow_rules.md](../../.agents/rules/testcase_workflow_rules.md).

```text
tools/testcase-workflow/
├── workflow.py                  # Main CLI; existing command paths stay stable
├── validate_results.py          # Artifact validation CLI (stdlib only)
├── verify_publish_revision.py   # Current-main publication gate
├── tcworkflow/
│   ├── registry/                # loader.py, state.py, results.py; stdlib only
│   ├── runners/                 # executors.py, reports.py, http_checks.py
│   └── sheets/                  # client.py, formulas.py, rows.py, summary.py, sync.py
├── config/
│   ├── cases/                   # API catalogues by domain and screen.json
│   ├── runtime.json
│   ├── sheets.json
│   ├── test-groups.json
│   └── naming-rules.json
└── tests/
    ├── test_*.py                # All workflow regression and contract suites
    └── helpers/                 # C# selector parser, Sheets engine and fixtures
```

`tcworkflow.registry.loader.load_cases(path)` accepts a single JSON catalogue or
a directory of `*.json` files read in filename order, rejecting duplicate IDs
across files. Each catalogue must contain a `cases` list of objects with non-empty
string IDs and a supported kind. Invalid entries report their source file and
one-based case position. Empty registries and directories without case JSON are
rejected; invalid catalogues return a concise validation CLI error (exit 2).
The default registry contains 86 API and 42 Screen cases. Sync lists API before Screen in JSON output.
Git history reads support both the old `config/cases.json` and split catalogues,
including staged and untracked local registry changes. Dry-run reports retired Viewpoint IDs from older state or Git history as deprecated. Publishing cleans those IDs out of the active snapshot.

Runners and Sheets are independent sibling packages. `run_all()` runs every
configured group and live case and returns success; the CLI then syncs and
propagates a failed run as exit code 1. The CLI keeps the existing `--sheets`
opt-in and sync ordering, including when a group or case fails.

```powershell
python -m compileall -q tools/testcase-workflow
python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v
python tools/testcase-workflow/workflow.py sync --dry-run
python -S tools/testcase-workflow/validate_results.py <artifact-directory> --expected-cases tools/testcase-workflow/config/cases --expected-id RUN-api --expected-id RUN-screen --expected-id RUN-playwright
git diff --check
```

Registry imports and the validation CLI work without third-party packages; keep
`tcworkflow/__init__.py` free of Sheets/runner imports. The existing CI discovery
command runs all suites, including root-layout and Python/JSON line-budget guardrails and
their temporary negative fixtures. Hard limits: CLI 200, runtime/helper 450,
test suite 550 lines; the shared Sheets engine stays within 350 lines. Case JSON
files stay within 1,000 lines. See the repository directory rules and the
[2026-11-28 acceptance report](../../docs/reports/AGRI-145/tools_structure_verification.md)
for phase-by-phase measurements and the unpublished local baseline caveat.

The workflow is repository-owned: team members clone the repository, install the existing project dependencies, and run the same commands. Browser coverage uses the existing Python Playwright CLI-style scripts under `frontend/tests/browser/`; it requires a running frontend and a locally installed Playwright browser.

Google Sheets writes are opt-in. Service Account credentials are preferred through `GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE` or `GOOGLE_APPLICATION_CREDENTIALS`; the legacy short-lived `GOOGLE_SHEETS_ACCESS_TOKEN` remains a fallback. The key file is ignored and must never be committed. Share each spreadsheet with `sheets-test-runner@angelic-tracer-477405-b6.iam.gserviceaccount.com` as Editor, then run `sync --dry-run` before `sync --sheets`. `AGRIVISION_WRITE_SHEETS=true` is required for writes.

GitHub Actions stores the JSON as Base64 secret `GCP_SA_KEY_BASE64`, validates the expected service-account email and project without printing the private key, decodes it only into `$RUNNER_TEMP`, uses it for the trusted write job, and removes it in an `always()` cleanup step. Pull requests from forks never receive the write secret. Before every commit, run `git check-ignore -v angelic-tracer-477405-b6-4e7d814654bf.json`, `git status --short`, and inspect `git diff --cached --name-only`; stop if any credential path is staged.

`testcase-gate` requires every test job and result validation to pass. The Sheets job requires that gate and runs only on `main`. It also checks that the tested commit is still the tip of `origin/main` before loading credentials. If a newer commit prevents publishing, start a new **Testcase workflow** run from `main` with `force_sheets_sync` enabled. Manual dispatch on other branches runs the tests without publishing.

A new PR revision cancels older Testcase workflow runs for that PR. Main pushes and manual runs have separate workflow concurrency groups. Sheets jobs use a shared group and finish any write that is already in progress.

Run one explicit live case with `python tools/testcase-workflow/workflow.py run-case API-HEALTH-01` or `run-case API-PRED-GUEST-01`; use `run-all --guest-image <fixture> --sheets` only on a trusted environment. Group commands store `RUN-*` evidence and cannot mark an individual case Passed without a per-case adapter.

When `AGRIVISION_RESULT_DIR` is set, each local CLI invocation starts a fresh `results.json`. To collect multiple invocations into one artifact, set the same `AGRIVISION_EXECUTION_ID` for each invocation. In Actions, the run ID, attempt, SHA and job identify the artifact. Repeating a testcase in that execution replaces its own entry. Use a separate directory per concurrent execution.

For `run api`, each result's `run_id` and `trx` evidence point to `trx/<run_id>/api-results.trx` inside `AGRIVISION_RESULT_DIR`. The runner retains the original TRX bytes for that invocation, including a failed suite that produced a report. A missing report blocks acceptance for that invocation.

PR and `main` runs try to reuse the API TRX uploaded by `CI`. The handoff verifies the tested checkout SHA, trigger, CI run and attempt, and TRX checksum before mapping results to testcase IDs. The evidence records the original CI run and preserves the raw TRX. The backend job looks for the artifact after the live contract job. If CI evidence is unavailable at that point, or the run is manual, it runs the API suite itself.

With `--expected-cases`, `validate_results.py` requires an exact set of passed runner-backed IDs and any explicit `--expected-id` values. When invoked with only individual `--expected-id` values, it checks that those IDs are present and passed.

The browser registry uses `E2E-*` IDs. The live report uses `LIVE-*` IDs and the same Playwright outcome schema. CI still imports the browser report and checks the real health and guest prediction adapters.
