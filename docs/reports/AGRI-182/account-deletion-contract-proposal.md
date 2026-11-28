# AGRI-182 — Account deletion contract proposal

Implementation update — 2026-11-29: the user-authorized anonymized-history option is now implemented and exercised with isolated PostgreSQL/SMTP/dev-R2 and Android QA. See the [implemented contract, evidence and activation requirements](account-deletion-implementation.md). Earlier proposal/status text below is historical; this is not a deployed-project API or backend-lead approval.

## User decision — 2026-11-28

The user selected **retain anonymized history**. This supersedes the full-history purge proposed below. Implementation and integration acceptance are still pending; this decision is not evidence of a deployed deletion API or backend-lead approval.

Retain classification facts (plant/disease reference, confidence and prediction details) after removing ownership. Remove profile associations and snapshots that can contain personal text. Delete avatar and private image objects; retained history must have no usable image path, storage object ID or link back to the deleted user/profile. Remove credentials, identities, sessions, action tokens, personal notifications and agricultural profiles. Preserve public catalog data and audit action/time with deleted-user references removed. Do not expose retained anonymous history through another user's owner APIs.

The implementation must verify all identifying fields, including result snapshots and image records, rather than relying only on the existing UserId foreign-key SetNull behavior. Exact storage completion and retry behavior below remain implementation requirements.

The user requested completion beyond the original backend-blocked mobile task. This document makes the missing data and reauthentication decisions reviewable; it does not establish a deployed endpoint or authorize deleting any existing account during tests.

## Implementation requirements

- User-only self-service: derive the owner from the current authenticated session. Reject Guest/Admin and foreign IDs; never accept an arbitrary user ID in the body.
- Require a fresh, single-use eight-digit email challenge with a distinct `AccountDeletion` purpose. Login/password-change/2FA codes cannot substitute. This same fresh email verification supports password and Google-only users, including accounts with 2FA; whether additional provider reauthentication is mandatory must be approved.
- Delete credentials/identities, sessions, action tokens, avatar, agricultural profiles, private image objects and personal notifications. Retain anonymized prediction facts/details as selected above. Revoke every session. Do not change public catalog content or another user's records.
- Proposed audit treatment: preserve operational audit records with user references and personal snapshot fields anonymized. Retention and exact anonymized fields require approval; current FK `SetNull` alone does not establish that policy.
- Treat storage and database completion explicitly. R2 deletion and PostgreSQL cannot share an atomic transaction. A durable request must record progress and retry failed object cleanup; report completed only after private-object and DB deletion are confirmed. Before completion the mobile client retains its session and can display pending/failed status. On failure, do not claim deletion or substitute logout; document any already-completed irreversible object removals.

## Proposed endpoints, pending approval

| Method/path | Input | Result |
| --- | --- | --- |
| POST `/api/users/account-deletion/code` | none; authenticated owner | challenge ID; use existing server-owned expiry/cooldown |
| POST `/api/users/account-deletion/code/resend` | challengeId | replacement challenge ID; invalidate the prior one |
| POST `/api/users/account-deletion` | challengeId, code, acknowledgedImpact | accepted request ID or a verified final result; never fake 204 |
| GET `/api/users/account-deletion/{requestId}` | owner-bound request ID | pending/failed/completed, with no credentials/private storage URLs |

The completion/read-after-revocation response mechanism must be defined before implementation so the client cannot get stuck with an unauthenticated poll after successful deletion. No invented `DELETE /users/me` route is used.

## Acceptance matrix for implementation

1. Missing/malformed/expired/consumed/wrong-purpose code cannot delete; no metadata or storage changes.
2. Wrong owner/Guest/Admin cannot issue, inspect or confirm someone else's request.
3. Replacement codes invalidate prior challenges; server controls 429/503 and retry behavior.
4. R2/DB failure does not report completion; durable progress survives retry and process restart.
5. Concurrent login/upload/deletion cannot recreate a session or orphan private objects after completion.
6. Real isolated PostgreSQL + controlled SMTP verify state transitions; explicit real-storage fixture verifies object deletion with owned synthetic keys only.
7. Mobile confirmation/reauth/loading/failure/completed states use actual responses. Clear SecureStore/cache/protected navigation only after confirmed completion.

Until the data/reauth/retention and completion contract above is approved, existing production deletion remains unavailable. The already-implemented UI previews are not deletion acceptance.
