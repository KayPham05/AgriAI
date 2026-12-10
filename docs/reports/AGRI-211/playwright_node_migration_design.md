# Design: Migrate Stubbed E2E Playwright Suite (`E2E-*`) to Node.js `@playwright/test`

Date: 2026-12-10
Status: Revised after plan review (2026-12-10); needs re-approval
Plan: [AGRI-211-playwright-node-migration-plan.md](../../plans/AGRI-211-playwright-node-migration-plan.md)

## 1. Intent & Why

AgriVision AI currently runs its 40 stubbed automated browser UI/E2E tests (`E2E-*`) on Python Playwright (`unittest` + `playwright.sync_api`) via `frontend/tests/browser/e2e/run_suite.py`. Because Python Playwright does not have Playwright Test's native UI Mode (`playwright test --ui`), watch mode, or built-in HTML report/trace viewer workflow, local debugging requires custom scripts (`html_report.py`, `PWDEBUG=1`, manual `show-trace`) and splits the frontend test toolchain across Python and Node.js.

Migrating the 40 stubbed `E2E-*` cases to `@playwright/test` (Node.js/TypeScript) enables:
- Native Playwright UI Mode (`pnpm test:e2e:ui`) with clickable test execution, watch mode, and live time-travel DOM/network/console inspection.
- Native Playwright HTML report and failure artifacts (`trace`, `screenshot`, `video` retained on failure).
- A single TypeScript/pnpm/Biome toolchain inside `frontend/` for both Vitest and stubbed Playwright E2E tests, while keeping the `tools/testcase-workflow/` contract and Google Sheets sync intact.

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
1. **1:1 functional parity for all 40 `E2E-*` cases** across all 7 domains (`admin`, `auth`, `catalog`, `diagnosis`, `history`, `home-system`, `profile`), including the stateful `ApiStub` route interceptor, synthetic PNG/fixture helpers, responsive viewport checks, reduced-motion checks, fixed UTC clock support, and automatic failure on uncaught browser `pageerror`.
2. **Native developer UX:** `pnpm test:e2e` (headless), `pnpm test:e2e:ui` (Playwright UI Mode), `pnpm test:e2e:headed` (headed browser), and `pnpm test:e2e:report` (HTML report viewer).
3. **Seamless `tools/testcase-workflow/` integration:**
   - `python tools/testcase-workflow/workflow.py run playwright` executes `@playwright/test` and produces the exact JSON report schema consumed by `parse_playwright_group()` in `tools/testcase-workflow/tcworkflow/runners/reports.py`.
   - Zero changes to any `E2E-*` testcase ID, `tab`, `summary_name`, or Google Sheets layout (no `[Moved]` or `[Deprecated]` churn).
   - 4-way static parity check in `tools/testcase-workflow/tests/test_config_contracts.py` validates `frontend/tests/e2e/*.spec.ts` against `config/cases/screen.json`, `config/test-groups.json`, and `docs/reports/AGRI-145/frontend_e2e_test_specification.md`.
4. **Node-based CI `playwright-contract` job:** `.github/workflows/testcase-workflow.yml` installs Chromium via `pnpm exec playwright install --with-deps chromium` instead of `pip install playwright`, runs `workflow.py run playwright`, and uploads both `testcase-playwright-results` and the native Playwright HTML report.

### Non-Goals
- **Migrating `LIVE-*` real-system journeys:** The 9 `frontend/tests/browser/e2e/live_*.py` suites and `run_live_suite.py` stay on Python Playwright untouched. `support.py` and `browser_results.py` remain for `LIVE-*`; `frontend/tests/browser/not_found.py` and the other standalone browser scripts stay as they are.
- **Touching `Manual E2E`:** `docs/reports/AGRI-145/manual_e2e_test_cases.md` and the protected `Manual E2E` sheet tab are untouched (`overlap = 0` remains enforced).
- **Live Google Sheets writes:** No `workflow.py sync --sheets` execution; only `sync --dry-run` and unit/contract checks.

### Anti-Goals
- Introducing `waitForTimeout`, `page.pause`, `test.only`, or `describe.only` in committed `*.spec.ts` files (explicitly forbidden by `test_config_contracts.py`).
- Allowing `vitest run` to execute Playwright specs or breaking `pnpm typecheck`, `pnpm lint`, or `pnpm format:check`.
- Keeping duplicate Python `test_*.py` automated E2E files alongside `*.spec.ts` (must maintain a single source of truth for the 40 `E2E-*` cases).

## 3. Constraints

- **Pinned frontend runtime:** Node `^24.15.0`, pnpm `10.34.5`, TypeScript `^7.0.2` (`frontend/package.json`), `strict: true` (`frontend/tsconfig.json`, which already includes `**/*.ts`), Biome `2.5.15` (`frontend/biome.json`: single quotes, semicolons, 2-space indent, lineWidth 100, LF).
- **Vitest isolation:** `frontend/vitest.config.mts` matches `tests/**/*.test.{ts,tsx}`. Playwright specs MUST use `*.spec.ts` under `frontend/tests/e2e/` so Vitest never picks them up.
- **Testcase workflow rules (`.agents/rules/testcase_workflow_rules.md`):**
  - Strict config allowlist: edit `tools/testcase-workflow/config/cases/screen.json` and `config/test-groups.json` in place; add zero new JSON files under `config/` or `tests/helpers/`.
  - `tcworkflow/registry/*`, `validate_results.py`, and `verify_publish_revision.py` stay stdlib-only (`python -S`).
  - Editing `source_test` in place adds 0 lines to `screen.json` (958 lines).
  - The working tree already holds a separate, uncommitted change that removes the 1,000-line case-JSON budget (`directory_structure.md`, `testcase_workflow_rules.md`, `tools/testcase-workflow/README.md`, `test_config_contracts.py`). This migration neither reverts nor extends it.
- **Registry stability:** Zero changes to any `E2E-*` `id`, `tab`, `summary_name`, or `selector`. Each Playwright test title equals the case's existing `selector` (the old Python method name).
- **Cross-platform execution:** Must work on both Windows (developer workstation, PowerShell) and Ubuntu Linux (GitHub Actions `ubuntu-latest`), matching how `groups.screen` uses `"command": "pnpm.cmd"` normalized by `executors.py`. Arguments passed through `pnpm.cmd` must not contain `cmd.exe` operators such as `|` or `^`.
- **Server lifecycle:** Target base URL comes from `E2E_BASE_URL` (fallback `BASE_URL`, default `http://127.0.0.1:3000`). In CI and `workflow.py run playwright`, Next.js is already running before Playwright starts. Local verification uses the same production standalone server as CI (`pnpm build`, copy `.next/static` and `public` into `.next/standalone/`, `node .next/standalone/server.js`), matching the reporter's `build_mode: next-production`.
- **Jira scope:** AGRI-211 currently describes the Python HTML report. Confirm with the user whether this migration stays on AGRI-211 or moves to a new key before updating reports, task logs, or commits; never invent a key.

## 4. Approaches Considered

### Approach 1: Thin TypeScript Custom Reporter in `@playwright/test` (Selected)
- Add a ~50-line custom Playwright `Reporter` (`frontend/tests/e2e/support/agrivision-json-reporter.ts`) that writes the exact JSON schema `{ base_url, build_mode, browser, viewport, api_mode, ai_mode, total, passed, failed, skipped, cases: [{ id, test, status, detail, duration_ms, attempts }] }` to the path in `process.env.PLAYWRIGHT_JSON_REPORT` (when set).
- Keep Playwright's built-in `html` reporter enabled alongside `list` and the custom reporter.
- **Trade-offs:** Adds one small TS reporter file to maintain, in exchange for keeping `tcworkflow/runners/reports.py` (`read_playwright_report` / `parse_playwright_group`) 100% single-format and compatible with both Node `E2E-*` and Python `LIVE-*`.

### Approach 2: Built-in Playwright JSON Reporter + Dual-Format Parser in Python (Rejected)
- Use `@playwright/test`'s built-in `json` reporter and rewrite `tcworkflow/runners/reports.py` to parse nested `suites -> specs -> tests -> results` alongside the existing flat `cases` format used by `LIVE-*`.
- **Why rejected:** Forces `reports.py` and its unit tests to maintain two divergent JSON schemas permanently, increasing complexity and regression risk in the Sheets sync pipeline for minimal gain.

## 5. Architecture & Decided Interfaces

### 5.1. Frontend Playwright Layout (`frontend/`)
- `frontend/playwright.config.ts`:
  - `testDir: './tests/e2e'`, `testMatch: '**/*.spec.ts'`.
  - `fullyParallel: false`, `workers: process.env.CI ? 1 : undefined`, `retries: 0`, `forbidOnly: !!process.env.CI`.
  - Single project `chromium` using Desktop Chromium, default viewport `1280x900`, `reducedMotion: 'reduce'`, `baseURL: process.env.E2E_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:3000'`.
  - `use`: `trace: 'retain-on-failure'`, `screenshot: 'only-on-failure'`, `video: 'retain-on-failure'`.
  - `outputDir`: `../.cache/playwright-test-results` (git-ignored under `.cache/`).
  - `reporter`:
    - `['list']`
    - `['html', { outputFolder: process.env.PLAYWRIGHT_REPORT_DIR || '../.cache/playwright-report', open: 'never' }]`
    - `['./tests/e2e/support/agrivision-json-reporter.ts']`
  - `webServer`: only configured when `process.env.PLAYWRIGHT_AUTO_START === '1'`, so CI and `workflow.py run playwright` never conflict with an already-running Next.js server, while local developers can opt into auto-start if desired.
- `frontend/package.json`:
  - Dev dependency: `@playwright/test`, saved with an exact version (`--save-exact`) that satisfies the Next 16 peer range `^1.51.1`.
  - Scripts:
    - `"test:e2e": "playwright test"`
    - `"test:e2e:ui": "playwright test --ui"`
    - `"test:e2e:headed": "playwright test --headed"`
    - `"test:e2e:report": "playwright show-report ../.cache/playwright-report"`
- `frontend/tests/e2e/support/` (a 1:1 port of `git show HEAD:frontend/tests/browser/e2e/support.py`; the working-tree copy carries uncommitted AGRI-211 changes):
  - `factories.ts`: `CREATED_AT`, `pngBytes(width = 224, height = 224)`, `makeUser`, `makePlant`, `makeDisease`, `makePair`, `makePredictionDto`, `makeHistoryItem`, `makeAgriculturalProfile`, with the same defaults and JSON shapes as Python. Factories defined inside one Python test module move into that spec (`makeMedicine`, `makeKnowledgeDoc` in `catalog.spec.ts`; `makeAdminUserRow`, `makeAdminImageRow`, `makeAdminSessionRow` in `admin.spec.ts`).
  - `api-stub.ts`: `RecordedRequest`, `StubResponse`, and `class ApiStub` with the Python fields (`user`, `plants`, `diseases`, `medicines`, `knowledgeDocuments`, `pairs`, `history`, `predictionDetails`, `agriculturalProfiles`, `profilePredictions`, `adminUsers`, `adminImages`, `adminSessions`, `requests`, `twoFactorEnabled`, sequence counters), `on(method, path, handler)` for per-test handlers, a pure `dispatch(request)` port of `_handle` (including the final `200 []` fallback), and `mount(page | context)` routing `**/api/**`. The stub has no login, register, captcha, or admin overview endpoints; tests that need them register `stub.on(...)` handlers, as the Python tests do.
  - `page-helpers.ts`: `readDialogCaptcha(page)` and `extractAuthToken(page)`.
  - `fixtures.ts`: Custom `test` extending `@playwright/test` that provides:
    - A `page` override that records `pageerror` and fails the test in teardown if any occurred.
    - A `newContext({ viewport?, reducedMotion?, fixedUtc? })` fixture, ported from `BrowserTestCase.new_context`, for multi-role and multi-viewport tests. It attaches `pageerror` to every page of every context it creates (including pages opened later), installs `page.clock` when `fixedUtc` is set, and closes all contexts and asserts zero page errors in teardown.
    - `AUTH_STORAGE_KEY = 'leafai_auth_session'` and `injectSession(context, user, token = 'fixture-jwt-token')`.
  - `agrivision-json-reporter.ts`: Custom `Reporter` implementing `onBegin`, `onTestEnd`, and `onEnd`:
    - Extracts the `E2E-*` ID from `test.tags` (matching `/^@E2E-[A-Z0-9-]+$/`) and strips the leading `@`; a test with no such tag, or two tests sharing one, makes `onEnd` return `{ status: 'failed' }` without writing the file.
    - Sets `test` to the bare `testCase.title` (no file or describe prefix), so it equals the registry `selector`.
    - Maps statuses (`passed` -> `"Passed"`, `skipped` -> `"Skipped"`, `failed`/`timedOut`/`interrupted` -> `"Failed"`) and records a test listed in `onBegin` that never reached `onTestEnd` as `"Failed"`.
    - Builds `detail` from error message/stack with ANSI colour codes stripped, and records `duration_ms` and `attempts` (`retry + 1`), keeping only the final attempt per ID.
    - Writes JSON atomically (tmp + rename) to `process.env.PLAYWRIGHT_JSON_REPORT`, resolved against `process.cwd()`, when that env var is set.
- `frontend/tests/e2e/*.spec.ts` (7 files, 40 tests total):
  - `admin.spec.ts` (6): `E2E-ADM-01`, `02`, `03`, `04`, `06`, `07`
  - `auth.spec.ts` (7): `E2E-AUTH-01`..`07`
  - `catalog.spec.ts` (4): `E2E-CAT-01`..`04`
  - `diagnosis.spec.ts` (5): `E2E-DIAG-01`, `02`, `03`, `05`, `07`
  - `history.spec.ts` (4): `E2E-HIST-01`, `02`, `03`, `06`
  - `home-system.spec.ts` (7): `E2E-HOME-01`..`04`, `E2E-SYS-01`, `02`, `04`
  - `profile.spec.ts` (7): `E2E-PROF-01`..`04`, `E2E-PROF-AGRI-01`..`03`

### 5.2. Testcase Metadata Convention & Static Parity
Every test in `frontend/tests/e2e/*.spec.ts` MUST declare its testcase ID and priority via Playwright's native `tag` option, with the test title equal to the existing `selector` in `config/cases/screen.json`:

```ts
test(
  'test_register_account_submits_payload_and_enters_home',
  { tag: ['@E2E-AUTH-01', '@P0'] },
  async ({ page }) => {
    // ...
  },
);
```

Why this convention:
- Native `@playwright/test` supports filtering by `--grep @P0` or `--grep @E2E-AUTH-01` and displays tags as clickable pills in `--ui` mode.
- `tools/testcase-workflow/tests/test_config_contracts.py` can statically parse all `*.spec.ts` files in Python stdlib (no Node subprocess required) to verify:
  - Zero Manual E2E IDs in `frontend/tests/e2e/*.spec.ts`.
  - Zero `waitForTimeout`, `page.pause`, or `.only(` occurrences.
  - Exact 1:1 bijection of `(case_id, priority, selector, source_test)` across `*.spec.ts`, `config/cases/screen.json`, `config/test-groups.json`, and `docs/reports/AGRI-145/frontend_e2e_test_specification.md`.
  - The parser is a stdlib regex with `re.S`, so it accepts declarations that Biome splits across several lines.

### 5.3. `tools/testcase-workflow/` Updates
- `config/cases/screen.json`: Update `source_test` on the 40 `E2E-*` entries from `frontend/tests/browser/e2e/test_*.py` to `frontend/tests/e2e/*.spec.ts` (keeping `id`, `tab`, `selector`, `runner: "playwright"`, and all other metadata unchanged).
- `config/test-groups.json`: Update `groups.playwright`:
  - `command`: `"pnpm.cmd"` (matching `groups.screen`, resolved cross-platform by `executors.py`).
  - `args`: `["exec", "playwright", "test"]`.
  - `prerequisites`: `["write_access", "pnpm_install", "playwright_browsers", "frontend_running"]` (descriptive metadata only; no Python code reads it).
  - `artifact_globs`: `[".cache/playwright-test-results/**/*", ".cache/playwright-report/**/*"]` (replacing the stale `frontend/playwright-artifacts/**/*`).
  - `timeout_seconds`: keep `300` unless the measured full-suite run exceeds 240 s.
  - `case_ids`: unchanged (exact 40 `E2E-*` IDs).
- `tcworkflow/runners/executors.py`:
  - `_runner_report_command` no longer appends `--json-report` for playwright; `_playwright_report_path` and the explicit-report branch are removed.
  - For `group == "playwright"` in `run_group`: always run in a temp dir and pass `PLAYWRIGHT_JSON_REPORT=<tmp>/playwright-results.json` via subprocess `env`, **overriding** any inherited value. A crashed or aborted run therefore leaves no file and fails with `"Playwright JSON report not produced"`; old reports are never read.
  - For `runner == "playwright"` in `run_case`: replace `["python", "tests/browser/e2e/run_suite.py", "--case", case["id"]]` with `[pnpm_exec, "exec", "playwright", "test", "--grep", f"@{case['id']}(?![0-9A-Z-])"]` (`pnpm.cmd` on Windows, `pnpm` elsewhere). The lookahead keeps `@E2E-AUTH-01` from matching `@E2E-AUTH-010`. Pass the temp `PLAYWRIGHT_JSON_REPORT` and `PLAYWRIGHT_REPORT_DIR=.cache/playwright-report-case/<case_id>` and `PLAYWRIGHT_OUTPUT_DIR=.cache/playwright-test-results-case/<case_id>` via `env`, so a single-case run never overwrites the full-suite HTML report or raw artifacts. The existing `matches == 1` check stays.
- `tcworkflow/runners/reports.py`: **JSON schema remains unchanged** (`read_playwright_report` and `parse_playwright_group` still read `{ cases: [{ id, test, status, detail }] }`), and update the non-live per-case `command` string in `parse_playwright_group` from `python tests/browser/e2e/run_suite.py --case {case_id}` to `pnpm exec playwright test --grep @{case_id}`.
- `tests/test_config_contracts.py`, `tests/test_case_runners.py`, `tests/test_browser_reports.py`:
  - Update `test_config_contracts.py` to scan `frontend/tests/e2e/*.spec.ts` instead of `frontend/tests/browser/e2e/test_*.py`.
  - Update `test_case_runners.py` to assert `PLAYWRIGHT_JSON_REPORT` env propagation (including overriding an inherited value) instead of the `--json-report` CLI arg, the exact `--grep` pattern, and the missing-report failure.
  - Update `test_browser_reports.py` to remove its direct import of deleted `e2e.run_suite`.

### 5.4. Python Cleanup & `AGRI-211` Branch Disposition (Decided: Replace on `AGRI-211-playwright-report-e2e`)
- **Remove** the 7 migrated Python automated E2E files (`frontend/tests/browser/e2e/test_*.py`) and `frontend/tests/browser/e2e/run_suite.py` once all 40 TypeScript specs pass.
- **Keep** `frontend/tests/browser/e2e/live_*.py`, `run_live_suite.py`, `support.py`, `browser_results.py`, and `frontend/tests/browser/not_found.py` so `LIVE-*` real-system journeys and standalone browser scripts continue working.
- **Replace uncommitted `AGRI-211` Python HTML report work on `AGRI-211-playwright-report-e2e`** (destructive; requires an explicit user yes at execution time):
  - First back up the uncommitted Python diffs: `git diff -- frontend/tests/browser/e2e/support.py frontend/tests/browser/e2e/browser_results.py frontend/tests/browser/e2e/run_suite.py > .cache/agri211-python-report.patch`.
  - Delete `frontend/tests/browser/e2e/html_report.py`, `frontend/tests/browser/test_playwright_report.py`, and `docs/plans/2026-12-10-agri-211-playwright-report.md`.
  - Revert the Python-only HTML report hooks in `frontend/tests/browser/e2e/support.py` and `frontend/tests/browser/e2e/browser_results.py` back to their `HEAD` state so `LIVE-*` remains clean. Leave the unrelated uncommitted line-budget hunks untouched.
  - Update the report README and task log of the confirmed Jira key (see §3) to reflect the `@playwright/test` migration and native Playwright HTML report + UI Mode delivery.

### 5.5. CI & Documentation Updates
- `.github/workflows/testcase-workflow.yml` (`playwright-contract` job):
  - Remove `python -m pip install playwright && python -m playwright install --with-deps chromium`.
  - Add `pnpm exec playwright install --with-deps chromium` inside `frontend/` after `pnpm install --frozen-lockfile`.
  - Keep `PLAYWRIGHT_REPORT_DIR: ${{ github.workspace }}/.cache/playwright-report`, `AGRIVISION_RESULT_DIR: .cache/test-results/playwright`, `E2E_BASE_URL: http://127.0.0.1:3000`, and both artifact uploads (`testcase-playwright-results` and `testcase-playwright-report`). Add `.cache/playwright-test-results` to the `testcase-playwright-results` paths so failure traces and videos are kept.
- Docs and rules that still reference `run_suite.py`, `@case_meta`, or `html_report.py`:
  - `docs/reports/AGRI-145/frontend_e2e_test_specification.md` (runner commands / source file paths).
  - `.agents/rules/testcase_workflow_rules.md` (`frontend/tests/e2e/*.spec.ts`, `tag: ['@E2E-*', '@P*']`, title equals `selector`, instead of `@case_meta` in `test_*.py` and the `run_suite.py` bijection note).
  - `.agents/rules/directory_structure.md` (add `frontend/tests/e2e/` beside `frontend/tests/browser/e2e/`).
  - `docs/notes/production_test_automation_guide.md`, `TESTING.md`, and `frontend/tests/README.md` (new layout and `pnpm test:e2e*` commands).
  - Historical task logs, past plans, and past AGRI-145 reports stay unchanged.

## 6. Left to the Builder

- Internal TypeScript typing of the ported stub and factories, as long as names, defaults, status codes, response bodies, and side effects match `HEAD:support.py`.
- Exact regex in `test_config_contracts.py`, as long as it enforces all 4-way parity checks, accepts multi-line declarations, and rejects duplicates, missing tags, `waitForTimeout`, `page.pause`, and `.only(`.
- Raising `workers` locally or in CI later, only if all 40 tests stay isolated per context and pass deterministically.
- Verification commands and sequencing across `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm test:e2e`, `workflow.py run playwright`, `workflow.py sync --dry-run`, and `unittest discover -s tools/testcase-workflow`.
