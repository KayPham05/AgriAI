# AGRI-183 — AppShell destination follow-up

## Scope withdrawal — 2026-12-04

The user requested removing the later shared-routing work because a teammate owns it. Restored only that worktree delta from the existing merge index: `/home` and `/account` aliases, root/tab layout changes, SDK tab-bar rewiring, Welcome and Home notification-button wiring, and their test-fixture changes. Removed the untracked `AppShellRouting.test.tsx` and unfinished Home-banner regression test. No banner implementation had been applied. No separate routing report had been added to remove.

The base-199 merge, pushed catalog commit, and three new Notifications/Device Settings/Help screens remain intact, together with their required Account menu links, safe notification login return target, tests and this earlier AppShell evidence. Routing results from the withdrawn implementation are not current acceptance. No commit or push. Fresh post-withdrawal verification on 2026-12-04: typecheck and lint passed; full Jest passed 266 tests across 41 suites, with zero failures or skipped tests. Local result: `reactNative/dist/appshell-routing-withdrawal-results.json` (ignored). Git worktree and index whitespace checks passed. These are local checks, not GitHub Actions results.

2026-11-29. The user requested the missing AppShell interfaces and explicitly chose to continue on `AGRI-183-mobile-catalog`. Existing pushed commit `ac9dcb0` is preserved. Integrated `origin/AGRI-199-initial-mobile-app` at `d7fd672` using `git merge --no-commit --no-ff`; no conflicts, commit or push. The worktree remains in an uncommitted merge so the next authorized commit can retain the correct ancestry.

## Design audit

Read the Figma page **04 App Shell**, node `2:94`, in file `ibSKbIbZ2yHdo9HQH3Qz5S`. It contains 18 top-level frames including the handoff guide and multiple state variants, not 18 independent missing screens. Read high-fidelity design context and screenshot for **Account / User `10:1615`**. Reused the existing native tokens and ActionButton, StatePanel, ConfirmDialog and icon assets.

| Figma frame(s) | Existing implementation after base integration |
| --- | --- |
| History `10:1510`, History / User `10:1826` | `features/history/screens/HistoryScreen.tsx` |
| Account `10:1556`, Account / User `10:1615` | `features/account/AccountFeature.tsx`, `screens/AccountScreen.tsx` |
| Home `10:1702` | `features/home/screens/HomeScreen.tsx` and UserHomeScreen |
| Diagnosis `10:1754` | `features/diagnosis/screens/DiagnosisScreen.tsx` |
| ImagePreview `10:1803` | `features/diagnosis/screens/ImagePreviewScreen.tsx` |
| Catalog `10:1875` | Existing AGRI-183 catalog routes/screens |
| EditAccount `10:1960`, uploading `10:1992`, error `10:2024` | AGRI-177 AccountSettingsFeature and its profile/avatar states |
| Login returns `10:2063`, `10:2092`; 320/200% keyboard `10:2213` | Existing LoginScreen/return-target handling; full new native keyboard acceptance not claimed |
| DiagnosisResult `10:2121` | `features/diagnosis/screens/DiagnosisResultScreen.tsx` |
| PredictionDetail `10:2160` | `features/history/screens/PredictionDetailScreen.tsx` |
| KnowledgeDetail `10:2199` | Existing `features/catalog/CatalogDetail.tsx` documents |
| Handoff `10:2232` | Design guidance, not an app route |

Account's **Notifications, Settings and Help** destinations were disabled/unwired. Figma contains their menu entries but no separate detail frames. Their new screens adapt the Account/AppHeader/ListRow component language; they are not presented as exact copies of nonexistent Figma frames. Existing approved green tab styling and unrelated screen layouts are preserved.

## Changes

- Added `/notifications`, `/device-settings`, `/help`; enabled all six Account destinations for members and Settings/Help for Guest.
- Notifications uses the existing private controller contract: `GET /api/users/notifications?pageNumber=&pageSize=10`, `PUT /api/users/notifications/read`, `DELETE /api/users/notifications`. No backend endpoint or schema was invented. Real message/date/read state, server pagination, retry, busy locks, cancellation, user-owner reset and server-confirmed mutations; dismissal requires confirmation. Guest sends no private request and can return from login through the explicit `/notifications` whitelist entry. No admin route, fake inbox or invented image-to-prediction link.
- Device Settings reads actual camera/photo permissions without prompting on entry. Handles denied/blocked/limited access, requests only after an explicit user action, opens native settings, refreshes on app foreground and reports failures. Uses the image-picker already present in base 199; no new dependency was added for this follow-up.
- Help includes expandable usage guidance and the existing registration terms. Extracted the unchanged terms data to `features/auth/registrationTerms.ts`, reused by both Help and RegistrationConsent. Consent's read-to-end requirement remains separate and covered by the existing suite.
- Existing `assets/login/back.png` (753 bytes) and `assets/account/chevron.png` (746 bytes) remain non-empty and render at the existing 24 logical icon token. Chevron rotation indicates expansion; back/disclosure targets use minimum 48 logical size. No temporary Figma URL is used at runtime.

Sources: `reactNative/src/features/{notifications,support}/`, `src/app/{notifications,device-settings,help}.tsx`, AccountFeature, returnTarget and registration terms. Existing dependencies/manifests brought in by the merge belong to AGRI-177; the new screens add no packages. Base backend/account source is inherited rather than newly authored here.

## Fresh verification

- Five new unit/component files add 36 cases: request contracts, strict parsing, Guest/member routes, safe login return, retry, expired/local-clear failure, late private-response rejection, page reset after deletion, server-confirmed read/dismiss, no premature permission grant, limited/blocked access, foreground refresh/listener cleanup, Help expansion and back navigation.
- Full Jest: **266 passed / 41 suites**, 0 failed/pending, **69.338 s**, via `pnpm.ps1 test:coverage --json --outputFile=dist/appshell-results.json`. Counts include the integrated account tests; the increase from 157 is not all new tests from this follow-up.
- Final typecheck and lint exited 0. Expo dependency check: up to date, no install. Android export passed (`entry-bd5d137988c4d4978f0769a42ba2c500.hbc`, 3,009,893 bytes); iOS export passed (`entry-24f550e5b707d6111df6992a3f50c218.hbc`, 3,022,567 bytes). These exports contain the final Help disclosure icons; native runtime acceptance is a separate layer.
- Real HTTP/PostgreSQL: `tests/integration/notificationsApi.test.mjs` passed **5 tests**, 0 failed/skipped, **1238.4759 ms**. Used owned disposable fixture `agri183-catalog-qa-8443390e`, two server-registered synthetic users and 12+1 notifications. Verified 401, pages 10+2, exact owner record set, read-all isolation, dismiss-all isolation. Passwords/tokens generated in memory, not written to Git. Fixture ownership label is checked before SQL seeding. All QA containers/network and data were removed after execution; project DB/notifications were untouched.
- Physical Android: **4 bounded scenarios passed**: actual permission labels (read only), Help terms expansion, Guest/real inbox destination without mutation, Settings 200% wrapping/target bounds. Screenshots inspected under ignored `dist/appshell-native/`. Font restored **1.0 → 1.0**; no permission grant/revoke or real notification dismissal was performed. Initial native checks hit cached missing routes and lost USB mappings; restarted only worktree183 Metro, restored USB 8096/5080 and reran successfully. A later optional Help-icon screenshot confirmation stopped because Expo was not foreground; no other app was captured and it is not counted as a pass.

| New module | Branches |
| --- | --- |
| NotificationsFeature | 42/48 = 87.5% |
| NotificationsScreen | 28/30 = 93.33% |
| notificationApi | 44/48 = 91.66% |
| DeviceSettingsScreen | 38/46 = 82.6% |
| HelpScreen | 8/8 = 100% |
| SupportScreen | 2/2 = 100% |

Whole-mobile Jest branches are **2500/3478 = 71.88%**, below the 80% target; no coverage exclusions/gates changed. Different source scope after merging account and adding screens prevents treating the previous denominator as the same baseline. Node HTTP coverage is not merged into Jest.

## Remaining limits

iOS runtime/VoiceOver and full TalkBack acceptance were not run for these new screens. The inspected Notifications native screenshot shows the actual signed-in empty inbox; populated read/dismiss are established by HTTP and controlled component tests, not by mutating the user's real inbox. GitHub Actions has not run for these uncommitted changes. No new commit/push or Jira Done action was authorized.
