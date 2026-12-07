# AGRI-203 - Bổ sung test case bằng postman collection

- **Owner:** nguyenquangvinh159 | **Branch:** `AGRI-203-postman-api-collection` | **Pull request:** https://github.com/KayPham05/AgriAI/pull/102
- **Report:** [README.md](../../reports/AGRI-203/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Commit & push PR #102 P1/P2 fixes and await reviewer approval.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-07 22:13 +07:00] Rebuild Postman collection and integrate validation + Newman into CI
- **Changed:** `postman/Build-AgriVision-ApiCollection.ps1`, `postman/AgriVision-API.postman_collection.json`, `postman/AgriVision-Local.postman_environment.json`, `postman/validate_collection.cjs`, `.github/workflows/ci.yml` - aligned all 92 manifest routes with current backend DTOs/auth policies, replaced generic `{{id}}` with explicit semantic IDs, auto-saved `auth_token`/`admin_auth_token` in scripts, and wired static validation + Newman health smoke into `compose-smoke`.
- **Verified:** `powershell -NoProfile -ExecutionPolicy Bypass -File postman/Build-AgriVision-ApiCollection.ps1`, `node postman/validate_collection.cjs` (`94` requests / `92` manifest routes), and YAML parse of `.github/workflows/ci.yml` passed locally; Unrun/Blocked: live GitHub Actions `compose-smoke` execution (pending push/PR).
- **Remaining:** Push `AGRI-203-postman-api-collection` and open PR to `main` to verify CI checks.

### [2026-12-07 23:30 +07:00] Fix all 5 PR #102 P1/P2 Postman safety, role-isolation, and ordering issues
- **Changed:** `postman/Build-AgriVision-ApiCollection.ps1`, `postman/AgriVision-API.postman_collection.json`, `postman/AgriVision-Local.postman_environment.json`, `postman/validate_collection.cjs` - removed auto-selection of arbitrary users/images/catalog rows in GET list scripts, added Pre-request GUID/non-self guards on all mutating ID-targeted requests, branched login/google/2FA scripts strictly by role, moved `POST /api/auth/logout` and all fixture deletes to `09 - Cleanup & Teardown` in reverse dependency order, and added behavioral simulation + ordering assertions to `validate_collection.cjs`.
- **Verified:** `powershell -NoProfile -ExecutionPolicy Bypass -File postman/Build-AgriVision-ApiCollection.ps1` and `node postman/validate_collection.cjs` passed (`94` requests / `92` manifest routes, `36` JSON bodies, `125` JS scripts, all P1/P2 simulations & workflow-order checks passed); Unrun/Blocked: full live collection run against isolated PostgreSQL (Docker daemon stopped locally) and GitHub Actions re-run (not yet pushed).
- **Remaining:** Commit and push changes to PR #102 when requested, then verify CI checks and reviewer approval.

### [2026-12-07 23:34 +07:00] Self-review follow-up hardening (logout token clear, knowledge-doc guard, multipart src)
- **Changed:** `postman/Build-AgriVision-ApiCollection.ps1`, `postman/AgriVision-API.postman_collection.json`, `postman/validate_collection.cjs` - cleared revoked `auth_token` on `POST /api/auth/logout` 204, added `plantDiseaseId` pre-request guard to `POST`/`PUT /api/admin/knowledge-documents`, replaced uninterpolated `{{sampleImagePath}}` in multipart `formdata.src` with tracked fixture `frontend/src/assets/diagnosis/ca_chua_chay_la_som.jpg`, and verified all three in `validate_collection.cjs`.
- **Verified:** `powershell -NoProfile -ExecutionPolicy Bypass -File postman/Build-AgriVision-ApiCollection.ps1` and `node postman/validate_collection.cjs` passed (`94` requests / `92` manifest routes, `36` JSON bodies, `126` JS scripts, `26` vars); Unrun/Blocked: live isolated DB run (Docker daemon stopped locally) and GitHub Actions run (pending push).
- **Remaining:** Commit and push to PR #102 when requested, then verify CI checks and reviewer approval.

### [2026-12-07 23:48 +07:00] Run full 94-request collection via Newman on isolated PostgreSQL 16
- **Changed:** `docs/reports/AGRI-203/README.md`, `docs/task-logs/AGRI-203/AGRI-203-postman-collection.md` - recorded isolated live Newman run results; cleaned up disposable PostgreSQL container (`agrivision-postman-pg-isolated`) and local stub processes.
- **Verified:** Ran `npx --yes newman@6 run postman/AgriVision-API.postman_collection.json -e postman/AgriVision-Local.postman_environment.json --env-var base_url=http://localhost:5034` against disposable `postgres:16-alpine` (port `55439`, all migrations through `TomatoOnlyCatalog` + demo users seeded) + ASP.NET Core API + local AI/SMTP stubs: `72` passed (including Health, Auth/Login/Me/2FA-setup/ForgotPassword, Profile, Plants/Diseases/Link/Medicines/Knowledge CRUD & Public reads, Profiles CRUD, Guest Predict + Guest Image, Admin Workspace/Warnings/Sessions/Audit, User Notifications, and full `09 - Cleanup & Teardown`), `5` safely blocked by Pre-request guards (missing R2 prediction/image IDs), `17` failed only on unconfigured external boundaries (`1` Google OAuth, `8` interactive OTP/30s resend cooldown, `8` real Cloudflare R2); post-run SQL confirmed `Ca_chua`, `admin@agrivision.ai`, and `user@agrivision.ai` stayed active/untouched while only `postman_user@example.com` was deactivated and `0` fixture profiles remained; Unrun/Blocked: live real Cloudflare R2 / Google OAuth / GitHub Actions re-run.
- **Remaining:** Commit and push PR #102 fixes when requested, then verify CI checks and reviewer approval.

### [2026-12-08 00:11 +07:00] Address remaining Medium/Low PR #102 review items
- **Changed:** `postman/Build-AgriVision-ApiCollection.ps1`, `postman/AgriVision-API.postman_collection.json`, `postman/AgriVision-Local.postman_environment.json`, `postman/validate_collection.cjs`, `docs/reports/AGRI-203/README.md` - tightened `00 - Health` Newman tests to strictly require HTTP `200` and `Healthy` status/checks (rejecting `503`/`Degraded`), cleared hardcoded local passwords from committed environment & collection variables, enforced both in `validate_collection.cjs`, and recorded the `14/14` passing CI run on `22b9f8e`.
- **Verified:** `powershell -NoProfile -ExecutionPolicy Bypass -File postman/Build-AgriVision-ApiCollection.ps1` and `node postman/validate_collection.cjs` passed (`94` requests / `92` manifest routes, strict `200 Healthy` pass & `503`/`Degraded` fail simulations, empty secret vars, and all P1/P2 checks); Unrun/Blocked: CI re-run for this final commit (pending push).
- **Remaining:** Commit and push final tightening to PR #102, verify CI green, and obtain reviewer approval.
