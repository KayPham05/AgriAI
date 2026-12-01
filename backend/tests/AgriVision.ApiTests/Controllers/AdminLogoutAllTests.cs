using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Json;
using AgriVision.ApiTests.Helpers;
using AgriVision.Application.DTOs.Auth;
using AgriVision.Infrastructure.Persistence;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AgriVision.ApiTests.Controllers;

public class AdminLogoutAllTests(AgriVisionFactory factory) : IClassFixture<AgriVisionFactory>
{
    [Fact]
    [Trait("ApiCase", "admin.logout_all.revokes_target")]
    public async Task LogoutAll_RevokesBothTargetSessionsAndAuditsOnce()
    {
        using var admin = factory.CreateClient();
        var actor = await ApiTestClient.Admin(admin, factory);
        using var firstSession = factory.CreateClient();
        var target = await ApiTestClient.Register(firstSession);
        using var secondSession = factory.CreateClient();
        using var login = await secondSession.PostAsJsonAsync("/api/auth/login",
            new LoginRequest(target.User.Email, ApiTestClient.Password));
        login.StatusCode.Should().Be(HttpStatusCode.OK);
        var second = (await login.Content.ReadFromJsonAsync<AuthResponse>())!;
        secondSession.DefaultRequestHeaders.Authorization = new("Bearer", second.Token);
        using var control = factory.CreateClient();
        await ApiTestClient.Register(control);

        var sessionIds = new[] { SessionId(target.Token), SessionId(second.Token) };
        sessionIds.Should().OnlyHaveUniqueItems();
        using var response = await admin.PostAsync(LogoutPath(target.User.Id), null);
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await response.Content.ReadAsStringAsync()).Should().BeEmpty();
        foreach (var client in new[] { firstSession, secondSession })
        {
            using var me = await client.GetAsync("/api/auth/me");
            me.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
            me.Headers.WwwAuthenticate.Should().ContainSingle().Which.Scheme.Should().Be("Bearer");
            me.Headers.CacheControl!.NoStore.Should().BeTrue();
            (await ApiTestClient.Json(me)).GetProperty("code").GetString().Should().Be("admin_logout");
        }
        await AssertSessionActive(control);

        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var sessions = await db.UserSessions.Where(item => item.UserId == target.User.Id).ToListAsync();
        sessions.Select(item => item.Id).Should().BeEquivalentTo(sessionIds);
        sessions.Should().OnlyContain(item => item.RevokedAt != null && item.RevocationReason == "admin_logout");
        var audit = await db.AdminAuditLogs.Where(item => item.TargetUserId == target.User.Id && item.Action == "RevokeAllSessions")
            .ToListAsync();
        audit.Should().ContainSingle().Which.ActorUserId.Should().Be(actor.User.Id);
    }

    [Fact]
    [Trait("ApiCase", "admin.logout_all.guest")]
    public async Task LogoutAll_GuestReceivesBearerChallenge()
    {
        using var guest = factory.CreateClient();
        using var target = factory.CreateClient();
        var account = await ApiTestClient.Register(target);
        using var response = await guest.PostAsync(LogoutPath(account.User.Id), null);
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        response.Headers.WwwAuthenticate.Should().ContainSingle().Which.Scheme.Should().Be("Bearer");
        await AssertRejectionPreservesSessions(account.User.Id, target);
    }

    [Fact]
    [Trait("ApiCase", "admin.logout_all.self")]
    public async Task LogoutAll_AdminCannotTargetSelf()
    {
        using var admin = factory.CreateClient();
        var actor = await ApiTestClient.Admin(admin, factory);
        using var response = await admin.PostAsync(LogoutPath(actor.User.Id), null);
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        await AssertRejectionPreservesSessions(actor.User.Id, admin);
    }

    [Fact]
    [Trait("ApiCase", "admin.logout_all.missing_target")]
    public async Task LogoutAll_UnknownUserLeavesControlSessionActive()
    {
        using var admin = factory.CreateClient();
        await ApiTestClient.Admin(admin, factory);
        using var control = factory.CreateClient();
        await ApiTestClient.Register(control);
        var missing = Guid.NewGuid();
        using var response = await admin.PostAsync(LogoutPath(missing), null);
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        await AssertRejectionPreservesSessions(missing, control);
    }

    [Fact]
    [Trait("ApiCase", "admin.logout_all.ordinary_user")]
    public async Task LogoutAll_OrdinaryUserIsForbidden()
    {
        using var user = factory.CreateClient();
        await ApiTestClient.Register(user);
        using var target = factory.CreateClient();
        var account = await ApiTestClient.Register(target);
        using var response = await user.PostAsync(LogoutPath(account.User.Id), null);
        response.StatusCode.Should().Be(HttpStatusCode.Forbidden);
        await AssertRejectionPreservesSessions(account.User.Id, target);
    }

    [Fact]
    [Trait("ApiCase", "admin.logout_all.other_admin")]
    public async Task LogoutAll_AdminCannotTargetAnotherAdmin()
    {
        using var admin = factory.CreateClient();
        await ApiTestClient.Admin(admin, factory);
        using var other = factory.CreateClient();
        var target = await ApiTestClient.Admin(other, factory);
        using var response = await admin.PostAsync(LogoutPath(target.User.Id), null);
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        await AssertRejectionPreservesSessions(target.User.Id, admin, other);
    }

    private async Task AssertRejectionPreservesSessions(Guid target, params HttpClient[] activeClients)
    {
        foreach (var client in activeClients)
            await AssertSessionActive(client);
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.AdminAuditLogs.AnyAsync(item => item.TargetUserId == target && item.Action == "RevokeAllSessions"))
            .Should().BeFalse();
    }

    private static async Task AssertSessionActive(HttpClient client)
    {
        using var me = await client.GetAsync("/api/auth/me");
        me.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    private static string LogoutPath(Guid target) => $"/api/admin/users/{target}/logout-all";

    private static Guid SessionId(string token) =>
        Guid.Parse(new JwtSecurityTokenHandler().ReadJwtToken(token).Claims.Single(claim => claim.Type == "sid").Value);
}
