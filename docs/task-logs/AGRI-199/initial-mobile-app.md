# AGRI-199 — Initial Mobile App

- Created AGRI-199-initial-mobile-app from main at b3b5d31 in an isolated worktree; preserved all original dirty work. No AGRI-195 branch, commit or push.
- Initialized reactNative with Expo/TypeScript/Router, one native starter screen, theme, feature/shared/test directories and setup docs. Added persistent mobile base-branch instructions.
- Actual checks: frozen install, typecheck, lint, Expo dependency check, Doctor20/20 and Android+iOS bundle export passed. Doctor needed temporary npm11 because system npm6 could not validate its dependency trees.
- No feature tests/native-device/API/model/signing acceptance run. Scaffold remains uncommitted; feature implementation follows in separate mobile tasks.

[Verification and limits](../../reports/AGRI-199/README.md).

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

### [2026-12-14 12:01 +07:00] Add Maestro E2E suite, expand mobile unit/integration tests to 90%+ coverage, and address review findings
- **Changed:** `reactNative/src/features/catalog/{catalogBookmarks.ts,CatalogBookmarkButton.tsx}`, `reactNative/src/app/catalog/saved.tsx` (live UUID bookmark fix), `reactNative/src/features/profiles/profileMutations.ts`, UI `testID` hooks across `reactNative/src/`, `reactNative/tests/{unit,component,integration,e2e}/`, `reactNative/scripts/{run-maestro,android-emulator,build-maestro-gallery}.mjs`, `reactNative/package.json`, `docs/reports/AGRI-199/README.md` — restored 4 deleted `.agents/` files, added 15 Maestro flows (`MOB-E2E-01`..`15`, removing hardcoded personal name in flow 14), tightened integration/Jest assertions and `afterEach`/env cleanup, and raised Jest coverage past 90% across all metrics.
- **Verified:** `typecheck` (0 errors), `lint` (0 warnings), `test:coverage` (`90/90` suites, `539/539` tests; Lines `96.96%`, Statements `94.87%`, Functions `94.03%`, Branches `90.12%`), 5 Node unit test groups (`5/5`), `test:integration:local` (`8/8`), `test:e2e:maestro:validate` (`9/9`), `export:android` (`1,696` modules), `git diff --check` (clean); Unrun/Blocked: `test:profiles-history:integration` on an isolated QA DB/R2 instance and live Maestro E2E replay on a physical device/emulator in this final pass.
- **Remaining:** Rename/align branch to `AGRI-199-<short-description>`, commit excluding untracked `docs/reports/AGRI-203/AGRI-203_postman_collection_report.docx`, and open PR into `AGRI-199-initial-mobile-app` (separating the live UUID bookmark production fix from `testID` and test additions).

### [2026-12-14 14:02 +07:00] Align mobile READMEs, test docs, operations guide, and command reference
- **Changed:** `reactNative/README.md`, `reactNative/tests/README.md`, `reactNative/tests/e2e/maestro/README.md`, `reactNative/docs/development.md`, `reactNative/docs/operations.md`, `.agents/commands/mobile.md` — aligned project structure, CI status, coverage metrics (`90` Jest suites / `539` tests, `96.96%` lines / `90.12%` branches), single-test run commands, portable Android Emulator commands, Flow 14 env vars (`QA_TEMP_NAME`/`QA_RESTORE_NAME`), and Maestro Studio Desktop recording notes.
- **Verified:** Relative markdown link audit across all 8 docs (`BROKEN_LINKS=0`), `lint` (0 warnings), `test:e2e:maestro:validate` (`9/9`), `git diff --check` (clean); Unrun: code-only runtime suites unchanged since commit `0c4e9bd`.
- **Remaining:** Commit the documentation alignment on `AGRI-199-mobile-e2e-and-test-coverage` (excluding untracked `docs/reports/AGRI-203/AGRI-203_postman_collection_report.docx`), push, and open PR into `AGRI-199-initial-mobile-app`.
