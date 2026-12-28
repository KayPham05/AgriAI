# AGRI-227 — Mobile Google sign-in

[Android 1.1.0 staging PR #155](https://github.com/KayPham05/AgriAI/pull/155) · [Previous PR #145](https://github.com/KayPham05/AgriAI/pull/145) · [Setup](../../../reactNative/README.md) · [Jira](https://phamtan.atlassian.net/browse/AGRI-227)
[PR #164](https://github.com/KayPham05/AgriAI/pull/164) covers the public OAuth pages, title checks and [landing footer](../../../frontend/src/views/IntroPage.tsx). Cloudflare serves the three exact HTML paths.
Check the origin before removing the Worker routes. Device sign-in still needs verification. The table below records previous checks.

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

### [2026-12-20 14:44 +07:00] Refresh Google account selection
- **Changed:** Clear the cached Google account before opening the picker, respect cancellation during cleanup and support Expo configs without plugins. Added regression tests in reactNative/tests/unit/googleSignIn.test.ts.
- **Verified:** Jest 450/450 including 48/48 across four login suites, Node login 36/36, typecheck, ESLint, iOS plugin checks with and without existing plugins, Android and iOS exports passed. Expo dependency check flagged nine existing version mismatches.
- **Remaining:** Verify account switching after logout and API rejection on native devices with OAuth configured.

### [2026-12-29 02:33 +07:00] Publish Tomari OAuth information and policy links
- **Changed:** Add [about](../../../frontend/public/about.html), [privacy](../../../frontend/public/privacy.html) and [terms](../../../frontend/public/terms.html) pages and link them from the public landing footer.
- **Verified:** Local Vitest passed 12/12 across [IntroPage](../../../frontend/tests/component/views/IntroPage.test.tsx) and [publicPolicies](../../../frontend/tests/tooling/publicPolicies.test.ts). TypeScript and Biome checks passed for this change.
- **Remaining:** Review and deploy the footer. The Cloudflare Worker `tomari-public-policies` serves these paths independently of the repository. Verify origin parity before retiring the routes. No device sign-in or full CI run in this check.

### [2026-12-29 03:10 +07:00] Check the identity of each public OAuth page
- **Changed:** Check the document title and main heading for each path in [publicPolicies.test.ts](../../../frontend/tests/tooling/publicPolicies.test.ts).
- **Verified:** Local Vitest passed 15/15 across publicPolicies and IntroPage, including three new cases. TypeScript and Biome passed.
- **Remaining:** Check CI and independent approval on [PR #164](https://github.com/KayPham05/AgriAI/pull/164).
