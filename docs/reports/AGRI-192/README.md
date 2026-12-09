# AGRI-192 — Mobile In-App Notifications Shortcut

## Summary
Implemented and unified the in-app notification shortcut popover in `reactNative/` on top of the merged `AGRI-183` full inbox (`/notifications`) in `AGRI-199-initial-mobile-app` (branch `AGRI-192-mobile-notification-popover`), matching Figma page `10 Thông báo · Notifications` (`171:2`, frame `172:2`) while preserving the 3D tab-swipe transitions and dock animations.

## Changes
- `reactNative/src/features/notifications/notificationApi.ts`: Extended the shared notification API (from `AGRI-183`) with `markNotificationRead` (`PUT /api/users/notifications/{id}/read`) and removed the duplicate `notificationsApi.ts` client.
- `reactNative/src/features/notifications/components/NotificationShortcutPopover.tsx`: Uses shared `NotificationItem` types, maps backend notification kinds (`Warning`/`ImageExpiring`, `AccountRestored`, `System`), displays inline mutation errors, and adds a `Xem tất cả` shortcut to `/notifications`.
- `reactNative/src/app/(tabs)/home.tsx`: Syncs unread count on focus via `useFocusEffect`, adds optimistic UI rollback + session-expiry handling on mark-read/dismiss failures, and resets notification state when switching or signing out of accounts.
- `reactNative/src/app/_layout.tsx` & `reactNative/src/app/(tabs)/_layout.tsx`: Merged `AGRI-183` edge-back / `TabGestureBar` navigation with `GluestackUIProvider` and preserved the 3D drag/perspective/rotateY tab transitions and morphing orb `ShellTabBar`.
- `reactNative/tests/unit/notificationApi.test.ts`, `reactNative/tests/component/NotificationShortcutPopover.test.tsx`, `reactNative/tests/component/HomeScreen.test.tsx`: Updated unit and component tests (removed duplicate `notificationsApi.test.ts`).

## Verification (2026-12-06)
- `pnpm typecheck`: passed (0 errors)
- `pnpm lint`: passed (0 warnings)
- `pnpm test`: 51/51 suites, 343/343 tests passed

## Update (2026-12-08 15:53 +07:00)
- `reactNative/src/features/catalog/screens/CatalogScreen.tsx`: Replaced `Georgia`/`serif` heading overrides and `theme.introduction` peach/terracotta palette with the app-wide `theme.colors` botanical palette and standard sans-serif typography so the Catalog tab matches `HomeScreen`, `HistoryScreen`, `CatalogList`, and `CatalogDetail`.
- `reactNative/src/components/ui/ShellTabBar.tsx`: Refined dock morphing orb dimensions (`ORB_SIZE` 40, `ORB_GROUP_SIZE` 50, `ACTIVE_ICON_SCALE` 0.96).
- Verification via `reactNative/pnpm.ps1`: `typecheck` passed (0 errors), `lint` passed (0 warnings), `tests/component/ShellScreens.test.tsx` passed (7/7 tests).

## Update (2026-12-09 09:03 +07:00)
- `reactNative/src/features/account/AccountFeature.tsx`: Updated `logout` to navigate directly to the landing page (`router.replace('/')`) instead of `/account` after `signOut()` succeeds.
- `reactNative/tests/component/AccountFlow.test.tsx`, `reactNative/tests/component/AccountNavigation.test.tsx`, `reactNative/tests/e2e/account_settings_smoke.py`: Updated logout navigation assertions to verify landing on `/` (`WelcomeScreen`) after sign-out.
- Verification via `reactNative/pnpm.ps1`: `typecheck` passed (0 errors), `lint` passed (0 warnings), `jest tests/component/AccountFlow.test.tsx tests/component/AccountNavigation.test.tsx` passed (2/2 suites, 21/21 tests). E2E smoke script not executed locally.

## Update (2026-12-09 09:26 +07:00)
- `reactNative/src/features/diagnosis/DiagnosisEntry.tsx`: Bypassed the intermediate image-pick/capture page (`DiagnosisScreen`) so both `/(tabs)/diagnosis` and `/diagnosis/trial` open `CameraDiagnosisFlow` (the live AI scanner with built-in gallery picker and torch) directly when focused.
- `reactNative/src/features/diagnosis/CameraDiagnosisFlow.tsx` & `reactNative/src/features/diagnosis/screens/TrialCameraScreen.tsx`: Added `embedded` prop so the tab-embedded scanner uses `edges={['top']}` on `SafeAreaView` without redundant bottom inset above the tab bar.
- `reactNative/src/app/diagnosis/trial-camera.tsx`: Updated fallback `onBack` to `/` (trial) or `/(tabs)/home` (standard).
- `reactNative/tests/component/DiagnosisTrialNavigation.test.tsx`: Updated navigation tests to verify entering the scanner directly without intermediate pick/capture screens.
- Verification via `reactNative/pnpm.ps1`: `typecheck` passed (0 errors), `lint` passed (0 warnings), `jest` passed across `DiagnosisTrialNavigation.test.tsx` (11/11), `TrialCameraScreen.test.tsx`, `DiagnosisScreen.test.tsx`, and `ShellScreens.test.tsx` (27/27 tests total).

## Update (2026-12-09 10:31 +07:00)
- `reactNative/src/components/ui/ShellTabBar.tsx`: Implemented the Tomato Glass Figma bottom navigation bar (node `78:852`, 390×82): full-width `#eeece8` bar, 5 labeled tabs (`12px` `#262629`, bold when active / medium when idle), protruding `46×46` `#ff7d5c` active circle with soft shadow (`#2b1c1a` 20% opacity), and smooth `-13px` lift + scale transition when switching tabs.
- `reactNative/tests/component/ShellTabBar.test.tsx`: Updated assertions to verify visible tab labels alongside accessible tab roles and navigation callbacks.
- Verification via `reactNative/pnpm.ps1`: `typecheck` passed (0 errors), `lint` passed (0 warnings), `jest tests/component/ShellTabBar.test.tsx` passed (2/2 tests).
