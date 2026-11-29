# AGRI-183–191 — Technical acceptance

2026-11-29; branch `AGRI-183-mobile-catalog`, uncommitted working tree. User requested acceptance after the compact detail-photo correction. This is a local technical review, not lead approval, Jira Done, CI success or production release approval.

## Decision

Automated behavior checks pass within the tested boundaries. Full cross-platform acceptance remains open: the user confirmed Android only, with no iPhone/Mac. Project medicine/document catalogs are empty, so populated behavior uses the real backend image with isolated PostgreSQL and explicitly synthetic records. No project catalog was seeded or published to make acceptance pass.

## Required-case evidence matrix

`PASS` below means the stated behavior passed at the specified test layer. Controlled component/transport cases are not represented as native end-to-end passes. Current execution: Jest 157/157; project HTTP 8 passed / 2 skipped; isolated populated HTTP 14/14. Earlier physical-device checks are referenced as historical evidence, not fresh reruns.

| Jira / case | Requirement checked | Result and evidence layer |
| --- | --- | --- |
| 183 / S26-T1 | Guest entries open the four correct lists | PASS: four `CatalogNavigation` component cases without an auth provider; prior Android entry smoke. |
| 183 / S26-T2 | Signed-in catalog still uses public routes | PASS at transport boundary: no session dependency/Bearer/cookies; public HTTP contract. Fresh signed-in native traversal not run. |
| 183 / S26-T3 | Large labels and targets remain usable | PASS for inspected Android 100/200% layout; historical physical evidence and tab-wrap correction. iOS blocked. |
| 184 / S27-T1 | Name search filters the downloaded collection | PASS: `CatalogList` component case; no fake server search parameters. |
| 184 / S27-T2 | Clearing search restores the collection | PASS: same executed component scenario checks restored rows/request count. |
| 184 / S27-T3 | Image failure leaves text/navigation usable | PASS: `CatalogList` error-event and detail-action assertions. |
| 185 / S28-T1 | Related diseases belong to the plant | PASS: exact filtered public HTTP relations and component diseaseId route assertions. |
| 185 / S28-T2 | Missing description/photo has honest fallback | PASS: detail/photo component cases; prior Android missing-field inspection. |
| 185 / S28-T3 | Missing plant shows unavailable and returns to list | PASS: real HTTP 404 plus component back action. |
| 186 / S29-T1 | Vietnamese/original-name search works | PASS: collection-filter component/transport checks. |
| 186 / S29-T2 | Healthy records keep neutral metadata | PASS: component and adapter cases; no invented severity. |
| 186 / S29-T3 | Request error exposes retry without fake data | PASS: executed loading-error/retry component case. |
| 187 / S30-T1 | Null content sections show pending copy | PASS: component missing-section assertions and public DTO behavior. |
| 187 / S30-T2 | False content approval does not show approved badge | PASS: `isContentApproved=false`, `isActive=true` adapter/component cases. |
| 187 / S30-T3 | Related plants page and open plantId | PASS: component page-2 action assertions and exact public relation transport. |
| 188 / S31-T1 | Search retains the public medicine route | PASS: transport assertions and populated real HTTP search, without auth. Signed-in device variant not rerun. |
| 188 / S31-T2 | Changed filter resets page and rejects stale data | PASS: controlled response-order component scenario plus real HTTP exact filter/page contract. |
| 188 / S31-T3 | Empty medicine list adds no invented product | PASS: project HTTP empty catalog; earlier physical Android empty-list inspection. |
| 189 / S32-T1 | Original warning, label and use scope are retained | PASS: component plus populated isolated HTTP exact-field assertions; prior QA Android detail smoke. |
| 189 / S32-T2 | Non-HTTP/HTTPS sources are blocked | PASS: table-driven URL tests plus component with unsafe source and no open action. |
| 189 / S32-T3 | Medicine 404 cannot display another cached ID | PASS: real 404, wrong-ID adapter rejection, unavailable component/back route. Project populated detail skipped. |
| 190 / S33-T1 | New query from page 2 replaces old pages | PASS: controlled stale-response component case and populated HTTP new search page 1. |
| 190 / S33-T2 | Guest/User use the same public document route | PASS at transport boundary: explicit public route with no credential forwarding; real anonymous HTTP. |
| 190 / S33-T3 | No fabricated summary or author | PASS: title-only component assertions and actual DTO mapping. |
| 191 / S34-T1 | Long document scrolls with large text | PASS for isolated content on physical Android at 100/200% in prior native QA; all content retained in fresh HTTP suite. iOS blocked. |
| 191 / S34-T2 | Executable markup/unsafe sources are not run | PASS: restricted-text and URL unit/component tests plus fresh long-document HTTP assertions. |
| 191 / S34-T3 | Unresolved relationship IDs cannot become wrong disease links | PASS: component resolves pair IDs explicitly; isolated real HTTP checks distinct pairId/diseaseId. |

Test sources: `reactNative/tests/component/{CatalogNavigation,CatalogList,CatalogDetail,CatalogPhoto}.test.tsx`, `tests/unit/{catalogApi,catalogDetail,catalogPhotos}.test.ts`, `tests/integration/{catalogPublicApi,catalogPopulatedApi}.test.mjs`. Physical evidence and fixture limits: [populated QA](populated-native-qa.md), [photo correction](catalog-photo-parity.md).

## Fresh execution and coverage

- `pnpm.ps1 test:coverage --json --outputFile=dist/catalog-acceptance-results.json`: **157 tests / 28 suites passed**, 46.244 s.
- Project API at 5080: **8 passed, 0 failed, 2 skipped**, 788.9317 ms. All public plant/disease details checked. Populated medicine/document checks skipped because there are no public records; not replaced by mocks.
- Disposable fixture `agri183-catalog-qa-342e4663` at 15983: **14 passed, 0 failed/skipped**, 874.5485 ms, against the actual backend image and PostgreSQL. 23 public plus one unpublished medicine/document each; exact filters, pagination, warning/label/use, long text and relationships checked.
- Android/iOS Hermes exports passed. Native runtime and bundle export are different acceptance layers.
- Typecheck/lint/dependency check and photo-size regression passed in the immediately preceding correction/QA turns; those results are historical, not rerun by this document.

Branch coverage from the fresh Jest run:

| Catalog module | Covered / total | Percent |
| --- | --- | --- |
| CatalogDetail | 45/50 | 90% |
| CatalogFilters | 23/28 | 82.14% |
| CatalogList | 44/45 | 97.77% |
| CatalogPhoto | 26/27 | 96.29% |
| CatalogRelations | 48/57 | 84.21% |
| catalogApi | 80/89 | 89.88% |
| catalogContent | 15/15 | 100% |
| catalogDetailApi | 83/98 | 84.69% |
| catalogPhotos | 25/26 | 96.15% |
| useCatalogList | 28/34 | 82.35% |
| useDiseasePhotoPairs | 7/8 | 87.5% |
| CatalogScreen | 2/2 | 100% |

Every catalog module with branches exceeds the 80% component target. Generated asset map has zero branches, not a meaningful coverage percentage. **Whole mobile Jest branches remain 1644/2477 = 66.37%, below the 80% target.** No exclusions/gates were changed; Node-suite coverage is not merged. CI currently has backend/frontend/Python checks but no `reactNative` job; no mobile CI acceptance is claimed.

## Native accessibility and remaining work

User authorized a dedicated Android check and confirmed no iOS hardware. TalkBack was enabled and green accessibility focus was observed on the native UI. The first action check stopped when TalkBack's initial TrainingActivity took foreground; no unrelated app was captured. A bounded retry produced screenshots with focus on Catalog and disease-screen controls, but route transitions did not establish the precise intended back/activation sequence. This is **partial TalkBack evidence**, not a full speech, focus-order or activation PASS. Audio was not recorded. Original secure settings (`enabled_accessibility_services=null`, `accessibility_enabled=0`) were restored after each run; font scale remained 1.0.

Remaining: complete TalkBack speech/action acceptance after first-run setup; native iOS/VoiceOver (Blocked: no hardware); lead review; GitHub CI after an explicitly requested commit/push. Real medicine/document editorial acceptance requires approved project content; QA fixtures verify software behavior only. No Jira status, commit, push or PR change was performed.

Fresh Android source-link check passed: tapping `Nguồn: 127.0.0.1` from the populated QA document produced the exact `ACTION_VIEW` intent for `http://127.0.0.1:15983/api/health` in `com.android.chrome/...ChromeTabbedActivity`. This verifies the handoff and URL, not the quality of source content. Own-app screenshot and intent summary remain ignored under `reactNative/dist/catalog-source-acceptance/`.

Final cleanup verified: labelled fixture containers/network removed; QA Metro 8097 stopped; only USB reverse mappings 8096/5080 remain. TalkBack secure settings restored to null/0 and font scale 1.0. Returned to main preview. Backend/project DB kept intact.
