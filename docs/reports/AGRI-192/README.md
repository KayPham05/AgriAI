# AGRI-192 — Mobile In-App Notifications Shortcut

## Summary
Implemented the in-app notification shortcut popover in `reactNative/` on branch `AGRI-192-mobile-notifications`, matching Figma page `10 Thông báo · Notifications` (`171:2`, frame `172:2`) and integrating with the existing backend `NotificationsController` (`/api/users/notifications`).

## Changes
- `reactNative/src/features/notifications/notificationsApi.ts`: Typed client for `GET /api/users/notifications`, `PUT /api/users/notifications/{id}/read`, `PUT /api/users/notifications/read`, and `DELETE /api/users/notifications`.
- `reactNative/src/features/notifications/components/NotificationShortcutPopover.tsx`: Floating Zalo/Messenger-style top-right spring popover with unread badge, `Đọc tất cả`, per-item read, `Xóa tất cả`, loading/empty/error states, and `Đóng`.
- `reactNative/src/features/home/screens/HomeScreen.tsx` & `reactNative/src/app/(tabs)/home.tsx`: Added `unreadNotificationCount` badge on the Home bell button and wired the popover for authenticated users.
- `reactNative/tests/unit/notificationsApi.test.ts` & `reactNative/tests/component/NotificationShortcutPopover.test.tsx`: Added unit and component tests.

## Verification
- `pnpm typecheck`, `pnpm lint`, and `pnpm test` in `reactNative/` (results recorded in the task log).
