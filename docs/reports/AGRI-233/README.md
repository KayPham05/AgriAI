# AGRI-233 - Initial password after Google sign-in

- **Status:** Ready for PR
- **Branch:** `AGRI-233-bug-google-password-setup`
- **Checks:** Backend unit 36/36, API and route parity 7/7, React Native Jest 26/26, restore-session 14/14, registry contracts 22/22.
- **Next:** Merge AGRI-212 into main and AGRI-233 into mobile integration. Promote the mobile integration changes to main before deploying the staging API and rebuilding the staging APK.

The mobile gate reads `requiresPasswordSetup` from the API during login and session restoration. `API-INITIAL-PASSWORD-01` verifies that the first save persists and retry cannot overwrite it.
