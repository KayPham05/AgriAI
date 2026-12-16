# AGRI-227 — Mobile Google sign-in

In Review · [PR #145](https://github.com/KayPham05/AgriAI/pull/145) · [Setup](../../../reactNative/README.md) · [Jira](https://phamtan.atlassian.net/browse/AGRI-227)
Google rejection messages align with AGRI-212. Real device sign-in and switching accounts after logout or rejection remain unverified.

| Scope | Local evidence |
| --- | --- |
| Google ID token exchange | `reactNative/src/features/auth/googleSignIn.ts` and `submitLogin.ts` use the existing web endpoint and OTP flow |
| Login and OTP | 36/36 Node tests passed |
| Google SDK mock, login screen, session and navigation | Local review run passed 45/45 Jest tests across four suites, including missing ID token, Expo Go, missing iOS client and retry |
| TypeScript, ESLint, diff whitespace, Android and iOS Expo exports | Passed locally. Mobile has no separate formatter script |
| Online Expo dependency check | Failed on eight existing versions (expo, camera, file-system, router, secure-store, status-bar, react-native, react-native-screens) |
| Production API | [Deployment guide](../../vps_deployment.md) · `https://tomari.id.vn` returned HTTP 200 for both health routes on 2026-12-16 |
| Staging API | On 2026-12-17 an unauthenticated GET to `https://staging.tomari.id.vn/api/health` returned HTTP 302 to Cloudflare Access |
| Unrun | iOS native build, real Google sign-in and device E2E against production |
