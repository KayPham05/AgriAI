using AgriVision.ApiTests.Helpers;
using AgriVision.Infrastructure.Services;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Infrastructure.Persistence;
using AgriVision.Infrastructure.Persistence.Repositories;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Configuration;
using Testcontainers.PostgreSql;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AgriVision.ApiTests;

public class ImageDeletionWorkerTests(AgriVisionFactory factory) : IClassFixture<AgriVisionFactory>
{
    [Fact]
    public async Task Upgrade_RestrictsRuntimeAndLetsCleanupConfirmTheCommittedJob()
    {
        await using var postgres = new PostgreSqlBuilder("postgres:16-alpine").Build();
        await postgres.StartAsync();
        var connection = postgres.GetConnectionString();
        await using var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connection).Options);
        const string catalog = "20261213073000_CatalogReferenceImages";
        const string queue = "20261213120000_PendingImageDeletions";
        const string medicines = "20261213152000_MedicineCatalogImages";
        var migrations = db.Database.GetMigrations().ToArray();
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(catalog);
        var baseline = (await db.Database.GetAppliedMigrationsAsync()).ToArray();
        baseline.Should().Equal(migrations.TakeWhile(id => id != catalog).Append(catalog));
        baseline.Last().Should().Be(catalog);
        await db.Database.ExecuteSqlRawAsync("""
            CREATE ROLE tomari_runtime;
            CREATE ROLE tomari_cleanup;
            GRANT SELECT, UPDATE, DELETE ON predictions, prediction_images TO tomari_runtime;
            GRANT SELECT, DELETE ON prediction_details TO tomari_runtime;
            GRANT SELECT ON predictions, prediction_images, pending_image_uploads, users, plants, diseases TO tomari_cleanup;
            """);
        await migrator.MigrateAsync(queue);
        (await db.Database.GetAppliedMigrationsAsync()).Should().Equal(baseline.Append(queue));
        await migrator.MigrateAsync(medicines);
        (await db.Database.GetAppliedMigrationsAsync()).Should().Equal(baseline.Append(queue).Append(medicines));
        await db.Database.MigrateAsync();
        (await db.Database.GetAppliedMigrationsAsync()).Should().Equal(migrations);
        await db.Database.ExecuteSqlRawAsync("GRANT DELETE ON pending_image_uploads TO tomari_cleanup");
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["R2:ServiceUrl"] = "https://test.invalid", ["R2:BucketName"] = "test-bucket"
        }).Build();
        var target = new ImageDeletionTarget(config);
        var owner = Guid.NewGuid();
        var prediction = new AgriVision.Domain.Entities.Prediction { UserId = owner, Confidence = 0.9 };
        var image = new AgriVision.Domain.Entities.PredictionImage
        {
            PredictionId = prediction.Id, UploadedAt = DateTime.UtcNow, ExpiresAt = DateTime.UtcNow.AddDays(30)
        };
        var key = ImageStorageKey.Create(new(owner, prediction.Id, image.Id), ".png");
        image.ImagePublicId = prediction.ImagePublicId = key;
        prediction.Images.Add(image);
        await db.Database.ExecuteSqlAsync($"INSERT INTO users (id, full_name, email, created_at) VALUES ({owner}, 'Owner', 'owner@example.test', now())");
        db.Predictions.Add(prediction);
        await db.SaveChangesAsync();
        await db.Database.OpenConnectionAsync();
        await db.Database.ExecuteSqlRawAsync("SET ROLE tomari_runtime");
        await new PredictionRepository(db, target).DeleteAsync(prediction);
        (await db.Predictions.AnyAsync(p => p.Id == prediction.Id)).Should().BeFalse();
        (await db.Database.SqlQueryRaw<bool>("""
            SELECT has_table_privilege(current_user, 'pending_image_deletions', 'DELETE')
                OR has_any_column_privilege(current_user, 'pending_image_deletions', 'UPDATE')
                OR has_column_privilege(current_user, 'pending_image_deletions', 'attempts','INSERT')
                AS "Value"
            """).SingleAsync()).Should().BeFalse();

        await AssertDeniedAsync("DELETE FROM pending_image_deletions");
        await AssertDeniedAsync("UPDATE pending_image_deletions SET attempts = 1");
        await db.Database.ExecuteSqlRawAsync("RESET ROLE");
        await db.Database.ExecuteSqlAsync($"""
            INSERT INTO pending_image_uploads(object_key, user_id, created_at)
            VALUES ({key}, {owner}, now() - interval '2 hours')
            """);
        db.Medicines.Add(new AgriVision.Domain.Entities.Medicine
        {
            ProductName = "Referenced", ImageKey = key, ActiveIngredient = "Example", TargetUse = "Test",
            SourceUrl = "https://example.test", SafetyWarning = "Test only", LabelReference = "Fixture"
        });
        await db.SaveChangesAsync();

        var storage = new StorageDouble();
        storage.Objects[key] = [1];
        var services = new ServiceCollection().AddLogging().AddSingleton(target).AddSingleton<IImageStorage>(storage);
        services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connection + ";Options=-c role=tomari_cleanup"));
        await using var provider = services.BuildServiceProvider();
        (await ImageExpiryCleanup.RunAsync(provider)).Should().Be(1);
        storage.DeleteRequests.Should().BeEmpty();
        (await db.PendingImageUploads.AnyAsync()).Should().BeTrue();
        await db.Database.ExecuteSqlRawAsync("""
            GRANT SELECT(image_key) ON medicines TO tomari_cleanup;
            SET ROLE tomari_cleanup;
            """);
        await AssertDeniedAsync("SELECT product_name FROM medicines");
        await AssertDeniedAsync("UPDATE medicines SET image_key = NULL");
        await AssertDeniedAsync("UPDATE pending_image_deletions SET object_key = 'changed'");
        await db.Database.ExecuteSqlRawAsync("RESET ROLE");
        await db.Database.ExecuteSqlRawAsync("UPDATE pending_image_deletions SET next_attempt = now()");
        (await ImageExpiryCleanup.RunAsync(provider)).Should().Be(1);
        (await db.PendingImageUploads.AnyAsync()).Should().BeFalse();
        storage.DeleteRequests.Should().BeEmpty();
        (await db.Database.SqlQueryRaw<string>("SELECT last_error AS \"Value\" FROM pending_image_deletions")
            .SingleAsync()).Should().Be("referenced");

        await db.Database.ExecuteSqlRawAsync("""
            UPDATE medicines SET image_key = NULL;
            UPDATE pending_image_deletions SET status = 'pending', next_attempt = now();
            """);
        (await ImageDeletionWorker.RunAsync(provider)).Should().Be(0);

        async Task AssertDeniedAsync(string statement)
        {
            var error = await Assert.ThrowsAsync<Npgsql.PostgresException>(() => db.Database.ExecuteSqlRawAsync(statement));
            error.SqlState.Should().Be("42501");
        }

        storage.DeleteRequests.Should().Equal(key);
        storage.Objects.Should().BeEmpty();
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = DateTimeOffset.UtcNow;
        public Func<DateTimeOffset, DateTimeOffset>? OnRead;
        public override DateTimeOffset GetUtcNow()
        {
            if (OnRead != null) Now = OnRead(Now);
            return Now;
        }
    }

    [Theory]
    [InlineData("retry")]
    [InlineData("bucket")]
    [InlineData("legacy")]
    [InlineData("lease")]
    [InlineData("lease_expiring")]
    [InlineData("concurrent")]
    [InlineData("pending")]
    [InlineData("denied")]
    [InlineData("timeout")]
    [InlineData("retry_after")]
    [InlineData("expired_last_lease")]
    [InlineData("wrong_owner")]
    public async Task Worker_ProtectsObjectsAndRecoversClaims(string scenario)
    {
        var storage = new StorageDouble();
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(s =>
        {
            s.RemoveAll<IImageStorage>();
            s.AddSingleton<IImageStorage>(storage);
        }));
        var clock = new Clock();
        var owner = Guid.NewGuid();
        var prediction = Guid.NewGuid();
        var image = Guid.NewGuid();
        var key = scenario == "legacy" ? "r2/predictions/old.png" :
            ImageStorageKey.Create(new(owner, prediction, image), ".jpg");
        var target = scenario == "bucket" ? "test.invalid/wrong" : "test.invalid/test-bucket";
        storage.Objects[key] = [1, 2, 3];
        await using var scope = app.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.ExecuteSqlAsync($"""
            INSERT INTO pending_image_deletions(target, object_key, owner_id, prediction_id, image_id, reason)
            VALUES ({target}, {key}, {owner}, {prediction}, {image}, 'history')
            """);
        clock.Now = DateTimeOffset.UtcNow.AddMinutes(1);
        Task<int> Run() => ImageDeletionWorker.RunAsync(app.Services, clock);
        try
        {
            if (scenario == "pending")
            {
                await db.Database.ExecuteSqlAsync($"INSERT INTO pending_image_uploads(object_key, user_id, created_at) VALUES ({key}, {owner}, now())");
                (await Run()).Should().Be(1);
                storage.DeleteRequests.Should().BeEmpty();
                (await db.Database.SqlQueryRaw<string>("SELECT status AS \"Value\" FROM pending_image_deletions").SingleAsync()).Should().Be("pending");
                await db.Database.ExecuteSqlAsync($"DELETE FROM pending_image_uploads WHERE object_key = {key}");
                clock.Now = clock.Now.AddMinutes(1);
                (await Run()).Should().Be(0);
                storage.DeleteRequests.Should().Equal(key);
                storage.Objects.Should().BeEmpty();
                return;
            }
            if (scenario == "lease_expiring")
            {
                var reads = 0;
                clock.OnRead = current =>
                {
                    reads++;
                    return reads == 2 ? current.AddSeconds(115) : current;
                };
                (await Run()).Should().Be(1);
                clock.OnRead = null;
                storage.DeleteRequests.Should().BeEmpty();
                (await db.Database.SqlQueryRaw<string>("SELECT status AS \"Value\" FROM pending_image_deletions").SingleAsync()).Should().Be("leased");
                clock.Now = clock.Now.AddSeconds(10);
                (await Run()).Should().Be(0);
                storage.DeleteRequests.Should().Equal(key);
                storage.Objects.Should().BeEmpty();
                return;
            }
            if (scenario == "expired_last_lease")
                await db.Database.ExecuteSqlAsync($"""
                    UPDATE pending_image_deletions SET status = 'leased', attempts = 6,
                        lease_until = now(), lease_token = gen_random_uuid() WHERE image_id = {image}
                    """);
            if (scenario == "wrong_owner")
                await db.Database.ExecuteSqlAsync($"UPDATE pending_image_deletions SET owner_id = gen_random_uuid() WHERE image_id = {image}");
            if (scenario is "bucket" or "legacy" or "expired_last_lease" or "wrong_owner")
            {
                (await Run()).Should().Be(1);
                storage.DeleteRequests.Should().BeEmpty();
            }
            if (scenario == "denied")
            {
                storage.BeforeDeleteAsync = (_, _) => throw new ImageStorageException("synthetic", permanent: true);
                (await Run()).Should().Be(1);
                clock.Now = clock.Now.AddDays(1);
                (await Run()).Should().Be(1);
                storage.DeleteRequests.Should().Equal(key);
            }
            if (scenario is "timeout" or "retry_after")
            {
                storage.BeforeDeleteAsync = (_, _) => scenario == "timeout"
                    ? throw new TaskCanceledException()
                    : throw new ImageStorageException("synthetic", retryAfter: TimeSpan.FromMinutes(7));
                (await Run()).Should().Be(1);
                storage.BeforeDeleteAsync = null;
                clock.Now = clock.Now.AddMinutes(scenario == "timeout" ? 1 : 7).AddSeconds(-1);
                (await Run()).Should().Be(0);
                storage.Objects.Should().ContainKey(key);
                clock.Now = clock.Now.AddSeconds(1);
                (await Run()).Should().Be(0);
                storage.DeleteRequests.Should().Equal(key, key);
                storage.Objects.Should().BeEmpty();
                return;
            }
            if (scenario == "retry")
            {
                storage.FailDelete = true;
                foreach (var minutes in new[] { 1, 5, 15, 60, 240 })
                {
                    (await Run()).Should().Be(1);
                    clock.Now = clock.Now.AddMinutes(minutes).AddSeconds(-1);
                    (await Run()).Should().Be(0);
                    clock.Now = clock.Now.AddSeconds(1);
                }
                (await Run()).Should().Be(1);
                clock.Now = clock.Now.AddDays(1);
                (await Run()).Should().Be(1);
                storage.DeleteRequests.Should().HaveCount(6);
            }
            if (scenario is "lease" or "concurrent")
            {
                storage.BeforeDeleteAsync = async (_, _) =>
                {
                    storage.BeforeDeleteAsync = null;
                    if (scenario == "lease")
                    {
                        clock.Now = clock.Now.AddMinutes(2);
                        storage.Objects.TryRemove(key, out _);
                    }
                    (await Run()).Should().Be(0);
                };
                (await Run()).Should().Be(scenario == "lease" ? 1 : 0);
                storage.DeleteRequests.Should().HaveCount(scenario == "lease" ? 2 : 1);
                storage.Objects.Should().BeEmpty();
                (await db.Database.SqlQueryRaw<int>("SELECT count(*)::int AS \"Value\" FROM pending_image_deletions").SingleAsync()).Should().Be(0);
                return;
            }
            storage.Objects.Should().ContainKey(key);
            (await db.Database.SqlQueryRaw<string>("SELECT status AS \"Value\" FROM pending_image_deletions").SingleAsync()).Should().Be("blocked");
        }
        finally
        {
            await db.Database.ExecuteSqlAsync($"DELETE FROM pending_image_deletions WHERE image_id = {image}");
            await db.Database.ExecuteSqlAsync($"DELETE FROM pending_image_uploads WHERE object_key = {key}");
        }
    }
}
