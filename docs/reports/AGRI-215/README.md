# AGRI-215 · Tomari staging security

- [PR #129](https://github.com/KayPham05/AgriAI/pull/129) merged as `a2b17fc0` · **Done** (Jira closed 2026-12-14 22:53 +07:00, SEC-10 schedule still open). Staging runs `a2b17fc0` with the security overlay since 2026-12-14 21:31 +07:00; cron resumed 22:15 +07:00.
- [CI 49301722975](https://github.com/KayPham05/AgriAI/actions/runs/49301722975) and [Testcase 49301722995](https://github.com/KayPham05/AgriAI/actions/runs/49301722995) passed on `a2b17fc0`, [Staging CD 49306695314](https://github.com/KayPham05/AgriAI/actions/runs/49306695314) published the three images.
- Window accepted: restore gate, SEC-09 delta, overlay, deploy, inference, SignalR 101 through Cloudflare, SEC-07 replacement. See [maintenance window](#maintenance-window-2026-12-14-0700).
- Follow-up 22:30–22:50 +07:00: SEC-11 accepted with two client IPs, log driver and rotation config confirmed (no rotation observed yet), resource limits measured and set. Open: SEC-10 cleanup install and schedule (deferred by owner), cloudflared logs the query token when a WebSocket upgrade fails, archived SEC-12 log copies from before the fix not reviewed.
- [Task log](../../task-logs/AGRI-215/AGRI-215-tomari-staging-security.md) · [Rollout runbook](../../notes/tomari_security_rollout.md). SEC-15 accepted until 2027-01-13.

Overview, staging column updated after the 2026-12-14 rollout. Details in the [maintenance window](#maintenance-window-2026-12-14-0700) and [follow-up checks](#follow-up-checks-2026-12-14-22302250-0700).

| Scope | Local evidence | Staging acceptance |
| --- | --- | --- |
| SEC-01 | Base net9.0 to HEAD net10.0 with EF 10.0.16 on disposable PG16, 22 IDs, NONE, 8/8 compatibility probes. NuGet audit reports no vulnerable packages for seven projects. | Accepted. Running digests match Staging CD 49306695314 on `a2b17fc0`, backend connects as `tomari_runtime`, 22-ID schema unchanged. |
| SEC-02, SEC-16 | The AI image passed readiness and real checkpoint inference as UID 10001 with a read-only root. Torch 2.14.0 CPU and torchvision 0.29.0 CPU passed pip check. Both versions return zero active PyPI records. Working tree adds `filelock>=4.3.0` and `setuptools>=84.1.0` floors: 64/64 distributions then have zero OSV advisories. `torch`, `torchvision`, and `timm` are pinned; remaining `ai/requirements.txt` entries keep `>=` bounds. | Accepted. AI runs as UID 10001 with a read-only root. Tomato 200, rice 422 `UNSUPPORTED_SPECIES`. Peak 959 MiB, single inference p50 about 6 s on the VM. GSMOCNN model rollback excluded. |
| SEC-03–SEC-06, SEC-08, SEC-13 | Compose assertions passed for all five services with a synthetic production override. Hardened PostgreSQL reopened its test volume. A local AI smoke sample recorded 188% CPU and 651 MiB RAM. | Accepted. Controller and overlay installed, VM backup script kept, five services read-only with `cap_drop: ALL`, internal networks, no published ports, json-file 10m × 3 (no rotation observed yet). Limits set from measured load, no OOM or restart. |
| SEC-07 | No explicit Data Protection, cookie authentication or antiforgery call sites found in application source. The backend gets a private temporary key directory. | Accepted. The same JWT still worked after backend replacement, logout revoked it. |
| SEC-09 | SEC-09A delta applied twice on disposable PG16. Column ACL checked. SCRAM pg_dump and archive listing passed with tomari_backup. age/R2/receipt failures simulated. | Accepted. Restore gate passed, live ACL delta applied with expected denials, fresh backup read back with matching checksum. |
| SEC-10 | On medicines, `tomari_cleanup` receives only `SELECT(image_key)`. Stale upload, populated queue, referenced object, five 42501 denials and deployment lock tested with simulated storage. | Open. `docker compose run --pull never` checked on the VM. Passfile and schedule deferred by the owner. |
| SEC-11 | Trusted and untrusted forwarding scenarios (including 1-hop header without `172.30.60.10`) covered in `TrustedForwardersTests`. | Accepted. Backend receives only the client IP, two client IPs get separate quotas, spoofed header ignored. Both `KnownProxies` kept, see the SEC-11 decision below. |
| SEC-12 | On d60e4050 TestServer passed but real Kestrel returned 401 for the query token. Working-tree fix (`UseWebSockets` before authentication) passes a real-Kestrel regression test and a production-image check directly and through Next.js, with 0 token lines in logs. Next.js standalone error logs stayed clean for synthetic HTTP and WebSocket upstream failures. | Accepted with a residual risk. SignalR 101 through Cloudflare and in the browser, 0 JWT lines in fresh application logs. A failed upgrade logs the token in cloudflared. Archived copies from before the fix not reviewed. |
| SEC-14, SEC-15 | Both pnpm audits report zero findings. Frontend build and lint passed. Node 24.15.0 exposes native WebSocket. | Accepted. Deployed frontend digest matches, SignalR connect and logout revocation exercised. SEC-15 risk accepted until 2027-01-13. |

## Staging CD and maintenance readiness

- [Staging CD](../../../.github/workflows/staging.yml) changes only the display name. Operator Cloud Shell evidence on 2026-12-14 confirms WIF checks `assertion.workflow_ref` against `KayPham05/AgriAI/.github/workflows/staging.yml@refs/heads/main`. Neither the condition nor the attribute mapping uses the display name.
- Rulesets 23984937 and 24791960 and the effective required checks (`ci-gate`, `testcase-gate`, `bug-fix-pr`) have no display-name dependency.
- Window pending. The separately approved restore below ran before the maintenance window. Recheck the running release, receipt and schema for drift before merge. After rollout record the running SHA, image digests, inference, overlay, role checks, backup readback, JWT match count and cron outcome.

## Read-only staging baseline, 2026-12-14 18:17–18:20 +07:00

| Scope | Running release a6ae3b68, before PR #129 |
| --- | --- |
| SEC-12 | Current container logs through 18:18:06, backend 8 matching SignalR lines from 15:27:36 to 15:50:21 with JWT-shaped access_token values. Other four containers 0 matches. See the session check below. Archived copies remain unverified. Require zero new matches on the deployed fix. |
| SEC-01, SEC-02, SEC-14–16 | Three running digests match [publish 49240645515](https://github.com/KayPham05/AgriAI/actions/runs/49240645515) on `a6ae3b6862a88217ff9d6af8d31741d92c88bfc5`. ASP.NET Core 9.0.23, AI UID/GID 0:0, torch 2.8.0+cpu, torchvision 0.23.0+cpu, timm 1.0.32, Next.js 16.4.5. Bundled ws has no version field. See the later source hash comparison. DINOv2 mount read-only, read probe passed again as 10001:10001. |
| SEC-03–06, SEC-08, SEC-13 | Five running, no published ports, zero restarts or OOM flags. Shared default network, writable roots, no explicit cap drops or no-new-privileges, zero CPU and memory limits, json-file without rotation options. Security overlay absent. |
| SEC-09–11 | Expected DB volume present. HTTP configured for tomari_runtime. One successful release event with a well-formed receipt. Five-minute updater scheduled, no expiry entry in this user crontab. Neither installed script explicitly references the security overlay. Verify compatibility before activation and retain the VM backup script. |

Pending checks include live overlay activation and rollback rehearsal, staging authentication across replacement, cleanup configuration and live two-client proxy limits, release inference and telemetry.

## SEC-12 session response, 2026-12-14 +07:00

At 18:24:57 the 8 lines matched 2 sessions. One was already revoked. With operator approval, exactly one active session was revoked at 18:25. Read-only verification at 18:26:02 found 2/2 revoked and 0 active. Both sessions had unexpired JWTs. No token replay or log deletion. This covers only those 8 lines on a6ae3b68.

## SEC-01 and SEC-09 baseline, 2026-12-14 18:27–18:29 +07:00

- **SEC-01** Rechecked a6ae3b68 against [publish 49240645515](https://github.com/KayPham05/AgriAI/actions/runs/49240645515). All three SHA-256 digests matched (backend 0409eb9b7e30, frontend a7f85ab6c20c, AI ea618a197285). Both .NET and ASP.NET Core were 9.0.23. PostgreSQL 16.16 returned 22 ordered EF IDs through MedicineCatalogImages with the [expected digest](../../notes/tomari_security_rollout.md#restore-gate).
- **SEC-09** Read-only checks matched SEC-09A. All 20 public tables belong to agrivision_user. No service role has elevated flags, memberships, public schema CREATE, database CREATE or TEMP. No duplicate service roles or tomari_migrator. After GET /api/plants, 1/1 backend DB sessions used tomari_runtime. The DB probe specifies that role and SCRAM. HTTP cannot update or delete queue rows.
- **Backup and cleanup** tomari_backup has SELECT only on 20/20 tables and default SELECT for tables and sequences. Its passfile matched one expected entry (0600, directory 0700). Cleanup has lease rights but cannot change object_key or read medicines.image_key or product_name. The image_key grant and cleanup passfile are pending. No dump, restore, cleanup, write probes or grants ran during these checks.

## SEC-01 and SEC-09 isolated restore, 2026-12-14 18:34 +07:00

- Controller verified `pre-deploy/a6ae3b6862a88217ff9d6af8d31741d92c88bfc5-20261214T082513Z-xLlIV5YN.dump.age` at 15:25:14 +07:00. R2 readback (129,616 bytes) matched receipt SHA-256 `2b4689fbf24e46caae3bdc24c4d328b35c0cce73ae0ea9b8fc136f295c47beb8`. Local age decryption and archive listing exited 0 (127,941 bytes, 173 TOC entries).
- `agri215-restore-a6f30a41a6` ran PostgreSQL 16.15 (staging 16.16), network disabled, socket only, tmpfs, no app or workers. Empty template0 database, original owner and three local logins. Single-transaction restore exited 0. All 22 EF IDs matched SHA-256 `df389d0a164539c466a27d5db0be0ff3d018fc89bf38f0ddc6b0ca6c77602cb3`. Verified 20 tables including queue and journal, 8 functions, original ownership and 0 unvalidated constraints. Sample matched 23 medicines, 19 URL pairs, 4 null pairs, 0 image keys, 23 links and 0 orphans.
- Runtime read EF history. Backup dump and listing passed. Cleanup journal reads and lease updates passed. All write probes used rollback. Expected SQLSTATE 42501 counts (runtime / backup / cleanup) were 11 / 6 / 11 before and 11 / 6 / 10 after the isolated [ACL change](../../../database/provision_runtime_roles.sql). Only cleanup SELECT on medicines.image_key was added. Product name reads, medicine writes and queue key edits remained denied for cleanup. Both disposable containers were removed. No plaintext dump file was written.

## SEC-03–06, SEC-08 and SEC-13 preflight, 2026-12-14 +07:00

- **VM 18:36–18:38** · a6ae3b68, Compose 5.8.1. Cron invokes the installed controller every five minutes. It matches the base and omits the overlay. The PR controller orders base, VM production, optional security and generated images. It recreates only AI, backend and frontend. Moving PostgreSQL and cloudflared first cuts their shared network with the old apps. Budget downtime until the apps join the new networks. Rollback must restore networking and settings alongside images.
- **Config only** · Rendered d60e4050 overlay via stdin before active image overrides. Missing TOMARI_RUNTIME_DB_CONNECTION blocked validation. Supplying the existing runtime connection in process memory passed. Same three images and DB volume, read-only AI bind, runtime SCRAM probe, no published ports. Both proxy IPs matched and both subnets avoided observed Docker networks and host routes. Only backend joins both internal networks. All five specify read-only roots, tmpfs, no-new-privileges, drop ALL (PostgreSQL adds five capabilities back), restart always and json-file 10m × 3. CPU and memory limits remain disabled.
- **Backup** · VM script uses base + production exec, protected pgpass via /dev/shm, SCRAM as tomari_backup, dump/list, age, immutable upload and checksum readback. No live backup ran. Local disposable PostgreSQL with the PR overlay and synthetic settings passed empty boot, recreation with preserved volume and row, and the same two-file exec pattern for SCRAM dump/list. Project removed. Verify the installed script end to end after activation.
- **Passive samples** · 2 vCPU, 3,908 MiB host. Max CPU % / Docker MemUsage MiB from five samples per container at 18:36:52–18:37:04 were DB 9.67 / 35.2, AI 16.14 / 424.1, backend 8.29 / 148.0, frontend 31.07 / 129.7 and tunnel 0.48 / 22.62. Cold start, concurrent inference, RSS, latency, limit sizing and live rotation remain open.

## SEC-07, SEC-10 and SEC-11 · 2026-12-14 +07:00

- **VM, 18:43** · a6ae3b68. Backend UID 1654, one Data Protection key file, no mount, no configured trusted proxy entries or automatic forwarded headers. No cleanup CLI process, wrapper or passfile found at the expected paths. No matching entries in the operator crontab, four readable system cron files or listed user/system timers. Other private schedules unverified.
- **Local d60e4050** · 27/27 API tests passed (AuthController, SessionEventsLogging, ImageDeletionWorker, TrustedForwarders). Isolated Docker, PostgreSQL 16 tmpfs with 22 migrations, synthetic accounts and no published ports.
- **SEC-07** · Via Next.js 16.4.5, login and authenticated /me returned 200. After replacing the read-only backend with fresh private tmpfs and a different key file, the same JWT still returned 200. Fresh login passed, logout returned 204 and subsequent /me returned 401. Repeat on the deployed revision.
- **SEC-10** · Miniflare 4.20260730.0 R2 binding with a local HTTPS adapter and 7 synthetic objects. Ran the wrapper’s inner passfile command and observed tomari_cleanup in pg_stat_activity. Missing image_key access returned 42501, exit 1 and no storage calls. After the isolated grant, exit 0, three deletions (expired, stale upload, queued), two history rows retained, live image, fresh upload and medicine reference protected. A referenced job and simulated 403 returned exit 1 with two blocked jobs and both objects intact. No leftover passfile or CLI connection. No Cloudflare API, real bucket or VM cleanup involved.
- **SEC-11 open** · The local Next.js rewrite preserved supplied X-Forwarded-For on GET and POST without appending a hop. With no incoming header the backend probe saw none. Two Docker clients with distinct forwarded addresses each received 400, 400, 429 at a test limit of two invalid login requests per minute. Without the header they shared the exhausted quota. An untrusted direct peer could not change its partition via the header. Verify actual Cloudflare hop order and separate client quotas before changing trusted proxies.

## SEC-14–16 · 2026-12-14 · VM a6ae3b68 and local d60e4050

- **VM 18:53–18:58 +07:00** · Rechecked 3/3 digests against [publish 49240645515](https://github.com/KayPham05/AgriAI/actions/runs/49240645515). The local baseline matched all 64 installed Python package names and versions and the pinned DINOv2 checkpoint hash. No inference ran on staging.
- **Frontend** · pnpm 10.34.5 full and production audits returned zero. SignalR ws 7.5.13 → 7.5.15, Vite 8.3.1 → 8.3.3. Both standalone artifacts contain the same [Next 16.4.5 compiled ws](https://github.com/vercel/next.js/blob/v16.4.5/packages/next/src/compiled/ws/index.js) (SHA-256 af354cb13a11abe910cdbcb70943cb450b01b24f322026ae3f88d428d148395d). The [source manifest](https://github.com/vercel/next.js/blob/v16.4.5/packages/next/package.json) declares 8.2.3. Track [upstream risk](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) separately. Two local proxy upgrades to a stub passed with Node 24.15.0 native WebSocket unchanged and no fallback observed in the module cache.
- **SignalR blocker** · With local Next ba28cb95b621 and API 2fa2cada7438, negotiation succeeded but query-token upgrades returned 401 through Next and directly on Kestrel. Bearer header control returned 101 twice. Only the experimental image 187e6fb96e15 added UseWebSockets before UseAuthentication. It passed handshake, reconnect, logout and rejection of further negotiation, with zero JWT matches in 159 API and 5 Next log lines. PR source unchanged. Add a Kestrel regression test and repeat on the fixed release.
- **CPU audit** · Both local images passed pip check. PyPI version metadata for all 64 distributions showed 3 packages with advisories on baseline and 2 on PR. Torch 2.8.0+cpu → 2.14.0+cpu, torchvision 0.23.0+cpu → 0.29.0+cpu and timm 1.0.32. No active entries for those three PR versions using public release numbers. [filelock 4.2.4](https://pypi.org/pypi/filelock/4.2.4/json) and [setuptools 78.1.0](https://pypi.org/pypi/setuptools/78.1.0/json) remain on both and staging. Review applicability and compatible updates. This checks package metadata only.

Local FastAPI HTTP, 2 CPUs, 3 GiB, two compute threads, one run per image. Each passed 63/63 requests including three initial checks, both tomato endpoints (early blight) and rice 422 UNSUPPORTED_SPECIES. Each timed group repeats one CI sample 20 times. No OOM or restarts.

| Local AI image | Tomato p50/p95 ms | Rice p50/p95 ms | Tomato concurrency 2 p50/p95 ms | Peak process RSS MiB |
| --- | --- | --- | --- | --- |
| a6ae3b68 · 7f17b67401ef | 1594 / 1660 | 1675 / 1720 | 3348 / 3709 | 1000 |
| d60e4050 · 1a93ce71b535 | 1687 / 2408 | 1720 / 1818 | 3192 / 3261 | 1026 |

The old image failed with a read-only root until given tmpfs at /app/ai/models/outputs. Staging creates this directory in its writable layer. Restore prior Compose settings with the old images during rollback. PR ran read-only as 10001:10001 without that extra mount. Repeat single-request latency measurements before sizing. No live performance acceptance or full private fixture rerun.

## SEC-12, SEC-16 and AI recheck · 2026-12-14 19:38 +07:00 · working tree on d60e4050, not committed

- **Root cause** · `OnMessageReceived` reads `HttpContext.WebSockets.IsWebSocketRequest`. That feature exists only after `UseWebSockets`. TestServer supplies its own, and the hub's built-in WebSocket middleware sits after `UseAuthentication`, so on Kestrel the query token was ignored and the upgrade returned 401.
- **Fix** · [Program.cs](../../../backend/src/AgriVision.API/Program.cs) calls `UseWebSockets()` before `UseAuthentication()`. The token is still read only for a WebSocket request to `/api/session-events`. No other change to authentication or logging.
- **Regression test** · `Kestrel_WebSocketQueryToken_ConnectsOnlyForActiveSessionAndNeverLogsToken` in [SessionEventsLoggingTests.cs](../../../backend/tests/AgriVision.ApiTests/Controllers/SessionEventsLoggingTests.cs) uses `KestrelFactory`. Failed before the fix (upgrade 401 at the valid-token step), passes after. It covers no token and bad token (401), valid query token and reconnect (101), query token ignored on plain GET and long polling (401), 401 after logout, and 0 `access_token` or JWT lines in captured logs.
- **Production images, isolated Docker** · PostgreSQL 16 tmpfs, 22 migrations, synthetic account, no published ports. Direct Kestrel and Next.js 16.4.5 gave identical results: no token 401, bad token 401, query token 101, reconnect 101, Bearer header 101, query token on `/api/auth/me` and long polling 401, logout 204, then upgrade and `/me` 401. Log scan: backend 1,206 lines and Next.js 5 lines, 0 JWT-shaped strings and 0 `access_token`. Rejected upgrades through Next.js close the socket, so clients must not reuse that keep-alive connection. Containers and network removed.
- **Python advisories** · The PyTorch CPU index is a stale mirror (filelock 4.2.4, setuptools 78.1.0), so the torch step pulled both. OSV lists 30 advisories for filelock 4.2.4 (fixed 4.2.12 or 4.3.0) and 3 for setuptools 78.1.0 (fixed 78.1.1, 83.0.0, 84.1.0). Applicability: `ai/service` imports neither, uses a local checkpoint with no hub download, and the container has a single user, so the shared-directory lock attacks, Windows/macOS cases and package-index path traversal are not reachable in inference. Treated as version findings and fixed anyway. [ai/requirements.txt](../../../ai/requirements.txt) adds the two floors. Image now has filelock 4.5.3 and setuptools 84.2.1. Only these two of 64 distributions changed, torch 2.14.0+cpu, torchvision 0.29.0+cpu and timm 1.0.32 untouched. `pip check` clean. OSV batch audit of all 64: 0 advisories (public metadata only).
- **AI check** · Checkpoint SHA-256 `255c75d9e26e…b7b7e5b4` matches the value pinned in `dinov2_base_kd.py` and the service verifies it on load. Read-only mount, UID 10001 and read-only root for the PR images, 2 CPUs, 3 GiB, 2 threads. Per image: 3 rounds of 20 tomato, 20 rice and 10 concurrent pairs, 180/180 correct (tomato early blight, rice 422), 0 restarts, no OOM, CPU max about 200%.

| Image | Ready s | Tomato p50/p95 ms | Rice p50/p95 ms | 2 concurrent p50/p95 ms | Peak RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Baseline a6ae3b68 (UID 0, tmpfs outputs) | 9.1 | 1634 / 1734 | 1717 / 1975 | 3090 / 3233 | 998 |
| PR d60e4050 | 10.1 | 1630 / 1750 | 1706 / 1803 | 3136 / 3341 | 1026 |
| PR + floors | 8.1 | 1601 / 1684 | 1698 / 1745 | 3088 / 3382 | 1026 |

  The earlier 2408 ms p95 was a single-run outlier. No latency regression in 60 samples per cell. This is a local laptop run, not VM load.
- **Next.js ws 8.2.3** · OSV lists 4 version advisories (fixed 5.2.x to 8.23.0). Static check of the standalone image: the compiled ws is required only by the dev hot reloader and by `node-environment-baseline.js`, which uses it as a `WebSocket` global only when Node lacks one (Node 24.15.0 has it). The upgrade handler proxies sockets without it. So dormant in production, not patched. pnpm audit clean does not cover it. Track upstream, do not patch the package.
- **Backend tests** · ApiTests 358/358 and IntegrationTests 110/110 with RealCheckpoint and RealR2 excluded, run on the working tree. Unit tests not rerun (no touched code).
- **Not verified** · CI and staging on the new source, Cloudflare in front of Next.js, live revocation event delivery, VM load and sizing. Commit, push and review pending the owner.

## SEC-01–SEC-16 acceptance status · 2026-12-14 19:50 +07:00

Local = isolated Docker or tests on the uncommitted working tree over d60e4050. CI = [run 49271092680](https://github.com/KayPham05/AgriAI/actions/runs/49271092680) on d60e4050, before the working-tree fixes. Staging = real deployment, none done. Neither the runbook nor Jira AGRI-215 maps SEC-03, 04, 05, 06, 08 and 13 to single controls, only to four controls as a group, so those rows are by control. The owner keeps this layout and will sync the ID mapping with Jira later.

| Item | Local | CI | Needs real rollout |
| --- | --- | --- | --- |
| SEC-01 .NET 10, EF 10 | Accepted: 22 IDs on PG16, 8/8 probes, ApiTests 358/358, IntegrationTests 110/110 | Passed on d60e4050 | Yes: digests, ASP.NET Core version, 22 IDs on staging |
| SEC-02 checkpoint and AI image | Accepted: SHA-256 matches pinned value, UID 10001 read-only root, 180/180 inference | compose-smoke passed | Yes: deployed inference, rollback to `a6ae3b68` |
| SEC-03–06, 08, 13 resource limits | Not decided: variables `TOMARI_*_MEMORY_LIMIT` and `*_CPU_LIMIT` default to 0 (off). Local AI peak RSS 1026 MiB, CPU about 200% on 2 CPUs | compose-smoke passed | Yes: measure VM load, then set values |
| SEC-03–06, 08, 13 container privileges | Config accepted: overlay sets `no-new-privileges`, `cap_drop: ALL` (PostgreSQL adds 5 back), read-only roots, tmpfs. PR AI image ran read-only as UID 10001 | compose-smoke passed | Yes: controller ignores the overlay and lacks `TOMARI_RUNTIME_DB_CONNECTION`, then verify effective settings and writes |
| SEC-03–06, 08, 13 network separation | Config accepted: `database` and `inference` internal, `edge` and `web` fixed subnets and proxy IPs, backend on three networks | compose-smoke passed | Yes: moving PostgreSQL and tunnel networks causes downtime, needs window |
| SEC-03–06, 08, 13 log size cap | Config accepted: json-file 10m x 3 on five services, plus `Microsoft.AspNetCore.Hosting: Warning` for the backend | Not covered | Yes: check rotation on the VM |
| SEC-07 Data Protection | Accepted: JWT survives container replacement | Not covered | Yes: repeat on the deployed release |
| SEC-09 DB roles, backup | Accepted: isolated 22-ID restore, 55/55 SQLSTATE 42501, SCRAM dump | Migration Check passed | Yes: SEC-09A ACL delta, live backup readback |
| SEC-10 image cleanup | Accepted: PG16 and Miniflare R2, 7 fake objects, exit 1/0/1 | Worker tests passed | Yes: CLI identity, passfile, schedule, real R2 |
| SEC-11 forwarded headers | Partly accepted: two XFF IPs get separate limits, none share one | TrustedForwarders passed | Yes: real Cloudflare hop order and client IPs |
| SEC-12 token in logs, SignalR | Fix accepted locally: real-Kestrel test red then green, direct and Next.js 0 token lines | Not run on the fix | Yes: new HEAD CI, Cloudflare WebSocket, zero new log matches. Archived log copies still unreviewed |
| SEC-14 frontend dependencies | Accepted: pnpm audits 0 | Passed | Deployed artifact only |
| SEC-15 Next.js ws | Not remediated, risk accepted by the owner until 2027-01-13: ws 8.2.3 has 4 version advisories, dormant on Node 24 by static check | Not covered | Track upstream, no patch applied. Staging check of the deployed artifact only |
| SEC-16 Python and torch | Accepted: floors added, 64/64 distributions without advisories, pip check clean, no p95 regression | Not run on the floors | Yes: VM load, sizing, deployed versions |

Compatibility after the fixes: `UseWebSockets` sits after `UseForwardedHeaders` and CORS and before authentication, so SEC-11 proxy and rate-limit tests still pass (358/358). It adds no setting and no token scope. The two requirement floors touch no torch, torchvision or timm pin and no SEC-02 loading code.

## SEC-15 decision for the owner · 2026-12-14 20:10 +07:00

- **Scope** · Next.js 16.4.5 bundles `ws` 8.2.3 with 4 version advisories (memory exhaustion from pong or small fragments, many-header DoS, uninitialized memory disclosure), all fixed at 8.20.1 or later. Static check of the standalone image: `ws` is loaded only by the dev hot reloader and as a fallback `WebSocket` global when Node has none. Staging runs Node 24.15.0, which has one. The rewrite upgrade handler proxies sockets without `ws`. So it is not reachable in production today. This is static analysis, not a runtime proof.
- **Upstream** · npm `next@16.5.1` (latest) ships a byte-identical compiled `ws` (SHA-256 `af354cb1…8395d`), so upgrading Next.js does not fix it yet.
- **Options** · (1) Accept the risk until upstream ships a patched `ws`, review at each Next.js release, re-check if Node is downgraded or `globalThis.WebSocket` is removed. Recommended. (2) Patch the vendored file: not done, it breaks on every Next.js update. (3) Replace the standalone server: out of scope.
- **Decision, 2026-12-14** · Owner accepts the risk until **2027-01-13**. Reason: `ws` 8.2.3 is used only by the dev hot reloader and as a polyfill when Node lacks WebSocket (Node 24 has it), and Next.js 16.5.1 ships the same `ws` hash. Review again on every new Next.js release and before the expiry date. Upgrade immediately if upstream ships a patched `ws`. No upstream package is edited.

## Independent review, 2026-12-14 20:10 +07:00

- Own review plus `/code-review` medium on the working tree: 0 blocking findings, 6 nits. None changed code. Open nits: query token overrides a Bearer header on upgrade (pre-existing), no `AllowedOrigins` (pre-existing, same default as the hub's own middleware), no open-socket revocation test, floors have no upper bound, `requirements_ci.txt` lacks floors, test has no `ApiCase` trait like its sibling.
- Checked: `UseWebSockets` only adds the WebSocket feature, so no other route changes authentication. The token is read only when `IsWebSocketRequest` and the path equals `/api/session-events`, and a plain GET with the token returned 401. Removing the Hosting log filter made both logging tests fail, then restored (diff has no leftover). New test passed 3 of 3 repeated runs, uses an ephemeral port and per-test disposal.
- Image after rebuild: filelock 4.5.3, setuptools 84.2.1, torch 2.14.0+cpu, torchvision 0.29.0+cpu, timm 1.0.32, `pip check` clean, tensorboard, sklearn, timm and fastapi import. `pkg_resources` is gone but nothing on the inference path imports it. Floors do not conflict with the PyTorch index: it is used only by the torch install step, and `setup_env.bat` and the Dockerfile are the only consumers of `ai/requirements.txt`.

## Follow-up decisions, 2026-12-14 20:25 +07:00

- `ai/requirements_ci.txt` now has the same two floors: the `python-tests` and `ai-checkpoint-tests` jobs install torch from the PyTorch index first, then this file from PyPI, so the floors apply. CI has not run it yet.
- Rerun on the working tree: ApiTests 358/358 and IntegrationTests 110/110 (RealCheckpoint and RealR2 excluded), `git diff --check` clean. Unit tests not rerun.
- Nits left open by decision: query token overrides a Bearer header on upgrade, no `AllowedOrigins` pin, no open-socket revocation test, no `ApiCase` trait, floors without upper bound.

## Maintenance window, 2026-12-14 +07:00

Operator ran each step on the VM, results read from screenshots. Cron was paused (`Paused: 1 Active: 0`, lock free) before the restore gate and stayed paused until acceptance. `local-incompatible` for `a6ae3b68` kept.

| Scope | Result on staging |
| --- | --- |
| Restore gate | `pre-deploy/a6ae3b68…-20261214T082513Z-xLlIV5YN.dump.age`, SHA-256 matched receipt `2b4689fb…47beb8`. Network-less PG16, single-transaction restore exit 0. 22 EF IDs digest `df389d0a…cb3`, 23 medicines, 19/4 URL pairs, 23 links, 0 orphans. ACL 12/12, delta rehearsed, 6/6 denials 42501. Container and plaintext removed. |
| Fresh backup | `manual/a6ae3b68…-20261214T141433Z-TwrWxaGc.dump.age`, SHA-256 `0d80e2c8…2c718`, exit 0 (first R2 attempt 501, rclone retry passed). |
| SEC-09 | Live ACL had no drift. Delta applied as `agrivision_user`, exit 0. Cleanup reads `medicines.image_key`. Cleanup product_name read, medicine write, key update and runtime queue update/delete denied. |
| SEC-03–06, 08, 13 | Controller from `a2b17fc0` installed, `TOMARI_RUNTIME_DB_CONNECTION` added to 0600 `.env`, overlay installed as `docker-compose.security.local.yml`. `config --quiet` passed, 0 published ports, proxy IPs 172.30.61.10 and 172.30.60.10. PostgreSQL recreated with the same system identifier and counts (23 medicines, 9 predictions). Cloudflared recreated, 4 tunnel connections. All five read-only with `cap_drop: ALL`. Resource limits not set. |
| SEC-01, 02, 14–16 | `staging.py update` deployed `a2b17fc0` at 21:31:30, pre-deploy backup `…20261214T143037Z-2B0ExCbq`. Running digests match publish 49306695314. Proxy DB and AI health 200. Tomato 200 early blight (first request 7.3 s), rice 422 `UNSUPPORTED_SPECIES`. Backend connects as `tomari_runtime`. |
| SEC-12 | VM: Kestrel and Next.js 101 with query token, `/api/auth/me` and plain GET 401, all 401 after logout. Public path with Access cookie: 101 for plain, Origin, extensions and both. The first browser attempt at 21:39 failed in cloudflared (`unexpected EOF`) and fell back to long polling. cloudflared was recreated twice after the deploy: first to drop the token the failure had logged, then again as a precaution after the public-path curl test. After that the browser got 101 with no console error. Likely cause, not proven: the tunnel container started before the frontend was replaced. Backend, frontend, AI and PostgreSQL logs 0 JWT matches. The failed upgrade wrote 1 token line to the cloudflared log. That session was logged out and the container log removed by recreation (0 matches after). |
| SEC-07 | After backend recreation the same JWT still connected (101) and kept the 401 cases. Logout revoked it. |
| Cron | Resumed 22:15:33. Poll at 22:20:03 fetched `a2b17fc0`, no redeploy, five containers healthy, no restarts. |

Not checked in this window: SEC-11, SEC-10, log rotation, CPU and memory sizing. See the follow-up below.

## Follow-up checks, 2026-12-14 22:30–22:50 +07:00

| Scope | Result on staging |
| --- | --- |
| Log driver | All five containers `json-file`, `max-size=10m`, `max-file=3`. One file each, largest backend 1.6M, so no rotation has happened yet. |
| SEC-11 | `tcpdump` on the web bridge: backend received `X-Forwarded-For: <client>` only, never `172.30.60.x` or `172.30.61.x`. A spoofed header arrived as `203.0.113.x,<client>`, Cloudflare appends the real IP on the right. Client A (Windows) got `401` ×10 then `429`. Client B (VM egress, different IP) got `401` ×3 inside A's window. A with a spoofed header was still `429` after 41 s. |
| SEC-11 decision | Keep both `KnownProxies`. The overlay loads after the VM override and `${TOMARI_TUNNEL_PROXY_IP:-…}` treats empty as unset, so the tunnel entry cannot be blanked on the VM. The rightmost entry is always the Cloudflare-appended client, so spoofing has no effect. |
| Cleanup runner | Compose v5.8.1 accepts `run --rm --no-deps --pull never -T`. The one-off backend container ran as uid 1654, `/tmp` tmpfs, `mktemp` file `-rw-------`, exit 0, no leftover container. No DB or R2 access. |
| Resources, no limits | 2 vCPU, 3,908 MiB. AI ready in 29.3 s, first inference 13.5 s. Direct FastAPI, tomato image: 1 at a time p50 6.0 s, 2 concurrent p50 11.8 s, 4 concurrent p50 23.4 s max 43.5 s, 21/21 ok. Peak memory AI 959, backend 197, frontend 118, PostgreSQL 34, cloudflared 21 MiB. AI used both vCPUs. No OOM or restart. |
| Resources, limits set | `.env` (backup `.env.before-limits`): AI 1536m / 1.5, backend 512m / 1.0, frontend 384m / 1.0, PostgreSQL 512m / 1.0, cloudflared 128m / 0.5. Total 3,072 MiB. All five recreated, exit 0, DB system identifier unchanged, 23 medicines, health Healthy, 4 tunnel connections. Rerun: 1 at a time p50 5.9 s, 2 concurrent p50 11.3 s, 4 concurrent p50 22.6 s max 34.3 s, 21/21 ok, no OOM or restart. |
| SEC-10 | Not installed. The owner deferred the passfile and schedule to a separate session once staging is stable. The first live run deletes expired R2 objects, so count them read-only first. |
