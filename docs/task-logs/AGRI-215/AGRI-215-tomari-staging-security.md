# AGRI-215 · Tomari staging security

- Branch `AGRI-215-tomari-staging-security`
- Report [AGRI-215](../../reports/AGRI-215/README.md)
- Status Ready for PR · Draft requested
- Remaining review CI and verify staging acceptance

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
