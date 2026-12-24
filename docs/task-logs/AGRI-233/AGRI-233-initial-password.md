# AGRI-233 - Initial password after Google sign-in

- **Owner:** Unassigned in Jira | **Branch:** AGRI-233-bug-google-password-setup
- **Report:** [README.md](../../reports/AGRI-233/README.md) | **Status:** Ready for PR
- **Pull request:** [#156](https://github.com/KayPham05/AgriAI/pull/156)
- **Next / Blocker:** Promote both fixes to main before staging deployment and device retest.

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
