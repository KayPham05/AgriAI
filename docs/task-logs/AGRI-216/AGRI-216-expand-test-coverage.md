# AGRI-216 - Expand Test Branch Coverage & Harden API Limits

- **Owner:** Nguyen Quang Vinh (`@nguyenquangvinh159`) | **Branch:** `AGRI-216-expand-test-coverage` | **Pull request:** [#132](https://github.com/KayPham05/AgriAI/pull/132)
- **Report:** [README.md](../../reports/AGRI-216/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Commit and push PR #132 review fixes; confirm CI passes and await reviewer approval.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-14 20:48 +07:00] Complete Backend, Frontend, and Python coverage expansion and API limit fixes
- **Changed:** Added 7 Backend test files (including `EndpointBoundaryAndLimitTests.cs`), 19 Frontend test files (+ `motionTokens.ts` and `CameraCaptureModal.test.tsx` updates), 3 Python `unittest` files under `ai/tests/unit/`, and hardened pagination/description limits in `PredictionService.cs`, `AdminUserService.cs`, and `AgriculturalProfileService.cs`; documented summary in [README.md](../../reports/AGRI-216/README.md).
- **Verified:** Backend Release build (`-p:LangVersion=12` for local .NET SDK 9.0.123) + `865/865` passed (`377` Unit, `374` API incl. `ApiManifestTests`, `114` Integration `Category!=RealCheckpoint&Category!=RealR2`), merged branch coverage `2273/2464` (`92.25%`); Frontend `typecheck` + `lint` (0 errors/warnings) + `740/740` Vitest passed, branch coverage `4055/4494` (`90.23%`); Python `105/105` AI tests (`89` unit + `16` integration) + `.github/scripts` `98` OK (`1` skipped), branch coverage `746/1112` (`67.09%`). Unrun: Playwright E2E, `RealCheckpoint`/`RealR2`, `ai/tests/checkpoint`.
- **Remaining:** Push branch `AGRI-216-expand-test-coverage`, create PR to `main`, and verify CI gate passes.

### [2026-12-15 11:41 +07:00] Sync latest main (871e5920) and refresh coverage report
- **Changed:** Merged `origin/main` (`a2b17fc0` PR #129 and `871e5920` PR #133–#135) cleanly into `AGRI-216-expand-test-coverage` (`609314b0`), linked PR #132, and updated verified coverage metrics in [README.md](../../reports/AGRI-216/README.md).
- **Verified:** On `609314b0`: Backend (`.NET 10` via Docker, `-p:LangVersion=12`) build `0` errors/`0` warnings, `875/875` passed (`380` Unit, `380` API, `115` Integration `Category!=RealCheckpoint&Category!=RealR2`), merged branch coverage `2294/2484` (`92.35%`, line `96.11%`); Frontend (`Vitest 5.1.2`) `typecheck` + `lint` + `765/765` passed (`106` files), branch coverage `4092/4540` (`90.13%`, line `93.63%`); Python `105/105` AI tests (`89` unit + `16` integration) + `.github/scripts` `107` OK (`3` skipped on Windows), branch coverage `746/1112` (`67.09%`, line `76.89%`). Unrun: Playwright E2E, `RealCheckpoint`/`RealR2`, `ai/tests/checkpoint`.
- **Remaining:** Push updated branch to `origin/AGRI-216-expand-test-coverage`, confirm GitHub Actions CI passes on PR #132, and await domain review.

### [2026-12-15 11:58 +07:00] Address PR #132 review feedback
- **Changed:** Added `maxLength={2000}` to the description `Textarea` in `frontend/src/components/agricultural-profile/AgriculturalProfileForm.tsx` with a matching test in `AgriculturalProfileForm.test.tsx`, restored all 4 original cases in `frontend/tests/component/modals/CameraCaptureModal.test.tsx` (active stream `stop()` once on close, retry clearing error and binding new stream, `unmount` with late-resolving permission, permission-failure disabled state) while keeping the new capture/retake/facing-mode/late-close tests, and refreshed PR #132 description plus [README.md](../../reports/AGRI-216/README.md).
- **Verified:** Frontend `biome format`, `corepack pnpm typecheck` (0 errors), `corepack pnpm lint` (0 errors/warnings across 329 files), and `corepack pnpm run test:coverage`: `106/106` test files, `770/770` passed (`AgriculturalProfileForm.test.tsx` `5/5`, `CameraCaptureModal.test.tsx` `6/6`), branch coverage `4092/4540` (`90.13%`, line `93.63%`). Backend (`875/875`, `92.35%`) and Python (`105/105` AI + `107` `.github/scripts`, `67.09%`) unchanged from `609314b0`. Unrun: Playwright E2E, `RealCheckpoint`/`RealR2`, `ai/tests/checkpoint`.
- **Remaining:** Commit and push review fixes to `AGRI-216-expand-test-coverage` once approved by user, then verify CI on PR #132.
