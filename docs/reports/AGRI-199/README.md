# AGRI-199 — Initial Mobile App

## Status and scope

- Branch: `AGRI-199-initial-mobile-app` | [PR #148](https://github.com/KayPham05/AgriAI/pull/148) | Status: In Review.
- Local PR #120 recheck on 2026-12-16 (base `03c46eb4`, head `12dc1b89` plus local changes). [Migration Check](../../../.github/workflows/migration-check.yml) now scripts pending ranges and verifies the resulting IDs. A disposable PostgreSQL 16 upgrade matched 27/27 IDs from 25, with 7 SQL statements classified for review. Existing IDs and the [dev mapping](../../docker_database_guide.md) are preserved.
- [API upgrade test](../../../backend/tests/AgriVision.ApiTests/ImageDeletionWorkerTests.cs) now checks through the catalog ID. API rerun 402/402 after one transient failure in `Delete_CommitsBeforeStorageAndRetriesInWorker` (also passed separately). See [task log](../../task-logs/AGRI-199/initial-mobile-app.md) for scope. [Latest review](https://github.com/KayPham05/AgriAI/pull/120#issuecomment-7756989805) still needs remote CI and approval.
- Local Tomari follow-up: tomato-only photo guidance, dedicated recovery for an unsupported species, and disease and medicine links from saved results. Existing document routes remain available through legacy links.
- Re-review: a full 4,096-entry email tracker gives credential failures a shared 60-second retry response. Forced session cleanup reports unconfirmed prediction deletions.
- Mobile verification on 2026-12-14: Jest 433/433 across 64 suites, TypeScript and lint passed. Latest Android/iOS exports and API checks are recorded in the task log.

- Mobile catalog follow-up: crop, disease and medicine photos now load through the catalog API and R2. Missing photos show an empty state on mobile.

## Changes

- [Mobile project](../../../reactNative/README.md): Expo58 / React Native0.88.1 / React19.3.0 / TypeScript6, Expo Router, safe area/status bar and strict TypeScript alias configuration. Dependency versions follow the generated official template and Expo bundled-native map; ReactDOM pinned to the matching React version for Router peers.
- [Route layout](../../../reactNative/src/app/_layout.tsx) and [entry](../../../reactNative/src/app/index.tsx) render [WelcomeScreen](../../../reactNative/src/features/onboarding/screens/WelcomeScreen.tsx), a static scrollable native scaffold with no fake feature actions.
- [Semantic theme](../../../reactNative/src/theme/tokens.ts) inherits web colors; system font fallback. Feature/shared UI/API/storage/config/hooks/types and centralized test directories are prepared without empty runtime abstractions.
- Mobile package/lockfile/env example/ignore rules and [architecture](../../../reactNative/docs/architecture.md)/[development](../../../reactNative/docs/development.md) docs stay under reactNative. Root and mobile AGENTS.md record AGRI-199 as the future mobile branch/PR base, overriding generic main-base guidance only for mobile. Root task reports remain in their required documentation locations.

## Actual verification — 2026-11-19

Commands executed in reactNative using bundled Node24.22.3 and pnpm (final frozen-lockfile run used declared10.34.5):

| Check | Actual result |
|---|---|
| `pnpm install --frozen-lockfile` | Exit0; lockfile up to date |
| `pnpm run typecheck` | Exit0, TypeScript strict |
| `pnpm run lint` | Exit0, max-warnings0 |
| `pnpm exec expo install --check` | Exit0, dependencies up to date |
| `pnpm --package=npm@11 --package=expo-doctor dlx expo-doctor` | Exit0,20/20 checks passed |
| `pnpm exec expo export --platform all --output-dir dist/verification` | Exit0, one Android and one iOS Hermes bundle emitted; output ignored |

Initial plain Expo Doctor invocation failed three dependency-tree checks because system npm6 lacks npm8+ validation. Re-running with temporary npm11 resolved all20 checks without a global tool change. System default Node14 was not used for successful checks. Install warned that ESLint9 is deprecated upstream; it remains compatible with Expo config and lint passed. Metro emitted terminal NO_COLOR/FORCE_COLOR warnings; bundling succeeded.

No unit/component/E2E runner or feature tests are installed; no test-pass/coverage claim. No emulator/device smoke, APK/IPA, signing, API/backend/model/storage, visual accessibility validation or GitHub Actions run was performed. Android adb was not available on PATH; iOS native build requires macOS/Xcode. Exports do not establish native runtime acceptance.

## Remaining work

Scaffold is local and uncommitted; other worktrees/branches will need the user's authorized commit before relying on it as a Git baseline. Build the actual mobile screens/API/session/camera features in later tasks from AGRI-199. Add the native test runner when real behavior tests are introduced, replace template icons and validate fonts/assets. API verification/self-delete, Google native setup, real inference/private storage, signing and store policy remain separate acceptance work.

[Task log](../../task-logs/AGRI-199/initial-mobile-app.md).

## Project-local runtime — 2026-11-20

The user required Node24 only within mobile. [Project-local Node verification](project-local-node-2026-11-20.md) records the portable launcher, isolation behavior tests and fresh checks. Mobile now runs through `reactNative/pnpm.ps1`, with ignored local Node24/pnpm; the default Node14/npm6 and User/Machine PATH remain unchanged. This replaces the setup instruction to activate Node/Corepack globally; earlier results above remain historical.


## Primary checkout delivery — 2026-11-20

The user requested the mobile folder inside the original project checkout and an explicit Git push. Current mobile location is `D:/Git/HK1N4/Project1/AgriAI/reactNative` on `AGRI-199-initial-mobile-app`; earlier worktree/uncommitted statements above describe the initial preparation. The local Node24 launcher and mobile files were transferred and verified in the primary checkout. The requested remote target is origin/AGRI-199-initial-mobile-app; main is not a delivery target.

Pre-existing report additions (AGRI-128 and AGRI-132) and all52 original untracked paths were preserved outside the mobile commit. The two reports have an additional named stash backup and exact-byte originals under ignored `.cache/AGRI-199-relocation/`. Their additions were restored atop the target branch's report versions, preserving target-base content.

Fresh destination checks on 2026-11-20: frozen dependency install, runtime/environment isolation test, TypeScript strict, lint (max-warnings0), Expo dependency check, Doctor20/20 and Android+iOS export all passed in the primary checkout. Export output is ignored at reactNative/dist/checkout-verification. These are fresh executions, not reused earlier evidence. No device/API/model/signing acceptance is claimed.

## Tomato Glass UI & Analysis Motion Refactor — 2026-12-09
- Merged `AGRI-192-mobile-notification-popover` (`2e1aa78`) into `AGRI-199-initial-mobile-app` (fast-forward).
- Added shared Tomato Glass visual & motion tokens (`reactNative/src/theme/tomatoGlass.ts`) and pill CTA (`reactNative/src/components/ui/TomatoPillButton.tsx`) aligned with Figma `Tomato Glass – Landing Page` (`0N0FO0kobHiXDFlA4dEC8Q`, `Tomari · Android / Material 3`).
- Refactored Landing (`WelcomeScreen.tsx`, node `78:773`), Home (`HomeScreen.tsx`, node `78:811`), Login/Register (`LoginScreen.tsx`, nodes `78:1244` & `115:590`), Forgot Password (`ForgotPasswordScreen.tsx` & `PasswordRecoverySteps.tsx`, node `117:610`), and Change Password (`AccountSettingsScreen.tsx`) while preserving all AgriAI backend contracts and accessibility labels.
- Applied Figma's warm-golden scan sweep (`92:500`–`92:557`) and shrink-up + staggered cascade result reveal (`93:528`–`78:984`) to BOTH standard and trial diagnosis flows (`CameraDiagnosisFlow.tsx`, `DiagnosisResultFeature.tsx`, `DiagnosisResultScreen.tsx`).
- Updated Landing tests (`WelcomeScreen.test.tsx`, `IntroductionLayout.test.tsx`).
- Fresh verification via `reactNative/pnpm.ps1`: `typecheck` passed (0 errors), `lint` passed (0 warnings), `jest` passed across 11 affected suites (81/81 tests). Device/emulator runtime verification and Git push were not executed in this step.
- Logo & app icon update (2026-12-09 11:50 +07:00): Replaced `agrivision-leaf-mark.png`, `icon.png`, `android-icon-foreground.png`, `android-icon-background.png`, `android-icon-monochrome.png`, `splash-icon.png`, and `favicon.png` with rasterized PNGs from Figma `Logo/Mark` (`3:44`), and aligned `reactNative/app.json` Android adaptive icon background to `#f5f4f1`.
- System color palette refactor (2026-12-09 11:54 +07:00): Migrated global `reactNative/src/theme/tokens.ts` (`colors`, `introduction`, `catalog`, `diagnosis.scanner`), `reactNative/global.css` (light/dark Uniwind & Gluestack UI v5 CSS variables), and `NotificationShortcutPopover.tsx` shadow to the Tomato Glass crimson/warm-stone palette (`#f5f4f1`, `#fbfaf6`, `#eee5dc`, `#a6372f`, `#ff7d5c`, `#262629`, `#ded2cb`). Verified via `reactNative/pnpm.ps1`: `typecheck` (0 errors), `lint` (0 warnings), and `jest` on `ShellScreens`, `NotificationShortcutPopover`, `AccountFlow`, `HomeScreen` (4/4 suites, 25/25 tests passed).
- Real Home recent-prediction thumbnails (2026-12-09 14:17 +07:00): Replaced the hardcoded `tomato-early-blight.webp` thumbnail in `HomeScreen.tsx` with real authorized prediction images fetched via `fetchAuthorizedPredictionImage` using the active `imageId` from `GET /api/predictions` (`fetchRecentPredictions.ts`, `src/app/(tabs)/home.tsx`), falling back to a neutral sprout placeholder when no active image is available. Verified via `reactNative/pnpm.ps1`: `typecheck` (0 errors), `lint` (0 warnings), `jest tests/component/HomeScreen.test.tsx` (5/5 passed).
- Real History list thumbnails (2026-12-09 14:19 +07:00): Wired `imageId` extraction in `fetchHistoryList.ts`, parallel `fetchAuthorizedPredictionImage` loading in `src/app/(tabs)/history.tsx`, and real thumbnail rendering in `HistoryScreen.tsx` (retaining `Hết`/`AI` fallback when expired or unavailable). Verified via `reactNative/pnpm.ps1`: `typecheck` (0 errors), `lint` (0 warnings), `jest tests/component/HistoryScreen.test.tsx` (4/4 passed).
- History tab grouping (2026-12-09 14:23 +07:00): Grouped History items into `Đã gắn hồ sơ` (showing matched profile name from `filterOptions`) and `Chẩn đoán đơn` using `agriculturalProfileId` from `GET /api/predictions` (`fetchHistoryList.ts`, `HistoryScreen.tsx`, `HistoryScreen.test.tsx`). Verified via `reactNative/pnpm.ps1`: `typecheck` (0 errors), `lint` (0 warnings), `jest tests/component/HistoryScreen.test.tsx` (5/5 passed).
- Mobile realtime via SignalR LongPolling + EF Core `DataChangeInterceptor` (2026-12-09 15:40 +07:00):
  - Backend: Extended `SessionEventsHub` with `user:{userId}` & `catalog` groups and `DataChanged` event; added `IDataChangePublisher`, `DataChangePublisher`, and EF Core `DataChangeInterceptor` wired in `DependencyInjection.cs` & `Program.cs` so committed changes on `Prediction`, `UserNotification`, `AgriculturalProfile`, `User`, and catalog entities push lightweight invalidation scopes with zero database schema changes.
  - Mobile: Added zero-dependency `signalrLongPolling.ts` client and `RealtimeEventsProvider.tsx` (with foreground reconnect/refresh and instant `SessionRevoked` handling) mounted in `_layout.tsx`, and wired `useRealtimeVersion` into `Home`, `History`, `Profiles`, `Notifications`, and `Account`.
  - Verification: `dotnet test backend/tests/AgriVision.UnitTests/AgriVision.UnitTests.csproj` passed (233/233); `reactNative/pnpm.ps1` `typecheck` (0 errors), `lint` (0 warnings), `jest` on `signalrLongPolling`, `HomeScreen`, `HistoryScreen`, `AccountFlow`, `NotificationsFeature` (5/5 suites, 37/37 tests passed). Live end-to-end SignalR verification against a running backend server is pending manual restart of the backend process.
- Profile detail history thumbnails & Docker backend rebuild (2026-12-09 15:48 +07:00):
  - Rebuilt and restarted Docker `backend` (`docker compose up -d --build --no-deps backend`) and ran `docker compose run --rm --no-deps backend --migrate` (applied `LoginLockout` and `AccountDeletionReceipts`); `agriai-backend-1` is healthy on port 5080.
  - Wired real authorized prediction thumbnails (`fetchAuthorizedPredictionImage`) and realtime versions (`profiles`, `predictions`) into `src/app/profiles/[id].tsx` and `AgriculturalProfileDetailScreen.tsx`.
  - Verification via `reactNative/pnpm.ps1`: `typecheck` (0 errors), `lint` (0 warnings), `jest tests/component/AgriculturalProfileDetailScreen.test.tsx` (4/4 passed).
- UI polish & detail swipe-back fix (2026-12-09 16:50 +07:00):
  - Updated `TomatoPillButton` to Botanical Vine (`#1f5c42` / `#164430`, white ink/icon; `#e9f2ed` secondary tint) and replaced text `←` header buttons with `assets/login/back.png` and tighter spacing in `PredictionDetailScreen.tsx` & `DiagnosisResultScreen.tsx`.
  - Fixed Android detail swipe-back (`prediction/[id]`, `profiles/[id]`, `catalog/...`, etc.): passed lazy `canGoBack={() => navigation.canGoBack()}` in `_layout.tsx` (avoiding stale render-time `canGoBack()`), and added `content-back` mode in `gesturePolicy.ts` / `SwipeNavigation.tsx` so right-swiping from the content area navigates back without colliding with Android's 0–24px system edge gesture.
  - Verification via `reactNative/pnpm.ps1`: `typecheck` (0 errors), `lint` (0 warnings), `jest` on `navigationGestures` & `NavigationGestures` (2/2 suites, 32/32 tests passed).

## 2026-12-09 — Tomari diagnosis history

- Implemented the history list and saved-result detail under `reactNative/src/features/history/screens/` and connected them through the history tab and prediction route. Source Sans 3 Regular and Semibold are bundled with their OFL license.
- The filter sheet supports draft multi-selection. The route requests each selected profile, merges records by ID and date, sums profile counts, and skips exhausted profiles on later pages. The previous view is available immediately on undo while the route refreshes from the API.
- Chips support individual removal and clear all. The six-second undo notice has a shrinking timer, a final two-second color transition and a single label pulse. Selection changes animate layout and respect the device reduce-motion preference for movement.
- Verified in Android Expo Go with authenticated data. Two real records appeared in separate groups. Applying the available profile reduced the list to one record. Removing and undoing restored that filter. A saved result opened with disease, symptoms and confidence. Multi-profile selection, independent pagination and six-second expiry were verified in component tests. iOS verification was a bundle export.
- Portable pnpm typecheck and lint passed. HistoryScreen passed 8/8 tests. Full mobile Jest run passed 403/407 with four failures in AccountNavigation and Introduction. Android and iOS exports succeeded. Expo dependency check flagged six packages for version alignment (expo, expo-file-system, expo-router, expo-secure-store, expo-status-bar, react-native-screens).

## 2026-12-09 — Undo saved-result deletion

- The prediction detail route queues a confirmed deletion in the signed-in owner's PredictionDeletionProvider. History hides queued records over the underlying list. Undo restores their existing order, images and profile assignments. Deletion runs after six seconds and list pagination refreshes after success. Failure restores visibility and shows an error. Ending the session cancels unsent requests.
- Verified typecheck, lint, 15 tests across PredictionDeletion, HistoryScreen and PredictionDetailScreen, and Expo bundle exports for Android and iOS. New tests cover undo at 5999 ms, a single request at expiry, rejection recovery and owner teardown. Verification used mocked delete requests. Expo dependency check still flags six existing package versions.

### Collapsible diagnosis result details

- Updated the standard and trial diagnosis result and the saved-result detail to keep the summary visible and collapse optional content into independent sections. Shared ResultDisclosure exposes the expanded state to assistive technologies. Existing confidence warnings and medicine visibility rules still apply.
- Typecheck and lint passed. All 21 tests across DiagnosisResultScreen, DiagnosisTrialNavigation and PredictionDetailScreen passed. Android bundle export succeeded. Expo dependency check flagged six existing package versions. Device verification was not run for this change.

### Tomato result card from Figma

- Ported Figma node 154:3013 to DiagnosisResultScreen with a leaf banner, tomato-pink diagnosis card, visible model confidence and an expandable detail area. The scan transition reuses the measured photo animation and a shared reveal timeline. A short symptom preview types in over 1.2 seconds. The full symptom text remains available in a disclosure when the preview is shortened.
- Updated MediaPreview and ResultConfidence with opt-in result treatments. Typecheck, lint, 32 component tests and an Android bundle export passed. Expo dependency check reported six version mismatches. The result animation was verified in component tests and was not replayed on a device for this change.

- Matched the saved-result route to Figma node 154:3013 using the shared DiagnosisResultCard, a full-width photo banner and a pinned diagnosis action where space allows. Verified on the Android emulator with an existing history record. Typecheck, lint and 26 focused component tests passed.

- Restyled actions on new and saved results with plum primary and lavender secondary pills. The opt-in result treatment uses press compression and a spring release with reduced-motion support. Android emulator rendering, typecheck, lint, 22 focused tests and Android export passed. Expo dependency check still reports six version mismatches.

- Tried the navigator coral token #FF7D5C on diagnosis result actions with dark labels and a pale peach secondary treatment. Verified the rendered Android color, 11 focused tests, typecheck and lint.

### Detail swipe-back 3D drag & stack slide transition

- Updated `reactNative/src/components/navigation/SwipeNavigation.tsx` to track live horizontal drag (`dragX`) during swipe-back gestures and render the same silky 3D perspective transition used by the main tabs (`perspective: 1100`, `translateX`, `rotateY`, `scale`, `opacity`, cubic-bezier settle `240ms`, respecting `AccessibilityInfo.isReduceMotionEnabled()`).
- Added `animation: 'slide_from_right'` to the root `<Stack screenOptions>` in `reactNative/src/app/_layout.tsx` so stack transitions match the horizontal swipe direction.
- Verified: `tests/unit/navigationGestures.test.ts` and `tests/component/NavigationGestures.test.tsx` (2/2 suites, 32/32 tests passed), `typecheck` (exit 0), and `lint` (exit 0, 0 warnings). On-device visual replay was not run in this step.

### iOS-style live interactive swipe transitions (tabs + stack)

- Built `reactNative/src/components/navigation/InteractiveStack.tsx` on Expo Router `createStandardRouterNavigator(..., StackRouter)` and wired it into `reactNative/src/app/_layout.tsx` so detail screens slide 1:1 with the finger + subtle 3D card-flip (`perspective: 1200`, `rotateY: -8deg → 0deg → 12deg`, `scale: 0.95 → 1 → 0.94`) while revealing the live previous screen behind with parallax (`-28% -> 0%`), soft dim scrim, and card shadow. Each stack route owns a persistent `{ translateX, scrim }` `Animated.Value` pair, and programmatic pops (header `←` button) keep the exiting screen mounted in-place for `260ms` to play the same slide + 3D card-flip exit before unmounting.
- Replaced `reactNative/src/app/(tabs)/_layout.tsx` with a live horizontal `SwipeableTabs` navigator (`createStandardRouterNavigator(..., TabRouter)`) that hydrates all 5 Figma-ordered tabs (`home → catalog → diagnosis → history → account`) from `state.routeNames` via `processDescriptors`/`processState`, preloads immediate neighbor tabs (`PRELOAD`), translates the horizontal strip 1:1 with the finger (with rubber-band edges), and applies a subtle live 3D card-flip transform (`perspective: 1200`, `rotateY: ±16deg`, `scale: 0.93`, `opacity: 0.76`) to each tab page during both swipe and tap transitions (respecting reduced motion). Updated `reactNative/src/features/diagnosis/DiagnosisEntry.tsx` with a lightweight viewfinder placeholder while unfocused so swiping toward the Camera tab shows an immediate preview without activating camera hardware early.
- Verified: Jest (`navigationGestures.test.ts`, `NavigationGestures.test.tsx`, `TabGestureBar.test.tsx` — 3/3 suites, 35/35 tests passed), `typecheck` (exit 0), `lint` (exit 0, 0 warnings), and `export:android` (exit 0, 1696 modules). Re-verified `typecheck` and `lint` (both exit 0) after adding the 3D card-flip tab transition. On-device/emulator visual replay was not run in this step.

### Remove post-diagnosis catalog detail button

- Removed the `Xem chi tiết tình trạng` button and `/catalog/diseases/[id]` navigation wiring from `DiagnosisResultScreen.tsx` and `DiagnosisResultFeature.tsx`, and updated `DiagnosisResultScreen.test.tsx`.
- Verified: `DiagnosisResultScreen.test.tsx` (8/8 passed), `typecheck` (exit 0), and `lint` (exit 0, 0 warnings).

### Sync Botanical Vine button palette across mobile

- Updated `--color-action*` tokens in `reactNative/global.css`, `ActionButton.tsx`, `components/ui/button/index.tsx`, `HomeScreen.tsx` (compact 56px Botanical Vine `scanBanner` CTA; moved daily watering reminder into the weather/garden card with a reduced-motion-aware `TypedReminder` typing animation), and `WelcomeScreen.tsx` (`primaryButton`, `secondaryButton`) to the Botanical Vine tomato-stem green palette (`#1f5c42` / `#164430` / `#e9f2ed` / `#bdd4c7`, white primary ink).
- Verified: `HomeScreen.test.tsx` & `WelcomeScreen.test.tsx` (2/2 suites, 13/13 passed; re-ran `HomeScreen.test.tsx` 5/5 after compacting the CTA and moving the typed reminder into the weather card), `typecheck` (exit 0), and `lint` (exit 0, 0 warnings).

### Web registration, 2026-12-11

Scoped Tomari styling to the register mode in frontend/src/components/modals/LoginModal.tsx and frontend/src/index.css. Reused the tomato harvest photo and mobile brand mark. Updated registration selectors in the modal and introduction tests. The eight modal tests, frontend lint, typecheck and production build passed. A local browser opened registration and returned to login at 375, 768 and 1280 px. Live registration was not exercised.

### Mobile PR preparation & verification — 2026-12-11

- Scope committed and pushed on `AGRI-199-initial-mobile-app` (PR target `main`): `reactNative/` (excluding unintended empty diff on `reactNative/.env.example`), 6 `backend/` SignalR realtime files (`SessionEventsHub`, `DataChangePublisher`, `IDataChangePublisher`, `DataChangeInterceptor`, `Program.cs`, `DependencyInjection.cs`), and `AGRI-199` report/task log. Unrelated `frontend/` and local draft files remain excluded in the working tree.
- Fresh verification before push:
  - `.\reactNative\pnpm.ps1 run typecheck`: exit 0 (`tsc --noEmit`).
  - `.\reactNative\pnpm.ps1 run lint`: exit 0 (`eslint . --max-warnings=0`).
  - `.\reactNative\pnpm.ps1 test`: 60/62 suites passed, 413/420 tests passed; 2 legacy suites failed (`tests/component/AccountNavigation.test.tsx` and `tests/component/Introduction.test.tsx` due to updated Tomari landing and navigation layout).
  - `dotnet test backend/tests/AgriVision.UnitTests/AgriVision.UnitTests.csproj --no-restore`: exit 0, 233/233 passed.
- Remaining follow-ups: align the 2 legacy Jest suites (`AccountNavigation.test.tsx`, `Introduction.test.tsx`) with the refactored landing/navigation flow, align the 6 Expo dependency version warnings, and run full device/CI acceptance on the PR.

### Main merge, repo resources, and mobile operations guide — 2026-12-11

- Merged `origin/main` (`6a2d0d4`) into `AGRI-199-initial-mobile-app` in an isolated worktree (preserving dirty `frontend/` files in primary checkout) and resolved conflicts in `AGENTS.md` and `backend/src/AgriVision.API/Middleware/GlobalExceptionMiddleware.cs` (retaining both `LoginLockedException` and `UnsupportedSpeciesException` handlers).
- Added mobile operations runbook [reactNative/docs/operations.md](../../../reactNative/docs/operations.md) and quick command guide [.agents/commands/mobile.md](../../../.agents/commands/mobile.md).
- Added `/reactNative/` to `.github/CODEOWNERS` and updated mobile entry points in `README.md`, `docs/tech_stack.md`, `docs/README.md`, `.agents/commands/README.md`, and `reactNative/README.md`.
- Fresh post-merge verification: `dotnet test backend/tests/AgriVision.UnitTests/AgriVision.UnitTests.csproj` passed (292/292); `git diff --check` passed (0 whitespace issues). PR #120 description aligned with the new `.github/pull_request_template.md`.

### CI fixes after main merge (run 48697279916) — 2026-12-11

- Fixed 3 PostgreSQL migration integration tests (`CatalogImportTests`, `TomatoOnlyCatalogMigrationTests`) by aligning the pre-`TomatoOnlyCatalog` migration target to the migration immediately preceding `20261206110000_TomatoOnlyCatalog` (`20261128164702_AccountDeletionReceipts`). Verified locally with Testcontainers PostgreSQL: 30/30 passed.
- Added the 5 `account-deletion` routes from `api_manifest.json` into Folder 12 of `postman/Build-AgriVision-ApiCollection.ps1`, added semantic variables in `postman/AgriVision-Local.postman_environment.json`, extended `postman/validate_collection.cjs` to recognize sync `IActionResult` actions, and regenerated `postman/AgriVision-API.postman_collection.json` (146 requests covering all 97 manifest routes). Verified: `validate_collection.cjs` passed (all P1/P2/P3 checks) and `validator_contract.test.cjs` passed; Newman mock suite runs in CI `compose-smoke`.

### PR #120 review remediation — 2026-12-11

- **Realtime post-commit & bulk-op publishing**: Implemented `IDbTransactionInterceptor` on `DataChangeInterceptor.cs` so `DataChanged` publishes only after `TransactionCommitted` (and drops on rollback/failure), ignored lockout-only `User` column updates, and added explicit post-commit `IDataChangePublisher` calls to `CatalogDeletionService`, `CatalogImageService`, `PredictionRepository` (`AssignProfileAsync`/`RemoveProfileAsync`), and `AccountDeletionService`.
- **Auth lockout, enumeration & typed 429**: Capped login lockout at 1 hour (`3600s`) with 24-hour escalation decay, reset lockout counters on `PasswordRecovery.ResetAsync`, added dummy-BCrypt + hashed unknown-email lockout parity in `AuthService.cs`, and replaced Vietnamese string matching with `ChallengeCooldownException` + error logging in `AccountDeletionController.cs` and `UsersController.cs`.
- **Migrations**: Re-timestamped `20261207080640_LoginLockout` and `20261208164702_AccountDeletionReceipts` after `20261206110000_TomatoOnlyCatalog` and restored `Before = 20261107134812_PasswordChangeTokenPurpose` in `TomatoOnlyCatalogMigrationTests.cs` (inserting the pre-migration admin user via raw SQL).
- **Mobile & CI**: Fixed 401 recovery/reconnect in `signalrLongPolling.ts` and `RealtimeEventsProvider.tsx`, flushed pending deletions on unmount in `PredictionDeletion.tsx`, aligned `AccountNavigation.test.tsx` & `Introduction.test.tsx`, and added the `mobile` job (`typecheck`, `lint`, `test`) to `.github/workflows/ci.yml` (`ci-gate`).
- **Fresh verification**: `dotnet build backend/AgriVision.sln` (0 errors, 0 warnings); `dotnet test backend/tests/AgriVision.UnitTests` (299/299 passed); `reactNative`: `pnpm run typecheck` (0 errors), `pnpm run lint` (0 warnings), `pnpm test` (62/62 suites, 421/421 tests passed). Unrun locally: `AgriVision.ApiTests` and `AgriVision.IntegrationTests` (Docker daemon unavailable locally; verified via GitHub Actions CI).

### Mobile E2E (Maestro), integration expansion, and 90%+ Jest coverage — 2026-12-14 (updated 2026-12-16)

- **Production fix (live UUID catalog bookmarks):** Updated `reactNative/src/features/catalog/catalogBookmarks.ts`, `CatalogBookmarkButton.tsx`, `CatalogDetail.tsx`, and `src/app/catalog/saved.tsx` so bookmarks normalize IDs case-insensitively (`matchesBookmark` + `toggleCatalogBookmark`), sanitize/truncate titles, validate with `isBookmark` before writing, and enforce the `2,048`-byte UTF-8 `expo-secure-store` budget; aligned relative `.ts` import in `src/features/profiles/profileMutations.ts` for Node 24 ESM integration tests (verified compatible with Metro via `export:android`).
- **UI `testID` hooks:** Added deterministic `testID` attributes across mobile screens and shared UI primitives (`reactNative/src/components/ui/`, `src/features/`, `src/app/catalog/saved.tsx`) without altering layout or UX behavior.
- **Automated tests & tooling:** Added 15 Maestro E2E flows (`MOB-E2E-01`..`MOB-E2E-15`) with contract validator (`tests/e2e/maestroSuite.test.mjs`), portable runner/emulator/gallery scripts (`scripts/run-maestro.mjs`, `android-emulator.mjs`, `build-maestro-gallery.mjs`, escaping `<` in embedded `<script>` JSON and guarding PowerShell/platform handling), expanded integration suites (`signalrAndHttpContracts`, `catalogImagesAndRelationsApi`, `diagnosisPredictionApi`, `diagnosisErrorAndEdgeApi`, `profilesAndHistoryApi`, `securityAuthBoundaryApi`), and expanded Jest unit/component suites (`92` suites / `554` tests after syncing with `b25c4a52`).

| Check (run in `reactNative/` via `.\pnpm.ps1`) | Fresh result (`2026-12-16`) |
|---|---|
| `typecheck` (`tsc --noEmit`) | Pass (0 errors) |
| `lint` (`eslint . --max-warnings=0`) | Pass (0 errors, 0 warnings) |
| `test:coverage` (Jest, all `src/` files) | Pass (`92/92` suites, `554/554` tests) — Lines `96.89%` (`4,835/4,990`), Statements `94.81%` (`5,835/6,154`), Functions `93.98%` (`1,470/1,564`), Branches `90.14%` (`5,343/5,927`) |
| Node unit tests (`test:login`, `test:session`, `test:password-reset`, `test:account`, `test:account-settings`) | Pass (`5/5` groups, `77/77` tests) |
| `test:integration:local` (`signalrAndHttpContracts.test.mjs`) | Pass (`8/8`) |
| `test:e2e:maestro:validate` (`maestroSuite.test.mjs`) | Pass (`9/9`) |
| `export:android` (`expo export --platform android`) | Pass (Android Hermes bundle -> `dist/android`) |
| `git diff --check` | Pass (clean) |

- **Unrun scopes in this final pass:** `test:profiles-history:integration` against an isolated QA database/R2 instance, live Docker integration suites, and live Maestro E2E replay on a physical device/emulator (`MOB-E2E-01`..`15`). Unrelated untracked `docs/reports/AGRI-203/AGRI-203_postman_collection_report.docx` remains excluded from commits.

### [2026-12-21 16:34 +07:00] Resolve the PR #148 task log conflict
- **Changed:** Synced main (1b915f42) in 0d3f4308. Kept the AGRI-199 log with the #131 test history and refreshed the PR links.
- **Verified:** Mobile files match 585c351f. Jest 554/554 across 92 suites, local integration 8/8, Maestro validation 9/9, typecheck, lint and Android export passed. Expo flagged nine existing dependency mismatches.
- **Remaining:** Await CI and review. Live services and on-device Maestro flows were not rerun.

### [2026-12-21 16:53 +07:00] Integrate Google login from main into PR #148
- **Changed:** Resolved LoginScreen.tsx against fcfba64c after #145. Kept login-submit-button on the form and separate busy states for form and Google login.
- **Verified:** Login Jest 48/48, Node 36/36, Maestro validation 9/9, typecheck, lint, Android export and git diff --check passed. Expo flagged nine existing dependency mismatches.
- **Remaining:** Check CI and review. Full Jest, device sign-in and live services were not rerun locally for this sync.
