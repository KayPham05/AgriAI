# AGRI-212 - Fix Google login for existing password accounts

- **Owner:** phamtan606 | **Branch:** `AGRI-212-google-login-existing-account` | **Pull request:** pending
- **Report:** [README.md](../../reports/AGRI-212/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Open PR targeting `main` with `bug` label and request backend review from Tran Trung Thong.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-11 11:08 +07:00] Fix Google login linking for existing manual accounts
- **Changed:** `backend/src/AgriVision.Infrastructure/Authentication/GoogleAccountLogin.cs`, `backend/src/AgriVision.Infrastructure/AgriVision.Infrastructure.csproj`, `backend/tests/AgriVision.IntegrationTests/Services/GoogleAccountLoginTests.cs`, `docs/reports/AGRI-212/README.md` - linked verified Google identities to existing active accounts instead of rejecting them, skipped linking for inactive accounts, and added PostgreSQL integration regression tests.
- **Verified:** Red phase confirmed `2/4` failed with the original `InvalidOperationException`; after fix `dotnet test backend/AgriVision.sln --filter "Category!=RealCheckpoint&Category!=RealR2"` passed (`UnitTests: 287/287`, `ApiTests: 332/332`, `IntegrationTests: 111/111`, including `GoogleAccountLoginTests: 4/4`); Unrun/Blocked: `RealCheckpoint` and `RealR2` categories (excluded per repo test rules).
- **Remaining:** Commit changes, push `AGRI-212-google-login-existing-account`, and create the Bug fix Pull Request to `main`.
