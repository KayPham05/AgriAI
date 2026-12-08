# AGRI-203 - Postman API Collection & CI Integration

- **Status:** Ready for commit & PR CI re-run (all Blocker, High, and Medium review findings resolved; default 2-iteration Run Collection, exact CI 10-folder run, and Folder 11 crash recovery all passed on real ASP.NET Core API + isolated PostgreSQL 16 with 0 failures; uncommitted / push pending user confirmation)
- **Branch:** `AGRI-203-postman-api-collection`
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
