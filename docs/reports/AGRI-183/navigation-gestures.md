# AGRI-183 — Navigation gestures follow-up

2026-12-05, branch `AGRI-183-mobile-catalog`. The user explicitly requested both edge Back and horizontal main-tab swipes across the previously implemented mobile screens, on the current branch.

## Authenticated recheck — 2026-12-05

The user requested another physical gesture run after logging in. The initial left swipe stayed on the standalone Home screen. Inspection confirmed that `/home` and `/account` use legacy AppTabs outside the five-tab navigator, so the scene gesture integration did not cover those routes. Added a narrowly whitelisted `standaloneTabTarget` mapping and a nested tab gesture on those two root scenes: Home → Catalog and Account → History. The opposite end directions do not navigate. Existing route structure, footer callbacks, session guards and account data remain intact.

Changed source: `src/components/navigation/gesturePolicy.ts`, `SwipeNavigation.tsx` and `src/app/_layout.tsx`, all under `reactNative/`. Unit/component regressions first failed on the two missing standalone handlers and target mapping (3 failed, 28 passed). After the fix, the **full 335 tests / 50 suites passed**, along with typecheck, lint and Android/iOS exports. Expo reports dependencies up to date with the offline-validation caveat. No dependency, commit or push was added.

Fresh physical results on the same itel, using the user's existing session and no credential entry:

| Check | Result |
| --- | --- |
| Fresh launch of standalone authenticated Home; swipe left | Catalog opened |
| Full tab traversal in both directions, including first/last bounds | All 10 asserted steps passed |
| Search plants for a temporary public query, open detail, edge Back | Original search text retained |
| Clear test query, scroll list vertically | Query cleared; fixed plant header retained and visible rows changed |
| Standalone Home → Account; swipe Account right | History tab opened |
| Edge Back from History | Returned to standalone Account |
| Open Security without changing any setting; edge Back | Returned to Account |
| Edge Back from Account | Returned to authenticated Home; session retained |

Local boolean/selected-tab evidence is in ignored `reactNative/dist/navigation-gesture-{native,query,standalone,security}-recheck-20261205*.json`. The initial failed Home gesture and an exploratory standalone precondition failure remain preserved: an unqualified `/home` deep link selected the already-open tab variant. A fresh root launch and the fixed signed-in greeting were used to verify the standalone route before the accepted run. Root-layout changes also required a full Expo reload before native acceptance; the first Hot Refresh-only probe did not establish the fix.

No password, OTP, profile field, security setting or account data was modified. The temporary XML hierarchy was removed from the phone; local evidence contains only public labels and result booleans. The app was left on authenticated Home. iOS runtime, active-request cancellation/busy native states and cursor-selection/nested-horizontal arbitration remain unrun; existing automated guard tests are separate evidence.

## Native execution — 2026-12-05

After USB reconnection, physical testing on the itel P663LN (Android 13, Expo Go, 720 × 1612, density 2) found an SDK integration defect: the swipe was recognized, but the scene navigation state initially exposed only the mounted `diagnosis` route. It did not contain the other, unloaded tabs. The initial five-route unit fixture therefore did not establish actual SDK behavior.

Added `reactNative/src/components/navigation/TabGestureBar.tsx` and switched the tabs layout to its controller bridge. It uses the complete visible tab-bar state plus Expo SDK 58's `emitter` and `navigateToTab(route.key)` APIs. The same adapter now backs ordinary tab presses and swipe dispatch, including cancellation and preserved route params. The shared ShellTabBar UI and standalone route structure are unchanged. `tests/component/TabGestureBar.test.tsx` covers all five unloaded/visible targets, key-based dispatch, cancellation, state updates and cleanup. Temporary coordinate/route-only diagnostics were removed.

Fresh verification after this correction: full suite **332 tests / 50 suites passed**. After the nonbehavioral controller-ref naming cleanup, all **31 focused navigation tests** passed again; final typecheck, full lint and Android/iOS exports passed. Dependency validation reports up-to-date packages with the offline caveat.

| Physical Android check | Observed result |
| --- | --- |
| Login → left-edge Back | Returned to Welcome |
| Forgot Password → left-edge Back | Returned to Login without submitting recovery |
| Tap History, then swipe to Account | Correct target, including previously unloaded Account |
| Swipe beyond Account | Stayed on Account |
| Swipe back through History, Diagnosis, Catalog, Home | Correct adjacent target each time |
| Swipe beyond Home | Stayed on Home |
| Plant detail → left-edge Back | Returned to plant list |
| Vertical plant-list scroll | Fixed plant header remained; visible entries changed; search scrolled out with the list header, as designed |

The seven verified tab/boundary assertions are recorded locally in ignored `reactNative/dist/navigation-gesture-native-checks-verified.json`. An earlier exploratory sweep used a stale assumed starting tab and included blank selected nodes; its failed assertions are preserved separately in `navigation-gesture-native-checks.json`. The verified run explicitly asserted the History precondition and selected only labelled tabs. A first vertical-scroll probe incorrectly used the scrollable search header as its list identity; checking the fixed plant title and changed entries confirmed scrolling rather than navigation.

On this handset, starting at physical x=20 could invoke an OEM edge overlay. Starting at x=44 (22 dp) completed the application's Back gesture. One capture encountered the system notification shade; testing paused until the user confirmed the phone was reserved again, and that unrelated capture was deleted. No notification was opened or changed.

The phone was returned to Welcome. No credentials, camera permissions, account mutation or inference were used. Native OTP/server-backed security/deletion, input-selection arbitration, nested horizontal controls and iOS runtime remain outside this bounded Guest smoke check. Existing automated coverage for those flow-specific guards is not native acceptance.

## Behavior and scope

- A rightward swipe starting within the leftmost 24 dp triggers Back. Android stack scenes share this boundary; iOS uses the existing native-stack edge gesture on ordinary routes.
- Horizontal swipes in the five main tab scenes move through Home → Catalog → Diagnosis → History → Account, without wrapping at either end. The same cancellable `tabPress` event and route params used by tab taps are preserved. Tab transitions use the navigator's `shift` animation.
- Vertical, short, diagonal and multi-touch movement does not navigate. Touches are not claimed on touch-down. Tab recognition does not capture child responders; the narrow Back edge has priority. Original touch position is retained because PanResponder updates its grant coordinates after recognition.
- Login/registration/OTP and recovery use their existing Back/cancel handlers rather than globally popping the Login route. OTP cancellation returns to Login and clears the challenge through the existing action. Account settings reuse their existing Back handler. Account deletion disables its swipe while busy. Startup and active diagnosis analysis are excluded from the generic Back handler.
- Navigation availability, session guards, session/cache resets, backend contracts and existing unsaved-form behavior are unchanged. No dependency was added. This does not reorganize the separate standalone Home/Account routes into tabs.

## Affected paths

All source paths below are relative to `reactNative/`:

- `src/components/navigation/gesturePolicy.ts`: axis/distance/velocity rules, tab bounds and cancellable dispatch.
- `src/components/navigation/SwipeNavigation.tsx`: shared PanResponder view/hook and Android stack boundary.
- `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`: stack/tab integration.
- `src/features/auth/screens/{LoginScreen,ForgotPasswordScreen}.tsx`: flow-specific Back handling.
- `src/features/account/screens/{AccountSettingsScreen,AccountDeletionScreen}.tsx`: existing Back/busy handling.
- `tests/unit/navigationGestures.test.ts`, `tests/component/NavigationGestures.test.tsx`, `tests/component/LoginScreen.test.tsx`: behavior and regression coverage.

The PanResponder factory has one narrow `react-hooks/refs` suppression: RN stores these event callbacks during construction and invokes them on native input; it does not execute their ref reads during render. Callback freshness is updated in a layout effect, and gesture bookkeeping uses refs only from event handlers. The installed RN PanResponder implementation was inspected before applying this exception. Reference APIs: [PanResponder](https://reactnative.dev/docs/panresponder), [native stack](https://reactnavigation.org/docs/native-stack-navigator/), [bottom tabs](https://reactnavigation.org/docs/bottom-tab-navigator/).

## Initial implementation verification

| Check | Result |
| --- | --- |
| Portable runner `typecheck` | Passed |
| Portable runner `lint` | Passed, zero warnings |
| Portable runner `test` | Passed: 329 tests, 49 suites |
| `export:android` | Passed; local log `reactNative/dist/navigation-gestures-android-export.log` |
| `export:ios` | Passed; local log `reactNative/dist/navigation-gestures-ios-export.log` |
| `expo install --check` | Dependencies reported up to date; Expo warns offline validation is unreliable |
| Physical Android gestures | Not run at the initial handoff; superseded for the bounded Guest checks by the reconnection follow-up above |
| iOS runtime / GitHub Actions | Not run |

The initial policy red run failed six intended direction/recognition cases before implementation. A further regression first failed on absent original-touch capture, then passed with position tracking. Tests cover duplicate/cancelled releases, changed enabled/callback values during a gesture, multi-touch cancellation, protected Back exceptions, tab bounds/params/preventDefault and actual OTP-to-Login state transitions.

An earlier targeted command mistakenly named nonexistent `AccountSettingsScreen.test.tsx` and failed discovery with ENOENT. The corrected command used `AccountSettings.test.tsx`; the final full suite includes the real account, deletion and recovery suites. Interim TypeScript/lint issues were corrected before the final checks above.

## Remaining acceptance

The dated follow-ups above establish the listed Guest and read-only authenticated Android checks. Native busy save/avatar/password/2FA/deletion states, OTP, cursor selection and nested horizontal controls still require acceptance, along with iOS runtime. Public search-draft retention is verified; it does not establish every input-selection interaction. Bundles and mocked native callbacks do not establish the remaining physical behaviors.

No staging, commit, push, API change or account mutation was performed.
