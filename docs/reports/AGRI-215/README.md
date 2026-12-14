# AGRI-215 · Tomari staging security

- Branch `AGRI-215-tomari-staging-security` from `1b4e31d6`. Status **Ready for PR**.
- Scope **SEC-01–SEC-16** from the 14 December handoff.
- Evidence in the [task log](../../task-logs/AGRI-215/AGRI-215-tomari-staging-security.md). Staging acceptance follows the [rollout guide](../../notes/tomari_security_rollout.md).

| Scope | Local evidence | Staging acceptance |
| --- | --- | --- |
| SEC-01 | ASP.NET Core and .NET 10.0.16 in the final local image. NuGet audit reports no vulnerable packages for seven projects. | Verify published digest. The isolated smoke passed Next.js, API, PostgreSQL and real AI. |
| SEC-02, SEC-16 | The AI image passed readiness and real checkpoint inference as UID 10001 with a read-only root. Torch 2.14.0 CPU and torchvision 0.29.0 CPU passed pip check. Both versions return zero active PyPI records. | Compare deployed inference, runtime versions, memory and latency. |
| SEC-03–SEC-06, SEC-08, SEC-13 | Compose config assertions passed for all five services. Hardened PostgreSQL reopened its test volume. A local AI smoke sample recorded 188% CPU and 651 MiB RAM. | Set CPU and memory limits after measuring staging load, then check rotation, filesystem writes, restart and network isolation. |
| SEC-07 | No explicit Data Protection, cookie authentication or antiforgery call sites found in application source. The backend gets a private temporary key directory. | Verify workflows across container replacement. |
| SEC-09 | Existing and new table grants, denied schema or temporary table creation and history writes, and read-only backup validated on isolated PostgreSQL. | Switch the live role after backup. The isolated API was observed using agrivision_runtime. |
| SEC-10 | Staging cleanup command prepared with the shared deployment lock. The migration and expiry integration group passed with its local storage fixtures. | Verify timer coverage and exercise cleanup against an isolated R2 bucket. |
| SEC-11 | Trusted and untrusted forwarding scenarios passed with an isolated test host. | Compare limits for two independent client IPs through the staging proxy chain. |
| SEC-12 | Backend WebSocket regression passed. Next.js standalone error logs stayed clean for synthetic HTTP and WebSocket upstream failures. | Validate fresh logs through Cloudflare and complete old-log/session response. |
| SEC-14, SEC-15 | Both pnpm audits report zero findings. Frontend build and lint passed. Node 24.15.0 exposes native WebSocket. | Confirm the deployed standalone artifact and exercise reconnect and revocation. Track the upstream vendored fallback. |
