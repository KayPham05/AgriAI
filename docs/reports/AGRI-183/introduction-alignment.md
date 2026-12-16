# AGRI-183 — Mobile introduction aligned with web

## Larger map — 2026-12-05

Expanded the map artwork from 96% to its full shared frame and reserved a 420 dp minimum viewport so the copy cannot squeeze it into a small area. Reduced surrounding copy/hint/action padding to retain the two complete buttons on the connected phone. Image and pins continue to share the same scaling and floating wrapper; width and aspect-ratio caps remain, with scrolling available for smaller screens.

Affected files: `reactNative/src/features/onboarding/IntroductionMap.tsx`, `screens/WelcomeScreen.tsx` and `reactNative/src/theme/tokens.ts`. Fresh sizing verification: typecheck and 24 tests across the four introduction/Welcome suites passed. Scoped lint and Android export also passed after the final spacing adjustment. Dependency check reports up-to-date packages with the offline caveat. Inspected the final itel screenshot at ignored `reactNative/dist/introduction/welcome-larger-map.png`: larger map and both complete bottom buttons are visible. Large-font/iOS/GitHub Actions were not rerun for this sizing change; earlier full-suite counts are historical. No commit/push.

## More vivid background — 2026-12-05

Reduced `theme.introduction.photoOverlay` opacity from 30% to 10% so the existing tomato photograph is more vivid. The text backings retain their opacity for readability. Fresh typecheck, scoped token lint and Android export passed; Expo dependency check reports up to date with its offline caveat. Inspected the updated Android screenshot (`reactNative/dist/introduction/welcome-stronger-backdrop.png`, ignored) and left Welcome open on the phone. Tests were not rerun for this single visual token change; the 300-test run below is historical. iOS/GitHub Actions not run. No commit/push.

## Floating map — 2026-12-05

The user requested a gentle repeating vertical motion. The map and its pins now share a native animated wrapper moving between 0 and -6 dp, with sinusoidal easing and 3.2 seconds per direction (6.4-second cycle). The loop is non-interactive, pauses while region details are open or the app is inactive, respects live Reduce Motion changes and stops on unmount. The entrance and copy timeline remain separate.

Affected files: `reactNative/src/features/onboarding/screens/useWelcomeMotion.ts`, `screens/WelcomeScreen.tsx`, `reactNative/src/theme/tokens.ts` and `reactNative/tests/component/IntroductionLayout.test.tsx`.

Fresh evidence: after correcting the test fixture for Expo's mocked AppState property, three cases failed on the absent loop before implementation. The focused suite then passed; the final full suite passed 300 tests across 47 suites. Coverage includes region pause/resume, background pause/resume, live Reduce Motion changes, unmount cleanup and disabled/unavailable motion preferences. Typecheck, lint and Android export passed; the dependency check reports up-to-date packages with the offline caveat.

The connected itel displayed Welcome without layout changes. A seven-second screen recording is local at ignored `reactNative/dist/introduction/welcome-floating-map.mp4`. Pixel-patch comparison between two native screenshots found a -4 physical-pixel map displacement while the heading stayed at 0, confirming actual on-device movement. UIAutomator could not produce an XML snapshot during the continuous animation; the check used screenshots instead. OpenCV/Pillow were unavailable, so comparison used existing .NET drawing support without adding dependencies. This is movement evidence, not an FPS benchmark. iOS and GitHub Actions were not run. No commit/push.

## Welcome copy and staggered entrance — 2026-12-05

The user requested a little copy in the empty areas with motion. Added the heading "Mỗi chiếc lá, một câu chuyện.", a map-interaction description and the photo hint "Bắt đầu với một ảnh lá rõ nét." Text uses a light backing over the photograph for contrast. The existing native-driver timeline now settles the heading, map and hint in sequence over 900 ms; it does not loop or hide content by default. Reduce Motion, preference failures/changes and unmount retain the settled state. A scroll container keeps all content and actions reachable on short screens or with large fonts.

Affected files: `reactNative/src/features/onboarding/screens/WelcomeScreen.tsx`, `screens/useWelcomeMotion.ts`, `reactNative/src/theme/tokens.ts` and `reactNative/tests/component/IntroductionLayout.test.tsx`.

Fresh verification: the updated reduced-motion and failed-preference cases first failed because the copy was absent (2 failed, 5 passed), then the full 296 tests/47 suites passed after implementation. Typecheck, lint and Android export passed. Dependency check reports up-to-date packages with the offline caveat. Android screenshots on the connected itel verified the normal-font composition and 200% text with scrolling to both actions; font scale was restored to 1.0. Local screenshots are under ignored `reactNative/dist/introduction/welcome-copy*.png`. No inference or account mutation was performed. iOS and GitHub Actions were not run. No commit/push.

## Login header and Guest AI trial — 2026-12-05

The user requested replacing the Account header shortcut with Login and replacing the lower Login action with "Dùng thử quét AI". Welcome now exposes one Login button in the header and a larger primary trial action beside Catalog. Startup explicitly maps Login to `/login` and Guest trial to the installed `/(tabs)/diagnosis` image-selection route. Existing destination guards remain; merely opening Welcome or the trial does not invoke inference or request camera/library permission.

Affected files: `reactNative/src/features/onboarding/screens/WelcomeScreen.tsx`, `reactNative/src/features/auth/screens/StartupScreen.tsx`, `reactNative/tests/component/WelcomeScreen.test.tsx` and `reactNative/tests/component/IntroductionRegistration.test.tsx`.

Fresh evidence: before implementation the two changed suites failed on the old Account shortcut and absent trial action (5 failed, 5 passed). After implementation all 296 tests across 47 suites passed; typecheck, lint and Android export passed. Dependency check reports up-to-date packages with the offline caveat. On the connected itel, the new Welcome screenshot showed Login in the header and the trial action below; tapping the trial opened the existing camera/library screen, with both actions confirmed in the native hierarchy. No image was selected and no AI inference was run. The first Android Back remained within tab navigation rather than immediately returning to Welcome; this change reuses the existing tab route and does not alter its history behavior. Expo was reopened at the root afterward. No commit/push; iOS/GitHub Actions not run.

## Planta-inspired trial — 2026-12-05

Reference: [Planta's public mobile landing page](https://getplanta.com/), inspected at 390 × 844 in a temporary browser. This trial borrows the botanical color direction, white capsule header, forest-green primary action and yellow secondary action. It retains AgriAI identity, the tomato photograph, the large Vietnam map, its pins and the existing reduced-motion entrance; it adds no marketing copy, awards or registration shortcut.

Affected paths: `reactNative/src/features/onboarding/screens/WelcomeScreen.tsx` and `reactNative/src/theme/tokens.ts`. The header groups the brand and Account shortcut; Login and Catalog move into a bottom action row. At font scales of 150% or greater the actions stack at full width; the header can wrap. Existing navigation availability guards are preserved, including disabled Catalog in the current startup host. No dependencies or global theme changes were introduced.

Fresh verification: typecheck, full lint followed by scoped lint after the final styles, 18 tests across IntroductionLayout/Introduction/IntroductionRegistration/WelcomeScreen and Android export passed. Expo dependency check reports up-to-date packages with its offline-validation caveat. Android Expo Go on the itel P663LN showed the new normal-font layout; tapping Login opened the email form and Back returned to Welcome. The 200% screenshot prompted stacked actions and wrapping; the final full-width adjustment passed typecheck/lint/export. An additional UIAutomator bounds probe found no action nodes after changing font scale and therefore did not verify final 200% bounds. Font scale was restored to 1.0 and Welcome was left open. Screenshots remain local under ignored `reactNative/dist/introduction/`. Full-suite results above/below are historical; only the four named suites were rerun for this visual trial. iOS and GitHub Actions were not run. No commit/push.

## Stronger backdrop and map entrance — 2026-12-05

Following the user's refinement, the warm photo overlay is reduced from 58% to 24%; the backdrop now sits outside the safe-area content so it fills the root screen. The artwork frame increases from 84% to 96% (about 14% larger) while retaining the viewport height cap and shared pin coordinates. Island names have a light outline for contrast over the photograph and the existing map shadow is stronger. Pins provide immediate pressed feedback.

`screens/useWelcomeMotion.ts` adds a single 600 ms native-driver entrance using opacity, a small vertical translation and scale. The map is visible by default; Reduce Motion, preference-query failure, a preference change and unmount leave it settled. No perpetual animation, dependency or routing change was added.

Fresh checks after these changes: typecheck and lint passed; all 294 tests across 47 suites passed; Android export passed (`entry-e8c8dac352b55c421a95369fd87f43ee.hbc`). The entrance regression first failed because no animation was requested, then passed after implementation. Component checks cover enabled/disabled motion, unavailable system preference, late resolution after unmount, resizing and region interactions. Expo install check reports dependencies up to date with its offline-validation caveat. The regenerated map asset was inspected locally. The initial phone screenshot showed the old washed-out background; USB disconnected before a final device screenshot, so the new native layout/motion is not visually accepted on a phone yet. iOS and GitHub Actions were not run.

## Full-screen tomato backdrop — 2026-12-05

The user corrected the earlier tomato-filled map: the existing tomato photograph now covers the Welcome screen behind the centered canopy map. A translucent warm overlay keeps navigation and island labels readable. The original canopy texture, outline, shadow, islands and region pin coordinates are preserved. No dependency or routing change was introduced.

Affected mobile paths: `src/features/onboarding/screens/WelcomeScreen.tsx`, `src/theme/tokens.ts`, `scripts/sync-introduction-map.mjs`, generated map PNG/region metadata and `tests/component/IntroductionLayout.test.tsx`.

Fresh verification: the background regression failed before implementation; after the change, 13 tests across IntroductionLayout, Introduction and WelcomeScreen passed. Typecheck, lint and Android export passed locally. The regression checks the existing tomato asset, cover mode, full-screen positioning and foreground map. ADB listed no connected device, so the corrected layout has not been visually accepted on the phone. iOS and GitHub Actions were not run. Earlier phone evidence below describes earlier layouts only.

## Map-only layout — 2026-12-04

The Welcome artwork now clips the existing `assets/catalog/crops/tomato.webp` photo to the sourced mainland outline. A dark green edge and soft shadow lift the map from the screen. The SVG generator preserves the canvas and pin coordinates and records the photo source hash. The PNG was regenerated and visually checked in Expo Go on Android. Lint, five map component tests and the Android export passed.

The user asked to center the map visually. The mainland sat left of center because the transparent image reserves space for offshore labels on the right. The artwork and its pins now share a slightly inset frame shifted right within the centered viewport. Android Expo Go showed the new artwork bounds `[126,439][704,1313]` and the Đắk Lắk pin inside that frame. Typecheck, lint and five focused tests passed.

The user also removed “Tạo tài khoản” from the map header. Startup no longer exposes a registration shortcut on this screen. The component regression checks the button is absent and login opens from the header. Typecheck, lint and 13 focused tests passed.

The user requested the map as the only body content, then explicitly included the introductory copy, action buttons and crop strip in the removal. Welcome keeps its top navigation and displays the map within the available width and height after safe-area and header layout. The map preserves its aspect ratio. Region pins open a scrollable native modal. An unavailable image provides a region-list fallback. Removed the unused hero and introduction copy modules.

Android Expo Go on the connected itel P663LN showed the current map at bounds `[16,408][704,1436]` on its 720 × 1612 display. The updated component tests cover viewport resizing, opening and closing a region and the image fallback. Typecheck, lint and Android export passed. Full-suite evidence is recorded in the task log.

## Current screenshot reference — 2026-12-04

The user reported the earlier layout was cluttered, then supplied a specific image: rounded navigation capsule, left-hand copy/actions, right-hand foliage map and a film-style crop strip. That image supersedes the interim single-column/collapsed-map arrangement. This is a scoped native refinement; no product/brand redesign, dependency change, content API or shared routing restoration.

- Header has the existing leaf mark and compact lookup/login/registration controls. The hero uses the supplied two-column composition at ordinary phone sizes; narrow windows and large text switch to one column. Secondary headings are smaller than the hero heading, and only one “Thử dự đoán” shortcut remains.
- `IntroductionHero.tsx` separates hero layout from the Welcome reading sections. Crop frames reuse the existing crop photographs, with decorative film perforations/rotation and a virtualized horizontal list. No autoplay or scroll listener drives animation.
- The foliage map uses the **same** `frontend/public/images/vietnam-canopy-texture.webp` and SVG pattern approach as `CropMapCanvas.tsx`, clipped to the existing sourced geometry. Source hashes include the texture. Native photo markers/counts reflect the actual seven-region data. A full-width disclosure exposes region controls/content without duplicating the map or squeezing articles into the artwork column.
- Local crop context, safe source handoffs, registration mode and unavailable-destination guards remain intact. No catalog or five-tab navigation change. The earlier root report and task-log records are retained below as history, not fresh evidence for this revision.

Current map PNG: **531,914 bytes**, SHA256 `9e174bd614f855810053029f2394c8282fdd3f8d95c8d2b117cb00684ccd0877`. The old plain-map fingerprint below describes the initial pass. Node generation and Python rasterization were rerun using existing tooling; no new geographic shapes, reference counts or runtime dependencies were invented.

### Verification for the reference refinement

- Reference-layout regression first failed against the collapsed-map arrangement. After implementation, the four focused introduction suites passed 16 tests. Added narrow-window and 200% font-layout cases, and corrected test cleanup to restore Dimensions inside React `act`.
- Fresh typecheck/lint passed. Full suite via `pnpm.ps1 test --coverage --collectCoverageFrom=src/features/onboarding/IntroductionHero.tsx --collectCoverageFrom=src/features/onboarding/IntroductionMap.tsx --collectCoverageFrom=src/features/onboarding/screens/WelcomeScreen.tsx --coverageDirectory=dist/introduction-reference-coverage --json --outputFile=dist/introduction-reference-final.json`: **295 tests / 47 suites passed**, zero failures/skips, Jest 99.384 s. Branches: hero **95.83%**, map **90%**, Welcome **96%**. Logs/coverage stay ignored under `dist/`.
- Android export passed (`EXPO_OFFLINE=1`): `entry-d70dd12d7ee8514f24f7325ad78f97eb.hbc`.
- **Physical Android:** itel P663LN via USB, Expo Go on Metro 8096. Inspected the current hero at normal text and 200%; ordinary text retains the two-column composition, and large text wraps navigation and stacks the hero without horizontal page clipping in the observed viewport. Android font changes restart Expo; captures waited for the actual introduction instead of accepting the splash screen. Font scale restored to its original **1.0** and verified afterward; Expo remains foreground.
- App-only local screenshots/helper: ignored `reactNative/dist/introduction/{before-layout-app.png,after-layout-normal.png,after-layout-large.png,check_layout.py}`. A transient system-shade capture was discarded and was not used as design evidence. No notification content was changed or cleared. No screenshot/raw helper is staged.
- Native review was bounded to the connected phone. No new iOS/tablet/TalkBack/dark-theme or GitHub Actions acceptance, no inference/auth integration claim, and no commit/push.

## Scope — 2026-12-04

The user explicitly selected the web's first introduction page (not “Về dự án”). Adapted `frontend/src/views/IntroPage.tsx`, `LandingPredictionSection.tsx`, `CropFilmStrip.tsx` and the sourced crop-map data to the existing native Welcome screen. Preserve the pending base-199 merge, offline catalog and other uncommitted work. No commit/push requested.

- Warm background, green “Nhìn kỹ chiếc lá. Hiểu thêm về cây.” heading, account CTA, manually scrollable crop-photo strip, representative crop map, prediction entry, the web's three workflow steps, responsible-use principles, closing CTA and footer.
- Reuse the 14 bundled crop photos; copy the web's seven representative crop-region entries and sources. The map PNG uses the existing mainland/island/reef geometry and compact offshore offsets, with native accessible region controls and an alternate region list. Image failure keeps text and region selection usable. Source links require a tap and use the existing HTTP/HTTPS sanitizer.
- “Thử dự đoán” scrolls to the prediction entry; the existing Guest diagnosis intent remains the native handoff. Registration opens the existing `/login` route with `mode=register`. The host's installed-destination checks remain: the earlier withdrawn shared Home/Account/five-tab, Welcome catalog/diagnosis and Home notification routing is not restored.
- Existing native tokens/primitives, bounded image sizes and scrollable text. No web CSS/DOM, GSAP, new dependencies, runtime map API, network content loading, fake predictions or invented model metrics. The web's embedded prediction form is adapted as the native prediction entry, rather than embedding a second upload workflow in Welcome.

Source paths: `reactNative/src/features/onboarding/{screens/WelcomeScreen.tsx,IntroductionMap.tsx,introductionContent.ts,introductionRegions.json}`, registration handoff in `features/auth/screens/StartupScreen.tsx`, `src/theme/tokens.ts`, and the introduction/Welcome component tests.

## Asset provenance

`reactNative/assets/introduction/vietnam-map.png`: 102,277 bytes; SHA256 `c17b171284c89372058897cece6479ddc5b9c18d3783697d7bc396a0b65e2e90`. Source-file hashes are retained in `introductionRegions.json`. Visually inspected the rendered geography and labels; no new geographic shapes or crop localities were invented. This is a compact reference illustration, not a density or legal-boundary map.

Maintenance, from `reactNative/` using already installed tooling (not mobile runtime dependencies):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ./pnpm.ps1 exec node scripts/sync-introduction-map.mjs
python scripts/render_introduction_map.py
```

TypeScript prepares the existing geometry/region data; local Playwright Chromium rasterizes it without network access. The SVG intermediate stays ignored under `dist/introduction/`; only the required runtime PNG/JSON and maintenance sources are delivery files.

## Verification

The three introduction-content/registration tests first failed against the old Welcome implementation. The Startup registration-handoff test also failed before that destination was installed. Focused introduction/Welcome suite then passed 14 tests across 3 suites, including image failure, region open/close, source handoff failure and no content requests. Typecheck exposed two React Native 0.88 typing/API differences (ScrollView instance refs and removed `absoluteFillObject`); both were corrected and typecheck passed. Lint passed.

Fresh final verification on 2026-12-04, from `reactNative/` using the prescribed `pnpm.ps1` runner:

| Check | Actual result |
| --- | --- |
| `typecheck`, `lint` | Passed, exit 0 |
| `test --coverage --collectCoverageFrom=src/features/onboarding/screens/WelcomeScreen.tsx --collectCoverageFrom=src/features/onboarding/IntroductionMap.tsx --coverageDirectory=dist/introduction-coverage --json --outputFile=dist/introduction-final.json` | 290 tests / 46 suites passed, no failures/skips; Jest 116.028 s. Welcome branches 86.95%; map branches 95% |
| `export:android` with `EXPO_OFFLINE=1` | Passed; Hermes `entry-faec3b1385075a38bf1ebaea7adec859.hbc` |
| `exec expo install --check` with `EXPO_OFFLINE=1` | Exit 0, dependencies up to date; Expo warns offline validation is less reliable. No fresh online dependency verification claimed |
| Asset generation and inspection | Node generator and renamed Python renderer both executed successfully; local PNG visually inspected |
| Git whitespace/conflict checks | Worktree/index checks passed, no unmerged conflict paths. No app-route, shared tab-bar or new dependency delta for this work |

Raw logs/results/export stay ignored in `reactNative/dist/`. ADB lists no device: no fresh physical Android/font-scaling/TalkBack acceptance. iOS runtime/export and GitHub Actions were not run. Earlier acceptance reports remain historical evidence for their own scopes. No commit/push.
