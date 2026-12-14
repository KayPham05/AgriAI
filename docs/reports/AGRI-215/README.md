# AGRI-215 · Tomari staging security

- Branch `AGRI-215-tomari-staging-security` from `1b4e31d6`. Status **Ready for PR**.
- Scope **SEC-01–SEC-16** from the 14 December handoff.
- After merging PR #126, the medicine rollback test now targets the immediate predecessor migration. All 21 PostgreSQL migration integration tests passed locally. Earlier failure on `16d359c0` is recorded in [CI](https://github.com/KayPham05/AgriAI/actions/runs/49241958519/job/151490577293).
- Evidence in the [task log](../../task-logs/AGRI-215/AGRI-215-tomari-staging-security.md). Staging acceptance follows the [rollout guide](../../notes/tomari_security_rollout.md).

| Scope | Local evidence | Staging acceptance |
| --- | --- | --- |
| SEC-01 | ASP.NET Core and .NET 10.0.16 in the final local image. NuGet audit reports no vulnerable packages for seven projects. | Verify published digest. The isolated smoke passed Next.js, API, PostgreSQL and real AI. |
| SEC-02, SEC-16 | The AI image passed readiness and real checkpoint inference as UID 10001 with a read-only root. Torch 2.14.0 CPU and torchvision 0.29.0 CPU passed pip check. Both versions return zero active PyPI records. `torch`, `torchvision`, and `timm` are pinned; remaining `ai/requirements.txt` entries keep `>=` bounds. | Verify UID 10001 read/traverse access on `~/agrivision/ai/models/checkpoints` (or pause auto-deploy) before merge; compare deployed inference, runtime versions, memory and latency. |
| SEC-03–SEC-06, SEC-08, SEC-13 | Compose config assertions passed for all five services. Hardened PostgreSQL reopened its test volume. A local AI smoke sample recorded 188% CPU and 651 MiB RAM. | Sync updated `~/scripts/staging.py` and `~/scripts/backup-postgres.sh` on the VM before installing `docker-compose.security.local.yml`. Set CPU and memory limits after measuring staging load, then check rotation, filesystem writes, restart and network isolation. |
| SEC-07 | No explicit Data Protection, cookie authentication or antiforgery call sites found in application source. The backend gets a private temporary key directory. | Verify workflows across container replacement. |
| SEC-09 | Existing and new table grants, denied schema or temporary table creation and history writes, and read-only backup validated on isolated PostgreSQL. | Switch the live role after backup. The isolated API was observed using agrivision_runtime. |
| SEC-10 | Staging cleanup script (`100755`) prepared with the shared deployment lock. The migration and expiry integration group passed with its local storage fixtures. | Verify timer coverage, install with `install -m 700` (or `chmod +x`), and exercise cleanup against an isolated R2 bucket. |
| SEC-11 | Trusted and untrusted forwarding scenarios (including 1-hop header without `172.30.60.10`) covered in `TrustedForwardersTests`. | Inspect actual `X-Forwarded-For` arriving at backend via Next.js (`next@16.4.5` does not append `172.30.60.10`), trim `KnownProxies__1` if unused, and compare limits for two independent client IPs. |
| SEC-12 | Backend WebSocket regression passed. Next.js standalone error logs stayed clean for synthetic HTTP and WebSocket upstream failures. | Validate fresh logs through Cloudflare and complete old-log/session response. |
| SEC-14, SEC-15 | Both pnpm audits report zero findings. Frontend build and lint passed. Node 24.15.0 exposes native WebSocket. | Confirm the deployed standalone artifact and exercise reconnect and revocation. Track the upstream vendored fallback. |
