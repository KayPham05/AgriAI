# Account functional verification — 2026-11-28

Branch: `AGRI-177-mobile-account`, uncommitted work on inherited `c290f7b`. This is fresh verification requested by the user, distinct from the historical runs in the individual task reports. No commit, push, merge or GitHub Actions execution.

## Environment and isolation

- Real ASP.NET image `agriai-backend:agri163-lockout`, fresh disposable PostgreSQL and captured STARTTLS SMTP per integration/native run. API is loopback `15066`; the project API/DB at `5080`/`agrivision_db` are preserved. Migrations run separately against the disposable database only.
- Physical itel P663LN, authorized serial `11046644BW001504`, Expo Go SDK58, USB reverse. User preview remains Metro `8094` with API `5080`. Native QA uses Metro `8095` with API `15066` and a separate generated Expo slug/SecureStore scope, checked against both manifests before opening. No production password/token is read or replaced.
- `prepare_account_qa.py` copies source/assets/config into ignored `reactNative/dist/`, without `.env`, `.expo` or sessions. All 44 copied source files matched the working source. Initial aggregate SHA-256 was `9ee363a9466c29cc26553e48383ff577cb6f75826b0bcb5249a980b9774fef67`; after the accessible-name fix, the matched current source is `40f77336db4b8536fedca0ec1ffe1e53e2ef1504af084d7a113fd3c58ddb9f2e` (sorted relative path bytes followed by file bytes).
- A test-only, uniquely named instrumentation APK reads the active Accessibility tree without UiAutomator's global idle wait. Built with the existing JDK/SDK, no downloads/dependencies or app-source flags. Password node text is omitted. APK/classes/signing files remain ignored; the helper package is removed after verification.
- Real avatar storage is explicitly restricted to the existing private `agrivision-images-dev` bucket and synthetic QA owners. Storage settings are inherited privately by Docker environment variable name, never logged or placed in command arguments. Only created QA objects are cleaned via the disposable database journal; cleanup must be acknowledged before discarding that fixture.

## Fresh execution

| Command / scope | Observed result |
| --- | --- |
| `pnpm.ps1 exec node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test --experimental-test-coverage tests/unit/*.test.mjs` | 76 passed, 0 failed/skipped. accountApi 100% lines / 93.30% branches. |
| `pnpm.ps1 test:coverage --no-cache --json --outputFile dist/account-functional-jest.json` | Final authoritative JSON: **87 passed in 14 suites, 0 failed/pending**; all 14 current component files discovered. Includes both original ActionButton navigation cases, the new accessible-name regression, and deletion-policy cases. Earlier 86/85-case outputs are intermediate checkpoints, not the final manifest. Jest 88.56% lines / 77.23% branches. Whole Jest coverage is separate from Node adapter coverage and is below the 80% target. |
| `python -X utf8 tests/integration/run_password_recovery.py settings` | 3 passed, 0 failed/skipped: persisted name/unchanged email/separate invalid-image error; setup/cancel/wrong-purpose/enable/disable 2FA; five-field password change, session revocation and new-password login. |
| `python -X utf8 tests/integration/run_password_recovery.py account` | 2 passed, 0 failed/skipped: Guest/profile/logout/revoked-token boundaries and a real Admin response rejected by the mobile adapter without session persistence. |
| `AGRI_REAL_AVATAR_STORAGE=1 python -X utf8 tests/integration/run_password_recovery.py avatar-storage` | Three fresh-resource runs passed real upload/read, exact PNG bytes, no-store/nosniff, Guest 401, foreign 404 and profile refresh. Every run confirmed owned object cleanup and zero remaining owned journal intents. |
| `pnpm.ps1 typecheck`, `pnpm.ps1 lint` | Passed. |
| `pnpm.ps1 exec expo export --platform all --output-dir dist/account-functional-export` | Android and iOS Hermes exports passed after the accessible-name fix; these are bundle checks, not iOS runtime acceptance. |
| `python -m py_compile …` | Syntax checks for the QA Python scripts passed; rechecked after final harness changes before handoff. |

After restoring the original button cases, typecheck passed again. The final sandboxed lint repeat waited on I/O without completing; the same full read-only lint command outside the sandbox passed with exit 0 (4.31 s). Only the duplicate owned lint process was stopped. This was not a source or dependency change.

Initial successful native flow: `dist/account-native-a80e9657/result.json`, child process exit 0, eight checkpoints:

1. Real QA login reaches Home.
2. Name save persists and preserves email.
3. Setup OTP enables 2FA; returning Security re-reads enabled state.
4. Canceling disable keeps server and UI enabled.
5. Disable OTP persists; returning Security re-reads disabled state.
6. Password-change OTP revokes the previous session and opens Login.
7. New password logs in with the persisted name.
8. Logout and Android Back cannot restore private data.

## Final native stability sequence after the fix

Three new processes with fresh DB/SMTP/accounts each exited 0 and passed **nine checkpoints each**. They include all eight baseline checkpoints plus native rejection of 61 characters, unchanged stored name after rejection, explicit read-only-email assertion, and successful correction/save afterward. The earlier failures remain recorded below.

| Native artifact directory | Disposable fixture | Checkpoints | Native checkpoint wall time |
| --- | --- | --- | --- |
| `dist/account-native-d817b94e` | `agri-recovery-d9726350` | 9 passed | 94.87 s |
| `dist/account-native-88d63189` | `agri-recovery-cff7aaa2` | 9 passed | 90.73 s |
| `dist/account-native-8f0954a8` | `agri-recovery-646999ad` | 9 passed | 94.95 s |

Native timings use filesystem timestamps from artifact-directory creation to the last `result.json` checkpoint. They exclude backend provisioning and final cleanup and are not test-runner elapsed measurements. Each mapping is confirmed by the fixture's saved `result.log`; every `result.json` contains all nine checkpoints and the process sequence returned 0.

The three real-avatar fixtures were `agri-recovery-aa0a3e83`, `agri-recovery-e339f04b`, and `agri-recovery-485aa8d9`. Each saved successful upload/isolation assertions and `avatar-cleanup.json` with confirmed cleanup and zero remaining owned intents. Comparable fixture-directory-creation to cleanup-acknowledgement wall times were 11.24, 10.68 and 10.28 s respectively; final container removal is excluded.

The test-only APK `com.agrivision.qatree.t111e3add` was uninstalled successfully. QA USB reverse rules 8095/15066 were removed; font scale was confirmed restored to 1.0. The test returns to the original preview at 8094. Generated snapshots/APKs and fixture data remain ignored. No real account password/2FA was changed by this sequence.

## Failures retained and explained

- `account-native-ac001b34` and `account-native-785efb5c`: API login returned 200 and screenshots showed Home, but stock UiAutomator returned `could not get idle state`. Hiding the video overlay did not fully resolve it. Direct read-only Accessibility instrumentation replaced the idle-dependent capture; functional waits/assertions were retained.
- `account-native-6aaa3610`: login and persisted name passed; the picker guard stopped at the system photo picker. The actual package on this device is `com.google.android.photopicker`. No personal image was selected. User subsequently confirmed that changing the avatar worked; this is manual user evidence, separate from automated storage verification. Picker automation remains opt-in, not counted as a native selection/upload pass.
- `account-native-06acd0f3` and `account-native-3c57a95f`: the active Accessibility window could still be the outgoing picker immediately after launching Expo. The harness now uses clear-top launch and a bounded, read-only wait for the Expo window before any input. It never taps an unexpected foreground app.
- `account-native-c19e45b6`: the added 61-character-name check correctly rejected input, but after correcting the name the native save button retained the accessible description `bận` even though it was visibly enabled. `ActionButton` now explicitly supplies `accessibilityLabel={label}`. The new component regression failed before the change and passed afterward; it also checks disabled busy actions and restored interaction. The first native run after this fix (`account-native-d817b94e`) passed all nine checkpoints, including rejection followed by successful save. The final stability sequence below uses only the corrected source.
- Final diff review caught accidental replacement of the two existing ActionButton navigation cases while adding its regression. Both original cases were restored unchanged; the final no-cache JSON confirms all three ActionButton cases and all 87 cases passed. No pre-existing test is removed in the final change.

## Limits

This verifies Android account/profile/security behavior and actual API/storage boundaries. It does not establish iOS runtime, a full large-font/keyboard accessibility audit, Google-only reauthentication, or GitHub Actions success. Component tests cover additional loading/error/retry/validation branches; these are controlled tests, not proof of every native failure mode.

AGRI-182 still has no implemented deletion endpoint. The user's chosen retention policy is [anonymized history](../AGRI-182/account-deletion-contract-proposal.md); deletion remains unavailable and is not counted as passing integration. No existing account or history was deleted.

## Related source

`reactNative/src/features/account/`, `src/features/auth/StartupSession.tsx`; `tests/integration/{accountSettingsApi.test.mjs,avatar_storage.py,run_password_recovery.py}`; `tests/e2e/{account_settings_smoke.py,prepare_account_qa.py,build_android_tree.py,android_tree/TreeInstrumentation.java}`. Local screenshots, inboxes, credentials, APKs and raw outputs are ignored artifacts; this tracked report preserves the reviewable results.

## Resume and handoff check

After the user resumed work, the final saved Jest JSON was revalidated: success=true, 87 passed, zero failed/pending, all 14 current files discovered, and all three ActionButton cases retained. The three nine-checkpoint native records were revalidated against their saved artifacts; these are the recorded completed runs, not newly repeated device runs. Typecheck and the final outside-sandbox full lint passed. Metro/Docker had stopped during the interruption; the existing services were restarted without migrations or data resets. Final probes returned Metro 8094 running and API 5080 HTTP 200, and the original project Account preview was opened over USB. No commit, push or staging.

## Related deletion implementation — 2026-11-29

AGRI-182 is now implemented and passed isolated backend/R2 and Android OTP deletion verification. [Final contract, command evidence, interrupted runs, coverage and remaining limits](../AGRI-182/account-deletion-implementation.md). This supersedes earlier missing-endpoint acceptance limits; earlier test results above remain historical. No project-DB activation, staging, commit or push.
