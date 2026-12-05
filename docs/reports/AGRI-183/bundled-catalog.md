# AGRI-183 — Bundled reference content

## All categories offline — 2026-12-04 follow-up

The user clarified that medicines/documents must also avoid API calls and automatically render future supplied content. This supersedes the earlier two-category scope and UUID fallback described below.

- All catalog runtime views now use local data: four lists, search, filters, paging, detail records, relationships and images. Removed the dormant disease relation-scan hook. A missing UUID shows unavailable content and does not fall back to a server. Source links open only after an explicit user action.
- Added `catalogSupplementalData.json` with empty `medicines`, `documents`, `relations` arrays and `catalogSupplemental.ts` for build-time shape checking. There are no invented medicine/document records. Existing supplemental entries will render automatically after content is added and the app receives an updated bundle; no UI logic changes are needed.
- Local medicine/document queries reset pagination on search/filter changes and page in batches of 20. Relations resolve against bundled plant/condition identities before links are exposed. Multiple reference relation IDs do not duplicate plant/condition navigation. Label directions remain visible if a relationship is unresolved; rich text and external schemes remain restricted.
- Changed paths additionally include `CatalogFilters.tsx`, `catalogSupplemental{.ts,Data.json}` and the removed `useDiseasePhotoPairs.ts`. Updated local list/detail/photo tests; new `SupplementalCatalog.test.tsx` uses isolated JSON fixtures to exercise future additions, without shipping them as product content. Legacy HTTP adapter unit tests remain transport-only checks, not runtime behavior or service integration acceptance.
- This is an offline content workflow. It does not subscribe to backend/DB changes or publish OTA updates. Installed devices need updated app content before later additions appear. [Content structure and maintenance](../../../reactNative/docs/agri183-offline-catalog.md).

Fresh verification for this follow-up on 2026-12-04 (all commands use `powershell -NoProfile -ExecutionPolicy Bypass -File ./pnpm.ps1` from `reactNative/`):

| Check | Actual result |
| --- | --- |
| Initial offline regression | 6 new medicine/document/UUID cases failed before implementation; the 5 future-content cases also failed before the local provider was connected |
| Duplicate-reference regression | Failed with duplicate plant/condition links, then passed after de-duplication |
| `test --coverage --collectCoverageFrom=src/features/catalog/localCatalog.ts --collectCoverageFrom=src/features/catalog/useCatalogList.ts --coverageDirectory=dist/all-local-catalog-coverage --json --outputFile=dist/all-local-catalog-final.json` | 284 tests / 44 suites passed; zero failures/skips, Jest 85.917 s. Adapter branches 92.04%; query hook branches 100%; both 100% statements/functions/lines |
| `typecheck`, `lint` | Passed, exit 0 |
| `exec node scripts/sync-catalog-content.mjs --check` | Existing web snapshot parity passed, 14 plants / 80 conditions |
| `exec expo install --check` with `EXPO_OFFLINE=1` | Exit 0, dependencies up to date; Expo warns validation is less reliable offline. No online registry verification claimed |
| `export:android` with `EXPO_OFFLINE=1` | Passed, Hermes `entry-a36d6485af6c0f24e08bfa2b2b83b3c3.hbc` |

The earlier server-UI tests for timeout/retry, stale responses and relationship paging were replaced by local-source cases because those network states no longer exist in catalog UI. Existing standalone transport tests still cover their original adapters. New content-file fixtures verify local pagination limits/reset, filter resolution, automatic rendering, warnings/directions, restricted rich text, invalid source schemes, source handoff failure, unresolved pair handling and de-duplicated links. They are not product data or live integration results.

Ignored artifacts: `dist/all-local-catalog-{final.json,final.log,coverage/,android.log}`. No fresh phone, iOS or assistive-technology run and no GitHub Actions run was performed. Earlier results below are retained as history and do not establish this follow-up's acceptance. No commit/push or unrelated AppShell routing changes; the pre-existing base merge remains uncommitted.

## Scope — 2026-12-04

The user confirmed using the web's existing content to fill mobile lookup pages without API calls during plant/condition browsing. The branch remains `AGRI-183-mobile-catalog`; HEAD `ac9dcb0`, with the earlier base-199 merge and AppShell destination work preserved. No commit or push requested for this correction.

The previous mobile lists/details depended on public API fields. The web also has local templates and photo-only condition entries, so missing API fields left mobile sections unfilled even though reference content existed in the repository.

- Bundle 14 plants and 80 conditions from the web content. Preserve descriptions, scientific names, symptoms, causes, recognition, care and prevention where supplied. Include existing healthy conditions; no invented severity, approval or treatment text.
- Plant/condition lists, search, local detail routes, images and relations use bundled content. No public relation scan for list photos. Reuse existing WebP assets and bounded photo frames.
- Keep medicine/document public API paging/filtering and backend UUID links for existing server consumers. There is no static medicine/document collection in the web data. The app does not send local slugs as server filter IDs.
- Keep the shared routing withdrawal intact. No new dependencies, backend changes, database mutations or new image assets.

Affected paths: `reactNative/src/features/catalog/{localCatalog.ts,catalogContentData.json,CatalogList.tsx,CatalogDetail.tsx,CatalogRelations.tsx,CatalogPhoto.tsx,catalogPhotos.ts,useCatalogList.ts,catalogApi.ts,catalogDetailApi.ts}`, `reactNative/scripts/sync-catalog-content.mjs`, `reactNative/tests/{component/LocalCatalog.test.tsx,component/CatalogList.test.tsx,unit/localCatalog.test.ts}`, and [developer notes](../../../reactNative/docs/agri183-offline-catalog.md).

## Verification

New offline component tests first reproduced missing content with no API origin (4 failed, 1 passed). After implementation, the focused list/offline regression run passed 16 tests across 2 suites. Updated older list expectations to the confirmed bundled behavior; retained HTTP error/retry/timeout assertions on the server-backed document list. Existing HTTP adapter/UUID detail contract tests remain active.

Fresh final checks on 2026-12-04, from `reactNative/` using `powershell -NoProfile -ExecutionPolicy Bypass -File ./pnpm.ps1`:

| Check | Result |
| --- | --- |
| `typecheck`, `lint` | Passed, exit 0 |
| `test --json --outputFile=dist/local-catalog-final.json` | 277 tests / 43 suites passed, zero failed or skipped; Jest 61.455 s |
| `test --runTestsByPath tests/component/LocalCatalog.test.tsx tests/unit/localCatalog.test.ts --coverage --collectCoverageFrom=src/features/catalog/localCatalog.ts --coverageDirectory=dist/local-catalog-coverage` | 11 tests / 2 suites passed; local adapter 100% statements/functions/lines and 92.3% branches |
| `exec node scripts/sync-catalog-content.mjs --check` | Snapshot parity passed: 14 plants, 80 conditions |
| `exec expo install --check` | Online check blocked by network EACCES; offline check exited 0, reports dependencies up to date, warns validation is less reliable offline |
| `export:android` with `EXPO_OFFLINE=1` | Passed; Hermes bundle `entry-f3374abda4516bca1cd3bec38e15dd08.hbc` |

The first full run showed seven outdated API-list expectations; these were updated to bundled behavior or moved to server-backed document scenarios, then the complete suite passed as above. The new offline tests separately prove visible content, navigation and no transport calls, rather than substituting mocked content for a real service integration.

Local artifacts are ignored under `reactNative/dist/`; none are delivery source. Runtime JSON is intentional app content with a deterministic maintenance generator, not a test fixture. No fresh physical-device, iOS export/runtime, TalkBack or GitHub Actions acceptance was performed for this change. No API/database integration was needed or claimed for the bundled path. This is a change to reference-content sourcing, not approval of agronomic content or full native acceptance.
