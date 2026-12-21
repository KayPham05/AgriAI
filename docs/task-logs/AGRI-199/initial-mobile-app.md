# AGRI-199 — Initial Mobile App

- **PR author:** kats205 | **Branch:** `AGRI-199-initial-mobile-app` | **Pull request:** [#148](https://github.com/KayPham05/AgriAI/pull/148)
- **Report:** [README.md](../../reports/AGRI-199/README.md) | **Status:** In Progress
- **Next / Blocker:** Await CI and domain review for #148. Verify R2 photos and live diagnosis on a device.

## 2026-11-20 — Project-local runtime

- Added `reactNative/pnpm.ps1`: portable Node24/pnpm in ignored `.tools`, process-only environment changes restored on success/failure. Updated mobile setup instructions and engine range.
- Behavior isolation test passed after initial red; frozen install/typecheck/lint/Expo dependency check/Doctor20-of-20/Android+iOS export passed through the launcher. Default Node14.21.3/npm6.14.18 and User/Machine PATH stayed unchanged.
- No global configuration, device acceptance, commit or push. [Fresh evidence](../../reports/AGRI-199/project-local-node-2026-11-20.md).


## 2026-11-20 — Primary checkout and requested push

- Transferred the mobile scaffold to D:/Git/HK1N4/Project1/AgriAI/reactNative and switched that checkout to AGRI-199-initial-mobile-app. Main was not modified.
- Preserved unrelated tracked report additions and52 original untracked paths; excluded them from the mobile commit. Exact originals/named stash remain as recovery copies.
- User explicitly authorized committing/pushing mobile to origin/AGRI-199-initial-mobile-app. Fresh destination checks are recorded below before staging; remote result is verified after the push.

- Fresh destination verification passed: frozen install, local-runtime isolation, typecheck, lint, dependency check, Doctor20/20 and both Android/iOS bundles. No device acceptance claim.

## 2026-12-09 — Tomato Glass UI & Analysis Motion Refactor
- Merged `AGRI-192-mobile-notification-popover` (`2e1aa78`) into `AGRI-199-initial-mobile-app`.
- Refactored Landing (`WelcomeScreen.tsx`), Home (`HomeScreen.tsx`), Login/Register (`LoginScreen.tsx`), Forgot Password (`ForgotPasswordScreen.tsx`, `PasswordRecoverySteps.tsx`), and Change Password (`AccountSettingsScreen.tsx`) to the Figma Tomato Glass design system (`tomatoGlass.ts`, `TomatoPillButton.tsx`).
- Applied the Figma warm-golden scan sweep + shrink-photo + staggered cascade result reveal (`CameraDiagnosisFlow.tsx`, `DiagnosisResultFeature.tsx`, `DiagnosisResultScreen.tsx`) to both main and trial scan pages.
- Verified via `reactNative/pnpm.ps1`: `typecheck` (0 errors), `lint` (0 warnings), 11 component test suites (81/81 passed). Refactor changes remain uncommitted on `AGRI-199-initial-mobile-app` pending user review/commit request.
- Replaced mobile in-app logo and launcher/splash/adaptive icons with the Tomato Glass Figma `Logo/Mark` (`3:44`) and updated `app.json` adaptive icon background to `#f5f4f1`.
- Refactored the full mobile system color palette in `tokens.ts`, `global.css`, and `NotificationShortcutPopover.tsx` to Tomato Glass (`#a6372f` primary, `#ff7d5c` accent, `#f5f4f1` canvas, `#fbfaf6` surface, `#ded2cb` border). Verified: `typecheck` (0 errors), `lint` (0 warnings), 4 themed component suites (25/25 passed).
- Fixed Home recent-prediction thumbnails to load real authorized prediction images from `/api/predictions/{id}/images/{imageId}` instead of a static placeholder leaf photo (`fetchRecentPredictions.ts`, `home.tsx`, `HomeScreen.tsx`, `HomeScreen.test.tsx`). Verified: `typecheck`, `lint`, `HomeScreen.test.tsx` (5/5 passed).
- Wired real authorized prediction thumbnails into the History tab (`fetchHistoryList.ts`, `history.tsx`, `HistoryScreen.tsx`, `HistoryScreen.test.tsx`). Verified: `typecheck`, `lint`, `HistoryScreen.test.tsx` (4/4 passed).
- Grouped History tab into `Đã gắn hồ sơ` (with profile label) and `Chẩn đoán đơn` (`fetchHistoryList.ts`, `HistoryScreen.tsx`, `HistoryScreen.test.tsx`). Verified: `typecheck`, `lint`, `HistoryScreen.test.tsx` (5/5 passed).
- Implemented BE -> Mobile realtime via SignalR LongPolling (`/api/session-events`) + EF Core `DataChangeInterceptor` (0 DB changes) with `signalrLongPolling.ts`, `RealtimeEventsProvider.tsx`, and `useRealtimeVersion` wired into `Home`, `History`, `Profiles`, `Notifications`, and `Account`. Verified: backend `dotnet test` (233/233), mobile `typecheck`, `lint`, and 5 Jest suites (37/37 passed).
- Rebuilt/migrated Docker `backend` (healthy on port 5080) and wired real authorized prediction thumbnails + realtime refresh into Profile Detail (`profiles/[id].tsx`, `AgriculturalProfileDetailScreen.tsx`). Verified: `typecheck`, `lint`, `AgriculturalProfileDetailScreen.test.tsx` (4/4 passed).
- Updated `TomatoPillButton` to Botanical Vine (`#1f5c42`), polished result header back arrow (`PredictionDetailScreen.tsx`, `DiagnosisResultScreen.tsx`), and fixed Android detail swipe-back (`_layout.tsx`, `gesturePolicy.ts`, `SwipeNavigation.tsx`). Verified: `typecheck`, `lint`, `navigationGestures` & `NavigationGestures` (32/32 passed).

## 2026-12-09 — Mobile diagnosis history
- Shipped the Tomari history list, saved-result layout, multi-profile filtering and six-second undo in the mobile working tree. See the [technical report](../../reports/AGRI-199/README.md).
- Android emulator list, filter, undo and detail verified. Typecheck, lint, history tests and both mobile bundle exports passed. Full Jest run has four failures in account navigation and introduction. Expo reports six dependency-version warnings.

- Added a six-second undo to confirmed history deletion across the detail route, session provider and history screen. Typecheck, lint, 15 relevant tests and Android/iOS exports passed. See the [technical report](../../reports/AGRI-199/README.md) for coverage and verification limits.

- Added collapsed detail sections to fresh and saved diagnosis results. Typecheck, lint, 21 relevant tests and Android export passed. See the [technical report](../../reports/AGRI-199/README.md).

- Ported the tomato-pink diagnosis result and incremental reveal to the mobile result screen. Typecheck, lint, 32 targeted tests and Android export passed. See the [technical report](../../reports/AGRI-199/README.md).

- Aligned saved-result detail with the redesigned diagnosis screen. Checked the existing record on Android and passed 26 component tests, typecheck and lint.

- Differentiated result actions from delete with plum buttons and press feedback. Verified Android rendering, typecheck, lint, 22 component tests and Android export.

- Applied the navigator coral token to result actions. Android rendering, 11 component tests, typecheck and lint passed.

- Added silky 3D drag-back transition (`SwipeNavigation.tsx`) and `animation: 'slide_from_right'` (`_layout.tsx`) for detail screens to match main tab transitions, with reduced-motion support. Verified: `navigationGestures` & `NavigationGestures` (32/32 passed), `typecheck`, and `lint` (0 warnings). See the [technical report](../../reports/AGRI-199/README.md).

- Upgraded both root stack (`InteractiveStack.tsx`, `_layout.tsx`) and main tabs (`(tabs)/_layout.tsx`, `DiagnosisEntry.tsx`) to iOS-style live 1:1 interactive swipe transitions with a subtle 3D card-flip effect on tab changes, hydrating all 5 Figma-ordered tabs (`home → catalog → diagnosis → history → account`) via `processDescriptors`/`processState` + neighbor `PRELOAD` and zero new native dependencies. Verified: 3 Jest suites (35/35 passed), `typecheck`, `lint`, and `export:android`. See the [technical report](../../reports/AGRI-199/README.md).

- Removed the post-diagnosis `Xem chi tiết tình trạng` button and route push from `DiagnosisResultScreen.tsx` and `DiagnosisResultFeature.tsx`. Verified: `DiagnosisResultScreen.test.tsx` (8/8 passed), `typecheck`, and `lint`. See the [technical report](../../reports/AGRI-199/README.md).

- Synced the Botanical Vine tomato-stem green button palette (`#1f5c42` / `#164430` / `#e9f2ed`) across `global.css`, `ActionButton`, `button`, `HomeScreen`, and `WelcomeScreen`. Verified: `HomeScreen` & `WelcomeScreen` (13/13 passed), `typecheck`, and `lint`. See the [technical report](../../reports/AGRI-199/README.md).

- Implemented the Tomari web registration modal. Verified eight modal tests, lint, typecheck, build and three browser widths. See the [technical report](../../reports/AGRI-199/README.md).

## 2026-12-11 — Mobile push and PR to main

- Committed and pushed `reactNative/`, 6 `backend/` SignalR realtime files, and `AGRI-199` docs on `AGRI-199-initial-mobile-app` (preserving `reactNative/.env.example` and excluding unrelated `frontend/` and draft files), then opened the PR targeting `main`.
- Fresh checks: mobile `typecheck` (0 errors), mobile `lint` (0 warnings), backend unit tests (233/233 passed), mobile full Jest (60/62 suites, 413/420 tests passed; 2 legacy suites `AccountNavigation.test.tsx` and `Introduction.test.tsx` remain to be aligned). See [technical report](../../reports/AGRI-199/README.md).
- Merged `origin/main` (`6a2d0d4`) in an isolated worktree, resolved `AGENTS.md` and `GlobalExceptionMiddleware.cs`, added [mobile operations guide](../../../reactNative/docs/operations.md), `.agents/commands/mobile.md`, `/reactNative/` in `.github/CODEOWNERS`, and updated root/docs entry points. Verified post-merge backend unit tests (292/292 passed) and `git diff --check` (0 issues), pushed to `origin/AGRI-199-initial-mobile-app`, and synced PR #120 description.
- Fixed CI failures from run `48697279916`: updated pre-`TomatoOnlyCatalog` migration target in `CatalogImportTests.cs` & `TomatoOnlyCatalogMigrationTests.cs` (verified 30/30 Testcontainers PostgreSQL tests passed), and added the 5 `account-deletion` routes to Postman generator/collection/environment/validator (146 requests / 97 manifest routes, `validate_collection.cjs` and `validator_contract.test.cjs` passed). Pushed fixes to `origin/AGRI-199-initial-mobile-app`.

### [2026-12-11 15:37 +07:00] Address PR #120 review findings from @kats205
- **Changed:** `DataChangeInterceptor.cs`, `CatalogDeletionService.cs`, `CatalogImageService.cs`, `PredictionRepository.cs`, `AccountDeletionService.cs`, `AuthService.cs`, `PasswordRecovery.cs`, `EmailTwoFactor.cs`, `ChallengeCooldownException.cs`, `AccountDeletionController.cs`, `UsersController.cs`, `20261207080640_LoginLockout.*`, `20261208164702_AccountDeletionReceipts.*`, `TomatoOnlyCatalogMigrationTests.cs`, `signalrLongPolling.ts`, `RealtimeEventsProvider.tsx`, `PredictionDeletion.tsx`, `AccountNavigation.test.tsx`, `Introduction.test.tsx`, `.github/workflows/ci.yml`, `docs/reports/AGRI-199/README.md` - resolved all 5 blocking and 5 minor findings from PR #120 review.
- **Verified:** `dotnet build backend/AgriVision.sln` (0 warnings, 0 errors), `AgriVision.UnitTests` (299/299 passed), mobile `typecheck` (0 errors), `lint` (0 warnings), `jest` (62/62 suites, 421/421 tests passed); Unrun/Blocked: `AgriVision.ApiTests` & `AgriVision.IntegrationTests` (Docker daemon unavailable locally; delegated to CI).
- **Remaining:** Push to `origin/AGRI-199-initial-mobile-app`, update PR #120 description, await green CI and `@kats205` approval.

### [2026-12-13 10:18 +07:00] Address PR #120 re-review
- **Changed:** Await queued prediction deletes before logout or token clearing, cap unknown-email lockout entries, and document renamed migration IDs for dev databases.
- **Verified:** Jest 423/423 across 62 suites, mobile typecheck and lint passed, backend unit tests 299/299, focused auth API tests 43/43. See the [technical report](../../reports/AGRI-199/README.md).
- **Remaining:** Commit and push after authorization. Full backend integration and device E2E were not run.

### [2026-12-13 11:09 +07:00] Address PR #120 saturation and session re-review
- **Changed:** Moved unknown-email tracking to a DI singleton with isolated test instances and a uniform retry response when full. Added a warning for unconfirmed deletes after forced session cleanup.
- **Verified:** Both new tests reproduced their findings before the fix. Backend unit tests with coverage 300/300, backend API tests 354/354, mobile Jest 424/424 across 62 suites, typecheck and lint passed. See the [technical report](../../reports/AGRI-199/README.md).
- **Remaining:** Await fresh PR checks. Full backend integration and device E2E were not run locally.

### [2026-12-14 09:02 +07:00] Align mobile diagnosis and references with Tomari

- **Changed:** Handle the unsupported-species response in both analysis flows. Show tomato-only capture guidance, link disease and medicine details from saved results, and remove the document tile from the catalog landing while keeping legacy links.
- **Verified:** Jest 430/430 across 63 suites, focused rerun 32/32, TypeScript, lint, and the Expo dependency check against its local compatibility map passed.
- **Remaining:** Device and live inference checks were not run.

### [2026-12-14 09:11 +07:00] Verify mobile release bundles

- **Changed:** Updated the report with export evidence from the mobile checkout.
- **Verified:** Expo export with two Metro workers completed and produced Android and iOS Hermes bundles.
- **Remaining:** Device testing and live inference were not run.

### [2026-12-14 10:51 +07:00] Load mobile catalog photos through the R2-backed API

- **Changed:** Catalog lists, detail screens, the tomato shortcut and related rows use versioned same-origin image URLs. Missing or failed images show an empty state. Local catalog text remains available.
- **Verified:** Full Jest passed 431/431 before the new flow suite, which passed in the 17/17 focused rerun. TypeScript, lint and Android/iOS Hermes exports passed. Docker returned all 11 tomato and 19 medicine photos.
- **Remaining:** Device and emulator testing were not run. The online Expo compatibility check reported eight newer dependency versions.

### [2026-12-14 10:57 +07:00] Verify the mobile changes for PR delivery

- **Verified:** Complete mobile Jest passed 433/433 across 64 suites. TypeScript, ESLint and diff checks passed.
- **Remaining:** Review PR #120 and verify catalog images on a device against the R2-enabled catalog backend.

### [2026-12-14 12:01 +07:00] Add Maestro E2E suite, expand mobile unit/integration tests to 90%+ coverage, and address review findings
- **Changed:** `reactNative/src/features/catalog/{catalogBookmarks.ts,CatalogBookmarkButton.tsx}`, `reactNative/src/app/catalog/saved.tsx` (live UUID bookmark fix), `reactNative/src/features/profiles/profileMutations.ts`, UI `testID` hooks across `reactNative/src/`, `reactNative/tests/{unit,component,integration,e2e}/`, `reactNative/scripts/{run-maestro,android-emulator,build-maestro-gallery}.mjs`, `reactNative/package.json`, `docs/reports/AGRI-199/README.md` — restored 4 deleted `.agents/` files, added 15 Maestro flows (`MOB-E2E-01`..`15`, removing hardcoded personal name in flow 14), tightened integration/Jest assertions and `afterEach`/env cleanup, and raised Jest coverage past 90% across all metrics.
- **Verified:** `typecheck` (0 errors), `lint` (0 warnings), `test:coverage` (`90/90` suites, `539/539` tests; Lines `96.96%`, Statements `94.87%`, Functions `94.03%`, Branches `90.12%`), 5 Node unit test groups (`5/5`), `test:integration:local` (`8/8`), `test:e2e:maestro:validate` (`9/9`), `export:android` (`1,696` modules), `git diff --check` (clean); Unrun/Blocked: `test:profiles-history:integration` on an isolated QA DB/R2 instance and live Maestro E2E replay on a physical device/emulator in this final pass.
- **Remaining:** Rename/align branch to `AGRI-199-<short-description>`, commit excluding untracked `docs/reports/AGRI-203/AGRI-203_postman_collection_report.docx`, and open PR into `AGRI-199-initial-mobile-app` (separating the live UUID bookmark production fix from `testID` and test additions).

### [2026-12-14 14:02 +07:00] Align mobile READMEs, test docs, operations guide, and command reference
- **Changed:** `reactNative/README.md`, `reactNative/tests/README.md`, `reactNative/tests/e2e/maestro/README.md`, `reactNative/docs/development.md`, `reactNative/docs/operations.md`, `.agents/commands/mobile.md` — aligned project structure, CI status, coverage metrics (`90` Jest suites / `539` tests, `96.96%` lines / `90.12%` branches), single-test run commands, portable Android Emulator commands, Flow 14 env vars (`QA_TEMP_NAME`/`QA_RESTORE_NAME`), and Maestro Studio Desktop recording notes.
- **Verified:** Relative markdown link audit across all 8 docs (`BROKEN_LINKS=0`), `lint` (0 warnings), `test:e2e:maestro:validate` (`9/9`), `git diff --check` (clean); Unrun: code-only runtime suites unchanged since commit `0c4e9bd`.
- **Remaining:** Commit the documentation alignment on `AGRI-199-mobile-e2e-and-test-coverage` (excluding untracked `docs/reports/AGRI-203/AGRI-203_postman_collection_report.docx`), push, and open PR into `AGRI-199-initial-mobile-app`.

### [2026-12-15 19:50 +07:00] Address PR #120 re-review (`bfebbcb4`) and merge `origin/main`

- **Changed:** Added `LoginThrottledException` (`429 LOGIN_RATE_LIMITED` without `retryAfterSeconds`) in `AuthService.cs` and `GlobalExceptionMiddleware.cs` so tracker-capacity throttling stays generic and uniform; moved SignalR `backoffMs` and unauthorized-counter resets in `signalrLongPolling.ts` to after a successful poll; merged `origin/main` (resolving 5 conflicts + `SessionEventsHub.cs` duplicate members and updating `ControllerClaimsAndErrorTests.cs` to `ChallengeCooldownException`; `docs/docker_database_guide.md` now matches P3).
- **Verified:** `dotnet build backend/AgriVision.sln` (0 warnings, 0 errors, `net10.0`), `AgriVision.UnitTests` (395/395), mobile `typecheck` (0 errors), `lint` (0 warnings), `test:login` (34/34), `jest` (64/64 suites, 434/434 tests); Unrun/Blocked: `AgriVision.IntegrationTests` & `AgriVision.ApiTests` (Docker unavailable locally; to be verified by GitHub Actions CI).
- **Remaining:** Commit and push on authorization, then await green CI and `@kats205` approval on PR #120.

### [2026-12-16 09:42 +07:00] Recheck PR #120 after fast-forward to 12dc1b89
- **Changed:** Preserved EF IDs, generated SQL for each pending range, checked applied history and replaced the fixed API baseline count with the catalog boundary. Rechecked five GitHub review comments.
- **Verified:** Local PostgreSQL 16 upgrade 25 to 27 (REVIEW), migration tests 9/9, backend unit 395/395, API 402/402 on retry (first 401/402, [details](../../reports/AGRI-199/README.md)), login 34/34, Jest 434/434 (64 suites). YAML and six Bash steps parsed.
- **Remaining:** Remote CI and approval pending. Full integration, base API compatibility probes, real R2/checkpoint and device verification were not rerun locally. Revisit the mobile branch rule after merge.

### [2026-12-16 10:16 +07:00] Sync AGRI-199-mobile-e2e-and-test-coverage with origin/AGRI-199-initial-mobile-app (`b25c4a52`)
- **Changed:** Merged `origin/AGRI-199-initial-mobile-app` (`b25c4a52`) in an isolated worktree, resolved 4 conflicts (`CatalogScreen.tsx`, `CatalogList.tsx`, `signalrLongPolling.test.ts`, `initial-mobile-app.md`), updated `ProvidersAndPreviewEdges.test.tsx` (`registerBeforeSessionEnd` flush & unmount abort), `diagnosisPredictionApi.test.mjs` (`reason: 'unsupported-species'`), `09_catalog_browse_search.yaml` (removed `catalog-documents-tile`), `15_diagnosis_error_and_logout.yaml` (`Chỉ hỗ trợ lá cà chua` / `Chọn ảnh khác`), and `tests/e2e/maestro/README.md`.
- **Verified:** `typecheck` (0 errors), `lint` (0 warnings), `test:coverage` (`92/92` suites, `552/552` tests; Lines `96.91%`, Statements `94.79%`, Functions `93.91%`, Branches `90.18%`), 5 Node unit test groups (`77/77`), `test:integration:local` (`8/8`), `test:e2e:maestro:validate` (`9/9`), `export:android` (pass), `git diff --check` (clean); Unrun: live Docker integration suites and on-device Maestro replay in this sync pass.
- **Remaining:** Commit the resolved merge, push `AGRI-199-mobile-e2e-and-test-coverage`, and refresh PR #131 description once authorized.

### [2026-12-16 10:33 +07:00] Address PR #131 review findings (bookmarks byte budget, scripts, privacy, docs)
- **Changed:** `catalogBookmarks.ts` & `CatalogBookmarks.test.tsx` (case-insensitive `id` normalization & `matchesBookmark`, title truncation/sanitization, pre-write validation, `<= 2,048`-byte UTF-8 `SecureStore` budget), `android-emulator.mjs` (win32 guard, PowerShell single-quote escaping, `renameSync`), `build-maestro-gallery.mjs` & `maestroSuite.test.mjs` (`<` script JSON escaping + XSS test + synthetic `192.0.2.10:5555`/`MOCK_USB_DEVICE_01`), `run-maestro.mjs`, `profileMutations.ts` (ESM `.ts` comment), `reactNative/README.md`, `reactNative/tests/README.md`, `reactNative/tests/e2e/maestro/README.md`, `docs/reports/AGRI-199/README.md` (removed local `D:\` paths and synced `92` suites / `554` tests metrics).
- **Verified:** `typecheck` (0 errors), `lint` (0 warnings), `test:coverage` (`92/92` suites, `554/554` tests; Lines `96.89%`, Statements `94.81%`, Functions `93.98%`, Branches `90.14%`), `test:integration:local` (`8/8`), `test:e2e:maestro:validate` (`9/9`), personal-data scan (`0` matches), `git diff --check` (clean); Unrun: live Docker integration suites and on-device Maestro replay in this pass.
- **Remaining:** Commit and push review fixes to `origin/AGRI-199-mobile-e2e-and-test-coverage` and update PR #131 description once authorized.

### [2026-12-21 16:34 +07:00] Resolve the PR #148 task log conflict
- **Changed:** Synced main (1b915f42) in 0d3f4308. Kept the AGRI-199 log with the #131 test history and refreshed the PR links.
- **Verified:** Mobile files match 585c351f. Jest 554/554 across 92 suites, local integration 8/8, Maestro validation 9/9, typecheck, lint and Android export passed. Expo flagged nine existing dependency mismatches.
- **Remaining:** Await CI and review. Live services and on-device Maestro flows were not rerun.

### [2026-12-21 16:53 +07:00] Integrate Google login from main into PR #148
- **Changed:** Resolved LoginScreen.tsx against fcfba64c after #145. Kept login-submit-button on the form and separate busy states for form and Google login.
- **Verified:** Login Jest 48/48, Node 36/36, Maestro validation 9/9, typecheck, lint, Android export and git diff --check passed. Expo flagged nine existing dependency mismatches.
- **Remaining:** Check CI and review. Full Jest, device sign-in and live services were not rerun locally for this sync.
