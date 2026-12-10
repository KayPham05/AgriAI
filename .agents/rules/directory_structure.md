# Directory Structure Rules

This document defines how to organize files and directories under `ai/`, `frontend/`, `tools/` and `docs/`.
Read it before creating any new file, directory, or report.

---

## 1. Layout

```text
AgriAI/
├── ai/
│   ├── data/              # Shared runtime: DataLoader, transforms, preprocessing
│   ├── tasks/
│   │   └── <agri_xx>/    # Task-specific offline scripts
│   │       └── scripts/
│   ├── tests/             # All AI tests, grouped by test level and concern
│   ├── configs/
│   ├── networks/          # convnext.py (training), dinov2_base_kd.py & gsmocnn_v8.py (serving)
│   ├── service/           # FastAPI app, DINOv2-Base KD (default) & GSMOCNN v8 (rollback) loaders
│   ├── utils/
│   ├── train.py
│   ├── evaluate.py
│   └── predict.py         # Legacy ConvNeXt-Tiny CLI
├── tools/
│   └── testcase-workflow/
│       ├── workflow.py          # Thin CLI; validate_results.py and verify_publish_revision.py alongside
│       ├── tcworkflow/          # registry/, runners/, sheets/ runtime packages
│       ├── config/cases/        # Tracked API and Screen registries
│       └── tests/               # Centralized suites and helpers/
├── docs/
│   ├── task-logs/         # Mandatory Jira completion reports
│   ├── reports/
│   │   └── <AGRI-XXX>/   # Technical evidence per task
│   ├── plans/
│   ├── notes/
│   ├── journals/
│   └── notebooks/
└── experiments/
    └── EXP-XXX/
```

---

## 2. Rules for `ai/`

User-approved layout on 2026-10-17 supersedes task-local test directories.

### 2.1. Runtime and offline source

- Shared runtime imported by train/evaluate/predict belongs in `ai/data/`,
  `ai/networks/`, `ai/utils/` or `ai/configs/`.
- `ai/data/` contains only `dataset.py`, `augmentations.py` and
  `image_preprocessing.py`; do not place scripts or tests there.
- Task-specific offline dataset scripts remain in `ai/tasks/<agri_xx>/scripts/`,
  with package markers in the task and scripts directories. Scripts use a main guard.
- Experiment scripts belong in `experiments/EXP-XXX/`.

### 2.2. All AI tests in `ai/tests/`

```text
ai/tests/
├── unit/
│   ├── data/
│   ├── inference/
│   ├── training/
│   └── tasks/agri_21/
├── integration/           # FastAPI with controlled model doubles
├── checkpoint/            # Explicit real-artifact acceptance tests
└── manual/                # Explicit hardware diagnostics
```

- Use package markers in every test directory so unittest discovery can recurse.
- Automated files use `test_*.py` and `unittest.TestCase`; the manual GPU diagnostic
  is `check_gpu.py` and runs only on request.
- Unit/HTTP integration tests use synthetic fixtures, not a real training dataset.
- Checkpoint tests run separately with verified local artifacts. Missing or wrong
  artifacts fail the explicit checkpoint run; do not label a skip as model acceptance.
- Keep tests out of `ai/tasks/*/tests` and out of the `ai/` root.

### 2.3. Imports and execution

Tests may import runtime modules and `ai.tasks.*.scripts.*`; runtime modules and
application entrypoints must never import test or offline task modules.
Set `PYTHONPATH` to the repository root and run from there:

```powershell
python -m unittest discover -s ai/tests/unit -t . -p "test_*.py"
python -m unittest discover -s ai/tests/integration -t . -p "test_*.py"
python -m unittest ai.tests.checkpoint.test_real_checkpoint -v
```

See `ai/tests/README.md` for artifact-backed and coverage commands. Python files use
snake_case; names must explain their purpose.

---

## 3. Rules for `docs/`

### 3.1. Directory selection

| Content | Directory | File name pattern |
|---|---|---|
| Jira task completion report | `task-logs/AGRI-XXX/` | `AGRI-XXX-<short-topic-or-member>.md` (never create `README.md` inside `task-logs/AGRI-XXX/`) |
| Technical evidence for a task | `reports/AGRI-XXX/` | `README.md` + detail files |
| Implementation plan | `plans/` | `AGRI-XXX-<member>-plan.md` |
| Shared technical notes | `notes/` | `<topic>.md` |
| Daily development journal | `journals/` | `<member>-YYYY-MM-DD.md` |
| Exploratory notebook | `notebooks/` | `0X_<topic>.ipynb` |

### 3.2. `reports/AGRI-XXX/` structure

Each task has exactly one directory under `reports/`. Its `README.md` must stay **short and simple** (status, key results/tables, source paths — no long prose or raw logs) and include:
- DoD status (complete or incomplete).
- Key results or metrics with their source files (short bullets or compact tables).
- Links to existing detail files in the same directory, if any.
- Paths to the related source code (under `ai/`, `backend/`, `frontend/`, etc.).

Keep `README.md` concise (typically 1–3 brief bullets or a compact table per update); do **not** create extra `.md` files unnecessarily just to dump verbose notes.

```text
docs/reports/AGRI-21/
├── README.md
├── assets/
└── *.md
```

### 3.3. File naming

- Describe content, not the action: `dataset_v1_2_resize.md`, not `resize_done.md`.
- Include the version or Jira key: `dataset_v1_1_exact_dedup.md`, not `dedup.md`.
- No arbitrary sequence numbers: `preprocessing_compliance.md`, not `01_report.md`.
- No vague names: never use `final.md`, `new.md`, or similar.

### 3.4. Source references and E2E/Manual separation

Every technical report must state the related source file and cite a concrete evidence source (CSV, JSON, or a specific run) for every metric. Do not record estimated or inferred numbers without evidence.

Automated E2E test specifications and Manual test cases/checklists **must never be placed in the same file**, from documentation (`docs/reports/AGRI-XXX/frontend_e2e_test_specification.md` vs `manual_e2e_test_cases.md`) to test source and workflow configurations (`frontend/tests/e2e/` for automated Playwright Test specs, `frontend/tests/browser/e2e/` for Python `LIVE-*` journeys, `tools/testcase-workflow/config/`). Keep testcase IDs strictly disjoint (`overlap = 0`) between automated E2E and manual test files/configs.

---

## 4. Rules for `frontend/`

User-approved centralized layout on 2026-10-17 supersedes colocated test files.

- Application source stays under `frontend/src/`; all Vitest files live under
  `frontend/tests/{unit,component,integration,tooling}/`.
- Shared setup is `tests/setup.ts`; test-only helpers live in `tests/helpers/`.
- Use `@/` for application imports and relative paths for test helpers. Preserve
  original asset locations under `src/assets/`; update filesystem paths after moves.
- Unit covers services/data/utilities/metadata, component covers isolated rendered
  UI, integration covers app/admin/diagnosis composition, tooling covers rule probes.
- Full test/coverage commands discover all groups; directory-filter commands run
  individual groups. Coverage includes production `src/**`, not test helpers.
- These are Vitest/Testing Library tests, not browser E2E. See
  `frontend/tests/README.md` for commands and environment boundaries.

---

## 5. Rules for `tools/`

For `tools/testcase-workflow/` testcase CRUD (`api`, `screen`), strict file allowlists, runner/Sheets coupling, and verification commands, read [testcase_workflow_rules.md](testcase_workflow_rules.md).

### 5.1. Placement and dependencies

- A tool root contains thin CLI entrypoints, `README.md`, dependency manifests,
  `config/`, its runtime package and `tests/`. Put all `test_*.py` under `tests/`
  with package markers so the existing unittest discovery command still recurses.
- Shared test fakes, parsers and fixture builders belong in `tests/helpers/`.
  Move a fake/harness there when it exceeds 60 lines or similar logic exists in
  two test files; short scenario-specific overrides can remain local.
- Keep generated state, reports and caches out of `config/`; use ignored
  `.cache/<tool-name>/`. `config/` contains tracked source configuration only.
- Imports flow from CLI to runtime packages to shared registry. Runtime must
  never import CLI or tests. Keep runners and Sheets as sibling packages; the
  CLI coordinates `run-all` execution followed by sync. For testcase-workflow,
  `tcworkflow/__init__.py` and
  all `tcworkflow/registry/*` use only Python stdlib plus registry modules: the
  CI result-summary validator runs without installing optional dependencies.
- Preserve disjoint automated and manual E2E IDs across documentation, source,
  registry and group configuration (`overlap = 0`). Manual-preservation fixtures
  may simulate Manual E2E tabs but must never enroll their IDs into automation.

### 5.2. Size budgets and split triggers

| File kind | Soft target (lines) | Hard limit (lines) | Split by |
|---|---:|---:|---|
| CLI entrypoint | 150 | 200 | Move business logic into the runtime package |
| Runtime module | 350 | 450 | Parsing, orchestration, reads or writes |
| `tests/test_*.py` | 400 | 550 | Tested concern or shared scaffolding |
| `tests/helpers/*.py` | 350 | 450 | Fixture domain; `fake_sheets.py` stays <=350 |
| `config/cases/*.json` | 600 | 1,000 | Domain or functional module |

Split before the hard limit when a fake/harness exceeds 60 lines or repeats in
two files, fixture setup exceeds 40% of a test file, or unrelated changes require
editing the same test file. Soft targets guide review; hard limits require a split.

### 5.3. Automated enforcement

`tools/testcase-workflow/tests/test_config_contracts.py` enforces no root test
files, Python size budgets and the 1,000-line case JSON limit in the existing
`workflow-smoke` discovery run. Its temporary fixtures accept exact limits,
reject one line over each budget and verify root-layout failures. They clean up
automatically. Temporary exceptions require an explicit allowlist with
a reason and confirmed Jira key; no exceptions are currently configured.

## 6. Pre-commit checklist

1. New Python file: classified under runtime/offline source or centralized tests per Sections 2 and 5.
2. New task/test directory: required package markers created; tests live under the owning `tests/` directory.
3. New documentation file: directory chosen per Section 3.1, name follows Section 3.3.
4. New task report: `docs/reports/AGRI-XXX/README.md` created before adding detail files.
5. All tests pass: `unittest discover` runs clean with no failures.
