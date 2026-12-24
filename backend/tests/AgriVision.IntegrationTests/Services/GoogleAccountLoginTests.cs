using AgriVision.Application.Common.Interfaces.Authentication;
using AgriVision.Application.DTOs.Auth;
using AgriVision.Application.Services.Interfaces;
using AgriVision.Domain.Entities;
using AgriVision.Domain.Enums;
using AgriVision.Infrastructure.Authentication;
using AgriVision.Infrastructure.Persistence;
using AgriVision.TestSupport;
using FluentAssertions;
using Google.Apis.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace AgriVision.IntegrationTests.Services;

public class GoogleAccountLoginTests : IClassFixture<AgriVisionFactory>
{
    private readonly AgriVisionFactory _factory;
    private readonly string _connectionString;

    public GoogleAccountLoginTests(AgriVisionFactory factory)
    {
        _factory = factory;
        var config = factory.Services.GetRequiredService<IConfiguration>();
        _connectionString = config.GetConnectionString("DefaultConnection")
            ?? config["ConnectionStrings:DefaultConnection"]!;
    }

    private AppDbContext CreateDbContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(_connectionString).Options);

    private static IConfiguration CreateConfiguration(string clientId = "test-google-client-id") =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Google:ClientId"] = clientId })
            .Build();

    [Fact]
    public async Task AuthenticateAsync_ShouldLinkAndPreservePassword_WhenExistingUserEmailIsVerified()
    {
        var email = $"verified-manual-{Guid.NewGuid():N}@gmail.com";
        var subject = $"google-sub-{Guid.NewGuid():N}";
        var passwordHash = BCrypt.Net.BCrypt.HashPassword("Password123!");
        var verifiedAt = DateTime.UtcNow.AddDays(-1);
        Guid existingUserId;

        await using (var seedDb = CreateDbContext())
        {
            var manualUser = new User
            {
                Email = email,
                FullName = "Verified Password User",
                PasswordHash = passwordHash,
                EmailVerifiedAt = verifiedAt,
                Role = UserRole.User,
                IsActive = true
            };
            seedDb.Users.Add(manualUser);
            await seedDb.SaveChangesAsync();
            existingUserId = manualUser.Id;
        }

        var payload = new GoogleJsonWebSignature.Payload
        {
            Subject = subject,
            Email = email.ToUpperInvariant(),
            EmailVerified = true,
            Name = "Google Display Name"
        };
        var emailSender = new RecordingEmailSender();

        await using (var loginDb = CreateDbContext())
        {
            var login = new GoogleAccountLogin(
                loginDb,
                CreateConfiguration(),
                (_, _) => Task.FromResult(payload),
                emailSender);

            var authenticated = await login.AuthenticateAsync("fake-google-jwt", CancellationToken.None);

            authenticated.Id.Should().Be(existingUserId);
            authenticated.Email.Should().Be(email);
            authenticated.FullName.Should().Be("Verified Password User");
            authenticated.PasswordHash.Should().Be(passwordHash);
            authenticated.EmailVerifiedAt.Should().NotBeNull();
        }

        emailSender.Sent.Should().ContainSingle(item =>
            item.To == email && item.Subject.Contains("Đã liên kết tài khoản Google", StringComparison.Ordinal));

        await using (var verifyDb = CreateDbContext())
        {
            var identities = await verifyDb.UserIdentities
                .Where(item => item.Provider == "Google" && item.ProviderSubject == subject)
                .ToListAsync();
            identities.Should().ContainSingle();
            identities[0].UserId.Should().Be(existingUserId);

            var secondLogin = new GoogleAccountLogin(verifyDb, CreateConfiguration(), (_, _) => Task.FromResult(payload));
            var secondAuthenticated = await secondLogin.AuthenticateAsync("fake-google-jwt", CancellationToken.None);
            secondAuthenticated.Id.Should().Be(existingUserId);

            (await verifyDb.UserIdentities.CountAsync(item => item.UserId == existingUserId)).Should().Be(1);
        }
    }

    [Fact]
    public async Task AuthenticateAsync_ShouldRequireProofAndPreservePassword_WhenExistingUserEmailIsUnverified()
    {
        var email = $"unverified-manual-{Guid.NewGuid():N}@gmail.com";
        var subject = $"google-sub-{Guid.NewGuid():N}";
        var passwordHash = BCrypt.Net.BCrypt.HashPassword("ExistingPassword123!");
        Guid existingUserId;

        await using (var seedDb = CreateDbContext())
        {
            var manualUser = new User
            {
                Email = email,
                FullName = "Pre-Registered User",
                PasswordHash = passwordHash,
                EmailVerifiedAt = null,
                Role = UserRole.User,
                IsActive = true
            };
            seedDb.Users.Add(manualUser);
            seedDb.UserSessions.Add(new UserSession
            {
                User = manualUser,
                CreatedAt = DateTime.UtcNow.AddMinutes(-5),
                ExpiresAt = DateTime.UtcNow.AddDays(7),
                RevokedAt = null
            });
            seedDb.UserActionTokens.Add(new UserActionToken
            {
                User = manualUser,
                Purpose = "PasswordReset",
                TokenHash = Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(Guid.NewGuid().ToByteArray())),
                CreatedAt = DateTime.UtcNow.AddMinutes(-1),
                ExpiresAt = DateTime.UtcNow.AddMinutes(10)
            });
            await seedDb.SaveChangesAsync();
            existingUserId = manualUser.Id;
        }

        var payload = new GoogleJsonWebSignature.Payload
        {
            Subject = subject,
            Email = email,
            EmailVerified = true,
            Name = "Real Gmail Owner"
        };
        var emailSender = new RecordingEmailSender();

        await using (var loginDb = CreateDbContext())
        {
            var login = new GoogleAccountLogin(
                loginDb,
                CreateConfiguration(),
                (_, _) => Task.FromResult(payload),
                emailSender);

            Func<Task> withoutPassword = () => login.AuthenticateAsync("fake-google-jwt", CancellationToken.None);
            await withoutPassword.Should().ThrowAsync<GoogleLinkPasswordRequiredException>();
            Func<Task> wrongPassword = () => login.AuthenticateAsync("fake-google-jwt", "WrongPassword!", CancellationToken.None);
            await wrongPassword.Should().ThrowAsync<GoogleLinkPasswordRequiredException>();
            var matchingAccount = loginDb.Users.Where(user => user.Id == existingUserId);
            var lockedUntil = DateTime.UtcNow.AddMinutes(2);
            await matchingAccount.ExecuteUpdateAsync(update => update.SetProperty(user => user.LoginLockedUntil, lockedUntil));
            Func<Task> correctPasswordWhileLocked = () => login.AuthenticateAsync("fake-google-jwt", "ExistingPassword123!", CancellationToken.None);
            await correctPasswordWhileLocked.Should().ThrowAsync<LoginLockedException>();
            (await loginDb.UserIdentities.AnyAsync(i => i.UserId == existingUserId)).Should().BeFalse();
            await matchingAccount.ExecuteUpdateAsync(update => update.SetProperty(user => user.LoginLockedUntil, (DateTime?)null));

            var authenticated = await login.AuthenticateAsync("fake-google-jwt", "ExistingPassword123!", CancellationToken.None);
            authenticated.Id.Should().Be(existingUserId);
            authenticated.PasswordHash.Should().Be(passwordHash);
            authenticated.EmailVerifiedAt.Should().NotBeNull();
        }

        emailSender.Sent.Should().ContainSingle(item =>
            item.To == email && item.Subject.Contains("Đã liên kết tài khoản Google", StringComparison.Ordinal));

        await using (var verifyDb = CreateDbContext())
        {
            var stored = await verifyDb.Users.SingleAsync(user => user.Id == existingUserId);
            stored.PasswordHash.Should().Be(passwordHash);
            stored.EmailVerifiedAt.Should().NotBeNull();

            var sessions = await verifyDb.UserSessions.Where(s => s.UserId == existingUserId).ToListAsync();
            sessions.Should().ContainSingle();
            sessions[0].RevokedAt.Should().NotBeNull();
            sessions[0].RevocationReason.Should().Be("google_account_linked");

            var tokens = await verifyDb.UserActionTokens.Where(t => t.UserId == existingUserId).ToListAsync();
            tokens.Should().ContainSingle();
            tokens[0].ConsumedAt.Should().NotBeNull();

            (await verifyDb.UserIdentities.CountAsync(i => i.UserId == existingUserId && i.ProviderSubject == subject))
                .Should().Be(1);

            var secondLogin = new GoogleAccountLogin(verifyDb, CreateConfiguration(), (_, _) => Task.FromResult(payload));
            var linkedUser = await secondLogin.AuthenticateAsync("fake-google-jwt", CancellationToken.None);
            await using var scope = _factory.Services.CreateAsyncScope();
            var auth = scope.ServiceProvider.GetRequiredService<IAuthService>();
            (await auth.LoginAccountAsync(linkedUser, CancellationToken.None)).User.Id.Should().Be(existingUserId);
            (await auth.LoginAsync(new LoginRequest(email, "ExistingPassword123!"))).User.Id.Should().Be(existingUserId);
        }
    }

    [Fact]
    public async Task AuthenticateAsync_ShouldRejectLinkingAdminAccount()
    {
        var email = $"admin-{Guid.NewGuid():N}@company.test";
        var subject = $"google-sub-{Guid.NewGuid():N}";
        var passwordHash = BCrypt.Net.BCrypt.HashPassword("AdminPass123!");
        Guid adminUserId;

        await using (var seedDb = CreateDbContext())
        {
            var adminUser = new User
            {
                Email = email,
                FullName = "System Admin",
                PasswordHash = passwordHash,
                EmailVerifiedAt = DateTime.UtcNow,
                Role = UserRole.Admin,
                IsActive = true
            };
            seedDb.Users.Add(adminUser);
            await seedDb.SaveChangesAsync();
            adminUserId = adminUser.Id;
        }

        var payload = new GoogleJsonWebSignature.Payload
        {
            Subject = subject,
            Email = email,
            EmailVerified = true,
            HostedDomain = "company.test",
            Name = "Workspace Admin"
        };
        var emailSender = new RecordingEmailSender();

        await using (var loginDb = CreateDbContext())
        {
            var login = new GoogleAccountLogin(
                loginDb,
                CreateConfiguration(),
                (_, _) => Task.FromResult(payload),
                emailSender);

            var act = () => login.AuthenticateAsync("fake-google-jwt", CancellationToken.None);

            await act.Should().ThrowAsync<UnauthorizedAccessException>();
        }

        emailSender.Sent.Should().BeEmpty();

        await using (var verifyDb = CreateDbContext())
        {
            (await verifyDb.UserIdentities.AnyAsync(item => item.UserId == adminUserId)).Should().BeFalse();
            (await verifyDb.Users.SingleAsync(user => user.Id == adminUserId)).PasswordHash.Should().Be(passwordHash);
        }
    }

    [Fact]
    public async Task AuthenticateAsync_ShouldNotLinkInactiveExistingAccount()
    {
        var email = $"inactive-{Guid.NewGuid():N}@gmail.com";
        var subject = $"google-sub-{Guid.NewGuid():N}";
        Guid inactiveUserId;

        await using (var seedDb = CreateDbContext())
        {
            var inactiveUser = new User
            {
                Email = email,
                FullName = "Inactive User",
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("Password123!"),
                EmailVerifiedAt = null,
                IsActive = false
            };
            seedDb.Users.Add(inactiveUser);
            await seedDb.SaveChangesAsync();
            inactiveUserId = inactiveUser.Id;
        }

        var payload = new GoogleJsonWebSignature.Payload
        {
            Subject = subject,
            Email = email,
            EmailVerified = true,
            Name = "Inactive User"
        };

        await using (var loginDb = CreateDbContext())
        {
            var login = new GoogleAccountLogin(loginDb, CreateConfiguration(), (_, _) => Task.FromResult(payload));

            var authenticated = await login.AuthenticateAsync("fake-google-jwt", CancellationToken.None);

            authenticated.Id.Should().Be(inactiveUserId);
            authenticated.IsActive.Should().BeFalse();
        }

        await using (var verifyDb = CreateDbContext())
        {
            (await verifyDb.UserIdentities.AnyAsync(item => item.UserId == inactiveUserId)).Should().BeFalse();
            (await verifyDb.Users.SingleAsync(user => user.Id == inactiveUserId)).EmailVerifiedAt.Should().BeNull();
        }
    }

    [Fact]
    public async Task AuthenticateAsync_ShouldCreateNewUserAndIdentity_WhenEmailDoesNotExist()
    {
        var email = $"new-google-{Guid.NewGuid():N}@gmail.com";
        var subject = $"google-sub-{Guid.NewGuid():N}";
        var payload = new GoogleJsonWebSignature.Payload
        {
            Subject = subject,
            Email = email,
            EmailVerified = true,
            Name = "Fresh Google User"
        };

        await using var db = CreateDbContext();
        var login = new GoogleAccountLogin(db, CreateConfiguration(), (_, _) => Task.FromResult(payload));

        var authenticated = await login.AuthenticateAsync("fake-google-jwt", CancellationToken.None);

        authenticated.Email.Should().Be(email);
        authenticated.FullName.Should().Be("Fresh Google User");
        authenticated.PasswordHash.Should().BeNull();
        authenticated.EmailVerifiedAt.Should().NotBeNull();

        (await db.UserIdentities.CountAsync(item => item.Provider == "Google" && item.ProviderSubject == subject))
            .Should().Be(1);
    }

    [Fact]
    public async Task AuthenticateAsync_ShouldRejectUnverifiedGoogleEmail_EvenWhenAccountExists()
    {
        var email = $"unverified-{Guid.NewGuid():N}@gmail.com";
        var subject = $"google-sub-{Guid.NewGuid():N}";

        await using (var seedDb = CreateDbContext())
        {
            seedDb.Users.Add(new User
            {
                Email = email,
                FullName = "Existing User",
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("Password123!"),
                IsActive = true
            });
            await seedDb.SaveChangesAsync();
        }

        var payload = new GoogleJsonWebSignature.Payload
        {
            Subject = subject,
            Email = email,
            EmailVerified = false,
            Name = "Unverified User"
        };

        await using var loginDb = CreateDbContext();
        var login = new GoogleAccountLogin(loginDb, CreateConfiguration(), (_, _) => Task.FromResult(payload));

        var act = () => login.AuthenticateAsync("fake-google-jwt", CancellationToken.None);

        await act.Should().ThrowAsync<UnauthorizedAccessException>();
        (await loginDb.UserIdentities.AnyAsync(item => item.ProviderSubject == subject)).Should().BeFalse();
    }

    private sealed class RecordingEmailSender : IAccountEmailSender
    {
        public List<(string To, string Subject, string Body)> Sent { get; } = [];

        public Task SendAsync(string recipientEmail, string subject, string body, CancellationToken cancellationToken)
        {
            Sent.Add((recipientEmail, subject, body));
            return Task.CompletedTask;
        }
    }
}
