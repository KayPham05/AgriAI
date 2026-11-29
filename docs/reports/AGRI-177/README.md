# AGRI-177 - Mobile Account

Current checkpoint — 2026-11-29: related account deletion is implemented and passed isolated API/R2 and Android OTP deletion QA. Full checks: 307 API and 108 Jest cases passed; later targeted backend additions also passed. See [final evidence, coverage and activation limits](../AGRI-182/account-deletion-implementation.md). Earlier statuses below are historical. Local commits were requested on 2026-11-29; push and project-DB activation were not requested.

## USB launch recovery — 2026-11-28, 18:43 Asia/Bangkok

User reported no interface after Expo stopped printing at startup. Fresh probes found no listeners at Metro 8093 or API 5080, although the phone was authorized and USB reverse rules existed. Docker Desktop was stopped. A separate Metro at 8094 with process-only `EXPO_OFFLINE=1` and `EXPO_PUBLIC_API_URL=http://127.0.0.1:5080` started successfully; `/status` returned 200 and `packager-status:running`, and Android bundled successfully. Opening its USB URL rendered the native email OTP screen, confirmed by a fresh physical-device screenshot. No OTP was entered or requested by this diagnostic.

Started the existing installed Docker Desktop. Existing project PostgreSQL/backend containers resumed healthy; fresh `/api/health` at 5080 returned 200. No migration, volume reset, library change, commit or push. Current preview port is **8094**; reverse both 8094 and 5080 for USB. This verifies launch and service availability, not account-settings acceptance or completion of AGRI-182. Earlier test runs below remain historical.

Latest build checkpoint: Android and iOS Hermes production exports both passed again after the focus-return fix and deletion-preview addition. Latest test checkpoint: 76 Node unit cases and 85 Jest cases (14 suites), with the separate live integration evidence and acceptance limits recorded below. No staging, commit, push or merge.

Status: scoped implementation ready for review; platform/storage acceptance limits remain below. Branch: `AGRI-177-mobile-account`. Initial scope comes from the user-supplied AGRI-177 Jira screenshot (Tabs/Account, S20), supplied on 2026-11-28. The user subsequently explicitly authorized related account tasks AGRI-178–182 on this branch; the original evidence below is historical, and the extension is recorded at the end.

## Requirements and evidence map

| Requirement | Source/contract | Verification |
| --- | --- | --- |
| S20-T1: Guest never requests profile | Jira screenshot; GET /api/users/profile is authenticated | PASS: component and Node request assertions; Guest screen exercised on physical Android |
| S20-T2: logout 204 clears secret/private state and resets navigation; Back cannot restore it | Jira screenshot; POST /api/auth/logout -> 204 | PASS: adapter/provider, actual protected router (no private content or Back destination), real HTTP/DB revocation; physical User run Not run |
| S20-T3: no admin screen/menu even for Admin response | Jira screenshot; UserProfileDto.role | PASS: adapter/component and real Admin fixture; no admin route or menu |
| Private avatar with Bearer and initials fallback | UsersController avatar endpoint | Scoped same-origin adapter; JPEG/PNG data stays in component memory, no file or persistent avatar cache; tests cover denied URLs and failures |
| Read-only email | PUT profile accepts fullName only | Text-only account email, no profile mutation in this task |
| Avatar/name/email, six account entries, logout; Guest login/register | Figma and Jira | Native screen and typed destination handoff; later domain screens remain unavailable until connected |
| Timeout/error/retry, cancellation and user isolation | Shared mobile/session rules | Unit/component tests, including late response from a previous user |

## Design and implementation

Inspected high-fidelity Figma [Account / Sổ tay vườn nhà](https://www.figma.com/design/ibSKbIbZ2yHdo9HQH3Qz5S?node-id=32-170) and [Guest Account](https://www.figma.com/design/ibSKbIbZ2yHdo9HQH3Qz5S?node-id=10-1556), with screenshots. Reused native ActionButton, theme, safe area and existing auth flow. Seven original Figma icon exports are stored in reactNative/assets/account; no expiring asset URLs appear in runtime source. New account/tab dimensions and accent remain in the token layer.

Source: reactNative/src/features/account/{accountApi.ts,AccountFeature.tsx,screens/AccountScreen.tsx}; src/app/account.tsx is a route-only entry. Auth/session, login-return whitelist, Welcome/Home entry points and AppTabs connect the feature. GET profile and avatar are read-only, credentialed, no-store requests; image URLs must be same-origin avatar paths, and data URIs remain private view state. Logout attempts server revocation before deleting SecureStore and switching to Guest; failed/offline revocation is disclosed, while a local storage failure is not reported as successful logout.

Created from fetched origin/AGRI-199-initial-mobile-app at 7beb3c3 and fast-forwarded to existing dependency c290f7b without a new commit. Root AGRI-159 dirty work is preserved. A separate VS Code window was opened for this worktree. Ignored dependency/tool junctions reuse AGRI-164's unchanged install; no packages were added or upgraded.

## Verification record

- Initial adapter and route tests failed because their modules did not yet exist. Ten adapter tests subsequently passed (89.57% branches at that run).
- A user-switch test then caught a real late avatar dispatch after cancellation (four requests instead of three). The transport now checks cancellation immediately before every dispatch; targeted account/login/Welcome tests passed after correction.
- The initial real-router test exposed an untransformed standard-navigation ESM dependency. Jest now transforms that specific existing package; verification continues.
- The first isolated live profile/logout case passed. The initial Admin fixture used incorrect PascalCase SQL names; corrected against UserConfiguration's users/role/id mapping. Project database was never used for fixture writes.
- The actual router then exposed a redundant POP_TO_TOP command racing protected-history removal. A console-error assertion reproduced it. Removed imperative dismissal and retained Stack.Protected history removal plus account replacement. The final router test passes without navigation warnings; a stale mock assertion was corrected to check that failed logout never replaces the route.
- Only logout 204 confirms server revocation. An initially permissive 401 expectation was changed; the test failed before the adapter was corrected.

## Final execution evidence — 2026-11-28

| Check | Actual result |
| --- | --- |
| `pnpm.ps1 typecheck` / `lint` | PASS, zero TypeScript errors / lint warnings |
| `pnpm.ps1 exec expo install --check` | PASS, dependencies up to date; no dependency/lockfile change |
| `pnpm.ps1 exec node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test --experimental-test-coverage tests/unit/*.test.mjs` | 68 passed, zero failed/skipped; accountApi 100% lines / 88.70% branches |
| `pnpm.ps1 test:coverage` | 59 passed across 11 suites, zero failed/skipped; AccountFeature 83.33% branches, AccountScreen 87.75%, AppTabs 100%. Whole Jest suite: 72.89% branches / 85.30% lines; it includes inherited auth modules and does not merge Node unit coverage |
| `python tests/integration/run_password_recovery.py account`, three fresh processes/resources | Each run: 2 passed, zero failed/skipped. Actual API/PostgreSQL profile, private-avatar authorization/missing key, logout revocation and Admin fixture; owned resources cleaned up |
| `python tests/integration/run_password_recovery.py` | 1 passed; recovery/email/code/password/session-revocation regression after shared fixture selection change |
| Android / iOS Hermes production exports | PASS for both platforms, including fresh exports after the final transparent icon correction |
| Physical itel P663LN, USB / Expo Go, task Metro 8093 | Guest Account rendered; Login/Register opened correct forms and Back returned to Account; original and 2.0 font scale checked, auth actions reachable by scrolling, no horizontal overflow. Original font scale 1.0 restored |

Physical inspection caught opaque squares in the initial PNG exports. Read-only Figma SVG exports preserved the original paths and colors; local browser rasterization produced seven transparent native PNGs without adding a package or modifying Figma. Source node IDs: home 32:38, catalog 32:42, history 32:51, account 32:55, camera 32:59, guest-user 4:163, chevron 4:199. Corrected icons were visually checked on the phone. Generated scripts, screenshots, bundles and dependency/tool junctions stay ignored.

## Remaining acceptance and handoff

- iOS runtime: Not run (bundle export is not runtime acceptance).
- Authenticated physical-device profile/avatar/logout: Not run; automated consumer/router and live isolated API/DB cases passed. No real project user password or database row was changed for this task.
- Successful private-avatar retrieval from real external storage remains Blocked by the existing storage acceptance gap. Consumer success is tested with controlled JPEG/PNG responses; real missing-key/authorization behavior was exercised. Do not substitute that for storage integration acceptance.
- Six domain rows are present with typed destination callbacks and disabled unavailable-state hints. AGRI-178 editing and later security/domain routes remain separate tasks, as permitted by the Jira parallel-domain dependency boundary.
- No GitHub Actions run is claimed. The existing workflow has no mobile job. No commit, push or merge was performed. Developer handoff: [reactNative/docs/agri177-account.md](../../../reactNative/docs/agri177-account.md).

## User-authorized account extension — 2026-11-28

Personal information and Security are now connected to protected settings sections for AGRI-178–181. Other domain entries remain unavailable. Added independent name/avatar actions, session-name synchronization, actual 2FA status and purpose-scoped setup/resend/verify, and password change with local cleanup plus Login handoff. AGRI-182 stays unavailable without its missing backend contract. This supersedes the earlier note that editing/security entries were disabled.

Fresh combined verification: 76 Node unit cases and 79 Jest component/router cases passed; typecheck, lint, Expo dependency compatibility and Android/iOS Hermes exports passed. AccountSettingsFeature 80.76% branch coverage; AccountSettingsScreen 82.38%. Three fresh settings API/PostgreSQL/SMTP runs passed 3 cases each; existing Account (2 cases) and recovery (1 case) integrations passed again. Full details and observed failures are in [AGRI-178](../AGRI-178/README.md), with task-specific scope in AGRI-179–182.

The task now has an independent dependency directory, with SDK-compatible image-picker and direct file-system packages recorded in package.json/lockfile. No installed modules or generated artifacts are staged. Project API port 5080 is healthy; task Metro runs at 8093. Physical settings/picker verification is Blocked because ADB currently lists no device; earlier Guest device evidence is not reused as acceptance for new screens. iOS runtime and successful external-storage avatar acceptance remain outstanding. No commit/push/merge or GitHub Actions success is claimed.

Late return-navigation regression: a real-router test reproduced stale Security status after verifying 2FA and returning to an already-mounted screen. The settings feature now recreates its view state on returning focus, forcing a server read. Targeted actual-router/session verification passed 10 cases across two suites after the fix. The final full run passed **80 cases across 13 suites**, zero failed/skipped; AccountSettingsFeature branch coverage is **82.14%**, AccountSettingsScreen **82.38%**, whole Jest suite **77.13% branches / 88.49% lines**. Typecheck and lint passed again after the focus fix. The phone later reconnected and Guest Login was opened, but the subsequent USB inspection was not executed because automatic approval review hit its usage limit. Authenticated physical settings/picker acceptance therefore remains Blocked, rather than being inferred from the earlier Guest/device or controlled consumer tests.

Final AGRI-182 UI addition supplies development-only confirm/submitting/failure/completed previews, with disabled deletion and an explicit no-deletion disclaimer. Release ignores preview props. After this addition, the latest full run passed **85 cases across 14 suites**, zero failed/skipped; whole Jest coverage is **77.23% branches / 88.54% lines**, DeleteAccountPreview **90% branches / 100% lines**. Typecheck/lint passed again; API adapters are unchanged from the 76-case Node run and live integration evidence above. This preview does not close the deletion backend gap.

## Fresh user-requested functional QA - 2026-11-28

Fresh QA verified login, account navigation and logout/Back boundaries. A real-device regression after invalid-name submission led to an explicit accessible name on the shared ActionButton, with a failing-then-passing component regression. See [commands, failures, final execution evidence and remaining limits](../AGRI-177/account-functional-verification.md). Earlier results and blockers above remain historical; do not treat them as fresh runs. No commit or push.

## Account deletion implementation checkpoint — 2026-11-29

The related AGRI-182 backend/mobile implementation now exists locally with anonymized-history retention. See [contract, affected paths, actual execution and remaining work](../AGRI-182/account-deletion-implementation.md). Earlier missing-endpoint statements above are historical. Final verification/native deletion remains in progress after E: disconnected; no commit/push or project-DB activation.


## Local commit preparation — 2026-11-29

[Fresh CI-equivalent verification and delivery limits](commit-verification.md): 84 mobile unit, 108 Jest, 233 backend unit, 82 integration and 316 API cases passed; merged backend branches 80.34% passed the 70% gate. Prepare separate backend AGRI-182 and mobile AGRI-177 commits; no push.

Delivery update: implementation commits `fab1b0c` and `ab152d1` were created locally. Updated mobile base `26aaedb` includes inherited auth/recovery work; the merge preview found five conflicts. [Exact paths and acceptance limits](commit-verification.md#created-commits-and-integration-preview). No merge/rebase or push; integration is not ready to merge until conflicts are resolved and the result is tested.

PR #84 integration update — 2026-11-29: the five conflicts are now resolved locally against base `26aaedb`, preserving the base shell/profile flows and the account/security implementation. Full combined checks passed 160 Jest cases and 84 Node unit cases, plus typecheck/lint, Expo dependency validation and Android/iOS bundles. User/Guest owner-boundary regressions were reproduced and fixed. [Resolution decisions, actual results and remaining limits](base-integration.md). Earlier unresolved-conflict statements above describe the previous checkpoint; merge/push verification is the next delivery step, not a claim that the PR has been merged.
