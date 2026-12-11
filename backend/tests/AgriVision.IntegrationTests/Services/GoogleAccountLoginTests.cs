using AgriVision.Domain.Entities;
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
    private readonly string _connectionString;

    public GoogleAccountLoginTests(AgriVisionFactory factory)
    {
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
    public async Task AuthenticateAsync_ShouldLinkAndReturnExistingPasswordAccount_WhenVerifiedGoogleEmailMatches()
    {
        var email = $"manual-{Guid.NewGuid():N}@gmail.com";
        var subject = $"google-sub-{Guid.NewGuid():N}";
        var passwordHash = BCrypt.Net.BCrypt.HashPassword("Password123!");
        Guid existingUserId;

        await using (var seedDb = CreateDbContext())
        {
            var manualUser = new User
            {
                Email = email,
                FullName = "Manual Password User",
                PasswordHash = passwordHash,
                EmailVerifiedAt = null,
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

        await using (var loginDb = CreateDbContext())
        {
            var login = new GoogleAccountLogin(loginDb, CreateConfiguration(), (_, _) => Task.FromResult(payload));

            var authenticated = await login.AuthenticateAsync("fake-google-jwt", CancellationToken.None);

            authenticated.Id.Should().Be(existingUserId);
            authenticated.Email.Should().Be(email);
            authenticated.FullName.Should().Be("Manual Password User");
            authenticated.PasswordHash.Should().Be(passwordHash);
            authenticated.EmailVerifiedAt.Should().NotBeNull();
        }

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
}
