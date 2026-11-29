# AGRI-145 — Tools structure refactor acceptance

- **Verified:** 2026-11-28 20:31 +07:00, branch `AGRI-145-testcase-design-demo`, local Windows/Python 3.15; controlled Sheets transport only, no live writes, staging, commits or pushes.
- **DoD:** All four implementation phases and applicable local gates completed in order. The requested raw 57-unchanged gate conflicts with the pre-existing unpublished snapshot; the exception and separate zero-change proof are recorded below.
- **Design:** [tools_structure_assessment.md](tools_structure_assessment.md); [task log](../../task-logs/AGRI-145/AGRI-145-testcase-workflow.md); [runtime/test guide](../../../tools/testcase-workflow/README.md).

## Measured before/after

Counts include all physical `.py`/`.json` files under `tools/testcase-workflow/`, excluding bytecode. JSON counts include ignored `config/state.json` through GĐ 2; from GĐ 3 the state lives outside the tool. Source JSON excludes that generated state. Soft limits guide review, hard limits pass without an allowlist.

| Snapshot | Python files | JSON files | Largest Python (lines) | Largest test | Largest helper | Largest source / all JSON (lines) | Tests |
|---|---:|---:|---:|---:|---:|---:|---|
| Baseline | 22 | 6 | 908 | 908 | — | 1,260 / 5,281 | 120 pass, 1 error |
| GĐ 1 | 33 | 6 | 438 | 437 | 382 | 1,260 / 5,281 | 121/121 pass |
| GĐ 2 | 39 | 6 | 438 | 436 | 382 | 1,260 / 5,281 | 121/121 pass |
| GĐ 3 | 40 | 7 | 438 | 436 | 382 | 854 / 854 | 128/128 pass |
| GĐ 4 | 40 | 7 | 438 | 436 | 382 | 854 / 854 | 131/131 pass |

Baseline discovery found all 121 tests; one existing Git fixture errored with `missing config value GIT_CONFIG_VALUE_0`. An isolated reproduction showed Windows environment restoration after `patch.dict(os.environ)` exposed inherited dynamic Git config without its value. The disposable Git fixture now neutralizes `GIT_CONFIG_COUNT` and passes without changing runtime Git behavior. All 121 original test method names remain; GĐ 3 adds 7 tests and GĐ 4 adds 3 (two guards plus their boundary/negative proof).

`workflow.py` is **68** lines, `validate_results.py` **32**, `verify_publish_revision.py` **39**. Largest runtime is `tcworkflow/sheets/summary.py` (**438**); largest suite is `tests/test_sheets_client.py` (**436**); largest helper is `tests/helpers/csharp_selector.py` (**382**). The shared Sheets engine is **212** lines and separates grid/metadata transport from fixture-specific Manual E2E observation hooks.

## Exit gates

| Gate | GĐ 1 | GĐ 2 | GĐ 3 | GĐ 4 |
|---|---|---|---|---|
| Compile all Python | PASS | PASS | PASS | PASS |
| Full original CI discovery, no skips | 121/121 | 121/121 after each package | 128/128 | 131/131 |
| Original dry-run stdout | Identical | Identical | Identical | Identical |
| No root tests; suite/helper budgets | PASS | PASS | PASS | PASS + automated guards |
| Runtime <=450 / CLI <=200 | Existing runtime preserved | PASS | PASS | PASS |
| Registry/validator stdlib boundary | N/A | AST + `python -S` PASS | `python -S` file/directory PASS | AST + blocked-import probe PASS |
| Legacy/split/staged/untracked Git and new cache | N/A | Existing tests pass | PASS | PASS |
| Automated/manual ID overlap | Existing contract passes | Existing contract passes | 0 | 0 |
| Whitespace diff | PASS | PASS | PASS | PASS |

All commands retained their CI CLI paths. GĐ 2 real `run screen` from the repository root and `frontend/` passed **9/9 Vitest each** (2 mapped cases and `RUN-screen` Passed); local state was restored after the probe. `verify_publish_revision.py` passed all **4** controlled current/stale/error/ref-name scenarios; no successful remote-main authorization is claimed for this feature branch.

GĐ 3 verifies alphabetical file merging, legacy file support, cross-file duplicate rejection, all **57** historical cases retained across the Git layout transition, staged/untracked selection, new-cache atomic writes and exclusive locking/release. `validate_results.py --expected-cases tools/testcase-workflow/config/cases` validates **56** runner-result records using only stdlib. The viewpoint record has no runner.

GĐ 4 guards reject a temporary root test and files one line over the CLI/runtime/test/helper/shared-engine limits (**201/451/551/451/351**), accept the exact limits (**200/450/550/450/350**), and remove all temporary fixtures. Directory rules now include tools in the opening scope/tree, Section 5 tools rules and Section 6 checklist. Manual E2E remains **10** IDs, automated E2E **40** IDs, overlap **0** across docs, registry, group configuration and browser sources.

## Baseline preservation and zero-change proof

The original real local snapshot contains **47** published cases. The current source registry contains **57**: dry-run reports **47 unchanged, 10 add, 0 deprecated** before and after every phase. No source testcase field was changed by the split: normalized dictionaries for all 57 IDs equal the saved original file. Sync explicitly retains its legacy API/viewpoint/screen output ordering while the loader reads case files alphabetically.

Original dry-run stdout SHA-256: `d88945a19f86dab5b5ac09db4dd107661981a7ea112580ccc9d5379eecfc0839` (UTF-8, normalized subprocess newlines). Every phase compares the complete stdout string, including list order. It would be incorrect to replace real publication history merely to report 57 unchanged.

A separate temporary state initialized from the complete pre-split source registry produced **57 unchanged / 0 add / 0 update / 0 deprecated**, and its bytes remained unchanged after dry-run. This proves the split itself creates no registry diff. It does not publish the 10 pending cases. The ignored real state moved byte-for-byte to `.cache/testcase-workflow/state.json`; `git check-ignore` confirms both old and new state paths are ignored.

## Reproduction and evidence

```powershell
python -m compileall -q tools/testcase-workflow
python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v
python tools/testcase-workflow/workflow.py sync --dry-run
python -S tools/testcase-workflow/validate_results.py <artifact-directory> --expected-cases tools/testcase-workflow/config/cases
python -m unittest discover -s tools/testcase-workflow -p 'test_verify_publish_revision.py' -v
git check-ignore tools/testcase-workflow/config/state.json .cache/testcase-workflow/state.json
git diff --check
git status -sb
```

Ignored local evidence is in `.cache/tools_refactor/`: `baseline_*`, `phase1_*`, `phase2_registry_*`, `phase2_sheets_*`, `phase2_runners_*`, `phase2_*`, `phase3_*`, `phase4_*`, original case/state copies and controlled result artifacts. Fresh size measurements use `len(path.read_text(encoding="utf-8").splitlines())` on every Python/JSON file; the complete final inventory follows. Logs and generated fixtures stay outside Git.

## Final Python/JSON inventory

| Path under `tools/testcase-workflow/` | Lines |
|---|---:|
| `config/cases/api.json` | 395 |
| `config/cases/screen.json` | 854 |
| `config/cases/viewpoint.json` | 19 |
| `config/naming-rules.json` | 6 |
| `config/runtime.json` | 6 |
| `config/sheets.json` | 54 |
| `config/test-groups.json` | 118 |
| `tcworkflow/__init__.py` | 1 |
| `tcworkflow/registry/__init__.py` | 1 |
| `tcworkflow/registry/loader.py` | 76 |
| `tcworkflow/registry/results.py` | 66 |
| `tcworkflow/registry/state.py` | 225 |
| `tcworkflow/runners/__init__.py` | 1 |
| `tcworkflow/runners/executors.py` | 318 |
| `tcworkflow/runners/http_checks.py` | 124 |
| `tcworkflow/runners/reports.py` | 393 |
| `tcworkflow/sheets/__init__.py` | 1 |
| `tcworkflow/sheets/client.py` | 404 |
| `tcworkflow/sheets/formulas.py` | 197 |
| `tcworkflow/sheets/rows.py` | 363 |
| `tcworkflow/sheets/summary.py` | 438 |
| `tcworkflow/sheets/sync.py` | 341 |
| `tests/__init__.py` | 1 |
| `tests/helpers/__init__.py` | 6 |
| `tests/helpers/csharp_selector.py` | 382 |
| `tests/helpers/fake_sheets.py` | 212 |
| `tests/helpers/fixtures.py` | 195 |
| `tests/helpers/manual_fixtures.py` | 220 |
| `tests/helpers/summary_fixtures.py` | 162 |
| `tests/helpers/sync_fixtures.py` | 196 |
| `tests/test_api_expansion_sync.py` | 283 |
| `tests/test_browser_reports.py` | 145 |
| `tests/test_case_runners.py` | 293 |
| `tests/test_cli_workflow.py` | 272 |
| `tests/test_config_contracts.py` | 210 |
| `tests/test_http_checks.py` | 80 |
| `tests/test_registry_loader.py` | 139 |
| `tests/test_runner_reports.py` | 323 |
| `tests/test_selector_guards.py` | 111 |
| `tests/test_sheets_client.py` | 436 |
| `tests/test_sheets_rows.py` | 383 |
| `tests/test_sheets_summary.py` | 424 |
| `tests/test_sheets_sync.py` | 395 |
| `tests/test_verify_publish_revision.py` | 44 |
| `validate_results.py` | 32 |
| `verify_publish_revision.py` | 39 |
| `workflow.py` | 68 |

## Focused test-quality review

Reviewed the changed registry/guard tests and the Sheets engine/fixture boundary against the QA guide. The original 121 methods and their assertions remain; no test is skipped or disabled. Repeated final discovery passes and a reverse-order **131/131** run (0 fail/error/skip) passed. Per-test timing was captured in ignored `phase4_timing.json`; the slowest test is the disposable Git transition, **2.419 seconds** on this run.

| Dimension | Reviewed source | Finding / evidence | Severity |
|---|---|---|---|
| Readability | `test_registry_loader.py`, `test_config_contracts.py` | Separate registry/CLI/cache cases and named contracts; no unresolved finding | None |
| Reliability | Git/cache fixtures and full discovery | Temporary repos/state, explicit Git environment isolation; reverse-order pass | None |
| Diagnostics | Duplicate-ID, lock and layout guards | Specific IDs/paths, exit codes and line budgets in assertions | None |
| Design | `helpers/fake_sheets.py`, `helpers/fixtures.py` | Shared grid transport, scenario observation in fixture hooks; no runtime import of tests | None |
| AI-authored test checks | New registry/guard cases | Missing behavior observed before runtime implementation; full original suite retained | None |
| Behavior/boundaries | Registry and guard suites | Duplicate rejection, Git transitions, missing directories, lock contention and exact/over line limits | None |

This is a focused review within the refactor, not a full coverage or mutation-score audit. The layout and size checks now run automatically in the existing workflow-smoke discovery.

## Verification limits

This is local structure/behavior acceptance. GitHub Actions, live Sheets, Docker/backend integration, full browser/live E2E, full application suites and coverage/mutation scores were not rerun for this refactor. Existing report entries remain historical evidence. No claim is made about production publication, CI success or Jira completion. Existing unrelated work was retained; nothing was staged, committed or pushed.
