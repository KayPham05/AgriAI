using Microsoft.Extensions.DependencyInjection;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.RegularExpressions;
using AgriVision.ApiTests.Helpers;
using AgriVision.Application.DTOs.Auth;
using AgriVision.Infrastructure.Persistence;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;

namespace AgriVision.ApiTests.Controllers;

public class UserAuthContractTests(AgriVisionFactory factory) : IClassFixture<AgriVisionFactory>
{
    private async Task<(Guid ChallengeId, string Code)> IssuePasswordChangeCodeAsync(
        HttpClient client, string token, string email)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/users/change-password/code");
        request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", token);
        using var response = await client.SendAsync(request);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<ChallengeResponse>();
        body.Should().NotBeNull();
        var message = factory.Inbox.Read(email, "Mã đổi mật khẩu AgriAI").Should().ContainSingle().Which;
        var code = Regex.Match(message, @"\b[0-9]{8}\b").Value;
        code.Should().HaveLength(8);
        return (body!.ChallengeId, code);
    }

    [Theory]
    [InlineData("logout")]
    [InlineData("password")]
    [Trait("ApiCase", "auth.revocation_ahead_clock")]
    public async Task Revocation_StillWorksForSessionCreatedOnAnAheadHost(string operation)
    {
        using var client = factory.CreateClient();
        var account = await ApiTestClient.Register(client);
        Guid sessionId;
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AgriVision.Infrastructure.Persistence.AppDbContext>();
            var user = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.SingleAsync(db.Users, x => x.Id == account.User.Id);
            var created = DateTime.UtcNow.AddMinutes(5);
            var session = new AgriVision.Domain.Entities.UserSession { UserId = user.Id, CreatedAt = created, ExpiresAt = created.AddDays(1) };
            db.UserSessions.Add(session);
            await db.SaveChangesAsync();
            sessionId = session.Id;
            var generator = scope.ServiceProvider.GetRequiredService<AgriVision.Application.Common.Interfaces.Authentication.IJwtTokenGenerator>();
            client.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", generator.GenerateToken(user, session.Id));
        }
        using var before = await client.GetAsync("/api/auth/me");
        before.StatusCode.Should().Be(HttpStatusCode.OK);
        var challenge = operation == "password"
            ? await IssuePasswordChangeCodeAsync(client,
                client.DefaultRequestHeaders.Authorization!.Parameter!, account.User.Email)
            : default;
        using var response = operation == "logout"
            ? await client.PostAsync("/api/auth/logout", null)
            : await client.PostAsJsonAsync("/api/users/change-password", new
            {
                currentPassword = ApiTestClient.Password,
                newPassword = "Changed123!",
                confirmPassword = "Changed123!",
                verificationChallengeId = challenge.ChallengeId,
                verificationCode = challenge.Code
            });
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var after = await client.GetAsync("/api/auth/me");
        after.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        await using var verify = factory.Services.CreateAsyncScope();
        var context = verify.ServiceProvider.GetRequiredService<AgriVision.Infrastructure.Persistence.AppDbContext>();
        var revoked = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.SingleAsync(context.UserSessions, x => x.Id == sessionId);
        revoked.RevokedAt.Should().NotBeNull();
        revoked.RevokedAt!.Value.Should().BeOnOrAfter(revoked.CreatedAt);
    }

    [Fact]
    [Trait("ApiCase", "auth.register.contract")]
    public async Task Register_ReturnsPublicIdentityAndUsableSession()
    {
        using var client = factory.CreateClient();
        var request = new RegisterRequest("API fixture", $"api_{Guid.NewGuid():N}@example.test", ApiTestClient.Password);
        using var registered = await client.PostAsJsonAsync("/api/auth/register", request);
        registered.StatusCode.Should().Be(HttpStatusCode.OK);
        var auth = (await registered.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new("Bearer", auth.Token);
        using var me = await client.GetAsync("/api/auth/me");
        me.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await ApiTestClient.Json(me);
        body.GetProperty("id").GetGuid().Should().Be(auth.User.Id);
        body.GetProperty("email").GetString().Should().Be(request.Email);
        body.GetProperty("role").GetString().Should().Be("User");
        body.TryGetProperty("passwordHash", out _).Should().BeFalse();
    }

    [Theory]
    [InlineData("", "valid@example.test", "123456")]
    [InlineData("Fixture", "not-email", "123456")]
    [InlineData("Fixture", "valid@example.test", "12345")]
    [Trait("ApiCase", "auth.register.validation")]
    public async Task Register_InvalidFields_ReturnsValidationErrors(string name, string email, string password)
    {
        using var client = factory.CreateClient();
        using var response = await client.PostAsJsonAsync("/api/auth/register", new { fullName = name, email, password });
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await response.Content.ReadAsStringAsync()).Should().Contain("errors");
    }

    [Theory]
    [InlineData(100, HttpStatusCode.OK)]
    [InlineData(101, HttpStatusCode.BadRequest)]
    [Trait("ApiCase", "auth.register.name_boundary")]
    public async Task Register_NameBoundary_EnforcesContract(int length, HttpStatusCode expected)
    {
        using var client = factory.CreateClient();
        using var response = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(new string('a', length), $"boundary_{Guid.NewGuid():N}@example.test", "123456"));
        response.StatusCode.Should().Be(expected);
    }

    [Fact]
    [Trait("ApiCase", "auth.register.duplicate")]
    public async Task Register_DuplicateEmail_RejectsAndPreservesOriginalLogin()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestClient.Register(client);
        using var duplicate = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest("Duplicate", auth.User.Email, "OtherPassword!"));
        duplicate.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(auth.User.Email, ApiTestClient.Password));
        login.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await ApiTestClient.Json(login);
        body.GetProperty("user").GetProperty("id").GetGuid().Should().Be(auth.User.Id);
    }

    [Theory]
    [InlineData("/api/auth/register")]
    [InlineData("/api/auth/login")]
    [Trait("ApiCase", "auth.malformed_body")]
    public async Task Auth_MalformedJson_ReturnsBadRequest(string route)
    {
        using var client = factory.CreateClient();
        using var content = new StringContent("{", Encoding.UTF8, "application/json");
        using var response = await client.PostAsync(route, content);
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Theory]
    [InlineData("", "Password123!")]
    [InlineData("not-email", "Password123!")]
    [InlineData("valid@example.test", "")]
    [Trait("ApiCase", "auth.login.validation")]
    public async Task Login_InvalidFields_ReturnsBadRequest(string email, string password)
    {
        using var client = factory.CreateClient();
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var sessions = await db.UserSessions.CountAsync();
        using var response = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, password));
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        response.Content.Headers.ContentType!.MediaType.Should().Be("application/json");
        var body = await ApiTestClient.Json(response);
        body.GetProperty("statusCode").GetInt32().Should().Be(400);
        body.GetProperty("message").GetString().Should().Be("Validation failed");
        body.TryGetProperty("token", out _).Should().BeFalse();
        (await db.UserSessions.CountAsync()).Should().Be(sessions);
        var errors = body.GetProperty("errors").EnumerateArray().ToArray();
        if (email == "")
        {
            errors.Should().OnlyContain(error => error.GetProperty("field").GetString() == "Email");
            errors.Should().Contain(error => error.GetProperty("error").GetString() == "Email is required.");
        }
        else
        {
            var error = errors.Should().ContainSingle().Which;
            error.GetProperty("field").GetString().Should().Be(password == "" ? "Password" : "Email");
            error.GetProperty("error").GetString().Should().Be(password == "" ? "Password is required." : "A valid email address is required.");
        }
    }

    [Fact]
    [Trait("ApiCase", "users.profile.contract")]
    public async Task Profile_UpdateTrimsNameAndIgnoresPrivilegedProperties()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestClient.Register(client);
        using var update = await client.PutAsJsonAsync("/api/users/profile", new { fullName = "  Updated farmer  ", email = "injected@example.test", role = "Admin", isActive = false });
        update.StatusCode.Should().Be(HttpStatusCode.OK);
        AssertPublicProfile(await ApiTestClient.Json(update));
        using var get = await client.GetAsync("/api/users/profile");
        get.StatusCode.Should().Be(HttpStatusCode.OK);
        AssertPublicProfile(await ApiTestClient.Json(get));

        void AssertPublicProfile(System.Text.Json.JsonElement body)
        {
            body.GetProperty("fullName").GetString().Should().Be("Updated farmer");
            body.GetProperty("email").GetString().Should().Be(auth.User.Email);
            body.GetProperty("role").GetString().Should().Be("User");
            body.GetProperty("isActive").GetBoolean().Should().BeTrue();
            body.GetProperty("id").GetGuid().Should().Be(auth.User.Id);
            body.TryGetProperty("passwordHash", out _).Should().BeFalse();
        }
    }

    [Theory]
    [InlineData(0, HttpStatusCode.BadRequest)]
    [InlineData(1, HttpStatusCode.OK)]
    [InlineData(60, HttpStatusCode.OK)]
    [InlineData(61, HttpStatusCode.BadRequest)]
    [Trait("ApiCase", "users.profile.name_boundary")]
    public async Task Profile_NameBoundary_DoesNotMutateOnFailure(int length, HttpStatusCode expected)
    {
        using var client = factory.CreateClient();
        await ApiTestClient.Register(client);
        using var response = await client.PutAsJsonAsync("/api/users/profile", new { fullName = new string('a', length) });
        response.StatusCode.Should().Be(expected);
        using var get = await client.GetAsync("/api/users/profile");
        get.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ApiTestClient.Json(get)).GetProperty("fullName").GetString().Should().Be(expected == HttpStatusCode.OK ? new string('a', length) : "API fixture");
    }

    [Theory]
    [InlineData("GET")]
    [InlineData("PUT")]
    [Trait("ApiCase", "users.profile.guest_denied")]
    public async Task Profile_GuestRequiresAuthenticationAndLeavesAccountUnchanged(string method)
    {
        using var guest = factory.CreateClient();
        using var owner = factory.CreateClient();
        var account = await ApiTestClient.Register(owner);
        using var request = new HttpRequestMessage(new HttpMethod(method), "/api/users/profile");
        if (method == "PUT")
            request.Content = JsonContent.Create(new { fullName = "Rejected update" });
        using var denied = await guest.SendAsync(request);
        denied.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        denied.Headers.WwwAuthenticate.Should().ContainSingle().Which.Scheme.Should().Be("Bearer");
        await AssertProfile(owner, account, account.User.FullName);
    }

    [Fact]
    [Trait("ApiCase", "users.profile.account_isolation")]
    public async Task Profile_UpdatesStayWithinTheAuthenticatedAccount()
    {
        using var first = factory.CreateClient();
        using var second = factory.CreateClient();
        var firstAccount = await ApiTestClient.Register(first);
        var secondAccount = await ApiTestClient.Register(second);
        await AssertProfile(first, firstAccount, firstAccount.User.FullName);
        await AssertProfile(second, secondAccount, secondAccount.User.FullName);

        const string updatedName = "Updated account A";
        using var updated = await first.PutAsJsonAsync("/api/users/profile", new { fullName = updatedName });
        updated.StatusCode.Should().Be(HttpStatusCode.OK);
        await AssertProfile(first, firstAccount, updatedName);
        await AssertProfile(second, secondAccount, secondAccount.User.FullName);
    }

    private static async Task AssertProfile(HttpClient client, AuthResponse account, string expectedName)
    {
        using var response = await client.GetAsync("/api/users/profile");
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var profile = await ApiTestClient.Json(response);
        profile.GetProperty("id").GetGuid().Should().Be(account.User.Id);
        profile.GetProperty("email").GetString().Should().Be(account.User.Email);
        profile.GetProperty("fullName").GetString().Should().Be(expectedName);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    [Trait("ApiCase", "users.password.missing_challenge_fields")]
    public Task Password_MissingVerificationFieldPreservesChallenge(bool omitChallengeId) =>
        AssertPasswordVerificationRejected(omitChallengeId ? "verificationChallengeId" : "verificationCode", useWrongCode: false);

    [Fact]
    [Trait("ApiCase", "users.password.wrong_code")]
    public Task Password_WrongVerificationCodeConsumesOneAttempt() =>
        AssertPasswordVerificationRejected(omittedField: null, useWrongCode: true);

    private async Task AssertPasswordVerificationRejected(string? omittedField, bool useWrongCode)
    {
        using var client = factory.CreateClient();
        var account = await ApiTestClient.Register(client);
        var challenge = await IssuePasswordChangeCodeAsync(client, account.Token, account.User.Email);
        var before = await ReadChallenge();
        before.ConsumedAt.Should().BeNull();
        before.ExpiresAt.Should().BeAfter(DateTime.UtcNow);
        var code = useWrongCode ? (challenge.Code[0] == '0' ? "1" : "0") + challenge.Code[1..] : challenge.Code;
        var request = new Dictionary<string, object>
        {
            ["currentPassword"] = ApiTestClient.Password,
            ["newPassword"] = "Changed123!",
            ["confirmPassword"] = "Changed123!",
            ["verificationChallengeId"] = challenge.ChallengeId,
            ["verificationCode"] = code
        };
        if (omittedField is not null)
            request.Remove(omittedField).Should().BeTrue();
        using var rejected = await client.PostAsJsonAsync("/api/users/change-password", request);
        rejected.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ApiTestClient.Json(rejected)).GetProperty("message").GetString().Should().Be(useWrongCode
            ? "Mã xác minh không hợp lệ hoặc đã hết hạn."
            : "Vui lòng xác minh mã được gửi đến email trước khi đổi mật khẩu.");
        using var currentSession = await client.GetAsync("/api/auth/me");
        currentSession.StatusCode.Should().Be(HttpStatusCode.OK);
        using var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(account.User.Email, ApiTestClient.Password));
        login.StatusCode.Should().Be(HttpStatusCode.OK);
        var after = await ReadChallenge();
        after.ConsumedAt.Should().BeNull();
        after.FailedAttempts.Should().Be(before.FailedAttempts + (useWrongCode ? 1 : 0));

        async Task<AgriVision.Domain.Entities.UserActionToken> ReadChallenge()
        {
            await using var scope = factory.Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            return await db.UserActionTokens.AsNoTracking().SingleAsync(token => token.Id == challenge.ChallengeId
                && token.UserId == account.User.Id && token.Purpose == "PasswordChange");
        }
    }

    [Theory]
    [InlineData("wrong", "New123!", "New123!")]
    [InlineData("", "New123!", "New123!")]
    [InlineData("Password123!", "", "")]
    [InlineData("Password123!", "12345", "12345")]
    [InlineData("Password123!", "New123!", "different")]
    [InlineData("Password123!", "Password123!", "Password123!")]
    [Trait("ApiCase", "users.password.invalid")]
    public async Task Password_InvalidRequest_PreservesPasswordAndSession(string currentPassword, string newPassword, string confirmPassword)
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestClient.Register(client);
        using var response = await client.PostAsJsonAsync("/api/users/change-password", new { currentPassword, newPassword, confirmPassword });
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await client.GetAsync("/api/auth/me")).StatusCode.Should().Be(HttpStatusCode.OK);
        using var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(auth.User.Email, ApiTestClient.Password));
        login.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    [Trait("ApiCase", "users.password.verification")]
    public async Task Password_VerificationCode_CanBeIssuedAndResendIsThrottled()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestClient.Register(client);
        var challenge = await IssuePasswordChangeCodeAsync(client, auth.Token, auth.User.Email);
        using var resend = await client.PostAsJsonAsync("/api/users/change-password/code/resend", new
        {
            challengeId = challenge.ChallengeId
        });
        resend.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
    }
    [Fact]
    [Trait("ApiCase", "users.password.minimum")]
    public async Task Password_SixCharacters_AcceptsAndRevokesOldSession()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestClient.Register(client);
        var challenge = await IssuePasswordChangeCodeAsync(client, auth.Token, auth.User.Email);
        using var change = await client.PostAsJsonAsync("/api/users/change-password", new
        {
            currentPassword = ApiTestClient.Password,
            newPassword = "123456",
            confirmPassword = "123456",
            verificationChallengeId = challenge.ChallengeId,
            verificationCode = challenge.Code
        });
        change.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await client.GetAsync("/api/auth/me")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        using var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(auth.User.Email, "123456"));
        login.StatusCode.Should().Be(HttpStatusCode.OK);
    }
}

file sealed record ChallengeResponse(Guid ChallengeId);
