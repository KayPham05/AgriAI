# AGRI-233 - Initial password after Google sign-in

- **Status:** Ready for PR
- **Branch:** `AGRI-233-bug-google-password-setup`
- **Checks:** Backend unit 36/36, API and route parity 7/7, React Native Jest 26/26, restore-session 14/14, registry contracts 22/22.
- **Next:** Verify the modal, app restart, and Google/password sign-in with an updated Android build on staging.

The mobile gate reads `requiresPasswordSetup` from the API during login and session restoration. `API-INITIAL-PASSWORD-01` verifies that the first save persists and retry cannot overwrite it.
