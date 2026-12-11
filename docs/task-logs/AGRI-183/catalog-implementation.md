# AGRI-183 — Mobile catalog

- 2026-12-08 resolved the five conflicts with mobile base `be029a0`, preserving the shared shell and the AGRI-183 screens. The clean Linux install, 404 tests, lint, typecheck and both bundles passed. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#mobile-base-integration--2026-12-08).

- 2026-12-07 verified the local delivery with 398 Jest tests, typecheck, lint, Android and iOS exports, commitlint and a staged-patch secret scan. [Evidence and limits](../../reports/AGRI-183/mobile-readiness-follow-up.md#local-delivery--2026-12-07).

- 2026-12-07 redesigned the account screen with an editable profile card, actual count shortcuts and grouped navigation. Removed the Settings entry from that screen. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#account-layout).

- 2026-12-07 redesigned the catalog home from the supplied reference and connected local cross-category search, featured crop shortcuts and the saved count. Simplified the header to the left-aligned title. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#catalog-home-layout).

- 2026-12-07 moved the trial result into the camera route and animated the captured photo into the smaller top frame before revealing the result below it. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#inline-photo-transition).

- 2026-12-07 staged trial results from the captured leaf photo through diagnosis, symptoms, confidence and actions. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#trial-result-reveal).

- 2026-12-07 extended the trial photo sweep to three seconds and coordinated the result transition with fast and slow API responses. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#longer-trial-scan).

- 2026-12-07 aligned the trial scan with the reference video using a centered captured photo, a single sweep, pending dots and a taller result sheet. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#reference-video-trial-scan--2026-12-07).

- 2026-12-07 kept camera analysis on the scan screen with a thumbnail transition, animated pending status and bottom-sheet results. Preserved server-result and local quality gates. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#in-place-camera-analysis--2026-12-07).

- 2026-12-07 restored Back from diagnosis preview after a direct scanner launch and covered both entry modes in router tests. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#diagnosis-preview-back--2026-12-07).

- 2026-12-07 framed the shared camera inside the AgriAI interface and added a reduced-motion-aware scan sweep. Phân tích starts capture and opens image validation. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#framed-camera-for-diagnosis--2026-12-07).

- 2026-12-07 added region-centered map zoom on Welcome and verified all three regional pin positions on Android. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#welcome-regional-map-zoom--2026-12-07).

- 2026-12-06 redesigned Welcome around the existing Vietnam map, a tomato feature, sourced region filters and persistent trial and catalog actions. Verified the layout and navigation on Android. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#welcome-map-layout--2026-12-06).

- 2026-12-06 added local photo-quality checks and required framing confirmation before submitting a mobile diagnosis. Verified rejection, draft replacement and upload gating in 380 Jest cases. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#diagnosis-photo-quality--2026-12-06).

- 2026-12-06 redesigned the live trial scanner with rounded framing, an aiming reticle, leaf guidance, and bottom controls for gallery, shutter and torch. Verified controls on Android. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#trial-scanner-interface--2026-12-06).

- 2026-12-06 added a live in-app camera and leaf guide to the trial flow. [Implementation and verification](../../reports/AGRI-183/mobile-readiness-follow-up.md#live-trial-camera--2026-12-06).

- 2026-12-06 replaced the trial example photo and text capture action with a tappable camera frame. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#trial-camera-frame--2026-12-06).

- 2026-12-06 added a standalone trial scan route from Welcome, reusing the image handoff and restoring the trial screen when scanning again. [Implementation and verification](../../reports/AGRI-183/mobile-readiness-follow-up.md#dedicated-ai-trial-screen--2026-12-06).

- 2026-12-06 aligned remember-login and password recovery in one wrapping row. Verified the layout on Android and passed 32 scoped tests. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#login-options-row--2026-12-06).

- 2026-12-06 added optional remembered login and gated the mobile Catalog and Account screens for signed-in users. [Implementation and verification](../../reports/AGRI-183/mobile-readiness-follow-up.md#remembered-login-and-catalog-access--2026-12-06).

- 2026-12-06 added a reduced-motion-aware orbit around the brand mark and personalized sign-in and sign-out confirmations. [Implementation and verification](../../reports/AGRI-183/mobile-readiness-follow-up.md#personalized-session-confirmations--2026-12-06).

- 2026-12-06 added a four-second success confirmation after login and OTP verification, plus a brief minimum display time for the startup welcome. [Implementation and verification](../../reports/AGRI-183/mobile-readiness-follow-up.md#startup-visibility-and-login-confirmation--2026-12-06).

- 2026-12-06 startup welcome: added branded loading with an accessible session-check indicator. [Implementation and verification](../../reports/AGRI-183/mobile-readiness-follow-up.md#startup-welcome-screen--2026-12-06).

- 2026-12-05 mobile 404: added a branded unmatched-route screen with Home, Back and Catalog recovery. Passed 356 Jest cases, typecheck and lint. Verified 404 and Catalog on Android over USB. [Evidence and limits](../../reports/AGRI-183/mobile-readiness-follow-up.md#mobile-404).

- 2026-12-05 Android offline smoke: verified catalog pagination, search, combined filters, bookmark save/reopen/remove, a bundled guide and Help entries on the connected itel using Metro with no API origin. [Evidence](../../reports/AGRI-183/mobile-readiness-follow-up.md#offline-android-follow-up--2026-12-05).

- 2026-12-05 mobile flow follow-up: linked Welcome and matched diagnoses to Catalog, clarified filters, added offline bookmarks, sourced guides and support feedback. Product records and the official support inbox await project inputs. [Evidence and limits](../../reports/AGRI-183/mobile-readiness-follow-up.md).

- 2026-12-05 expanded offline search to letters, digits and descriptive terms with a 100 ms delay after typing. Search respects active filters and resets the page. Passed 42 scoped tests. [Evidence](../../reports/AGRI-183/catalog-redesign.md#offline-catalog-search--2026-12-05).

- 2026-12-05 list filters: added crop group, crop and condition-type filters using bundled data. Filters combine with search and reset pagination. Passed 33 catalog tests. [Evidence](../../reports/AGRI-183/catalog-redesign.md#list-filters--2026-12-05).

- 2026-12-05 extended numbered pagination to disease and condition lists and their related plant entries. Search remains offline and resets to the first page. 39 catalog tests passed. [Evidence](../../reports/AGRI-183/catalog-redesign.md#disease-and-condition-pagination--2026-12-05).

- 2026-12-05 pagination placement correction: five plants per list page and four items per related-conditions page within the same plant detail screen. Passed 38 catalog tests, typecheck and lint. [Evidence](../../reports/AGRI-183/catalog-redesign.md#plant-pagination-placement-correction--2026-12-05).

- 2026-12-05 detail pagination: one page at a time with Previous/Next, bounded navigation and reset on record change. Catalog regression tests and a round trip on physical Android verified the flow. [Evidence](../../reports/AGRI-183/catalog-redesign.md#detail-pagination--2026-12-05).

- 2026-12-05 compact category correction: replaced the two large category photos with existing icons and removed unused dimensions. List/detail photos preserved. Fresh 12 relevant tests, typecheck, lint and Android export passed. [Evidence](../../reports/AGRI-183/catalog-redesign.md#compact-category-correction--2026-12-05). No commit/push.

- 2026-12-05 approved catalog redesign: photo category entries, dynamic empty/count labels, larger searchable rows and clearer details/related links. Offline content, sources and gestures preserved. Fresh 341 tests/51 suites, typecheck, lint, both exports and bounded Android 100%/200% visual checks passed; font scale restored. [Evidence and limits](../../reports/AGRI-183/catalog-redesign.md). No commit/push for this refinement.

- 2026-12-05 updated-base integration: resolved root layout/Account conflicts against `faf2f9e`; retained team Home/diagnosis work and AGRI-183 gestures/support links. Corrected the adapter type and isolated native-animation test fixture. [Fresh checks and evidence](../../reports/AGRI-183/base-conflict-resolution.md).

- 2026-12-05 local delivery: user-authorized commits separate the resolved base merge, offline catalog, AppShell support, Welcome and gestures. Fresh 335 tests/50 suites, typecheck, lint, both exports, catalog snapshot, commitlint and changed-file secret scan passed. [Verification and remaining limits](../../reports/AGRI-183/follow-up-delivery.md). No push requested.

- 2026-12-05 authenticated gesture recheck: added the missing standalone Home/Account swipe handoff. Physical checks passed tab traversal/bounds, search retention, vertical scrolling and read-only Account/Security Back; session preserved. Fresh full 335 tests/50 suites, typecheck, lint and Android/iOS exports passed. Native busy/OTP/iOS cases remain unrun. [Evidence](../../reports/AGRI-183/navigation-gestures.md#authenticated-recheck--2026-12-05). No commit/push.

- 2026-12-05 USB gesture follow-up: corrected SDK 58 tab dispatch to use the full visible tab-bar state and route-key API. Android Guest checks verified tab directions/bounds, Login/recovery/detail Back and vertical list scrolling. Full 332 tests/50 suites passed; final 31 focused navigation tests, typecheck, lint and Android/iOS exports passed. Authenticated/iOS gesture acceptance remains pending. [Evidence](../../reports/AGRI-183/navigation-gestures.md#native-execution--2026-12-05). No commit/push.

- 2026-12-05 navigation gestures: added edge Back and main-tab swipes, preserving existing auth/recovery cancellation, tab event guards and busy deletion behavior. Fresh typecheck, lint, 329 tests/49 suites and Android/iOS exports passed. Native gesture smoke remains pending USB reconnection; iOS runtime/CI unrun. [Evidence](../../reports/AGRI-183/navigation-gestures.md). No commit/push.

- 2026-12-05 map sizing: expanded the shared artwork frame and minimum viewport; tightened surrounding padding. Typecheck, 24 focused tests, scoped lint and Android export passed. Final Android screenshot shows the larger map and both complete buttons. [Evidence](../../reports/AGRI-183/introduction-alignment.md#larger-map--2026-12-05). No commit/push.

- 2026-12-05 background refinement: reduced the light overlay to 10% for a more vivid tomato photo. Typecheck, scoped lint and Android export passed; updated Android screenshot inspected. No test rerun for this visual token change. [Evidence](../../reports/AGRI-183/introduction-alignment.md#more-vivid-background--2026-12-05). No commit/push.

- 2026-12-05 floating map: added a 6 dp / 6.4-second native vertical loop shared by the map and pins; pauses for region details, background and Reduce Motion, with unmount cleanup. Fresh typecheck, lint, 300 tests/47 suites and Android export passed. Native screenshots confirmed map movement while the heading stayed fixed; video remains local. [Evidence](../../reports/AGRI-183/introduction-alignment.md#floating-map--2026-12-05). No commit/push.

- 2026-12-05 copy/motion: added a short Welcome heading, map description and photo hint with a staggered native entrance. Added scrolling for large text. Fresh typecheck, lint, 296 tests/47 suites and Android export passed; normal/200% Android screenshots inspected, font restored to 1.0. [Evidence](../../reports/AGRI-183/introduction-alignment.md#welcome-copy-and-staggered-entrance--2026-12-05). No commit/push.

- 2026-12-05 action update: replaced Account with header Login and added the Guest AI trial handoff to existing camera/library selection. Fresh typecheck, lint, 296 tests/47 suites and Android export passed; native trial entry checked without selecting an image or running inference. Existing tab Back behavior retained. [Evidence](../../reports/AGRI-183/introduction-alignment.md#login-header-and-guest-ai-trial--2026-12-05). No commit/push.

- 2026-12-05 Planta-inspired trial: added a white brand/Account header, botanical palette and green/yellow bottom actions with large-font stacking. Typecheck, lint, 18 focused tests and Android export passed; dependency check retains the offline caveat. Normal-font Android layout and Login/Back checked; 200% screenshot inspected, final bounds probe inconclusive, font restored to 1.0. [Evidence](../../reports/AGRI-183/introduction-alignment.md#planta-inspired-trial--2026-12-05). No commit/push.

- 2026-12-05 refinement: made the Welcome backdrop clearer, enlarged the map about 14%, outlined island labels and added a reduced-motion-aware native entrance with pressed feedback. Fresh typecheck, lint, 294 tests/47 suites and Android export passed; dependency check passed with the offline caveat. Final phone visual check remains unrun after USB disconnected. [Evidence](../../reports/AGRI-183/introduction-alignment.md#stronger-backdrop-and-map-entrance--2026-12-05). No commit/push.

- 2026-12-05: corrected Welcome to use the tomato photo as a full-screen background behind the canopy map. Fresh typecheck, lint, 13 focused tests and Android export passed. Phone visual verification remains unrun because ADB lists no device. [Evidence](../../reports/AGRI-183/introduction-alignment.md#full-screen-tomato-backdrop--2026-12-05). No commit/push.

- 2026-12-04: clipped the existing tomato photo to the Welcome map and added a subtle edge and shadow. Verified the updated artwork on Android. Lint, five focused tests and Android export passed. [Evidence](../../reports/AGRI-183/introduction-alignment.md#map-only-layout--2026-12-04).

- 2026-12-04: centered the mainland visually by adjusting the shared artwork and pin frame. Verified the frame on Android and passed typecheck, lint and five focused tests. [Evidence](../../reports/AGRI-183/introduction-alignment.md#map-only-layout--2026-12-04).

- 2026-12-04: removed the registration shortcut from the map header and verified login navigation. Typecheck, lint and 13 focused tests passed. [Evidence](../../reports/AGRI-183/introduction-alignment.md#map-only-layout--2026-12-04).

- 2026-12-04 map-only follow-up: removed the introductory copy, buttons in the body, crop strip and lower sections. The map fits the space below navigation. Verified that tapping a region opens details and Android Back returns to the map on the connected phone. Typecheck, lint, Android export and 291 tests across 47 suites passed. Jest evidence is in ignored `reactNative/dist/map-only-tests.json`. [Evidence](../../reports/AGRI-183/introduction-alignment.md#map-only-layout--2026-12-04).

- 2026-12-04 screenshot refinement: capsule navigation, split hero, existing web canopy map and virtualized film strip follow the supplied reference. Native normal/200% view checked; font restored to 1.0. Fresh 295 tests/47 suites, typecheck/lint and Android export passed; hero/map/Welcome branches 95.83%/90%/96%. [Evidence and limits](../../reports/AGRI-183/introduction-alignment.md#current-screenshot-reference--2026-12-04). No commit/push.

- 2026-12-04 introduction follow-up: matched the selected first web page with native hero, crop strip/map, workflow and registration handoff. Preserved local content and routing guards. Fresh 290 tests/46 suites, typecheck/lint and Android export passed; Welcome/map branches 86.95%/95%. Offline dependency caveat retained; phone/iOS/CI unrun. [Evidence](../../reports/AGRI-183/introduction-alignment.md). No commit/push.

- 2026-12-04 follow-up: all four catalog categories now use bundled data; typed supplemental JSON displays future additions without UI changes after an app update. No backend fallback. Fresh 284 tests/44 suites, typecheck/lint, snapshot parity and Android export passed; adapter/hook branches 92.04%/100%. Offline dependency check passed with Expo caveat; phone/iOS/CI not rerun. [Evidence](../../reports/AGRI-183/bundled-catalog.md#all-categories-offline--2026-12-04-follow-up). No commit/push.

- 2026-12-04: user confirmed filling lookup pages from existing web data. Added bundled content (14 plants/80 conditions), offline search/details/photos/relations; kept medicine/document APIs and backend UUID links. Fresh 277 tests/43 suites, typecheck/lint, snapshot parity and Android export passed; local adapter branches 92.3%. Online dependency validation blocked, offline check passed with caveat; device/iOS/CI not rerun. [Evidence](../../reports/AGRI-183/bundled-catalog.md). No commit/push.

- 2026-12-04: user withdrew shared-routing work because a teammate owns it. Restored that delta from the merge index and removed its untracked routing test plus the unfinished banner test; kept base-199 integration and the three AppShell destinations. [Current scope](../../reports/AGRI-183/appshell-follow-up.md#scope-withdrawal--2026-12-04). Fresh typecheck/lint and 266 tests across 41 suites passed locally. No commit/push.

- 2026-11-29 AppShell extension: user chose the same branch; merged base 199 at d7fd672 without commit, then added Notifications, Device Settings and Help using Figma Account menu primitives. Fresh full suite 266/266, HTTP notification ownership QA 5/5 and four Android scenarios passed; typecheck/lint/dependency check passed. QA data removed, font restored. [Design audit, paths, coverage and limits](../../reports/AGRI-183/appshell-follow-up.md). New UI and the base merge remain uncommitted/unpushed.

- 2026-11-29 local delivery: user authorized commit only. Fresh Jest 157/157, typecheck/lint, Expo dependency check and commitlint checks passed; scoped source/assets/tests/reports prepared for `feat(mobile): AGRI-183 implement public catalog browsing`. API/native/export limitations remain in [acceptance](../../reports/AGRI-183/acceptance.md); [commit validation](../../reports/AGRI-183/commit-validation.md) records the staged/secret checks. English PR description targets AGRI-199. No push or Jira Done action.

- 2026-11-29 requested acceptance: mapped all 27 required cases; fresh Jest 157/157, project HTTP 8 passed/2 skipped (empty medicines/documents), populated real PostgreSQL/API QA 14/14; Android/iOS exports passed. Native source URL handoff to Chrome verified. TalkBack focus observed but exact activation/speech acceptance remains partial; iOS runtime blocked without hardware. QA resources removed and device settings restored. [Acceptance and coverage](../../reports/AGRI-183/acceptance.md). No commit/push.

- 2026-11-29 detail-photo fix: constrained shared crop/disease detail photos to available width and a 220 logical-height `contain` frame. Two regression cases reproduced the missing height before the fix; full Jest 157/157, typecheck/lint passed. Android screenshot inspected; native bounds automation was inconclusive during navigation. [Evidence](../../reports/AGRI-183/catalog-photo-parity.md#detail-photo-sizing-follow-up--2026-11-29). No commit/push.

- 2026-11-29 USB launch recovery: reproduced hanging ADB, restarted SDK ADB, restored 8096/5080 and reopened Expo without clearing storage. Main Catalog and all four entries confirmed in native UI; Metro/manifest/project API HTTP 200. [Diagnostic evidence](../../reports/AGRI-183/populated-native-qa.md#subsequent-usb-launch-recovery--2026-11-29). No application-code or DB changes.

- 2026-11-29 QA follow-up: added isolated Docker/PostgreSQL fixture and populated HTTP/native helpers under `reactNative/tests/{integration,e2e}`. Fresh HTTP 14/14, Jest 155/155, typecheck and lint passed. Native 200% diagnostic and cleanup status: [current QA report](../../reports/AGRI-183/populated-native-qa.md). No commit/push.

- 2026-11-29: created `AGRI-183-mobile-catalog` from base 199 at `26aaedb` in a separate worktree; preserved the prior account branch and root checkout.
- Connected the Figma S26 categories and the user-approved four public lists (AGRI-184/186/188/190), including search, filters, paging, cancellation, fallback images and retry. Corrected tab-label clipping found at Android 200% text.
- Verification and actual results: [technical report](../../reports/AGRI-183/README.md), [execution record](../../reports/AGRI-183/verification.md).
- Remaining: detail-navigation dependencies, broader device/iOS acceptance and review. No commit or push made for this task.

## Related details follow-up — 2026-11-29

- User authorized AGRI-185/187/189/191 on this branch. Added four detail routes, real fields/missing states, public paged relationships, safe sources and restricted native document text; list-to-detail handoffs are now connected.
- Fresh verification: 142 Jest tests passed; typecheck/lint and Android/iOS exports passed; real public HTTP suite 6 passed / 2 skipped because medicine/document catalogs are empty. Android smoke covered plant/disease details and document 404.
- [Current evidence and remaining acceptance](../../reports/AGRI-183/catalog-details.md): populated medicine/documents, wider native/iOS checks and review remain open. No commit/push.

## Web photo parity — 2026-11-29

- Fixed the missing local-reference layer: added mobile derivatives of the same 14 crop and 71 supplied leaf images used by web, kept backend-image priority, and matched public crop+condition identities without generating catalog records.
- Fresh verification: 155 Jest tests passed, static checks passed; asset/hash/size audit verified 85 images and matched 58/59 current public classes. The remaining orange multi-condition class has no corresponding source photo and keeps explicit missing-image handling.
- [Photo evidence and acceptance limits](../../reports/AGRI-183/catalog-photo-parity.md). Native review for these new photos is not yet run; no commit/push.

## USB detail-loading incident — 2026-11-29

- Diagnosed the reported detail-load error: the phone became offline and lost API/Metro reverse mappings. Restored ports 5080/8096; real plant and disease detail views loaded again on Android.
- Added reconnect instructions and broadened the live integration regression to all current 10 plant / 44 disease details. Fresh HTTP suite: 8 passed / 2 explicit skips; targeted lint and diff check passed.
- [Evidence and limits](../../reports/AGRI-183/usb-detail-connectivity.md). No production behavior/DB changes, commit or push.
