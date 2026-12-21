# AGRI-231 — Tomari web navigation and feedback

[AGRI-231](https://phamtan.atlassian.net/browse/AGRI-231) · Ready for staging review. Local Docker served the catalog and medicine detail routes with HTTP 200. Browser review pending.

| Area | Change |
| --- | --- |
| Navbar | Shared public links include /medicines on both signed-in menus. Existing catalog links open /medicines/[id]. |
| TomatoHeroPhotos | Landing and home rotate loaded images every 6.5 seconds while visible. Reduced motion suppresses the fade. |
| HomePage | Đến trang phân tích opens /diagnose. |
| AppProvider and SeedlingLoadingScreen | Show progress during revocation and farewell. Preserve the session and allow retry on failure. |

TypeScript, Biome lint and format on nine files, Next.js build and git diff --check passed. Seven Vitest files passed 54/54 with one worker and again with two workers. A run overlapping the build had a dialog timeout and a timer assertion failure. Full suite and browser E2E unrun.
