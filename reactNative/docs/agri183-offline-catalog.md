# Bundled reference catalog

All four categories use content bundled with the app. Lists, search, filters, pagination, detail pages, illustrations and related links do not need an API origin or make HTTP requests. A record absent from the bundle shows a missing-content state even when its ID looks like a backend UUID. Opening a source link is an explicit handoff to the browser, not a background content request.

`src/features/catalog/catalogContentData.json` is runtime reference content, generated from `frontend/src/data/{plantData,leafPhotos}.ts`. No web imports or image URLs are used at runtime. Existing `assets/catalog/` images are reused. Healthy and photo-only records keep their existing descriptions; missing care information remains “Đang cập nhật.” Content and illustration notes do not imply backend approval or a diagnosis.

From `reactNative/`, using the existing locked toolchain:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ./pnpm.ps1 exec node scripts/sync-catalog-content.mjs
powershell -NoProfile -ExecutionPolicy Bypass -File ./pnpm.ps1 exec node scripts/sync-catalog-content.mjs --check
```

Regenerate after intentional web content edits; review the JSON diff. `--check` detects stale source content using deterministic output and source hashes.

## Adding medicine and document content

Add reviewed content to `src/features/catalog/catalogSupplementalData.json`. Its three arrays are intentionally empty until real content exists. No change to screens, routes, search or filter logic is needed to display additions. Do not edit the generated plant snapshot to add medicine/document records; regenerating it would overwrite those edits.

- `medicines`: required `id`, `productName`; optional `activeIngredient`, `targetUse`, `safetyWarning`, `labelReference`, `sourceUrl`, `plantIds`, `diseaseIds`, `uses`.
- `documents`: required `id`, `title`; optional `content`, `sourceUrl`, `plantIds`, `diseaseIds`, `plantDiseaseIds`.
- `relations`: `id`, `plantId`, `diseaseId`. The plant and condition must exist in the bundled catalog and match that condition's plant. Unresolved relationships do not create navigation links.
- A medicine `uses` entry has `plantDiseaseId` (a relation ID), `labelDirections` (exact reference text), and `isApproved` (explicit source status). Do not infer approval or invent doses. A document's `plantDiseaseIds` also contains relation IDs, not disease IDs.
- `plantIds`/`diseaseIds` use existing local IDs such as `coffee` / `coffee-leaf-rust`. Filters also resolve a record's relation IDs. Use unique, stable IDs for all added records. Links must use HTTP/HTTPS.

`catalogSupplemental.ts` checks JSON record shapes during `typecheck`. Missing optional fields retain honest placeholders. Both supplemental categories use local search/filtering and pages of 20; changing a query resets to the first page. Tests use isolated content-file fixtures to verify future additions; those fixtures are not shipped data.

After adding data, run typecheck, lint, the mobile tests and export, then distribute the updated app. During development Metro can reload the imported JSON. An installed offline app cannot discover later database or file changes without receiving updated content; there is no API, background sync, OTA deployment or direct database connection added here.

This change does not add or restore the shared five-tab routing work withdrawn by the user.
