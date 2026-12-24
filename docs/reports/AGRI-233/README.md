# AGRI-233 - Initial password after Google sign-in

- **Status:** Ready for PR
- **Branch:** `AGRI-233-promote-mobile-password-setup`
- **Checks:** Merged-tree backend API 11/11, Google integration 6/6, backend unit 36/36, mobile Jest 45/45 and Node 44/44, Postman mocks 127/127.
- **Next:** Merge the promotion PR into main before deploying the staging API and rebuilding the staging APK.

The mobile gate reads `requiresPasswordSetup` from the API during login and session restoration. `API-INITIAL-PASSWORD-01` verifies that the first save persists and retry cannot overwrite it.
