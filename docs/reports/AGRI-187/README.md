# AGRI-187 — Disease and condition detail

Photo follow-up: [web/mobile image parity and fresh evidence](../AGRI-183/catalog-photo-parity.md). Backend images now take priority over the correctly matched bundled web reference photo; unresolved cases retain missing-image handling.

2026-11-29; user-approved related work on `AGRI-183-mobile-catalog`. Implemented S30: explicit pending sections, server content-approval semantics and paged related plants opened by plantId.

**DoD: acceptance incomplete.** Implementation and controlled behavior tests pass; wider native/iOS checks, populated medicine/document integration where applicable and review remain open. Do not mark Done based on this report alone.

Source: `reactNative/src/features/catalog/{CatalogDetail,CatalogRelations}.tsx`, `catalogDetailApi.ts`, `catalogContent.ts`, and `reactNative/src/app/catalog/*/[id].tsx`. Tests: `reactNative/tests/component/CatalogDetail.test.tsx`, `reactNative/tests/unit/catalogDetail.test.ts` and `reactNative/tests/integration/catalogPublicApi.test.mjs`.

[Shared implementation, test results and acceptance matrix](../AGRI-183/catalog-details.md). No commit, push or Jira status change.

Current 2026-11-29 technical acceptance: [27-case matrix and fresh results](../AGRI-183/acceptance.md). Full platform/accessibility acceptance remains open; prior entries are historical.
