# AGRI-183 — Updated mobile-base integration

2026-12-05. The user reported GitHub's merge-conflict warning after the AGRI-183 push. Fetched `origin/AGRI-199-initial-mobile-app`: it advanced from `d7fd672` to `faf2f9e`, including merged Home, analyzing, result and prediction-detail follow-ups. A non-mutating merge preview reproduced conflicts in root `_layout.tsx` and `AccountFeature.tsx`.

## Resolution

- Preserve the team's `/(tabs)/home` redirects and standalone `/home` redirect route.
- Preserve AGRI-183's edge Back, tab gestures, custom cancellation/busy guards and Account links for Notifications, Device Settings and Help.
- Keep both the updated fallback return target and the `/notifications` whitelist entry.
- Preserve the incoming diagnosis/upload/prediction-detail implementations and tests.
- Declare the internally constructed `TabGestureBar` adapter as `NonNullable<ShellTabBarProps['navigation']>`: the new shared component accepts optional legacy navigation, but the gesture bridge always supplies it. Initial typecheck caught this integration mismatch before the fix.

Source resolutions: `reactNative/src/app/_layout.tsx`, `reactNative/src/features/account/AccountFeature.tsx`, `reactNative/src/components/navigation/TabGestureBar.tsx`.

The first merged full run had 330 passes and seven failures in `AccountNavigation.test.tsx`. Native tab animation left the selected scene at opacity zero in Jest; failed cases also left queued response mocks behind. The fixture now settles timing through React Native's existing AnimatedMock, resets only its HTTP/storage mocks per case, restores spies and waits for the original visibility assertions. Real route layouts, authorization, five-tab count, logout/session clearing, password changes, 2FA refresh and deletion-receipt assertions remain enabled. The eight focused Account navigation cases then passed.

## Fresh verification

- Typecheck, full lint and Android/iOS exports passed after resolution.
- Expo dependency check reports up-to-date packages with the offline-validation caveat.
- Full suite: **337 tests / 50 suites passed**, zero failed or skipped, 106.887 seconds. This supersedes the initial failing integration run above.
- Staged whitespace/conflict checks, Conventional Commit validation and Gitleaks v8.24.2 scanning of the 21-path staged review snapshot passed; no secrets found.
- Ignored local evidence: `reactNative/dist/base-conflict-{account,results}.json`, `base-conflict-{tests,account,android,ios}.log`.

No new dependency, environment file, generated artifact, main-branch change, deployment or physical-device mutation is part of this resolution. Earlier native acceptance remains historical; no physical/iOS runtime retest was requested. Local results do not establish GitHub Actions success.
