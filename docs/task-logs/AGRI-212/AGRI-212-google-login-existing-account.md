# AGRI-212 - Fix Google login for existing password accounts

- **Owner:** phamtan606 | **Branch:** `AGRI-212-google-login-existing-account` | **Pull request:** [#121](https://github.com/KayPham05/AgriAI/pull/121)
- **Report:** [README.md](../../reports/AGRI-212/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Wait for PR #121 checks to finish and backend review approval from `@kats205` before merging to `main`.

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
