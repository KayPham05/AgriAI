# AGRI-212 - Google Login Account Linking

- **Status:** Ready for PR
- **Jira:** `AGRI-212`
- **Branch:** `AGRI-212-google-login-existing-account`

## Summary

| Item | Details |
| --- | --- |
| Root cause | `backend/src/AgriVision.Infrastructure/Authentication/GoogleAccountLogin.cs` rejected any verified Google login whose email already existed in `users` with `InvalidOperationException("Email đã có tài khoản AgriAI. Hãy đăng nhập bằng mật khẩu.")`. |
| Fix | Link verified Google identities (`EmailVerified == true` on Gmail/Google Workspace) to existing active accounts by email, preserve `PasswordHash`/`FullName`, backfill `EmailVerifiedAt` if unset, skip linking for inactive accounts, and handle concurrent `UniqueViolation` races safely. |
| Source paths | `backend/src/AgriVision.Infrastructure/Authentication/GoogleAccountLogin.cs`, `backend/src/AgriVision.Infrastructure/AgriVision.Infrastructure.csproj`, `backend/tests/AgriVision.IntegrationTests/Services/GoogleAccountLoginTests.cs` |

## Verification

| Scope | Result |
| --- | --- |
| Red phase (`GoogleAccountLoginTests` before fix) | 2/4 passed, 2/4 failed (`AuthenticateAsync_ShouldLinkAndReturnExistingPasswordAccount_WhenVerifiedGoogleEmailMatches` and `AuthenticateAsync_ShouldNotLinkInactiveExistingAccount` failed with `InvalidOperationException: Email đã có tài khoản AgriAI. Hãy đăng nhập bằng mật khẩu.`) |
| Green phase (`GoogleAccountLoginTests` after fix) | 4/4 passed |
| `AgriVision.UnitTests` | 287/287 passed |
| `AgriVision.ApiTests` | 332/332 passed |
| `AgriVision.IntegrationTests` (`Category!=RealCheckpoint&Category!=RealR2`) | 111/111 passed |
| Unrun / Excluded | `Category=RealCheckpoint`, `Category=RealR2` (excluded per ordinary local/CI backend suite rules) |
