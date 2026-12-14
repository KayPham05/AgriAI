# AGRI-215 · Tomari staging security

- Branch `AGRI-215-tomari-staging-security` · [PR #129](https://github.com/KayPham05/AgriAI/pull/129)
- Report [AGRI-215](../../reports/AGRI-215/README.md)
- Status In Progress
- Next / Blocker Verify CI, Testcase, Migration Check and code-owner approval on the updated PR. One window covers isolated restore and rollout.

## Log

### [2026-12-14 11:16 +07:00] Open remediation work

- **Changed** Created the Jira task, renamed the isolated branch, and retained the existing SignalR and dependency patches.
- **Verified** Read back AGRI-215 and confirmed the separate checkout was based on GitHub main at `1b4e31d6`.
- **Remaining** Verify the remaining changes locally and record effective staging configuration and incident follow-up.

### [2026-12-14 11:35 +07:00] Verify the security changes locally

- **Changed** Updated .NET, container hardening, SQL grants and proxy trust. Added Next.js proxy log redaction, a preflight check for EF Core downgrade, and the separate image expiry job.
- **Verified** 287 unit and 335 API tests on the first upgrade build. The first integration run reproduced the downgrade issue and was superseded by 23 passing migration and expiry tests. Three targeted SignalR and proxy tests passed. All 48 staging script tests passed in Linux Docker. The standalone HTTP and WebSocket error smoke passed. Both pnpm audits and all seven NuGet projects reported zero findings.
- **Remaining** Record real inference and VM acceptance, including security configuration, session review, image cleanup scheduling and two-client rate limits.

### [2026-12-14 11:43 +07:00] Rehearse the hardened runtime

- **Changed** Prepared the AI model directories in the image so configuration imports work with a read-only root. The image-expiry job now shares the staging deployment lock.
- **Verified** The hardened AI image passed readiness, tomato 200, rice 422 UNSUPPORTED_SPECIES and pip check as UID 10001. The isolated standalone Next.js → API → AI smoke passed both predictions and dependency health. The API used agrivision_runtime on the migrated PostgreSQL volume. The new SQL rejects TEMP for runtime and backup while retaining it for the migration owner.
- **Remaining** Deploy the reviewed configuration and images through staging. Verify effective limits under load, log and session incident response, tunnel routing, R2 cleanup and rate limits from two independent clients.

### [2026-12-14 11:49 +07:00] Prepare the draft pull request

- **Changed** Grouped the runtime upgrade, staging safeguards, session and proxy security, and rollout documentation into separate commits.
- **Verified** Re-ran 287 backend unit tests, three JWT and proxy regression tests, and 48 staging-script tests. All passed. Earlier end-to-end and migration evidence remains recorded above.
- **Remaining** GitHub CI, code-owner review, and the staging acceptance checks in the rollout guide.

### [2026-12-14 13:50 +07:00] Address PR review findings

- **Changed** Updated `docs/notes/tomari_security_rollout.md` and `docs/reports/AGRI-215/README.md` with pre-merge UID 10001 checkpoint permission check (SEC-02), VM sync of `staging.py`/`backup-postgres.sh` before enabling the security overlay, `X-Forwarded-For` staging verification note for `next@16.4.5` (SEC-11), `chmod`/`install -m 700` guidance (SEC-10), and `ai/requirements.txt` pinning note (SEC-16); set git mode `100755` on `.github/scripts/expire-images-staging.sh`; added 1-hop `X-Forwarded-For` test case to `TrustedForwardersTests.cs`.
- **Verified** `AgriVision.UnitTests` passed (287/287), `AgriVision.ApiTests` built cleanly, `py_compile` passed on `staging.py`/`test_staging.py`, and `git ls-files -s` confirmed `100755` on `expire-images-staging.sh`; Blocked: `AgriVision.ApiTests` runtime execution (`TrustedForwardersTests`/`SessionEventsLoggingTests`) requires Docker Desktop (`DockerUnavailableException`).
- **Remaining** Re-run `AgriVision.ApiTests` once Docker is available (or in GitHub CI), commit/push review fixes when requested, and complete staging rollout checks.

### [2026-12-14 13:55 +07:00] Verify API tests with Docker

- **Changed** Recorded fresh API test verification after Docker became available.
- **Verified** `dotnet test backend/tests/AgriVision.ApiTests/AgriVision.ApiTests.csproj --filter "Category!=RealCheckpoint&Category!=RealR2"` passed (`338/338`, 0 failed, 0 skipped, including all three `TrustedForwardersTests` cases and `SessionEventsLoggingTests`). Unrun: `RealCheckpoint` and `RealR2` categories (excluded by default).
- **Remaining** Commit/push review fixes when requested, then complete staging rollout checks.

### [2026-12-14 15:07 +07:00] Rehearse the review preflight

- **Changed** Added a UID/GID 10001 checkpoint read probe to the rollout guide. Clarified same-SHA VM script installation, the conditions for resuming cron, and redacted collection of the forwarded hop chain.
- **Verified** The documented probe passed with the checkpoint mounted read-only in Docker. The missing-checkpoint probe failed as expected. Four targeted API tests passed, shell syntax passed, and Git tracks the cleanup script as mode 100755.
- **Remaining** Run the checkpoint probe against the staging mount before merge or pause auto-deploy. Validate the effective forwarding chain on staging before changing the trusted proxies.

### [2026-12-14 15:23 +07:00] Isolate the medicine rollback guard test

- **Changed** Targeted the immediate predecessor of MedicineCatalogImages so the test exercises its SQL guard against dropping uploaded image keys.
- **Verified** The 21 PostgreSQL migration integration tests passed locally with 0 skipped. The previous backend CI failure on 16d359c0 is linked in the report.
- **Remaining** Verify GitHub CI on the new commit and complete the staging acceptance checks.

### [2026-12-14 16:30 +07:00] Align PR #129 with SEC-09A and the 22-ID baseline

- **Changed** Restricted the ACL delta to medicines.image_key, isolated backup and cleanup passfiles, shared medicine reference checks, updated EF tooling and documented the pre-merge gate and rollback.
- **Verified** Local unit 303/303, integration 110/110, API 357/357 on retry, scripts 99/99. PostgreSQL 16 SCRAM dump, both empty-queue CLI commands, invalid passfile denial, simulated storage with queued work, 8/8 probes and five-service Compose config passed. See [report](../../reports/AGRI-215/README.md).
- **Remaining** New CI, domain review, VM checkpoint and overlay checks, incident and staging acceptance. RealCheckpoint, RealR2 and restore unrun.

### [2026-12-14 16:43 +07:00] Verify the upgrade sequence and close the SEC-02 checkpoint gate

- **Changed** Asserted the historical baseline and ordered queue and medicine migrations, then compared latest history to EF discovery. Retained the accepted 22-ID staging baseline in the [runbook](../../notes/tomari_security_rollout.md).
- **Verified** Isolated PG16 reproduced the 22 vs 23 failure and passed after the fix with the extra test migration. Normal build passed 13/13 ImageDeletionWorkerTests. Operator evidence saved at 16:37 +07:00 confirms UID/GID 10001 can read DINOv2 for deploy and image rollback. GSMOCNN absent and excluded.
- **Remaining** Await push authorization, checks and domain approval on the new SHA. Full suites and live inference were not repeated.

### [2026-12-14 16:45 +07:00] Review the SEC-09A follow-up for PR #129

- **Changed** Clarified maintenance order, CLI flags and the scope of the medicine grant in the [rollout guide](../../notes/tomari_security_rollout.md) and [report](../../reports/AGRI-215/README.md).
- **Verified** Local Linux script tests passed 99/99 and worker, JWT logging and proxy tests passed 17/17. The four AGRI-213 guarded paths match main at `a6ae3b68`.
- **Remaining** Check CI, Testcase and Migration Check on the pushed SHA and obtain domain approval. Staging rollout and restore require separate authorization.

### [2026-12-14 17:51 +07:00] Plan the combined restore and rollout window

- **Changed** Updated two Staging CD link labels and [gated rollout on isolated restore](../../notes/tomari_security_rollout.md#restore-gate). Kept the workflow name pending WIF verification.
- **Verified** Checked both rulesets and required contexts. CI, Testcase and Migration Check passed on `93790f40094bca8ee121da9c1681d60e9ad85643` ([runs](../../reports/AGRI-215/README.md)). Local YAML, labels and 22-ID hash matched. Staging tests passed 47/49 with two POSIX skips on Windows. Docker Desktop unavailable.
- **Remaining** Review required. Await separate push and merge authorization and one maintenance window approval. Restore, rollout and live acceptance pending.

### [2026-12-14 17:58 +07:00] Confirm WIF binding and rename the staging workflow

- **Changed** Set the display name in `.github/workflows/staging.yml` to Staging CD and recorded [WIF evidence](../../reports/AGRI-215/README.md).
- **Verified** Cloud Shell output confirms workflow_ref uses the unchanged file path and main ref. YAML comparison found only the name change. Three links passed. Offline staging tests passed 47/49 with two POSIX skips on Windows.
- **Remaining** Await commit/push authorization, checks and code-owner approval on the new SHA. The combined maintenance window and merge remain pending.

### [2026-12-14 18:00 +07:00] Review the staging workflow and maintenance sequence

- **Changed** Clarified the controller scope, PostgreSQL volume preservation and cron restart conditions in the [runbook](../../notes/tomari_security_rollout.md).
- **Verified** Only the workflow display name changed in YAML. The 22-ID digest matched. Offline staging tests passed 47/49 with two POSIX skips on Windows.
- **Remaining** Verify checks and code-owner approval on the new SHA. Merge and the combined maintenance window await authorization.
