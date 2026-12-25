# AGRI-233 - Initial password after Google sign-in

- **Owner:** Unassigned in Jira | **Branch:** AGRI-233-fix-web-password-setup
- **Report:** [README.md](../../reports/AGRI-233/README.md) | **Status:** Ready for PR
- **Pull request:** [#160](https://github.com/KayPham05/AgriAI/pull/160) | **Main promotion:** [#159](https://github.com/KayPham05/AgriAI/pull/159)
- **Next / Blocker:** Review the follow-up and retest with a new staging build.

## Log

### [2026-12-24 00:40 +07:00] Require a first password on Android

- **Changed:** Added an initial password endpoint and a modal that cannot be dismissed while setup is pending. A fresh login or restored session reads the pending state from the API.
- **Verified:** Backend unit 36/36, API and route parity 7/7, mobile Jest 26/26, restore-session 14/14, registry contracts 22/22, registry sync dry run, mobile typecheck and lint. Expo dependency check reported ten existing mismatches.
- **Remaining:** Verify real Google sign-in and app restart on staging after deployment. The current health request redirects to Cloudflare Access.

### [2026-12-24 00:46 +07:00] Synchronize the Postman collection

- **Changed:** Added the initial password request and a separate test session variable to the generated collection and validator.
- **Verified:** Generator parity for 98 routes and validator passed. Newman mocks passed 127/127. Android Expo export with staging origin passed.
- **Remaining:** Recheck CI after push. The first compose-smoke run failed at generator parity on abad0d82ea0f3f5a2a534dcaa15326d38a206440. Real staging OAuth and Newman against staging are pending.

### [2026-12-24 10:43 +07:00] Address PR 156 review

- **Changed:** Add sign-out, password visibility and separate HTTP 429 feedback to initial setup. Describe the dedicated test session in Postman.
- **Verified:** Component tests 5/5, mobile typecheck and lint, Android Expo export with staging origin, Postman parity and validator, and Newman mocks 127/127.
- **Remaining:** Promote mobile integration to main after both PRs have been reviewed. Deploy the API before rebuilding the staging APK and testing with Google.

### [2026-12-24 10:59 +07:00] Verify mobile promotion into main

- **Changed:** Pulled mobile integration at 097997ff and merged main at abb81e0b into the promotion branch locally. Both auth changes combined without conflict.
- **Verified:** Pre-merge API and manifest 7/7, mobile setup and session restore 19/19. Merged tree API and manifest 11/11, Google integration 6/6, backend unit 36/36, mobile Jest 45/45 and Node 44/44, typecheck and lint, Postman parity and mocks 127/127, registry contracts 22/22 and sync dry run.
- **Remaining:** Review the promotion PR, then deploy staging and verify Google/password sign-in on an updated Android build.

### [2026-12-25 09:55 +07:00] Follow up on staging password setup and recovery

- **Changed:** Add the web setup screen and include verified Google-only accounts in password recovery. Completing email recovery verifies the address and makes later Google linking eligible without the existing password.
- **Verified:** Web 18/18 and auth API/manifest 18/18, web typecheck and scoped lint. [Staging CD 51507567649](https://github.com/KayPham05/AgriAI/actions/runs/51507567649) published 557b97b1583ab9fc7b7ed3202c017b64a2c7eb76. The 1.1.0 APK tag predates the initial-password change.
- **Remaining:** Send and receive real staging recovery mail after deployment. Retain the existing ownership check for unverified manual accounts.

### [2026-12-25 10:08 +07:00] Verify the staging follow-up for review

- **Changed:** Scoped the logout cleanup assertion to the farewell timer so unrelated runtime timers do not affect it.
- **Verified:** Google integration 6/6, auth API and manifest 18/18. The old logout assertion passed in isolation but intermittently counted a separate pending timer when the web tests ran together.
- **Remaining:** Merge through review and confirm staging publication before rebuilding the Android test APK.

### [2026-12-25 14:06 +07:00] Address PR 160 review

- **Changed:** Kept sign-out errors inline on the initial password screen. Added tests for leaving the screen, recovering from a revocation error and withholding reset mail from unverified or inactive Google accounts.
- **Verified:** Reproduced the stale toast in the new test before fixing it. Web 20/20, API and manifest 20/20, TypeScript and scoped Biome checks passed.
- **Remaining:** Wait for review, merge and staging publication before rebuilding the staging APK.
