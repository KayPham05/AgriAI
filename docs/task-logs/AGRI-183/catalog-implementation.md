# AGRI-183 — Mobile catalog

- 2026-11-29 local delivery: user authorized commit only. Fresh Jest 157/157, typecheck/lint, Expo dependency check and commitlint checks passed; scoped source/assets/tests/reports prepared for `feat(mobile): AGRI-183 implement public catalog browsing`. API/native/export limitations remain in [acceptance](../../reports/AGRI-183/acceptance.md); [commit validation](../../reports/AGRI-183/commit-validation.md) records the staged/secret checks. English PR description targets AGRI-199. No push or Jira Done action.

- 2026-11-29 requested acceptance: mapped all 27 required cases; fresh Jest 157/157, project HTTP 8 passed/2 skipped (empty medicines/documents), populated real PostgreSQL/API QA 14/14; Android/iOS exports passed. Native source URL handoff to Chrome verified. TalkBack focus observed but exact activation/speech acceptance remains partial; iOS runtime blocked without hardware. QA resources removed and device settings restored. [Acceptance and coverage](../../reports/AGRI-183/acceptance.md). No commit/push.

- 2026-11-29 detail-photo fix: constrained shared crop/disease detail photos to available width and a 220 logical-height `contain` frame. Two regression cases reproduced the missing height before the fix; full Jest 157/157, typecheck/lint passed. Android screenshot inspected; native bounds automation was inconclusive during navigation. [Evidence](../../reports/AGRI-183/catalog-photo-parity.md#detail-photo-sizing-follow-up--2026-11-29). No commit/push.

- 2026-11-29 USB launch recovery: reproduced hanging ADB, restarted SDK ADB, restored 8096/5080 and reopened Expo without clearing storage. Main Catalog and all four entries confirmed in native UI; Metro/manifest/project API HTTP 200. [Diagnostic evidence](../../reports/AGRI-183/populated-native-qa.md#subsequent-usb-launch-recovery--2026-11-29). No application-code or DB changes.

- 2026-11-29 QA follow-up: added isolated Docker/PostgreSQL fixture and populated HTTP/native helpers under `reactNative/tests/{integration,e2e}`. Fresh HTTP 14/14, Jest 155/155, typecheck and lint passed. Native 200% diagnostic and cleanup status: [current QA report](../../reports/AGRI-183/populated-native-qa.md). No commit/push.

- 2026-11-29: created `AGRI-183-mobile-catalog` from base 199 at `26aaedb` in a separate worktree; preserved the prior account branch and root checkout.
- Connected the Figma S26 categories and the user-approved four public lists (AGRI-184/186/188/190), including search, filters, paging, cancellation, fallback images and retry. Corrected tab-label clipping found at Android 200% text.
- Verification and actual results: [technical report](../../reports/AGRI-183/README.md), [execution record](../../reports/AGRI-183/verification.md).
- Remaining: detail-navigation dependencies, broader device/iOS acceptance and review. No commit or push made for this task.

## Related details follow-up — 2026-11-29

- User authorized AGRI-185/187/189/191 on this branch. Added four detail routes, real fields/missing states, public paged relationships, safe sources and restricted native document text; list-to-detail handoffs are now connected.
- Fresh verification: 142 Jest tests passed; typecheck/lint and Android/iOS exports passed; real public HTTP suite 6 passed / 2 skipped because medicine/document catalogs are empty. Android smoke covered plant/disease details and document 404.
- [Current evidence and remaining acceptance](../../reports/AGRI-183/catalog-details.md): populated medicine/documents, wider native/iOS checks and review remain open. No commit/push.

## Web photo parity — 2026-11-29

- Fixed the missing local-reference layer: added mobile derivatives of the same 14 crop and 71 supplied leaf images used by web, kept backend-image priority, and matched public crop+condition identities without generating catalog records.
- Fresh verification: 155 Jest tests passed, static checks passed; asset/hash/size audit verified 85 images and matched 58/59 current public classes. The remaining orange multi-condition class has no corresponding source photo and keeps explicit missing-image handling.
- [Photo evidence and acceptance limits](../../reports/AGRI-183/catalog-photo-parity.md). Native review for these new photos is not yet run; no commit/push.

## USB detail-loading incident — 2026-11-29

- Diagnosed the reported detail-load error: the phone became offline and lost API/Metro reverse mappings. Restored ports 5080/8096; real plant and disease detail views loaded again on Android.
- Added reconnect instructions and broadened the live integration regression to all current 10 plant / 44 disease details. Fresh HTTP suite: 8 passed / 2 explicit skips; targeted lint and diff check passed.
- [Evidence and limits](../../reports/AGRI-183/usb-detail-connectivity.md). No production behavior/DB changes, commit or push.
