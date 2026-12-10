# AGRI-203 - Postman API Collection & CI Integration

- **Status:** In Progress — lifecycle fixes verified locally with 124 Newman mock tests; real API and CI verification pending.
- **Branch:** `AGRI-203-postman-api-collection`
- **Review HEAD:** `976e8dd0badf094c13a9a4a585c3e7c559468260` (working tree changes are not committed)
- **Pull Request:** https://github.com/KayPham05/AgriAI/pull/102
- **Task Log:** [AGRI-203-postman-collection.md](../../task-logs/AGRI-203/AGRI-203-postman-collection.md)

## Verification Evidence (by Source)

| Evidence Source | Scope | Result | Source Path |
|---|---|---|---|
| **Real API + Isolated PostgreSQL 16 — Default Run Collection** (`newman@6.2.3`, no `--folder`, `--iteration-count 2`) | Default "Run collection" (`00`–`08` → auto-skip `09` when `enable_r2_tests=false` → `10 - Cleanup & Teardown` → halt cleanly before `11`/`12`, AI stub + dummy CI R2) | **Pass (`0` failures)**: `2/2` iterations, `176/176` HTTP requests, `160/160` pre-request guards, `210/210` assertions; post-teardown SQL `1\|10\|10\|0\|0\|0\|0\|1` (`plants=1`, `diseases=10`, `plant_diseases=10`, `medicines=0`, `agricultural_profiles=0`, `predictions=0`, `0` active/public `knowledge_documents`, `1` active CI admin `user`) | `postman/AgriVision-API.postman_collection.json` |
| **Real API + Isolated PostgreSQL 16 — Exact CI 10-Folder Run** (`newman@6.2.3`) | Explicit `--folder` list `00`–`08` + `10` matching `.github/workflows/ci.yml` | **Pass (`0` failures)**: `1/1` iteration, `88/88` HTTP requests, `80/80` pre-request guards, `105/105` assertions; post-teardown SQL `1\|10\|10\|0\|0\|0\|0\|1` | `.github/workflows/ci.yml` |
| **Real API + Isolated PostgreSQL 16 — Crash Recovery** (`newman@6.2.3`) | Aborted run after Folder `04` (SQL `2\|11\|1\|1\|2`) → Folder `11 - Orphan Fixture Sweep (Admin Recovery)` | **Pass (`0` failures)**: `12/12` requests, `7/7` pre-request guards, `14/14` assertions; post-sweep SQL restored to `1\|10\|0\|0\|1` | `postman/AgriVision-API.postman_collection.json` |
| **Static + Backend-Auth + Behavioral Validator** (`node postman/validate_collection.cjs`) | All `138` requests covering `92/92` routes in `api_manifest.json`, case-sensitive `AgriVision.API` controller check, cross-request 2FA resume/400 halt, partial teardown check, `enable_r2_tests` branching, `guestToken` guards, Folder 11 multi-page pagination & sequential user sweep via mocked `pm.sendRequest`, universal `GET`/`POST`/`PUT`/`DELETE` `{param}` guards | **Pass (`exit 0`)**: `47` JSON bodies, `266` JS scripts, `45` vars, `0` generic `{{id}}`, backend C# auth parity across all 19 controllers | `postman/validate_collection.cjs` |
| **Generator Semantic Parity** (`Build-AgriVision-ApiCollection.ps1 -OutputPath`) | Committed/working-tree JSON vs fresh generator output | **Pass (`SEMANTIC_PARITY=OK`)** | `postman/Build-AgriVision-ApiCollection.ps1` |
| **GitHub Actions CI (previous commit `027fc72`, run `48010329798`)** | Prior CI scope (`validate_collection.cjs` + Newman `00 - Health` only) | Historical Pass (`15` passed, `sheets-sync` skipped; Newman `6.2.3`: `2` reqs, `4` assertions) | `.github/workflows/ci.yml` |
| **GitHub Actions CI (updated workflow)** | Pinned `newman@6.2.3`, `pwsh` generator parity, `validate_collection.cjs` (`AgriVision.API`), 10-folder core CRUD (`00`–`08` + `10`) on real Compose stack (PostgreSQL 16 + ASP.NET Core + GSMOCNN v8) + 8-metric post-teardown SQL check (`1\|10\|10\|0\|0\|0\|0\|1`) | **Unrun** (local YAML check passed `7` jobs; pending commit & push) | `.github/workflows/ci.yml` |
| **External Boundaries** | Folder `09` (real Cloudflare R2 uploads/downloads/deletes; opt-in via `enable_r2_tests=true`) & Folder `12` (real SMTP OTP & Google OAuth token) | **Unrun** (requires real sandbox R2/SMTP/Google credentials) | `postman/AgriVision-API.postman_collection.json` |

## Known API-Bounded Leftovers & Environment Notes

- **Leftovers with no hard-delete endpoint in backend:** `knowledge_documents` (deactivated: `isActive=false, isPublic=false`), fixture `users` (deactivated by teardown; Folder `12` standalone user stays active unless swept by Folder `11`), R2 user `avatar` (when Folder `09` runs; `UsersController` has no `DELETE /api/users/avatar`), and owner-only `agricultural_profiles`/`predictions` rows if a run aborts before Folder `10` (Folder `11` sweeps orphan `prediction_images` via `/api/admin/images` plus catalog items and fixture users across all pages).
- **Multipart fixture path:** Upload requests use repo-relative `frontend/src/assets/diagnosis/ca_chua_chay_la_som.jpg` — run Newman from repo root, or configure Postman Desktop **Settings → General → Working directory** to the repo root.
- **Auth rate limit:** `StorageTrafficLimits.cs` limits `/api/auth/register` and `/api/auth/login` to `10 req/min` per IP (`3` calls/iteration for `00`–`08`+`10`; `6` if also running `12`). Wait 60s or pass `--delay-request` when running >3 consecutive iterations.

## Related Source Paths

- `postman/Build-AgriVision-ApiCollection.ps1`
- `postman/AgriVision-API.postman_collection.json`
- `postman/AgriVision-Local.postman_environment.json`
- `postman/validate_collection.cjs`
- `.github/workflows/ci.yml`
- `backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json`

## [2026-12-09 04:42 +07:00] Review-fix verification

- **Changed:** Skip-safe boundaries and role prerequisite; shared [recovery script](../../../postman/scripts/orphan-sweep.js) snapshots pagination, scopes all six stages to the aborted run, and retains its marker on incomplete/error/capped scans. OTP pauses explicitly stop and preserve resume state/mailbox; invalid list JSON fails. The earlier uncommitted backend role restriction was removed: backend contract is unchanged.
- **Verified:** `node postman/validate_collection.cjs` passed (138 requests / 92 routes, 47 bodies, 266 scripts); fresh generator semantic parity, JS syntax, `git diff --check`, and CI YAML (7 jobs) passed. `NODE_PATH=<Newman 6.2.3 modules> node --test postman/tests/newman_regression.test.cjs` passed **29/29**, including 101-item offset cleanup and a 9-run exported-environment OTP journey. [Suite](../../../postman/tests/newman_regression.test.cjs) uses localhost mocks only and is wired into CI; Newman emits an upstream Node 24 `fs.F_OK` deprecation warning.
- **Limits / correction:** The 2026-12-08 22:43 claim of complete OTP stop guards was premature; the validator conflated unset navigation with explicit halt. This run tests the actual distinction. API/PostgreSQL, SMTP/OTP delivery, R2, Google and GitHub Actions remain unrun for these edits. Recovery intentionally fails above 50 pages and never targets custom-mailbox accounts; those require exact-account manual cleanup. Folder 12 descriptions document OTP resume/export and manual resend (30s for 2FA/change challenges; forgot-password is throttled for 60s). No commit/push.

## [2026-12-09 04:46 +07:00] Authorized commit preparation

- **Changed:** Commit/push authorized for the ten review-fix files; backend contract remains unchanged.
- **Verified:** Fresh pre-commit validator (138 requests / 92 routes), generator semantic parity, Newman 6.2.3 localhost regressions **29/29** (zero failures/skips), and `git diff --check` passed.
- **Remaining:** Push and remote CI verification; real-service acceptance remains unverified for these edits.

### [2026-12-09 05:30 +07:00] Verify cleanup accounting and response contracts

- **Changed:** [Generator](../../../postman/Build-AgriVision-ApiCollection.ps1), generated JSON and environment now require successful per-run cleanup steps, usable create/auth IDs and every changed catalog field; failed knowledge deactivation retains its ID, and consecutive failed runs cannot overwrite pending recovery. User sweep validates mutation bodies. [CI](../../../.github/workflows/ci.yml) runs all mock suites, core twice, then [interrupted-run recovery](../../../postman/scripts/verify-recovery.cjs) with SQL baseline checks.
- **Verified:** `NODE_PATH=<Newman 6.2.3 modules> node --test postman/tests/*.test.cjs` passed **63/63** (0 failures/skips; original code failed 22 new regression cases before fixes). Validator **138 requests / 92 routes**, generator semantic parity, JS syntax, CI YAML/shell syntax and `git diff --check` passed. Real ASP.NET Core at HEAD `752eb20b1cd24c80e7eed20a7e226b7118c93b53` + disposable PostgreSQL 16, **AI localhost stub / R2 disabled**: default two iterations **176 HTTP / 246 assertions**, exact CI folders **88 HTTP / 123 assertions**, interrupted setup **36 HTTP** + recovery **12 HTTP**, all with **0 failures** and SQL baseline `1|10|10|0|0|0|0|1`. Local ignored [acceptance artifact](../../../.cache/postman/live-752eb20/acceptance.json) records collection SHA-256 `5fdfde894e572cc5b94d2295c2fb7f6a43821ff2223da448a8267c684a8b9774`; temporary API/AI processes and PostgreSQL tmpfs containers were removed.
- **Remaining:** Remote GitHub Actions, real GSMOCNN inference for these edits, R2 and SMTP/Google acceptance remain unrun. API-bounded leftovers described above still apply; cleanup completion certifies the planned cleanup contract, not physical deletion of every account/document/avatar. Newman/Node 24 emitted upstream `fs.F_OK`/`util.isArray` deprecation warnings. No commit/push or backend source changes.

### [2026-12-09 05:35 +07:00] Prepare authorized cleanup-fix commit

- **Changed:** User authorized commit/push of the 13 Postman, CI and evidence files; unrelated backend paths and ignored runtime artifacts are excluded.
- **Verified:** Fresh Newman mock suite **63/63**, zero failures/skips; validator **138 requests / 92 routes**, generated JSON semantic parity, `git diff --check`, and proposed-message commitlint (zero problems/warnings) passed. Commitlint dependencies installed with pinned pnpm 10.34.5 and the frozen lockfile; no dependency manifest or lockfile change.
- **Remaining:** Commit and push the scoped changes. Remote CI and real AI/R2/SMTP/Google remain unverified; the 05:30 isolated API/PostgreSQL run was not repeated for this commit-only step.

### [2026-12-09 17:43 +07:00] Fix recovery ownership, environment isolation and false-positive contracts

- **Changed:** [Recovery](../../../postman/scripts/recovery-owner.js) reads back mutations, clears profiles/history before disabling owners, retains failed-run state, and supports retry. Core/standalone environments cannot overwrite each other; wrong login OTP retains resume state; logout stops before Google. JSON values are encoded safely; relationship IDs, availability transitions and medicine-use persistence are asserted. Admin tokens are revoked and checked before replacement/completion. CI now interrupts after Folder 06, seeds image-free history and checks active sessions. Correction: Admin **can delete predictions**; profile deletion/history discovery require the owner. `AssignUseAsync` ignores legacy `IsApproved`, so the collection no longer sends it and verifies the fresh-use default `false`.
- **Verified:** [Newman mock regressions](../../../postman/tests/review_boundaries.test.cjs) **97/97**, zero failures/skips ([local TAP](../../../.cache/postman/review-regressions.tap)); validator **141 requests / 92 routes, 48 bodies / 274 scripts**, Windows PowerShell/pwsh generator parity, JS syntax, CI YAML **7 jobs / 26 shell blocks**, and diff checks pass. Backend HEAD **`4e2d51b703600510df0f0f36fcbe2c77f08a891f`** + disposable PostgreSQL 16: default twice **190 HTTP / 274 assertions**, CI folders **95 / 137**, interrupted setup **49 HTTP** + recovery **30 HTTP**, all zero failures. SQL after each journey: **`1|10|10|0|0|0|0|1|0`** (previous eight metrics plus active sessions). [Local acceptance artifact](../../../.cache/postman/live-4e2d51b/acceptance.json) records collection SHA-256 **`0c57b937364f66bf179f7b80f298870cc00a6eab68939562e91f2c0f0ab1199d`**; temporary processes/container and tmpfs data were removed.
- **Remaining:** These API runs used an **AI stub, R2 disabled, DB-seeded image-free prediction**; they do not establish real inference/upload, SMTP/Google or remote CI acceptance. Missing owner access/2FA or an inactive owner without recorded cleanup proof retains the marker and requires manual recovery. Users/documents remain deactivated rows; avatars and standalone accounts need separate cleanup. No backend source changes or new commit/push in this fix turn; not full-collection merge acceptance.

### [2026-12-10 05:53 +07:00] Add Postman review rules and patch whitespace gate

- **Changed:** Added scoped review/verification rules in `postman/AGENTS.md`; added a changed-diff `git diff --check` gate to `.github/workflows/ci.yml`. No collection business behavior changed.
- **Verified:** HEAD `d4bdd42097ed4a448b3da9d85f89a10afa5f9862`: generator parity passed (`141` requests / `92` routes), validator passed (`exit 0`), Newman `6.2.3` localhost/mock suite passed `97/97`, and `git diff --check` passed. GitHub Actions evidence SHA: unrun.
- **Remaining:** Real API/PostgreSQL and GitHub Actions are unrun on this HEAD; R2, SMTP/OTP, and Google OAuth remain unrun. No stage, commit, or push.

### [2026-12-10 06:33 +07:00] Fix four lifecycle review findings with Newman probes

- **Changed:** Folder 10 now records exact user/run owner-cleanup proof before deactivation and resets that proof on a fresh run; Folder 11 can consume the proof for an inactive owner. Relationship creation saves `plantDiseaseId` only after exact pair/active-state/usable-ID validation and halts dependent PUTs on mismatch. Admin login retirement now requires collection session provenance; a failed initial Admin login clears only its provisional run marker so a password retry can start cleanly. Added four localhost Newman regression probes. The collection business data and unrelated backend work were left unchanged.
- **Verified:** Generator parity and `node postman/validate_collection.cjs` passed; Newman `6.2.3` passed **101/101** localhost/mock tests, including the four new probes; `git diff --check` passed. Mock evidence is local only; real API/PostgreSQL and GitHub Actions were not run for this working tree. GitHub Actions evidence SHA: none (unrun).
- **Remaining:** Reviewers should inspect the failure/retry assertions and the exact-run proof semantics; R2, SMTP/OTP, Google OAuth, real API/PostgreSQL and remote CI remain unverified. No stage, commit, or push.

### [2026-12-10 07:29 +07:00] Commit and push scoped verification changes

- **Changed:** Committed the scoped Postman rules, lifecycle fixes, generated collection, regression probes, CI diff gate, and evidence updates as `6ac88342d768c3d77658e3a2f73825ef03f27739`; pushed `AGRI-203-postman-api-collection` to `origin`.
- **Verified:** Push output advanced `d4bdd42` to `6ac8834`; local HEAD and upstream both resolve to `6ac88342d768c3d77658e3a2f73825ef03f27739`. Existing local evidence remains: Newman mock `102/102`, generator parity, validator, and `git diff --check` pass.
- **Remaining:** GitHub Actions SHA and real API/PostgreSQL evidence remain unrun; the two unrelated backend files remain intentionally uncommitted.

### [2026-12-10 10:42 +07:00] Lifecycle recovery fixes

- User login and 2FA require the fixture identity, Guest save failure retains owner recovery state, and deactivation records owner cleanup proof before the request.
- Verified locally with Newman mock regression tests and validator; API/PostgreSQL, R2, SMTP and GitHub Actions remain unrun for these changes.

### [2026-12-10 18:55 +07:00] Review and fix lifecycle boundaries

- **Changed:** Verified fixture bearer identity, preserved uncertain owner state, guarded repeated creates, and verified image ownership before Admin writes.
- **Verified:** Validator 141 requests / 92 routes, generator parity, 124/124 Newman localhost mock tests, and diff check. Real R2, SMTP, Google and API/PostgreSQL are unrun for these changes.
