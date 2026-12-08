# AGRI-183 — Public mobile catalog

2026-12-07 [Mobile follow-up delivery checks](mobile-readiness-follow-up.md#local-delivery--2026-12-07) cover the current catalog, trial scan, account, Welcome and session flows.

2026-12-05 [Mobile flow follow-up](mobile-readiness-follow-up.md): Welcome access, filter improvements, diagnosis handoff, bookmarks, sourced guidance, support and the native 404 screen.

2026-12-05 latest refinement: [Compact icon-only category entries](catalog-redesign.md#compact-category-correction--2026-12-05), requested after the photo preview. List/detail imagery remains unchanged; fresh scoped tests and Android/static checks passed.

2026-12-05 approved visual refresh: [Catalog selection, lists and details](catalog-redesign.md). Uses the user-approved three-screen proposal and existing offline content/assets. Fresh 341 tests, static checks, both exports and bounded Android visual checks at 100%/200% passed; iOS runtime remains unrun.

2026-12-05 integration follow-up: [Resolve conflicts with updated mobile base `faf2f9e`](base-conflict-resolution.md), preserving team Home/diagnosis updates and AGRI-183 gestures/support destinations.

2026-12-05 local delivery: [Follow-up commit scope and fresh verification](follow-up-delivery.md). The user now authorizes commits; older no-commit statements below describe their original stages. No new push is requested.

2026-12-05 authenticated recheck: [Standalone Home/Account gesture fix and physical results](navigation-gestures.md#authenticated-recheck--2026-12-05) passed the tab sweep, search retention, list scrolling and read-only Account/Security Back checks while retaining the user's session. Fresh full 335 tests/50 suites, typecheck, lint and Android/iOS exports passed; native busy-state and iOS acceptance remain pending.

2026-12-05 reconnection follow-up: [Physical gesture checks and SDK tab adapter correction](navigation-gestures.md#native-execution--2026-12-05) verified the five tab directions/bounds, Login/recovery/detail Back and vertical list scrolling on Android. Fresh 332 tests/50 suites passed; final typecheck, lint and Android/iOS exports passed. Authenticated gesture acceptance and iOS runtime remain unrun.

2026-12-05: [Navigation gestures follow-up](navigation-gestures.md) implements the user-authorized edge Back and main-tab swipes. Fresh 329 tests/49 suites, typecheck, lint and Android/iOS exports passed. Physical gesture acceptance is pending because ADB no longer lists a handset; bundle success does not establish native acceptance.

2026-12-04 reference refinement: [Current mobile introduction](introduction-alignment.md#current-screenshot-reference--2026-12-04) follows the user's supplied image, with a two-column hero, foliage map and film strip; large text stacks the layout. Normal/200% text inspected on the connected Android phone, then original font scale restored.

2026-12-04: [Native introduction aligned with the first web page](introduction-alignment.md), per the user's explicit selection, using existing photos and sourced crop geography. The offline catalog and prior routing withdrawal remain intact.

2026-12-04 follow-up: [All four catalog categories now use bundled content](bundled-catalog.md#all-categories-offline--2026-12-04-follow-up), including local filters, paging and UUID not-found handling. Future medicine/document records are added through the supplemental JSON and require an updated app bundle. This supersedes the two-category/API exception below.

2026-12-04: [Bundled plant/condition content](bundled-catalog.md) replaces API-backed browsing for these two categories at the user's request; the older API-first evidence below remains historical. Medicine/document and UUID-link contracts remain server-backed.

Branch: `AGRI-183-mobile-catalog`. Base: `origin/AGRI-199-initial-mobile-app` at `26aaedb`. Work started and verified on 2026-11-29. No commit, push or PR was requested for this work.

**DoD: incomplete for full acceptance.** S26, the four public lists and four detail screens (AGRI-183–191) are implemented on this branch. The user subsequently authorized the related detail tasks. Populated medicine/document behavior has now passed real HTTP/PostgreSQL QA fixtures and bounded physical Android smoke checks. Production catalog-content acceptance, iOS runtime and assistive-technology acceptance remain unrun. Do not infer full Jira acceptance from the bounded QA checks.

## Implementation and design

- S26 routes its four entries to `/catalog/plants`, `/catalog/diseases`, `/catalog/medicines`, `/catalog/documents`. No login gate, aggregate search/API, admin menu or catalog mutation was added.
- The user explicitly approved implementing AGRI-184, AGRI-186, AGRI-188 and AGRI-190 on this branch. Plant/disease search filters the downloaded collection, including Vietnamese names and original names; clearing search restores the collection without HTTP search/paging parameters.
- Medicine/document search is debounced 350 ms and uses server paging (20 items), independent single-select plant/disease filters, page reset and immediate cancellation/generation checks. Late results cannot replace the current query. A failed next page preserves existing items and retries that page.
- Public transport deliberately has no token/session dependency, omits cookies and rejects redirects. Only public catalog endpoints are used. Invalid configuration, malformed payloads, network errors and deadlines produce retryable error states rather than fake empty success.
- Plant/disease thumbnails use the public catalog image route and fall back to existing icons. Medicine/document rows have no invented image endpoint. No dosage, severity, author, summary or approval badge is fabricated.
- Read [Figma Catalog 10:1875](https://www.figma.com/design/ibSKbIbZ2yHdo9HQH3Qz5S?node-id=10-1875) through design context plus screenshot. App-shell metadata had no separate four-list frames; lists compose the existing native tokens and primitives. Existing approved green tab styling is retained. Fonts remain the existing system fallback; Manrope acceptance is outside this change.
- Follow-up: read [KnowledgeDetail 10:2199](https://www.figma.com/design/ibSKbIbZ2yHdo9HQH3Qz5S?node-id=10-2199) through design context and screenshot. Implemented native detail headings, back target, scrollable content, real/missing fields, safe sources and public relationship paging. [Detail implementation and current evidence](catalog-details.md).
- Existing `sprout`, `bug`, `pill`, `file-text`, `chevron-right` PNG assets are non-empty 72×72 exports, rendered at the Figma 24 logical icon size in 56 logical thumbnail slots. No new dependency, manifest/lockfile change, static imagery or temporary Figma URL was added.
- Physical font-scale testing exposed one-line tab-label truncation. Shared `ShellTabBar` now wraps labels, aligns icons and keeps indicators at the bottom without limiting font scaling. `FilterSheet` adds opt-in single selection; existing multi-select behavior remains covered.

Source: `reactNative/src/app/(tabs)/catalog.tsx`, `reactNative/src/app/catalog/*.tsx`, `reactNative/src/features/catalog/`, `reactNative/src/components/ui/{FilterSheet,ShellTabBar}.tsx`. Tests: `reactNative/tests/component/{CatalogNavigation,CatalogList}.test.tsx`, `reactNative/tests/unit/catalogApi.test.ts`, `reactNative/tests/integration/catalogPublicApi.test.mjs`.

## Verification

User-authorized same-branch extension after the push: [AppShell missing destinations](appshell-follow-up.md). Integrated the account baseline without committing and added Notifications, Device Settings and Help. This extends the original catalog-only scope explicitly; see the current verification and merge state in that report.

The user subsequently authorized a local commit (without push). [Pre-commit checks and delivery scope](commit-validation.md) record the fresh checks; earlier statements about no commit authorization describe previous stages.

Latest user-requested [technical acceptance matrix: all 27 required cases](acceptance.md), including fresh 157-test coverage, project and populated-QA HTTP results, TalkBack limitations, source-browser handoff and cleanup. This is the current acceptance decision; prior sections retain their historical execution context.

List-stage evidence and actual command results: [verification.md](verification.md). Current expanded-scope evidence: [catalog-details.md](catalog-details.md). Generated runner JSON, coverage, screenshots and UI dumps remain in ignored `reactNative/dist/`; they are not Git deliverables.

Photo follow-up requested by the user: [web/mobile image parity](catalog-photo-parity.md). Mobile now includes the web's crop/leaf reference photos with backend-image priority and explicit public crop/condition matching. Statements above about adding no static imagery describe the earlier implementation stage.

Subsequent detail-load incident: [USB connectivity diagnosis and fresh native/API checks](usb-detail-connectivity.md). Restored lost USB API/Metro mappings; all 10 plant and 44 disease details passed the expanded real HTTP regression.

| Acceptance boundary | Evidence / limit |
| --- | --- |
| S26-T1: four Guest category destinations | Four route-boundary component tests require enabled controls and exact public destinations without a session provider. Physical signed-in smoke opened all four destinations. Full Guest/native traversal was not run. |
| S26-T2: public routes for signed-in users | Transport has no auth dependency; request assertions check no Bearer/cookie forwarding. Four real anonymous public API contract tests passed. |
| S26-T3: large text | Physical Android S26 at 100% and 200%; scrolled content and all tab labels remain readable after the wrap correction. Plant list long scientific names also inspected at 200%. Other list/keyboard/font combinations and iOS remain unrun. |
| S27/S29 collections | Component tests cover name filtering/clear, fallback names, Healthy metadata, no-results, thumbnail failure and network retry; no fake server search. The follow-up connects rows to S28/S30, including after image failure. |
| S31/S33 paged lists | Controlled HTTP tests cover public route/query contract, paging, replacing old pages, late response rejection, single filter selection, load-more retry, and absent document summary/author fields. Physical project backend currently returns empty public medicine/document catalogs; populated real-data UI acceptance remains unrun. |

## Workspace and limits

Latest follow-up: [populated HTTP and physical Android QA](populated-native-qa.md). This supersedes the earlier empty-catalog test limitation with isolated PostgreSQL fixtures; it does not imply acceptance of production content or iOS/screen-reader behavior.

The root checkout and AGRI-177 worktree were preserved. A separate VS Code window was opened on `E:/AgriAI/.cache/AGRI-183`. Git upstream tracking to the base was removed from the new local branch to avoid confusing it with a delivery branch.

Dependency installation against the unchanged lockfile was stopped because local cache enumeration was unusually slow. Ignored `.tools` and `node_modules` junctions reuse the already installed AGRI-177 toolchain; its source remains clean. Expo's online dependency check passed. A clean isolated dependency install remains desirable for delivery; no packages are committed.

The physical device was temporarily set from font scale 1.0 to 2.0 and restored to 1.0. Preview uses USB reverse ports 8096/5080 and the real project backend at `http://127.0.0.1:5080`; no application DB migration, seeding, account mutation or catalog mutation was performed. GitHub Actions was not triggered or accepted by these local results.
