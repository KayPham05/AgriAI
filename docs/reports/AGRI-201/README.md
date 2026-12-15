# AGRI-201 — Refactor Web UI to Tomari Figma Design

- **Status:** [PR #126](https://github.com/KayPham05/AgriAI/pull/126) serves 11 tomato catalog photos and 19 medicine packaging photos from private R2 through the catalog API (`public, max-age=3600` for versioned public reads; `private, no-store` for unversioned/hidden admin previews). All 30 objects were uploaded and verified on the shared R2 bucket; fresh Docker setups without `R2__*` return `503` on image reads and render empty states. [Setup guide](../../docker_database_guide.md#5-chạy-lại-db-chính-khi-đã-đổi-catalog-và-migration)
- **2026-12-15 catalog follow-up:** Docker now serves packaging for 23 of 26 medicine entries. Five source photos passed R2 SHA-256 checks, including the separate Vietnamese Penncozeb 80WP package. The combined Penncozeb entry displays 75WG. Perolis 170SC, Regalia 12SL and Triforce 500WG still need verified photos. [Source and attribution catalog](../../../backend/src/AgriVision.Infrastructure/Assets/MedicinePackagingReferences.v2.json)
- **Branch:** [PR #126](https://github.com/KayPham05/AgriAI/pull/126) consolidates the catalog and saved diagnosis work from [PR #123](https://github.com/KayPham05/AgriAI/pull/123), its P2/P3 review fixes, and medicine packaging images. It includes `origin/main` at `cde40a2b`.
- **Review follow-up:** Enabled versioned public caching on `GET /api/catalog/{kind}/{id}/image`, hid attribution caption when `MedicineReferencePhoto` fails to load, and aligned `docs/docker_database_guide.md` with R2-only delivery.
- **Figma source:** `0N0FO0kobHiXDFlA4dEC8Q` (`Tomari · Web / Refactor theo mobile` & `Tomari · Landing, xác thực và popup`)
- **Task log:** [refactor-web.md](../../task-logs/AGRI-201/refactor-web.md)

## Scope & Key Changes

| Area | Files | Summary |
| --- | --- | --- |
| Design system & nav | `frontend/src/index.css`, `Navbar.tsx`, `AppShell.tsx`, `layout.tsx` | Unified `[data-tomari]` tokens across app shell and auth dialogs (`#f5f4f1` canvas, `#fbfaf6` surface, `#1f5c42` Botanical Vine primary, `#e9f2ed` soft-green active pill & secondary, `#f2d6ce` result card, `#942f29` score). |
| Auth (Login + Register) | `frontend/src/components/modals/LoginModal.tsx` | Preserved updated register mode; updated login mode to match Figma `167:3359` (Tomari mark, tomato harvest photo + forest-green gradient overlay, soft-green tab rail, pill buttons). |
| Landing & Home | `frontend/src/views/IntroPage.tsx`, `HomePage.tsx`, `HomeLandingHero.tsx` | Unified rounded hero card (`Kiểm tra lá cây từ ảnh`), pill CTAs (`Chụp ảnh chẩn đoán`, `Tra cứu bệnh`), 2-column recent diagnosis + `Chụp lá rõ nét` guidance card, warm sand `#eee5dc` disclaimer section. |
| Diagnosis & Result | `frontend/src/views/DiagnosePage.tsx`, `AnalysisResultCard.tsx` | Matched Figma `158:3129` & `158:3173`: circular green checklist badges, blush-pink result summary (`#f2d6ce` / `#52251e` / `#942f29`), warm beige `Triệu chứng nhận diện` card (`#f3ece5`), collapsible `Tổng quan` & `Khuyến nghị xử lý` disclosures. |
| History | `frontend/src/views/HistoryPage.tsx` | Matched Figma `158:3221`: soft-green `Bộ lọc hồ sơ` pill with count, grouped `Đã gắn hồ sơ` / `Chẩn đoán đơn` sections, `#942f29` tabular confidence score, pill `Xem chi tiết` buttons. |

## Verification

- `pnpm run typecheck` (`tsc --noEmit`): **PASS** (exit 0)
- `pnpm run lint` (`biome lint . --error-on-warnings`): **PASS** (303 files, 0 warnings)
- `pnpm run build` (`next build` 16.4.5 Turbopack): **PASS** (14/14 routes built)
- Focused Vitest component suites (`LoginModal`, `HomeLandingHero`, `HomePage`, `AnalysisResultCard`, `HistoryPage`, `IntroPage`, `Navbar`): **7/7 suites, 43/43 tests PASS**
- Full Vitest suite was run before the final batch (87/88 passed; the 1 failing suite `AnalysisResultCard.test.tsx` was fixed and re-verified 17/17 PASS). Playwright E2E and visual browser replay were not run in this step.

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

### [2026-12-13 11:27 +07:00] Address PR #122 round-two review

- **Changed:** `AppProvider` updates cached history after unlinking a result or deleting its profile. The navbar test uses the real notification shortcut, `E2E-SYS-01` checks 44 × 44 px, and route metadata and the 404 use Tomari.
- **Verified:** Both history tests reproduced the defects before the fix and passed afterward. Targeted Vitest passed 19/19, Chromium passed `E2E-SYS-01` and `E2E-SYS-02`, testcase contracts passed 22/22, and the dry run retained 133 IDs with 0 deprecations. Typecheck and lint passed.
- **Remaining:** The full Vitest run passed 646/649 with three admin timeouts. The three affected files passed 12/12 with one worker. Live System E2E and GitHub Actions were not run for this local revision.

### [2026-12-13 11:29 +07:00] Verify round-two changes before push
- **Changed:** Prepared the round-two review changes for publication to PR #122.
- **Verified:** All 19 focused Vitest tests passed on rerun before publishing.
- **Remaining:** Verify GitHub Actions on the pushed revision and await reviewer approval.

### [2026-12-13 12:01 +07:00] Prevent deleted profiles from returning after refresh

- **Changed:** `AppProvider` invalidates stale profile list responses after a successful deletion. If a history-triggered refresh is pending, it fetches a fresh list to reconcile the surviving profiles' counts. [Review P2-05](https://github.com/KayPham05/AgriAI/pull/122#issuecomment-7666282891)
- **Verified:** The deferred-response regression reproduced the deleted profile's return on `17059a2d`. After the fix, 29 focused Vitest tests passed, including the standalone and linked prediction cases. Typecheck, lint and Git diff checks passed.
- **Remaining:** P2-05 changes are local. Browser E2E, Live System E2E and GitHub Actions were not run for this revision.

### [2026-12-13 13:43 +07:00] Verify P2-05 before push
- **Changed:** Prepared the P2-05 fix for PR #122.
- **Verified:** All 8 profile and history regression tests passed on rerun.
- **Remaining:** Verify GitHub Actions on the pushed revision and await reviewer approval.

### [2026-12-13 13:56 +07:00] Protect profile changes from stale list responses

- **Changed:** `AppProvider` invalidates older profile reads after create, update, delete, link and unlink. Pending list loads are replaced, and a startup snapshot taken before a mutation is skipped. [Review P2-06](https://github.com/KayPham05/AgriAI/pull/122#issuecomment-7667707946)
- **Verified:** Create, rename, link and unlink regressions reproduced the overwrite on `5b292a73`. All 34 focused Vitest tests passed after the fix, including the overlapping login-startup case. Typecheck, lint and Git diff checks passed.
- **Remaining:** The P2-06 changes are local. Full Vitest, Browser E2E, Live System E2E and GitHub Actions were not run for this revision.

### [2026-12-13 13:57 +07:00] Verify P2-06 before push
- **Changed:** Prepared the P2-06 fix for PR #122.
- **Verified:** All 13 profile and history regression tests passed on rerun.
- **Remaining:** Verify GitHub Actions on the pushed revision and await reviewer approval.

### [2026-12-13 14:27 +07:00] Fix profile loading and backfill tomato catalogue images

- **Changed:** `AppProvider` releases the diagnosis page's loading operation on navigation and applies valid results from the current session. Migration `20261213073000_CatalogReferenceImages` backfills the existing image keys using the tomato garden and leaf photos already in the repository. Admin uploads can replace the bundled images. [Review P2-07](https://github.com/KayPham05/AgriAI/pull/122#issuecomment-7667935314)
- **Verified:** Both response orders reproduced P2-07 on `cfa172be` and passed after the fix. Focused Vitest 36/36, API tests 13/13, PostgreSQL migration tests 15/15, typecheck and lint. Backed up the local application database, applied the migration, and matched 11 API response hashes to the embedded files. The 23 medicine records retained the same checksum.
- **Remaining:** Worktree changes are local. Browser E2E, Live System E2E and GitHub Actions were not run for this revision. Sources are the existing `frontend/public/media/tomato-garden-login.jpg` and `frontend/src/assets/Bệnh lá/cà chua/` assets.

### [2026-12-13 14:29 +07:00] Verify P2-07 and catalogue images before push
- **Changed:** Prepared the profile loading fix and tomato reference images for PR #122.
- **Verified:** Reran 15 frontend regression tests, two image API cases and one PostgreSQL migration case. All passed.
- **Remaining:** Verify GitHub Actions on the pushed revision and await reviewer approval.

### [2026-12-13 14:42 +07:00] Restore existing catalogue reference photos

- **Changed:** Rebuilt the local API to read the bundled references, kept existing frontend photos ahead of bundled defaults, and fell back to matching references after an upload URL fails. Applied the frontend change to a separate copy of the existing local frontend source.
- **Verified:** Confirmed the old API returned HTTP 400 and the updated API serves all 11 stored image URLs. Chromium at port 3000 verified 10 disease cards, one plant card and both detail routes use the existing static photos. Focused Vitest 47/47, typecheck, lint and build passed.
- **Remaining:** The frontend change has not been committed or pushed. This follow-up did not write to the database.
