# AGRI-232 — Android download card

Ready for PR · [Jira](https://phamtan.atlassian.net/browse/AGRI-232) · [Android release](https://github.com/KayPham05/AgriAI/releases/tag/mobile-v0.1.0)

| Scope | Evidence |
| --- | --- |
| Guest and signed-in pages | `frontend/src/views/IntroPage.tsx` and `HomePage.tsx` share `frontend/src/components/home/AndroidDownload.tsx` |
| Direct link and QR | Decoded `frontend/public/images/tomari-android-0.1.0.png` at 135 px. Both URLs match the published APK. Update both together for subsequent releases. |
| Local checks | 12 tests passed across both page suites. TypeScript and Biome on changed TSX files passed. |
| Pending | Verify layout, scanning and direct download on staging after merge. |
