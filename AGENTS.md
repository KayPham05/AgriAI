# AgriVision AI

Repository-wide guidance. Explicit user instructions take precedence; report any necessary deviation from repository rules.

## Project and runtime

- The Next.js 16 App Router frontend uses React 19 and `output: 'standalone'`. When starting `server.js` locally, copy `.next/static` and `public` into `.next/standalone/`. Use the Node and pnpm versions pinned in [`frontend/package.json`](frontend/package.json).
- Next.js proxies `/api/*` to the ASP.NET Core Web API (.NET 9). The API uses PostgreSQL 16 and calls FastAPI for two-stage ConvNeXt-Tiny classification. Preserve dataset `v1.4` (10 plant types, 59 compound classes), agreed labels, splits, preprocessing, and metric semantics.
- Apply migrations separately with `--migrate` before starting HTTP, which checks for pending schema changes. Preserve migration history and database volumes. Back up existing data before applying migrations. See the [Docker and database guide](docs/docker_database_guide.md).
- Signed-in prediction images expire after 30 days. The explicit `--expire-images` command removes expired R2 objects and retains prediction history. Schedule it separately if needed. Guest prediction images are held temporarily in memory with a one-hour TTL. See the [Cloudflare R2 guide](docs/reports/AGRI-129/r2_storage.md).

## Work, rules, and verification

- Inspect branch, Git status, and relevant source before editing. Read [project rules](.agents/rules/project_rules.md), [directory rules](.agents/rules/directory_structure.md), [testcase workflow rules](.agents/rules/testcase_workflow_rules.md) (when working on `tools/testcase-workflow/` or testcase registries), `.agents/skills/README.md`, and complete `SKILL.md` files before acting (skill defaults never override repo rules or `DESIGN.md`).
- Use `coding-standards` for code changes and `git-commit` only when staging or committing is explicitly requested. Make the smallest complete change, preserve unrelated work, prefer readable typed code, and reuse existing modules/dependencies.
- Use `rg` (or `Select-String` on Windows) for searches. Batch independent reads; keep edits and dependent operations sequential. Ask only for missing decisions that affect scope; continue work already authorized.
- Backend integration and API route parity require Docker. Use `Category!=RealCheckpoint&Category!=RealR2` for the ordinary backend integration suite. Run real checkpoint and R2 tests explicitly with their dependencies configured. Follow [TESTING.md](TESTING.md) and the [command guides](.agents/commands/README.md).
- The branch coverage target is 80% per component. [CI](.github/workflows/ci.yml) floors are 70% backend, 65% frontend, and 40% Python. `compose-smoke` checks real FastAPI inference and proxy health. The [Testcase workflow](.github/workflows/testcase-workflow.yml) runs live API health and guest prediction checks alongside .NET, Vitest, and Playwright checks. Report exact passed, unrun, or blocked scopes and identify the run and SHA for any GitHub Actions evidence.
- Keep automated E2E and Manual E2E documentation, test sources, configurations, and IDs strictly disjoint (`overlap = 0`). Playwright browser UI tests use API stubs. Run real-system `LIVE-*` journeys separately from the automated testcase registry.

## Testcase workflow and Google Sheets

- Use the allowlisted `tools/testcase-workflow/config/cases/` registries. Keep stable IDs, update the matching runner group and source evidence together, and preserve API manifest and selector parity. Read the [testcase workflow rules](.agents/rules/testcase_workflow_rules.md) for the exact edit and verification scope.
- API results map to `Report bug` and Screen results map to `Report`. `Manual E2E` is protected. The former Viewpoint workbook is historical. Run `python tools/testcase-workflow/workflow.py sync --dry-run` to review registry changes locally.
- Live Sheets writes require explicit authorization, `sync --sheets`, `AGRIVISION_WRITE_SHEETS=true`, and authorized credentials. Keep Service Account key files Git-ignored. CI publishes only for the current `main` revision after `testcase-gate` and the write opt-in. Keep local live sync and CI `sheets-sync` from running concurrently to stay within Sheets quotas.

## Documentation, Jira, and task logs

- Keep secrets, datasets, checkpoints, uploads, backups, generated artifacts, `state.json`, and User Story drafts/interview notes out of Git per `.gitignore`; keep migrations, tests, and task logs tracked. Never invent Jira keys, owners, reviewers, branches, metrics, or experiment results.
- For every confirmed Jira key, use `docs/reports/AGRI-XXX/README.md` for technical evidence and `docs/task-logs/AGRI-XXX/` for task logs. Never create `README.md` (or any README file) inside `docs/task-logs/<JIRA-KEY>/`.
- Before handing off changes, opening a PR, or moving Jira to `Done`, update the technical report and task log per `.agents/rules/project_rules.md` (§4): refresh only the top 4–5 line status block, append a chronological `### [YYYY-MM-DD HH:MM +07:00] <Title>` entry (`Changed`, `Verified`, `Remaining`) without deleting or rewriting past entries, link detailed evidence instead of pasting long outputs, and never present an earlier test run as fresh evidence.

## Git, conventions, and delivery

- Follow `.agents/rules/project_rules.md` for naming (`snake_case.py`, `EXP-XXX`, `v<major>.<minor>`, `convnext-tiny-v<major>.<minor>`), Jira, commits, PR template, and required domain reviewer (`main` base/target, no self-approval).
- Commit, push, rewrite history, or perform destructive Git operations only when explicitly requested. Inspect staged paths and diff first; exclude User Story drafts and unrelated work.
- Branch: `AGRI-XXX-<short-description>`. Commit: `<type>(<optional-scope>): AGRI-XXX <imperative description>` (one logical change per commit, enforced by CI `commitlint`); use the actual branch Jira key.
- Use Vietnamese for conversation and English for this guide.
