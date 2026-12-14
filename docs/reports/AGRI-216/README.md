# AGRI-216 · Expand Test Branch Coverage & API Limit Validation

- **Owner:** Nguyen Quang Vinh (`@nguyenquangvinh159`) | **Branch:** `AGRI-216-expand-test-coverage` | **Pull request:** pending
- **Report:** [README.md](README.md) | **Task log:** [AGRI-216-expand-test-coverage.md](../../task-logs/AGRI-216/AGRI-216-expand-test-coverage.md) | **Status:** Ready for PR
- **Next / Blocker:** Push branch, open PR targeting `main`, and verify GitHub Actions CI passes.

---

## Coverage Summary (Baseline `a6ae3b6` → Final)

| Component | Branch Coverage (Before) | Branch Coverage (After) | Line / Stmt Coverage | Verified Test Counts |
| :--- | :---: | :---: | :---: | :--- |
| **Backend (.NET 9, merged)** | `1991 / 2462` (**80.87%**) | `2273 / 2464` (**92.25%**) | `91.97%` → **95.26%+** | `865 / 865` (`377` Unit + `374` API + `114` Integration) |
| **Frontend (Vitest / V8)** | `3331 / 4494` (**74.12%**) | `4055 / 4494` (**90.23%**) | `74.82%` → **93.64%** | `740 / 740` (`104` test files) |
| **Python (`ai/`)** | `532 / 1112` (**47.84%**) | `746 / 1112` (**67.09%**) | `54%` → **75%** | `105 / 105` (`89` Unit + `16` Integration); `.github/scripts` `98` OK (`1` skipped) |

## Key Changes

- **Backend production validation fixes (3 files):**
  - `backend/src/AgriVision.Application/Services/Implementations/PredictionService.cs`: cap `GET /api/predictions` pagination (`PageNumber <= 1_000_000`, `PageSize <= 100`) to prevent 32-bit `int` `OFFSET` overflow (`500`).
  - `backend/src/AgriVision.Application/Services/Implementations/AdminUserService.cs`: cap `GET /api/admin/audit-logs` & `/api/admin/users/audit-logs` (`pageNumber <= 1_000_000`, `pageSize <= 1000`) to prevent `OFFSET` overflow while preserving existing `AdminContractTests`.
  - `backend/src/AgriVision.Application/Services/Implementations/AgriculturalProfileService.cs`: enforce `MaxDescriptionLength = 2000` on profile create/update without DB migration.
- **New test suites (no coverage exclusions modified):**
  - Backend (7 new files): `EndpointBoundaryAndLimitTests.cs` (API pagination/string/UTF-8/file-size/Kestrel/rate-limit boundaries), 5 unit test files under `AgriVision.UnitTests`, and `SessionEventsHubAndPersistenceTests.cs` under `AgriVision.IntegrationTests`.
  - Frontend (19 new files + 1 expanded): unit/component/route/view/modal/feature edge tests + `frontend/tests/helpers/motionTokens.ts`.
  - Python (3 new files): `ai/tests/unit/inference/test_networks_and_predict_edge.py`, `ai/tests/unit/training/test_train_evaluate_and_data_edge.py`, `ai/tests/unit/tasks/agri_21/test_post_resize_and_pepper_scripts.py`.
- **Unrun scopes:** Playwright E2E, `RealCheckpoint`/`RealR2` backend integration tests, `ai/tests/checkpoint` real checkpoint tests.
