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
