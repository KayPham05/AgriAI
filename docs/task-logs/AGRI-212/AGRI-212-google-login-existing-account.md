# AGRI-212 - Fix Google login for existing password accounts

- **Owner:** phamtan606 | **Branch:** `AGRI-212-bug-google-login-existing-account` | **Pull request:** [#157](https://github.com/KayPham05/AgriAI/pull/157)
- **Report:** [README.md](../../reports/AGRI-212/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Verify web and Android OAuth on staging after deployment.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-11 11:08 +07:00] Fix Google login linking for existing manual accounts
- **Changed:** `backend/src/AgriVision.Infrastructure/Authentication/GoogleAccountLogin.cs`, `backend/src/AgriVision.Infrastructure/AgriVision.Infrastructure.csproj`, `backend/tests/AgriVision.IntegrationTests/Services/GoogleAccountLoginTests.cs`, `docs/reports/AGRI-212/README.md` - linked verified Google identities to existing active accounts instead of rejecting them, skipped linking for inactive accounts, and added PostgreSQL integration regression tests.
- **Verified:** Red phase confirmed `2/4` failed with the original `InvalidOperationException`; after fix `dotnet test backend/AgriVision.sln --filter "Category!=RealCheckpoint&Category!=RealR2"` passed (`UnitTests: 287/287`, `ApiTests: 332/332`, `IntegrationTests: 111/111`, including `GoogleAccountLoginTests: 4/4`); Unrun/Blocked: `RealCheckpoint` and `RealR2` categories (excluded per repo test rules).
- **Remaining:** Commit changes, push `AGRI-212-google-login-existing-account`, and create the Bug fix Pull Request to `main`.

### [2026-12-11 13:58 +07:00] Link PR #121 and retrigger bug-fix PR checks
- **Changed:** `docs/task-logs/AGRI-212/AGRI-212-google-login-existing-account.md` - recorded PR #121 link in the status header and appended this follow-up entry to trigger a fresh `synchronize` run after the `bug` label is already attached.
- **Verified:** Prior PR #121 checks on `92ae067` passed `CI` (`ci-gate`, run `48711104556`), `Testcase workflow` (`testcase-gate`, run `48711104550`), and `Bug fix PR` (`bug-fix-pr`, run `48711107049`); fresh checks triggered on this commit.
- **Remaining:** Await fresh PR #121 checks and `@kats205` review approval, then merge to `main`.

### [2026-12-11 15:40 +07:00] Address PR #121 security review findings from @kats205
- **Changed:** `backend/src/AgriVision.Infrastructure/Authentication/GoogleAccountLogin.cs`, `backend/tests/AgriVision.IntegrationTests/Services/GoogleAccountLoginTests.cs`, `docs/reports/AGRI-212/README.md` - restricted linking to `Role == User`, cleared `PasswordHash` + revoked active sessions + consumed pending action tokens atomically when `EmailVerifiedAt` is null, added best-effort "Đã liên kết tài khoản Google" email notification, and expanded integration regression coverage to 6 cases.
- **Verified:** `dotnet build backend/AgriVision.sln` (0 warnings, 0 errors), `AgriVision.UnitTests` (287/287 passed), `git diff --check` (0 issues); Unrun/Blocked: `AgriVision.ApiTests` & `AgriVision.IntegrationTests` (Docker daemon unavailable locally; delegated to GitHub Actions CI).
- **Remaining:** Push to `origin/AGRI-212-google-login-existing-account`, await green CI and `@kats205` approval, then merge to `main`.

### [2026-12-13 10:18 +07:00] Address PR #121 re-review
- **Changed:** Removed the non-relational branch in `GoogleAccountLogin.cs`. Session and token revocation and identity linking share a PostgreSQL transaction.
- **Verified:** `GoogleAccountLoginTests` passed (6/6) using PostgreSQL via Testcontainers. Full API and integration suites were not run.
- **Remaining:** Commit and push after authorization, then await fresh PR checks.

### [2026-12-24 00:40 +07:00] Preserve existing passwords on Google linking

- **Changed:** Ask for the existing password on the first link for an unverified manual account. Verify both credentials and keep the same account and password. Web and mobile show the retry instructions.
- **Verified:** Docker PostgreSQL Google link tests 6/6, web auth tests 5/5, mobile Jest 35/35 and login transport tests 29/29. Web and mobile type checks and scoped lint passed.
- **Remaining:** Stage the merged changes and use Google OAuth on staging with a test account. The current health request redirects to Cloudflare Access.

### [2026-12-24 10:44 +07:00] Address PR 157 review

- **Changed:** Return HTTP 429 for lockout independently of the Google password-link prompt. Clear password proof when the login flow closes, changes mode, or moves into or finishes OTP.
- **Verified:** Google API 4/4 including 409 and 429, PostgreSQL integration 6/6, web auth 6/6, mobile Jest 36/36, web and mobile typecheck and lint.
- **Remaining:** Verify real OAuth on staging after both fixes reach main and the staging app is rebuilt.
