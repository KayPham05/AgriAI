using System.Text.Json.Nodes;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Persistence;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using static AgriVision.TestSupport.CatalogContentTestData;

namespace AgriVision.IntegrationTests.Persistence;

// Real PostgreSQL with the real migrations: triggers, check constraints and table locks are part of what is tested.
public class CatalogContentImportTests(AgriVisionFactory factory) : IClassFixture<AgriVisionFactory>
{
    private IServiceProvider Services => factory.Services;

    [Fact]
    public async Task Import_WritesApprovedEntries_AndSecondRunReportsNoChanges()
    {
        var suffix = Suffix();
        await using var restore = await Restore.CaptureAsync(Services, suffix);
        var path = WriteApproved(Content(suffix));

        var first = await RunAsync(Services, path);
        first.Code.Should().Be(0, first.Output);
        first.Output.Should().Contain("committed");

        await using var scope = Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var medicine = await db.Medicines.Include(m => m.Uses).SingleAsync(m => m.ProductName == ProductName(suffix));
        medicine.Should().Match<Medicine>(m => m.IsActive && m.IsApproved && m.IsPublic);
        medicine.Uses.Should().ContainSingle().Which.Should().Match<MedicineUse>(u => u.IsApproved && u.IsLabelVerified);
        var document = await db.KnowledgeDocuments.Include(d => d.PlantDiseases).SingleAsync(d => d.Title == DocumentTitle(suffix));
        document.Should().Match<KnowledgeDocument>(d => d.IsActive && d.IsApproved && d.IsPublic);
        document.PlantDiseases.Should().ContainSingle();
        var disease = await db.PlantDiseases.Where(p => p.ClassIndex == 6).Select(p => p.Disease).SingleAsync();
        disease.Description.Should().Be($"Mo ta {suffix}");
        disease.IsContentApproved.Should().BeTrue();

        var second = await RunAsync(Services, path);
        second.Code.Should().Be(0, second.Output);
        second.Output.Should().Contain(", 0 changes.");
    }

    [Fact]
    public async Task DryRun_WritesNothing_AndPrintsEveryEntryHash()
    {
        var suffix = Suffix();
        await using var restore = await Restore.CaptureAsync(Services, suffix);
        var root = Content(suffix);
        var path = WriteApproved(root);

        var run = await RunAsync(Services, path, dryRun: true);

        run.Code.Should().Be(0, run.Output);
        run.Output.Should().Contain("dry-run, rolled back").And.Contain("+ create medicine");
        var content = CatalogContentFile.Parse(root.ToJsonString()).Content!;
        run.Output.Should().Contain(content.Medicines.Single().Review.Hash).And.Contain(content.Documents.Single().Review.Hash);
        await using var scope = Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.Medicines.AnyAsync(m => m.ProductName == ProductName(suffix))).Should().BeFalse();
        (await db.KnowledgeDocuments.AnyAsync(d => d.Title == DocumentTitle(suffix))).Should().BeFalse();
        (await db.Diseases.AnyAsync(d => d.Description == $"Mo ta {suffix}")).Should().BeFalse();
    }

    [Fact]
    public async Task DraftEntriesAndStaleHashes_WriteNothing()
    {
        var suffix = Suffix();
        await using var restore = await Restore.CaptureAsync(Services, suffix);

        // Everything draft: nothing is written and the run still succeeds.
        var drafts = await RunAsync(Services, Write(Content(suffix)));
        drafts.Code.Should().Be(0, drafts.Output);
        drafts.Output.Should().Contain("PENDING (draft)").And.Contain("0 approved");

        // Approved, then edited: the stale hash makes the entry pending again.
        var root = Content(suffix);
        WriteApproved(root);
        root["medicines"]![0]!["safetyWarning"] = "Noi dung da bi sua sau khi duyet.";
        root["documents"]![0]!["content"] = "Noi dung tai lieu da bi sua.";
        var stale = await RunAsync(Services, Write(root));
        stale.Code.Should().Be(0, stale.Output);
        stale.Output.Should().Contain("contentHash does not match");

        await using var scope = Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.Medicines.AnyAsync(m => m.ProductName == ProductName(suffix))).Should().BeFalse();
        (await db.KnowledgeDocuments.AnyAsync(d => d.Title == DocumentTitle(suffix))).Should().BeFalse();
    }

    [Fact]
    public async Task UsesAreWrittenOnlyWhenBothTheUseAndItsMedicineAreApproved()
    {
        var suffix = Suffix();
        await using var restore = await Restore.CaptureAsync(Services, suffix);

        (await RunAsync(Services, WriteApproved(Content(suffix), kind => kind != "medicine"))).Code.Should().Be(0);
        await using (var scope = Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.Medicines.AnyAsync(m => m.ProductName == ProductName(suffix))).Should().BeFalse("an approved use cannot create an unapproved medicine");
        }

        (await RunAsync(Services, WriteApproved(Content(suffix), kind => kind != "use"))).Code.Should().Be(0);
        await using var verify = Services.CreateAsyncScope();
        var verifyDb = verify.ServiceProvider.GetRequiredService<AppDbContext>();
        var medicine = await verifyDb.Medicines.Include(m => m.Uses).SingleAsync(m => m.ProductName == ProductName(suffix));
        medicine.Uses.Should().BeEmpty();
        medicine.IsPublic.Should().BeFalse("a medicine without an approved use is never public");
    }

    [Fact]
    public async Task Triggers_DoNotLeaveStaleFlags_WhenContentOrActivityChanges()
    {
        var suffix = Suffix();
        await using var restore = await Restore.CaptureAsync(Services, suffix);
        (await RunAsync(Services, WriteApproved(Content(suffix)))).Code.Should().Be(0);

        // An inactive document loses approval through its trigger; re-importing restores the reviewed state.
        await using (var scope = Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.KnowledgeDocuments.Where(d => d.Title == DocumentTitle(suffix)).ExecuteUpdateAsync(s => s.SetProperty(d => d.IsActive, false));
            (await db.KnowledgeDocuments.AsNoTracking().SingleAsync(d => d.Title == DocumentTitle(suffix))).IsPublic.Should().BeFalse();
        }
        var again = Content(suffix);
        (await RunAsync(Services, WriteApproved(again))).Code.Should().Be(0);

        // A medicine whose content and label change gets its flags back in the final state.
        var changed = Content(suffix, directions: "Huong dan nhan da cap nhat.");
        changed["medicines"]![0]!["safetyWarning"] = "Canh bao an toan da cap nhat.";
        var update = await RunAsync(Services, WriteApproved(changed));
        update.Code.Should().Be(0, update.Output);
        update.Output.Should().Contain("safetyWarning").And.Contain("labelDirections");

        await using var verify = Services.CreateAsyncScope();
        var verifyDb = verify.ServiceProvider.GetRequiredService<AppDbContext>();
        var document = await verifyDb.KnowledgeDocuments.AsNoTracking().SingleAsync(d => d.Title == DocumentTitle(suffix));
        document.Should().Match<KnowledgeDocument>(d => d.IsActive && d.IsApproved && d.IsPublic);
        var medicine = await verifyDb.Medicines.AsNoTracking().Include(m => m.Uses).SingleAsync(m => m.ProductName == ProductName(suffix));
        medicine.Should().Match<Medicine>(m => m.IsApproved && m.IsPublic && m.SafetyWarning == "Canh bao an toan da cap nhat.");
        medicine.Uses.Single().Should().Match<MedicineUse>(u => u.IsApproved && u.IsLabelVerified && u.LabelDirections == "Huong dan nhan da cap nhat.");
    }

    [Fact]
    public async Task HandEnteredUnapprovedUse_BlocksPublishing_AndFailsWhileThePublicMedicineHasIt()
    {
        var suffix = Suffix();
        await using var restore = await Restore.CaptureAsync(Services, suffix);
        var path = WriteApproved(Content(suffix));
        (await RunAsync(Services, path)).Code.Should().Be(0);
        await using (var scope = Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var medicineId = await db.Medicines.Where(m => m.ProductName == ProductName(suffix)).Select(m => m.Id).SingleAsync();
            var other = await db.PlantDiseases.Where(p => p.ClassIndex == 0).Select(p => p.Id).SingleAsync();
            db.MedicineUses.Add(new MedicineUse { MedicineId = medicineId, PlantDiseaseId = other, LabelDirections = "Nhap tay" });
            await db.SaveChangesAsync();
        }

        var rejected = await RunAsync(Services, path);
        rejected.Code.Should().Be(1);
        rejected.Output.Should().Contain("public but has a use that is not approved");

        await using (var scope = Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Medicines.Where(m => m.ProductName == ProductName(suffix)).ExecuteUpdateAsync(s => s.SetProperty(m => m.IsPublic, false));
        }
        var kept = await RunAsync(Services, path);
        kept.Code.Should().Be(0, kept.Output);
        kept.Output.Should().Contain("stays private");
        await using var verify = Services.CreateAsyncScope();
        (await verify.ServiceProvider.GetRequiredService<AppDbContext>().Medicines.AsNoTracking()
            .SingleAsync(m => m.ProductName == ProductName(suffix))).IsPublic.Should().BeFalse();
    }

    [Fact]
    public async Task DuplicateDocumentTitles_RejectTheImport_WithoutCreatingAnotherRow()
    {
        var suffix = Suffix();
        await using var restore = await Restore.CaptureAsync(Services, suffix);
        await using (var scope = Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.KnowledgeDocuments.AddRange(
                new KnowledgeDocument { Title = DocumentTitle(suffix), Content = "Ban 1", SourceUrl = "https://example.test/1" },
                new KnowledgeDocument { Title = DocumentTitle(suffix), Content = "Ban 2", SourceUrl = "https://example.test/2" });
            await db.SaveChangesAsync();
        }

        var run = await RunAsync(Services, WriteApproved(Content(suffix)));

        run.Code.Should().Be(1, run.Output);
        run.Output.Should().Contain("matches 2 database rows");
        await using var verify = Services.CreateAsyncScope();
        var verifyDb = verify.ServiceProvider.GetRequiredService<AppDbContext>();
        (await verifyDb.KnowledgeDocuments.CountAsync(d => d.Title == DocumentTitle(suffix))).Should().Be(2);
        (await verifyDb.Medicines.AnyAsync(m => m.ProductName == ProductName(suffix))).Should().BeFalse("a rejected import writes nothing");
    }

    [Fact]
    public async Task SharedDiseaseRow_OnlyChangesConditionType_AndNamesTheAffectedPlants()
    {
        var suffix = Suffix();
        await using var restore = await Restore.CaptureAsync(Services, suffix);
        var root = new JsonObject
        {
            ["diseases"] = new JsonArray(new JsonObject
            {
                ["className"] = "Ca_chua___Dom_vi_khuan", ["classIndex"] = 3, ["conditionType"] = "Disease", ["sources"] = new JsonArray(),
                ["review"] = new JsonObject { ["status"] = "draft", ["reviewer"] = null, ["reviewedAt"] = null, ["contentHash"] = "" }
            }),
            ["medicines"] = new JsonArray(),
            ["documents"] = new JsonArray()
        };
        // The catalog is tomato-only now, so share the disease row with a throwaway plant for this test.
        var sharer = $"Shared_{suffix}";
        Guid sharerPlantId;
        string[] before;
        await using (var scope = Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var tomatoPair = await db.PlantDiseases.SingleAsync(p => p.ClassName == "Ca_chua___Dom_vi_khuan");
            var plant = new Plant { Name = sharer };
            db.PlantDiseases.Add(new PlantDisease { Plant = plant, DiseaseId = tomatoPair.DiseaseId });
            await db.SaveChangesAsync();
            sharerPlantId = plant.Id;
            before = await db.PlantDiseases.Where(p => p.ClassName == "Ca_chua___Dom_vi_khuan")
                .Select(p => p.Disease.Description + "|" + p.Disease.IsContentApproved + "|" + p.Disease.Name).OrderBy(x => x).ToArrayAsync();
        }

        try
        {
            var run = await RunAsync(Services, WriteApproved(root));

            run.Code.Should().Be(0, run.Output);
            run.Output.Should().Contain("Shared rows:").And.Contain(sharer);
            await using var verify = Services.CreateAsyncScope();
            var verifyDb = verify.ServiceProvider.GetRequiredService<AppDbContext>();
            var after = await verifyDb.PlantDiseases.AsNoTracking().Where(p => p.ClassName == "Ca_chua___Dom_vi_khuan")
                .Select(p => p.Disease.Description + "|" + p.Disease.IsContentApproved + "|" + p.Disease.Name).OrderBy(x => x).ToArrayAsync();
            after.Should().Equal(before, "no content or approval flag is written to a row other plants share");
            (await verifyDb.PlantDiseases.Where(p => p.ClassIndex == 3).Select(p => p.Disease.ConditionType).SingleAsync()).Should().Be("Disease");
        }
        finally
        {
            await using var cleanup = Services.CreateAsyncScope();
            var cleanupDb = cleanup.ServiceProvider.GetRequiredService<AppDbContext>();
            await cleanupDb.PlantDiseases.Where(p => p.PlantId == sharerPlantId).ExecuteDeleteAsync();
            await cleanupDb.Plants.Where(p => p.Id == sharerPlantId).ExecuteDeleteAsync();
        }
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task SharedDiseaseContent_IsRefusedWhileAnotherPlantSharesTheRow_AndWrittenOnceOnlyTomatoUsesIt(bool sharerActive)
    {
        var suffix = Suffix();
        await using var restore = await Restore.CaptureAsync(Services, suffix);
        var root = Content(suffix, "Ca_chua___Dom_vi_khuan", 3);
        root["diseases"]![0]!["conditionType"] = "Disease";
        root["medicines"] = new JsonArray();
        root["documents"] = new JsonArray();
        var path = WriteApproved(root);

        var sharer = $"Shared_{suffix}";
        Guid sharerPlantId;
        string? descriptionBefore;
        await using (var scope = Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var tomatoPair = await db.PlantDiseases.Include(p => p.Disease).SingleAsync(p => p.ClassName == "Ca_chua___Dom_vi_khuan");
            descriptionBefore = tomatoPair.Disease.Description;
            var plant = new Plant { Name = sharer };
            // An inactive pair still owns the row, so it must block the write as well.
            db.PlantDiseases.Add(new PlantDisease { Plant = plant, DiseaseId = tomatoPair.DiseaseId, IsActive = sharerActive });
            await db.SaveChangesAsync();
            sharerPlantId = plant.Id;
        }

        try
        {
            foreach (var dryRun in new[] { true, false })
            {
                var refused = await RunAsync(Services, path, dryRun: dryRun);
                refused.Code.Should().Be(1, refused.Output);
                refused.Output.Should().Contain("is shared with other plants");
            }
            await using var verify = Services.CreateAsyncScope();
            (await verify.ServiceProvider.GetRequiredService<AppDbContext>().PlantDiseases.AsNoTracking()
                .Where(p => p.ClassIndex == 3).Select(p => p.Disease.Description).SingleAsync())
                .Should().Be(descriptionBefore, "content must not overwrite a row another plant still uses");
        }
        finally
        {
            await using var cleanup = Services.CreateAsyncScope();
            var cleanupDb = cleanup.ServiceProvider.GetRequiredService<AppDbContext>();
            await cleanupDb.PlantDiseases.Where(p => p.PlantId == sharerPlantId).ExecuteDeleteAsync();
            await cleanupDb.Plants.Where(p => p.Id == sharerPlantId).ExecuteDeleteAsync();
        }

        var written = await RunAsync(Services, path);

        written.Code.Should().Be(0, written.Output);
        await using var after = Services.CreateAsyncScope();
        var disease = await after.ServiceProvider.GetRequiredService<AppDbContext>().PlantDiseases.AsNoTracking()
            .Where(p => p.ClassIndex == 3).Select(p => p.Disease).SingleAsync();
        disease.Should().Match<Disease>(d => d.Description == $"Mo ta {suffix}" && d.IsContentApproved && d.ConditionType == "Disease");
    }

    [Fact]
    public async Task FailureBetweenThePhases_RollsBackEverything()
    {
        var suffix = Suffix();
        await using var restore = await Restore.CaptureAsync(Services, suffix);
        await ExecuteAsync("""
            CREATE OR REPLACE FUNCTION agri_test_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic phase 2 failure'; END $$;
            CREATE TRIGGER a_agri_test_fail BEFORE UPDATE ON medicine_uses FOR EACH ROW
            WHEN (NEW.is_approved AND NOT OLD.is_approved) EXECUTE FUNCTION agri_test_fail();
            """);
        try
        {
            var run = await RunAsync(Services, WriteApproved(Content(suffix)));

            run.Code.Should().Be(1);
            run.Output.Should().Contain("rolled back");
            await using var scope = Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.Medicines.AnyAsync(m => m.ProductName == ProductName(suffix))).Should().BeFalse();
            (await db.KnowledgeDocuments.AnyAsync(d => d.Title == DocumentTitle(suffix))).Should().BeFalse();
            (await db.Diseases.AnyAsync(d => d.Description == $"Mo ta {suffix}")).Should().BeFalse("phase 1 content must not survive a phase 2 failure");
        }
        finally
        {
            await ExecuteAsync("DROP TRIGGER IF EXISTS a_agri_test_fail ON medicine_uses; DROP FUNCTION IF EXISTS agri_test_fail();");
        }
    }

    [Fact]
    public async Task WhileTheImporterHoldsItsLock_CatalogWritesWait_ButOtherTablesStayWritable()
    {
        var suffix = Suffix();
        await using var restore = await Restore.CaptureAsync(Services, suffix);
        (await RunAsync(Services, WriteApproved(Content(suffix)))).Code.Should().Be(0);
        Guid medicineId, otherPair;
        await using (var scope = Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            medicineId = await db.Medicines.Where(m => m.ProductName == ProductName(suffix)).Select(m => m.Id).SingleAsync();
            otherPair = await db.PlantDiseases.Where(p => p.ClassIndex == 0).Select(p => p.Id).SingleAsync();
        }
        // Slow down phase 2 so the importer provably holds its lock while the test writes.
        await ExecuteAsync("""
            CREATE OR REPLACE FUNCTION agri_test_sleep() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_sleep(4); RETURN NEW; END $$;
            CREATE TRIGGER a_agri_test_sleep BEFORE UPDATE ON medicine_uses FOR EACH ROW
            WHEN (NEW.is_approved AND NOT OLD.is_approved) EXECUTE FUNCTION agri_test_sleep();
            """);
        try
        {
            var changed = WriteApproved(Content(suffix, directions: "Huong dan thay doi de giu khoa."));
            var importer = Task.Run(() => RunAsync(Services, changed));
            await WaitForSleepAsync(importer);

            // Tables outside the lock list are unaffected: this models prediction inserts.
            await using (var scope = Services.CreateAsyncScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                db.PendingImageUploads.Add(new PendingImageUpload { Key = $"lock-test/{suffix}", UserId = Guid.NewGuid() });
                await db.SaveChangesAsync().WaitAsync(TimeSpan.FromSeconds(2));
                await db.PendingImageUploads.Where(p => p.Key == $"lock-test/{suffix}").ExecuteDeleteAsync();
            }

            // A catalog write waits until the importer commits.
            var blocked = ExecuteAsync($"INSERT INTO medicine_uses (medicine_id, plant_disease_id, label_directions) VALUES ('{medicineId}', '{otherPair}', 'Nhap tay trong luc import')");
            await Task.Delay(1000);
            importer.IsCompleted.Should().BeFalse("the importer is still inside its slow phase");
            blocked.IsCompleted.Should().BeFalse("catalog writes must wait for the importer's lock");

            (await importer).Code.Should().Be(0);
            await blocked.WaitAsync(TimeSpan.FromSeconds(10));
        }
        finally
        {
            await ExecuteAsync("DROP TRIGGER IF EXISTS a_agri_test_sleep ON medicine_uses; DROP FUNCTION IF EXISTS agri_test_sleep();");
        }
    }

    private async Task WaitForSleepAsync(Task importer)
    {
        for (var attempt = 0; attempt < 100 && !importer.IsCompleted; attempt++)
        {
            await using var scope = Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var sleeping = await db.Database.SqlQueryRaw<int>("SELECT count(*)::int AS \"Value\" FROM pg_stat_activity WHERE wait_event = 'PgSleep'").SingleAsync();
            if (sleeping > 0) return;
            await Task.Delay(100);
        }
        throw new InvalidOperationException("The importer never reached its slow phase.");
    }

    private async Task ExecuteAsync(string sql)
    {
        await using var scope = Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await using var connection = new NpgsqlConnection(db.Database.GetConnectionString());
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }

    private static string Suffix() => Guid.NewGuid().ToString("N")[..8];

    // The fixture shares one database between tests: remove what a test added and put tomato rows back.
    private sealed class Restore : IAsyncDisposable
    {
        private readonly IServiceProvider services;
        private readonly string suffix;
        private readonly List<Disease> diseases;

        private Restore(IServiceProvider services, string suffix, List<Disease> diseases) =>
            (this.services, this.suffix, this.diseases) = (services, suffix, diseases);

        public static async Task<Restore> CaptureAsync(IServiceProvider services, string suffix)
        {
            await using var scope = services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var diseases = await db.PlantDiseases.AsNoTracking().Where(p => p.ClassIndex < 10).Select(p => p.Disease).ToListAsync();
            return new Restore(services, suffix, diseases);
        }

        public async ValueTask DisposeAsync()
        {
            await using var scope = services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Medicines.Where(m => m.ProductName == ProductName(suffix)).ExecuteDeleteAsync();
            await db.KnowledgeDocuments.Where(d => d.Title == DocumentTitle(suffix)).ExecuteDeleteAsync();
            foreach (var disease in diseases)
                await db.Diseases.Where(d => d.Id == disease.Id).ExecuteUpdateAsync(s => s
                    .SetProperty(d => d.Description, disease.Description).SetProperty(d => d.Symptoms, disease.Symptoms)
                    .SetProperty(d => d.Treatment, disease.Treatment).SetProperty(d => d.Prevention, disease.Prevention)
                    .SetProperty(d => d.ConditionType, disease.ConditionType).SetProperty(d => d.IsContentApproved, disease.IsContentApproved));
        }
    }
}
