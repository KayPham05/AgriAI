# AGRI-203 - Postman API Collection & CI Integration

- **Status:** Ready for PR review (`2e0a2a2`: all 3 Medium findings from `cadec94` + 6 unguarded `GET /{id}` trailing-slash false-positive findings fixed and verified locally; CI re-run pending push)
- **Branch:** `AGRI-203-postman-api-collection`
- **Pull Request:** https://github.com/KayPham05/AgriAI/pull/102
- **Task Log:** [AGRI-203-postman-collection.md](../../task-logs/AGRI-203/AGRI-203-postman-collection.md)

## Summary

| Check / Artifact | Result | Source |
|---|---|---|
| Collection generation (`Build-AgriVision-ApiCollection.ps1`) | 118 requests covering 92/92 routes in `api_manifest.json` (folders `00`–`09` repeatable sequential flow + folder `10` standalone OAuth/2FA/recovery scenarios) | `postman/AgriVision-API.postman_collection.json` |
| Static + P1/P2/P3/Medium validation (`node postman/validate_collection.cjs`) | Pass (`43` JSON bodies, `221` JS scripts, `43` vars, `0` generic `{{id}}`, `0` unguarded `GET /{id}` path-param requests, non-empty token checks on auth `200`, 2FA OTP halt on `202` without real 8-digit OTP, Admin-authenticated soft vs permanent plant delete verification, strict `url.raw`/`url.path`/`auth`/script checks, strict `200 Healthy`, empty secrets including `verificationCode`) | `postman/validate_collection.cjs` |
| Newman v6 `GET /{id}` empty-ID guard check (`05 - Knowledge & Medicines (Public)`) | Pass (`0` trailing-slash hits to `/api/medicines/` or `/api/knowledge-documents/`, `2/2` empty-ID reads blocked with explicit `Blocked unsafe request` assertion failures) | `postman/AgriVision-API.postman_collection.json` |
| Isolated PostgreSQL 16 + real ASP.NET Core API 2-iteration run (`npx newman@6 run`, folders `00`–`09`, 118-req layout) | `180/228` assertions passed (`74/90` HTTP requests/iter); `48` failures (`16` R2-unconfigured `503`/`404` + `8` pre-request guard blocks per iter); DB after 2 runs: only `Ca_chua` in `plants`, `10` `plant_diseases`, `0` `agricultural_profiles`/`predictions`, `admin@agrivision.ai` & `user@agrivision.ai` active (`2` soft-deleted diseases/medicines/knowledge docs & `2` deactivated fixture users) | `postman/AgriVision-API.postman_collection.json` |
| Newman 2-iteration repeatability & negative-scenario runs (stateful HTTP contract mock) | Pass (`2/2` iterations `196/196` reqs, `0` failures; `3/3` negative scenarios for `cadec94` fixes passed) | `postman/AgriVision-API.postman_collection.json` |
| CI workflow YAML (`yaml.safe_load`) | Pass (`7` jobs; fork-PR guard verified on `Publish Newman test results`) | `.github/workflows/ci.yml` |
| GitHub Actions PR #102 CI (`2e0a2a2`) | Pending push / CI re-run | `.github/workflows/ci.yml` |

## Related Source Paths

- `postman/Build-AgriVision-ApiCollection.ps1`
- `postman/AgriVision-API.postman_collection.json`
- `postman/AgriVision-Local.postman_environment.json`
- `postman/validate_collection.cjs`
- `.github/workflows/ci.yml`
- `backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json`
