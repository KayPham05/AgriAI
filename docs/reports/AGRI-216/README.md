# AGRI-216 · Expand Test Branch Coverage & API Limit Validation

- **Owner:** Nguyen Quang Vinh (`@nguyenquangvinh159`) | **Branch:** `AGRI-216-expand-test-coverage` | **Pull request:** [#132](https://github.com/KayPham05/AgriAI/pull/132)
- **Report:** [README.md](README.md) | **Task log:** [AGRI-216-expand-test-coverage.md](../../task-logs/AGRI-216/AGRI-216-expand-test-coverage.md) | **Status:** Ready for PR
- **Next / Blocker:** Commit and push PR #132 review fixes; re-verify CI gate and await reviewer approval.

---

## Coverage Summary (Baseline `a6ae3b6` → Merged `609314b0` on `main` `871e5920`)

| Component | Branch Coverage (Before) | Branch Coverage (After) | Line / Stmt Coverage | Verified Test Counts |
| :--- | :---: | :---: | :---: | :--- |
| **Backend (.NET 10, merged)** | `1991 / 2462` (**80.87%**) | `2294 / 2484` (**92.35%**) | `91.97%` → **96.11%** (`4821/5016`) | `875 / 875` (`380` Unit + `380` API + `115` Integration) |
| **Frontend (Vitest 5.1.2 / V8)** | `3331 / 4494` (**74.12%**) | `4092 / 4540` (**90.13%**) | `74.82%` → **93.63%** (`91.57%` stmts) | `770 / 770` (`106` test files); `typecheck` & `lint` pass |
| **Python (`ai/`)** | `532 / 1112` (**47.84%**) | `746 / 1112` (**67.09%**) | `54%` → **76.89%** (`2961/3851`, combined `75%`) | `105 / 105` (`89` Unit + `16` Integration); `.github/scripts` `107` OK (`3` skipped on Windows) |

## Key Changes

- **Backend production validation fixes (3 files):**
  - `backend/src/AgriVision.Application/Services/Implementations/PredictionService.cs`: cap `GET /api/predictions` pagination (`PageNumber <= 1_000_000`, `PageSize <= 100`) to prevent 32-bit `int` `OFFSET` overflow (`500`).
  - `backend/src/AgriVision.Application/Services/Implementations/AdminUserService.cs`: cap `GET /api/admin/audit-logs` & `/api/admin/users/audit-logs` (`pageNumber <= 1_000_000`, `pageSize <= 1000`) to prevent `OFFSET` overflow while preserving existing `AdminContractTests`.
  - `backend/src/AgriVision.Application/Services/Implementations/AgriculturalProfileService.cs`: enforce `MaxDescriptionLength = 2000` on profile create/update without DB migration.
- **New test suites (no coverage exclusions modified):**
  - Backend (7 new files): `EndpointBoundaryAndLimitTests.cs` (API pagination/string/UTF-8/file-size/Kestrel/rate-limit boundaries), 5 unit test files under `AgriVision.UnitTests`, and `SessionEventsHubAndPersistenceTests.cs` under `AgriVision.IntegrationTests`.
- **Frontend UI & tests (`1 UI alignment` + `19 new files` + `2 expanded`):**
  - `frontend/src/components/agricultural-profile/AgriculturalProfileForm.tsx`: add `maxLength={2000}` on description `Textarea` to match backend `MaxDescriptionLength = 2000` (with test in `AgriculturalProfileForm.test.tsx`).
  - Unit/component/route/view/modal/feature edge tests + `frontend/tests/helpers/motionTokens.ts`; keep all original regression cases in `CameraCaptureModal.test.tsx` alongside the new capture/retake/facing-mode/close-late-stream tests.
  - Python (3 new files): `ai/tests/unit/inference/test_networks_and_predict_edge.py`, `ai/tests/unit/training/test_train_evaluate_and_data_edge.py`, `ai/tests/unit/tasks/agri_21/test_post_resize_and_pepper_scripts.py`.
- **Unrun scopes:** Playwright E2E, `RealCheckpoint`/`RealR2` backend integration tests, `ai/tests/checkpoint` real checkpoint tests.
