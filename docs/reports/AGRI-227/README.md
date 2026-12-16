# AGRI-227 — Mobile Google sign-in

Android debug build installed on the emulator. Local API and Compose web client configured. Android OAuth registration and real sign-in remain unverified. [Setup](../../../reactNative/README.md) · [Jira](https://phamtan.atlassian.net/browse/AGRI-227)

| Scope | Local evidence |
| --- | --- |
| Google ID token exchange | `reactNative/src/features/auth/googleSignIn.ts` and `submitLogin.ts` use the existing web endpoint and OTP flow |
| Login and OTP | 36/36 Node tests passed |
| Google SDK mock, login screen, session and navigation | 37/37 Jest tests passed across four suites |
| TypeScript, ESLint, Android and iOS Expo exports | Passed with fixture OAuth IDs for export. Expo introspection confirmed the iOS URL scheme |
| Online Expo dependency check | Failed on eight existing versions (expo, camera, file-system, router, secure-store, status-bar, react-native, react-native-screens) |
| Production API | [Deployment guide](../../vps_deployment.md) · `https://tomari.id.vn` returned HTTP 200 for both health routes on 2026-12-16 |
| Unrun | iOS native build, real Google sign-in and device E2E against production |
