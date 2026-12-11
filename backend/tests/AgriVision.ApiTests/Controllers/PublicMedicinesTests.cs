using System.Net;
using System.Text.Json;
using AgriVision.ApiTests.Helpers;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Persistence;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;

namespace AgriVision.ApiTests.Controllers;

public class PublicMedicinesTests(AgriVisionFactory factory) : IClassFixture<AgriVisionFactory>
{
    [Fact]
    [Trait("ApiCase", "knowledge.medicine.combined_filters")]
    public async Task List_CombinesSearchWithPlantAndDiseaseOnTheSameUse()
    {
        using var guest = factory.CreateClient();
        var pair = NewPair();
        var other = NewPair();
        var otherPlant = new PlantDisease { Plant = other.Plant, Disease = pair.Disease };
        var otherDisease = new PlantDisease { Plant = pair.Plant, Disease = other.Disease };
        var search = $"Quercetin{Guid.NewGuid():N}";
        var expected = Treatment(search + " target", true, pair);
        await Seed(expected,
            Treatment(search + " different plant", true, otherPlant),
            Treatment(search + " different disease", true, otherDisease),
            Treatment("Violet soap", true, pair),
            Treatment(search + " split uses", true, otherPlant, otherDisease));

        var query = $"/api/medicines?plantId={pair.Plant.Id}&diseaseId={pair.Disease.Id}&search={search}";
        var matched = await List(guest, query);
        AssertPage(matched, 1, expected.Id);
        var missing = await List(guest, query.Replace(pair.Plant.Id.ToString(), Guid.NewGuid().ToString()));
        AssertPage(missing, 0);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    [Trait("ApiCase", "knowledge.medicine.hidden_from_public")]
    public async Task PrivateOrInactiveMedicine_IsHiddenFromPublicButReadableByAdmin(bool deactivate)
    {
        using var guest = factory.CreateClient();
        using var admin = factory.CreateClient();
        await ApiTestClient.Admin(admin, factory);
        var pair = NewPair();
        var hidden = Treatment("Hidden treatment", deactivate, pair);
        var control = Treatment("Public control", true, pair);
        await Seed(hidden, control);
        var adminPath = $"/api/admin/medicines/{hidden.Id}";
        if (deactivate)
        {
            using var deleted = await admin.DeleteAsync(adminPath);
            deleted.StatusCode.Should().Be(HttpStatusCode.NoContent);
        }

        using var detail = await guest.GetAsync($"/api/medicines/{hidden.Id}");
        detail.StatusCode.Should().Be(HttpStatusCode.NotFound);
        var list = $"/api/medicines?plantId={pair.Plant.Id}&diseaseId={pair.Disease.Id}";
        foreach (var query in new[] { list, list + "&includeInactive=true" })
            AssertPage(await List(guest, query), 1, control.Id);
        using var internalDetail = await admin.GetAsync(adminPath);
        internalDetail.StatusCode.Should().Be(HttpStatusCode.OK);
        var result = await ApiTestClient.Json(internalDetail);
        result.GetProperty("id").GetGuid().Should().Be(hidden.Id);
        result.GetProperty("isPublic").GetBoolean().Should().BeFalse();
        result.GetProperty("isActive").GetBoolean().Should().Be(!deactivate);
    }

    [Fact]
    [Trait("ApiCase", "knowledge.medicine.public_paging")]
    public async Task List_PaginatesByProductNameAndValidatesPageLimits()
    {
        using var guest = factory.CreateClient();
        var pair = NewPair();
        var first = Treatment("Alpha treatment", true, pair);
        var second = Treatment("Zulu treatment", true, pair);
        // Both identifiers and creation times sort in the reverse of product names.
        first.Id = Guid.Parse("00000000-0000-0000-0000-000000000102");
        second.Id = Guid.Parse("00000000-0000-0000-0000-000000000101");
        second.CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        first.CreatedAt = second.CreatedAt.AddDays(1);
        await Seed(second, first);
        var list = $"/api/medicines?plantId={pair.Plant.Id}&diseaseId={pair.Disease.Id}";
        for (var pageNumber = 1; pageNumber <= 3; pageNumber++)
        {
            var page = await List(guest, $"{list}&pageNumber={pageNumber}&pageSize=1");
            page.GetProperty("pageNumber").GetInt32().Should().Be(pageNumber);
            page.GetProperty("pageSize").GetInt32().Should().Be(1);
            AssertPage(page, 2, pageNumber switch { 1 => [first.Id], 2 => [second.Id], _ => [] });
        }

        foreach (var query in new[] { "pageNumber=0", "pageSize=0", "pageSize=101" })
        {
            using var response = await guest.GetAsync($"{list}&{query}");
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            (await ApiTestClient.Json(response)).GetProperty("message").GetString()
                .Should().Be("PageNumber must be positive and PageSize must be between 1 and 100.");
        }
    }

    private static PlantDisease NewPair() => new()
    {
        Plant = new Plant { Name = $"Medicine plant {Guid.NewGuid():N}" },
        Disease = new Disease { Name = $"Medicine disease {Guid.NewGuid():N}", ConditionType = "Disease" }
    };

    private static Medicine Treatment(string name, bool isPublic, params PlantDisease[] pairs) => new()
    {
        ProductName = name,
        ActiveIngredient = "Fixture compound",
        TargetUse = "Synthetic fixture",
        SourceUrl = "https://example.test/label",
        SafetyWarning = "Fixture only",
        LabelReference = "Fixture label",
        IsPublic = isPublic,
        Uses = pairs.Select(pair => new MedicineUse { PlantDisease = pair, LabelDirections = "Fixture directions" }).ToList()
    };

    private async Task Seed(params Medicine[] medicines)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.Medicines.AddRange(medicines);
        await db.SaveChangesAsync();
    }

    private static async Task<JsonElement> List(HttpClient client, string query)
    {
        using var response = await client.GetAsync(query);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        return await ApiTestClient.Json(response);
    }

    private static void AssertPage(JsonElement page, int total, params Guid[] expected)
    {
        page.GetProperty("totalCount").GetInt32().Should().Be(total);
        page.GetProperty("items").EnumerateArray().Select(item => item.GetProperty("id").GetGuid()).Should().Equal(expected);
    }
}
