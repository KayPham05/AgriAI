using AgriVision.Application.Services.Interfaces;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Moq;

namespace AgriVision.UnitTests.Persistence;

public class DataChangeInterceptorTests
{
    [Fact]
    public async Task LockoutOnlyUserModification_DoesNotPublishAccountScope()
    {
        var publisher = new Mock<IDataChangePublisher>();
        var interceptor = new DataChangeInterceptor(publisher.Object);
        await using var db = CreateTrackedContext(interceptor);

        var user = new User { Id = Guid.NewGuid(), FullName = "Tester", Email = "lockout-only@example.test" };
        var entry = db.Users.Attach(user);
        entry.Property(u => u.FailedLoginAttempts).IsModified = true;
        entry.Property(u => u.LoginLockoutLevel).IsModified = true;
        entry.Property(u => u.LoginLockedUntil).IsModified = true;

        await SimulateSaveAsync(interceptor, db, affectedRows: 1);

        publisher.Verify(
            p => p.PublishUserChangesAsync(It.IsAny<Guid>(), It.IsAny<IReadOnlyCollection<string>>()),
            Times.Never);
    }

    [Fact]
    public async Task NonLockoutUserModification_PublishesAccountScope()
    {
        var publisher = new Mock<IDataChangePublisher>();
        var interceptor = new DataChangeInterceptor(publisher.Object);
        await using var db = CreateTrackedContext(interceptor);

        var user = new User { Id = Guid.NewGuid(), FullName = "Tester", Email = "profile-edit@example.test" };
        var entry = db.Users.Attach(user);
        entry.Property(u => u.FullName).IsModified = true;

        await SimulateSaveAsync(interceptor, db, affectedRows: 1);

        publisher.Verify(
            p => p.PublishUserChangesAsync(
                user.Id,
                It.Is<IReadOnlyCollection<string>>(s => s.Contains(DataChangeScopes.Account))),
            Times.Once);
    }

    [Fact]
    public async Task CatalogEntityMutation_PublishesCatalogScope()
    {
        var publisher = new Mock<IDataChangePublisher>();
        var interceptor = new DataChangeInterceptor(publisher.Object);
        await using var db = CreateTrackedContext(interceptor);

        db.Plants.Add(new Plant { Id = Guid.NewGuid(), Name = "Ca_chua_test" });

        await SimulateSaveAsync(interceptor, db, affectedRows: 1);

        publisher.Verify(p => p.PublishCatalogChangeAsync(), Times.Once);
    }

    [Fact]
    public async Task ZeroAffectedRows_DoesNotPublish()
    {
        var publisher = new Mock<IDataChangePublisher>();
        var interceptor = new DataChangeInterceptor(publisher.Object);
        await using var db = CreateTrackedContext(interceptor);

        db.Plants.Add(new Plant { Id = Guid.NewGuid(), Name = "Ca_chua_zero" });

        await SimulateSaveAsync(interceptor, db, affectedRows: 0);

        publisher.Verify(p => p.PublishCatalogChangeAsync(), Times.Never);
    }

    [Fact]
    public async Task SaveChangesFailed_ClearsPendingWithoutPublishing()
    {
        var publisher = new Mock<IDataChangePublisher>();
        var interceptor = new DataChangeInterceptor(publisher.Object);
        await using var db = CreateTrackedContext(interceptor);

        db.Plants.Add(new Plant { Id = Guid.NewGuid(), Name = "Ca_chua_fail" });

        await interceptor.SavingChangesAsync(new DbContextEventData(null!, (_, _) => string.Empty, db), default);
        await interceptor.SaveChangesFailedAsync(new DbContextErrorEventData(null!, (_, _) => string.Empty, db, new InvalidOperationException("boom")));
        await interceptor.SavedChangesAsync(new SaveChangesCompletedEventData(null!, (_, _) => string.Empty, db, 1), 1);

        publisher.Verify(p => p.PublishCatalogChangeAsync(), Times.Never);
    }

    private static AppDbContext CreateTrackedContext(DataChangeInterceptor interceptor)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseNpgsql("Host=localhost;Database=agrivision_unit_unused;Username=unused;Password=unused")
            .AddInterceptors(interceptor)
            .Options;
        return new AppDbContext(options);
    }

    private static async Task SimulateSaveAsync(DataChangeInterceptor interceptor, AppDbContext db, int affectedRows)
    {
        await interceptor.SavingChangesAsync(new DbContextEventData(null!, (_, _) => string.Empty, db), default);
        await interceptor.SavedChangesAsync(
            new SaveChangesCompletedEventData(null!, (_, _) => string.Empty, db, affectedRows),
            affectedRows);
    }
}
