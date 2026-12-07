# AGRI-183 — Approved catalog visual refresh

## Offline catalog search — 2026-12-05

`useCatalogList.ts` updates the input immediately and applies the latest nonblank query 100 ms after the last edit. Clearing the input restores results immediately. Search combines with selected filters and resets pagination to page one. `localCatalog.ts` caches normalized searchable fields and accepts single letters, digits and multiple words in any order. Names rank ahead of matches in descriptions, symptoms, identifying characteristics and other bundled detail text. Searches ignore Vietnamese diacritics and use existing records.

The timing and characteristic regressions failed before implementation. The final five scoped suites passed all 42 tests, including the 99/100 ms timing boundary, one letter, one digit and descriptive terms. The timer test verifies the programmed delay. Device rendering time was not measured.

## List filters — 2026-12-05

Crop lists filter by the bundled crop group. Disease and condition lists combine crop and recorded condition type, including Healthy and Unclassified. Medicine and document lists use their existing crop and condition filters. The shared FilterSheet uses options from the bundled catalog. Selecting All clears that filter. Search and filters combine before pagination, and each change resets to page one. No catalog network requests are used.

Updated `CatalogFilters.tsx`, `CatalogList.tsx`, `useCatalogList.ts` and `localCatalog.ts`. Two component regressions first failed on the missing filter controls. Then 33 tests across four catalog suites passed, including combined filtering, pagination reset and supplemental content. Physical Android was not retested for this change.

## Disease and condition pagination — 2026-12-05

The disease and condition list now uses CatalogPager with five entries per page. Search filters the complete bundled collection and resets pagination. The related plants section in condition details uses the existing four-entry pager when more than four links are available. Detail text and the photo remain on the same screen. The regression first failed on the missing page indicator, then all 39 tests across five catalog suites passed. Physical device checks were not repeated for this change.

## Plant pagination placement correction — 2026-12-05

Pagination is at the bottom of the plant list and the Related diseases and conditions section in plant details. The list displays five plants per page and applies search to all plants before slicing the results. Changing search resets the page. Related conditions display four per page while the plant description remains visible in the same scrollable detail screen. Opening a different plant resets the related page. Single-page results hide the controls.

Source: `CatalogList.tsx`, `CatalogDetail.tsx`, `CatalogRelations.tsx`, `CatalogPager.tsx` and `useCatalogList.ts` under `reactNative/src/features/catalog/`. Fresh checks: 38 tests across five catalog suites, typecheck, lint and Git whitespace checks passed. Physical Android evidence below applies to the earlier placement.

## Detail pagination — 2026-12-05

`reactNative/src/features/catalog/CatalogDetail.tsx` displays one logical page at a time on the existing detail route. The overview carries identification and imagery. Subsequent pages expose content sections and related records. Previous and Next remain below the title and disable at the boundaries. Switching records resets to page one. Long content scrolls within its page.

The new component regression first failed on the missing Previous control. The four catalog suites then passed all 32 tests. The final pager layout passed all eight detail tests. An Android preview revealed that long content could push the initial footer controls down. Moving the controls below the title resolved this on the connected itel. Verified Tomato detail page 1 → 2 → 1 with both controls reachable and only the selected page mounted. Android export passed before the final control relocation. The final layout ran through Expo Go on the phone.

## Compact category correction — 2026-12-05

The user requested icons instead of the two large category photos. All four category entries now use the existing sprout/bug/pill/document icons with the same compact row treatment. Removed unused category-photo dimensions and imports. List/detail photographs, dynamic counts/availability, category routes and the rest of the approved redesign remain intact.

Fresh checks for this correction: 12 tests across CatalogPresentation, CatalogNavigation and ShellScreens passed (6.016 seconds); typecheck, full lint, Android export and whitespace checks passed. Ignored evidence: `reactNative/dist/catalog-icons-results.json`, `catalog-icons-tests.log` and `catalog-icons-android.log`. The earlier 341-test run, iOS export and physical screenshots below describe the preceding design; they were not rerun for this icon-only correction. No commit or push.

2026-12-05, branch `AGRI-183-mobile-catalog`, starting from `45071b1`. The user approved the generated three-screen proposal covering category selection, crop list and crop detail. This is a new authorized design refinement after the previous push, not a claim of pixel identity with the older Figma frames.

## Implementation

- Category selection uses the existing leaf mark, real bundled tomato/leaf photos, two prominent image entries and quieter medicine/document entries. Category availability is derived from the actual bundled collections, including future supplemental JSON additions. Empty collections remain navigable and honestly show “Đang bổ sung”.
- Lists retain virtualization and local search/filter/paging, add a centered Back/title header, category-specific accessible search labels, larger photo rows, scientific-name styling and a visible result count updated by search. Paged counts describe loaded items when another page exists. The disease-photo provenance notice remains in the list footer and detail image caption.
- Details show a bounded photo before the identity block, scientific name/group for crops, clearer section headings/separators and linked related-photo rows. Actual descriptions, missing-field fallbacks, safe sources, medicine warnings and correct plant/disease relation IDs are preserved.
- Crop detail photos use cover inside the existing fixed-height frame. Condition detail photos continue using contain so lesions are not cropped or enlarged beyond that frame. Broken photo fallbacks remain usable.
- Existing native colors, typography, spacing and assets are reused. Catalog-only dimensions are added to theme tokens; a shared `CatalogHeader` keeps list/detail targets consistent. No font scaling cap or fixed text-row height is added. Shared tab navigation, gestures, auth and backend contracts are unchanged.

Affected source: `reactNative/src/features/catalog/{screens/CatalogScreen,CatalogHeader,CatalogList,CatalogDetail,CatalogRelations,CatalogPhoto}.tsx`, `localCatalog.ts` and `src/theme/tokens.ts`. Regression updates live in `reactNative/tests/component/{CatalogPresentation,CatalogNavigation,CatalogList,CatalogPhoto,LocalCatalog,SupplementalCatalog}.test.tsx`.

## Verification

- Three new presentation regressions first failed against the old UI, then passed after implementation. They cover real availability/counts, query/clear count changes and crop identity/related-route preservation. A supplemental-content fixture also verifies that future populated categories do not retain an empty-content label.
- Focused catalog checks: **46 tests / 7 suites passed**, 13.619 seconds, before moving the photo notice into the footer.
- Final typecheck, full lint and Android/iOS exports passed. Local export logs: ignored `reactNative/dist/catalog-redesign-{android,ios}.log`.
- Final full suite: **341 tests / 51 suites passed**, zero failed or skipped, 103.254 seconds; ignored evidence `reactNative/dist/catalog-redesign-results.json`.
- Inspected the required bundled photo/logo paths and nonzero file sizes. No generated preview image or temporary Figma URL is used as a runtime asset.

## Physical Android check

After the user made the device available, ADB reconnected the itel P663LN (Android 13, 720 × 1612, transport 15). Reused the running Metro server on port 8096, restored USB mappings for 8096/5080 and opened only public catalog routes. A fresh Expo launch was required before the first accepted check; attempts while another app was foreground did not establish UI acceptance.

- Normal text: plant search/count, crop identity, bounded 220 dp detail photo and all four category entries passed. Inspected category/list/detail screenshots against the approved direction; runtime assets are the project's original crop/leaf photos, not generated replacements.
- 200% text: explicitly reopened Catalog after Android activity recreation, scrolled to the final category, opened the crop list/detail and reached the information section. Screenshots show wrapped text with reachable content. A notification-obstructed capture was removed and replaced by a clean list-header capture.
- The first large-text probe matched a tab label after recreation had reopened Home; it is preserved as an unsuccessful precondition in `initial-results.json`, not counted as a catalog-layout failure or pass. Corrected checks use category-specific route content before capturing.
- Local evidence is ignored under `reactNative/dist/catalog-redesign-native/`: normal screenshots, `large-results.json`, large-text screenshots and the clean `plants-large-final.png`. Original font scale `1.0` was restored. The temporary device hierarchy was removed; no account/profile/security data was changed.
- Final cleanup verified Catalog at its top with the 14-crop entry and font scale `1.0`. An intermediate restore probe timed out while relying on a deep link to reset route/scroll state; selecting the real Catalog tab and scrolling to the top established the final state. This probe did not change source or invalidate the completed large-text checks.

## Remaining limits

These are bounded visual/navigation checks on one Android device, not exhaustive TalkBack/iOS/keyboard testing. iOS runtime was not available. No dependency install, catalog API call, DB mutation, staging, commit or push was performed for this new refinement. GitHub Actions was not run. Shared tab-bar/Home styling remains outside this catalog redesign.
