# AGRI-182 — Delete account backend gap

Current checkpoint — 2026-11-29: related account deletion is implemented and passed isolated API/R2 and Android OTP deletion QA. Full checks: 307 API and 108 Jest cases passed; later targeted backend additions also passed. See [final evidence, coverage and activation limits](../AGRI-182/account-deletion-implementation.md). Earlier statuses below are historical. Local commits were requested on 2026-11-29; push and project-DB activation were not requested.

Latest build checkpoint: Android and iOS Hermes production exports both passed again after the focus-return fix and deletion-preview addition. Latest test checkpoint: 76 Node unit cases and 85 Jest cases (14 suites), with the separate live integration evidence and acceptance limits recorded below. No staging, commit, push or merge.

Status: production deletion unavailable; integration Blocked by missing backend contract. User authorized related account tasks together on existing `AGRI-177-mobile-account` on 2026-11-28; this overrides the normal separate-branch convention. No commit or push authorized.

Scope: No self-delete endpoint or approved retention/reauth contract exists. Production action stays unavailable; no invented DELETE route and no logout/mock treated as deletion.

Development-only `DeleteAccountPreview` provides explicit confirm/submitting/failure/completed presentation states. Every state says that no account was deleted and keeps its CTA disabled; release ignores preview props. The reauthentication region collects no password/OTP, and retention/affected-data copy stays pending the approved contract. The production section uses only the unavailable state. Tests cover all four preview states plus production unavailability; there is no simulated deletion adapter or success action.

Source: user-provided Jira screenshots and confirmed account-task mapping; existing backend controllers/DTOs remain authoritative. Native UI follows EditAccount Figma node 10:1960 and existing account/auth tokens. No dedicated security/password/2FA/deletion frame was found in the inspected Gallery/Components pages; adapt the existing native form system for those states.

Affected paths: `reactNative/src/features/account/`, protected route and session handoff; tests under `reactNative/tests/{unit,component,integration}`. Scoped implementation is ready for review; real deletion remains unavailable; acceptance is incomplete as listed below. Prior AGRI-177 evidence remains historical.

## Execution evidence — combined branch, 2026-11-28

- User explicitly requested related account tasks on the existing AGRI-177 branch. Implemented native settings routes and preserved all prior uncommitted account work; no commit/push/merge.
- `pnpm.ps1 typecheck`, `lint`, and `exec expo install --check`: PASS. Added only SDK58-compatible expo-image-picker 58.0.10 and direct expo-file-system 58.0.15, with the lockfile; installed modules/generated files remain ignored. The branch now has its own dependency directory and no longer shares AGRI-164's node_modules.
- Node unit run across `tests/unit/*.test.mjs`: 76 passed, zero failed/skipped. accountApi: 100% lines / 93.30% branches.
- `pnpm.ps1 test:coverage`: 79 passed across 13 suites, zero failed/skipped. Actual protected-router cases cover logout and password-change Login/Back behavior. AccountSettingsFeature: 80.76% branches; AccountSettingsScreen: 82.38%; AccountScreen: 93.33%; AccountFeature: 85%. Whole Jest suite: 77.09% branches / 88.43% lines, including inherited auth code; Node coverage is separate and not merged.
- `python tests/integration/run_password_recovery.py settings`: three fresh-resource runs each passed all 3 real ASP.NET/PostgreSQL/SMTP cases. Covers persisted name/unchanged email, separate invalid-image failure, 2FA setup/cancel/purpose isolation/enable/disable, password-change 429, five-field success, session revocation and new-password login. No project DB fixture writes.
- Existing `account` fixture: 2 passed; default recovery fixture: 1 passed after shared-runner changes. Docker temporarily stopped; the blocked regression attempt is not counted as passing. Restarted the existing installed Docker Desktop and successfully re-ran those regressions.
- Android and iOS Hermes production exports: PASS with settings and native dependencies. These are bundle checks, not device runtime acceptance.

## Failures found and corrected

The initial tests failed because the new actions/screens did not exist. Component test setup then needed awaited RNTL14 render and exact text expectations. Native picker testing exposed unsupported dynamic-import execution in this Jest setup; normal static native imports use the same SDK APIs without new test transforms. The File boundary fixture was corrected to provide an actual Blob contract rather than an arbitrary object. A regression reproduced stale “disabled” status after successful 2FA verification followed by a failed status read; the screen now clears the old status and offers retry. Real-router fixtures now include the protected settings route, removing the extraneous-screen warning.

The first settings integration pass had 2 successes and one SMTP inbox deadline failure during dependency installation. Inspection found the correctly delivered message; three isolated runs after disk-intensive installation completed passed without extending deadlines.

## Acceptance limits

Latest combined verification after the development-only deletion previews: **85 passed cases across 14 Jest suites**, zero failed/skipped; whole Jest coverage **77.23% branches / 88.54% lines**, DeleteAccountPreview **90% branches / 100% lines**. Typecheck/lint passed again. Earlier 79/80-case counts below/above are historical checkpoints; Node/API adapters are unchanged from their recorded 76-case and real integration runs.

The Android phone is currently absent from `adb devices`, and no configured emulator was available. New settings screens, native picker permission/selection and large-text/keyboard behavior on a physical device are therefore **Blocked**, not passed; historical AGRI-177 Guest device checks remain historical. iOS runtime is **Not run**. Successful avatar upload/read against the project's external private storage is still **Blocked** by the existing storage acceptance gap; controlled consumer success and real signature rejection do not establish external-storage success. AGRI-182 deletion integration remains **Blocked** by its missing endpoint/policy contract.

The existing project backend was restored at port 5080 without migrations/data changes, and task Metro was started at port 8093 for USB preview. No GitHub Actions success is claimed; the existing workflow has no mobile job. [Developer handoff](../../../reactNative/docs/agri177-account.md).

Later verification update: the phone reconnected and Guest Login was opened, but authenticated settings/picker inspection was not executed because automatic approval review hit a usage limit. This remains Blocked. A real-router regression then reproduced stale Security state after returning from 2FA. The focus-return refresh fix passed the targeted router/session run (10 cases across two suites), followed by **80 passed cases across 13 suites**, zero failed/skipped, in the final full coverage run. Final AccountSettingsFeature coverage: **82.14% branches**; AccountSettingsScreen **82.38%**; whole Jest suite **77.13% branches / 88.49% lines**. Typecheck and lint passed again. This does not change the missing external-avatar-storage or deletion-contract limits.


## Fresh user-requested functional QA - 2026-11-28

The user selected retention of anonymized history. Account deletion still has no implemented endpoint and is not counted as passing integration; the new functional QA does not close this backend gap. See [commands, failures, final execution evidence and remaining limits](../AGRI-177/account-functional-verification.md). Earlier results and blockers above remain historical; do not treat them as fresh runs. No commit or push.

## Account deletion implementation checkpoint — 2026-11-29

The related AGRI-182 backend/mobile implementation now exists locally with anonymized-history retention. See [contract, affected paths, actual execution and remaining work](../AGRI-182/account-deletion-implementation.md). Earlier missing-endpoint statements above are historical. Final verification/native deletion remains in progress after E: disconnected; no commit/push or project-DB activation.
