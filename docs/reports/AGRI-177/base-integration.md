# AGRI-177 — Mobile base integration

2026-11-29. Resolve Draft PR [#84](https://github.com/KayPham05/AgriAI/pull/84) conflicts on `AGRI-177-mobile-account`. Integrate `AGRI-199-initial-mobile-app` at `26aaedba8b76ed11c75bb604bc932c6908db5aa3` into the child branch; do not merge the PR into the integration branch or main. Starting child tip: `dec1682`.

## Resolution

- `login.tsx`: combine the base return-target whitelist with the existing Account alias, registration mode and password-change notice. Keep diagnosis-result and tab return destinations so Guest login-to-save still works.
- `ActionButton.tsx`: retain the base disabled/loading/destructive states and spinner, with the explicit accessible label and busy alias required by account actions.
- `AccountScreen.tsx`: retain verified Guest/User profile, private avatar, error/retry and logout states. Preserve the base Guest Settings/Help callback contract. The base Account tab now renders `AccountFeature` without a duplicate tab bar; the implemented agricultural-profile destination is enabled.
- `tokens.ts`: combine shell/design-system tokens with account tokens. `AuthSessionFlow.test.tsx`: retain the equivalent base mock and all existing assertions.
- Keep the automatically merged base screens/routes/providers and all tests. Reset diagnosis memory and navigation when leaving/changing an authenticated owner, while preserving Guest draft data through login-to-save. This closes a privacy regression reproduced on the combined tree.

## Verification checkpoints

- Before resolution, TypeScript reported the five conflict-marked files (`reactNative/dist/account-merge-red-typecheck.log`).
- Three combined-contract tests failed before wiring: verified User inside the base Account tab, enabled profiles destination, Guest Settings/Help callbacks (`dist/account-merge-integration-red.json`).
- A separate router test reproduced the previous owner's image URI remaining in diagnosis memory after revocation (`dist/account-merge-draft-red.json`).
- Subsequent targeted account/shell/button/login tests passed **27 cases / four suites**; targeted real-router tests passed **eight cases**, including Guest draft preservation, owner-data reset and a single tab bar. The first redirected PowerShell invocation emitted a NativeCommandError despite passing Jest results; final verification uses direct runner output.
- Fresh TypeScript/lint and Expo dependency validation passed. All Node unit files passed **84 cases**, zero failed/skipped; Node branch coverage **91.44%**. Full combined Jest coverage and both Hermes export results are recorded below once execution finishes.

Backend source, migrations, CI workflows and dependency manifests/lockfiles are unchanged from the pre-integration child tip. The earlier backend 233/82/316-case and coverage evidence remains a separate historical run, not a newly executed merge test. No installed packages, generated artifacts, local configuration, uploads or credentials belong in the integration commit. iOS/device runtime acceptance and GitHub Actions are separate from local tests/exports.

## Combined-tree result

Full Jest: **160 passed / 29 suites**, zero failed/skipped (`reactNative/dist/account-base-integration-jest.json`, 134.398 seconds). All prior tests from both parents remain included. Expanded-source Jest coverage: **1908/2811 branches (67.87%)**, **1658/2187 lines (75.81%)**; below the overall 80% target. The denominator now includes the base's diagnosis/history/profile features, so this is not directly comparable with the earlier account-only 78.18% checkpoint. Node coverage remains separate.

Typecheck and lint passed on the final combined source. Online Expo dependency validation passed without dependency changes. Android and iOS Hermes exports passed with the new shell assets/routes. These do not establish phone/iPhone runtime acceptance for the merged tree.

The eight real-router regression cases passed after the owner-boundary fix. Conflict-marked files are resolved by combining both parent contracts rather than discarding one side. Complete the normal merge commit on the child branch and push that branch only; PR #84 remains Draft for lead review. After push, verify the actual GitHub mergeability/checks instead of treating local tests as remote CI success.
