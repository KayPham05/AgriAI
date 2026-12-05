# AGRI-183 — Mobile catalog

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
