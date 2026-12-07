# Testcase Workflow Rules (`tools/testcase-workflow/`)

Operational rules for coding and managing testcases across `api`, `viewpoint`, and `screen` in `tools/testcase-workflow/`.
Read alongside [directory_structure.md](directory_structure.md) (§5 layout, dependency direction, line budgets),
[project_rules.md](project_rules.md) (Git/Jira/task logs), and [TESTING.md](../../TESTING.md) (§6 `api_manifest.json`, §9 auto/manual E2E).

---

## 1. Scope & Non-Duplication

- Layout, dependency direction, and line-size budgets are authoritative in `directory_structure.md` §5 — do not restate or weaken them here.
- This file governs **strict file allowlists & anti-sprawl gates**, **sheet-type CRUD (`api`, `viewpoint`, `screen`)**, **`tcworkflow/` & `tests/` hygiene**, and **mandatory verification**.

---

## 2. Canonical File Placement & Strict Anti-Sprawl Gate

### 2.1. Strict Allowlist (`tools/` & `tools/testcase-workflow/`)

| Directory | Required / Allowed tracked files | Forbidden |
|---|---|---|
| `tools/` (top level) | Approved tool directories (`tools/<tool-name>/` per `directory_structure.md` §5.1) | Loose standalone scripts, ad-hoc helpers, unapproved sibling dirs |
| `tools/testcase-workflow/` (root) | Thin CLIs (`workflow.py`, `validate_results.py`, `verify_publish_revision.py`), `README.md`, `requirements.txt` | Root `test_*.py`, one-off scripts, reports, caches, credentials |
| `config/` | **Exact allowlist:** `runtime.json`, `sheets.json`, `test-groups.json`, `naming-rules.json`, `cases/` | Any other tracked file, runtime state/locks (`state.json`, `state.lock`, `sheets-sync.lock`), temp/backup JSONs, secrets |
| `config/cases/` | **Required roots:** `api.json`, `screen.json`, `viewpoint.json`. **Allowed shards** (`REQUIRED <= actual <= ALLOWED`, enforced by `test_config_contracts.py`): `api_health.json`, `api_identity.json`, `api_prediction.json`, `api_catalog_content.json`. Each file holds a single `kind`. | Any unlisted `*.json`, task/PR/wave/ticket JSONs, backup/draft JSONs, duplicate IDs, Manual E2E cases |
| `tcworkflow/{registry,runners,sheets}/` | Cohesive runtime modules (`snake_case.py`) + `__init__.py` | Test code, CLI arg parsing, one-off migration scripts |
| `tests/` | Subsystem-named `test_*.py` + `__init__.py` | Per-PR/per-wave `test_*_sync.py`, `<80`-line standalone regression files when owning suite `<450L` |
| `tests/helpers/` | Shared Python test infrastructure (`>=2` callers or `>60L` reusable engine/parser) | Single-caller `make_<test>()` dumps and JSON files at any depth |

> **Hard Gate:** An unlisted `*.json` in `config/cases/` or a JSON file anywhere under `tests/helpers/` fails `tests/test_config_contracts.py`. Opening a new domain shard requires explicit user approval and updating `ALLOWED_CASE_FILES` (and `REQUIRED_CASE_FILES` if replacing a root file) in `test_config_contracts.py` and this rule together.

### 2.2. Banned Filename Patterns

Name every new file by **permanent domain or subsystem concern**.
- **Banned across `tools/testcase-workflow/{config/cases,tcworkflow,tests}/`** (the refactored `tests/test_api_expansion_sync.py` retains its existing path):
  `follow_up`, `expansion`, `wave`, `phase`, `pr<N>`, `agri_<N>`, `AGRI-<N>`, `*_baseline*.json`, `*_delta*.json`, `*_v2*`, `*_new*`, `*_temp*`, `*_backup*`, `*_copy*`, `*_old*`, `*_draft*`.
- **Additionally banned in `config/cases/` and `tests/`:** task/wave-oriented `*_split*` and `*_batch*` names (runtime modules such as `tcworkflow/sheets/batching.py` remain allowed when naming a genuine technical concern).

### 2.3. Edit-in-Place-First Decision Tree

1. **Routine testcase Add / Edit / Delete = 0 new files** in `tools/testcase-workflow/`. Update the owning allowlisted domain JSON in `config/cases/`, `config/test-groups.json` (when runner-grouped), the owning external test/manifest/doc, and existing contract/unit tests in place.
2. **Use structural assertions.** Routine registry changes are verified through group membership, selector validity, metadata checks, distinct IDs, and `overlap = 0`. Keep the publication tests in `tests/test_api_expansion_sync.py` independent of live registry counts so routine CRUD can leave their fixtures alone.
3. **Domain shard rules (`config/cases/*.json`):**
   - **Single `kind` per file** (`api*.json`, `screen*.json`, `viewpoint*.json`).
   - **Tab placement:** Keep each new tab in one domain shard. Place new API cases in the canonical domain shard (`api_identity.json` for auth/admin/user-profile/change-password, `api_catalog_content.json` for catalog/knowledge/medicines/profiles, `api_prediction.json` for prediction/history/image/guest-save, `api_health.json` for health). This also applies to new cases on tabs that already have cases in `api.json`.
   - **Alphabetical load order:** `load_cases()` reads `sorted(config/cases/*.json)`. Moving an existing case across JSON shards while keeping `id` and `tab` identical does **not** trigger `[Moved]` on existing Sheets rows, but changes fresh-sheet tab/row insertion order and which case supplies `summary_name` / detail headers.
   - **Deleting the last case in a file:** Deleting the last case of a **secondary domain shard** (`api_*.json`, future `screen_*.json`, `viewpoint_*.json`) MUST delete that empty file (allowed because `REQUIRED <= actual <= ALLOWED`; also prune it from `ALLOWED_CASE_FILES` if retiring the domain). Deleting the last case of a canonical kind root (`viewpoint.json`) may retain `{"cases": []}` so the root file stays discoverable.
   - **Planned `screen.json` split (only when nearing 1,000L):** Keep `screen.json` unsplit until the next batch of screen cases approaches the `directory_structure.md` §5.2 hard limit; when splitting, split strictly by domain (`screen_vitest.json` + `screen_e2e_<area>.json`) and update `ALLOWED_CASE_FILES` — **and `REQUIRED_CASE_FILES` if removing the root `screen.json`** — with user approval. Never create `screen_follow_up.json` or PR-named shards.
4. **Runtime, cache, lock, and credential hygiene:**
   - All runtime state and locks live in ignored `.cache/testcase-workflow/` (`state.json`, `state.lock`, `sheets-sync.lock`) and `$AGRIVISION_RESULT_DIR`.
   - Never create, edit, or stage legacy `config/state.lock`, `config/state.json`, `config/sheets-sync.lock`, `__pycache__/`, `*.trx`, or Service Account keys (`angelic-tracer-*.json`, `*service-account*.json`, `*google-credentials*.json`).

---

## 3. Sheet-Type CRUD Playbooks (`api`, `viewpoint`, `screen`)

### Common Invariants (All 3 Sheet Types)

- **Stable IDs:** Never rename an existing `id` casually. Sheets sync has no rename identity — renaming executes as **DELETE old ID + ADD new ID** (archives/orphans the old row, resets status to `Not run`, breaks groups/docs/history).
- **Protected & formatted tabs:**
  - Never target any tab matching `config/naming-rules.json["reserved_tabs"]` (`Report`, `Report bug`, `Overview`, `Template`, `Template Mẫu`, `Manual E2E`, `_AgriVision Sync State`) after `normalize_tab_name` + case-folding.
  - `tcworkflow/sheets/sync.py` blocks reserved tabs at runtime across **all three sources** — active registry (`cases`), `previous_cases` (`snapshot["cases"]` / local `state["cases"]` / git), and `pending_cases` (`snapshot["pending"]`) — **before the first Sheets write** (preventing both destination writes and archive writes to protected tabs like `Manual E2E`).
  - Keep tab names `<= 100` chars (`normalize_tab_name` truncates with a SHA1 suffix above 100) and match the enforced `(kind, runner)` tab pattern (`API-*`, `VP-*`, `WEB-*` / `WEB-E2E-*`).
  - Every case sharing a `tab` **MUST** have the exact same `summary_name` (the first loaded case wins).
- **Read-only infrastructure configs:** Do not modify `config/sheets.json`, `config/runtime.json`, or `config/naming-rules.json` for routine testcase CRUD.
- **Non-destructive Sheets sync:** Sync never calls `deleteSheet` or `deleteDimension` (legacy and Manual E2E tabs/rows are preserved). Live writes require explicit authorization, `AGRIVISION_WRITE_SHEETS=true`, and `--sheets`; never run local `sync --sheets` concurrently with CI `sheets-sync` on `main`.
- **Cross-workbook WAL:** Hidden tab `_AgriVision Sync State` lives **only in the `api` spreadsheet** and tracks all 3 kinds (`api`, `viewpoint`, `screen`).

---

### 3.1. `api` (`config/cases/api*.json` → API Spreadsheet, summary `Report bug`)

**Ownership & runner split:**
- **`runner: "dotnet"`** (grouped in `groups.api.case_ids`): place in the canonical domain shard (`api_health.json`, `api_identity.json`, `api_prediction.json`, `api_catalog_content.json`, or `api.json` for core/shared).
- **Live HTTP checks (`runner: "health"` / `"guest_prediction"`):** `executors.py:run_all()` dispatches dynamically by `runner`, **but** IDs `API-HEALTH-01` and `API-PRED-GUEST-01` are hardcoded in `tcworkflow/runners/http_checks.py` (ignores `case["id"]`), `.github/workflows/testcase-workflow.yml`, and `tests/test_config_contracts.py`. They **MUST NOT** be in `groups.api.case_ids`. Adding, renaming, or deleting live checks requires explicit scope + runner/CI/contract code changes (never JSON-only).

**ADD (`dotnet` case):**
1. Add/confirm a `public` `[Fact]` or `[Theory]` method with `[Trait("ApiCase", "<key>")]` in `backend/tests/AgriVision.ApiTests/Controllers/*.cs`, and register the route/key in `backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json` (`ApiManifestMappingTests` enforces case parity; `ApiManifestTests` enforces runtime route parity with Docker).
2. Add the case to its canonical domain `config/cases/api_*.json`: unique `id`, `kind: "api"`, valid `tab` (`API-<AREA>-<NN> <METHOD> <route>`), consistent `summary_name`, `execution: "Auto"`, `status: "Not run"`, `runner: "dotnet"`, exact `source_test`, unique `selector: "FullyQualifiedName=<Ns>.<Class>.<Method>"`, and `min_trx_matches` matching `[InlineData]` row count (`>= 1` non-bool int).
   - **Field hygiene:** Use non-empty strings for `name`, `expected_status`, `params`, `request_body`, `test_data`, `expected_body`, `expected_database`, and `test_selector`. Keep `name` distinct from `expected_body`. Use `"None"` when a new case has no parameters. Existing `params: null` values remain supported for compatibility with published cases.
3. Append `id` to `config/test-groups.json["groups"]["api"]["case_ids"]` (must equal `{runner == "dotnet"}`).
4. Check group membership, selector validity, and API field requirements with `tests/test_config_contracts.py`.
5. **Sheets behavior:** Duplicates `Template` if new tab, appends row, refreshes open-ended `COUNTIFS` (`C5:C11`) and `Report bug` dashboard (`=SUM` above `Total`).

**EDIT:**
- *Metadata/fields (same `id` & `tab`):* Edit the case in its owning shard. Sheets preserves manual metadata edits unless a cell matches a stale placeholder or the prior auto-generated value. A test artifact can replace the execution-result fields `status`, `execution`, `actual`, `evidence`, `run_id`, and `run_at`.
- *C# method rename / `[Theory]` row count change:* Sync `selector`, `source_test`, `min_trx_matches`, `[Trait("ApiCase")]`, and `api_manifest.json` together (under-matched TRX emits `Blocked`).
- *Tab move (same `id`):* Update `tab` & `summary_name` (and domain shard if appropriate). Sheets writes destination row first, prefixes old row's ID with `[Moved] `, and recalculates both tabs' `COUNTIFS` + `Report bug`.

**DELETE:**
1. Remove the case from its `config/cases/api_*.json` (delete secondary shard if now empty) and from `groups.api.case_ids`.
2. If deleting the backing C# test too: remove `[Trait("ApiCase")]` and remove its `ApiCase` key from the route's array in `api_manifest.json` — **never delete the route entry itself while the controller endpoint still exists** (`ApiManifestTests.Manifest_MatchesAllRuntimeControllerRoutes` enforces exact route parity).
3. Verify the remaining cases and group IDs with `tests/test_config_contracts.py`.
4. **Sheets behavior:** Row is **never deleted**; historical `status` stays intact, `execution` becomes `"N/A"`, `evidence` is prefixed with `"[Deprecated] Removed from cases.json; historical row retained."`, and `COUNTIFS` excludes `[Deprecated]*` rows (re-adding the same ID later resurrects the row).

---

### 3.2. `viewpoint` (`config/cases/viewpoint.json` → Viewpoint Spreadsheet, summary `Overview`)

**Ownership & runner split:**
- Lives in `config/cases/viewpoint.json` (split by domain `viewpoint_<domain>.json` only with allowlist approval if nearing size budget).
- **No `runner`** (omit `runner`), `execution: "N/A"`. **NEVER** add viewpoint IDs to `config/test-groups.json`; `validate_results.py --expected-cases` skips non-runner cases, and `workflow.py run-case <VP-ID>` raises `RuntimeError`.

**ADD:**
1. Verify `source_test` exists (e.g., `docs/notes/agri_test_viewpoints.md`).
2. Add the case to `config/cases/viewpoint.json`: unique `VP-*` `id`, `kind: "viewpoint"`, `tab` (`VP-<AREA>-<NN> <AreaName>`), `summary_name`, `name`, `expected`, `status`, `execution: "N/A"`, `source_test`, `requirement`.
   - **Silent-default hazard:** Explicitly set `system`, `major`, `middle`, `minor`, and `confirmation` for any non-Prediction viewpoint (`rows.py` otherwise silently defaults `system` → `"AgriVision AI"`, `major` → `"Prediction"`, `middle` → `"Upload ảnh"`, `minor`/`confirmation` → `expected`).
   - **Col-`G` regex hazard:** `viewpoint_table` matches `id` in col `G` (`ghi chú`) via word-boundary regex (`_matches_case_id`); never include another viewpoint's ID token in col `G` notes.
3. Verify the case with `tests/test_config_contracts.py`.
4. **Sheets behavior:** Duplicates `Template` if new tab, writes `A:G` with `raw=True`, appends row to `Overview` (`summary_mode: "list"`) with `#gid` link and aggregated status.

**EDIT:**
- *Fields (same `id` & `tab`):* Edit in place. Sheets uses strict cell-level `raw=True` updates only where sheet values match the prior snapshot; `id`, `no`, formulas, manual edits, and populated `Overview` col `C` (`Screen`) are never overwritten.
- *Tab move (same `id`):* Destination row is written and old detail row's ID is prefixed with `[Moved] `, **but `Overview` does NOT remove the old tab's row** — record manual `Overview` cleanup if moving a viewpoint tab.

**DELETE:**
1. Remove the case from `config/cases/viewpoint.json` (keep `{"cases": []}` if it was the last case in canonical `viewpoint.json`). Check `api`/`screen` `viewpoint` cross-references.
2. Verify the remaining cases with `tests/test_config_contracts.py`.
3. **CRITICAL Sheets behavior:** `tcworkflow/sheets/sync.py` **explicitly skips** archiving deleted `viewpoint_table` detail rows (the deleted detail row remains untouched on Sheets, while `_AgriVision Sync State` and local `state.json` drop/deprecate it). On `Overview` (`summary.py:393-426`):
   - If the tab **still has other active viewpoint cases**, `Overview` recalculates that tab's `status` and `remarks` from the remaining active cases.
   - If the tab has **no remaining active cases**, the stale `Overview` row is **not** removed — document required manual `Overview` + detail-row cleanup in the task log/handoff.

---

### 3.3. `screen` (`config/cases/screen.json` → Screen Spreadsheet, summary `Report`)

**Ownership, tab formats & strict `overlap = 0` with Manual E2E:**
- **`runner: "vitest"`** (`WEB-*`, grouped in `groups.screen`): tab format `WEB-<AREA>-<NN> <ScreenName>`.
- **`runner: "playwright"`** (`E2E-*`, grouped in `groups.playwright`): tab format `WEB-E2E-<AREA>` (prefer existing tabs); coupled 4-way with `frontend/tests/browser/e2e/test_*.py` and `docs/reports/AGRI-145/frontend_e2e_test_specification.md`.
- **Manual E2E (NEVER in `tools/testcase-workflow/config/`):** Managed exclusively in `docs/reports/AGRI-145/manual_e2e_test_cases.md` and the protected `Manual E2E` Sheet tab (`auto ∩ manual = ∅` across docs, E2E source, `config/cases/`, and `config/test-groups.json`; `Manual E2E` is blocked across active registry, snapshot, and pending journal in `sync.py` and `test_config_contracts.py`). `LIVE-*` journeys also stay outside `config/cases/` and `test-groups.json`.
- **CRITICAL template trap:** `config/sheets.json` uses `"WEB-DIAG-01 Diagnosis"` (a **live data tab**, not a blank `Template`) as `screen.template_tab`. Never rename/delete `"WEB-DIAG-01 Diagnosis"` or alter its headers (`A13:K14`) without updating `config/sheets.json`.

**ADD:**
1. *For `vitest`:* Ensure the test exists in `frontend/tests/.../*.test.tsx`, add the case to `config/cases/screen*.json` with `runner: "vitest"`, **repo-root-relative** `source_test` (`frontend/tests/...`), and substring `selector` matching the `it()`/`test()` title; add `id` to `groups.screen.case_ids` **AND ensure the `frontend/`-relative `.test.tsx` path (`tests/...`) is covered by `groups.screen.args`** (enforced by `test_config_contracts.py`; missing `args` coverage silently produces `Blocked` at runtime).
2. *For `playwright`:*
   - Add unittest method in `frontend/tests/browser/e2e/test_*.py` decorated with `@case_meta("<E2E-ID>", "<P0|P1|P2>")` (method name == `selector`; **forbid** `wait_for_timeout` and `page.pause`).
   - Add `<E2E-ID>` and matching `**P0/P1/P2**` priority to `docs/reports/AGRI-145/frontend_e2e_test_specification.md` (verify disjoint from `manual_e2e_test_cases.md`).
   - Add case to `config/cases/screen*.json` and append `<E2E-ID>` to `groups.playwright.case_ids` (`parse_playwright_group()` enforces exact 1:1 bijection with `run_suite.py`).
3. *Required `screen` fields:* `type in {"UI", "Function", "Validate"}`, `main_category`, `sub_category`, non-empty non-placeholder `precondition`, `steps`, `test_description` (`test_description != expected`), `execution: "Auto"`.
4. Verify the runner group and, for Playwright, the specification and source mapping with `tests/test_config_contracts.py`.
5. **Sheets behavior:** Duplicates `"WEB-DIAG-01 Diagnosis"` if new tab (clears rows `>=15`), strips stray `I8` conditional formatting, appends row, refreshes `C4:C11` + `G8:G10` `COUNTIFS`, updates `Report` dashboard + percentage row while keeping `Manual E2E` tab & `Report` row untouched.

**EDIT:**
- *Metadata/fields (same `id` & `tab`):* Edit in place. Sheets sync preserves manual metadata edits except for stale placeholders / prior auto values and authoritative execution-result fields (`status`, `execution`, `actual`, `evidence`, `run_id`, `run_at` when supplied by a test-result artifact, per `rows.py:224-265`).
- *Playwright priority/selector edit:* Sync `@case_meta`, `frontend_e2e_test_specification.md`, and `screen*.json` together.
- *Vitest title/file move:* Sync repo-root `source_test`, `selector`, and `frontend/`-relative `groups.screen.args` together.
- *Tab move (same `id`):* Same `[Moved] ` archive + dual-tab recalculation as `api` (never rename `"WEB-DIAG-01 Diagnosis"` and never target `"Manual E2E"`).
- *`Manual <-> Auto` E2E transition:*
  - **Manual → Auto:** First remove the ID from `docs/reports/AGRI-145/manual_e2e_test_cases.md`. Add it to `frontend_e2e_test_specification.md`, `frontend/tests/browser/e2e/test_*.py`, `config/cases/screen*.json`, and `groups.playwright.case_ids`. Record the required manual cleanup on the `Manual E2E` tab.
  - **Auto → Manual:** Reverse the steps; sync archives the old auto row as `[Deprecated]` (`execution: "N/A"`) and never writes to `Manual E2E` (add the manual row on Sheets manually, respecting the template row boundary).

**DELETE:**
1. Remove the case from `config/cases/screen*.json` and from `groups.screen.case_ids` (`vitest`) or `groups.playwright.case_ids` (`playwright`).
2. *For `vitest`:* Prune any `.test.tsx` path from `groups.screen.args` no longer referenced by remaining cases (unless explicitly retained).
3. *For `playwright`:* Remove the matching `@case_meta` test from `frontend/tests/browser/e2e/test_*.py` AND its row from `docs/reports/AGRI-145/frontend_e2e_test_specification.md` together. Never alter `manual_e2e_test_cases.md` unless explicitly requested.
4. Verify the remaining mappings with `tests/test_config_contracts.py`.
5. **Sheets behavior:** Non-destructive `[Deprecated]` + `execution="N/A"` + `COUNTIFS` exclusion; `Manual E2E` tabs and `Report` rows remain untouched.

---

## 4. Runtime Code, Test Hygiene & Contract Enforcement

- **Architecture & budgets:** Follow `directory_structure.md` §5.1–§5.2 (`CLI → runtime → registry`; `runners/` & `sheets/` siblings; stdlib-only `tcworkflow/__init__.py` & `tcworkflow/registry/*`; line caps). Additionally keep `validate_results.py` and `verify_publish_revision.py` stdlib-only (`python -S`), and keep optional `google-auth` lazily imported inside `tcworkflow/sheets/client.py`.
- **Files near the size limits:** Monitor `tcworkflow/sheets/summary.py`, `tcworkflow/sheets/client.py`, and `config/cases/screen.json` when editing them. Split by permanent concern or domain when a cap requires it.
- **Helper discipline (`tests/helpers/`):** Extend existing shared helpers (`fake_sheets.py:InMemorySheetsClient`, `csharp_selector.py`, `manual_fixtures.py`) before adding a new helper file. Never extract single-caller `make_<test_name>()` factories just to dodge test line caps, and never split a single-concern test file just to manufacture `>=2` helper callers.
- **Test & fixture hygiene:**
  - Do not spawn `<80`-line standalone `test_*.py` files for single bugfixes when the owning subsystem suite is below 450 lines.
  - Test sync behaviors (add, edit, move, deprecate, idempotency, GET budget, Manual E2E preservation) with compact **synthetic fixtures (2–6 cases)** decoupled from live `load_cases()` — never commit frozen full-registry `*.json` snapshots.
  - Prefer **structural invariants** (set equality, bijection, uniqueness, `overlap = 0`, selector validity, uniform `summary_name` per `tab`) over hardcoded wave counts.

### Enforced Automatically vs Manual Discipline

| Check | Automated Suite / Runtime | Manual Discipline Required |
|---|---|---|
| Root layout, Python caps, `config/cases/*.json <= 1,000L`, stdlib registry, `runners ↛ sheets` | **Python `workflow-smoke`** (`test_config_contracts.py`, `test_registry_loader.py`) | Also keep `sheets ↛ runners` and `tcworkflow ↛ CLI/tests` |
| **Strict Allowlist** for `config/` and case shards, no JSON under `tests/helpers/`, banned PR/wave filenames across `{config/cases,tcworkflow,tests}/`, single-`kind` per file | **Python `workflow-smoke`** (`test_config_contracts.py`) | Update `ALLOWED_CASE_FILES` (and `REQUIRED_CASE_FILES` if replacing a root) only with explicit user approval |
| Reserved tabs (incl. `Manual E2E` & `_AgriVision Sync State`, normalized/case-insensitive) | **Runtime `sync.py`** (active registry, `snapshot["cases"]`/state, `snapshot["pending"]`) **+ Python `workflow-smoke`** | Keep `WEB-DIAG-01 Diagnosis` template tab intact |
| `(kind, runner)` tab naming patterns (`API-*`, `VP-*`, `WEB-*`, `WEB-E2E-*`) | **Python `workflow-smoke`** (`test_config_contracts.py`) | Keep `naming-rules.json` aligned when introducing a new tab format |
| `groups.api == dotnet`, unique C# selectors and static `[InlineData]` counts, Playwright registry/group/specification/source bijection, `overlap = 0`, Vitest group parity and source path coverage | **Python `workflow-smoke`** (`test_config_contracts.py`) | Verify result counts at runtime for theories backed by dynamic data |
| `api_manifest.json` ↔ `[Trait("ApiCase")]` parity & runtime controller routes | **`.NET ApiTests`** (`ApiManifestMappingTests` no-Docker; `ApiManifestTests` **requires Docker**) | Never delete a route entry in `api_manifest.json` while the controller endpoint exists |
| API strings and consistent `summary_name` per workbook tab | **Python `workflow-smoke`** (`test_config_contracts.py`) | Use `"None"` for missing parameters in new cases |
| `viewpoint` detail fields and empty-tab `Overview` cleanup | **Manual / review** | Set explicit `viewpoint` columns and document manual cleanup when a tab loses its last case |

---

## 5. Mandatory Verification Checklist

Run from repository root before handoff or PR:

1. **Always required (every change under `tools/testcase-workflow/`):**
   ```powershell
   python -m compileall -q tools/testcase-workflow
   python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v
   python tools/testcase-workflow/workflow.py sync --dry-run
   git diff --check
   git status --short -- tools/testcase-workflow/
   ```
   - **Baseline:** `sync --dry-run` uses the Git SHA specified by `AGRIVISION_CASES_BEFORE_SHA` when local state has no previous cases. When verifying a shard move, use isolated local state, compare both registries by ID against the SHA immediately before the move, and confirm zero additions, moves, and deprecations.
2. **When touching `tcworkflow/registry/*`, `validate_results.py`, or result artifacts (stdlib-only check):**
   - Without a merged artifact dir (runs `python -S` isolation & `validate_results.py` temp-fixture checks directly):
     ```powershell
     python -m unittest discover -s tools/testcase-workflow -p 'test_registry_loader.py' -v
     ```
   - With a **merged** `<artifact-dir>` containing results for **all runner-backed cases** (`dotnet`, `vitest`, `playwright`, live HTTP, plus `RUN-api`/`RUN-screen`/`RUN-playwright` — `--expected-cases` enforces exact ID set equality):
     ```powershell
     python -S tools/testcase-workflow/validate_results.py <merged-artifact-dir> --expected-cases tools/testcase-workflow/config/cases --expected-id RUN-api --expected-id RUN-screen --expected-id RUN-playwright
     ```
3. **Scoped suite verification when CRUD modifies runner-backed cases:**
   - `api` (`dotnet`):
     - No-Docker mapping check: `dotnet test backend/tests/AgriVision.ApiTests/AgriVision.ApiTests.csproj --filter "FullyQualifiedName~ApiManifestMappingTests"`
     - Full route parity & API suite (**requires Docker** for Testcontainers PostgreSQL): `dotnet test backend/tests/AgriVision.ApiTests/AgriVision.ApiTests.csproj --filter "FullyQualifiedName~ApiManifestTests"` and `python tools/testcase-workflow/workflow.py run api` into a fresh `AGRIVISION_RESULT_DIR`.
   - `api` (live HTTP, only when live checks changed): `python tools/testcase-workflow/workflow.py run-case API-HEALTH-01` and `python tools/testcase-workflow/workflow.py run-case API-PRED-GUEST-01`.
   - `screen` (`vitest`): `python tools/testcase-workflow/workflow.py run screen`
   - `screen` (`playwright`, with frontend running at `E2E_BASE_URL`): `python tools/testcase-workflow/workflow.py run playwright`
4. **Before staging/commit (when explicitly authorized):**
   ```powershell
   git check-ignore -v angelic-tracer-477405-b6-4e7d814654bf.json tools/testcase-workflow/config/state.json tools/testcase-workflow/config/state.lock .cache/testcase-workflow/state.json
   ```
   Confirm zero credentials, zero lock/cache artifacts, zero unintended new files, and never run `workflow.py sync --sheets` unless explicitly authorized with `AGRIVISION_WRITE_SHEETS=true`.
