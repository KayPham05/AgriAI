# Web/mobile catalog photo parity — 2026-11-29

Branch `AGRI-183-mobile-catalog`; uncommitted work. Scope: AGRI-184/185/186/187 list/detail imagery. The user reported that mobile lacked the plant/leaf photographs visible on the web.

## Cause and implementation

The earlier mobile implementation only attempted `/api/catalog/{kind}/{id}/image`. The project API has no uploaded photo for many records. Web catalog code additionally uses `frontend/src/data/cropPhotos.ts` and `leafPhotos.ts`, backed by supplied local photos. Mobile had not implemented that reference-photo layer.

- `reactNative/scripts/sync-catalog-photos.mjs` reads the existing web mappings and creates **14 crop / 71 leaf** mobile derivatives, with matching static Metro registrations in `catalogPhotoAssets.ts`. Web originals are unchanged. Images preserve aspect ratio, are not enlarged, have a maximum dimension of 1280, and use WebP quality 82. Total photo payload: **7,215,768 bytes**, rather than importing the approximately 165 MB originals.
- `reactNative/assets/catalog/manifest.json` records source paths, original/output SHA-256 hashes and byte lengths. These are UI reference assets, not a training dataset, new diagnostic records or generated substitute photographs. No runtime dependency was added; the maintenance script reused the web toolchain's already installed Sharp through an explicit local module-path argument.
- `catalogPhotos.ts` resolves the web's Vietnamese/legacy crop aliases. Disease photos require an active **public pair**, the correct `diseaseId` and an explicit crop+condition `className`. Shared disease names alone never select a leaf. Healthy leaves and the existing source-photo aliases are matched explicitly; the abbreviated tomato `Nhen_do` matches the supplied `Nhện đỏ gây hại` photograph.
- `CatalogPhoto.tsx` prefers the matching same-backend uploaded-image path when provided, falls back to the bundled reference when missing/failed, and handles failure of both. No arbitrary external/private image URL is followed. Detail photos retain their aspect ratio; list thumbnails crop only within their fixed thumbnail slot.
- List/detail transports now preserve the original photo name and `imageUrl`. Disease lists use one paginated public relation scan per mounted list, rather than per-row requests. Relation errors have an independent retry and do not disable the list. Detail photos reuse the relation pages already loaded for that detail.
- The web's exact `LEAF_PHOTO_NOTE` accompanies leaf illustrations, without implying professional verification or content approval. Existing missing-image UI remains for unknown crop/condition identities.

## Mapping and asset audit

The local ignored `reactNative/dist/audit-photo-assets.cjs` checked each source/output hash and used the installed Sharp to confirm non-empty WebP dimensions no larger than 1280. It ran the production photo selector (with static image requires resolved to their real file paths) against the project's public pair response. This audits identities and asset presence, not botanical/diagnostic accuracy.

Initial audit: **85 assets verified**, 57/59 public classes matched. A regression test reproduced the missing abbreviated tomato spider-mite alias; the correction adds the matching supplied tomato photograph. `Cam___Mac_nhieu_benh_cung_luc` has no corresponding source photo in the web mapping and deliberately remains without a substituted leaf.

Final audit after the alias correction: **85 assets verified / 7,215,768 bytes; 58/59 public classes resolved**. The unmatched class is only `Cam___Mac_nhieu_benh_cung_luc`. The production selector was tested against each individual public pair, so one crop's photograph cannot satisfy another crop's class in this audit.

## Verification and limits

Targeted tests cover crop aliases, crop+condition identity, healthy leaves, rejecting unrelated/inactive/missing pairs, matching backend image paths, remote→reference→missing fallback, reference notes and public relation pagination without per-row requests. Static checks, complete-suite results, fresh bundle results and the final mapping audit are recorded below after execution.

- Final `typecheck`, `lint` and `git diff --check`: passed. Online `exec expo install --check`: passed.
- Final `test:coverage --json --outputFile=dist/catalog-photos-results.json`: **155 passed / 28 suites, 0 failed/skipped**, 57.686 seconds. Earlier runs and the intentional regression failure are not counted as the final result.
- New-module branch coverage: `CatalogPhoto.tsx` **26/27 = 96.29%**; `catalogPhotos.ts` **25/26 = 96.15%**; `useDiseasePhotoPairs.ts` **7/8 = 87.5%**. Global Jest mobile **1,644/2,477 = 66.37%**, below the overall 80% target; no global acceptance claim or coverage-gate change.
- Real public API regression (`AGRI_CATALOG_API_URL=http://127.0.0.1:5080`, Node integration suite): **6 passed / 2 skipped**, 0 failed. The two populated medicine/document cases remain skipped because those public catalogs are empty; image work did not seed or alter DB data.
- Android and iOS exports with all 85 additional image assets passed before the final one-line spider-mite alias correction. The subsequent final exports are recorded after completion below.

Final exports after the alias correction: **Android and iOS passed**, including all new image references. Android Hermes `entry-0fa1fd98096d6d2a0234f4b0d2374866.hbc` (2,816,982 bytes); iOS Hermes `entry-bd8ca162d84d9076062e520ef442e007.hbc` (2,828,972 bytes). No package or lockfile changes. Representative optimized rice crop and brown-spot photos were also opened for visual inspection; the original composition and visible photo attribution/identifier remain intact.

No backend/DB/catalog mutation, web source change, commit or push was performed. Native photo review is pending the user's device-availability reply; prior native checks before this change do not establish photo acceptance. iOS runtime acceptance is still unrun.
# Detail photo sizing follow-up — 2026-11-29

The user reported oversized disease-detail photos extending beyond the phone frame. The shared detail image had percentage width and aspect ratio but no explicit height; bundled image intrinsic dimensions could dominate layout. `CatalogPhoto.tsx` now constrains the outer frame to the available width and uses `theme.catalog.detailPhotoHeight` (220 logical) with `contain`. Plant details share the correction; list thumbnails retain their existing size/crop behavior. Notes and image fallback behavior remain intact.

Two regression cases first failed because image height was undefined. After the fix, the full Jest suite passed **157 tests / 28 suites**, 33.535 s; typecheck and lint exited 0. A physical Android screenshot of the Septoria detail was inspected: the complete leaf fits within the compact frame and the content below is visible. An initial automated bounds probe caught a 112px list thumbnail during navigation; the stricter detail-only retry did not locate a stable full-width node. Neither probe is counted as a passing native size assertion; visual evidence is recorded separately. No fresh HTTP/iOS/coverage run was performed for this presentation-only correction. Screenshot remains ignored under `reactNative/dist/catalog-photo-size/`. No commit or push.
