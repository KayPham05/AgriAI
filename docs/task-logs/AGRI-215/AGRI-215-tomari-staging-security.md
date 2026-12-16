# AGRI-215 · Tomari staging security

- Branch `AGRI-215-record-staging-rollout` · [PR #133](https://github.com/KayPham05/AgriAI/pull/133) · [PR #129](https://github.com/KayPham05/AgriAI/pull/129) merged as `a2b17fc0`
- Report [AGRI-215](../../reports/AGRI-215/README.md)
- Status Done
- Next / Blocker SEC-10 cleanup install and schedule in a separate approved session. cloudflared token logging on failed WebSocket upgrades.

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

### [2026-12-14 18:20 +07:00] Check the running release before maintenance

- **Changed** Recorded [redacted staging observations](../../reports/AGRI-215/README.md) for a6ae3b68 and the PR checks for d60e4050.
- **Verified** Matched 3/3 published digests, repeated the checkpoint read and counted 8 historical SignalR log matches. Local tests passed 99/99 Linux scripts, 17/17 API and 15/15 isolated integration cases.
- **Remaining** Resolve SEC-12 exposure and review gates. Restore, merge, rollout, real storage and post-release acceptance unrun.

### [2026-12-14 18:26 +07:00] Revoke the remaining exposed session

- **Changed** With operator approval, set revoked_at for the single active staging session identified in the 8 SignalR lines. Preserved logs.
- **Verified** [Read-only DB recheck](../../reports/AGRI-215/README.md) at 18:26:02 found 2 matched sessions, both revoked and 0 active. No tokens or identifiers exported.
- **Remaining** Review retained copies and require zero new JWT or access_token values during SignalR tests through Cloudflare and Next.js after deployment.

### [2026-12-14 18:29 +07:00] Verify SEC-01 and SEC-09 on the running release

- **Changed** Added [read-only staging evidence](../../reports/AGRI-215/README.md) for a6ae3b68. No deployment or ACL changes.
- **Verified** Matched 3/3 digests, .NET 9.0.23, 22/22 EF IDs and the ordered digest. Checked all three service roles against SEC-09A, observed tomari_runtime on the backend connection and checked backup passfile metadata.
- **Remaining** Rehearse restore and denial tests in isolation after approval. Verify backup and cleanup execution identities, the narrow image_key grant and protected cleanup passfile. Confirm .NET 10 and new digests after rollout.

### [2026-12-14 18:34 +07:00] Restore the post-SEC-09A backup in isolation

- **Changed** Recorded the separately approved [restore rehearsal](../../reports/AGRI-215/README.md) and applied the SEC-09 delta only to the disposable clone. No staging DB, cron or R2 changes.
- **Verified** The first restore succeeded but a metadata query failed during name resolution. Switched the check to relation OIDs and repeated from R2 on a fresh cluster. Receipt, age, list, restore, 22-ID digest, sample, ownership and backup dump/list passed. Denials matched 42501 in 28/28 snapshot and 27/27 post-grant checks. Both tmpfs containers removed.
- **Remaining** Code-owner review and maintenance approval. Revalidate release, schema and backup evidence in the window before any separately authorized merge. Live ACL, overlay, backup and cleanup verification remain pending.

### [2026-12-14 18:40 +07:00] Check SEC-03 through SEC-06, SEC-08 and SEC-13 before rollout

- **Changed** Added [VM preflight and disposable PostgreSQL results](../../reports/AGRI-215/README.md). No VM, cron, backup script or deployment changes.
- **Verified** Existing controller matches a6ae3b68 and omits the overlay. Validation failed without TOMARI_RUNTIME_DB_CONNECTION and passed with a process-only value. Compared all five services, networks, mounts, proxy addresses and passive usage. Local hardened DB retained data across replacement and supported two-file backup exec with SCRAM.
- **Remaining** Approve downtime before changing networks. Install the reviewed controller and supply the protected setting before overlay activation. Verify five live services, backup readback, restart, rotation, rollback and resource limits under measured load.

### [2026-12-14 18:51 +07:00] Rehearse authentication, cleanup and proxy limits

- **Changed** Added [read-only VM observations and local evidence](../../reports/AGRI-215/README.md) for SEC-07, SEC-10 and SEC-11. No staging, cron or remote storage changes.
- **Verified** 27/27 API tests passed. Fixed a missing timestamp in the disposable fixture and rebuilt Next.js directly from the Git archive to preserve Unicode paths. Repeated login across backend replacement, CLI exit 1/0/1 and protected-object checks on local Miniflare. Reproduced shared quotas without X-Forwarded-For and separate quotas with two synthetic client addresses. Removed the disposable containers, networks, test image tags and temporary source copies.
- **Remaining** Recheck login on the deployed release and verify two real client IPs through Cloudflare. Confirm cleanup installation, passfile and effective role only under separate approval. No real R2 deletion tested.

### [2026-12-14 19:05 +07:00] Compare SEC-14 through SEC-16 artifacts and exercise SignalR and inference

- **Changed** Recorded [read-only VM and isolated local checks](../../reports/AGRI-215/README.md). No PR code edits. Middleware experiment built from an in-memory copy only. Removed test containers, networks and image tags.
- **Verified** 3/3 release digests, compiled ws hash, two clean pnpm audits and 64 Python distributions per local image. Both AI images passed 63 requests each. Kestrel returned 401 for query authentication on the PR. Only the experimental middleware order passed the full local WebSocket sequence.
- **Remaining** Fix and retest the Kestrel path. Review filelock, setuptools and vendored ws. Repeat latency and verify deployed artifacts, Cloudflare reconnect and clean logs in the approved window.

### [2026-12-14 19:38 +07:00] Fix SignalR Kestrel 401 and Python advisories, recheck AI

- **Changed** `backend/src/AgriVision.API/Program.cs` (`UseWebSockets` before authentication), `backend/tests/AgriVision.ApiTests/Controllers/SessionEventsLoggingTests.cs` (real Kestrel regression test), `ai/requirements.txt` (filelock and setuptools floors). Uncommitted. Report updated with the root cause and evidence.
- **Verified** Regression test failed before and passed after the fix. ApiTests 358/358 and IntegrationTests 110/110 (RealCheckpoint, RealR2 excluded). Production backend and Next.js images: query token 101 and reconnect 101, 401 for no token, bad token, plain GET and after logout, 0 token lines in logs. AI image: pip check clean, 64/64 distributions without OSV advisories, 180/180 inference correct per image, no p95 regression against a6ae3b68. Unrun/Blocked: unit tests, CI on the new source, Cloudflare path, VM load, staging.
- **Remaining** Review and commit, rerun CI on the new HEAD, then repeat the SignalR sequence and log counts in the approved window. Track the Next.js vendored ws upstream.

### [2026-12-14 19:50 +07:00] Add per-item SEC-01–SEC-16 status

- **Changed** Added the acceptance table to the [report](../../reports/AGRI-215/README.md) separating local, CI and real rollout evidence. No source change.
- **Verified** PR head still `d60e4050`, account `kats205`, `git diff --check` clean. No fresh test run in this entry; counts come from the 19:38 entry.
- **Remaining** Same as the 19:38 entry. SEC-15 stays unremediated until upstream ships a patched ws.

### [2026-12-14 20:10 +07:00] Independent review, SEC-03–13 split and SEC-15 options

- **Changed** [Report](../../reports/AGRI-215/README.md): SEC-03–06, 08, 13 rows split by control, SEC-15 scope and options, review notes. No source change.
- **Verified** `/code-review` medium: 6 nits, 0 blocking. Mutation check (Hosting log filter removed) failed both logging tests, then restored. Kestrel test 3/3 repeated runs. Rebuilt AI image: filelock 4.5.3, setuptools 84.2.1, pip check clean. `next@16.5.1` ships the same compiled ws hash as 16.4.5.
- **Remaining** Owner decides SEC-15 acceptance and the SEC-03–13 ID mapping. Commit, push and CI on the new HEAD, then rollout checks.

### [2026-12-14 20:25 +07:00] Record SEC-15 acceptance, add CI floors, rerun backend tests

- **Changed** `ai/requirements_ci.txt` gets `filelock>=4.3.0` and `setuptools>=84.1.0`. [Report](../../reports/AGRI-215/README.md) records SEC-15 accepted until 2027-01-13, reviewed at each Next.js release and before expiry, upgrade at once if upstream patches ws. SEC-03–06, 08, 13 keep four control rows. No upstream package edited.
- **Verified** ApiTests 358/358 and IntegrationTests 110/110 (RealCheckpoint, RealR2 excluded), `git diff --check` clean on the working tree. Unrun/Blocked: unit tests, CI on the new source, Cloudflare path, VM load, staging.
- **Remaining** Sync SEC-03, 04, 05, 06, 08, 13 codes with Jira later. Open nits, not fixed by decision: query token overrides Bearer header, no `AllowedOrigins` pin, no test that closes an open socket on revocation, no `ApiCase` trait, floors without an upper bound. Commit, push, CI, code-owner review, then rollout checks in the approved window.

### [2026-12-14 20:14 +07:00] Record the pre-commit rerun and narrow SEC-12 checks

- **Changed** Clarified the [runbook](../../notes/tomari_security_rollout.md) for query-only authentication on two ordinary GET requests and a WebSocket upgrade after logout. This follow-up preserves the preceding 20:25 entry. Its recorded time is ahead of the current clock.
- **Verified** Local pre-commit rerun passed 303/303 unit tests and 5/5 targeted API tests (`SessionEventsLoggingTests` and `TrustedForwardersTests`). The [report](../../reports/AGRI-215/README.md) links the successful CI, Testcase and Migration Check runs for `00a0eb88`.
- **Remaining** Check the documentation push and obtain code-owner approval. Verify SignalR through Cloudflare and Next.js in the approved window.

### [2026-12-14 20:41 +07:00] Address PR #129 review on staging passfiles

- **Changed** The inner `sh` in [backup](../../../.github/scripts/backup-postgres.sh) and [cleanup](../../../.github/scripts/expire-images-staging.sh) now traps TERM/INT/HUP so the passfile is removed. Cleanup now runs in a one-off `docker compose run --rm --no-deps --pull never` backend container from `active.json`, so the HTTP backend (`tomari_runtime`) can no longer read the passfile. The backend ignores blank `TrustedForwarders:KnownProxies` entries. The [runbook](../../notes/tomari_security_rollout.md) now says both scripts need `TOMARI_RUNTIME_DB_CONNECTION`. The Testcase workflow uses `setup-dotnet@v6`.
- **Verified** `test_staging` passed 49/49 on Windows with 2 skipped. `BackupTests` passed 6/6 on Linux (`python:3.12-slim`, dash), including the flock cleanup test. The new TERM case fails when the inner trap is removed. `TrustedForwardersTests` passed 4/4 with Docker, including the blank-proxy case.
- **Remaining** Real `docker compose run` with `--pull never` and stdin on the staging VM's Compose version is unverified. This requires a push and re-review.

### [2026-12-14 22:25 +07:00] Run the maintenance window and resume cron

- **Changed** On the staging VM (operator-run, screenshots reviewed): cron paused, restore gate passed, fresh backup, SEC-09 ACL delta applied, controller and overlay installed, `TOMARI_RUNTIME_DB_CONNECTION` added to the 0600 `.env`, PostgreSQL and cloudflared recreated, `staging.py update` deployed `a2b17fc0`, cloudflared recreated twice more (once to drop the token logged by the failed 21:39 upgrade, once as a precaution after the public-path curl test), cron resumed 22:15:33. [Report](../../reports/AGRI-215/README.md#maintenance-window-2026-12-14-0700) and [runbook](../../notes/tomari_security_rollout.md) updated.
- **Verified** Digests match [Staging CD 49306695314](https://github.com/KayPham05/AgriAI/actions/runs/49306695314), five services healthy, DB identity unchanged, tomato 200 and rice 422, SEC-09 grants and denials, SEC-07 JWT survives backend replacement, SignalR 101 directly, through Next.js, through Cloudflare with curl and in the browser after the cloudflared recreate. Next poll at 22:20:03 fetched `a2b17fc0` without redeploying.
- **Remaining** The first browser upgrade at 21:39 failed in cloudflared and logged the query token (session logged out, log removed). Cause unproven. SEC-11, SEC-10 schedule, resource limits and log rotation not checked.

### [2026-12-14 22:50 +07:00] Check SEC-11, log rotation and resource limits on staging

- **Changed** On the VM (operator-run): appended five `TOMARI_*_MEMORY_LIMIT` and `*_CPU_LIMIT` pairs to `.env` (backup `.env.before-limits`) and recreated all five services. [Report](../../reports/AGRI-215/README.md#follow-up-checks-2026-12-14-22302250-0700) and [runbook](../../notes/tomari_security_rollout.md) updated, the runbook no longer suggests blanking `KnownProxies__1` on the VM.
- **Verified** Log driver json-file 10m×3 on five containers. SEC-11 with two real client IPs through Cloudflare: separate `auth` quotas, spoofed `X-Forwarded-For` ignored, no internal proxy IP in the forwarded chain. `docker compose run --pull never` works on Compose v5.8.1. Load before and after limits: 21/21 inferences each, AI peak 959 MiB, no OOM, DB identity unchanged.
- **Remaining** SEC-10 cleanup passfile and schedule deferred by the owner. Log rotation not observed (no file reached 10M). cloudflared still logs the query token if an upgrade fails.

### [2026-12-14 23:00 +07:00] Close AGRI-215 on Jira

- **Changed** Jira AGRI-215 description gained a per-SEC result section and the issue moved to Done at 22:53 on the owner's request. Report and task log status set to Done. Review findings on [PR #133](https://github.com/KayPham05/AgriAI/pull/133) addressed in `d9e69b4d`.
- **Verified** Jira shows status Done with resolution Done.
- **Remaining** SEC-10 passfile and schedule deferred to a separate approved session, noted in the Jira description. Archived SEC-12 log copies not reviewed. PR #133 needs review.
