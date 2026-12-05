# AGRI-192: Mobile Notification Shortcut Popover

- **Branch:** `AGRI-192-mobile-notifications`
- **Changes:**
  - Added `notificationsApi.ts` (`fetchNotifications`, `markNotificationRead`, `markAllNotificationsRead`, `dismissAllNotifications`).
  - Added `NotificationShortcutPopover.tsx` with top-right spring pop-out animation matching Figma `10 Thông báo · Notifications` (`172:2`).
  - Wired unread badge count and shortcut popover into `HomeScreen.tsx` and `src/app/(tabs)/home.tsx`.
  - Added `notificationsApi.test.ts` and `NotificationShortcutPopover.test.tsx`.
- **Verification:** `reactNative/` `pnpm typecheck`, `pnpm lint`, and `pnpm test` passed (38/38 suites, 239/239 tests) — see [AGRI-192 report](../../reports/AGRI-192/README.md).
- **Remaining:** Push notifications (device token registration) are out of scope for this task.
