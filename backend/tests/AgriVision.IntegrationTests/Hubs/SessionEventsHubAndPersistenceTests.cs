using System.Security.Claims;
using AgriVision.API.Hubs;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.DTOs.Knowledge;
using AgriVision.Application.Services.Interfaces;
using AgriVision.Domain.Entities;
using AgriVision.Domain.Enums;
using AgriVision.Infrastructure.Persistence;
using AgriVision.Infrastructure.Persistence.Repositories;
using AgriVision.Infrastructure.Services;
using FluentAssertions;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Testcontainers.PostgreSql;

namespace AgriVision.IntegrationTests.Hubs;

public class SessionEventsHubAndPersistenceTests : IAsyncLifetime
{
    private readonly PostgreSqlContainer _postgres = new PostgreSqlBuilder("postgres:16-alpine")
        .WithDatabase("hub_and_persistence_test")
        .WithUsername("testuser")
        .WithPassword("testpassword")
        .Build();

    public async Task InitializeAsync()
    {
        await _postgres.StartAsync();
        await using var db = CreateDb();
        await db.Database.MigrateAsync();
    }

    public async Task DisposeAsync() => await _postgres.DisposeAsync();

    private AppDbContext CreateDb() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(_postgres.GetConnectionString()).Options);

    private static IConfiguration StorageConfig(int maxUserImages = 100, int maxCatalogImages = 1000) =>
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["R2:ServiceUrl"] = "https://test.r2.cloudflarestorage.com",
            ["R2:BucketName"] = "test-bucket",
            ["StorageLimits:MaxImagesPerUser"] = maxUserImages.ToString(),
            ["StorageLimits:MaxCatalogImagesPerAdmin"] = maxCatalogImages.ToString()
        }).Build();

    #region SignalR Stubs

    private sealed class StubHubCallerContext(ClaimsPrincipal? user, string connectionId = "conn-1") : HubCallerContext
    {
        public bool Aborted { get; private set; }
        public override string ConnectionId => connectionId;
        public override string? UserIdentifier => user?.FindFirstValue(ClaimTypes.NameIdentifier);
        public override ClaimsPrincipal? User => user;
        public override IDictionary<object, object?> Items { get; } = new Dictionary<object, object?>();
        public override IFeatureCollection Features { get; } = new FeatureCollection();
        public override CancellationToken ConnectionAborted => CancellationToken.None;
        public override void Abort() => Aborted = true;
    }

    private sealed class StubGroupManager : IGroupManager
    {
        public List<(string ConnectionId, string GroupName)> Added { get; } = [];
        public Task AddToGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default)
        {
            Added.Add((connectionId, groupName));
            return Task.CompletedTask;
        }
        public Task RemoveFromGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default) =>
            Task.CompletedTask;
    }

    private sealed class StubSingleClientProxy : ISingleClientProxy
    {
        public List<(string Method, object?[] Args)> Sent { get; } = [];
        public Task SendCoreAsync(string method, object?[] args, CancellationToken cancellationToken = default)
        {
            Sent.Add((method, args));
            return Task.CompletedTask;
        }
        public Task<T> InvokeCoreAsync<T>(string method, object?[] args, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
    }

    private sealed class StubHubCallerClients(StubSingleClientProxy caller) : IHubCallerClients
    {
        public ISingleClientProxy Caller => caller;
        IClientProxy IHubCallerClients<IClientProxy>.Caller => caller;
        public IClientProxy All => caller;
        public IClientProxy Others => caller;
        public IClientProxy AllExcept(IReadOnlyList<string> excludedConnectionIds) => caller;
        public ISingleClientProxy Client(string connectionId) => caller;
        IClientProxy IHubClients<IClientProxy>.Client(string connectionId) => caller;
        public IClientProxy Clients(IReadOnlyList<string> connectionIds) => caller;
        public IClientProxy Group(string groupName) => caller;
        public IClientProxy GroupExcept(string groupName, IReadOnlyList<string> excludedConnectionIds) => caller;
        public IClientProxy Groups(IReadOnlyList<string> groupNames) => caller;
        public IClientProxy OthersInGroup(string groupName) => caller;
        public IClientProxy User(string userId) => caller;
        public IClientProxy Users(IReadOnlyList<string> userIds) => caller;
    }

    private sealed class NoopImageStorage : IImageStorage
    {
        public Task<ImageUploadResult> UploadImageAsync(Microsoft.AspNetCore.Http.IFormFile file, ImageStorageContext context, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task<ImageUploadResult> UploadImageAsync(Stream imageStream, string fileName, ImageStorageContext context, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task<ImageDownloadResult?> ReadImageAsync(string publicId, CancellationToken cancellationToken = default) => Task.FromResult<ImageDownloadResult?>(null);
        public Task<bool> DeleteImageAsync(string publicId, CancellationToken cancellationToken = default) => Task.FromResult(true);
    }

    private sealed class StubHostEnvironment(string envName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = envName;
        public string ApplicationName { get; set; } = "AgriVision.Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private static ClaimsPrincipal HubPrincipal(string? userId, string? sid)
    {
        var claims = new List<Claim>();
        if (userId != null) claims.Add(new Claim(ClaimTypes.NameIdentifier, userId));
        if (sid != null) claims.Add(new Claim("sid", sid));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "Test"));
    }

    #endregion

    [Fact]
    public async Task SessionEventsHub_CoversAllConnectionClaimAndSessionStates()
    {
        await using var db = CreateDb();
        var activeUser = new User { Id = Guid.NewGuid(), FullName = "Hub Active", Email = $"hub-{Guid.NewGuid():N}@example.test", IsActive = true };
        var lockedUser = new User { Id = Guid.NewGuid(), FullName = "Hub Locked", Email = $"locked-{Guid.NewGuid():N}@example.test", IsActive = true };
        db.Users.AddRange(activeUser, lockedUser);

        var validSession = new UserSession { Id = Guid.NewGuid(), UserId = activeUser.Id, CreatedAt = DateTime.UtcNow, ExpiresAt = DateTime.UtcNow.AddHours(2) };
        var lockedSession = new UserSession { Id = Guid.NewGuid(), UserId = lockedUser.Id, CreatedAt = DateTime.UtcNow, ExpiresAt = DateTime.UtcNow.AddHours(2) };
        var revokedWithReason = new UserSession { Id = Guid.NewGuid(), UserId = activeUser.Id, CreatedAt = DateTime.UtcNow, ExpiresAt = DateTime.UtcNow.AddHours(2), RevokedAt = DateTime.UtcNow, RevocationReason = "Admin kicked" };
        var revokedNoReason = new UserSession { Id = Guid.NewGuid(), UserId = activeUser.Id, CreatedAt = DateTime.UtcNow, ExpiresAt = DateTime.UtcNow.AddHours(2), RevokedAt = DateTime.UtcNow, RevocationReason = null };
        var expiredSession = new UserSession { Id = Guid.NewGuid(), UserId = activeUser.Id, CreatedAt = DateTime.UtcNow.AddHours(-2), ExpiresAt = DateTime.UtcNow.AddMinutes(-5) };
        db.UserSessions.AddRange(validSession, lockedSession, revokedWithReason, revokedNoReason, expiredSession);
        await db.SaveChangesAsync();

        // Lock user after session was created (matches PostgreSQL trigger invariant)
        lockedUser.IsActive = false;
        lockedUser.LockReason = "Policy violation";
        await db.SaveChangesAsync();

        async Task<(StubHubCallerContext Ctx, StubGroupManager Groups, StubSingleClientProxy Caller)> ConnectAsync(ClaimsPrincipal? principal)
        {
            var ctx = new StubHubCallerContext(principal);
            var groups = new StubGroupManager();
            var caller = new StubSingleClientProxy();
            var hub = new SessionEventsHub(db) { Context = ctx, Groups = groups, Clients = new StubHubCallerClients(caller) };
            await hub.OnConnectedAsync();
            return (ctx, groups, caller);
        }

        // 1. Missing/invalid sid or userId aborts before group join
        var rMissingSid = await ConnectAsync(HubPrincipal(activeUser.Id.ToString(), null));
        rMissingSid.Ctx.Aborted.Should().BeTrue();
        rMissingSid.Groups.Added.Should().BeEmpty();

        var rBadUser = await ConnectAsync(HubPrincipal("not-a-guid", validSession.Id.ToString()));
        rBadUser.Ctx.Aborted.Should().BeTrue();
        rBadUser.Groups.Added.Should().BeEmpty();

        // 2. Non-existent session joins session group then aborts
        var rMissing = await ConnectAsync(HubPrincipal(activeUser.Id.ToString(), Guid.NewGuid().ToString()));
        rMissing.Ctx.Aborted.Should().BeTrue();
        rMissing.Groups.Added.Should().HaveCount(1);

        // 3. Locked user receives SessionNotice.Locked
        var rLocked = await ConnectAsync(HubPrincipal(lockedUser.Id.ToString(), lockedSession.Id.ToString()));
        rLocked.Ctx.Aborted.Should().BeFalse();
        rLocked.Caller.Sent.Should().ContainSingle(s => s.Method == SessionEventsHub.NoticeEvent);
        var lockedNotice = Assert.IsType<SessionNotice>(rLocked.Caller.Sent[0].Args[0]);
        lockedNotice.Code.Should().Be("account_locked");
        lockedNotice.Message.Should().Contain("Policy violation");

        // 4. Revoked with reason receives SessionNotice.Revoked
        var rRevokedReason = await ConnectAsync(HubPrincipal(activeUser.Id.ToString(), revokedWithReason.Id.ToString()));
        rRevokedReason.Caller.Sent.Should().ContainSingle(s => s.Method == SessionEventsHub.NoticeEvent);
        var revokedNotice = Assert.IsType<SessionNotice>(rRevokedReason.Caller.Sent[0].Args[0]);
        revokedNotice.Code.Should().Be("admin_logout");

        // 5. Revoked without reason aborts
        var rRevokedSilent = await ConnectAsync(HubPrincipal(activeUser.Id.ToString(), revokedNoReason.Id.ToString()));
        rRevokedSilent.Ctx.Aborted.Should().BeTrue();

        // 6. Expired session aborts
        var rExpired = await ConnectAsync(HubPrincipal(activeUser.Id.ToString(), expiredSession.Id.ToString()));
        rExpired.Ctx.Aborted.Should().BeTrue();

        // 7. Valid active session joins both session and user groups
        var rValid = await ConnectAsync(HubPrincipal(activeUser.Id.ToString(), validSession.Id.ToString()));
        rValid.Ctx.Aborted.Should().BeFalse();
        rValid.Groups.Added.Select(a => a.GroupName).Should().Contain(SessionEventsHub.SessionGroup(validSession.Id));
        rValid.Groups.Added.Select(a => a.GroupName).Should().Contain(SessionEventsHub.UserGroup(activeUser.Id));
    }

    [Fact]
    public async Task DbInitializer_CoversNonDevNoPasswordsPartialPasswordsSeedAndExistingUsers()
    {
        ServiceProvider BuildProvider(string env, Dictionary<string, string?> cfg)
        {
            var services = new ServiceCollection();
            services.AddDbContext<AppDbContext>(o => o.UseNpgsql(_postgres.GetConnectionString()));
            services.AddSingleton<IHostEnvironment>(new StubHostEnvironment(env));
            services.AddSingleton<IConfiguration>(new ConfigurationBuilder().AddInMemoryCollection(cfg).Build());
            return services.BuildServiceProvider();
        }

        // Clean users first so we can verify empty-DB seed behavior
        await using (var cleanDb = CreateDb())
            await cleanDb.Database.ExecuteSqlRawAsync("TRUNCATE TABLE users CASCADE;");

        // 1. Production environment -> skips seeding
        using (var prod = BuildProvider(Environments.Production, new() { ["DemoUsers:AdminPassword"] = "Admin1!", ["DemoUsers:UserPassword"] = "User1!" }))
            await DbInitializer.SeedAsync(prod);
        await using (var check1 = CreateDb())
            (await check1.Users.CountAsync()).Should().Be(0);

        // 2. Development with both passwords null -> skips seeding
        using (var noPw = BuildProvider(Environments.Development, new()))
            await DbInitializer.SeedAsync(noPw);
        await using (var check2 = CreateDb())
            (await check2.Users.CountAsync()).Should().Be(0);

        // 3. Development with only one password -> throws InvalidOperationException
        using (var partial = BuildProvider(Environments.Development, new() { ["DemoUsers:AdminPassword"] = "Admin1!" }))
            await Assert.ThrowsAsync<InvalidOperationException>(() => DbInitializer.SeedAsync(partial));

        // 4. Development with both passwords -> seeds 2 demo users
        using (var full = BuildProvider(Environments.Development, new() { ["DemoUsers:AdminPassword"] = "Admin1!", ["DemoUsers:UserPassword"] = "User1!" }))
            await DbInitializer.SeedAsync(full);
        await using (var check3 = CreateDb())
            (await check3.Users.CountAsync()).Should().Be(2);

        // 5. Running again when users exist -> idempotent no-op
        using (var again = BuildProvider(Environments.Development, new() { ["DemoUsers:AdminPassword"] = "Admin1!", ["DemoUsers:UserPassword"] = "User1!" }))
            await DbInitializer.SeedAsync(again);
        await using (var check4 = CreateDb())
            (await check4.Users.CountAsync()).Should().Be(2);
    }

    [Fact]
    public async Task ImageUploadJournal_CoversValidationQuotaCatalogAndRetireEdgeCases()
    {
        await using var db = CreateDb();
        var activeUser = new User { Id = Guid.NewGuid(), FullName = "Journal User", Email = $"ju-{Guid.NewGuid():N}@example.test", IsActive = true, Role = UserRole.User };
        var inactiveUser = new User { Id = Guid.NewGuid(), FullName = "Inactive", Email = $"ji-{Guid.NewGuid():N}@example.test", IsActive = false, Role = UserRole.User };
        var adminUser = new User { Id = Guid.NewGuid(), FullName = "Journal Admin", Email = $"ja-{Guid.NewGuid():N}@example.test", IsActive = true, Role = UserRole.Admin };
        db.Users.AddRange(activeUser, inactiveUser, adminUser);
        await db.SaveChangesAsync();

        var journal = new ImageUploadJournal(db, StorageConfig(maxUserImages: 1, maxCatalogImages: 1));
        var imgId = Guid.NewGuid();
        var predId = Guid.NewGuid();
        var userCtx = new ImageStorageContext(activeUser.Id, predId, imgId);
        var userKey = ImageStorageKey.Create(userCtx, ".jpg");

        // Invalid key mismatch
        await Assert.ThrowsAsync<ArgumentException>(() => journal.ReserveAsync(userCtx, "invalid/key.jpg", CancellationToken.None));

        // Inactive user rejected
        var inactiveCtx = new ImageStorageContext(inactiveUser.Id, predId, Guid.NewGuid());
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            journal.ReserveAsync(inactiveCtx, ImageStorageKey.Create(inactiveCtx, ".jpg"), CancellationToken.None));

        // Non-admin catalog upload rejected
        var catalogCtxNonAdmin = new ImageStorageContext(activeUser.Id, Guid.Empty, Guid.NewGuid(), CatalogKind: "plants", CatalogId: Guid.NewGuid());
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            journal.ReserveAsync(catalogCtxNonAdmin, ImageStorageKey.Create(catalogCtxNonAdmin, ".jpg"), CancellationToken.None));

        // Catalog limit < 1 rejected
        var badLimitJournal = new ImageUploadJournal(db, StorageConfig(maxUserImages: 0, maxCatalogImages: 0));
        var catalogCtxAdmin = new ImageStorageContext(adminUser.Id, Guid.Empty, Guid.NewGuid(), CatalogKind: "plants", CatalogId: Guid.NewGuid());
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            badLimitJournal.ReserveAsync(catalogCtxAdmin, ImageStorageKey.Create(catalogCtxAdmin, ".jpg"), CancellationToken.None));

        // User limit < 1 rejected
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            badLimitJournal.ReserveAsync(userCtx, userKey, CancellationToken.None));

        // Catalog quota reached after 1 pending upload
        var catKey1 = ImageStorageKey.Create(catalogCtxAdmin, ".jpg");
        await journal.ReserveAsync(catalogCtxAdmin, catKey1, CancellationToken.None);
        var catalogCtxAdmin2 = new ImageStorageContext(adminUser.Id, Guid.Empty, Guid.NewGuid(), CatalogKind: "diseases", CatalogId: Guid.NewGuid());
        await Assert.ThrowsAsync<ArgumentException>(() =>
            journal.ReserveAsync(catalogCtxAdmin2, ImageStorageKey.Create(catalogCtxAdmin2, ".jpg"), CancellationToken.None));

        // User quota reached when user has an avatar URL
        activeUser.AvatarUrl = ImageStorageKey.AvatarUrlPrefix + $"users/{activeUser.Id:D}/avatars/{Guid.NewGuid():D}.jpg";
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<ArgumentException>(() => journal.ReserveAsync(userCtx, userKey, CancellationToken.None));

        // RetireAvatarAsync: invalid key throws, valid key adds once and is idempotent on second call
        await Assert.ThrowsAsync<ArgumentException>(() => journal.RetireAvatarAsync(activeUser.Id, "bad-avatar.jpg", CancellationToken.None));
        var avatarKey = $"users/{activeUser.Id:D}/avatars/{Guid.NewGuid():D}.jpg";
        await journal.RetireAvatarAsync(activeUser.Id, avatarKey, CancellationToken.None);
        await journal.RetireAvatarAsync(activeUser.Id, avatarKey, CancellationToken.None);

        // RetireCatalogAsync: invalid key throws, valid key adds once and is idempotent
        var recId = Guid.NewGuid();
        await Assert.ThrowsAsync<ArgumentException>(() => journal.RetireCatalogAsync(adminUser.Id, "plants", recId, "bad-cat.jpg", CancellationToken.None));
        var validCatKey = $"category/plant/{recId:D}/{adminUser.Id:D}/{Guid.NewGuid():D}.jpg";
        await journal.RetireCatalogAsync(adminUser.Id, "plants", recId, validCatKey, CancellationToken.None);
        await journal.RetireCatalogAsync(adminUser.Id, "plants", recId, validCatKey, CancellationToken.None);

        // Pending deletion blocks re-reserving the same prediction image identity
        var target = new ImageDeletionTarget(StorageConfig());
        var highLimitJournal = new ImageUploadJournal(db, StorageConfig(maxUserImages: 50, maxCatalogImages: 50));
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO pending_image_deletions(target, object_key, owner_id, prediction_id, image_id, reason)
            VALUES ({target.Value}, {userKey}, {activeUser.Id}, {predId}, {imgId}, 'history');
            """);
        await Assert.ThrowsAsync<InvalidOperationException>(() => highLimitJournal.ReserveAsync(userCtx, userKey, CancellationToken.None));
    }

    [Fact]
    public async Task RepositoriesUnitOfWorkAndPredictionImageDeletion_CoverErrorAndEdgeBranches()
    {
        await using var db = CreateDb();
        var userRepo = new UserRepository(db);
        var uow = new UnitOfWork(db);
        var target = new ImageDeletionTarget(StorageConfig());
        var predRepo = new PredictionRepository(db, target);

        // UserRepository: UpdateProfileAsync & UpdateAvatarAsync missing user throw KeyNotFoundException
        await Assert.ThrowsAsync<KeyNotFoundException>(() => userRepo.UpdateProfileAsync(Guid.NewGuid(), "Name", DateTime.UtcNow));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => userRepo.UpdateAvatarAsync(Guid.NewGuid(), "/api/users/avatar/x", DateTime.UtcNow));

        // Detached entity UpdateAsync
        var u = new User { Id = Guid.NewGuid(), FullName = "Detached", Email = $"det-{Guid.NewGuid():N}@example.test", IsActive = true, Role = UserRole.User };
        await userRepo.AddAsync(u);
        db.ChangeTracker.Clear();
        u.FullName = "Detached Updated";
        await userRepo.UpdateAsync(u);
        (await userRepo.GetByIdAsync(u.Id))!.FullName.Should().Be("Detached Updated");

        // GetPagedUsersAsync with search, role, isActive, pageNumber < 1, pageSize < 1
        var (paged, count) = await userRepo.GetPagedUsersAsync(search: "Detached", role: UserRole.User, isActive: true, pageNumber: 0, pageSize: 0);
        count.Should().BeGreaterThanOrEqualTo(1);
        paged.Should().Contain(item => item.Id == u.Id);

        // UnitOfWork: nested transaction executes inside existing tx; exception rolls back
        var uowResult = await uow.ExecuteInTransactionAsync(async () =>
        {
            await uow.ExecuteInTransactionAsync(async () =>
            {
                await Task.CompletedTask;
            });
            return await uow.ExecuteInTransactionAsync(() => Task.FromResult(42));
        });
        uowResult.Should().Be(42);

        await Assert.ThrowsAsync<InvalidOperationException>(() => uow.ExecuteInTransactionAsync(async () =>
        {
            await Task.CompletedTask;
            throw new InvalidOperationException("rollback void");
        }));

        await Assert.ThrowsAsync<InvalidOperationException>(() => uow.ExecuteInTransactionAsync<int>(async () =>
        {
            await Task.CompletedTask;
            throw new InvalidOperationException("rollback generic");
        }));

        // PlantDiseaseRepository: LinkAsync missing plant / missing disease / inactive plant
        var pdRepo = new PlantDiseaseRepository(db);
        var activePlant = new Plant { Id = Guid.NewGuid(), Name = $"P-{Guid.NewGuid():N}", IsActive = true };
        var inactivePlant = new Plant { Id = Guid.NewGuid(), Name = $"PI-{Guid.NewGuid():N}", IsActive = false };
        var activeDisease = new Disease { Id = Guid.NewGuid(), Name = $"D-{Guid.NewGuid():N}", IsActive = true };
        db.Plants.AddRange(activePlant, inactivePlant);
        db.Diseases.Add(activeDisease);
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<KeyNotFoundException>(() => pdRepo.LinkAsync(Guid.NewGuid(), activeDisease.Id));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => pdRepo.LinkAsync(activePlant.Id, Guid.NewGuid()));
        await Assert.ThrowsAsync<ArgumentException>(() => pdRepo.LinkAsync(inactivePlant.Id, activeDisease.Id));
        var linked = await pdRepo.LinkAsync(activePlant.Id, activeDisease.Id);
        linked.IsActive.Should().BeTrue();
        db.ChangeTracker.Clear();
        await pdRepo.DeleteAsync(linked);
        (await pdRepo.GetByIdAsync(linked.Id))!.IsActive.Should().BeFalse();

        // PredictionImageDeletion via PredictionRepository.DeleteAsync & AdminImageService.DeleteImageAsync
        await Assert.ThrowsAsync<KeyNotFoundException>(() =>
            predRepo.DeleteAsync(new Prediction { Id = Guid.NewGuid(), UserId = u.Id }));

        // Primary image key mismatch on DeleteHistoryAsync
        var predBadPrimary = new Prediction
        {
            Id = Guid.NewGuid(),
            UserId = u.Id,
            PredictedPlantDiseaseId = linked.Id,
            ImagePath = "/api/predictions/bad",
            ImagePublicId = "users/mismatch/primary.jpg",
            Confidence = 0.9f,
            CreatedAt = DateTime.UtcNow
        };
        db.Predictions.Add(predBadPrimary);
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => predRepo.DeleteAsync(predBadPrimary));

        // Conflicting pending deletion throws InvalidOperationException
        var imgId = Guid.NewGuid();
        var predConflict = new Prediction
        {
            Id = Guid.NewGuid(),
            UserId = u.Id,
            PredictedPlantDiseaseId = linked.Id,
            Confidence = 0.9f,
            CreatedAt = DateTime.UtcNow
        };
        var validKey = ImageStorageKey.Create(new ImageStorageContext(u.Id, predConflict.Id, imgId), ".jpg");
        predConflict.ImagePublicId = validKey;
        predConflict.ImagePath = $"/api/predictions/{predConflict.Id}/images/{imgId}";
        predConflict.Images.Add(new PredictionImage
        {
            Id = imgId,
            PredictionId = predConflict.Id,
            ImagePath = predConflict.ImagePath,
            ImagePublicId = validKey,
            UploadedAt = DateTime.UtcNow,
            ExpiresAt = DateTime.UtcNow.AddDays(30)
        });
        db.Predictions.Add(predConflict);
        await db.SaveChangesAsync();

        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO pending_image_deletions(target, object_key, owner_id, prediction_id, image_id, reason)
            VALUES ({target.Value}, {validKey}, {Guid.NewGuid()}, {Guid.NewGuid()}, {Guid.NewGuid()}, 'admin');
            """);
        await Assert.ThrowsAsync<InvalidOperationException>(() => predRepo.DeleteAsync(predConflict));

        // AdminImageService.DeleteAsync: missing image throws KeyNotFoundException; already deleted returns silently
        var adminService = new AdminImageService(db, new NoopImageStorage(), target);
        await Assert.ThrowsAsync<KeyNotFoundException>(() => adminService.DeleteAsync(u.Id, Guid.NewGuid(), CancellationToken.None));

        // Legacy prediction image with ImagePublicId == null but matching ImagePath retired by admin
        var predRetire = new Prediction
        {
            Id = Guid.NewGuid(),
            UserId = u.Id,
            PredictedPlantDiseaseId = linked.Id,
            Confidence = 0.9f,
            CreatedAt = DateTime.UtcNow
        };
        var retireImgId = Guid.NewGuid();
        var retireKey = ImageStorageKey.Create(new ImageStorageContext(u.Id, predRetire.Id, retireImgId), ".jpg");
        predRetire.ImagePath = $"/api/predictions/{predRetire.Id}/images/{retireImgId}";
        predRetire.ImagePublicId = null;
        predRetire.Images.Add(new PredictionImage
        {
            Id = retireImgId,
            PredictionId = predRetire.Id,
            ImagePath = predRetire.ImagePath,
            ImagePublicId = retireKey,
            UploadedAt = DateTime.UtcNow,
            ExpiresAt = DateTime.UtcNow.AddDays(30)
        });
        db.Predictions.Add(predRetire);
        await db.SaveChangesAsync();

        await adminService.DeleteAsync(u.Id, retireImgId, CancellationToken.None);
        // Second call hits DeletedAt != null early return
        await adminService.DeleteAsync(u.Id, retireImgId, CancellationToken.None);
        db.ChangeTracker.Clear();
        (await db.Predictions.FindAsync(predRetire.Id))!.ImagePath.Should().BeEmpty();
    }
}
