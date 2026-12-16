using System.Text.Json;
using System.Text.Json.Nodes;
using AgriVision.Application.DTOs.Prediction;
using AgriVision.Application.Services.Implementations;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Persistence;
using AgriVision.Infrastructure.Services;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using Testcontainers.PostgreSql;

namespace AgriVision.IntegrationTests.Persistence;

// Real PostgreSQL: the migration is raw SQL, so only a real database proves it.
public class TomatoOnlyCatalogMigrationTests
{
    private const string Before = "20261107134812_PasswordChangeTokenPurpose";
    private const string Target = "20261206110000_TomatoOnlyCatalog";
    private static readonly string[] TomatoOnlyDiseases =
    [
        "Chay_la_som", "Dom_la_Septoria", "Dom_muc_tieu", "Dom_vi_khuan", "Khoe_manh",
        "Moc_la", "Moc_suong", "Nhen_do", "Virus_kham_la", "Virus_xoan_vang_la"
    ];

    [Fact]
    public async Task FreshDatabase_EndsWithOnlyTheTenTomatoClasses_AndIsRepeatable()
    {
        await using var postgres = NewPostgres();
        await postgres.StartAsync();
        await using var db = NewContext(postgres);

        await db.Database.MigrateAsync();
        await db.Database.MigrateAsync();

        (await db.Plants.Select(p => p.Name).ToListAsync()).Should().Equal("Ca_chua");
        var pairs = await db.PlantDiseases.OrderBy(p => p.ClassIndex).ToListAsync();
        pairs.Select(p => p.ClassIndex).Should().Equal(Enumerable.Range(0, 10).Select(i => (int?)i));
        pairs.Should().OnlyContain(p => p.ClassName!.StartsWith("Ca_chua___") && p.IsActive);
        (await db.Diseases.Select(d => d.Name).OrderBy(n => n).ToListAsync()).Should().Equal(TomatoOnlyDiseases.OrderBy(n => n));
        (await db.Database.GetAppliedMigrationsAsync()).Should().Contain(Target);
    }

    [Fact]
    public async Task ReferenceImages_BackfillOnlyMissingTomatoImages_AndRollbackKeepsExistingUploads()
    {
        const string referenceMigration = "20261213073000_CatalogReferenceImages";
        const string prefix = "bundled/catalog/v1/";
        await using var postgres = NewPostgres();
        await postgres.StartAsync();
        await using var db = NewContext(postgres);
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(Target);

        var leafMold = await db.Diseases.SingleAsync(d => d.Name == "Moc_la");
        var existingImage = $"category/disease/{leafMold.Id:D}/{Guid.NewGuid():D}.webp";
        leafMold.ImageKey = existingImage;
        var shared = await db.Diseases.SingleAsync(d => d.Name == "Khoe_manh");
        db.PlantDiseases.Add(new PlantDisease { Plant = new Plant { Name = "Custom" }, Disease = shared });
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        await migrator.MigrateAsync(referenceMigration);
        (await db.Plants.Where(p => p.Name == "Ca_chua").Select(p => p.ImageKey).SingleAsync())
            .Should().Be(prefix + "tomato-plant.jpg");
        (await db.Diseases.CountAsync(d => d.ImageKey != null && d.ImageKey.StartsWith(prefix)))
            .Should().Be(8);
        (await db.Diseases.Where(d => d.Id == leafMold.Id).Select(d => d.ImageKey).SingleAsync())
            .Should().Be(existingImage);
        (await db.Diseases.Where(d => d.Id == shared.Id).Select(d => d.ImageKey).SingleAsync())
            .Should().BeNull();

        await migrator.MigrateAsync(Target);
        (await db.Plants.AnyAsync(p => p.ImageKey != null)).Should().BeFalse();
        (await db.Diseases.Where(d => d.ImageKey != null).Select(d => d.ImageKey).ToListAsync())
            .Should().Equal(existingImage);
    }

    [Fact]
    public async Task MedicinePackagingMigrations_BackfillOnlyMatchingProductsAtEachVersion()
    {
        await using var postgres = NewPostgres();
        await postgres.StartAsync();
        await using var db = NewContext(postgres);
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync("20261213073000_CatalogReferenceImages");

        string[] withPhoto =
        [
            "Dithane M-45 80WP", "Insuran 50WG", "Infinito 687.5SC", "Danjiri 10SC", "Newtracon 70WP",
            "Revus Opti 440SC", "BM Bordeaux M 25WP", "Profiler 711.1WG", "Amistar 250 SC",
            "Ortiva 600SC", "Cevya 400SC", "Polyram 80WG", "Antracol 70WP", "Anti-xo 200WP",
            "Anmite 40SC", "Prev-AM 5.4ME", "Mallot 50DC", "Movento 150OD", "Oshin 20WP"
        ];
        string[] additionalPhotos = ["Agrovertin 50EC", "Flint pro 648WG", "Penncozeb 75WG, 80 WP", "Rovral 50WP"];
        string[] version3Photos = ["Triforce 500WG"];
        string[] withoutPhoto = ["Perolis 170SC", "Regalia 12SL", "Amistar 250 WP"];
        foreach (var name in withPhoto.Concat(additionalPhotos).Concat(version3Photos).Concat(withoutPhoto))
            await InsertLegacyMedicine(db, Medicine(name));

        await migrator.MigrateAsync("20261213152000_MedicineCatalogImages");
        var originalReferences = await db.Medicines.AsNoTracking()
            .Where(m => m.ReferenceImageUrl != null).Select(m => m.ProductName).ToListAsync();
        originalReferences.Should().BeEquivalentTo(withPhoto);

        await migrator.MigrateAsync("20261215120000_AdditionalMedicinePackagingImages");
        var version2References = await db.Medicines.AsNoTracking()
            .Where(m => m.ReferenceImageUrl != null).Select(m => m.ProductName).ToListAsync();
        version2References.Should().BeEquivalentTo(withPhoto.Concat(additionalPhotos));

        await db.Database.MigrateAsync();
        await db.Database.MigrateAsync();

        var medicines = await db.Medicines.ToListAsync();
        medicines.Where(m => m.ReferenceImageUrl != null).Select(m => m.ProductName)
            .Should().BeEquivalentTo(withPhoto.Concat(additionalPhotos).Concat(version3Photos));
        medicines.Where(m => m.ReferenceImageUrl == null).Select(m => m.ProductName).Should().BeEquivalentTo(withoutPhoto);
        medicines.Where(m => m.ReferenceImageUrl != null).Should().OnlyContain(m =>
            m.ReferenceImageUrl!.StartsWith("https://") && m.ReferenceImageSourceUrl!.StartsWith("https://"));
        medicines.Should().OnlyContain(m => m.ImageKey == null);
    }

    [Fact]
    public async Task MedicinePackagingDowngrade_PreservesUploadedImageKeys()
    {
        await using var postgres = NewPostgres();
        await postgres.StartAsync();
        await using var db = NewContext(postgres);
        await db.Database.MigrateAsync();
        var medicine = Medicine("Medicine with packaging");
        var key = $"category/medicine/{medicine.Id:D}/{Guid.NewGuid():D}/{Guid.NewGuid():D}.png";
        medicine.ImageKey = key;
        db.Medicines.Add(medicine);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        // Roll back only MedicineCatalogImages so its database guard is exercised.
        var downgrade = () => db.GetService<IMigrator>().MigrateAsync("20261213120000_PendingImageDeletions");

        await downgrade.Should().ThrowAsync<PostgresException>().WithMessage("*Remove uploaded medicine images*");
        (await db.Medicines.Where(m => m.Id == medicine.Id).Select(m => m.ImageKey).SingleAsync()).Should().Be(key);
        (await db.Database.GetAppliedMigrationsAsync()).Should().Contain("20261213152000_MedicineCatalogImages");
    }

    [Fact]
    public async Task VietnameseDiseaseNamesMigration_NormalizesLegacyNames_PreservesCustomNames_AndRevertsCleanly()
    {
        const string beforeNames = "20261213152000_MedicineCatalogImages";
        const string namesMigration = "20261215091500_TomatoVietnameseDiseaseNames";
        const string customAdminName = "Bệnh cháy lá sớm (tùy chỉnh)";

        await using var postgres = NewPostgres();
        await postgres.StartAsync();
        await using var db = NewContext(postgres);
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(beforeNames);

        // Simulate legacy unaccented / blank / raw-key names and one admin-customized disease name.
        await db.Diseases.Where(d => d.Name == "Chay_la_som")
            .ExecuteUpdateAsync(s => s.SetProperty(d => d.VietnameseName, customAdminName));
        await db.Diseases.Where(d => d.Name == "Dom_la_Septoria")
            .ExecuteUpdateAsync(s => s.SetProperty(d => d.VietnameseName, (string?)null));
        await db.Diseases.Where(d => d.Name == "Dom_muc_tieu")
            .ExecuteUpdateAsync(s => s.SetProperty(d => d.VietnameseName, "   "));
        await db.Diseases.Where(d => d.Name == "Dom_vi_khuan")
            .ExecuteUpdateAsync(s => s.SetProperty(d => d.VietnameseName, "Dom_vi_khuan"));
        await db.Diseases.Where(d => d.Name == "Moc_la")
            .ExecuteUpdateAsync(s => s.SetProperty(d => d.VietnameseName, "Moc la"));
        db.ChangeTracker.Clear();

        await migrator.MigrateAsync(namesMigration);

        var afterUp = await db.Diseases.AsNoTracking().ToDictionaryAsync(d => d.Name, d => d.VietnameseName);
        afterUp["Chay_la_som"].Should().Be(customAdminName);
        afterUp["Dom_la_Septoria"].Should().Be("Đốm lá Septoria");
        afterUp["Dom_muc_tieu"].Should().Be("Đốm mục tiêu");
        afterUp["Dom_vi_khuan"].Should().Be("Đốm vi khuẩn");
        afterUp["Moc_la"].Should().Be("Mốc lá");
        afterUp["Moc_suong"].Should().Be("Mốc sương (Sương mai)");
        afterUp["Nhen_do"].Should().Be("Nhện đỏ");
        afterUp["Virus_kham_la"].Should().Be("Virus khảm lá (ToMV)");
        afterUp["Virus_xoan_vang_la"].Should().Be("Virus xoăn vàng lá (TYLCV)");

        // Down() reverts only normalized names back to replace(name, '_', ' ') and keeps admin-customized names.
        await migrator.MigrateAsync(beforeNames);

        var afterDown = await db.Diseases.AsNoTracking().ToDictionaryAsync(d => d.Name, d => d.VietnameseName);
        afterDown["Chay_la_som"].Should().Be(customAdminName);
        afterDown["Dom_la_Septoria"].Should().Be("Dom la Septoria");
        afterDown["Dom_muc_tieu"].Should().Be("Dom muc tieu");
        afterDown["Dom_vi_khuan"].Should().Be("Dom vi khuan");
        afterDown["Moc_la"].Should().Be("Moc la");
        afterDown["Moc_suong"].Should().Be("Moc suong");
        afterDown["Nhen_do"].Should().Be("Nhen do");
        afterDown["Virus_kham_la"].Should().Be("Virus kham la");
        afterDown["Virus_xoan_vang_la"].Should().Be("Virus xoan vang la");
    }

    [Fact]
    public async Task Up_RemovesOtherPlantsAndTheirLinks_ButKeepsTomatoHistoryAndCustomRows()
    {
        await using var postgres = NewPostgres();
        await postgres.StartAsync();
        await using var db = NewContext(postgres);
        await db.GetService<IMigrator>().MigrateAsync(Before);
        var coffee = await PairAsync(db, "Ca_phe___Dom_chay_phoma");
        var pepper = await PairAsync(db, "Ot___Dom_vi_khuan");
        var tomato = await PairAsync(db, "Ca_chua___Dom_vi_khuan");
        var tomatoIds = await db.PlantDiseases.Where(p => p.Plant.Name == "Ca_chua").Select(p => p.Id).OrderBy(i => i).ToListAsync();

        var custom = new PlantDisease
        {
            Plant = new Plant { Name = "Custom_plant" }, Disease = new Disease { Name = "Custom_disease" },
            ClassName = null, ClassIndex = null
        };
        var kept = Medicine("Kept");
        var dropped = Medicine("Dropped");
        var shared = Document("Shared with tomato");
        var coffeeOnly = Document("Coffee only");
        db.AddRange(custom, shared, coffeeOnly);
        await db.SaveChangesAsync();
        await InsertLegacyMedicine(db, kept);
        await InsertLegacyMedicine(db, dropped);
        db.MedicineUses.AddRange(
            new MedicineUse { MedicineId = kept.Id, PlantDiseaseId = coffee.Id, LabelDirections = "d" },
            new MedicineUse { MedicineId = kept.Id, PlantDiseaseId = tomato.Id, LabelDirections = "d" },
            new MedicineUse { MedicineId = dropped.Id, PlantDiseaseId = pepper.Id, LabelDirections = "d" });
        db.KnowledgeDocumentPlantDiseases.AddRange(
            new KnowledgeDocumentPlantDisease { KnowledgeDocumentId = shared.Id, PlantDiseaseId = coffee.Id },
            new KnowledgeDocumentPlantDisease { KnowledgeDocumentId = shared.Id, PlantDiseaseId = tomato.Id },
            new KnowledgeDocumentPlantDisease { KnowledgeDocumentId = coffeeOnly.Id, PlantDiseaseId = coffee.Id });
        // Primary on coffee with a tomato Top-K row, and the reverse; both snapshots are produced by the app itself.
        var onCoffee = Stored(coffee, tomato);
        var onTomato = Stored(tomato, coffee);
        db.Predictions.AddRange(onCoffee, onTomato);
        await db.SaveChangesAsync();
        // Adding links sends a document back to review, so publish both again to see the migration's own effect.
        await db.KnowledgeDocuments.Where(d => d.Id == shared.Id || d.Id == coffeeOnly.Id)
            .ExecuteUpdateAsync(s => s.SetProperty(d => d.IsApproved, true).SetProperty(d => d.IsPublic, true));
        db.ChangeTracker.Clear();
        var coffeeSnapshot = onCoffee.ResultSnapshotJson;
        var tomatoSnapshot = onTomato.ResultSnapshotJson;

        await db.Database.MigrateAsync();

        (await db.Plants.Select(p => p.Name).OrderBy(n => n).ToListAsync()).Should().Equal("Ca_chua", "Custom_plant");
        (await db.PlantDiseases.Where(p => p.Plant.Name == "Ca_chua").Select(p => p.Id).OrderBy(i => i).ToListAsync()).Should().Equal(tomatoIds);
        (await db.PlantDiseases.AnyAsync(p => p.Id == custom.Id)).Should().BeTrue();
        (await db.Diseases.Select(d => d.Name).OrderBy(n => n).ToListAsync())
            .Should().Equal(TomatoOnlyDiseases.Append("Custom_disease").OrderBy(n => n));

        // Uses and links on removed pairs are gone; the tomato ones stay.
        (await db.MedicineUses.Select(u => u.PlantDiseaseId).ToListAsync()).Should().Equal(tomato.Id);
        (await db.KnowledgeDocumentPlantDiseases.Select(l => l.PlantDiseaseId).ToListAsync()).Should().Equal(tomato.Id);
        // A medicine left without uses is made private instead of lingering as a public orphan.
        (await db.Medicines.SingleAsync(m => m.Id == dropped.Id)).IsPublic.Should().BeFalse();
        (await db.Medicines.SingleAsync(m => m.Id == kept.Id)).IsPublic.Should().BeTrue();
        // A document that still describes tomato keeps its review state; one left with no link goes back to review.
        (await db.KnowledgeDocuments.SingleAsync(d => d.Id == shared.Id)).Should().Match<KnowledgeDocument>(d => d.IsApproved && d.IsPublic);
        (await db.KnowledgeDocuments.SingleAsync(d => d.Id == coffeeOnly.Id)).Should().Match<KnowledgeDocument>(d => !d.IsApproved && !d.IsPublic);

        // History stays: the stored snapshot is untouched, still decodes with plant and disease names,
        // and only the live catalog link is cleared.
        var history = await db.Predictions.Include(p => p.PredictionDetails).SingleAsync(p => p.Id == onCoffee.Id);
        history.PredictedPlantDiseaseId.Should().BeNull();
        SameJson(history.ResultSnapshotJson, coffeeSnapshot);
        var result = JsonSerializer.Deserialize<PredictionResultDto>(history.ResultSnapshotJson!, new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
        result.PredictedPlantDisease.Plant.Name.Should().Be("Ca_phe");
        result.PredictedPlantDisease.Disease.Name.Should().Be("Dom_chay_phoma");
        result.PredictionDetails.Select(d => d.PlantDisease!.Plant.Name).Should().BeEquivalentTo("Ca_phe", "Ca_chua");
        history.PredictionDetails.Select(d => d.PlantDiseaseId).Should().BeEquivalentTo(new Guid?[] { null, tomato.Id });
        var tomatoHistory = await db.Predictions.Include(p => p.PredictionDetails).SingleAsync(p => p.Id == onTomato.Id);
        tomatoHistory.PredictedPlantDiseaseId.Should().Be(tomato.Id);
        SameJson(tomatoHistory.ResultSnapshotJson, tomatoSnapshot);
        tomatoHistory.PredictionDetails.Select(d => d.PlantDiseaseId).Should().BeEquivalentTo(new Guid?[] { tomato.Id, null });
    }

    [Fact]
    public async Task Up_RemovesDatasetDiseasesLeftWithoutPairsByAnEarlierPlantDeletion_ButKeepsCustomUse()
    {
        await using var postgres = NewPostgres();
        await postgres.StartAsync();
        await using var db = NewContext(postgres);
        await db.GetService<IMigrator>().MigrateAsync(Before);
        var adminId = Guid.NewGuid();
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO users (id, full_name, email, role, created_at)
            VALUES ({adminId}, 'Catalog admin', 'admin@example.test', 'Admin', now());
            """);
        // A dataset disease an admin attached to a hand-made plant is custom data, as is a lone custom disease.
        var rust = await db.Diseases.SingleAsync(d => d.Name == "Gi_sat");
        var customUse = new PlantDisease { Plant = new Plant { Name = "Custom_plant" }, DiseaseId = rust.Id };
        db.AddRange(customUse, new Disease { Name = "Custom_disease" });
        await db.SaveChangesAsync();
        var coffeeId = await db.Plants.Where(p => p.Name == "Ca_phe").Select(p => p.Id).SingleAsync();
        // Deleting a plant in the admin catalog removes its pairs but keeps every disease.
        await new CatalogDeletionService(db, new ImageUploadJournal(db, new ConfigurationBuilder().Build()),
            new ServiceCollection().BuildServiceProvider(), NullLogger<CatalogDeletionService>.Instance)
            .DeleteAsync("plants", coffeeId, adminId);
        db.ChangeTracker.Clear();
        (await db.Diseases.AnyAsync(d => d.Name == "Dom_chay_phoma" && !db.PlantDiseases.Any(p => p.DiseaseId == d.Id)))
            .Should().BeTrue("the earlier deletion leaves the coffee-only disease without a pair");

        await db.Database.MigrateAsync();

        (await db.Diseases.Select(d => d.Name).OrderBy(n => n).ToListAsync())
            .Should().Equal(TomatoOnlyDiseases.Append("Custom_disease").Append("Gi_sat").OrderBy(n => n));
        (await db.PlantDiseases.AnyAsync(p => p.Id == customUse.Id)).Should().BeTrue();
    }

    [Theory]
    [InlineData("snapshot-null", "no usable result snapshot")]
    [InlineData("snapshot-null-only-in-top-k", "no usable result snapshot")]
    [InlineData("snapshot-json-null", "no usable result snapshot")]
    [InlineData("snapshot-without-names", "no usable result snapshot")]
    [InlineData("snapshot-missing-top-k", "no usable result snapshot")]
    [InlineData("snapshot-top-k-without-disease-name", "no usable result snapshot")]
    [InlineData("plant-image", "has a stored image")]
    [InlineData("disease-image", "has a stored image")]
    [InlineData("orphaned-disease-image", "has a stored image")]
    public async Task Up_StopsAndChangesNothing_WhenDataCannotBeRemovedSafely(string problem, string expectedError)
    {
        await using var postgres = NewPostgres();
        await postgres.StartAsync();
        await using var db = NewContext(postgres);
        await db.GetService<IMigrator>().MigrateAsync(Before);
        var coffee = await PairAsync(db, "Ca_phe___Dom_chay_phoma");
        var tomato = await PairAsync(db, "Ca_chua___Dom_vi_khuan");
        switch (problem)
        {
            case "snapshot-null":
                db.Predictions.Add(Broken(coffee, null));
                break;
            case "snapshot-null-only-in-top-k":
                var topK = Broken(tomato, null);
                topK.PredictionDetails.Add(new PredictionDetail { PlantDiseaseId = coffee.Id, Probability = .1, Rank = 2 });
                db.Predictions.Add(topK);
                break;
            case "snapshot-json-null":
                db.Predictions.Add(Broken(coffee, "null"));
                break;
            case "snapshot-without-names":
                db.Predictions.Add(Broken(coffee, "{\"captured\":true}"));
                break;
            case "snapshot-missing-top-k":
                // Valid primary names, but the Top-K row on the removed plant is not in the snapshot.
                var withoutTopK = Stored(tomato, coffee);
                var node = JsonNode.Parse(withoutTopK.ResultSnapshotJson!)!.AsObject();
                node.Remove("predictionDetails");
                withoutTopK.ResultSnapshotJson = node.ToJsonString();
                db.Predictions.Add(withoutTopK);
                break;
            case "snapshot-top-k-without-disease-name":
                // The Top-K row on the removed plant keeps its plant name but lost the disease name.
                var withoutDiseaseName = Stored(tomato, coffee);
                var root = JsonNode.Parse(withoutDiseaseName.ResultSnapshotJson!)!.AsObject();
                var coffeeRow = root["predictionDetails"]!.AsArray()
                    .Single(e => e!["plantDisease"]!["id"]!.GetValue<string>() == coffee.Id.ToString())!;
                coffeeRow["plantDisease"]!["disease"]!.AsObject().Remove("name");
                withoutDiseaseName.ResultSnapshotJson = root.ToJsonString();
                db.Predictions.Add(withoutDiseaseName);
                break;
            case "plant-image":
                (await db.Plants.SingleAsync(p => p.Id == coffee.PlantId)).ImageKey = "plants/coffee.jpg";
                break;
            case "orphaned-disease-image":
                // A dataset disease whose last pair was already deleted still needs its photo retired first.
                await db.PlantDiseases.Where(p => p.Id == coffee.Id).ExecuteDeleteAsync();
                (await db.Diseases.SingleAsync(d => d.Id == coffee.DiseaseId)).ImageKey = "diseases/blight.jpg";
                break;
            default:
                (await db.Diseases.SingleAsync(d => d.Id == coffee.DiseaseId)).ImageKey = "diseases/blight.jpg";
                break;
        }
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        var plantsBefore = await db.Plants.CountAsync();
        var pairsBefore = await db.PlantDiseases.CountAsync();
        var diseasesBefore = await db.Diseases.CountAsync();

        var migrate = () => db.Database.MigrateAsync();

        await migrate.Should().ThrowAsync<PostgresException>().WithMessage("*" + expectedError + "*");
        (await db.Plants.CountAsync()).Should().Be(plantsBefore);
        (await db.PlantDiseases.CountAsync()).Should().Be(pairsBefore);
        (await db.Diseases.CountAsync()).Should().Be(diseasesBefore);
        (await db.Database.GetAppliedMigrationsAsync()).Should().NotContain(Target);
    }

    [Fact]
    public async Task Down_IsRejected_BecauseRemovedCatalogRowsCannotBeRebuilt()
    {
        await using var postgres = NewPostgres();
        await postgres.StartAsync();
        await using var db = NewContext(postgres);
        await db.Database.MigrateAsync();

        var downgrade = () => db.GetService<IMigrator>().MigrateAsync(Before);

        await downgrade.Should().ThrowAsync<NotSupportedException>().WithMessage("*forward-only*");
        (await db.Plants.CountAsync()).Should().Be(1);
    }

    // jsonb normalises key order and spacing, so compare content rather than text.
    private static void SameJson(string? actual, string? expected) =>
        JsonNode.DeepEquals(JsonNode.Parse(actual!), JsonNode.Parse(expected!)).Should().BeTrue("the stored snapshot must be untouched");

    private static PostgreSqlContainer NewPostgres() => new PostgreSqlBuilder("postgres:16-alpine")
        .WithDatabase("tomato_only_test").WithUsername("testuser").WithPassword("testpassword").Build();

    private static AppDbContext NewContext(PostgreSqlContainer postgres) =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(postgres.GetConnectionString()).Options);

    private static Task<PlantDisease> PairAsync(AppDbContext db, string className) =>
        db.PlantDiseases.AsNoTracking().Include(p => p.Plant).Include(p => p.Disease).SingleAsync(p => p.ClassName == className);

    // A prediction whose snapshot is exactly what the app stores when a catalog row is about to be deleted.
    private static Prediction Stored(PlantDisease primary, PlantDisease second)
    {
        var shape = new Prediction
        {
            PredictedPlantDisease = primary,
            PredictionDetails =
            [
                new PredictionDetail { PlantDisease = primary, Probability = .9, Rank = 1 },
                new PredictionDetail { PlantDisease = second, Probability = .1, Rank = 2 }
            ]
        };
        PredictionService.PreserveBeforeCatalogDeletion(shape);
        var stored = Broken(primary, shape.ResultSnapshotJson);
        stored.PredictionDetails.Add(new PredictionDetail { PlantDiseaseId = primary.Id, Probability = .9, Rank = 1 });
        stored.PredictionDetails.Add(new PredictionDetail { PlantDiseaseId = second.Id, Probability = .1, Rank = 2 });
        return stored;
    }

    private static Prediction Broken(PlantDisease primary, string? snapshot) => new()
    {
        ImagePath = "/a.jpg", Confidence = .9, PredictedPlantDiseaseId = primary.Id, ResultSnapshotJson = snapshot
    };

    private static Medicine Medicine(string name) => new()
    {
        ProductName = name, ActiveIngredient = "x", TargetUse = "y", SourceUrl = "https://example.org",
        SafetyWarning = "w", LabelReference = "l", IsApproved = true, IsPublic = true
    };

    private static Task<int> InsertLegacyMedicine(AppDbContext db, Medicine medicine) =>
        db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO medicines (id, product_name, active_ingredient, target_use, source_url, safety_warning,
                label_reference, is_approved, is_public, is_active, created_at, updated_at)
            VALUES ({medicine.Id}, {medicine.ProductName}, {medicine.ActiveIngredient}, {medicine.TargetUse},
                {medicine.SourceUrl}, {medicine.SafetyWarning}, {medicine.LabelReference},
                {medicine.IsApproved}, {medicine.IsPublic}, {medicine.IsActive}, {medicine.CreatedAt}, {medicine.UpdatedAt});
            """);

    private static KnowledgeDocument Document(string title) =>
        new() { Title = title, Content = "c", SourceUrl = "https://example.org" };
}
