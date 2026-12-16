# Related detail tasks — 2026-11-29

The user approved AGRI-185 (S28), AGRI-187 (S30), AGRI-189 (S32) and AGRI-191 (S34) on `AGRI-183-mobile-catalog`, extending the earlier four-list scope. Code remains uncommitted over base `26aaedb`; neither base/main nor AGRI-177 was changed.

## Behavior and affected paths

- `reactNative/src/app/catalog/{plants,diseases,medicines,documents}/[id].tsx`: public routes, validate IDs through the adapter and key detail state by ID. List rows are now accessible actions that open the corresponding detail; an image failure leaves the action available.
- `reactNative/src/features/catalog/catalogDetailApi.ts`: exact public detail endpoints and `/api/plant-diseases` paging, HTTP 404 distinct from failure, cancellation/deadline handling, wrong-record rejection and relationship filter validation. No token, admin endpoint or invented pair lookup endpoint. `tsconfig.json` enables explicit TypeScript import extensions so Node 24 integration tests and Expo can use the same production transport module.
- `CatalogDetail.tsx`: Figma S34 header/arrow/reading layout adapted to native components and existing tokens. Existing `assets/login/back.png` is the same 24-logical arrow treatment; no asset/dependency was added. Real plant/disease images have fallback copy. Missing fields say “Đang cập nhật.”; disease approval appears only for `isContentApproved === true`. Medicine warning, label references and source hostname are shown; no generated dosage/recommendation or medicine/document image endpoint.
- `CatalogRelations.tsx`: paged plant/disease relations open the actual `diseaseId`/`plantId`. Medicine directions and approval remain grouped with their corresponding use; unresolved use directions remain readable. Document `plantDiseaseIds` are matched against public relationship **IDs**, never treated as disease IDs. Unresolved IDs produce no navigation link. Further public pages can be loaded until relevant relations are resolved; failures preserve the main detail and already loaded pairs.
- `catalogContent.ts`: restricted native text rendering removes executable/embedded blocks and HTML tags, preserves readable paragraphs/list entries, decodes entities and leaves plain comparisons intact. No HTML/WebView execution or arbitrary inline-link execution. Source links accept only HTTP/HTTPS, reject control characters/backslashes/credentials, show the actual hostname and handle browser-open errors.

## Tests and actual results

Windows, Node 24.22.3/pnpm 10.34.5 via `reactNative/pnpm.ps1`; unchanged dependency versions reused from the ignored local dependency junction. Run from `reactNative/`:

| Command / evidence | Actual result |
| --- | --- |
| `test:coverage --json --outputFile=dist/catalog-details-results.json` | **142 passed / 26 suites; 0 failed/skipped**, 33.279 seconds. Includes detail transport, restricted text/URL handling, list-to-detail actions, missing fields, separate retry paths, wrong-ID/cancelled responses and 404s for all four categories. |
| `typecheck`, `lint`, `git diff --check` | Passed. |
| `exec expo install --check` | Online dependency check passed. |
| `export:android`, `export:ios` | Passed. Hermes files `entry-2cca9a93508a16a0a730e4160d2a0143.hbc` (2,782,646 bytes) and `entry-7b761080c7c954eb2f6ea0a24b61c15f.hbc` (2,794,691 bytes). |
| `AGRI_CATALOG_API_URL=http://127.0.0.1:5080` then `exec node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tests/integration/catalogPublicApi.test.mjs` | **6 passed, 0 failed, 2 skipped**. Four real public lists and populated plant/disease details plus filtered public pairs passed. Missing-ID requests returned 404 for all four categories; populated medicine/document cases were explicitly skipped because the project backend has no public records in those catalogs. No DB seed/migration/mutation was performed. |

Coverage from this final Jest run (`dist/coverage/coverage-summary.json`):

| New module | Branches |
| --- | --- |
| CatalogDetail | 41/46 = 89.13% |
| CatalogRelations | 48/57 = 84.21% |
| catalogContent | 15/15 = 100% |
| catalogDetailApi | 81/98 = 82.65% |

Global Jest mobile coverage remains below the 80% target: **1,574/2,405 = 65.44% branches**. This expanded denominator is not directly comparable to the earlier list-only run. No gate/exclusion was lowered, and separate Node unit coverage is not merged into this figure. Backend/web/Python source was unchanged; their suites were not rerun. GitHub Actions has not run for these uncommitted changes.

## Physical Android review

After fresh user confirmation, tested the itel P663LN / Android 13 in Expo Go against the project backend through USB ports 8096/5080. A hung ADB server was restarted; this did not clear application data. The initial app instance showed an outdated-route failure, so Metro was restarted with `--clear` and Expo Go reopened. The fresh bundle then loaded the new routes.

Inspected populated plant and disease details, missing-image/content fallbacks, related entries and document 404. Scrolling to the top confirmed the actual plant scientific name/category and disease section layout. Evidence is local/ignored: `dist/native-qa/{plants-detail-top,diseases-detail-top}.png`, associated XML, and `document-404.xml`. This is bounded visual/native smoke, not full E2E acceptance. The phone was returned to Catalog; its font scale was not changed in this follow-up.

## Acceptance matrix and limits

| Task / required cases | Evidence / remaining scope |
| --- | --- |
| AGRI-185 S28-T1/T2/T3 | Relationship requests filter by plantId; related disease actions use diseaseId; missing fields/image fallback and public 404 are covered. Real populated plant detail/pairs passed HTTP and Android smoke. |
| AGRI-187 S30-T1/T2/T3 | Missing sections remain explicit, active status does not imply content approval, paged related plants open plantId. Controlled tests and real populated disease detail/pairs passed. |
| AGRI-189 S32-T1/T2/T3 | Original warning/label/use semantics, unsafe source blocking and 404 with no stale content are covered by controlled tests. Real populated medicine acceptance remains **Not run** (empty public catalog). |
| AGRI-191 S34-T1/T2/T3 | Restricted native paragraphs/lists/entities, safe source handling and public pair-ID resolution are covered. Real document 404 was checked on Android. Populated real document, long-text/font-200 native reading and external browser runtime acceptance remain **Not run**. |

iOS runtime, TalkBack/VoiceOver, all font/keyboard combinations, independent review and GitHub Actions remain **Not run**. These limits keep overall acceptance open; they are not claims that the unrun behaviors failed. No Jira status, PR, commit or push was made.
