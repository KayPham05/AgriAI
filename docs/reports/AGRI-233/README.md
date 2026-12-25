# AGRI-233 - Initial password after Google sign-in

- **Status:** PR #160 review changes verified locally
- **Branch:** `AGRI-233-fix-web-password-setup`
- **Checks:** Web startup/logout/auth 20/20, auth API and manifest 20/20, web typecheck and scoped Biome checks.
- **Next:** Review and deploy the follow-up, rebuild the staging APK, and retest Google login and real email delivery.

The mobile gate reads `requiresPasswordSetup` from the API during login and session restoration. `API-INITIAL-PASSWORD-01` verifies that the first save persists and retry cannot overwrite it.
