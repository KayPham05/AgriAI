# AGRI-201 — Refactor Web Task Log

- **Branch:** `AGRI-201-medicine-catalog-images`
- **Status:** Ready for PR | **Pull request:** [PR #126](https://github.com/KayPham05/AgriAI/pull/126)
- **Report:** [README.md](../../reports/AGRI-201/README.md)
- **Next:** Verify GitHub Actions for the R2-only catalog delivery.

### [2026-12-11 10:33 +07:00] Branch switch and Tomari Figma Web refactor

- **Changed:**
  - Created and checked out `AGRI-201-refactor-web` from `origin/main` (`6a2d0d4`), carrying over the 39 in-progress `frontend/` refactor files (preserving the already-updated register modal and mobile stash `preserve-before-agri201`).
  - Updated `frontend/src/index.css` to apply Tomari tokens to auth dialogs, switch active nav pills to soft botanical green (`#e9f2ed` / `#1f5c42`), add `--tomari-result-ink` / `--tomari-result-score` / `--tomari-signs`, and fix Biome `noDescendingSpecificity`.
  - Refactored `LoginModal.tsx` (login mode matching Figma `167:3359`), `HomeLandingHero.tsx` + `HomePage.tsx` (Figma `158:3085`), `AnalysisResultCard.tsx` (Figma `158:3129` & `158:3173`), `HistoryPage.tsx` (Figma `158:3221`), and `IntroPage.tsx` (Figma `167:3284`), plus corresponding component tests.
- **Verified:**
  - `pnpm run typecheck`: exit 0.
  - `pnpm run lint` (`biome lint . --error-on-warnings`): exit 0 (303 files, 0 warnings).
  - `pnpm run build` (`next build`): exit 0 (14/14 routes).
  - Vitest focused component suites (`LoginModal`, `HomeLandingHero`, `HomePage`, `AnalysisResultCard`, `HistoryPage`, `IntroPage`, `Navbar`): 7/7 suites, 43/43 tests passed.
- **Remaining:**
  - Visual browser check on `localhost:3000` and optional full Vitest/Playwright E2E run before committing/opening PR.

### [2026-12-12 10:36 +07:00] Preserve sign-in and verify the Tomari web preview

- **Changed:** Restored the AgriAI sign-in media, mark, and copy in `LoginModal.tsx`. Kept Tomari registration, password recovery and verification dialogs. Updated the public model copy in `IntroPage.tsx` and `AboutAiPage.tsx` and aligned the prediction-flow assertion with the new result heading.
- **Verified:** Frontend lint and production build passed. Standalone Chromium preview verified landing and auth navigation at 375, 768 and 1280 px, ten app routes at 1280 px, and filtering saved results by agricultural profile with stubbed APIs.
- **Remaining:** Live registration, login, email delivery and model inference were not exercised.

### [2026-12-12 10:37 +07:00] Verify the full frontend suite

- **Changed:** No additional code changes.
- **Verified:** `pnpm test --maxWorkers=3` passed (88 suites, 641 tests), including the diagnosis flow and agricultural profile screens.
- **Remaining:** Real backend and model journeys remain unrun for this UI handoff.

### [2026-12-12 10:46 +07:00] Repair landing page responsive layout

- **Changed:** Adjusted landing header spacing, hero font sizes and tablet image proportions in IntroPage.tsx and index.css.
- **Verified:** Lint and production build passed. Chromium checked the landing at five widths from 320 to 1280 px and six public routes for horizontal overflow at four widths.
- **Remaining:** Authenticated routes and real-device testing were outside this pass.

### [2026-12-12 11:06 +07:00] Align the image preview and unify diagnosis details

- **Changed:** Constrained the desktop upload panel to the result column, shared confidence colors and guidance with history, and collapsed medicine advice into a disclosure.
- **Verified:** Frontend typecheck, lint, production build and 80 focused tests passed. Chromium checked three image aspect ratios, mobile overflow and saved-result disclosures at 79.9% and 80% with stubbed API data.
- **Remaining:** Live inference and historical backend data were not exercised in this pass.

### [2026-12-12 12:03 +07:00] Add Tomari hover and loading feedback

- **Changed:** Added lift and focus styling to public disease cards, scroll-aware active styling to the three landing links, and the tomato mark with a loading orbit and a short farewell entrance.
- **Verified:** Typecheck, lint, production build and 32 focused tests passed. Chromium verified all three anchors, scroll tracking, the 4px card lift, reduced motion, and the Tomari logout preview with stubbed APIs.
- **Remaining:** Real account authentication was not exercised in this pass.

### [2026-12-12 12:11 +07:00] Share the Tomari mark with page reload

- **Changed:** Reused the Tomari mark and loading orbit for page reload, sign-in loading and sign-out, with visibility pause and reduced-motion support.
- **Verified:** Typecheck, lint, production build and 28 focused tests passed. Chromium verified normal and reduced-motion reloads on the signed-in home route using stubbed APIs.
- **Remaining:** Live authentication was not exercised.

### [2026-12-12 12:12 +07:00] Use the Tomari favicon

- **Changed:** Set the shared favicon in frontend/src/app/layout.tsx to the existing tomato mark.
- **Verified:** Biome check and production build passed. Chromium found the favicon link on the landing and diagnosis pages and retrieved the original PNG.

### [2026-12-12 12:17 +07:00] Update the sign-in logo to Tomari

- **Changed:** Replaced the sign-in mark and welcome brand name in LoginModal.tsx while preserving the form layout and fields.
- **Verified:** Biome check, production build and all 7 LoginModal tests passed. Chromium verified the Tomari mark, email, password and CAPTCHA fields at 375 and 1280 px.

### [2026-12-12 12:24 +07:00] Use tomato greenhouse footage on sign-in

- **Changed:** Replaced the login panel video and poster with local 720p greenhouse footage and its matching poster. Source: [Amar Preciado on Pexels](https://www.pexels.com/video/close-up-of-tomatoes-8633313/).
- **Verified:** Biome and production build passed. Chromium verified playback, range requests, muted looping, pause and resume, login fields, registration switching, and static mode on mobile and with reduced motion.
- **Remaining:** Deployment verification was not run.

### [2026-12-12 12:27 +07:00] Reuse the tomato video on registration

- **Changed:** Shared one greenhouse video and poster across sign-in and registration. The side panel remains on the left during registration.
- **Verified:** Biome, production build and 7 LoginModal tests passed. Chromium verified continuous playback across tabs, the registration panel position and fields, and poster fallback with reduced motion.
- **Remaining:** Live account creation was not exercised.

### [2026-12-12 13:29 +07:00] Add the Tomari video to password recovery

- **Changed:** Reused the greenhouse video on the left of the desktop recovery dialog. Kept the recovery steps and fields and updated the brand name in the email instructions.
- **Verified:** Biome, production build and 7 modal tests passed. Chromium verified the video and full recovery flow at 1280 px, the mobile form at 375 px and the reduced-motion poster using stubbed APIs.
- **Remaining:** Live email delivery was not exercised.

### [2026-12-12 13:36 +07:00] Reorder landing sections

- **Changed:** Placed How it works immediately after crop exploration and moved the prediction section to the end of the landing content. Active navigation now recognizes the final section at the bottom of the page.
- **Verified:** Biome and five IntroPage tests passed. The rebuilt Docker frontend is healthy. Chromium verified section order, anchors, and active navigation at the bottom. The API health endpoint returned HTTP 200.

### [2026-12-12 13:51 +07:00] Extend hover and full-card navigation

- **Changed:** Reused the disease-card lift for clickable cards across Home, the public catalogs, History and Agricultural Profiles. Expanded each card's existing link or button while keeping secondary controls independently clickable.
- **Verified:** Frontend lint, the Docker build and 29 focused tests passed. Chromium verified body clicks in all four public catalogs, a mobile card tap, history keyboard and delete controls, and a profile card click. Docker frontend is healthy.
- **Remaining:** Signed-in interaction checks used stubbed API responses.

### [2026-12-12 14:00 +07:00] Add the diagnosis walkthrough to About

- **Changed:** Replaced the illustration with an original 16-second walkthrough assembled from the Tomari UI using sample API data, plus a poster and Vietnamese captions.
- **Verified:** Biome, Docker build and frontend health passed. Chromium verified manual playback, all three caption cues and layout at 375 and 1280 px.
- **Remaining:** The walkthrough uses sample results.

### [2026-12-12 14:04 +07:00] Start the walkthrough when in view

- **Changed:** Start the muted About video once when it is at least half visible. Enabled Vietnamese captions by default and kept manual playback for reduced motion.
- **Verified:** Biome, Docker build and frontend health passed. Chromium verified off-screen silence, in-view playback, three visible caption cues, manual pause after scrolling away and back, and reduced-motion playback behavior.

### [2026-12-12 14:07 +07:00] Apply Tomari scrollbar styling across the web app

- **Changed:** Added a warm cream track and a rounded muted-green thumb with hover and pressed states. Preserved native scrollbars for touch input and forced colors.
- **Verified:** Biome and the Docker build passed. Chromium verified the root scrollbar, modal scrolling, horizontal scrolling, thumb dragging, touch fallback and forced colors.
- **Remaining:** Firefox and Safari were not exercised.

### [2026-12-12 14:19 +07:00] Align web notifications and profile with mobile

- **Changed:** Added a sliding notification panel with quick view, inbox management, read on open or swipe, bulk selection and deletion confirmation. Updated the profile header, account cards and management entry point. Reused the existing notification endpoints.
- **Verified:** Frontend lint, typecheck, 17 focused tests and Docker build passed. Chromium with stubbed APIs verified desktop and mobile layout, profile and bell entry points, details, swipe-to-read, selected deletion and focus restoration.
- **Remaining:** Live notification mutations were not exercised.

### [2026-12-12 14:28 +07:00] Add an anchored unread inbox and live updates

- **Changed:** Added a bell popover with unread-only results and swipe-to-read. Kept the full inbox under notification management. Reused the authenticated SignalR hub with WebSockets and long-poll fallback. Backend writes publish user-scoped invalidation after persistence.
- **Verified:** Frontend lint, typecheck and 15 focused tests passed. Docker frontend and backend built and reported healthy; dependency health returned HTTP 200. Chromium verified the anchored popover, live refresh via a simulated WebSocket event, swipe and the full inbox.
- **Remaining:** Real authenticated event delivery with a live admin warning was not exercised.

### [2026-12-12 14:33 +07:00] Rotate the Tomari home hero photos

- **Changed:** Rotated three existing tomato photographs with a 6.5-second interval and a soft fade. Added pause and resume, hidden-tab suspension and a static reduced-motion view.
- **Verified:** Biome, typecheck, five focused tests and the Docker build passed. Chromium verified the three-image cycle, pause and resume, fixed CTA position, reduced motion and 375 px layout. Docker frontend is healthy.
- **Remaining:** Browser verification used a stubbed account session.

### [2026-12-12 14:40 +07:00] Reuse the tomato photo rotation on the landing page

- **Changed:** Reused the three-photo Home rotation in the public landing hero. The hero retains its original responsive dimensions and both primary actions.
- **Verified:** Biome, typecheck, seven focused tests and the Docker frontend build passed. Chromium verified the full photo cycle, pause and resume, reduced motion, the prediction link, the registration dialog and matching image dimensions across six widths. Docker frontend is healthy.
- **Remaining:** The full frontend suite passed 640 of 643 tests. Two cases in `AdminCrmPage.test.tsx` (returning via the logo and loading administrative lists) and one in `App.logout.test.tsx` (farewell timer cleanup) failed outside the landing scope.

### [2026-12-12 15:18 +07:00] Show regional tomato varieties on the landing film strip

- **Changed:** Replaced the mixed-crop footage with five locally bundled, openly licensed tomato photo illustrations. Added photo credits and growing references, kept the map and film motion, and fixed keyboard wrapping at fractional frame widths.
- **Verified:** Biome, typecheck, 15 focused tests and the Docker frontend build passed. Chromium verified five decoded photos, keyboard wrap, credits and the map at 1280 px and 375 px. Desktop autoplay worked and the container is healthy.
- **Remaining:** The final full frontend suite passed 642 of 644 tests. `App.adminEntrance.test.tsx` failed the fresh admin entrance case and `App.logout.test.tsx` failed the farewell timer cleanup case.

### [2026-12-12 15:27 +07:00] Add four regional tomato pins to the landing map

- **Changed:** Linked the Red River Delta, Quảng Bình, Lâm Đồng and An Giang pins to the tomato film strip data. Region details show variety names, photo illustrations and growing references.
- **Verified:** Biome, typecheck, 13 focused tests and the Docker frontend build passed. Chromium opened all four pins and decoded all five images at 1280, 375 and 320 px. The existing five-width browser smoke test also passed with the installed Chromium binary.
- **Remaining:** The full suite passed 635 of 644 on the first run. All 37 tests across the six affected admin and app files passed when rerun with two workers.

### [2026-12-12 15:38 +07:00] Link film frames to map pins and move the diagnosis guide

- **Changed:** Made the film frames open their regions and replay the pin lift. Preserved dragging and keyboard focus restoration. Moved the muted Vietnamese-captioned guide into How it works, removed the project page and navigation links, and added a permanent /about redirect to the guide.
- **Verified:** Biome, typecheck, Docker build and 22 testcase registry contracts passed. The full Vitest run passed 644 tests before the final anchor-scroll adjustment, then all seven landing tests passed against the final code. Playwright passed E2E-SYS-01/04. Chromium verified click, tap, drag, loop copies, keyboard focus, video playback and the redirect. The lower-section smoke check passed at six viewport sizes.
- **Remaining:** The live smoke journey with actual inference was not run.

### [2026-12-12 15:47 +07:00] Keep the film strip visible and sync it with map pins

- **Changed:** Kept the film above the inline regional details. Selecting a pin scrolls to the first matching photo and highlights it. Selecting a photo highlights that exact frame. The film pauses while a region is open.
- **Verified:** Biome, typecheck, 644 frontend tests and the Docker frontend build passed. Chromium verified all four pins, repeated pin selection, film highlighting and focus at 1280, 375 and 320 px, including reduced motion. The five-width landing smoke test passed.
- **Remaining:** Live inference was outside this verification scope.

### [2026-12-12 15:57 +07:00] Prepare the Tomari refactor for review

- **Changed:** Committed live notification support and the Tomari web refactor on `AGRI-201-refactor-web`. Included bundled media, test and registry updates, and this delivery record.
- **Verified:** Frontend lint and typecheck passed. The parallel Vitest run passed 641 of 644, and all eight tests in the three affected files passed on a single-worker rerun. Backend unit and API suites passed 287 and 332 tests respectively. The 22 registry contract tests, registry dry run, staged Gitleaks scans and commit-message checks passed.
- **Remaining:** The ordinary backend integration suite was still running at this checkpoint. Real checkpoint and R2 suites were excluded.

### [2026-12-12 15:57 +07:00] Open the Tomari draft pull request

- **Changed:** Pushed `AGRI-201-refactor-web` and opened draft PR #122 against `main`. Requested frontend and backend review.
- **Verified:** The ordinary backend integration suite finished with 107 tests passing. All 726 backend tests passed across the unit, API and integration suites.
- **Remaining:** GitHub CI and reviewer approvals are pending. Real checkpoint and R2 suites were not run locally.

### [2026-12-12 16:16 +07:00] Align CI checks with the Tomari interface

- **Changed:** Updated nine Playwright cases for the current labels, history scores and diagnosis disclosure flow. The Compose check now validates the Tomari HTML title. Updated the matching testcase metadata.
- **Verified:** Local Playwright passed 40 of 40 cases. Lint, typecheck, 22 registry contracts and the dry run passed. The Tomari title check passed against the failed run's HTML artifact and the local Docker frontend, and the local API proxy returned Healthy.
- **Remaining:** Recheck GitHub Actions after pushing. The failures on `85bb8f3` were recorded in [CI run 48955098998](https://github.com/KayPham05/AgriAI/actions/runs/48955098998) and [Testcase workflow run 48955099067](https://github.com/KayPham05/AgriAI/actions/runs/48955099067).

### [2026-12-12 18:11 +07:00] Address the three P2 review findings

- **Changed:** Updated cached history after profile assignment, queued overlapping notification actions, and aligned the guest and authenticated diagnosis journeys with Tomari's labels and save dialog.
- **Verified:** Both regression tests reproduced the original defects and passed after the fixes. All 19 targeted frontend tests, lint and typecheck passed. `LIVE-GUEST` and `LIVE-DIAGNOSIS-HISTORY` passed against isolated Docker services with PostgreSQL and real GSMOCNN v8 inference.
- **Remaining:** Check GitHub Actions on the pushed revision and obtain reviewer approval.

### [2026-12-13 11:27 +07:00] Address PR #122 round-two review
- **Changed:** Cleared cached profile links after successful unlink and profile deletion. Added notification shortcut coverage, aligned the mobile menu threshold, and updated page branding.
- **Verified:** Targeted Vitest 19/19, Chromium 2/2, registry contracts 22/22, 133-case dry run, typecheck and lint passed. The full suite had three timeouts, and the affected files passed 12/12 on rerun. [Technical report](../../reports/AGRI-201/README.md)
- **Remaining:** Publish the local changes and verify GitHub Actions on the resulting revision. Live System E2E was not rerun.

### [2026-12-13 11:29 +07:00] Verify round-two changes before push
- **Changed:** Prepared the round-two review changes for publication to PR #122.
- **Verified:** All 19 focused Vitest tests passed on rerun before publishing.
- **Remaining:** Verify GitHub Actions on the pushed revision and await reviewer approval.

### [2026-12-13 12:01 +07:00] Prevent deleted profiles from returning after refresh
- **Changed:** Guarded the profile list against late responses after profile deletion and refreshed the remaining counts when requests overlap.
- **Verified:** Reproduced the bug before the fix. Passed 29 focused Vitest tests, typecheck, lint and Git diff checks. [Technical report](../../reports/AGRI-201/README.md)
- **Remaining:** Publish the local fix. Browser E2E, Live System E2E and GitHub Actions were not run for this revision.

### [2026-12-13 13:43 +07:00] Verify P2-05 before push
- **Changed:** Prepared the P2-05 fix for PR #122.
- **Verified:** All 8 profile and history regression tests passed on rerun.
- **Remaining:** Verify GitHub Actions on the pushed revision and await reviewer approval.

### [2026-12-13 13:56 +07:00] Protect profile changes from stale list responses
- **Changed:** Reused the profile refresh guard across all successful profile changes and checked the profile snapshot at login startup.
- **Verified:** Reproduced four stale-response cases before the fix. Passed 34 focused Vitest tests, typecheck, lint and Git diff checks. [Technical report](../../reports/AGRI-201/README.md)
- **Remaining:** Publish the local fix. Full Vitest, Browser E2E, Live System E2E and GitHub Actions were not run for this revision.

### [2026-12-13 13:57 +07:00] Verify P2-06 before push
- **Changed:** Prepared the P2-06 fix for PR #122.
- **Verified:** All 13 profile and history regression tests passed on rerun.
- **Remaining:** Verify GitHub Actions on the pushed revision and await reviewer approval.

### [2026-12-13 14:27 +07:00] Fix profile loading and backfill tomato catalogue images
- **Changed:** Fixed profile loading across routes and added reference images for the tomato plant and ten leaf conditions.
- **Verified:** Vitest 36/36, API 13/13, PostgreSQL 15/15, typecheck and lint. Applied the image migration after backup. All 11 local API images matched their source files and 23 medicine rows retained the same checksum. [Technical report](../../reports/AGRI-201/README.md)
- **Remaining:** Publish local changes and verify GitHub Actions. Browser E2E and Live System E2E were not run.

### [2026-12-13 14:29 +07:00] Verify P2-07 and catalogue images before push
- **Changed:** Prepared the profile loading fix and tomato reference images for PR #122.
- **Verified:** Reran 15 frontend regression tests, two image API cases and one PostgreSQL migration case. All passed.
- **Remaining:** Verify GitHub Actions on the pushed revision and await reviewer approval.

### [2026-12-13 14:42 +07:00] Restore existing catalogue reference photos
- **Changed:** Restored the local catalogue images and kept bundled references as a fallback for missing photos.
- **Verified:** Chromium on port 3000 loaded 11 existing catalogue photos and both detail images. Focused Vitest 47/47, typecheck, lint and build passed. [Technical report](../../reports/AGRI-201/README.md)
- **Remaining:** Publish the frontend fix. No database writes were made in this follow-up.

### [2026-12-13 14:45 +07:00] Verify catalogue photo restoration before push
- **Changed:** Prepared the reference-photo ordering fix for PR #122.
- **Verified:** All 47 focused Vitest tests passed on rerun.
- **Remaining:** Verify GitHub Actions on the pushed revision and await reviewer approval.

### [2026-12-13 18:15 +07:00] Present disease details as illustrated articles

- **Changed:** Reused the knowledge article layout for disease detail, added a reference photo and inline medicine disclosures, and removed the catalog links from the disease detail and its footer.
- **Verified:** Frontend lint and typecheck, 37 targeted Vitest tests, 40 Playwright UI cases, 195 testcase-workflow tests, and the registry dry run passed. The local Docker build displayed the early blight image and all six matching medicines at 390 and 1440 px.
- **Remaining:** The disease detail changes are available in the local preview. The P3 follow-up was included in merged PR #122, whose head `cbf9406b` passed [CI](https://github.com/KayPham05/AgriAI/actions/runs/49083485460) and [Testcase workflow](https://github.com/KayPham05/AgriAI/actions/runs/49083485450).

### [2026-12-13 18:28 +07:00] Replace public knowledge pages with disease destinations

- **Changed:** Removed public Knowledge navigation, linked plant, medicine and diagnosis views to disease details, and redirected legacy URLs to the matching disease or the disease list. Preserved the admin catalog and backing API.
- **Verified:** Lint, typecheck, 73 targeted Vitest tests, 40 Playwright UI cases, 195 workflow tests, and the registry dry run passed. On the local Docker build, the legacy catalog route and a real published document link redirected as expected.
- **Remaining:** The update is available in the local Docker preview.

### [2026-12-13 18:37 +07:00] Show packaging in medicine details

- **Changed:** Added an explicit expand action for medicines on the disease article and shared the packaging display with the standalone product page. Added attributed photos for five exact formulations, with an empty state for the others.
- **Verified:** Lint, typecheck and 42 targeted Vitest tests passed. All five public image endpoints returned image content. Chromium loaded the Amistar 250 SC image and inline details at 390 and 1440 px on local Docker.
- **Remaining:** The local preview relies on the cited image hosts for the five reference photos.

### [2026-12-13 18:42 +07:00] Open leaf and medicine photos in a zoomable viewer

- **Changed:** Added tap-to-open, zoom and fit controls, scroll within the zoomed image, and focus restoration on close for disease and medicine photos.
- **Verified:** Lint, typecheck and 33 targeted Vitest tests passed. Chromium verified both photo types, zoom and fit controls, and focus restoration at 390 and 1440 px on local Docker.
- **Remaining:** The viewer is available in the local Docker preview.

### [2026-12-13 18:53 +07:00] Close history result dialog when opening a detail page

- **Changed:** Close the history result dialog when a disease or medicine detail link navigates in the same tab. Extended the existing history browser test to cover both links and browser Back.
- **Verified:** Reproduced the open dialog before the fix. The rebuilt Docker frontend passed its health check, lint and typecheck passed, and 32 targeted Vitest tests, 40 Playwright UI cases, 195 testcase-workflow tests, and the registry dry run passed.
- **Remaining:** The fix is available in the local Docker preview. GitHub Actions and live-system E2E were not run for this change.

### [2026-12-13 19:13 +07:00] Add 14 medicine packaging references

- **Changed:** Added 14 source-attributed images to the [shared medicine photo component](../../../frontend/src/components/common/MedicineReferencePhoto.tsx) used by medicine detail pages and disease articles. Four catalog entries still show the empty state.
- **Verified:** Lint, typecheck and 23 targeted Vitest tests passed. Docker frontend rebuilt and returned healthy. Chromium verified the 19 image URLs and four empty states across the 23 detail pages, and zoomed the Infinito image on its detail page and in the disease article at 390 and 1440 px.
- **Remaining:** Images are served by their source sites. GitHub Actions and live diagnosis E2E were not run for this change.

### [2026-12-13 19:21 +07:00] Verify the post-merge Tomari catalog update

- **Changed:** Integrated illustrated disease articles, legacy redirects, zoomable medicine photos, and saved result navigation with the current main baseline. Saved results keep the leaf preview in view and provide shorter medicine summaries with product links. Removed the PDF action.
- **Verified:** Production build, typecheck, lint, changed-file formatting, 658 Vitest tests, 40 Playwright UI cases, 195 workflow tests and the dry run passed. Repository-wide formatting reports four pre-existing test files outside this change.
- **Remaining:** Follow-up is separate from the merged PR #122. GitHub Actions and live-system E2E were not run for this revision.

### [2026-12-13 22:00 +07:00] Add packaging thumbnails to the medicine list

- **Changed:** Added the `Ảnh bao bì` column to [the public medicine list](../../../frontend/src/features/knowledge/MedicineCatalogTable.tsx). It uses existing photo references and shows `Chưa có ảnh bao bì` for missing or failed images. Updated `E2E-CAT-03` to verify the column at desktop and mobile widths.
- **Verified:** Next.js build, typecheck, lint, changed frontend file formatting, 661 Vitest tests, 40 Chromium E2E cases, 195 workflow tests, and the registry dry run passed. The local Playwright workflow run `c5e178a963414e4c8d0dcb1666d83c7b` recorded 40/40.
- **Remaining:** The change is local. GitHub Actions and live-system E2E were not run for this revision.

### [2026-12-13 22:22 +07:00] Store medicine packaging images in the catalog

- **Changed:** The [medicine image migration](../../../backend/src/AgriVision.Infrastructure/Persistence/Migrations/20261213152000_MedicineCatalogImages.cs) backfills 19 existing packaging URLs and their attribution per product. The web reads the image fields from the catalog API. Admin uses the shared upload and removal flow, with storage cleanup and public visibility checks for medicine images.
- **Verified:** 288 .NET unit, 336 API and 109 integration tests passed, including the isolated PostgreSQL backfill and image lifecycle. Next.js build and type checking, lint, changed-file formatting, 662 Vitest tests with two workers, and 40 Chromium E2E cases passed.
- **Remaining:** Apply the migration before starting the updated API in the target environment. GitHub Actions, live-system E2E and real R2 tests were not run for this revision.

### [2026-12-13 22:26 +07:00] Merge current main into the local medicine image branch

- **Changed:** Merged `origin/main` at `cde40a2b` into local `AGRI-201-medicine-catalog-images` with merge commit `b3e61bcb`. Kept the pending feature and review edits out of the merge commit.
- **Verified:** Git confirms both merge parents and that the pending file contents matched before and after the merge. The staging controller suite had 47 passing tests and one Linux-only skip on Windows. All 41 targeted catalog and Admin Vitest tests passed after the merge.
- **Remaining:** Review and commit the pending work before PR delivery. No push or new PR was made. Full application suites were not rerun after the merge.

### [2026-12-13 22:38 +07:00] Verify medicine packaging delivery after main merge

- **Changed:** Blocked schema rollback while any medicine has an uploaded image key and documented the image setup for existing and fresh databases. Prepared the packaging change for its own draft PR based on PR #123.
- **Verified:** 62 focused .NET tests, 39 frontend tests from the staged feature, 195 testcase-workflow tests and a 133-case registry dry run passed. Fresh PostgreSQL migration and canonical import produced 23 public medicines with 19 attributed images. A repeated import reported zero changes. All 19 image sources responded to HTTP HEAD with an image content type.
- **Remaining:** Merge PR #123 first. Back up and run the migration before activating the updated backend. Real R2, live-system E2E and GitHub Actions were not part of these local checks.

### [2026-12-13 22:57 +07:00] Consolidate the review fixes and packaging work in PR #126

- **Changed:** Added the saved medicine guidance for P2 and corrected the displayed image description and caption for P3. Scoped the Gitleaks exception to the three public packaging identifiers in their seed file.
- **Verified:** Next.js build, type checking, lint, 45 focused Vitest tests, two Chromium cases, 195 workflow tests, and the 133-case dry run passed. Gitleaks 8.24.2 scanned 418 commits without findings and still detected all three samples outside the allowed path.
- **Remaining:** Confirm the consolidated PR checks before closing PR #123. The updated backend still requires the medicine image migration before deployment.

### [2026-12-14 08:37 +07:00] Address medicine identity and saved source review

- **Changed:** Clear both seeded packaging reference fields when an Admin edit changes the medicine name or active ingredient. Show the validated source from the saved diagnosis snapshot for a hidden medicine.
- **Verified:** Reproduced both issues before the fix. Passed 291 .NET unit tests, 667 Vitest tests, Chromium `E2E-HIST-02`, build and type checking, lint, changed-file formatting, 195 workflow tests and a 133-case dry run.
- **Remaining:** Review the local changes before PR delivery. Backend API and Docker integration suites were not rerun for this follow-up.

### [2026-12-14 09:22 +07:00] Prepare the P2 and P3 review commits

- **Changed:** Prepared separate commits for packaging invalidation and the saved source link for PR #126.
- **Verified:** Reran 22 medicine service unit tests and 40 frontend tests. All passed.
- **Remaining:** Confirm GitHub Actions on the new PR head.

### [2026-12-14 10:31 +07:00] Serve catalog reference photos only from R2

- **Changed:** Route the 11 tomato and 19 medicine reference photos through the catalog API and private R2. Removed packaged photo serving and external photo requests. Existing catalog metadata and admin uploads use their original lifecycle.
- **Verified:** All 30 R2 object uploads were read back and matched their source hashes. Local checks passed 19/19 API cases, 291/291 backend unit cases and 59/59 focused frontend cases.
- **Remaining:** Verify PR CI and Testcase workflow. Staging publication follows a successful main build.

### [2026-12-14 14:18 +07:00] Address R2-only PR #126 review findings

- **Changed:** Set `Cache-Control: public, max-age=3600` on `GET /api/catalog/{kind}/{id}/image` when the item is public and `?v=` matches the current object version, preserving `private, no-store` for unversioned, stale-version, or hidden admin previews (`CatalogImagesController.cs`, `CatalogImageService.cs`, `ICatalogImageService.cs`, `CatalogImagesTests.cs`). Hid the attribution caption in `MedicineReferencePhoto.tsx` when image loading fails (`ReferenceImage.tsx`, `CatalogImages.test.tsx`). Aligned `docs/docker_database_guide.md` and `docs/reports/AGRI-201/README.md` with R2-only delivery, 30-object staging prerequisites, local `503` behavior, and `Assets/Catalog/` source role.
- **Verified:** `CatalogImagesTests` passed (15/15), `AgriVision.UnitTests` passed (291/291), focused Vitest suites (`CatalogImages`, `PublicKnowledge`, `KnowledgeAdmin`) passed (36/36), `pnpm run typecheck` passed, and `pnpm run lint` passed (307 files, 0 warnings). Unrun: full `AgriVision.ApiTests`, full Vitest, Playwright E2E, and PR #126 description edit.
- **Remaining:** Commit and push review fixes when requested, update PR #126 description's database section to match `docs/docker_database_guide.md`, and verify GitHub CI.

### [2026-12-14 14:29 +07:00] Verify full backend and frontend test suites

- **Changed:** Recorded full backend and frontend test verification results.
- **Verified:** `AgriVision.UnitTests` passed (`291/291`), `AgriVision.ApiTests` (`Category!=RealCheckpoint&Category!=RealR2`) passed (`336/336`), and `AgriVision.IntegrationTests` (`Category!=RealCheckpoint&Category!=RealR2`) passed (`110/110`). Full Vitest (`--maxWorkers=3`) passed `667/668` while running concurrently with Docker Testcontainers (`App.adminEntrance.test.tsx` hit 10s timeout), and `App.adminEntrance.test.tsx` passed `2/2` on isolated rerun. Unrun: `RealCheckpoint`, `RealR2`, and Playwright E2E.
- **Remaining:** Commit/push review fixes and update PR #126 description when requested.

### [2026-12-15 10:19 +07:00] Add verified medicine packaging to the R2 catalog

- **Changed:** Added five R2 object keys and their attribution, plus a migration for existing medicines and reference data for fresh imports. The combined Penncozeb entry displays 75WG; the Vietnamese 80WP package has its own R2 key.
- **Verified:** R2 readback matched 5/5 SHA-256 hashes. The rebuilt Docker stack returned 23/23 exact image responses on both API and web ports; a fresh Docker database import produced 26 medicines and 23 with image references. Backend unit tests passed 304/304. Unrun: GitHub Actions and browser E2E. [Catalog report](../../reports/AGRI-201/README.md)
- **Remaining:** Obtain verified package photos for Perolis 170SC, Regalia 12SL and Triforce 500WG.
