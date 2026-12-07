# AGRI-203 - Postman API Collection & CI Integration

- **Status:** Ready for PR (all 4 Medium findings from `7d0a325` fixed and verified locally with 2 consecutive Newman iterations; CI re-run pending push)
- **Branch:** `AGRI-203-postman-api-collection`
- **Pull Request:** https://github.com/KayPham05/AgriAI/pull/102
- **Task Log:** [AGRI-203-postman-collection.md](../../task-logs/AGRI-203/AGRI-203-postman-collection.md)

## Summary

| Check / Artifact | Result | Source |
|---|---|---|
| Collection generation (`Build-AgriVision-ApiCollection.ps1`) | 117 requests covering 92/92 routes in `api_manifest.json` (folders `00`–`09` repeatable sequential flow + folder `10` standalone OAuth/2FA/recovery scenarios) | `postman/AgriVision-API.postman_collection.json` |
| Static + P1/P2/P3/Medium validation (`node postman/validate_collection.cjs`) | Pass (`43` JSON bodies, `214` JS scripts, `43` vars, `0` generic `{{id}}`, session-scoped User & Admin tokens, explicit 2FA branching, unique per-run & lazy-initialized fixture names, Create→Read→Update→Verify→Delete→404 CRUD checks + GUID guards, strict `url.raw`/`url.path`/`auth`/script checks, strict `200 Healthy`, empty secrets) | `postman/validate_collection.cjs` |
| Newman 2-iteration repeatability run (`--iteration-count 2` on folders `00`–`09`, stateful HTTP contract mock) | Pass (`2/2` iterations, `194/194` requests, `166/166` pre-request guards, `222/222` assertions, `0` failures; `Ca_chua`, `admin@agrivision.ai`, `user@agrivision.ai` untouched; `0` remaining profiles/predictions/images) | `postman/AgriVision-API.postman_collection.json` |
| Isolated PostgreSQL + Newman live run (`npx newman@6 run`, prior 94-req layout) | `72` passed, `5` safely blocked by Pre-request guards, `17` expected external-boundary failures; DB verified untouched (`Ca_chua`, `admin@agrivision.ai`, `user@agrivision.ai` active) | `postman/AgriVision-API.postman_collection.json` |
| CI workflow YAML (`yaml.safe_load`) | Pass (`7` jobs; fork-PR guard verified on `Publish Newman test results`) | `.github/workflows/ci.yml` |
| GitHub Actions PR #102 CI (`7d0a325`) | Pass (`14/14` checks green); re-run pending push of `7d0a325` Medium fixes | `.github/workflows/ci.yml` |

## Related Source Paths

- `postman/Build-AgriVision-ApiCollection.ps1`
- `postman/AgriVision-API.postman_collection.json`
- `postman/AgriVision-Local.postman_environment.json`
- `postman/validate_collection.cjs`
- `.github/workflows/ci.yml`
- `backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json`
