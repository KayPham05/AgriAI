using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using AgriVision.ApiTests.Helpers;
using AgriVision.Application.DTOs.Prediction;
using AgriVision.Application.Services.Implementations;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Persistence;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;

namespace AgriVision.ApiTests.Controllers;

// History is written before TomatoOnlyCatalog runs, then the real migration removes the coffee rows and
// the API reads that history back. This is the path a deployed database takes.
public class TomatoOnlyCatalogTests(TomatoOnlyCatalogTests.BeforeMigrationFactory factory)
    : IClassFixture<TomatoOnlyCatalogTests.BeforeMigrationFactory>
{
    private static readonly string[] RemovedPlants = ["Ca_phe", "Cam", "Che", "Lua", "Ngo", "Nho", "Ot", "Sau_rieng", "Xoai"];

    [Fact]
    public async Task PublicCatalog_ListsTomatoOnly_AfterTheMigration()
    {
        using var client = factory.CreateClient();

        var plants = await client.GetFromJsonAsync<JsonElement[]>("/api/plants");

        plants!.Select(p => p.GetProperty("name").GetString()).Should().Contain("Ca_chua").And.NotContain(RemovedPlants);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task History_WrittenBeforeTheMigration_StaysReadableThroughTheApi(bool capturedAtPrediction)
    {
        using var client = factory.CreateClient();
        var userId = (await ApiTestClient.Register(client)).User.Id;
        var predictionId = capturedAtPrediction ? factory.CapturedAtPredictionId : factory.LegacyPreservedId;
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            // The migration really ran: the coffee link is gone and only the tomato Top-K row keeps its link.
            var stored = await db.Predictions.AsNoTracking().Include(p => p.PredictionDetails).SingleAsync(p => p.Id == predictionId);
            stored.PredictedPlantDiseaseId.Should().BeNull();
            stored.PredictionDetails.Count(d => d.PlantDiseaseId == null).Should().Be(1);
            (await db.Plants.AnyAsync(p => p.Name == "Ca_phe")).Should().BeFalse();
            await db.Predictions.Where(p => p.Id == predictionId).ExecuteUpdateAsync(s => s.SetProperty(p => p.UserId, userId));
        }

        var history = await client.GetFromJsonAsync<JsonElement>("/api/predictions");
        var item = history.GetProperty("items").EnumerateArray().Should().ContainSingle().Subject;
        item.GetProperty("id").GetGuid().Should().Be(predictionId);
        item.GetProperty("plantName").GetString().Should().Be("Ca_phe");
        item.GetProperty("diseaseName").GetString().Should().Be("Dom_chay_phoma");
        // A snapshot taken when the prediction was made is the original record; one rebuilt at deletion time is not.
        item.GetProperty("hasHistoricalSnapshot").GetBoolean().Should().Be(capturedAtPrediction);

        using var response = await client.GetAsync($"/api/predictions/{predictionId}");
        response.EnsureSuccessStatusCode();
        var detail = (await response.Content.ReadFromJsonAsync<PredictionResultDto>())!;
        detail.HasHistoricalSnapshot.Should().Be(capturedAtPrediction);
        detail.PredictedPlantDisease.Plant.Name.Should().Be("Ca_phe");
        detail.PredictedPlantDisease.Disease.Name.Should().Be("Dom_chay_phoma");
        detail.PredictionDetails.Select(d => d.PlantDisease!.Plant.Name).Should().Equal("Ca_phe", "Ca_chua");
    }

    public sealed class BeforeMigrationFactory : AgriVisionFactory
    {
        public Guid CapturedAtPredictionId { get; } = Guid.NewGuid();
        public Guid LegacyPreservedId { get; } = Guid.NewGuid();

        protected override void MigrateDatabase(AppDbContext db)
        {
            db.GetService<IMigrator>().Migrate("20261107134812_PasswordChangeTokenPurpose");
            var coffee = Pair(db, "Ca_phe___Dom_chay_phoma");
            var tomato = Pair(db, "Ca_chua___Dom_vi_khuan");
            db.Predictions.AddRange(
                Stored(CapturedAtPredictionId, coffee, tomato, capturedAtPrediction: true),
                Stored(LegacyPreservedId, coffee, tomato, capturedAtPrediction: false));
            db.SaveChanges();
            db.ChangeTracker.Clear();
            db.Database.Migrate();
        }

        private static PlantDisease Pair(AppDbContext db, string className) =>
            db.PlantDiseases.AsNoTracking().Include(p => p.Plant).Include(p => p.Disease).Single(p => p.ClassName == className);

        private static Prediction Stored(Guid id, PlantDisease primary, PlantDisease second, bool capturedAtPrediction)
        {
            var shape = new Prediction
            {
                Id = id, ImagePath = "/old.jpg", Confidence = .9, PredictedPlantDisease = primary,
                PredictionDetails =
                [
                    new PredictionDetail { PlantDisease = primary, Probability = .9, Rank = 1 },
                    new PredictionDetail { PlantDisease = second, Probability = .1, Rank = 2 }
                ]
            };
            PredictionService.PreserveBeforeCatalogDeletion(shape);
            var snapshot = JsonNode.Parse(shape.ResultSnapshotJson!)!.AsObject();
            // Without the marker this is the same result the app stores at prediction time.
            if (capturedAtPrediction) snapshot.Remove("capturedBeforeCatalogDeletion");
            var stored = new Prediction
            {
                Id = id, ImagePath = "/old.jpg", Confidence = .9, PredictedPlantDiseaseId = primary.Id,
                ResultSnapshotJson = snapshot.ToJsonString()
            };
            stored.PredictionDetails.Add(new PredictionDetail { PlantDiseaseId = primary.Id, Probability = .9, Rank = 1 });
            stored.PredictionDetails.Add(new PredictionDetail { PlantDiseaseId = second.Id, Probability = .1, Rank = 2 });
            return stored;
        }
    }
}
