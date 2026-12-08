# AGRI-203 - Postman API Collection & CI Integration

- **Status:** Ready for PR review (`54ce7f8`: all 4 P2 review findings from `ae4f975` fixed and verified locally with validator, `void pm;` mutation checks, Newman v6 probes, and live PostgreSQL 16 2-iteration run; CI re-run pending push)
- **Branch:** `AGRI-203-postman-api-collection`
- **Pull Request:** https://github.com/KayPham05/AgriAI/pull/102
- **Task Log:** [AGRI-203-postman-collection.md](../../task-logs/AGRI-203/AGRI-203-postman-collection.md)

## Summary

| Check / Artifact | Result | Source |
|---|---|---|
| Collection generation (`Build-AgriVision-ApiCollection.ps1`) | 120 requests covering 92/92 routes in `api_manifest.json` (folders `00`–`09` Admin-first repeatable flow + folder `10` standalone 2FA/password-recovery/isolated Google OAuth) | `postman/AgriVision-API.postman_collection.json` |
| Static + universal behavioral validation (`node postman/validate_collection.cjs`) | Pass (`44` JSON bodies, `229` JS scripts, `44` vars, `0` generic `{{id}}`, universal HTTP-500 test rejection + missing-auth/empty-ID pre-request guard enforcement across all 120 requests, Google session isolation, Admin-before-Register & teardown preservation guards, real `User→Admin→User` role transition & distinct `reset_password`, empty secrets) | `postman/validate_collection.cjs` |
| Validator `void pm;` mutation check (`GET /api/admin/sessions` pre-request & test) | Pass (`2/2` mutations caught with exit code `1`) | `postman/validate_collection.cjs` |
| Newman v6 P2 runtime probes (Admin `202` 2-iter + failed `DELETE prediction` teardown) | Pass (`0` hits to `POST /api/auth/register` on Admin `202`; `0` hits to `logout`, `logout-all`, and `status` when prediction delete fails) | `postman/AgriVision-API.postman_collection.json` |
| Isolated PostgreSQL 16 + real ASP.NET Core API 2-iteration run (`npx newman@6 run`, folders `00`–`09`, 120-req layout `54ce7f8`) | `182/232` assertions passed (`75/87` HTTP reqs/iter); `50` failures (`12` R2-unconfigured `503` + `13` pre-request guard blocks per iter, `0` empty-ID `404`s); DB post-run: only `Ca_chua` in `plants`, `10` `plant_diseases`, `0` `agricultural_profiles`/`predictions`, seeded accounts active; `admin_audit_logs`: `ChangeRoleTo_Admin=2`, `ChangeRoleTo_User=2`, `DeactivateUser=2`, `DeleteCatalog_plants_*=2`, `RevokeAllSessions=2`, `WarnUser=2` | `postman/AgriVision-API.postman_collection.json` |
| CI workflow YAML (`yaml.safe_load`) | Pass (`7` jobs; fork-PR guard verified on `Publish Newman test results`) | `.github/workflows/ci.yml` |
| GitHub Actions PR #102 CI (`54ce7f8`) | Pending push / CI re-run | `.github/workflows/ci.yml` |

## Related Source Paths

- `postman/Build-AgriVision-ApiCollection.ps1`
- `postman/AgriVision-API.postman_collection.json`
- `postman/AgriVision-Local.postman_environment.json`
- `postman/validate_collection.cjs`
- `.github/workflows/ci.yml`
- `backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json`
