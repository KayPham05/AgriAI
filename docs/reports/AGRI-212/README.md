# AGRI-212 - Google Login Account Linking

- **Status:** Ready for PR
- **Jira:** `AGRI-212`
- **Branch:** `AGRI-212-bug-google-login-existing-account`
- **Current checks:** Google account integration 6/6, web auth 5/5, mobile Jest 35/35 and login transport 29/29. Staging retest pending deployment.

## Summary

| Item | Details |
| --- | --- |
| Root cause | `backend/src/AgriVision.Infrastructure/Authentication/GoogleAccountLogin.cs` rejected any verified Google login whose email already existed in `users` with `InvalidOperationException("Email đã có tài khoản AgriAI. Hãy đăng nhập bằng mật khẩu.")`. |
| Fix | Link verified Google identities (`EmailVerified == true` on Gmail/Google Workspace) only to active `User` accounts (rejecting `Admin`), preserve `PasswordHash` when `EmailVerifiedAt` is already set, clear `PasswordHash` + revoke active sessions + consume pending tokens inside a transaction when `EmailVerifiedAt` is null (preventing pre-registration takeover), send a best-effort "Đã liên kết tài khoản Google" email notice, skip linking for inactive accounts, and handle concurrent `UniqueViolation` races safely. |
| Source paths | `backend/src/AgriVision.Infrastructure/Authentication/GoogleAccountLogin.cs`, `backend/src/AgriVision.Infrastructure/AgriVision.Infrastructure.csproj`, `backend/tests/AgriVision.IntegrationTests/Services/GoogleAccountLoginTests.cs` |

## Verification

| Scope | Result |
| --- | --- |
| Red phase (`GoogleAccountLoginTests` before fix) | 2/4 passed, 2/4 failed (`AuthenticateAsync_ShouldLinkAndReturnExistingPasswordAccount_WhenVerifiedGoogleEmailMatches` and `AuthenticateAsync_ShouldNotLinkInactiveExistingAccount` failed with `InvalidOperationException: Email đã có tài khoản AgriAI. Hãy đăng nhập bằng mật khẩu.`) |
| Green phase (initial fix) | `GoogleAccountLoginTests` 4/4 passed; `UnitTests` 287/287; `ApiTests` 332/332; `IntegrationTests` 111/111 |
| Security review follow-up (`2026-12-11`) | `dotnet build backend/AgriVision.sln` (0 warnings, 0 errors); `AgriVision.UnitTests` 287/287 passed; updated `GoogleAccountLoginTests` (6 tests covering verified link, unverified takeover mitigation, admin rejection, inactive skip, new user, unverified Google email) |
| Unrun / Excluded locally | `AgriVision.ApiTests` and `AgriVision.IntegrationTests` (Docker daemon unavailable locally; verified on GitHub Actions CI), `Category=RealCheckpoint`, `Category=RealR2` |
