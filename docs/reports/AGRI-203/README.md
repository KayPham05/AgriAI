# AGRI-203 - Postman API Collection & CI Integration

- **Status:** Ready for PR (14/14 CI checks passed on `22b9f8e`; final Medium/Low review tightening verified locally)
- **Branch:** `AGRI-203-postman-api-collection`
- **Pull Request:** https://github.com/KayPham05/AgriAI/pull/102
- **Task Log:** [AGRI-203-postman-collection.md](../../task-logs/AGRI-203/AGRI-203-postman-collection.md)

## Summary

| Check / Artifact | Result | Source |
|---|---|---|
| Collection generation (`Build-AgriVision-ApiCollection.ps1`) | 94 requests covering 92/92 routes in `api_manifest.json` | `postman/AgriVision-API.postman_collection.json` |
| Static + P1/P2/Health/Secret validation (`node postman/validate_collection.cjs`) | Pass (`36` JSON bodies, `126` JS scripts, `26` vars, `0` generic `{{id}}`, strict `200 Healthy` health smoke assertions, empty committed passwords/tokens, all P1/P2 safety & order checks passed) | `postman/validate_collection.cjs` |
| Isolated PostgreSQL + Newman full 94-request run (`npx newman@6 run`) | `72` passed, `5` safely blocked by Pre-request guards (missing R2 prediction/image IDs), `17` expected external-boundary failures (1 Google OAuth, 8 email OTP / 30s resend cooldown, 8 real Cloudflare R2); DB verified: `Ca_chua`, `admin@agrivision.ai`, `user@agrivision.ai` untouched & active, only `postman_user@example.com` mutated, `0` leftover profiles | `postman/AgriVision-API.postman_collection.json` |
| CI workflow YAML (`yaml.safe_load`) | Pass (`7` jobs) | `.github/workflows/ci.yml` |
| GitHub Actions PR #102 CI (`22b9f8e`) | Pass (`14/14` checks green, including `compose-smoke`, `commitlint`, `backend-tests`, `frontend`, `ci-gate`); re-run pending for final Medium/Low tightening commit | `.github/workflows/ci.yml` |

## Related Source Paths

- `postman/Build-AgriVision-ApiCollection.ps1`
- `postman/AgriVision-API.postman_collection.json`
- `postman/AgriVision-Local.postman_environment.json`
- `postman/validate_collection.cjs`
- `.github/workflows/ci.yml`
- `backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json`
