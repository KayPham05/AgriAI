# AGRI-232 — Android download card
- **Branch** `AGRI-232-android-production-download` from `main` at `3bdc8fe5`
- **Report** [README.md](../../reports/AGRI-232/README.md) | **Status** Ready for PR
- **Pull request** [Android 1.2.1 download](https://github.com/KayPham05/AgriAI/pulls?q=is%3Apr+head%3AAGRI-232-android-production-download)
- **Next** Review and verify both pages on staging after merge.

### [2026-12-17 12:35 +07:00] Add the Android download card
- **Changed** Added a shared QR image and direct download link for the Tomari Android 0.1.0 preview on the guest introduction and signed-in home pages.
- **Verified** Both page suites passed (12/12), along with frontend typecheck and Biome on five TSX files. Decoded the displayed QR at 135 px and matched the URL against the GitHub release asset and link.
- **Remaining** Verify responsive layout and downloads on staging. The Android preview uses the production API.

### [2026-12-29 14:18 +07:00] Link both web pages to the Production APK
- **Changed:** [AndroidDownload](../../../frontend/src/components/home/AndroidDownload.tsx) uses one version for the label, [QR image](../../../frontend/public/images/tomari-android-1.2.1.png) and [APK](https://github.com/KayPham05/AgriAI/releases/download/mobile-v1.2.1/Tomari-1.2.1.apk).
- **Verified:** Local Vitest first failed both old download assertions, then passed 13/13 across [IntroPage](../../../frontend/tests/component/views/IntroPage.test.tsx) and [HomePage](../../../frontend/tests/component/views/HomePage.test.tsx). TypeScript and Biome passed. jsQR decoded the same URL at 405 and 135 px. An anonymous range request returned HTTP 206 for bytes 0–3.
- **Remaining:** Verify both pages and scan with a phone after deployment.
