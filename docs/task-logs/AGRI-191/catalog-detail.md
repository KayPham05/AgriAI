# AGRI-191 — Knowledge document detail

- 2026-11-29, `AGRI-183-mobile-catalog`: implemented restricted native text, safe source links and public relation-ID resolution without confusing pair IDs with disease IDs; connected the list handoff.
- Shared fresh verification: 142 Jest tests passed; static checks and both native bundle exports passed. Real HTTP suite: 6 passed / 2 explicit skips; physical Android smoke covered available plant/disease details and document 404.
- [Task report](../../reports/AGRI-191/README.md), [exact evidence and remaining acceptance](../../reports/AGRI-183/catalog-details.md). No commit/push or Jira transition.

- 2026-11-29: populated isolated PostgreSQL/API follow-up: shared HTTP suites 14 passed, 0 skipped. Physical Android execution and remaining limits: [QA evidence](../../reports/AGRI-183/populated-native-qa.md). Earlier results above remain historical.

- 2026-11-29 requested acceptance: fresh shared Jest 157 passed; project HTTP 8 passed/2 skipped; populated isolated HTTP 14 passed; both platform exports passed. Scope and remaining native/content limits: [acceptance matrix](../../reports/AGRI-183/acceptance.md). No commit/push.
