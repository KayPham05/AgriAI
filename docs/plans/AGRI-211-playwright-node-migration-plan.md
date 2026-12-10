# Migrate Stubbed E2E Playwright Suite (`E2E-*`) to Node.js `@playwright/test` Implementation Plan

> **For agentic workers:** Implement this plan task by task with the local skills in `.agents/skills/` (`test-driven-development`, `coding-standards`, `qa-testing`, and `verification-before-completion` before claiming completion). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate all 40 stubbed automated browser E2E tests (`E2E-*`) from Python Playwright to Node.js/TypeScript `@playwright/test` with native UI Mode (`pnpm test:e2e:ui`), native HTML reports, and full `tools/testcase-workflow/` + CI parity, while keeping `LIVE-*` real-system journeys on Python Playwright.

**Architecture:** Place 7 TypeScript spec files (`frontend/tests/e2e/*.spec.ts`), a 1:1 port of `ApiStub` + factories + fixtures (`frontend/tests/e2e/support/`), and a thin custom Playwright JSON reporter (`agrivision-json-reporter.ts`) inside `frontend/`. The custom reporter emits the exact `{ cases: [{ id, test, status, detail, duration_ms, attempts }] }` schema already consumed by `tools/testcase-workflow/tcworkflow/runners/reports.py`, keeping `LIVE-*` and Google Sheets sync untouched while replacing Python `test_*.py`, `run_suite.py`, and the uncommitted `AGRI-211` Python HTML report files.

**Tech Stack:** Node.js `^24.15.0`, pnpm `10.34.5`, TypeScript `^7.0.2` (`strict: true`), `@playwright/test` (exact pinned version, satisfies Next 16 peer `^1.51.1`), Biome `2.5.15`, Vitest `5.0.2`, Python 3.12 (`tools/testcase-workflow/` stdlib-only registry & unittest suite), GitHub Actions (`ubuntu-latest`).

**Spec:** [playwright_node_migration_design.md](../reports/AGRI-211/playwright_node_migration_design.md)

## Global Constraints

- Pinned frontend runtime: Node `^24.15.0`, pnpm `10.34.5`, TypeScript `^7.0.2` (`frontend/package.json`), `strict: true` (`frontend/tsconfig.json`, which already includes `**/*.ts`), Biome `2.5.15` (`frontend/biome.json`: single quotes, semicolons, 2-space indent, lineWidth 100, LF).
- Vitest isolation: `frontend/vitest.config.mts` includes `tests/**/*.test.{ts,tsx}`; Playwright specs MUST use `*.spec.ts` under `frontend/tests/e2e/`.
- Testcase workflow rules (`.agents/rules/testcase_workflow_rules.md`): edit `config/cases/screen.json` and `config/test-groups.json` in place (the `source_test` edit adds 0 lines); add zero new JSON files under `tools/testcase-workflow/config/` or `tests/helpers/`; keep `tcworkflow/registry/*`, `validate_results.py`, and `verify_publish_revision.py` stdlib-only (`python -S`).
- The working tree already contains an uncommitted, separate change that removes the 1,000-line case-JSON budget (`directory_structure.md`, `testcase_workflow_rules.md`, `tools/testcase-workflow/README.md`, `test_config_contracts.py`). This plan neither reverts nor extends it; leave those hunks as they are.
- Zero changes to any `E2E-*` testcase ID, `tab`, `summary_name`, `selector`, or `Manual E2E` (`overlap = 0` enforced). Each Playwright test title MUST equal the case's existing `selector` (the old Python method name).
- Forbid `waitForTimeout`, `page.pause`, `test.only`, and `describe.only` in all committed `frontend/tests/e2e/*.spec.ts` files.
- Keep `frontend/tests/browser/e2e/live_*.py`, `run_live_suite.py`, `support.py`, `browser_results.py`, and `frontend/tests/browser/not_found.py` working for `LIVE-*` and the standalone browser scripts.
- Cross-platform execution on Windows (PowerShell) and Ubuntu Linux (`ubuntu-latest`).
- Target server for every local Playwright run: production standalone build, started like CI (`pnpm build`, copy `.next/static` and `public` into `.next/standalone/`, then `node .next/standalone/server.js` with `HOSTNAME=127.0.0.1`, `PORT=3000`). This matches the reporter's `build_mode: next-production`.
- Do not carry `PLAYWRIGHT_JSON_REPORT` between steps: every manual run below sets it explicitly, and Step 4 of Task 5 removes it again.
- Jira scope: AGRI-211 currently describes the Python HTML report. Confirm with the user before Task 7 whether this migration stays on AGRI-211 or moves to a new key; never invent a key.
- Commit only when explicitly requested by the user (conventional format: `<type>(<scope>): AGRI-XXX <imperative description>` with the confirmed key).

## Review Focus

1. **Retried test emitting duplicate `cases[]` entries:** `retries` is `0` by default, but a local `--retries=N` run must still produce one record per `E2E-*` ID. `agrivision-json-reporter.ts` keeps only the final attempt's outcome (`attempts = retry + 1`); otherwise `parse_playwright_group` fails with `PlaywrightCoverageError`. *(Pinned in Task 1)*
2. **Missing or stale JSON report:** `executors.py` always passes a fresh temp-dir `PLAYWRIGHT_JSON_REPORT` to the subprocess (overriding any inherited value), so a crash or abort leaves no file and the group fails with `"Playwright JSON report not produced"` instead of reading old results. *(Pinned in Task 6)*
3. **Uncaught browser `pageerror` in any context:** If the app throws an unhandled runtime error while all assertions succeed, the test must fail in fixture teardown, for the default `page` **and** for every extra context/page created through the `newContext` fixture (multi-role ADM-01, multi-viewport ADM-03/HOME-03/SYS-01), matching Python `BrowserTestCase.new_context`. *(Pinned in Task 1)*
4. **Vitest/Biome/TypeScript boundary:** `pnpm test` (`vitest run`) must not execute `tests/e2e/*.spec.ts`, while `pnpm typecheck`, `pnpm lint`, and `pnpm format:check` must validate all new `frontend/tests/e2e/**/*.ts` and `frontend/playwright.config.ts` files. *(Pinned in Task 1 & Task 5)*
5. **Cross-platform `pnpm.cmd` normalization and exact single-case grep:** `executors.py:run_case` resolves `pnpm.cmd` on Windows / `pnpm` on Linux and uses `--grep "@E2E-AUTH-01(?![0-9A-Z-])"` so `@E2E-AUTH-01` never matches `@E2E-AUTH-010`. Do not use `|` or `^` in the pattern: `pnpm.cmd` runs through `cmd.exe`, which treats them as operators. *(Pinned in Task 6)*
6. **Readable failure detail:** Playwright error messages contain ANSI colour codes. The reporter strips them so `detail` (and the Sheets `actual` text produced by `_playwright_failure_detail`) stays plain text. *(Pinned in Task 1)*

---

### Task 1: Playwright Setup, Config, Custom JSON Reporter & Base Fixtures

**Files:**
- Modify: `frontend/package.json`, `frontend/pnpm-lock.yaml`
- Create: `frontend/playwright.config.ts`
- Create: `frontend/tests/e2e/support/agrivision-json-reporter.ts`
- Create: `frontend/tests/e2e/support/fixtures.ts`
- Test: `frontend/tests/tooling/agrivisionJsonReporter.test.ts`

**Interfaces:**
- Consumes: `@playwright/test` (`defineConfig`, `devices`, `test`, `expect`), `@playwright/test/reporter` (`Reporter`, `FullConfig`, `Suite`, `TestCase`, `TestResult`, `FullResult`).
- Produces:
  - `frontend/playwright.config.ts`: default export with `testDir: './tests/e2e'`, `testMatch: '**/*.spec.ts'`, `fullyParallel: false`, `workers: process.env.CI ? 1 : undefined`, `retries: 0`, `forbidOnly: !!process.env.CI`, one `chromium` project (`devices['Desktop Chrome']`, viewport `1280x900`, `reducedMotion: 'reduce'`), `baseURL` from `E2E_BASE_URL || BASE_URL || 'http://127.0.0.1:3000'`, `trace: 'retain-on-failure'`, `screenshot: 'only-on-failure'`, `video: 'retain-on-failure'`, `outputDir: '../.cache/playwright-test-results'`, reporters `list`, `['html', { outputFolder: process.env.PLAYWRIGHT_REPORT_DIR || '../.cache/playwright-report', open: 'never' }]`, and `./tests/e2e/support/agrivision-json-reporter.ts`. Optional `webServer` only when `PLAYWRIGHT_AUTO_START === '1'`.
  - `AgrivisionJsonReporter` (default export): writes `{ base_url, build_mode: 'next-production', browser: 'chromium-headless', viewport: '1280x900 (responsive: 768x900, 375x812)', api_mode: 'intercepted (ApiStub)', ai_mode: 'stubbed', total, passed, failed, skipped, cases }` atomically to `path.resolve(process.cwd(), process.env.PLAYWRIGHT_JSON_REPORT)` when that variable is set. Each case is `{ id, test, status, detail?, duration_ms, attempts }` where `test === testCase.title` (no file or describe prefix).
  - `fixtures.ts`: `test`, `expect`, `AUTH_STORAGE_KEY = 'leafai_auth_session'`, `injectSession(context, user, token = 'fixture-jwt-token')` (port of `inject_session`, using `context.addInitScript`), and fixtures:
    - `page` override: records `pageerror` and fails in teardown when any occurred.
    - `newContext(options?: { viewport?: ViewportSize; reducedMotion?: 'reduce' | 'no-preference'; fixedUtc?: Date }) => Promise<{ context: BrowserContext; page: Page }>`: port of `BrowserTestCase.new_context`; creates a context with `baseURL`, attaches `pageerror` to its first page and any page opened later (`context.on('page', …)`), installs `page.clock` when `fixedUtc` is set, and closes every created context and asserts zero page errors in teardown.

- [ ] **Step 1: Install `@playwright/test` and add npm scripts in `frontend/package.json`**

Run inside `frontend/`:
```powershell
pnpm add -D --save-exact @playwright/test@<version>
pnpm exec playwright install chromium
```
Choose `<version>` as the newest release that is at least two weeks old, satisfies `^1.51.1`, and record it in the task log. Add scripts:
- `"test:e2e": "playwright test"`
- `"test:e2e:ui": "playwright test --ui"`
- `"test:e2e:headed": "playwright test --headed"`
- `"test:e2e:report": "playwright show-report ../.cache/playwright-report"`

- [ ] **Step 2: Write failing unit tests for `AgrivisionJsonReporter` in `frontend/tests/tooling/agrivisionJsonReporter.test.ts`**

Use `// @vitest-environment node` and hand-built `TestCase`/`TestResult` stubs. Assert:
1. `writes Passed, Failed and Skipped records when PLAYWRIGHT_JSON_REPORT is set` — `id` comes from the `@E2E-*` tag without `@`; `test` equals the bare title; `passed -> Passed`, `failed`/`timedOut`/`interrupted -> Failed` with `detail`, `skipped -> Skipped`; counts match.
2. `deduplicates retried tests by case ID keeping only the final attempt` — `onTestEnd` twice for `@E2E-AUTH-01` (retry 0 `failed`, retry 1 `passed`) gives `cases.length === 1`, `status === 'Passed'`, `attempts === 2`. *(Review Focus #1)*
3. `records tests that never reported as Failed` — a test listed in `onBegin`'s `suite.allTests()` with no `onTestEnd` call gets `status: 'Failed'`, `detail: 'Test did not run to completion'`.
4. `strips ANSI escape codes from detail`. *(Review Focus #6)*
5. `fails the run when a test has no @E2E-* tag or two tests share one` — `onEnd` returns `{ status: 'failed' }` and does not write the file.
6. `resolves a relative PLAYWRIGHT_JSON_REPORT against process.cwd() and writes atomically (tmp + rename)`.
7. `does not write any file when PLAYWRIGHT_JSON_REPORT is unset`.

- [ ] **Step 3: Run the unit test to verify it fails**

Run inside `frontend/`: `pnpm exec vitest run tests/tooling/agrivisionJsonReporter.test.ts`
Expected: FAIL (module `agrivision-json-reporter.ts` not found).

- [ ] **Step 4: Implement `frontend/tests/e2e/support/agrivision-json-reporter.ts`**

- `onBegin(config, suite)`: store `baseURL` and, for each `suite.allTests()`, the case ID from the first tag matching `/^@E2E-[A-Z0-9-]+$/`; collect configuration errors for missing or duplicate IDs.
- `onTestEnd(test, result)`: map the status, build `detail` from `result.errors` (message + stack, ANSI stripped with `/\u001b\[[0-9;]*m/g`) for non-passing results, set `duration_ms: Math.round(result.duration)` and `attempts: result.retry + 1`, and overwrite the record for that ID.
- `onEnd()`: when configuration errors exist, print them and return `{ status: 'failed' }`. Otherwise fill never-reported tests as `Failed`, and when the target is set, `mkdirSync(dirname(target), { recursive: true })`, write `${target}.tmp`, then `renameSync` to `target`.

- [ ] **Step 5: Implement `frontend/playwright.config.ts` and `frontend/tests/e2e/support/fixtures.ts`**

Implement exactly the interfaces above. Write the fixtures as Biome-clean code (no empty destructuring pattern; use `async ({ browser, baseURL }, use) => …`). Port `inject_session` from `git show HEAD:frontend/tests/browser/e2e/support.py` (lines 589–592), keeping the stored `{ token, user }` payload identical.

- [ ] **Step 6: Verify Task 1**

Run inside `frontend/`:
```powershell
pnpm exec vitest run tests/tooling/agrivisionJsonReporter.test.ts
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm exec playwright test --list
```
Expected: All Vitest tests pass (including the reporter tests), Vitest runs zero `*.spec.ts` *(Review Focus #4)*, zero TypeScript or Biome errors, and `playwright test --list` loads the config without errors.

---

### Task 2: Port `ApiStub`, Factories & Helpers 1:1 to TypeScript

**Source of truth:** `git show HEAD:frontend/tests/browser/e2e/support.py` (735 lines). The working-tree copy contains uncommitted AGRI-211 changes, and its line numbers differ.

**Files:**
- Create: `frontend/tests/e2e/support/factories.ts`
- Create: `frontend/tests/e2e/support/api-stub.ts`
- Create: `frontend/tests/e2e/support/page-helpers.ts`
- Test: `frontend/tests/tooling/apiStub.test.ts`

**Interfaces:**
- Consumes: `node:zlib` (`deflateSync`, `crc32` or a local CRC table), `@playwright/test` (`Page`, `BrowserContext`, `Route`).
- Produces:
  - `factories.ts` (HEAD lines 28–208): `CREATED_AT = '2026-10-21T00:00:00Z'`, `pngBytes(width = 224, height = 224): Buffer`, `makeUser`, `makePlant`, `makeDisease`, `makePair(plant, disease, className = 'Tomato___Early_blight', classIndex = 1)`, `makePredictionDto`, `makeHistoryItem`, `makeAgriculturalProfile`, with the same defaults and JSON shapes as the Python functions. Factories defined inside individual test modules stay with their spec: `makeMedicine`, `makeKnowledgeDoc` (`catalog.spec.ts`) and `makeAdminUserRow`, `makeAdminImageRow`, `makeAdminSessionRow` (`admin.spec.ts`).
  - `api-stub.ts` (HEAD lines 210–586): `RecordedRequest { method, path, query: Record<string, string[]>, headers, jsonBody }`, `type StubResponse = { status: number; json?: unknown; body?: string | Buffer; contentType?: string }`, and `class ApiStub` constructed from `Partial<ApiStubState>` with the same fields and defaults as Python: `user`, `plants`, `diseases`, `medicines`, `knowledgeDocuments`, `pairs` (defaulted from the first plant/disease), `history`, `predictionDetails`, `agriculturalProfiles`, `profilePredictions`, `adminUsers`, `adminImages`, `adminSessions`, `requests`, `twoFactorEnabled`, `nextPredictionSeq`, `nextProfileSeq`. Methods:
    - `on(method, path, handler: (route: Route, request: RecordedRequest) => Promise<void>)` (port of `on` / `custom_handlers`);
    - `dispatch(request: RecordedRequest): StubResponse` (pure port of `_handle` without custom handlers, including the final `200 []` fallback, `_filterCatalog`, `_filterAdmin`, `_paged`);
    - `mount(target: Page | BrowserContext): Promise<void>`: `target.route('**/api/**', …)` that records the request, runs a matching custom handler first, and otherwise fulfills `dispatch(...)`.
  - The stub does **not** implement login, register, captcha, or an admin overview endpoint; tests that need them register `stub.on(...)` handlers, as the Python tests do.
  - `page-helpers.ts` (HEAD lines 594–624): `readDialogCaptcha(page)` and `extractAuthToken(page)`.

- [ ] **Step 1: Write failing unit tests in `frontend/tests/tooling/apiStub.test.ts`**

Use `// @vitest-environment node`. Test:
1. `pngBytes(224, 224)` starts with the PNG signature and its IHDR width/height are `224x224`.
2. `dispatch` behaviour copied from Python:
   - `GET /api/plants?search=<name>` filters by the `search` query and returns the `_paged` shape.
   - `POST /api/predictions` without `authorization` returns `200` with a `guestToken` and does not change `history`; with `authorization` it returns `201` and inserts a history item at index 0.
   - `DELETE /api/predictions/:id` removes the item from `history`.
   - `PUT /api/admin/users/:id/status` updates `isActive` and `lockReason`.
   - `POST /api/admin/users/:id/logout-all` sets that user's `Active` sessions to `Ended` with `endedAt = CREATED_AT`.
   - An unknown `/api/...` path returns `200 []`.
3. `new ApiStub({ plants: [p], diseases: [d] }).pairs` equals `[makePair(p, d)]`.

- [ ] **Step 2: Run test to verify it fails**

Run inside `frontend/`: `pnpm exec vitest run tests/tooling/apiStub.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `factories.ts`, `api-stub.ts`, and `page-helpers.ts`**

Port branch by branch in the same order as `_handle`, so a reviewer can diff them side by side. Keep status codes, response bodies, and mutation side effects identical.

- [ ] **Step 4: Verify Task 2**

Run inside `frontend/`:
```powershell
pnpm exec vitest run tests/tooling/apiStub.test.ts
pnpm typecheck
pnpm lint
pnpm format:check
```
Expected: All tests pass, zero TypeScript/Biome errors.

---

### Task 3: Migrate Auth & Diagnosis Specs (`auth.spec.ts`, `diagnosis.spec.ts` — 12 Cases)

**Files:**
- Create: `frontend/tests/e2e/auth.spec.ts`
- Create: `frontend/tests/e2e/diagnosis.spec.ts`
- Reference (read-only): `frontend/tests/browser/e2e/test_auth.py`, `frontend/tests/browser/e2e/test_diagnosis.py`

**Interfaces:**
- Consumes: `test`, `expect`, `AUTH_STORAGE_KEY`, `injectSession`, `newContext` from `./support/fixtures`; `ApiStub` from `./support/api-stub`; factories and `pngBytes` from `./support/factories`; `readDialogCaptcha`, `extractAuthToken` from `./support/page-helpers`.
- Convention for every spec: `test('<exact selector>', { tag: ['@E2E-XXX-NN', '@Pn'] }, async (...) => { ... })`.
- Produces:
  - `auth.spec.ts` (7 tests):
    - `test_register_account_submits_payload_and_enters_home` — `['@E2E-AUTH-01', '@P0']`
    - `test_login_with_valid_credentials_and_captcha_enters_home` — `['@E2E-AUTH-02', '@P0']`
    - `test_logout_revokes_session_clears_storage_and_returns_intro` — `['@E2E-AUTH-03', '@P0']`
    - `test_login_rejects_wrong_captcha_and_invalid_credentials` — `['@E2E-AUTH-04', '@P1']`
    - `test_forgot_password_requests_recovery_code` — `['@E2E-AUTH-05', '@P1']`
    - `test_guest_is_redirected_from_protected_routes` — `['@E2E-AUTH-06', '@P2']`
    - `test_password_recovery_completes_reset_and_logs_in` — `['@E2E-AUTH-07', '@P1']`
  - `diagnosis.spec.ts` (5 tests):
    - `test_guest_diagnosis_completes_without_saving_account_history` — `['@E2E-DIAG-01', '@P0']`
    - `test_authenticated_diagnosis_saves_prediction_to_history` — `['@E2E-DIAG-02', '@P0']`
    - `test_high_confidence_disease_shows_details_top3_and_treatment` — `['@E2E-DIAG-03', '@P0']`
    - `test_healthy_leaf_shows_care_fallback_without_medication` — `['@E2E-DIAG-05', '@P1']`
    - `test_client_validation_rejects_invalid_empty_oversize_and_small_files` — `['@E2E-DIAG-07', '@P2']`

- [ ] **Step 1: Port `test_auth.py` -> `frontend/tests/e2e/auth.spec.ts`**

Preserve every assertion, `stub.on(...)` handler (register, login), recorded-request check, and storage check. Use web-first assertions (`await expect(locator).toBeVisible()`, `await expect(page).toHaveURL(...)`); no `waitForTimeout`, no `page.pause`.

- [ ] **Step 2: Port `test_diagnosis.py` -> `frontend/tests/e2e/diagnosis.spec.ts`**

Preserve every assertion, including upload buffers (`setInputFiles({ name, mimeType, buffer })`), Top-3 probabilities, the healthy fallback, and client validation cases.

- [ ] **Step 3: Run Playwright on `auth.spec.ts` and `diagnosis.spec.ts` against the standalone production server**

Start the server as described in Global Constraints, then run inside `frontend/`:
```powershell
$env:PLAYWRIGHT_JSON_REPORT = "..\.cache\e2e-task3.json"
pnpm exec playwright test tests/e2e/auth.spec.ts tests/e2e/diagnosis.spec.ts
Remove-Item Env:PLAYWRIGHT_JSON_REPORT
```
Expected: `12 passed`, and `..\.cache\e2e-task3.json` contains 12 `Passed` records whose `id`/`test` pairs match `screen.json`.

- [ ] **Step 4: Run TypeScript & Biome checks**

Run inside `frontend/`: `pnpm typecheck; pnpm lint; pnpm format:check`
Expected: PASS.

---

### Task 4: Migrate History, Catalog & Home/System Specs (`history.spec.ts`, `catalog.spec.ts`, `home-system.spec.ts` — 15 Cases)

**Files:**
- Create: `frontend/tests/e2e/history.spec.ts`
- Create: `frontend/tests/e2e/catalog.spec.ts`
- Create: `frontend/tests/e2e/home-system.spec.ts`
- Reference (read-only): `frontend/tests/browser/e2e/test_history.py`, `frontend/tests/browser/e2e/test_catalog.py`, `frontend/tests/browser/e2e/test_home_system.py`

**Interfaces:**
- Consumes: `./support/fixtures`, `./support/api-stub`, `./support/factories`, `./support/page-helpers`.
- Produces:
  - `history.spec.ts` (4 tests):
    - `test_history_list_loads_items_and_switches_list_and_card_views` — `['@E2E-HIST-01', '@P0']`
    - `test_history_detail_modal_fetches_snapshot_by_id` — `['@E2E-HIST-02', '@P0']`
    - `test_delete_history_item_with_confirmation_persists_in_stub_across_reload` — `['@E2E-HIST-03', '@P1']`
    - `test_history_handles_zero_one_and_multiple_records_empty_states` — `['@E2E-HIST-06', '@P2']`
  - `catalog.spec.ts` (4 tests; also holds `makeMedicine` and `makeKnowledgeDoc`):
    - `test_plants_catalog_search_and_detail_navigation` — `['@E2E-CAT-01', '@P0']`
    - `test_diseases_catalog_search_and_detail_navigation` — `['@E2E-CAT-02', '@P1']`
    - `test_medicines_catalog_filter_pagination_and_detail` — `['@E2E-CAT-03', '@P1']`
    - `test_knowledge_catalog_search_and_article_detail` — `['@E2E-CAT-04', '@P1']`
  - `home-system.spec.ts` (7 tests):
    - `test_home_hero_cta_buttons_navigate_to_diagnose_and_diseases` — `['@E2E-HOME-01', '@P1']`
    - `test_home_photo_tips_and_plant_guide_selection_navigates_to_plant_detail` — `['@E2E-HOME-02', '@P1']`
    - `test_home_responsive_viewports_have_no_horizontal_overflow` — `['@E2E-HOME-03', '@P2']`
    - `test_home_renders_cleanly_under_reduced_motion` — `['@E2E-HOME-04', '@P2']`
    - `test_responsive_navigation_desktop_bar_and_mobile_drawer_with_touch_targets` — `['@E2E-SYS-01', '@P1']`
    - `test_not_found_404_page_has_noindex_and_recovery_actions` — `['@E2E-SYS-02', '@P2']`
    - `test_about_page_loads_survives_reload_and_navigates_to_diagnose` — `['@E2E-SYS-04', '@P2']`

- [ ] **Step 1: Port `test_history.py` -> `frontend/tests/e2e/history.spec.ts`**
- [ ] **Step 2: Port `test_catalog.py` -> `frontend/tests/e2e/catalog.spec.ts`**
- [ ] **Step 3: Port `test_home_system.py` -> `frontend/tests/e2e/home-system.spec.ts`**

Create each extra viewport (`768x900`, `375x812`) and the non-reduced-motion context through the `newContext` fixture so page errors are still checked. Preserve the reduced-motion check, touch-target bounding-box assertions, and the 404 `noindex` meta assertion.

- [ ] **Step 4: Run Playwright on the 3 new spec files + TypeScript/Biome checks**

Run inside `frontend/`:
```powershell
pnpm exec playwright test tests/e2e/history.spec.ts tests/e2e/catalog.spec.ts tests/e2e/home-system.spec.ts
pnpm typecheck; pnpm lint; pnpm format:check
```
Expected: `15 passed`, zero TypeScript/Biome errors.

---

### Task 5: Migrate Profile & Admin Specs (`profile.spec.ts`, `admin.spec.ts` — 13 Cases) & Full 40/40 Suite Verification

**Files:**
- Create: `frontend/tests/e2e/profile.spec.ts`
- Create: `frontend/tests/e2e/admin.spec.ts`
- Reference (read-only): `frontend/tests/browser/e2e/test_profile.py`, `frontend/tests/browser/e2e/test_admin.py`

**Interfaces:**
- Consumes: `./support/fixtures`, `./support/api-stub`, `./support/factories`, `./support/page-helpers`.
- Produces:
  - `profile.spec.ts` (7 tests):
    - `test_update_user_full_name_and_reload_from_api_stub` — `['@E2E-PROF-01', '@P0']`
    - `test_upload_avatar_via_editor_modal` — `['@E2E-PROF-02', '@P1']`
    - `test_change_password_from_profile_security_settings` — `['@E2E-PROF-03', '@P1']`
    - `test_enable_email_two_factor_in_profile` — `['@E2E-PROF-04', '@P2']`
    - `test_create_agricultural_profile_submits_and_opens_detail` — `['@E2E-PROF-AGRI-01', '@P0']`
    - `test_edit_agricultural_profile_updates_ui_via_put` — `['@E2E-PROF-AGRI-02', '@P1']`
    - `test_link_diagnosis_prediction_to_agricultural_profile` — `['@E2E-PROF-AGRI-03', '@P1']`
  - `admin.spec.ts` (6 tests; also holds `makeAdminUserRow`, `makeAdminImageRow`, `makeAdminSessionRow`):
    - `test_admin_portal_blocks_guest_and_normal_user_and_allows_admin` — `['@E2E-ADM-01', '@P0']`
    - `test_admin_overview_charts_and_calendar_date_filters_using_mock_provider` — `['@E2E-ADM-02', '@P0']`
    - `test_admin_responsive_rail_and_mobile_navigation_across_views` — `['@E2E-ADM-03', '@P1']`
    - `test_admin_users_search_pagination_and_moderation_actions` — `['@E2E-ADM-04', '@P1']`
    - `test_admin_sessions_search_and_status_badges` — `['@E2E-ADM-06', '@P1']`
    - `test_admin_catalog_plant_crud_and_publication` — `['@E2E-ADM-07', '@P1']`

- [ ] **Step 1: Port `test_profile.py` -> `frontend/tests/e2e/profile.spec.ts`**
- [ ] **Step 2: Port `test_admin.py` -> `frontend/tests/e2e/admin.spec.ts`**

Notes:
- `E2E-ADM-01`: create the guest, user, and admin contexts with `newContext()`, each with its own `ApiStub`, just as `test_admin.py` does.
- `E2E-ADM-02`: `newContext({ fixedUtc: new Date('2026-10-21T05:00:00Z') })`, matching `fixed_utc=datetime(2026, 10, 21, 5, 0, tzinfo=timezone.utc)`.
- `E2E-ADM-03`: one `newContext({ viewport })` per mobile width.

- [ ] **Step 3: Run full 40/40 Playwright suite & verify HTML + JSON reports**

Run inside `frontend/`:
```powershell
$env:PLAYWRIGHT_JSON_REPORT = "..\.cache\e2e-full.json"
$env:PLAYWRIGHT_REPORT_DIR = "..\.cache\playwright-report"
pnpm test:e2e
```
Expected: `40 passed`, `..\.cache\playwright-report\index.html` exists, and `..\.cache\e2e-full.json` has `total: 40`, `passed: 40`, `failed: 0`, 40 distinct `id` values, and each `test` equal to the registry `selector`. Record the wall-clock duration; if it exceeds 240 s, raise `groups.playwright.timeout_seconds` in Task 6.

- [ ] **Step 4: Run full frontend static & Vitest checks, then clear the env vars**

Run inside `frontend/`:
```powershell
pnpm typecheck; pnpm lint; pnpm format:check; pnpm test
Remove-Item Env:PLAYWRIGHT_JSON_REPORT, Env:PLAYWRIGHT_REPORT_DIR
```
Expected: PASS (Vitest does not run `tests/e2e/*.spec.ts`; Biome and TypeScript clean). *(Review Focus #4)*

---

### Task 6: Integrate `tools/testcase-workflow/` (Config, Runner, Contracts & Unit Tests)

**Files:**
- Modify: `tools/testcase-workflow/config/cases/screen.json`
- Modify: `tools/testcase-workflow/config/test-groups.json`
- Modify: `tools/testcase-workflow/tcworkflow/runners/executors.py`
- Modify: `tools/testcase-workflow/tcworkflow/runners/reports.py`
- Modify: `tools/testcase-workflow/tests/test_config_contracts.py`
- Modify: `tools/testcase-workflow/tests/test_case_runners.py`
- Modify: `tools/testcase-workflow/tests/test_browser_reports.py`

**Interfaces:**
- Consumes: the `PLAYWRIGHT_JSON_REPORT` env contract from `agrivision-json-reporter.ts` and the `test(title, { tag: ['@E2E-...', '@P...'] }, ...)` convention.
- Produces:
  - `config/test-groups.json["groups"]["playwright"]`: `command: "pnpm.cmd"`, `args: ["exec", "playwright", "test"]`, `artifact_globs: [".cache/playwright-test-results/**/*", ".cache/playwright-report/**/*"]`, `prerequisites: ["write_access", "pnpm_install", "playwright_browsers", "frontend_running"]` (descriptive metadata only; no Python code reads it), unchanged `case_ids` (40 IDs), `timeout_seconds` per the Task 5 measurement.
  - `executors.py`:
    - `_runner_report_command`: the playwright branch returns the command unchanged and `directory / "playwright-results.json"` as the report path. It no longer appends `--json-report`.
    - Remove `_playwright_report_path` and the `explicit_report` / `prior_signature` path. Playwright always uses the temp dir, so the existing missing-file check produces `"Playwright JSON report not produced"`.
    - `run_group("playwright")`: `subprocess.run(..., env={**os.environ, "PLAYWRIGHT_JSON_REPORT": str(report)})`, always overriding any inherited value.
    - `run_case("E2E-*")`: `group = "playwright"`, `cwd = frontend`, `command = [pnpm_exec, "exec", "playwright", "test", "--grep", f"@{case['id']}(?![0-9A-Z-])"]`, and `env` with the temp `PLAYWRIGHT_JSON_REPORT` plus `PLAYWRIGHT_REPORT_DIR = ROOT / ".cache/playwright-report-case" / case_id` and `PLAYWRIGHT_OUTPUT_DIR = ROOT / ".cache/playwright-test-results-case" / case_id`, so a single-case run never overwrites the full-suite HTML report or raw artifacts. The existing `matches == 1` check stays.
  - `reports.py:parse_playwright_group`: the non-live per-case `command` becomes `f"pnpm exec playwright test --grep @{case_id}"` (schema unchanged).
  - `test_config_contracts.py`: replaces the `@case_meta` AST scan with a stdlib regex scan of `frontend/tests/e2e/*.spec.ts` that tolerates Biome's multi-line formatting (`re.S`: `test\(\s*'([^']+)'\s*,\s*\{\s*tag:\s*\[\s*'@(E2E-[A-Z0-9-]+)'\s*,\s*'@(P[0-2])'`). It asserts each title equals `selector`, each file equals `source_path`, priorities equal the specification, no duplicate IDs, no Manual IDs, and no `waitForTimeout` / `page.pause` / `.only(`.

- [ ] **Step 1: Update unit tests first (`test_case_runners.py`, `test_browser_reports.py`, `test_config_contracts.py`)**

Add or update assertions for:
1. `run_group("playwright")` runs `pnpm exec playwright test` without `--json-report`, passes a temp `PLAYWRIGHT_JSON_REPORT` in `env` even when `os.environ` already sets a different value, and reports `"Playwright JSON report not produced"` when the subprocess writes no file. *(Review Focus #2)*
2. `run_case("E2E-AUTH-01")` invokes `[pnpm_exec, "exec", "playwright", "test", "--grep", "@E2E-AUTH-01(?![0-9A-Z-])"]` with `PLAYWRIGHT_JSON_REPORT` and the per-case `PLAYWRIGHT_REPORT_DIR` in `env`, and uses `pnpm` on non-Windows. *(Review Focus #5)*
3. `test_config_contracts.py` covers the spec scan above, including a temp-fixture negative case for a multi-line `test(` declaration with a wrong selector.
4. `test_browser_reports.py` drops the `e2e.run_suite` import and test while keeping the `run_live_suite` and `read_playwright_report` tests.

- [ ] **Step 2: Run workflow tests to confirm expected failures before implementation**

Run from repo root: `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v`
Expected: FAIL only on the updated Playwright contract/runner assertions.

- [ ] **Step 3: Update `screen.json`, `test-groups.json`, `executors.py`, and `reports.py`**

- Update `source_test` on the 40 `E2E-*` objects in `config/cases/screen.json` (`test_admin.py -> admin.spec.ts`, `test_auth.py -> auth.spec.ts`, `test_catalog.py -> catalog.spec.ts`, `test_diagnosis.py -> diagnosis.spec.ts`, `test_history.py -> history.spec.ts`, `test_home_system.py -> home-system.spec.ts`, `test_profile.py -> profile.spec.ts`, all under `frontend/tests/e2e/`). Leave `selector` and every other field unchanged.
- Update `groups.playwright` in `config/test-groups.json`.
- Update `executors.py` and `reports.py` as specified.

- [ ] **Step 4: Run mandatory `tools/testcase-workflow/` verification & live Playwright group run**

With the standalone server running, run from repo root:
```powershell
python -m compileall -q tools/testcase-workflow
python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v
$env:AGRIVISION_RESULT_DIR = ".cache/test-results/playwright"
$env:E2E_BASE_URL = "http://127.0.0.1:3000"
$env:PLAYWRIGHT_REPORT_DIR = "$PWD\.cache\playwright-report"
python tools/testcase-workflow/workflow.py run playwright
python tools/testcase-workflow/workflow.py run-case E2E-AUTH-01
python tools/testcase-workflow/workflow.py run-case E2E-PROF-01
python tools/testcase-workflow/workflow.py sync --dry-run
```
Expected: all workflow unit tests pass; `run playwright` reports `40/40 Playwright E2E UI cases passed`; both `run-case` calls pass with `matches=1` (`E2E-PROF-01` must not match `E2E-PROF-AGRI-01`); `sync --dry-run` shows zero additions, zero moves, and zero deprecations. Record any field updates it lists caused by `source_test`.

---

### Task 7: Clean Up Python Files & `AGRI-211` Drafts, Update CI & Docs, Final Verification

**Pre-condition:** Confirm the Jira key with the user (see Global Constraints) and get an explicit yes before the destructive revert in Step 1.

**Files:**
- Delete:
  - `frontend/tests/browser/e2e/test_admin.py`
  - `frontend/tests/browser/e2e/test_auth.py`
  - `frontend/tests/browser/e2e/test_catalog.py`
  - `frontend/tests/browser/e2e/test_diagnosis.py`
  - `frontend/tests/browser/e2e/test_history.py`
  - `frontend/tests/browser/e2e/test_home_system.py`
  - `frontend/tests/browser/e2e/test_profile.py`
  - `frontend/tests/browser/e2e/run_suite.py`
  - `frontend/tests/browser/e2e/html_report.py` (untracked)
  - `frontend/tests/browser/test_playwright_report.py` (untracked)
  - `docs/plans/2026-12-10-agri-211-playwright-report.md` (untracked)
- Revert to `HEAD` (after the backup in Step 1):
  - `frontend/tests/browser/e2e/support.py`
  - `frontend/tests/browser/e2e/browser_results.py`
- Modify:
  - `.github/workflows/testcase-workflow.yml` (`playwright-contract` job)
  - `docs/reports/AGRI-145/frontend_e2e_test_specification.md`
  - `.agents/rules/testcase_workflow_rules.md` (§3.2 and the `run_suite.py` bijection note near line 113)
  - `.agents/rules/directory_structure.md` (§ near line 139: add `frontend/tests/e2e/` next to `frontend/tests/browser/e2e/`)
  - `docs/notes/production_test_automation_guide.md` (lines ~207 and ~245)
  - `TESTING.md` (browser checks table: add `frontend/tests/e2e/` and `pnpm test:e2e`)
  - `frontend/tests/README.md` (add the Playwright Test commands)
  - `docs/reports/<confirmed key>/README.md`
  - `docs/task-logs/<confirmed key>/<existing-log>.md`

- [ ] **Step 1: Back up, delete, and revert**

```powershell
git diff -- frontend/tests/browser/e2e/support.py frontend/tests/browser/e2e/browser_results.py frontend/tests/browser/e2e/run_suite.py > .cache/agri211-python-report.patch
```
Then delete the files listed above and revert `support.py` and `browser_results.py` to `HEAD`. Do not touch the other pre-existing uncommitted hunks (the line-budget change). Verify that the remaining Python browser files compile and the LIVE runner still imports:
```powershell
python -m compileall -q frontend/tests/browser
python -c "import sys; sys.path.insert(0, 'frontend/tests/browser'); import e2e.run_live_suite"
```
Expected: exit code 0 for both.

- [ ] **Step 2: Update `.github/workflows/testcase-workflow.yml`**

In `playwright-contract`:
- Replace:
  ```yaml
  - name: Install browser test dependency
    run: python -m pip install playwright && python -m playwright install --with-deps chromium
  ```
  with:
  ```yaml
  - name: Install Playwright Chromium
    working-directory: frontend
    run: pnpm exec playwright install --with-deps chromium
  ```
- Keep `AGRIVISION_RESULT_DIR: .cache/test-results/playwright`, `E2E_BASE_URL: http://127.0.0.1:3000`, `PLAYWRIGHT_REPORT_DIR: ${{ github.workspace }}/.cache/playwright-report`, and both upload-artifact steps. Add `.cache/playwright-test-results` to the `testcase-playwright-results` upload paths so traces and videos of failures are kept.

- [ ] **Step 3: Update docs & rules**

- `frontend_e2e_test_specification.md`: source paths become `frontend/tests/e2e/*.spec.ts`; run commands become `pnpm test:e2e`, `pnpm test:e2e:ui`, `pnpm test:e2e:report`, and `pnpm exec playwright test --grep "@E2E-AUTH-01(?![0-9A-Z-])"`; all 40 IDs and priorities stay identical.
- `testcase_workflow_rules.md`: change the Playwright notes from `test_*.py` / `@case_meta` / `run_suite.py` to `frontend/tests/e2e/*.spec.ts` / `tag: ['@E2E-...', '@P...']` / title equals `selector`, and forbid `waitForTimeout`, `page.pause`, and `.only`.
- `directory_structure.md`, `production_test_automation_guide.md`, `TESTING.md`, `frontend/tests/README.md`: replace the `run_suite.py` references with the new layout and commands.
- Report README and task log: refresh the top status block and append a chronological `### [YYYY-MM-DD HH:MM +07:00]` entry (`Changed`, `Verified`, `Remaining`) per `.agents/rules/project_rules.md` §4, linking evidence instead of pasting output.

- [ ] **Step 4: Final verification pass (evidence before completion)**

Read `verification-before-completion` first. With the standalone server running, run from repo root:
```powershell
cd frontend; pnpm check:ci; cd ..
python -m compileall -q tools/testcase-workflow frontend/tests/browser
python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v
python tools/testcase-workflow/workflow.py run playwright
python tools/testcase-workflow/workflow.py sync --dry-run
rg -n --hidden "run_suite\.py|@case_meta|html_report" --glob '!.git/**' --glob '!.claude/**' --glob '!docs/task-logs/**' --glob '!docs/plans/**' --glob '!docs/reports/AGRI-211/playwright_node_migration_design.md' --glob '!docs/reports/AGRI-145/README.md' --glob '!docs/reports/AGRI-145/pr64_fixes.md'
git diff --check
git status --short
```
Expected: all checks pass; `40/40 Playwright E2E UI cases passed`; `sync --dry-run` shows zero additions, moves, and deprecations (same as Task 6); `rg` finds no stale references in current docs, rules, or code; `git status` shows no cache, report, or secret files.
