# AGRI-227 — Mobile Google sign-in
- **Branch** `AGRI-227-oauth-policy-pages` from `origin/main` at `ea9456a6`
- **Status** [PR #164](https://github.com/KayPham05/AgriAI/pull/164) open with page identity tests. Local checks passed.
- **Report** [README.md](../../reports/AGRI-227/README.md)
- **Next** Verify footer navigation after the web release and test Google sign-in on a device.

## Log

### [2026-12-16 10:10 +07:00] Integrate Google with mobile login
- **Changed** Synced main to `905539ee`, fast-forwarded the new mobile branch and added the native picker, token exchange, tests and setup guide.
- **Verified** Node 36/36, Jest 37/37, typecheck, lint and both mobile exports passed. Online Expo check flagged eight existing versions.
- **Remaining** Native builds and real OAuth/API checks including OTP, cancellation, account conflicts and session persistence.

### [2026-12-16 10:13 +07:00] Reuse the web OAuth client for Android development
- **Changed** Configured the ignored mobile environment and generated the local Android project for `com.agrivision.mobile.dev`.
- **Verified** Expo Android prebuild and export passed. Checked debug signing certificate and confirmed the bundle includes the Compose web client ID and emulator API override.
- **Remaining** Register or confirm the Android client, start the API and test a native build. No real Google login performed.

### [2026-12-16 22:50 +07:00] Sync main and verify the public API
- **Changed** Fast-forwarded AGRI-227 from `905539ee` to `debdc25c` without changing the local mobile API target.
- **Verified** Remote main matches HEAD. Both production health routes returned HTTP 200 from Windows with healthy database and AI checks.
- **Remaining** Confirm production Google client configuration and test mobile sign-in. No production writes or device tests in this check.

### [2026-12-16 22:54 +07:00] Target the production API from mobile
- **Changed** Updated the ignored mobile environment to use the production origin and public web OAuth client.
- **Verified** Expo loaded both variables. Production health was Healthy and the mobile ID matched the sign-in script served by the web app.
- **Remaining** Verify Android registration in the production project and test sign-in on a device. No account login performed.

### [2026-12-17 00:12 +07:00] Verify mobile changes before branch handoff
- **Changed** Returned the ignored emulator configuration to the local API and matching Compose client.
- **Verified** Reran 36/36 Node and 37/37 Jest tests. The installed debug build and emulator API HTTP 200 were confirmed earlier.
- **Remaining** Real Google sign-in and iOS verification. No native release published.

### [2026-12-17 00:35 +07:00] Address Google login review locally
- **Changed** Aligned HTTP 400 feedback and device checks with AGRI-212. Added missing ID token, platform availability and retry tests. Updated only the checklist on GitHub.
- **Verified** Local Node 36/36 and Jest 45/45, typecheck, lint, diff whitespace and Android/iOS exports passed. [Mobile CI 49856789287](https://github.com/KayPham05/AgriAI/actions/runs/49856789287/job/153630570086) passed on the earlier PR head `a8a2898f`.
- **Remaining** Expo flagged eight dependency versions. Real Android/iOS account switching and live sign-in remain untested.

### [2026-12-17 00:41 +07:00] Prepare review fixes for staging
- **Changed** Pointed the ignored mobile environment file at the staging origin and prepared the review changes for PR #145.
- **Verified** Git ignores the environment file. The staging health request returned HTTP 302 to Cloudflare Access.
- **Remaining** Confirm authorized access from the native app before testing sign-in on staging.

### [2026-12-20 14:44 +07:00] Refresh Google account selection
- **Changed:** Clear the cached Google account before opening the picker, respect cancellation during cleanup and support Expo configs without plugins. Added regression tests in reactNative/tests/unit/googleSignIn.test.ts.
- **Verified:** Jest 450/450 including 48/48 across four login suites, Node login 36/36, typecheck, ESLint, iOS plugin checks with and without existing plugins, Android and iOS exports passed. Expo dependency check flagged nine existing version mismatches.
- **Remaining:** Verify account switching after logout and API rejection on native devices with OAuth configured.

### [2026-12-22 21:39 +07:00] Android staging 1.1.0

- **Changed:** Set mobile version 1.1.0 and Android versionCode 2. Added a staging environment example, app label and APK verifier linked from the [mobile guide](../../../reactNative/README.md). The local Windows build reused generated native files, compiled the Expo bundle separately with Hermes and corrected the generated welcome image extension to .jpg.
- **Verified:** TypeScript, ESLint and 35/35 login and Google Jest tests passed. Checked the APK signature, version, staging URL and Google client reference. The verifier rejected 0.1.0. Expo reported nine existing dependency mismatches.
- **Remaining:** Use a separate Android installation because the QA signature differs from 0.1.0. Confirm Cloudflare Access and signing fingerprint registration before testing Google login and account parity with staging web.

### [2026-12-23 14:51 +07:00] PR #155 staging review
- **Changed:** Normalized the staging origin for the Expo label, checked the configured Web client ID in the APK, handled invalid UTF-8 from aapt and documented Windows build steps. Kept the published tag intact.
- **Verified:** TypeScript, ESLint, 35/35 focused Jest tests, one Node test and one Python test passed. The existing 1.1.0 APK passed with the staging ID and failed with a different ID.
- **Remaining:** Expo reported 10 dependency mismatches. No rebuild, full Jest run or device OAuth test in this pass. Use a higher version for the next release.

### [2026-12-29 02:33 +07:00] Publish Tomari OAuth information and policy links
- **Changed:** Add [about](../../../frontend/public/about.html), [privacy](../../../frontend/public/privacy.html) and [terms](../../../frontend/public/terms.html) pages and link them from the public landing footer.
- **Verified:** Local Vitest passed 12/12 across [IntroPage](../../../frontend/tests/component/views/IntroPage.test.tsx) and [publicPolicies](../../../frontend/tests/tooling/publicPolicies.test.ts). TypeScript and Biome checks passed for this change.
- **Remaining:** Review and deploy the footer. The Cloudflare Worker `tomari-public-policies` serves these paths independently of the repository. Verify origin parity before retiring the routes. No device sign-in or full CI run in this check.

### [2026-12-29 03:10 +07:00] Check the identity of each public OAuth page
- **Changed:** Check the document title and main heading for each path in [publicPolicies.test.ts](../../../frontend/tests/tooling/publicPolicies.test.ts).
- **Verified:** Local Vitest passed 15/15 across publicPolicies and IntroPage, including three new cases. TypeScript and Biome passed.
- **Remaining:** Check CI and independent approval on [PR #164](https://github.com/KayPham05/AgriAI/pull/164).
