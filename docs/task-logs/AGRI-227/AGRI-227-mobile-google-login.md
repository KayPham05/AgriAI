# AGRI-227 — Mobile Google sign-in
- **Owner** KayPham05 (PR author, Jira unassigned) | **Branch** `AGRI-227-mobile-google-login`
- **Pull request** [#145](https://github.com/KayPham05/AgriAI/pull/145) | **Status** In Review
- **Report** [README.md](../../reports/AGRI-227/README.md)
- **Next** Confirm staging access from mobile, then test account switching after logout and rejection on Android and iOS.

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
