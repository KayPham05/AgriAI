# AGRI-203 - Postman API Collection & CI Integration

- **Status:** Ready for PR (all 7 P2/P3 review items from `86f1ced` fixed and verified locally; CI re-run pending push)
- **Branch:** `AGRI-203-postman-api-collection`
- **Pull Request:** https://github.com/KayPham05/AgriAI/pull/102
- **Task Log:** [AGRI-203-postman-collection.md](../../task-logs/AGRI-203/AGRI-203-postman-collection.md)

## Summary

| Check / Artifact | Result | Source |
|---|---|---|
| Collection generation (`Build-AgriVision-ApiCollection.ps1`) | 100 requests covering 92/92 routes in `api_manifest.json` | `postman/AgriVision-API.postman_collection.json` |
| Static + P1/P2/P3/Mutation validation (`node postman/validate_collection.cjs`) | Pass (`40` JSON bodies, `137` JS scripts, `31` vars, `0` generic `{{id}}`, strict `url.raw`/`url.path`/`auth`/script checks, run-scoped provenance, guarded notifications, password re-login, split 2FA challenges, dual prediction cleanup, strict `200 Healthy`, empty secrets) | `postman/validate_collection.cjs` |
| Isolated PostgreSQL + Newman live run (`npx newman@6 run`, prior 94-req layout) | `72` passed, `5` safely blocked by Pre-request guards, `17` expected external-boundary failures; DB verified untouched (`Ca_chua`, `admin@agrivision.ai`, `user@agrivision.ai` active) | `postman/AgriVision-API.postman_collection.json` |
| CI workflow YAML (`yaml.safe_load`) | Pass (`7` jobs; fork-PR guard verified on `Publish Newman test results`) | `.github/workflows/ci.yml` |
| GitHub Actions PR #102 CI (`22b9f8e`) | Pass (`14/14` checks green); re-run pending push of `86f1ced` P2/P3 fixes | `.github/workflows/ci.yml` |

## Related Source Paths

- `postman/Build-AgriVision-ApiCollection.ps1`
- `postman/AgriVision-API.postman_collection.json`
- `postman/AgriVision-Local.postman_environment.json`
- `postman/validate_collection.cjs`
- `.github/workflows/ci.yml`
- `backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json`
