# AGRI-188 — Reference medicine list

2026-11-29; implemented on `AGRI-183-mobile-catalog` following the user's explicit approval to include the four list screens and APIs.

**Current status after the related-task extension:** AGRI-189 is now implemented and list rows open its detail route, including after image failure. [Current verification and remaining acceptance](../AGRI-183/catalog-details.md). Wider native/iOS acceptance and review remain open. The paragraph below records the earlier list-only boundary, not the current navigation status.

**DoD: incomplete.** Implemented public server search, single plant/disease filters, pagination, cancellation, stale-result rejection and reference-only copy. List-to-detail navigation requires AGRI-189; the detail screen is outside this extension. No placeholder destination or fake API result was introduced to claim that handoff passed.

Shared source: `reactNative/src/features/catalog/{CatalogList,CatalogFilters,useCatalogList,catalogApi}.ts[x]` and `reactNative/src/app/catalog/`. Actual tests, scope and remaining device limits are in the [AGRI-183 report](../AGRI-183/README.md) and [execution record](../AGRI-183/verification.md). No commit/push or Jira status change was made.

Latest follow-up: [populated HTTP and native QA](../AGRI-183/populated-native-qa.md), including real disposable PostgreSQL fixtures and explicit remaining acceptance limits.

Current 2026-11-29 technical acceptance: [27-case matrix and fresh results](../AGRI-183/acceptance.md). Full platform/accessibility acceptance remains open; prior entries are historical.
