# AGRI-232 — Android download card
- **Owner** KayPham05 (GitHub author, Jira unassigned) | **Branch** `AGRI-232-web-android-download`
- **Report** [README.md](../../reports/AGRI-232/README.md) | **Status** Ready for PR
- **Pull request** [PR for this branch](https://github.com/KayPham05/AgriAI/pulls?q=is%3Apr+head%3AAGRI-232-web-android-download)
- **Next** Review and verify both pages on staging after merge.

### [2026-12-17 12:35 +07:00] Add the Android download card
- **Changed** Added a shared QR image and direct download link for the Tomari Android 0.1.0 preview on the guest introduction and signed-in home pages.
- **Verified** Both page suites passed (12/12), along with frontend typecheck and Biome on five TSX files. Decoded the displayed QR at 135 px and matched the URL against the GitHub release asset and link.
- **Remaining** Verify responsive layout and downloads on staging. The Android preview uses the production API.
