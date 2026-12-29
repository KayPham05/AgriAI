# AGRI-232 — Android download card

Production APK 1.2.1 ready for review · [Jira](https://phamtan.atlassian.net/browse/AGRI-232) · [Android release](https://github.com/KayPham05/AgriAI/releases/tag/mobile-v1.2.1)

Previous checks for the 0.1.0 preview

| Scope | Evidence |
| --- | --- |
| Guest and signed-in pages | `frontend/src/views/IntroPage.tsx` and `HomePage.tsx` share `frontend/src/components/home/AndroidDownload.tsx` |
| Direct link and QR | Decoded `frontend/public/images/tomari-android-0.1.0.png` at 135 px. Both URLs match the published APK. Update both together for subsequent releases. |
| Local checks | 12 tests passed across both page suites. TypeScript and Biome on changed TSX files passed. |
| Pending | Verify layout, scanning and direct download on staging after merge. |

### [2026-12-29 14:18 +07:00] Link both web pages to the Production APK
- **Changed:** [AndroidDownload](../../../frontend/src/components/home/AndroidDownload.tsx) uses one version for the label, [QR image](../../../frontend/public/images/tomari-android-1.2.1.png) and [APK](https://github.com/KayPham05/AgriAI/releases/download/mobile-v1.2.1/Tomari-1.2.1.apk).
- **Verified:** Local Vitest first failed both old download assertions, then passed 13/13 across [IntroPage](../../../frontend/tests/component/views/IntroPage.test.tsx) and [HomePage](../../../frontend/tests/component/views/HomePage.test.tsx). TypeScript and Biome passed. jsQR decoded the same URL at 405 and 135 px. An anonymous range request returned HTTP 206 for bytes 0–3.
- **Remaining:** Verify both pages and scan with a phone after deployment.
