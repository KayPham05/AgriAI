# AgriVision AI Working Rules

> Condensed rules covering naming, commits, pull requests, and task completion reports.

---

## 1. Naming Conventions

### 1.1. Jira Key

- Format: `AGRI-XXX`, for example `AGRI-23`.
- Every branch, commit, and pull request **MUST** include its Jira key.

### 1.2. Branch

```text
AGRI-XXX-<short-description>
```

- Keep the Jira key uppercase.
- Write the description in lowercase kebab-case without underscores or spaces.
- Keep the branch name short and specific.

| Correct | Incorrect |
|---|---|
| `AGRI-23-convnext-baseline` | `convnext` - missing Jira key |
| `AGRI-31-macro-f1-evaluation` | `AGRI_23_baseline` - uses underscores |
| `AGRI-42-fastapi-predict-endpoint` | `fix-bug` - unclear and missing Jira key |

### 1.3. Files by Language

| Area | Convention | Correct | Incorrect |
|---|---|---|---|
| Python | `snake_case.py` | `data_loader.py` | `DataLoader.py` |
| C# and .NET | `PascalCase.cs` | `PredictionController.cs` | `predictionController.cs` |
| React and TSX | `PascalCase.jsx/.tsx` | `DiseaseCard.jsx` | `disease_card.jsx` |
| Configuration | `snake_case.yaml/.json` | `class_mapping.json` | `ClassMapping.JSON` |
| Notebook | `0X_snake_case.ipynb` | `01_eda_dataset.ipynb` | `test.ipynb`, `final.ipynb` |

### 1.4. Experiments, Models, and Datasets

- Experiment ID: `EXP-XXX`, incremented sequentially and recorded in the corresponding `docs/reports/AGRI-XXX/README.md`.
- Model version: `convnext-tiny-v<major>.<minor>`, for example `convnext-tiny-v1.0`.
- Dataset version: `v<major>.<minor>`, for example `v1.0` or `v1.1`.

### 1.5. Web and mobile releases

Version web (including the backend and AI service) and mobile independently using [SemVer](https://semver.org/). Use `vX.Y.Z` for web and `mobile-vX.Y.Z` for mobile. Use decimal digits without leading zeros. Reserve production tags for approved releases. A web tag can trigger deployment even without a GitHub Release.

For each product, compare all changes since its last release and apply the highest applicable bump once. Reset lower components to zero.

| Bump | When | Example |
|---|---|---|
| MAJOR | Break a supported public contract, such as removing a required API field or dropping support for an existing deep link | `1.4.2` → `2.0.0` |
| MINOR | Add compatible functionality or deprecate a public feature | `1.4.2` → `1.5.0` |
| PATCH | Ship a compatible bug fix, security fix or internal improvement | `1.4.2` → `1.4.3` |

- During initial development use `0.Y.Z`. Bump Y for features or breaking changes and Z for compatible fixes. Start each product's stable releases at `1.0.0`. Docs, tests and CI alone require no product release.
- Never move, delete or reuse a published tag. Choose a version above every existing release tag for that product, including failed releases. Rollback does not reset the sequence.
- Keep the backend compatible with supported installed mobile versions. Introduce a compatible endpoint or transition path before retiring an old contract, even for a web major release.
- Match [Expo](https://docs.expo.dev/build-reference/app-versions/) `expo.version` to the numeric part of the mobile tag. Increment Android `versionCode` or iOS `buildNumber` for each new store upload on that platform. A rebuild of the same unreleased version only needs a new build number.

---

## 2. Commit Standard

### 2.1. Syntax

```text
<type>(<optional-scope>): AGRI-XXX <short-description>
```

- Follow Conventional Commits and place the Jira key at the start of the description.
- The scope is optional. Recommended scopes include `ai`, `docs`, `data`, and `api`.
- Omit the parentheses when no scope is used.

### 2.2. Allowed Types

| Type | Use |
|---|---|
| `feat` | Add a feature |
| `fix` | Fix a bug |
| `refactor` | Restructure code without changing behavior |
| `docs` | Update documentation only |
| `test` | Add or update tests |
| `chore` | Maintain configuration, dependencies, or `.gitignore` |
| `experiment` | Run an AI experiment or change hyperparameters |
| `style` | Change formatting without changing behavior |
| `perf` | Improve performance |
| `build` | Change the build system or dependencies |
| `ci` | Change CI or CD configuration |
| `revert` | Revert an earlier commit |

`experiment` is a project-specific extension. The remaining types follow `.agents/skills/git-commit/SKILL.md`.

### 2.3. Examples

Correct:

```text
feat(ai): AGRI-23 implement ConvNeXt-Tiny model definition
experiment(data): AGRI-24 add ColorJitter augmentation pipeline
test(ai): AGRI-31 add tests for Macro-F1 evaluation metric
```

Incorrect:

```text
update code                          # missing Jira key, type, and useful description
fix: update model                    # missing Jira key
AGRI-23 fix                          # not a Conventional Commit
feat(ai): AGRI-24 added and fixed... # combines work and does not use imperative mood
```

### 2.4. Principles

- Every commit **MUST** be atomic and contain one logical change.
- Use imperative mood and keep the subject under 72 characters when practical.
- Use either English or Vietnamese consistently within a commit.
- **MUST NOT** commit hand-off files (e.g. `HANDOFF.md`); keep them local and untracked.

---

## 3. Pull Requests

### 3.1. Required Conditions

- The title **MUST** contain the Jira key, for example `AGRI-23 Implement ConvNeXt baseline training`.
- The branch **MUST** start from `main` and target `main`.
- Authors **MUST NOT** approve their own pull requests.
- At least one reviewer from the relevant domain **MUST** approve the pull request.

### 3.2. Required Pull Request Template

```markdown
## Jira Issue
AGRI-XXX

## Loại thay đổi
<!-- Tick every type that applies. Ticking Bug fix requires the `bug` label and a complete Bug section. -->
- [ ] Bug fix
- [ ] Feature
- [ ] Refactor
- [ ] Documentation
- [ ] Test
- [ ] CI / tooling
- [ ] Experiment
- [ ] Chore

## Summary
[Briefly explain the purpose of the pull request]

## Changes
- Add module X to ai/
- Update API endpoint Y

## Bug
<!-- Fill every subsection when Bug fix is ticked; delete this section otherwise. -->
### Jira
<!-- Existing Jira Bug key, for example AGRI-123. Never invent a key. -->

### Root cause
<!-- What caused the bug, with file:line when known. -->

### Fix
<!-- How this pull request fixes it. -->

### Regression test IDs
<!-- Testcase IDs or test names that failed before the fix and pass after it. -->

### Evidence before fix
<!-- Failing CI run, Run History row or reproduction steps. -->

### Evidence after fix
<!-- Passing CI run or retest result. -->

## Testing
- [x] Unit tests for module X pass
- [x] Manual local verification completed

## AI Experiment Information
- Experiment ID: EXP-XXX
- Dataset Version: vX.X
- Primary Metric: Macro-F1 0.885

## Checklist
- [ ] Code runs locally without errors
- [ ] Linting and formatting pass
- [ ] Relevant tests are included
- [ ] The diff contains no secret, API key, or password
- [ ] Related documentation is updated
```

Omit the AI experiment section only when it does not apply.

The same template lives in `.github/pull_request_template.md`; change both together.

- Tick at least one option under `## Loại thay đổi`. Tick `Bug fix` only when the pull request fixes a bug; a feature pull request that contains `fix` commits keeps its own type.
- A pull request that ticks `Bug fix` or whose title starts with `fix:`, `fix(scope):`, `fix!:` or `fix(scope)!:` **MUST** carry the `bug` label and fill every `## Bug` subsection, with an existing Jira Bug key under `### Jira`. A `bug` label without `Bug fix` also fails. On other pull requests, delete the `## Bug` section; reviewers check this, the workflow does not.
- The `Bug fix PR` workflow (`.github/scripts/check_bug_pr.py`) enforces this on every open, edit, push and label change. It checks only the `AGRI-<number>` format; the reviewer confirms on Jira that the key is a real Bug. The check runs the pull request's own copy of the script, so reviewers inspect changes under `.github/` closely.

### 3.3. Review Ownership

| Pull Request Scope | Reviewer |
|---|---|
| `ai/` | Thanh Ngoc Huy, AI Lead, or Nguyen Quang Vinh, ML Engineer |
| `backend/` | Tran Trung Thong |
| `frontend/`, UI, or Data | Nguyen Pham Bao Khanh |

---

## 4. Ongoing Task Log & Completion Report

Before or together with pull request creation, every member **MUST** maintain a concise task log inside a directory named after the Jira key (never create `README.md` inside `docs/task-logs/AGRI-XXX/`):

```text
docs/task-logs/AGRI-XXX/AGRI-XXX-<short-topic-or-member>.md
```

Example: `docs/task-logs/AGRI-24/AGRI-24-vinh.md` or `docs/task-logs/AGRI-145/AGRI-145-testcase-workflow.md`.

### 4.1. Ongoing-Record Rules (Append-Only & Timestamped)

- **Keep `docs/reports/AGRI-XXX/README.md` short and simple:** Write only concise status, key results/tables, and relevant links/source paths (short bullets or a compact table per update). Avoid long prose or raw logs, and do **not** spawn extra `.md` files unnecessarily.
- **Top status block (max 4–5 lines, refreshable):** Keep `Owner`, `Branch`, `Report` link (`docs/reports/AGRI-XXX/README.md`), `Status` (`In Progress` | `Ready for PR` | `Done`), `Pull request`, and a one-line `Next / Blocker` at the top so readers see current state immediately. Only this summary header may be updated in place.
- **Append-only `## Log` (strictly chronological):** Write entries top-to-bottom from oldest to newest. **Never delete, squash, or rewrite past log entries** when adding a new update. Append a new entry at the bottom of `## Log`; if a prior entry needs correction, note the correction in a new timestamped entry (only broken links or file-path typos may be patched in place).
- **Mandatory date + hour timestamp:** Heading each entry **MUST** use local time with hours and minutes:
  `### [YYYY-MM-DD HH:MM +07:00] <Short action title>`
  (for example `### [2026-11-18 13:35 +07:00] Clean Sheets and verify full local suite`), so multiple updates on the same day stay distinct.
- **Short visual structure (`3–5` lines per entry):** Keep each entry to at most three bullets (`Changed`, `Verified`, `Remaining`). Never paste raw terminal output or long narratives; state exact checked counts/scopes (and any `Unrun`/`Blocked` scope) and link detailed evidence in `docs/reports/AGRI-XXX/README.md`.

### 4.2. Task Log Template

```markdown
# AGRI-XXX - <task-name>

- **Owner:** <name> | **Branch:** `AGRI-XXX-<short-description>` | **Pull request:** <link or pending>
- **Report:** [README.md](../../reports/AGRI-XXX/README.md) | **Status:** In Progress
- **Next / Blocker:** <1 concise line or None>

---

## Log (append-only; do not edit or delete past entries)

### [YYYY-MM-DD HH:MM +07:00] <Short milestone or batch title>
- **Changed:** `<path1>`, `<path2>` - <1 concise summary sentence>.
- **Verified:** `<command or scope>` passed (`X/Y`); Unrun/Blocked: `<scope or None>`.
- **Remaining:** <next concrete step or None>.

### [YYYY-MM-DD HH:MM +07:00] <Next update title>
- **Changed:** <what changed in this follow-up>.
- **Verified:** <fresh checks run after this change>.
- **Remaining:** <updated remaining work or None>.
```

The task log **MUST** be updated with the latest run/check before opening or updating a pull request and before moving the Jira issue to `Done`.

---

## 5. Submission Checklist

- [ ] Branch matches `AGRI-XXX-<short-description>`.
- [ ] Every atomic commit matches `<type>(<optional-scope>): AGRI-XXX <short-description>`.
- [ ] The task report exists inside `docs/task-logs/AGRI-XXX/` (without a `README.md`).
- [ ] The pull request uses the template and its title contains the Jira key.
- [ ] The correct domain reviewer is assigned.
- [ ] The diff contains no secret or credential.
