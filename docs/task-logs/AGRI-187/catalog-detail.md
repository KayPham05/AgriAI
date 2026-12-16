# AGRI-187 — Disease and condition detail

Photo follow-up, 2026-11-29: connected the web's corresponding local reference images for this screen, preserving backend priority and crop/condition identity. [Fresh tests and limits](../../reports/AGRI-183/catalog-photo-parity.md); no commit/push.

- 2026-11-29, `AGRI-183-mobile-catalog`: implemented explicit pending sections, server content-approval semantics and paged related plants opened by plantId; connected the list handoff.
- Shared fresh verification: 142 Jest tests passed; static checks and both native bundle exports passed. Real HTTP suite: 6 passed / 2 explicit skips; physical Android smoke covered available plant/disease details and document 404.
- [Task report](../../reports/AGRI-187/README.md), [exact evidence and remaining acceptance](../../reports/AGRI-183/catalog-details.md). No commit/push or Jira transition.

- 2026-11-29 requested acceptance: fresh shared Jest 157 passed; project HTTP 8 passed/2 skipped; populated isolated HTTP 14 passed; both platform exports passed. Scope and remaining native/content limits: [acceptance matrix](../../reports/AGRI-183/acceptance.md). No commit/push.
