# AGRI-192: Mobile Notification Shortcut Popover

- **Branch:** `AGRI-192-mobile-notification-popover` (merged latest `AGRI-199-initial-mobile-app` including PR #96 / `AGRI-183`)
- **Changes:**
  - Unified notification client in `notificationApi.ts` (added `markNotificationRead` for `PUT /{id}/read`, removed duplicate `notificationsApi.ts` and `notificationsApi.test.ts`).
  - Updated `NotificationShortcutPopover.tsx` to use shared `NotificationItem`, map backend kinds, display mutation errors, and navigate via `Xem tất cả` to `/notifications`.
  - Updated `src/app/(tabs)/home.tsx` to sync on focus (`useFocusEffect`), rollback optimistic updates on error, handle `401` session expiry, and reset state on sign-out.
  - Resolved layout merge conflicts in `_layout.tsx` and `(tabs)/_layout.tsx` while preserving 3D tab-swipe transitions and `ShellTabBar` morphing orb animations.
- **Verification (2026-12-06):** `reactNative/` `pnpm typecheck`, `pnpm lint`, and `pnpm test` passed (51/51 suites, 343/343 tests) — see [AGRI-192 report](../../reports/AGRI-192/README.md).
- **Remaining:** Push notifications (device token registration) are out of scope; GitHub Actions checks pending after push.
