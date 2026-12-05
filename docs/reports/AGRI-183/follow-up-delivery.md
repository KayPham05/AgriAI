# AGRI-183 — Follow-up commit verification

2026-12-05. Branch: `AGRI-183-mobile-catalog`. PR target: `AGRI-199-initial-mobile-app`. The user requested local commits and an English PR description; no new push was requested.

## Scope

- Complete the resolved integration of mobile base `d7fd672` in a separate merge commit, preserving inherited account/backend changes and ancestry.
- Bundle the existing web catalog: 14 plants and 80 conditions. All four categories browse local content without HTTP requests. Medicine/document collections stay empty until records are added to supplemental JSON and shipped in an updated bundle.
- Add Notifications, Device Settings and Help, with Account destination links and shared registration terms. Preserve the teammate-owned standalone Home/Account route structure.
- Refine Welcome with the existing tomato background, enlarged Vietnam map, region details, Login and Guest AI trial, accessible copy and native motion with Reduce Motion/background cleanup.
- Add edge Back and five-tab swipes, including signed-in standalone Home/Account handoffs, cancellation guards and search-state preservation.

Affected paths: `reactNative/src/features/{catalog,notifications,support,onboarding,auth,account}/`, `reactNative/src/components/navigation/`, root/tab route layouts, tokens, required map asset, synchronization scripts and `reactNative/tests/`. Backend changes are inherited through the separate base merge.

## Fresh local verification

Executed again during this commit request on the final combined source, with no subsequent source changes:

| Check | Result |
| --- | --- |
| `pnpm.ps1 test` | 335 tests / 50 suites passed; 91.598 seconds |
| `pnpm.ps1 typecheck` | Passed |
| `pnpm.ps1 lint` | Passed, zero-warning policy |
| `pnpm.ps1 export:android` | Passed; ignored `reactNative/dist/commit-android-export.log` |
| `pnpm.ps1 export:ios` | Passed; ignored `reactNative/dist/commit-ios-export.log` |
| `pnpm.ps1 exec expo install --check` | Up to date, with offline validation caveat |
| `pnpm.ps1 exec node scripts/sync-catalog-content.mjs --check` | 14 plants / 80 conditions match the web snapshot |
| Commitlint | Five proposed merge/content subjects passed the installed CLI against identical repository rules |
| Gitleaks v8.24.2, changed-file review snapshot | No leaks found |
| Gitleaks v8.24.2, CI-equivalent `git --log-opts=--all` scan | No leaks found in 273 commits before the final gesture commit |
| Whitespace/conflict checks | Passed; no unresolved index entries |

Physical Android results from the preceding authorized test request are in [navigation-gestures.md](navigation-gestures.md#authenticated-recheck--2026-12-05); they were not rerun during this commit request. Earlier backend/HTTP results remain historical and were not rerun here.

## Limits

Installed packages, `.env`, credentials, raw screenshots, UI dumps, exports, QA databases and test logs are excluded. Catalog JSON and the map PNG are required runtime assets. Content commits add no dependencies or CI policy; dependency changes inherited through the base merge remain intact.

GitHub Actions has not run for these local commits. The inspected workflow has no dedicated mobile job; local results do not establish remote CI success. No deployment, push or merge into the integration branch/main was performed. iOS runtime and active OTP/deletion-request gesture scenarios remain unrun; the user declined further runtime testing.
