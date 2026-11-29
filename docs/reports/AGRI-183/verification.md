# Verification — 2026-11-29

Revision: uncommitted AGRI-183 changes over `26aaedb`. Windows; Node 24.22.3/pnpm 10.34.5 through `reactNative/pnpm.ps1`. Run commands from `reactNative/` using `powershell -NoProfile -ExecutionPolicy Bypass -File ./pnpm.ps1 <arguments>`.

## Execution record

- Red: four S26 route tests failed because the existing catalog entries were disabled. Initial new-list/adapter discovery also failed because the modules did not exist; this is not counted as an executed behavior assertion.
- Green before later additions: 23 catalog tests passed. Single-filter regression then exposed the missing single-selection radio behavior; implementation and the existing FilterSheet multi-select tests passed together (16 tests).
- The first full coverage run passed 111 tests; subsequent behavioral additions passed 113 tests. A later timeout UI assertion failed because the matcher expected an exact partial message. The timeout behavior itself produced the correct longer message; the assertion now matches the timeout meaning and unmounts before restoring fake timers. Final suite results are recorded below after execution; earlier results are historical, not final acceptance.
- `exec node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tests/unit/*.test.mjs`: **58 passed, 0 failed/skipped**. This is the existing Node unit suite; Jest runs the added `.test.ts` adapter cases separately.
- With `AGRI_CATALOG_API_URL=http://127.0.0.1:5080`, `exec node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tests/integration/catalogPublicApi.test.mjs`: **4 passed, 0 failed/skipped** against the running project backend, without authentication. Public plants/diseases and paged medicine/documents DTOs were accepted by the production adapter; unmatched server searches returned empty results. No DB writes were made.
- `typecheck`, `lint`, online `exec expo install --check`: passed. `git diff --check`: passed.
- Final production-source `export:android` and `export:ios`: passed after the tab-label correction, respectively 1,227/1,233 modules and 47/44 assets. Final Hermes output: `entry-7eef36020eff62381bbbe07eb8707ae7.hbc` (2,754,492 bytes), `entry-1b11f41b65bd84cd3de81fc0b2723601.hbc` (2,766,622 bytes). Exports are not native iOS runtime acceptance.

## Physical Android

User authorized the USB test on the connected itel P663LN/Android 13, Expo Go. Opened the preview on port 8096 with the project API through reverse port 5080. UI dumps confirmed the four list headings. Inspected populated plant/disease lists and real empty medicine/document states; no seeded or mocked app content was used for these screenshots.

At font scale 2.0, S26 rows wrap and scroll; the initial tab-label ellipsis was reproduced and corrected. The corrected shared bar displays full wrapped labels with aligned icons. Inspected plant names/scientific names at 200%. Restored font scale to the original 1.0 and returned to Catalog. Evidence: ignored `dist/native-qa/{catalog-100,catalog-200-aligned,plants-200,plants-100,diseases-100,medicines-100,documents-100}.png` and associated UI dumps. These are a bounded smoke/visual review, not a full device E2E suite.

## List-stage final local result

After the last test correction, `test:coverage --json --outputFile=dist/catalog-jest-results.json` passed **115 tests / 24 suites, 0 failed/skipped**, elapsed 30.56 seconds. No console warnings were emitted in this final run. `typecheck`, `lint` and `git diff --check` were executed again and passed afterward.

Branch coverage from the same run's `dist/coverage/coverage-summary.json`:

| Catalog module | Covered / total | Percent |
| --- | --- | --- |
| CatalogFilters | 23 / 28 | 82.14% |
| CatalogList | 36 / 36 | 100% |
| catalogApi | 80 / 89 | 89.88% |
| useCatalogList | 28 / 34 | 82.35% |
| CatalogScreen | 2 / 2 | 100% |

Global Jest mobile branches: **1,387 / 2,179 = 63.65%**, below the repository's 80% component target; this denominator includes the existing untested routes/features. This is not a global coverage acceptance claim, and no baseline comparison was measured. Node's 58 passing tests are separate and were not merged into this Jest coverage figure. Backend, web and Python suites were not rerun because their source/contracts were unchanged.

## List-stage remaining acceptance (before the related-task extension)

The user subsequently authorized and received the four detail implementations. These historical limits are superseded where stated by the [current detail-stage evidence](catalog-details.md).

- Detail routes and list-to-detail actions: AGRI-185/187/189/191, not implemented in the approved four-list extension.
- Real populated medicine/document catalogs, Guest/native traversal, all font/keyboard combinations, TalkBack/VoiceOver and iOS runtime: **Not run**.
- Global mobile coverage target and independent review must not be inferred from individual feature coverage. No mobile coverage gate was lowered or added. GitHub Actions: **Not run for this uncommitted branch**.
