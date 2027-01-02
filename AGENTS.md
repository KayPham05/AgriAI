# AgriVision AI

Repository-wide guidance. Explicit user instructions take precedence; report any necessary deviation from repository rules.

## Project and runtime

- The Next.js 16 App Router frontend uses React 19 and `output: 'standalone'`. When starting `server.js` locally, copy `.next/static` and `public` into `.next/standalone/`. Use the Node and pnpm versions pinned in [`frontend/package.json`](frontend/package.json).
- Next.js proxies `/api/*` to the ASP.NET Core Web API (.NET 10) → PostgreSQL 16; FastAPI serves the DINOv2-Base KD tomato classifier by default (`ai/service/dinov2_base_kd.py`, `AGRIVISION_MODEL_VERSION=dinov2-base-kd`, rollback to `gsmocnn-v8` via `AGRIVISION_MODEL_VERSION=gsmocnn-v8`; out-of-scope images return `422 UNSUPPORTED_SPECIES`; the ConvNeXt-Tiny train/evaluate/CLI code remains for experiments and rollback). Since migration `TomatoOnlyCatalog`, the dataset `v1.4` catalog in the database holds tomato only (10 classes; plants whose names differ from the nine dataset names are kept); dataset `v1.4`, its 59-class mapping, splits, preprocessing, and metric semantics are still preserved for ConvNeXt-Tiny experiments.
- Apply migrations separately with `--migrate` before starting HTTP, which checks for pending schema changes. Preserve migration history and database volumes. Back up existing data before applying migrations. See the [Docker and database guide](docs/docker_database_guide.md).
- Private image storage uses Cloudflare R2 (`R2ImageStorage.cs`). Signed-in prediction images expire after 30 days. The explicit `--expire-images` command removes expired R2 objects and retains prediction history. Schedule it separately if needed. Guest prediction images are held temporarily in memory (`GuestPredictionStore.cs`) with a one-hour TTL. See the [Cloudflare R2 guide](docs/reports/AGRI-129/r2_storage.md).
- CI `compose-smoke` verifies real DINOv2-Base KD inference (asserting `modelVersion == "dinov2-base-kd"`) across FastAPI–Backend–Next.js, while Live System E2E verifies end-to-end tomato diagnosis flows (rollback `gsmocnn-v8`); automated backend integration tests exclude `Category!=RealCheckpoint&Category!=RealR2` unless real credentials/checkpoints are intentionally run.

## Work, rules, and verification

- Inspect branch, Git status, and relevant source before editing. Read [project rules](.agents/rules/project_rules.md), [directory rules](.agents/rules/directory_structure.md), [testcase workflow rules](.agents/rules/testcase_workflow_rules.md) (when working on `tools/testcase-workflow/` or testcase registries), `.agents/skills/README.md`, and complete `SKILL.md` files before acting (skill defaults never override repo rules or `DESIGN.md`). Choose skills with the "Skill sets by task" table in that README; for a `SKILL.md` over about 300 lines read its overview and the relevant sections rather than skipping it. Read `verification-before-completion` before claiming completion, writing to a non-isolated database, or proposing a commit. Run requested Codex reviews through `codex:rescue`, read-only by default.
- Use `coding-standards` for code changes and `git-commit` only when staging or committing is explicitly requested. Make the smallest complete change, preserve unrelated work, prefer readable typed code, and reuse existing modules/dependencies.
- Use `rg` (or `Select-String` on Windows) for searches. Batch independent reads; keep edits and dependent operations sequential. Ask only for missing decisions that affect scope; continue work already authorized.
- Backend integration and API route parity require Docker. Use `Category!=RealCheckpoint&Category!=RealR2` for the ordinary backend integration suite. Run real checkpoint and R2 tests explicitly with their dependencies configured. Follow [TESTING.md](TESTING.md) and the [command guides](.agents/commands/README.md).
- The [CI](.github/workflows/ci.yml) branch coverage floors are 90% for backend, frontend and mobile, and 65% for Python. The Python target remains 80%. `compose-smoke` checks real FastAPI inference and proxy health. The [Testcase workflow](.github/workflows/testcase-workflow.yml) runs live API health and guest prediction checks alongside .NET, Vitest, and Playwright checks. Report exact passed, unrun, or blocked scopes and identify the run and SHA for any GitHub Actions evidence.
- Keep automated E2E and Manual E2E documentation, test sources, configurations, and IDs strictly disjoint (`overlap = 0`). Playwright browser UI tests use API stubs. Run real-system `LIVE-*` journeys separately from the automated testcase registry.

## Testcase workflow and Google Sheets

- Use the allowlisted `tools/testcase-workflow/config/cases/` registries. Keep stable IDs, update the matching runner group and source evidence together, and preserve API manifest and selector parity. Read the [testcase workflow rules](.agents/rules/testcase_workflow_rules.md) for the exact edit and verification scope.
- API results map to `Report bug` and Screen results map to `Report`. `Manual E2E` is protected. The former Viewpoint workbook is historical. Run `python tools/testcase-workflow/workflow.py sync --dry-run` to review registry changes locally.
- Live Sheets writes require explicit authorization, `sync --sheets` (or `run-history --write` for `Run History`), `AGRIVISION_WRITE_SHEETS=true`, and authorized credentials. Keep Service Account key files Git-ignored. CI `sheets-sync` publishes testcase rows only for the current `main` revision after `testcase-gate` and the write opt-in. The separate `Testcase run history` workflow (`workflow_run`, environment `testcase-sheets`) appends one `Run History` row per workbook for PR and `main` runs only when the repository variable `AGRIVISION_WRITE_RUN_HISTORY` is `true`; otherwise it only prints the rows. Keep local live sync and CI `sheets-sync` from running concurrently to stay within Sheets quotas.

## Documentation, Jira, and task logs

- Keep secrets, datasets, checkpoints, uploads, backups, generated artifacts, `state.json`, and User Story drafts/interview notes out of Git per `.gitignore`; keep migrations, tests, and task logs tracked. Never invent Jira keys, owners, reviewers, branches, metrics, or experiment results.
- For every confirmed Jira key, keep `docs/reports/AGRI-XXX/README.md` short and simple (status, key metrics/tables, source paths — avoid long prose and do not create extra detail `.md` files unless genuinely needed) and use `docs/task-logs/AGRI-XXX/` for task logs. Never create `README.md` (or any README file) inside `docs/task-logs/<JIRA-KEY>/`.
- Before handing off changes, opening a PR, or moving Jira to `Done`, update the technical report and task log per `.agents/rules/project_rules.md` (§4): refresh only the top 4–5 line status block, append a chronological `### [YYYY-MM-DD HH:MM +07:00] <Title>` entry (`Changed`, `Verified`, `Remaining`) without deleting or rewriting past entries, link detailed evidence instead of pasting long outputs, and never present an earlier test run as fresh evidence.

## Git, conventions, and delivery

- Follow `.agents/rules/project_rules.md` for naming (`snake_case.py`, `EXP-XXX`, `v<major>.<minor>`, `convnext-tiny-v<major>.<minor>`), Jira, commits, PR template, and required domain reviewer (`main` base/target, no self-approval).
- Commit, push, rewrite history, or perform destructive Git operations only when explicitly requested. Inspect staged paths and diff first; exclude User Story drafts and unrelated work.
- Branch: `AGRI-XXX-<short-description>`. Commit: `<type>(<optional-scope>): AGRI-XXX <imperative description>` (one logical change per commit, enforced by CI `commitlint`); use the actual branch Jira key.
- Use Vietnamese for conversation and English for this guide.

## Mobile workspace and branch base

- Mobile base branch is `AGRI-199-initial-mobile-app`, created from main for AGRI-199. Start subsequent mobile task branches from this branch and target mobile integration PRs here unless the user directs otherwise. This mobile-specific instruction overrides the generic main-base/target rule for mobile work.
- All mobile source, dependencies, assets, config, tests and developer docs belong in `reactNative/`. Mandatory Jira reports/task logs stay in the root documentation locations. Follow `reactNative/AGENTS.md`.
- Do not switch to or change `main` for routine mobile tasks; preserve dirty work and use a separate worktree when checkout would overwrite it. No commit or push without a user request.
