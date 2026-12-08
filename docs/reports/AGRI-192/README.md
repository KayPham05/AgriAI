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
