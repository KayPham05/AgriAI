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
│   └── sheets/                  # client.py, formulas.py, rows.py, summary.py, sync.py, run_history.py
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

The workflow is repository-owned: team members clone the repository, install the existing project dependencies, and run the same commands. Browser UI coverage (`E2E-*`) uses Playwright Test specs under `frontend/tests/e2e/`; the Python scripts under `frontend/tests/browser/` remain for the `LIVE-*` journeys. Both require a running frontend and a locally installed Playwright browser (`pnpm exec playwright install chromium` in `frontend/`).

Google Sheets writes are opt-in. Service Account credentials are preferred through `GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE` or `GOOGLE_APPLICATION_CREDENTIALS`; the legacy short-lived `GOOGLE_SHEETS_ACCESS_TOKEN` remains a fallback. The key file is ignored and must never be committed. Share each spreadsheet with `sheets-test-runner@angelic-tracer-477405-b6.iam.gserviceaccount.com` as Editor, then run `sync --dry-run` before `sync --sheets`. `AGRIVISION_WRITE_SHEETS=true` is required for writes.

GitHub Actions stores the JSON as Base64 secret `GCP_SA_KEY_BASE64`, validates the expected service-account email and project without printing the private key, decodes it only into `$RUNNER_TEMP`, uses it for the trusted write job, and removes it in an `always()` cleanup step. Pull requests from forks never receive the write secret. Before every commit, run `git check-ignore -v angelic-tracer-477405-b6-4e7d814654bf.json`, `git status --short`, and inspect `git diff --cached --name-only`; stop if any credential path is staged.

`testcase-gate` requires every test job and result validation to pass. The Sheets job requires that gate and runs only on `main`. It also checks that the tested commit is still the tip of `origin/main` before loading credentials. If a newer commit prevents publishing, start a new **Testcase workflow** run from `main` with `force_sheets_sync` enabled. Manual dispatch on other branches runs the tests without publishing.

A new PR revision cancels older Testcase workflow runs for that PR. Main pushes and manual runs have separate workflow concurrency groups. Sheets jobs use a shared group and finish any write that is already in progress.

Run one explicit live case with `python tools/testcase-workflow/workflow.py run-case API-HEALTH-01` or `run-case API-PRED-GUEST-01`; use `run-all --guest-image <fixture> --sheets` only on a trusted environment. Group commands store `RUN-*` evidence and cannot mark an individual case Passed without a per-case adapter.

When `AGRIVISION_RESULT_DIR` is set, each local CLI invocation starts a fresh `results.json`. To collect multiple invocations into one artifact, set the same `AGRIVISION_EXECUTION_ID` for each invocation. In Actions, the run ID, attempt, SHA and job identify the artifact. Repeating a testcase in that execution replaces its own entry. Use a separate directory per concurrent execution.

For `run api`, each result's `run_id` and `trx` evidence point to `trx/<run_id>/api-results.trx` inside `AGRIVISION_RESULT_DIR`. The runner retains the original TRX bytes for that invocation, including a failed suite that produced a report. A missing report blocks acceptance for that invocation.

PR and `main` runs try to reuse the API TRX uploaded by `CI`. The handoff verifies the tested checkout SHA, trigger, CI run and attempt, and TRX checksum before mapping results to testcase IDs. The evidence records the original CI run and preserves the raw TRX. The backend job looks for the artifact after the live contract job. If CI evidence is unavailable at that point, or the run is manual, it runs the API suite itself.

With `--expected-cases`, `validate_results.py` requires an exact set of passed runner-backed IDs and any explicit `--expected-id` values. When invoked with only individual `--expected-id` values, it checks that those IDs are present and passed. `--summary-out <file>` writes a JSON summary even when validation fails; if the file cannot be written, the validator only warns and keeps its exit code, and Run History then reads `Unknown: no result summary`. The summary holds the run ID and attempt from `GITHUB_RUN_ID`/`GITHUB_RUN_ATTEMPT`, the expected IDs, missing and failed IDs, and errors. With `--expected-cases`, each expected ID carries its workbook (`RUN-<group>` takes its cases' workbook); without it, the workbook is left empty. Results from another run or a later attempt, and entries without a valid ID and status, are left out of that summary; results from an earlier attempt of the same run count, as in the gate, because after a partial re-run they belong to jobs that were not re-run; `exact_ids` records whether `--expected-cases` was used. `test-result-summary` and `sheets-sync` download only the four `testcase-*-results` artifacts, so a failed summary upload never blocks them. Exit codes do not change, except that result JSON nested too deeply now exits 2 like other invalid artifacts instead of a traceback.

### Bug ID and Bug List

Bugs live in Jira; the workbooks only reference them. The full flow (Jira → `Bug List` → `bug` PR → retest) is in [TESTING.md](../../TESTING.md) §13.1.

- `Bug ID` is typed by hand in the first column after each workbook's `detail_mapping`: `N` on API detail tabs and `L` on Screen detail tabs, with the header in row 13. Sync never writes it. A tab duplicated from the template starts with the column empty, because the duplicate clears the template's data rows across its columns (up to `Z`). `tests/test_sheets_rows.py` and `tests/test_sheets_client.py` cover both.
- `Bug List` is a reserved tab on each workbook, filled by hand: title in row 1, `COUNTIFS` totals in rows 2–3, header in row 5 and data from row 6, in 11 columns `A:K`: `Bug ID` · `Title` · `Testcase IDs` · `Severity` · `Priority` · `Status` · `Found (date, run/SHA)` · `Fix PR` · `Retest (run, result)` · `Evidence` · `Notes`. `Status` uses the Jira status names as they are, and links use `https://phamtan.atlassian.net/browse/AGRI-XXX`.

### Run History

`.github/workflows/testcase-run-history.yml` runs on `workflow_run` after each completed **Testcase workflow** run (pull request, push to `main`, or a manual run on any branch), with the default branch's code and the `testcase-sheets` environment. It downloads only artifacts named `testcase-backend-results`, `testcase-live-contract-results`, `testcase-frontend-results`, `testcase-playwright-results` or `testcase-result-summary`, as `<name>/<artifact id>.zip` files of at most 50 MiB (across every page of the artifact list; since re-runs can keep one per attempt, it skips artifacts created before this attempt started and takes the oldest five per name by creation time, since artifact IDs do not follow it, so a later re-run of the writer for an old attempt still finds that attempt's artifacts; for a job that this attempt kept from an earlier attempt it takes only the newest artifact created while that job ran), and never extracts them. A download that still fails after three retries stops the job before any row is written, so re-running the writer can record the full row. A re-run of the writer for an old attempt can also download a newer attempt's artifacts, which it then skips; a failed download among them still stops the job, and the writer can be re-run again. `workflow.py run-history <dir>` reads at most ten `results.json` members of each zip (at most 2 MB each) and builds one row per workbook: backend and live-contract count for API, frontend and Playwright for Screen.

- Event fields come from `AGRIVISION_RUN_RUN_ID`, `_RUN_ATTEMPT`, `_HEAD_SHA`, `_CONCLUSION`, `_EVENT`, `_HEAD_BRANCH`, `_PR_NUMBER` and `_STARTED_AT`. `AGRIVISION_RUN_JOBS_FILE` and `AGRIVISION_RUN_ARTIFACTS_FILE` name the tab-separated lists of this attempt's jobs and the run's artifacts that the workflow reads from the GitHub API; without them no earlier result counts. Without `--write` the command only prints the rows. `--write` also needs `AGRIVISION_WRITE_SHEETS=true` and credentials. The workflow passes `--write` only when the repository variable `AGRIVISION_WRITE_RUN_HISTORY` is `true`.
- Each workbook needs a `Run History` tab created by hand with this header in row 1: `Time (UTC) | Source | SHA | Run ID | Attempt | Conclusion | Passed | Failed | Blocked | Failed IDs | Missing IDs | Notes`. The writer fails if the tab or header is missing and never creates them.
- A `(Run ID, Attempt)` key is written once per workbook; a new attempt adds a row. Rows use RAW input, so artifact text never becomes a formula. Only runs that conclude `success`, `failure` or `timed_out` get a row; for any other conclusion (`cancelled`, `action_required` while a fork pull request waits for approval, `skipped`, `stale`, `startup_failure`, `neutral`) the workflow downloads nothing and the writer only prints why it skipped. An approved run keeps its run ID and attempt, so an early row would block the real one.
- Results with another run ID or attempt are not counted and are named in `Notes`, together with missing, oversized or malformed artifacts and skipped invalid entries. The exception is a partial re-run (for example **Re-run failed jobs**): GitHub keeps the jobs it does not repeat, lists them under the new attempt with their old start and end times, and the testcase gate counts their old artifacts. The writer then counts the artifact such a job uploaded while it ran (created between its start and end time) and notes `counted from attempt N (job not re-run)`. Without a matching result summary, `Missing IDs` reads `Unknown: no result summary`; the writer never infers missing IDs or `Passed`.
- With a matching summary, the writer uses its expected IDs and their workbooks: `Missing IDs` are expected IDs without a result in the artifacts the writer read, and an expected ID that did not pass is listed in `Failed IDs`, like in the validator. A result for an ID that the summary assigns to the other workbook is counted there and named in `Notes`. A summary whose `expected` names a workbook other than `api`, `screen` or `""` (unknown to the validator) is not used. An expected ID with workbook `""` and no result is listed in both rows as `unknown workbook: <ID>`, so neither row looks complete. When `exact_ids` is true (the validator ran with `--expected-cases`), results for IDs outside `expected` are not counted, like in the validator, and are named in `Notes`; when it is false (no `--expected-cases`), they are still counted.
- The writer and the result summary read entries the same way: an entry counts only if `validate_results.py` would accept it on its own (string `id`, `status` and non-empty `execution`, trimmed, allowed status), IDs that cannot be encoded as UTF-8 are skipped, and an ID reported twice keeps the worse status. If the summary file cannot be written, the validator prints a warning and keeps its exit code.
- Every text cell goes through `redact_sensitive()` (Bearer tokens, JWTs, passwords in connection strings, token keys quoted as in JSON and the other shared patterns) before the final cut; `Notes` holds at most 400 characters, other text cells at most 5,000. The patterns scan in linear time, so the whole text is redacted even when an artifact string is long.
- Two writers that re-run the same key at the same moment can both append; the next read reports `WARNING: N rows share this key` in the job summary.

The browser registry uses `E2E-*` IDs. The live report uses `LIVE-*` IDs and the same Playwright outcome schema. CI still imports the browser report and checks the real health and guest prediction adapters.
