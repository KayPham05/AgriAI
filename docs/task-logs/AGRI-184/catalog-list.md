# AGRI-184 — Plant list

Photo follow-up, 2026-11-29: connected the web's corresponding local reference images for this screen, preserving backend priority and crop/condition identity. [Fresh tests and limits](../../reports/AGRI-183/catalog-photo-parity.md); no commit/push.

- 2026-11-29, branch `AGRI-183-mobile-catalog`: implemented collection search by Vietnamese/original/scientific name, clearing search without refetch, fallback name and public thumbnail error handling with the shared native catalog implementation.
- Verification and limits: [task report](../../reports/AGRI-184/README.md), [shared evidence](../../reports/AGRI-183/verification.md).
- Initial remaining work: AGRI-185 detail handoff, broader native acceptance and review. Not marked complete; no commit/push.

## Related-task follow-up — 2026-11-29

- Connected AGRI-185 on the same branch; navigation remains available after thumbnail failure. Fresh shared verification: 142 Jest tests passed, static checks and Android/iOS exports passed; real HTTP suite 6 passed / 2 skipped for empty public catalogs.
- [Current acceptance limits](../../reports/AGRI-183/catalog-details.md). Wider runtime checks and review remain open; no commit/push.

- 2026-11-29 requested acceptance: fresh shared Jest 157 passed; project HTTP 8 passed/2 skipped; populated isolated HTTP 14 passed; both platform exports passed. Scope and remaining native/content limits: [acceptance matrix](../../reports/AGRI-183/acceptance.md). No commit/push.
