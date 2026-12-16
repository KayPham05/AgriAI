# AGRI-183 — Mobile flow follow-up

2026-12-05. The user requested the follow-up items identified in the mobile review, including offline bookmarks.

- Guests can open the existing Catalog tab directly from Welcome. Catalog filter selections identify the crop beside each condition and can be cleared together without clearing the search term.
- A diagnosis result can open a local condition by an exact crop and condition match or an existing supported classifier label. Explicit conflicts with a known crop or exact catalog match suppress the shortcut. The action pushes a detail route so Back returns to the same result.
- Users can save and remove up to 25 public crop and condition IDs on the current device. The saved list reopens local details and updates when it regains focus. Concurrent writes are serialized.
- The offline bundle includes original summaries about [tomato early blight](https://ipm.ucanr.edu/agriculture/tomato/early-blight/), [bacterial spot](https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/bacterial-spot-of-tomato-and-pepper) and [reading pesticide labels](https://www.epa.gov/safepestcontrol/why-read-labels). The medicine list opens the [official Vietnamese lookup guidance](https://sansangxuatkhau.ppd.gov.vn/hoi-dap/lam-the-nao-toi-co-the-tim-duoc-danh-muc-thuoc-bao-ve-thuc-vat-duoc-phep-su-dung-tai-viet-nam.html). Product records remain pending approved data and product labels.
- Help explains the app's current data flows and provides a feedback template. `EXPO_PUBLIC_SUPPORT_EMAIL` directs feedback to an approved public inbox when configured. With no configured address, the device share sheet lets the user select a destination. The in-app explanation is intended for review before public release.

Source: `reactNative/src/app/{catalog/saved,diagnosis/result,(tabs)/catalog}.tsx`, `src/features/{auth/screens/StartupScreen,catalog,diagnosis/screens/DiagnosisResultScreen,support/HelpScreen}` and `reactNative/.env.example`. Tests cover the Welcome route, filter reset, mapped diagnosis content, sourced document relationships, bookmark persistence, concurrent writes and opening a saved entry.

Fresh local verification passed: 353 Jest tests across 52 suites (73.868 seconds), typecheck, lint, Android export, iOS export and Git whitespace checks. Logs are under ignored `reactNative/dist/mobile-readiness-*`. ADB had no attached handset during this follow-up. Physical layout, TalkBack and iOS runtime remain unverified for this change.

## Offline Android follow-up — 2026-12-05

The connected itel P663LN ran Expo Go over USB with an isolated Metro instance on port 8098. The instance disabled `.env` loading and provided no API origin. Verified four catalog entries, crop page round trip, crop filter apply/clear, scientific-name search, offline bookmark save/reopen/remove, combined condition filters, bundled guide with source link, medicine lookup entry, and Help privacy/feedback entry. The test removed its temporary bookmark and XML. The initial search automation tapped the label and timed out. Tapping the native text input on a freshly opened crop list passed. Result markers are in ignored `reactNative/dist/mobile-offline-native/results.json`. No database or live account flows were used. External source launch, feedback delivery, screen-reader operation and iOS runtime were outside this run.

## Mobile 404

`reactNative/src/app/+not-found.tsx` handles unmatched links with the branded `NotFoundScreen`. The primary action opens the existing startup route. The secondary action returns to the previous screen when available and opens the public catalog on a cold deep link. The screen uses safe-area insets, scrollable content and scalable text.

Fresh verification passed 356 Jest cases across 53 suites, including three router cases, plus typecheck, lint and the Git whitespace check. On the itel P663LN, a cold deep link showed the 404 and its two actions. Catalog opened successfully. Home reached the existing startup retry screen with the API disabled, so the handset did not confirm the eventual Welcome destination. Offline Expo dependency validation reported dependencies up to date with its offline reliability warning. The online check was blocked by network access. Android screenshot: ignored `reactNative/dist/not-found-android.png`. iOS runtime and TalkBack were not run. No database access.

## Startup welcome screen — 2026-12-06

`reactNative/src/features/auth/screens/StartupStatus.tsx` presents the AgriAI leaf and welcome heading while startup checks the saved session. The indeterminate indicator exposes the busy state to assistive technology and respects Reduce Motion. The view follows the existing session state without adding a delay, and the error and retry states retain their existing behavior. The screen uses existing assets and the native theme.

`StartupStatus.test.tsx` verifies the branded loading heading, a busy progress indicator, and retry behavior. The new test failed against the previous screen and passed after implementation. After reconnecting the worktree drive, the full Jest suite passed 357 cases across 53 suites. Typecheck, lint, Android and iOS exports, and the Git whitespace check passed. The offline Expo dependency check reported dependencies up to date with an offline reliability warning. No Android device was attached to ADB, and runtime on a physical device was not verified. This run used no live API or database.

## Startup visibility and login confirmation — 2026-12-06

The root startup welcome remains visible for at least 750 ms alongside the existing session check. A successful login, including after OTP verification, reuses the branded screen to show a confirmation for four seconds before continuing to the validated return destination. The timer is cleared if the login route unmounts. The app was reloaded on the itel Android device over USB and Metro bundled the updated entry. The four-second transition and OTP gate were verified with controlled responses in `LoginAccountReturn.test.tsx` and `AuthSessionFlow.test.tsx`. A real-device login or OTP submission was not performed.

Fresh checks passed 359 Jest cases across 53 suites, typecheck, lint and the Git whitespace check.

## Personalized session confirmations — 2026-12-06

The startup, sign-in and sign-out screens share a ring that rotates around the AgriAI mark and stays still when Reduce Motion is enabled. Sign-in greets the verified user's name and retains the four-second transition. On sign-out, the guest transition and private route reset occur immediately after local session cleanup. A four-second farewell overlays the existing guest Account destination and distinguishes confirmed server logout from local logout.

The router tests cover the named sign-in greeting, the four-second farewell for confirmed and unconfirmed server logout, local token removal and Back navigation after dismissal. Fresh checks passed 360 Jest cases across 53 suites, typecheck, lint, Android and iOS bundle exports, and the Git whitespace check. The offline dependency check reported dependencies up to date with its reliability warning. Runtime sign-in and sign-out were not performed on the connected phone.

## Remembered login and catalog access — 2026-12-06

The login form offers an unchecked **Lưu đăng nhập** option. Password and OTP sign-in use SecureStore for remembered sessions and hold an unremembered token in JavaScript memory. Both modes reuse the same token reader and sign-out cleanup. Registration keeps its existing automatic sign-in behavior. No passwords or database records are added by this change.

The catalog tab and its nested list, detail and saved routes mount content only for authenticated users. Login keeps a validated catalog return target, including the requested detail ID. The guest Account screen retains login, registration and the deletion receipt check. The account menu is available after authentication. The welcome trial remains accessible to guests.

The real-router component test opens a plant detail as a guest, signs in with controlled responses, and verifies that the requested record appears. Login tests cover persisted session restoration and the memory-only OTP session. On the connected itel Android device, a deep-linked record and Account both displayed their guest gates. The remember-login checkbox was visible and toggled on and off. The device was left on the login form. No real account credentials were submitted. Android and iOS exports passed. The offline Expo dependency check reported dependencies up to date with its reliability warning.

Fresh verification passed 361 Jest cases across 53 suites, typecheck, lint and the Git whitespace check. The first full run identified two tests that still expected Settings and Help in the guest account menu. Those tests now verify the new guest restriction and preserve callback coverage for signed-in users.

## Login options row — 2026-12-06

`reactNative/src/features/auth/screens/LoginScreen.tsx` places the remember-login checkbox and password recovery link in a wrapping row. The controls keep separate touch targets. On the USB-connected itel Android device after reloading, UIAutomator measured identical vertical bounds and separate horizontal bounds for both controls. Larger font sizes were not checked on the handset. Fresh verification passed 32 scoped Jest cases, typecheck, lint, the Android export and Git whitespace checks. The Expo dependency check ran offline.

## Dedicated AI trial screen — 2026-12-06

Welcome now opens `/diagnosis/trial`, a standalone screen with a leaf example, a back button and camera and library actions. The trial screen shares image selection, validation, preview and analysis with the existing diagnosis flow. The selected image keeps its entry route in the in-memory draft. Starting a new diagnosis from a trial result unwinds to the trial screen. The main diagnosis tab retains its existing behavior.

The router test verified Welcome → Trial → Preview with a controlled picker response, the repeat-scan action on the result screen, and Back to Welcome. On the itel Android device, the standalone trial screen displayed the expected heading, camera, library and Back controls. No photo was captured, uploaded or analyzed during the device check.

The full Jest run passed 362 cases across 54 suites. A subsequent 13-case focused run passed after the lint correction. Typecheck, lint, the Android export and Git whitespace checks passed. The dependency check ran offline with its reliability warning.

## Trial camera frame — 2026-12-06

The trial variant in `DiagnosisScreen.tsx` replaces the example photo and text capture button with a tappable frame. The control keeps an accessible camera label and the existing camera action. UIAutomator verified the frame above the library button on the itel Android device. Eight scoped Jest cases passed, including the frame's camera action with a controlled callback. Typecheck, lint and Git whitespace checks passed. The dependency check ran offline. No photo was captured during the device check.

## Live trial camera — 2026-12-06

The trial frame opens `/diagnosis/trial-camera`. Expo Camera supplies the live rear-camera preview. The screen adds a leaf guide, scan line that respects Reduce Motion, and a manual shutter. After a photo is captured, the camera screen is replaced by the existing image preview. Returning from preview leads to the trial entry. The camera screen checks permission before mounting the preview, handles startup and capture errors, and releases the preview on navigation away or when the app backgrounds.

After the E: drive returned, the fixed camera suites passed 8 Jest cases, including permission, camera readiness, captured-image handoff, and trial navigation. Typecheck, lint, Android and iOS bundle exports, and the Git whitespace check passed. The offline Expo dependency check passed with its usual reliability warning. The frozen installer recognized the lockfile but was interrupted during dependency setup. Local verification reused the existing dependency junction and added the four locked packages after checking their registry integrity hashes. Metro is running on port 8096. ADB did not list the handset, so live preview and physical capture remain unverified.

## Trial scanner interface — 2026-12-06

`TrialCameraScreen.tsx` places rounded framing brackets and a fixed reticle over the full-screen rear-camera preview. A guidance card explains how to frame the leaf. The fixed bottom controls open the system gallery, take a photo or toggle the torch. Both photo sources continue to the trial preview. The camera heading and controls use safe-area spacing, and the guidance can scroll when space is limited.

Ten focused Jest cases passed across the camera, trial navigation and diagnosis screen suites. They include JPEG handoff, gallery selection and camera torch state. Typecheck, lint, Android and iOS bundle exports, and whitespace checks passed. On the USB-connected itel Android handset, UIAutomator confirmed the guide and full touch bounds of all three controls. Expo Go had an active rear-camera client, and tapping the torch control changed its state on and back off. Physical capture, image analysis, and iOS runtime were not run.

## Diagnosis photo quality — 2026-12-06

The shared mobile diagnosis preview checks JPEG and PNG photos from the camera and gallery before upload. It rejects files below 480 px on their short edge and checks the aiming area for dark exposure, glare and missing detail. The device inspects a temporary JPEG sample, removes it from cache and retains the original image for analysis. The trial scanner explains how to fill the frame and center the affected area. A separate confirmation at preview requires the user to verify the leaf framing and the affected area. The image-quality rules do not locate the leaf or measure physical distance.

Approval is tied to the current draft and resets when a new image is selected. The analyzing route redirects unapproved drafts to preview before calling the prediction service. Local verification passed 380 Jest cases across 56 suites, typecheck, lint and the Android and iOS bundle exports. The full test rerun passed after two navigation cases timed out while both exports ran in parallel. The offline Expo dependency check reported dependencies up to date with its reliability warning.

In Expo Go on the USB-connected itel Android handset, three synthetic JPEGs went through the system picker and actual local image decoding. The dark and blurred fixtures kept Analyze disabled with distinct error messages. The detailed fixture enabled Analyze only after the framing checkbox was checked. Physical capture, iOS runtime and real prediction requests were not exercised in this check.

## Welcome map layout — 2026-12-06

`WelcomeScreen.tsx` follows the supplied Welcome reference with a warm canvas, tomato feature card, four region filters, a centered map, a regional summary and a persistent action panel. It reuses the Vietnam map, the crop images and the existing region records. The featured pins represent Đông Bắc, Lâm Đồng and the Mekong Delta. The details panel still provides all bundled regions and sources.

Welcome opens the existing device settings, sign-in and dedicated AI trial routes. Tra cứu keeps its return destination through sign-in. On the USB-connected itel Android handset, the normal-text layout displayed the complete regional summary and both bottom actions. The Miền Tây filter and summary opened the Mekong Delta details. The settings and AI trial routes opened from Welcome. The checks did not change device permissions or submit a photo.

The full Jest suite passed 382 cases across 56 suites. After the final spacing and icon adjustments, 16 focused cases, typecheck, lint, Android and iOS bundle exports, and whitespace checks passed. The Expo dependency check passed offline with its reliability warning. Larger text and iOS runtime were not tested on hardware.

## Welcome regional map zoom — 2026-12-07

Selecting Đông Bắc, Lâm Đồng or Miền Tây scales the existing map 2.2× and centers the source coordinate of the selected pin. The pin keeps its touch size. Tất cả restores the overview, and Reduce Motion applies the same framing immediately. The map keeps its bounds when zoomed and still opens the selected regional details.

On the USB-connected itel Android device, the three regional pins settled near the center of the map and the zoomed Miền Tây pin opened its details. The component suite verifies the overview reset and Reduce Motion behavior.

## Framed camera for diagnosis — 2026-12-07

The trial and standard diagnosis entries use the same in-app scanner. The live camera sits inside a centered, rounded square surrounded by the AgriAI interface. A soft mint sweep is visible inside the viewfinder while the camera is ready, stops while capturing, and respects the system Reduce Motion setting. The standard and trial entry identities are preserved on capture and retake.

The Phân tích button captures an image and opens the existing quality check and framing confirmation before upload. Gallery selection, torch, permissions and capture errors remain available. The updated camera was not tested on physical hardware because ADB listed no device.

The full mobile Jest run passed 385 cases across 56 suites. It covered the capture frame, the standard scanner route, Reduce Motion and the Welcome map zoom. Typecheck, lint and whitespace checks passed. The Expo dependency check passed offline with its reliability warning. After drive E: disconnected during the first export, a combined offline export passed for Android and iOS.

## Diagnosis preview Back — 2026-12-07

Opening the scanner directly in Expo Go left a single history entry. Capturing replaced that entry with the preview, and the preview Back button dispatched an unhandled `GO_BACK` action on Android. Preview now dismisses to the trial or standard image chooser. Expo Router replaces the current route with the chooser when it is absent from the stack. The router regression cases exercise both entries with no prior history.

The three focused Jest suites passed 21 cases. Typecheck, lint on the touched code and whitespace checks passed. The Expo dependency check passed offline with its reliability warning. After reloading Expo Go on the itel handset, Back from a directly opened empty preview reached the standard chooser. The handset was returned to the trial chooser. No test photo was captured or uploaded during the verification.

## In-place camera analysis — 2026-12-07

The shared camera route now keeps the scan visible after capture. The photo transitions to a thumbnail beside the analysis status. Camera capture runs the existing format and image-quality checks before submitting. A photo selected from the scanner gallery requires confirmation of its framing before submission. Three dots animate only while the API request is pending. The existing result view opens in a bottom sheet on success and preserves its profile, save, and catalog actions. Motion honors the system Reduce Motion setting.

The full mobile Jest run passed 389 cases across 56 suites. Router tests verified pending and completed API states on the same screen, and verified that rejected photos do not reach the prediction API. Typecheck, lint on the touched files, and Android and iOS bundle exports passed. The offline Expo dependency check passed with its reliability warning. The itel handset opened the scanner and activated the rear camera. The Android picker did not identify the imported QA fixture reliably. No photo was uploaded to the project API. Prediction outcomes in the router tests were controlled fixtures.

## Reference-video trial scan — 2026-12-07

The attached reference shows the captured image centered during analysis (4.5–5.8 s), followed by the result sliding up from the bottom (6.4–7.1 s). The trial route uses that sequence in `CameraDiagnosisFlow.tsx`. The preview contains the whole photo, the sweep makes one pass, and the dots continue only while the request is pending. The taller sheet displays the same photo in the existing result view. Reduce Motion presents static states. Gallery framing confirmation and local photo-quality checks still gate submission.

The full Jest run passed 390 tests across 56 suites. `DiagnosisTrialNavigation.test.tsx` exercises the centered preview, both motion settings, the bottom sheet and original image, and the rejection of dark photos. The new cases reproduced the missing centered preview before implementation. Tests use controlled prediction responses. The project database received no test traffic.

Typecheck, lint, Android and iOS bundle exports, and whitespace checks passed. Expo dependency validation passed offline with its reliability warning. ADB listed no Android device for physical verification of the updated sequence. iOS runtime verification remains unrun.

### Longer trial scan

`CameraDiagnosisFlow.tsx` uses the three-second captured-photo sweep from `theme/tokens.ts` as the earliest time to show a successful result in trial mode. The request starts immediately. If the response arrives after the sweep, the sheet opens as soon as it arrives. Errors are reported as they arrive, and the wait cancels on Back or unmount. Reduce Motion skips the visual wait.

All 391 Jest tests passed across 56 suites. `DiagnosisTrialNavigation.test.tsx` uses a controlled clock and responses to verify the boundary, an API response after the sweep, and Reduce Motion.

Typecheck, lint on the changed files, whitespace checks, and the Android bundle export passed. Expo dependency validation passed offline with its reliability warning. The handset remained connected to Metro. Timing was checked with the controlled test clock.

### Trial result reveal

The second reference video shows a short photo preview followed by the predicted condition, leaf symptoms, confidence, and footer actions. After the existing in-place sheet opens, `DiagnosisResultScreen.tsx` reveals those groups in order over 880 ms, using the actual photo and result. Reduce Motion shows all groups immediately. Symptoms appear when provided, and the shared `ResultConfidence` retains confidence formatting, warnings and the disclaimer. Guest save eligibility still controls the login action. The actions stay in the scroll content on short screens or when large text needs more room.

All 391 Jest tests passed across 56 suites. The router cases verify the original image, reported symptoms and confidence, the motion configuration and the return to the scanner. Typecheck, lint on the changed files, whitespace checks, and Android bundle export passed. The physical reveal was not exercised with a new upload.

### Inline photo transition

The trial result now renders on the same camera route. The photo starts from the measured position and size of the analysis preview, then moves up to a smaller frame over 420 ms. The result appears below the photo, followed by the actions. Reduce Motion renders the final layout immediately. The standard scanner keeps its existing result sheet.

All 391 Jest cases passed across 56 suites. The router regression verifies inline results, the original image and returning to the scanner. Typecheck, lint on the changed files, whitespace checks and Android bundle export passed. The phone remained connected to Metro. No new image was submitted to verify the movement on hardware.

### Catalog home layout

`CatalogScreen.tsx` follows the supplied reference with the tomato feature, crop shortcuts, two category tiles, a medicine row and the settings and saved-items controls. The crop count comes from the bundled catalog. The medicine row shows its availability from that same source. The home search uses the existing accent-insensitive local index for plants and conditions and opens the matching detail. The authenticated route refreshes the device bookmark count on focus using the same availability check as the saved list.

The Android handset displayed the signed-in catalog home with the featured photo, category tiles, medicine availability and the actual saved count. The recorded view used the handset's regular text layout. The stacked large-text variant was not checked on hardware in this pass.

All 394 Jest cases passed across 56 suites. Coverage includes guest access, the four category destinations, local search, crop shortcuts, bookmark counts, settings and the medicine label when bundled records are available. Typecheck, scoped lint, whitespace checks and the Android bundle export passed. Expo dependency validation passed offline with its reliability warning.

The catalog header now starts with the left-aligned title after removing the leaf logo. All 13 focused screen and navigation tests passed, along with typecheck, scoped lint and the offline Expo dependency check. The Android view confirmed the heading aligned with the content gutter.

Removed the Settings shortcut from the catalog header. All 13 focused screen and navigation tests passed, along with typecheck and scoped lint. The navigation regression verifies the shortcut is absent.

### Account layout

`AccountScreen.tsx` uses the supplied account layout with an editable profile card, three count shortcuts, two menu groups and a separate sign-out action. The title is the only header element, and the account menu omits Settings. The existing destinations, read-only email, avatar fallback and Guest access behavior still apply.

`loadAccountOverview.ts` uses the authenticated history total and profile collection, together with available bookmarks stored on the device. The notification badge shows the unread count when the full notification list fits on one page. For longer lists, an unread item on the first page produces a general unread badge. These requests are read-only.

All 398 Jest cases passed across 57 suites. Typecheck, scoped lint, whitespace checks and Android bundle export passed. Expo dependency validation passed offline with its reliability warning. The signed-in Android view showed the menu and numeric values for all three shortcuts with the Settings entry removed. The large-text layout was not exercised on hardware in this pass.

## Local delivery — 2026-12-07

The final mobile worktree passed all 398 Jest tests across 57 suites, TypeScript checking, the full mobile ESLint command and Android and iOS bundle exports. Expo dependency validation passed offline with its reliability warning. Commitlint accepted the proposed Conventional Commit subjects, and the repository's commitlint history test passed. Gitleaks v8.24.2 found no leaks in the reviewed 95-file staged patch.

Android verification covers the screens and paths recorded above. The final trial photo transition and iOS runtime remain unverified on hardware. GitHub Actions has not run against these local commits.

The merge simulation against remote mobile base `be029a0` found conflicts in the mobile lockfile, root layout, and Account, Catalog and Diagnosis screens. The app checks above ran on the local branch before integrating that base.

## Mobile base integration — 2026-12-08

Resolved the five conflicts with `be029a0` in an isolated worktree. The root layout retains the Gluestack and UniWind setup and nests the AGRI-183 session farewell inside its existing session provider. The new base supplies the tab dock and notification popover. The Account, Catalog and Diagnosis entry screens retain their AGRI-183 layouts and navigation. The lockfile keeps the base versions and adds the already-pinned camera and image-validation dependencies with the shared Expo peer snapshot.

A clean frozen install passed on Linux with pnpm 10.34.5. All 404 Jest tests across 58 suites passed, together with typecheck, full mobile lint, Android and iOS bundle exports, and the PR diff whitespace and secret checks. Expo dependency validation ran offline. Android and iOS device runtime and remote GitHub Actions were not run for this merge.
