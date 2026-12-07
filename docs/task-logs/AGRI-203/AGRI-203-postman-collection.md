# AGRI-203 - Bổ sung test case bằng postman collection

- **Owner:** nguyenquangvinh159 | **Branch:** `AGRI-203-postman-api-collection` | **Pull request:** pending
- **Report:** [README.md](../../reports/AGRI-203/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Push branch and verify GitHub Actions `compose-smoke` Newman run.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-07 22:13 +07:00] Rebuild Postman collection and integrate validation + Newman into CI
- **Changed:** `postman/Build-AgriVision-ApiCollection.ps1`, `postman/AgriVision-API.postman_collection.json`, `postman/AgriVision-Local.postman_environment.json`, `postman/validate_collection.cjs`, `.github/workflows/ci.yml` - aligned all 92 manifest routes with current backend DTOs/auth policies, replaced generic `{{id}}` with explicit semantic IDs, auto-saved `auth_token`/`admin_auth_token` in scripts, and wired static validation + Newman health smoke into `compose-smoke`.
- **Verified:** `powershell -NoProfile -ExecutionPolicy Bypass -File postman/Build-AgriVision-ApiCollection.ps1`, `node postman/validate_collection.cjs` (`94` requests / `92` manifest routes), and YAML parse of `.github/workflows/ci.yml` passed locally; Unrun/Blocked: live GitHub Actions `compose-smoke` execution (pending push/PR).
- **Remaining:** Push `AGRI-203-postman-api-collection` and open PR to `main` to verify CI checks.
