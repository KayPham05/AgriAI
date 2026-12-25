using System.Net;
using System.Net.Http.Json;
using System.Net.Http.Headers;
using System.Text.RegularExpressions;
using AgriVision.ApiTests.Helpers;
using AgriVision.Application.DTOs.Auth;
using AgriVision.Application.Services.Interfaces;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Persistence;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace AgriVision.ApiTests.Controllers;

public class AuthControllerTests : IClassFixture<AgriVisionFactory>
{
    private readonly AgriVisionFactory _factory;
    private readonly HttpClient _client;
    private readonly AgriVisionFactory.TestInbox _inbox;

    public AuthControllerTests(AgriVisionFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
        _inbox = factory.Inbox;
    }

    [Fact]
    [Trait("ApiCase", "auth.password_reset")]
    public async Task ResetPassword_ShouldConsumeCodeAndReplacePassword()
    {
        var email = $"reset_{Guid.NewGuid():N}@example.com";
        await RegisterAsync(email);
        using var request = await _client.PostAsJsonAsync("/api/auth/forgot-password", new { email });
        request.StatusCode.Should().Be(HttpStatusCode.Accepted);
        (await request.Content.ReadAsStringAsync()).Should().BeEmpty();
        var message = _inbox.Read(email, "Mã đặt lại mật khẩu AgriAI").Should().ContainSingle().Which;
        var code = Regex.Match(message, @"\b[0-9]{8}\b").Value;

        using var verify = await _client.PostAsJsonAsync("/api/auth/reset-password/verify", new { code });
        verify.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await verify.Content.ReadAsStringAsync()).Should().BeEmpty();

        using var response = await _client.PostAsJsonAsync("/api/auth/reset-password", new { code, password = "NewPassword123!" });
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await response.Content.ReadAsStringAsync()).Should().BeEmpty();
        using var replay = await _client.PostAsJsonAsync("/api/auth/reset-password", new { code, password = "OtherPassword123!" });
        await AssertInvalidPasswordResetCodeAsync(replay);
        using var oldLogin = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "Password123!"));
        oldLogin.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await ApiTestClient.Json(oldLogin)).GetProperty("message").GetString().Should().Be("Invalid email or password.");
        using var newLogin = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "NewPassword123!"));
        newLogin.StatusCode.Should().Be(HttpStatusCode.OK);
        var auth = await newLogin.Content.ReadFromJsonAsync<AuthResponse>();
        auth.Should().NotBeNull();
        auth!.Token.Should().NotBeNullOrWhiteSpace();
        auth.User.Email.Should().Be(email);
        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var token = await db.UserActionTokens.SingleAsync(item => item.UserId == auth.User.Id && item.Purpose == "PasswordReset");
        token.ConsumedAt.Should().NotBeNull();
        var user = await db.Users.SingleAsync(item => item.Id == auth.User.Id);
        user.EmailVerifiedAt.Should().NotBeNull();
    }

    [Fact]
    public async Task ResetPassword_ShouldSendCodeAndSetPassword_ForVerifiedGoogleUser()
    {
        var email = $"google-recovery-{Guid.NewGuid():N}@example.com";
        await using (var scope = _factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = new User { Email = email, FullName = "Google User", EmailVerifiedAt = DateTime.UtcNow };
            db.Users.Add(user);
            db.UserIdentities.Add(new UserIdentity { User = user, ProviderSubject = Guid.NewGuid().ToString() });
            await db.SaveChangesAsync();
        }

        using var request = await _client.PostAsJsonAsync("/api/auth/forgot-password", new { email });
        request.StatusCode.Should().Be(HttpStatusCode.Accepted);
        var message = _inbox.Read(email, "Mã đặt lại mật khẩu AgriAI").Should().ContainSingle().Which;
        var code = Regex.Match(message, @"\b[0-9]{8}\b").Value;
        using var reset = await _client.PostAsJsonAsync("/api/auth/reset-password", new { code, password = "NewPassword123!" });
        reset.StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var login = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "NewPassword123!"));
        login.StatusCode.Should().Be(HttpStatusCode.OK);
        var session = await login.Content.ReadFromJsonAsync<AuthResponse>();
        session!.User.RequiresPasswordSetup.Should().BeFalse();
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    public async Task ForgotPassword_ShouldStaySilent_ForUnverifiedOrInactiveGoogleUser(bool isActive, bool emailVerified)
    {
        var email = $"google-recovery-ineligible-{Guid.NewGuid():N}@example.com";
        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = new User
        {
            Email = email,
            FullName = "Google User",
            IsActive = isActive,
            EmailVerifiedAt = emailVerified ? DateTime.UtcNow : null
        };
        db.Users.Add(user);
        db.UserIdentities.Add(new UserIdentity { User = user, ProviderSubject = Guid.NewGuid().ToString() });
        await db.SaveChangesAsync();

        using var response = await _client.PostAsJsonAsync("/api/auth/forgot-password", new { email });

        response.StatusCode.Should().Be(HttpStatusCode.Accepted);
        (await response.Content.ReadAsStringAsync()).Should().BeEmpty();
        _inbox.Read(email, "Mã đặt lại mật khẩu AgriAI").Should().BeEmpty();
        (await db.UserActionTokens.AnyAsync(token => token.UserId == user.Id && token.Purpose == "PasswordReset"))
            .Should().BeFalse();
    }

    [Fact]
    [Trait("ApiCase", "auth.password_reset.revokes_sessions")]
    public async Task ResetPassword_ShouldRevokeExistingSessions()
    {
        var email = $"reset_session_{Guid.NewGuid():N}@example.com";
        var session = await RegisterAsync(email);
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.Token);
        using var before = await _client.GetAsync("/api/auth/me");
        before.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ApiTestClient.Json(before)).GetProperty("id").GetGuid().Should().Be(session.User.Id);
        using var request = await _client.PostAsJsonAsync("/api/auth/forgot-password", new { email });
        request.StatusCode.Should().Be(HttpStatusCode.Accepted);
        (await request.Content.ReadAsStringAsync()).Should().BeEmpty();
        var message = _inbox.Read(email, "Mã đặt lại mật khẩu AgriAI").Should().ContainSingle().Which;
        var code = Regex.Match(message, @"\b[0-9]{8}\b").Value;

        using var response = await _client.PostAsJsonAsync("/api/auth/reset-password", new
        {
            code,
            password = "NewPassword123!"
        });

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await response.Content.ReadAsStringAsync()).Should().BeEmpty();
        using var revoked = await _client.GetAsync("/api/auth/me");
        revoked.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        revoked.Headers.WwwAuthenticate.Should().ContainSingle().Which.Scheme.Should().Be("Bearer");
        revoked.Headers.CacheControl.Should().NotBeNull();
        revoked.Headers.CacheControl!.NoStore.Should().BeTrue();
        var error = await ApiTestClient.Json(revoked);
        error.GetProperty("code").GetString().Should().NotBeNullOrWhiteSpace();
        error.GetProperty("message").GetString().Should().NotBeNullOrWhiteSpace();
        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var stored = await db.UserSessions.SingleAsync(item => item.UserId == session.User.Id);
        stored.RevokedAt.Should().NotBeNull();
        stored.RevocationReason.Should().Be("password_reset");
    }

    [Fact]
    [Trait("ApiCase", "auth.password_reset.negative")]
    public async Task ResetPassword_ShouldRejectWrongAndExpiredCodes()
    {
        var email = $"reset_negative_{Guid.NewGuid():N}@example.com";
        await RegisterAsync(email);
        using var request = await _client.PostAsJsonAsync("/api/auth/forgot-password", new { email });
        request.StatusCode.Should().Be(HttpStatusCode.Accepted);
        (await request.Content.ReadAsStringAsync()).Should().BeEmpty();
        var message = _inbox.Read(email, "Mã đặt lại mật khẩu AgriAI").Should().ContainSingle().Which;
        var code = Regex.Match(message, @"\b[0-9]{8}\b").Value;
        var wrongCode = (code[0] == '0' ? '1' : '0') + code[1..];

        using var wrongVerification = await _client.PostAsJsonAsync("/api/auth/reset-password/verify", new { code = wrongCode });
        await AssertInvalidPasswordResetCodeAsync(wrongVerification);
        using var wrongReset = await _client.PostAsJsonAsync("/api/auth/reset-password", new { code = wrongCode, password = "NewPassword123!" });
        await AssertInvalidPasswordResetCodeAsync(wrongReset);
        await using (var scope = _factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var userId = await db.Users.Where(item => item.Email == email).Select(item => item.Id).SingleAsync();
            var expiredAt = DateTime.UtcNow.AddSeconds(-1);
            await db.UserActionTokens.Where(item => item.UserId == userId && item.Purpose == "PasswordReset")
                .ExecuteUpdateAsync(update => update
                    .SetProperty(item => item.CreatedAt, expiredAt.AddMinutes(-1))
                    .SetProperty(item => item.ExpiresAt, expiredAt));
        }
        using var expiredVerification = await _client.PostAsJsonAsync("/api/auth/reset-password/verify", new { code });
        await AssertInvalidPasswordResetCodeAsync(expiredVerification);
        using var expiredReset = await _client.PostAsJsonAsync("/api/auth/reset-password", new { code, password = "NewPassword123!" });
        await AssertInvalidPasswordResetCodeAsync(expiredReset);
        using var login = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "Password123!"));
        login.StatusCode.Should().Be(HttpStatusCode.OK);
        var auth = (await login.Content.ReadFromJsonAsync<AuthResponse>())!;
        auth.User.Email.Should().Be(email);
        await using var checkScope = _factory.Services.CreateAsyncScope();
        var checkDb = checkScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var token = await checkDb.UserActionTokens.SingleAsync(item => item.UserId == auth.User.Id && item.Purpose == "PasswordReset");
        token.ConsumedAt.Should().BeNull();
    }

    private static async Task AssertInvalidPasswordResetCodeAsync(HttpResponseMessage response)
    {
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ApiTestClient.Json(response)).GetProperty("message").GetString().Should().Be("Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.");
    }

    [Fact]
    [Trait("ApiCase", "auth.two_factor.lifecycle")]
    public async Task LoginWithTwoFactor_ShouldIssueSessionAndNoticeOnlyAfterCodeVerification()
    {
        var email = $"mfa_{Guid.NewGuid():N}@example.com";
        var session = await RegisterAsync(email);
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.Token);
        var setup = await _client.PostAsync("/api/auth/two-factor/setup", null);
        setup.StatusCode.Should().Be(HttpStatusCode.OK);
        var setupChallenge = await setup.Content.ReadFromJsonAsync<Challenge>();
        var setupCode = ReadTwoFactorCode(email, "Mã bật xác thực hai lớp AgriAI");
        var confirm = await _client.PostAsJsonAsync("/api/auth/two-factor/setup/verify",
            new { setupChallenge!.ChallengeId, code = setupCode });
        confirm.StatusCode.Should().Be(HttpStatusCode.NoContent);
        _inbox.Read(email, "Đã bật xác thực hai yếu tố AgriAI").Should().ContainSingle();
        var status = await _client.GetAsync("/api/auth/two-factor");
        status.StatusCode.Should().Be(HttpStatusCode.OK);
        (await status.Content.ReadFromJsonAsync<TwoFactorStatus>())!.Enabled.Should().BeTrue();
        _client.DefaultRequestHeaders.Authorization = null;

        var login = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "Password123!"));
        login.StatusCode.Should().Be(HttpStatusCode.Accepted);
        var challenge = await ApiTestClient.Json(login);
        var challengeId = challenge.GetProperty("challengeId").GetGuid();
        challengeId.Should().NotBeEmpty();
        challenge.TryGetProperty("token", out _).Should().BeFalse();
        _inbox.Read(email, "Thông báo đăng nhập AgriAI").Should().BeEmpty();
        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var sessions = db.UserSessions.Where(item => item.UserId == session.User.Id);
        (await sessions.CountAsync()).Should().Be(1);
        var code = ReadTwoFactorCode(email, "Mã đăng nhập AgriAI");

        var verify = await _client.PostAsJsonAsync("/api/auth/two-factor/login", new { challengeId, code });
        verify.StatusCode.Should().Be(HttpStatusCode.OK);
        var sessionAfterLogin = (await verify.Content.ReadFromJsonAsync<AuthResponse>())!;
        sessionAfterLogin.Token.Should().NotBeNullOrWhiteSpace().And.NotBe(session.Token);
        sessionAfterLogin.User.Id.Should().Be(session.User.Id);
        sessionAfterLogin.User.Email.Should().Be(email);
        (await sessions.CountAsync()).Should().Be(2);
        _inbox.Read(email, "Thông báo đăng nhập AgriAI").Should().ContainSingle();
        var replay = await _client.PostAsJsonAsync("/api/auth/two-factor/login", new { challengeId, code });
        replay.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ApiTestClient.Json(replay)).GetProperty("message").GetString()
            .Should().Be("Mã xác minh không hợp lệ hoặc đã hết hạn.");
        (await sessions.CountAsync()).Should().Be(2);
        _inbox.Read(email, "Thông báo đăng nhập AgriAI").Should().ContainSingle();

        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessionAfterLogin.Token);
        using var me = await _client.GetAsync("/api/auth/me");
        me.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ApiTestClient.Json(me)).GetProperty("id").GetGuid().Should().Be(session.User.Id);
        var disable = await _client.PostAsync("/api/auth/two-factor/setup?enabled=false", null);
        disable.StatusCode.Should().Be(HttpStatusCode.OK);
        var disableChallenge = (await disable.Content.ReadFromJsonAsync<Challenge>())!;
        var disableCode = ReadTwoFactorCode(email, "Mã tắt xác thực hai lớp AgriAI");
        var disableConfirm = await _client.PostAsJsonAsync("/api/auth/two-factor/setup/verify?enabled=false",
            new { disableChallenge.ChallengeId, code = disableCode });
        disableConfirm.StatusCode.Should().Be(HttpStatusCode.NoContent);
        _inbox.Read(email, "Đã tắt xác thực hai yếu tố AgriAI").Should().ContainSingle();
        _client.DefaultRequestHeaders.Authorization = null;

        var loginWithoutTwoFactor = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "Password123!"));
        loginWithoutTwoFactor.StatusCode.Should().Be(HttpStatusCode.OK);
        var regularSession = (await loginWithoutTwoFactor.Content.ReadFromJsonAsync<AuthResponse>())!;
        regularSession.Token.Should().NotBeNullOrWhiteSpace();
        regularSession.User.Id.Should().Be(session.User.Id);
    }

    private async Task<AuthResponse> RegisterAsync(string email)
    {
        var response = await _client.PostAsJsonAsync("/api/auth/register",
            new RegisterRequest("Integration User", email, "Password123!"));
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<AuthResponse>())!;
    }

    private string ReadTwoFactorCode(string email, string subject) =>
        Regex.Match(_inbox.Read(email, subject).Should().ContainSingle().Which, @"\b[0-9]{8}\b").Value;

    private string ReadLatestTwoFactorCode(string email, string subject)
    {
        var messages = _inbox.Read(email, subject);
        messages.Should().HaveCount(2);
        return Regex.Match(messages[^1], @"\b[0-9]{8}\b").Value;
    }

    private sealed record Challenge(Guid ChallengeId);
    private sealed record TwoFactorStatus(bool Enabled);

    [Fact]
    public async Task TwoFactorSetup_ShouldRequireAuthentication()
    {
        var response = await _client.PostAsync("/api/auth/two-factor/setup", null);

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    [Trait("ApiCase", "auth.two_factor.resend")]
    public async Task TwoFactorResend_ShouldIssueFreshSetupAndLoginChallenges()
    {
        var email = $"resend_{Guid.NewGuid():N}@example.com";
        var session = await RegisterAsync(email);
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.Token);

        var setup = await _client.PostAsync("/api/auth/two-factor/setup", null);
        var setupChallenge = (await setup.Content.ReadFromJsonAsync<Challenge>())!;
        var oldSetupCode = ReadTwoFactorCode(email, "Mã bật xác thực hai lớp AgriAI");
        await ExpireAsync(setupChallenge.ChallengeId);
        var setupResend = await _client.PostAsJsonAsync("/api/auth/two-factor/setup/resend",
            new { setupChallenge.ChallengeId });
        setupResend.StatusCode.Should().Be(HttpStatusCode.OK);
        var freshSetup = (await setupResend.Content.ReadFromJsonAsync<Challenge>())!;
        freshSetup.ChallengeId.Should().NotBe(setupChallenge.ChallengeId);
        var setupCode = ReadLatestTwoFactorCode(email, "Mã bật xác thực hai lớp AgriAI");
        (await _client.PostAsJsonAsync("/api/auth/two-factor/setup/verify",
            new { setupChallenge.ChallengeId, code = oldSetupCode })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await _client.PostAsJsonAsync("/api/auth/two-factor/setup/verify",
            new { freshSetup.ChallengeId, code = setupCode })).StatusCode.Should().Be(HttpStatusCode.NoContent);

        _client.DefaultRequestHeaders.Authorization = null;
        var login = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "Password123!"));
        var loginChallenge = (await login.Content.ReadFromJsonAsync<Challenge>())!;
        var oldLoginCode = ReadTwoFactorCode(email, "Mã đăng nhập AgriAI");
        await ExpireAsync(loginChallenge.ChallengeId);
        var loginResend = await _client.PostAsJsonAsync("/api/auth/two-factor/login/resend",
            new { loginChallenge.ChallengeId });
        loginResend.StatusCode.Should().Be(HttpStatusCode.OK);
        var freshLogin = (await loginResend.Content.ReadFromJsonAsync<Challenge>())!;
        freshLogin.ChallengeId.Should().NotBe(loginChallenge.ChallengeId);
        var loginCode = ReadLatestTwoFactorCode(email, "Mã đăng nhập AgriAI");
        (await _client.PostAsJsonAsync("/api/auth/two-factor/login",
            new { loginChallenge.ChallengeId, code = oldLoginCode })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await _client.PostAsJsonAsync("/api/auth/two-factor/login",
            new { freshLogin.ChallengeId, code = loginCode })).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    private async Task ExpireAsync(Guid challengeId)
    {
        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.UserActionTokens.Where(item => item.Id == challengeId)
            .ExecuteUpdateAsync(update => update.SetProperty(item => item.CreatedAt, DateTime.UtcNow.AddSeconds(-31)));
    }

    [Fact]
    [Trait("ApiCase", "auth.password_reset.acceptance_privacy")]
    public async Task ForgotPassword_ShouldAcceptUnknownEmail()
    {
        var known = $"registered_{Guid.NewGuid():N}@example.test";
        var unknown = $"unknown_{Guid.NewGuid():N}@example.test";
        var account = await RegisterAsync(known);
        foreach (var email in new[] { known, unknown })
        {
            using var response = await _client.PostAsJsonAsync("/api/auth/forgot-password", new { email });
            response.StatusCode.Should().Be(HttpStatusCode.Accepted);
            (await response.Content.ReadAsStringAsync()).Should().BeEmpty();
        }
        const string subject = "Mã đặt lại mật khẩu AgriAI";
        _inbox.Read(known, subject).Should().ContainSingle();
        _inbox.Read(unknown, subject).Should().BeEmpty();
        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var tokens = await db.UserActionTokens.Where(item => item.UserId == account.User.Id && item.Purpose == "PasswordReset")
            .ToListAsync();
        tokens.Should().ContainSingle().Which.ConsumedAt.Should().BeNull();
    }

    [Fact]
    public async Task ForgotPassword_ShouldAllowRetryAfterEmailFailure()
    {
        var email = $"retry_{Guid.NewGuid():N}@example.com";
        await RegisterAsync(email);
        _inbox.FailRecipient = email;
        try
        {
            (await _client.PostAsJsonAsync("/api/auth/forgot-password", new { email }))
                .StatusCode.Should().Be(HttpStatusCode.Accepted);
        }
        finally
        {
            _inbox.FailRecipient = null;
        }

        (await _client.PostAsJsonAsync("/api/auth/forgot-password", new { email }))
            .StatusCode.Should().Be(HttpStatusCode.Accepted);
        _inbox.Read(email, "Mã đặt lại mật khẩu AgriAI").Should().ContainSingle();
    }

    [Fact]
    [Trait("ApiCase", "auth.initial_password")]
    public async Task InitialPassword_ShouldPersistSetupAndPreserveTheFirstPassword()
    {
        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = new User
        {
            Email = $"initial-password-{Guid.NewGuid():N}@example.com",
            FullName = "Verified Google User",
            EmailVerifiedAt = DateTime.UtcNow
        };
        db.Users.Add(user);
        db.UserIdentities.Add(new UserIdentity { User = user, ProviderSubject = Guid.NewGuid().ToString() });
        await db.SaveChangesAsync();

        var authService = scope.ServiceProvider.GetRequiredService<IAuthService>();
        var session = await authService.LoginAccountAsync(user, CancellationToken.None);
        session.User.RequiresPasswordSetup.Should().BeTrue();

        const string route = "/api/users/set-initial-password";
        var first = new { newPassword = "FirstPass123!", confirmPassword = "FirstPass123!" };
        using var anonymous = await _client.PostAsJsonAsync(route, first);
        anonymous.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.Token);
        var before = await _client.GetFromJsonAsync<UserDto>("/api/auth/me");
        before!.RequiresPasswordSetup.Should().BeTrue();
        using var mismatch = await _client.PostAsJsonAsync(route, new { first.newPassword, confirmPassword = "wrong-password" });
        mismatch.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        using var saved = await _client.PostAsJsonAsync(route, first);
        saved.StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var retry = await _client.PostAsJsonAsync(route, new { newPassword = "AnotherPass123!", confirmPassword = "AnotherPass123!" });
        retry.StatusCode.Should().Be(HttpStatusCode.NoContent);
        var after = await _client.GetFromJsonAsync<UserDto>("/api/auth/me");
        after!.RequiresPasswordSetup.Should().BeFalse();

        using var login = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest(user.Email, first.newPassword));
        login.StatusCode.Should().Be(HttpStatusCode.OK);
        var authenticated = await login.Content.ReadFromJsonAsync<AuthResponse>();
        authenticated!.User.Id.Should().Be(user.Id);
    }

    [Fact]
    [Trait("ApiCase", "auth.google.invalid")]
    public async Task GoogleLogin_ShouldRejectMalformedCredential()
    {
        var response = await _client.PostAsJsonAsync("/api/auth/google", new { credential = "invalid-token" });

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Trait("ApiCase", "existing.AuthControllerTests.RegisterAndLogin_ShouldSucceed_WhenValidDataProvided")]
    [Fact]
    public async Task RegisterAndLogin_ShouldSucceed_WhenValidDataProvided()
    {
        // Arrange
        var email = $"integration_{Guid.NewGuid()}@example.com";
        var registerRequest = new RegisterRequest("Integration User", email, "Password123!");

        // Act - Register
        var registerResponse = await _client.PostAsJsonAsync("/api/auth/register", registerRequest);

        // Assert - Register
        registerResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        var registerResult = await registerResponse.Content.ReadFromJsonAsync<AuthResponse>();
        registerResult.Should().NotBeNull();
        registerResult!.Token.Should().NotBeNullOrEmpty();
        registerResult.User.Email.Should().Be(email);

        // Act - Login
        var loginRequest = new LoginRequest(email, "Password123!");
        var loginResponse = await _client.PostAsJsonAsync("/api/auth/login", loginRequest);

        // Assert - Login
        loginResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        var loginResult = await loginResponse.Content.ReadFromJsonAsync<AuthResponse>();
        loginResult.Should().NotBeNull();
        loginResult!.Token.Should().NotBeNullOrWhiteSpace().And.NotBe(registerResult.Token);
        loginResult.User.Id.Should().Be(registerResult.User.Id);
        loginResult.User.Email.Should().Be(email);
        _inbox.Read(email, "Thông báo đăng nhập AgriAI").Should().ContainSingle();
        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.UserSessions.CountAsync(item => item.UserId == loginResult.User.Id && item.RevokedAt == null)).Should().Be(2);
    }
}
