# AGRI-178 — Edit account and avatar

2026-11-28: authorized on existing AGRI-177-mobile-account alongside related account tasks. Implemented scoped native UI/API behavior. Combined checks: 76 unit and 79 component/router cases passed, real settings API/DB/SMTP 3 cases passed in each of three fresh runs, existing account/recovery regressions passed; typecheck/lint/Expo compatibility and Android/iOS exports passed. Physical settings/picker and external avatar storage acceptance remain Blocked; iOS runtime Not run. No commit/push.

[Scope and execution evidence](../../reports/AGRI-178/README.md).

Final focus-return regression fixed: returning from 2FA re-reads Security state. Fresh full run: 80 cases / 13 suites passed; typecheck and lint passed again. The phone reconnected, but authenticated USB inspection remains Blocked by the automatic approval review usage limit. External avatar storage/iOS runtime/deletion limits remain unchanged.

Latest combined run after development-only deletion previews: 85 cases / 14 suites passed; typecheck/lint passed again. Preview UI is not deletion integration.

2026-11-28 fresh QA: Fresh QA covers persisted names, rejection of 61-character names followed by successful correction, read-only email, and real private dev R2 avatar upload/read/owner isolation. The user separately confirmed changing the avatar on the phone; native image selection is manual evidence. [Execution record](../../reports/AGRI-177/account-functional-verification.md). No commit/push.

2026-11-29: Implemented related AGRI-182 API/mobile deletion with anonymized-history retention; 17 targeted backend/manifest and 26 account adapter cases passed, plus three isolated real dev-R2 deletion runs. Final full/native checks remain in progress after drive disconnects. [Evidence and limits](../../reports/AGRI-182/account-deletion-implementation.md). No commit/push or project-DB activation.


2026-11-29 final: 307 API/105 full Jest cases passed; subsequent 26 backend-boundary and 13 router cases passed separately. Real Android OTP deletion passed after rebuilding QA Metro; dev-R2 deletion passed three fresh fixtures. Typecheck/lint, Expo dependency check, bundles and EF model check passed. iOS/large-font runtime and overall coverage target remain open. [Final evidence](../../reports/AGRI-182/account-deletion-implementation.md). No staging/commit/push or project-DB activation.

Final 401 regression: revoked deletion-session clears private navigation and retains Guest receipt recovery. Full 108 Jest cases/16 suites, typecheck/lint and Android/iOS exports passed. Whole Jest branch coverage 78.18% remains below the overall target. [Final record](../../reports/AGRI-182/account-deletion-implementation.md). No staging/commit/push.
