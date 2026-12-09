# AGRI-192: Mobile Notification Shortcut Popover

- **Branch:** `AGRI-192-mobile-notification-popover` (merged latest `AGRI-199-initial-mobile-app` including PR #96 / `AGRI-183`)
- **Changes:**
  - Unified notification client in `notificationApi.ts` (added `markNotificationRead` for `PUT /{id}/read`, removed duplicate `notificationsApi.ts` and `notificationsApi.test.ts`).
  - Updated `NotificationShortcutPopover.tsx` to use shared `NotificationItem`, map backend kinds, display mutation errors, and navigate via `Xem tất cả` to `/notifications`.
  - Updated `src/app/(tabs)/home.tsx` to sync on focus (`useFocusEffect`), rollback optimistic updates on error, handle `401` session expiry, and reset state on sign-out.
  - Resolved layout merge conflicts in `_layout.tsx` and `(tabs)/_layout.tsx` while preserving 3D tab-swipe transitions and `ShellTabBar` morphing orb animations.
- **Verification (2026-12-06):** `reactNative/` `pnpm typecheck`, `pnpm lint`, and `pnpm test` passed (51/51 suites, 343/343 tests) — see [AGRI-192 report](../../reports/AGRI-192/README.md).
- **Remaining:** Push notifications (device token registration) are out of scope; GitHub Actions checks pending after push.

### [2026-12-08 15:53 +07:00] Align Catalog screen typography/colors and dock orb polish
- **Changed:** Updated `reactNative/src/features/catalog/screens/CatalogScreen.tsx` to use `theme.colors` and app-standard typography (removed `serif`/`Georgia` and `theme.introduction` palette); included `reactNative/src/components/ui/ShellTabBar.tsx` dock orb sizing adjustment.
- **Verified:** `reactNative/pnpm.ps1 run typecheck` (0 errors), `lint` (0 warnings), `test tests/component/ShellScreens.test.tsx` (7/7 passed).
- **Remaining:** Push branch `AGRI-192-mobile-notification-popover` to `origin`; verify CI on PR.

### [2026-12-09 09:03 +07:00] Redirect mobile logout directly to landing page
- **Changed:** Updated `reactNative/src/features/account/AccountFeature.tsx` (`logout` now calls `router.replace('/')` instead of `router.replace('/account')`) and updated logout expectations in `AccountFlow.test.tsx`, `AccountNavigation.test.tsx`, and `account_settings_smoke.py`.
- **Verified:** `reactNative/pnpm.ps1 run typecheck` (0 errors), `lint` (0 warnings), `exec jest tests/component/AccountFlow.test.tsx tests/component/AccountNavigation.test.tsx` (2/2 suites, 21/21 passed). E2E smoke test not run locally.
- **Remaining:** Commit/push when requested; verify CI on PR.

### [2026-12-09 09:26 +07:00] Enter AI scanner directly without intermediate image-pick/capture page
- **Changed:** Updated `reactNative/src/features/diagnosis/DiagnosisEntry.tsx` to render `CameraDiagnosisFlow` directly on both `/(tabs)/diagnosis` and `/diagnosis/trial` (guarded by `useIsFocused()`), added `embedded` safe-area handling to `CameraDiagnosisFlow.tsx` / `TrialCameraScreen.tsx`, updated fallback back route in `trial-camera.tsx`, and updated `DiagnosisTrialNavigation.test.tsx`.
- **Verified:** `reactNative/pnpm.ps1 run typecheck` (0 errors), `lint` (0 warnings), `jest` on `DiagnosisTrialNavigation.test.tsx` (11/11), `TrialCameraScreen.test.tsx`, `DiagnosisScreen.test.tsx`, `ShellScreens.test.tsx` (27/27 passed).
- **Remaining:** Commit/push when requested; verify CI on PR.

### [2026-12-09 10:31 +07:00] Implement Tomato Glass Figma bottom navigation bar (node 78:852)
- **Changed:** Updated `reactNative/src/components/ui/ShellTabBar.tsx` to match Figma node `78:852` (full-width `#eeece8` bar, `#ff7d5c` protruding `46×46` active circle with shadow, `#262629` icons and `12px` labels, lift/scale transition) and updated `reactNative/tests/component/ShellTabBar.test.tsx`.
- **Verified:** `reactNative/pnpm.ps1 run typecheck` (0 errors), `lint` (0 warnings), `exec jest tests/component/ShellTabBar.test.tsx` (2/2 passed).
- **Remaining:** Commit/push when requested; verify CI on PR.
