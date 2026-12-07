# AGRI-203 - Postman API Collection & CI Integration

- **Status:** In Progress (local validation passed; CI run pending push/PR)
- **Branch:** `AGRI-203-postman-api-collection`
- **Task Log:** [AGRI-203-postman-collection.md](../../task-logs/AGRI-203/AGRI-203-postman-collection.md)

## Summary

| Check / Artifact | Result | Source |
|---|---|---|
| Collection generation (`Build-AgriVision-ApiCollection.ps1`) | 94 requests covering 92/92 routes in `api_manifest.json` | `postman/AgriVision-API.postman_collection.json` |
| Static validation (`node postman/validate_collection.cjs`) | Pass (`36` JSON bodies, `94` JS scripts, `28` vars, `0` generic `{{id}}`) | `postman/validate_collection.cjs` |
| CI workflow YAML (`yaml.safe_load`) | Pass (`7` jobs) | `.github/workflows/ci.yml` |
| Live GitHub Actions `compose-smoke` (Newman) | Unrun (pending push/PR) | `.github/workflows/ci.yml` |

## Related Source Paths

- `postman/Build-AgriVision-ApiCollection.ps1`
- `postman/AgriVision-API.postman_collection.json`
- `postman/AgriVision-Local.postman_environment.json`
- `postman/validate_collection.cjs`
- `.github/workflows/ci.yml`
- `backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json`
