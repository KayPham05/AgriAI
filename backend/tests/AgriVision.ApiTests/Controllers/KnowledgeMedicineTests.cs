using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using AgriVision.ApiTests.Helpers;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.DTOs.Auth;
using AgriVision.Infrastructure.Persistence;
using AgriVision.Infrastructure.Persistence.Repositories;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AgriVision.ApiTests.Controllers;

public class KnowledgeMedicineTests(AgriVisionFactory factory) : IClassFixture<AgriVisionFactory>
{
    [Fact]
    [Trait("ApiCase", "knowledge.medicine.public_detail")]
    public async Task Medicine_ShouldPublishWithoutApproval_AndExposeSavedUsesPublicly()
    {
        using var admin = await CreateAccountAsync(true);
        using var guest = factory.CreateClient();
        var pair = await PairAsync();
        var id = await CreateAsync(admin, "medicines", pair.Id);
        var path = $"/api/admin/medicines/{id}";
        (await admin.PutAsJsonAsync($"{path}/publication", new { isPublic = true, isActive = true }))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await admin.PutAsJsonAsync($"{path}/uses/{pair.Id}",
            new { labelDirections = "Saved directions" }))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        using var detail = await guest.GetAsync($"/api/medicines/{id}");
        detail.StatusCode.Should().Be(HttpStatusCode.OK);
        var published = await ApiTestClient.Json(detail);
        published.GetProperty("id").GetGuid().Should().Be(id);
        published.GetProperty("productName").GetString().Should().Be("Fixture entry");
        published.GetProperty("isApproved").GetBoolean().Should().BeFalse();
        published.GetProperty("uses").GetArrayLength().Should().Be(1);
        var publishedUse = published.GetProperty("uses")[0];
        publishedUse.GetProperty("isApproved").GetBoolean().Should().BeFalse();
        publishedUse.GetProperty("plantDiseaseId").GetGuid().Should().Be(pair.Id);
        publishedUse.GetProperty("labelDirections").GetString().Should().Be("Saved directions");
        var filtered = await guest.GetFromJsonAsync<JsonElement>($"/api/medicines?plantId={pair.PlantId}");
        filtered.GetProperty("items").EnumerateArray().Should().Contain(item => item.GetProperty("id").GetGuid() == id);

        // A saved use is public immediately; no separate verification step remains.
        (await admin.PutAsJsonAsync($"{path}/uses/{pair.Id}",
            new { labelDirections = "Changed directions" }))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        var changed = await guest.GetFromJsonAsync<JsonElement>($"/api/medicines/{id}");
        changed.GetProperty("isPublic").GetBoolean().Should().BeTrue();
        changed.GetProperty("id").GetGuid().Should().Be(id);
        changed.GetProperty("uses")[0].GetProperty("labelDirections").GetString()
            .Should().Be("Changed directions");
        (await admin.PutAsJsonAsync($"{path}/publication", new { isPublic = false, isActive = true }))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await guest.GetAsync($"/api/medicines/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    [Trait("ApiCase", "knowledge.medicine_optional_target")]
    public async Task MedicineContent_ShouldAllowOmittedTarget_AndPreserveLegacyValue()
    {
        using var admin = await CreateAccountAsync(true);
        var body = new { productName = "Optional target fixture", activeIngredient = "Fixture",
            sourceUrl = "https://example.test/label", safetyWarning = "Fixture warning", labelReference = "Fixture label" };
        using var created = await admin.PostAsJsonAsync("/api/admin/medicines", body);
        created.StatusCode.Should().Be(HttpStatusCode.Created);
        var result = await created.Content.ReadFromJsonAsync<JsonElement>();
        var id = result.GetProperty("id").GetGuid();
        result.GetProperty("targetUse").GetString().Should().BeEmpty();
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var entity = await db.Medicines.SingleAsync(m => m.Id == id);
            entity.TargetUse = "Retain legacy text";
            await db.SaveChangesAsync();
        }
        using var updated = await admin.PutAsJsonAsync($"/api/admin/medicines/{id}", body with { productName = "Edited fixture" });
        updated.StatusCode.Should().Be(HttpStatusCode.OK);
        (await updated.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("targetUse").GetString().Should().Be("Retain legacy text");
    }

    [Fact]
    [Trait("ApiCase", "knowledge.classification")]
    public async Task Classification_ShouldControlMedicineUses_AndPreserveLegacyUpdates()
    {
        using var admin = await CreateAccountAsync(true);
        using var user = await CreateAccountAsync(false);
        using var guest = factory.CreateClient();
        var disease = new AgriVision.Domain.Entities.Disease { Name = $"Classification_{Guid.NewGuid():N}", IsContentApproved = true };
        var pair = new AgriVision.Domain.Entities.PlantDisease
        {
            Plant = new AgriVision.Domain.Entities.Plant { Name = $"Plant_{Guid.NewGuid():N}" },
            Disease = disease, ClassName = $"Fixture___{Guid.NewGuid():N}"
        };
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            pair.ClassIndex = await db.PlantDiseases.MaxAsync(p => p.ClassIndex) + 1;
            db.PlantDiseases.Add(pair);
            await db.SaveChangesAsync();
        }
        var medicineId = await CreateAsync(admin, "medicines", pair.Id);
        var path = $"/api/diseases/{disease.Id}";
        var body = new { name = disease.Name, isActive = true, conditionType = "Disease" };
        (await guest.PutAsJsonAsync(path, body)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await user.PutAsJsonAsync(path, body)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await admin.PutAsJsonAsync($"/api/admin/medicines/{medicineId}/uses/{pair.Id}",
            new { labelDirections = "Synthetic label" })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await admin.PutAsJsonAsync(path, body with { conditionType = "Invalid" })).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        using var classified = await admin.PutAsJsonAsync(path, body);
        classified.StatusCode.Should().Be(HttpStatusCode.OK);
        var result = await classified.Content.ReadFromJsonAsync<JsonElement>();
        result.GetProperty("conditionType").GetString().Should().Be("Disease");
        result.GetProperty("isContentApproved").GetBoolean().Should().BeFalse();
        // An older client's content-only edit must not reset classification.
        using var legacy = await admin.PutAsJsonAsync(path, new { name = disease.Name, isActive = true });
        legacy.StatusCode.Should().Be(HttpStatusCode.OK);
        (await legacy.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("conditionType").GetString().Should().Be("Disease");
        var choices = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/plant-diseases?diseaseId={disease.Id}");
        var choice = choices.GetProperty("items")[0];
        choice.GetProperty("conditionType").GetString().Should().Be("Disease");
        choice.GetProperty("plantIsActive").GetBoolean().Should().BeTrue();
        choice.GetProperty("diseaseIsActive").GetBoolean().Should().BeTrue();
        await AssignUseAsync(admin, medicineId, pair.Id);
        await PublishAsync(admin, "medicines", medicineId);
        using var reclassified = await admin.PutAsJsonAsync(path, body with { conditionType = "Healthy" });
        reclassified.StatusCode.Should().Be(HttpStatusCode.OK);
        var publicMedicine = await guest.GetFromJsonAsync<JsonElement>($"/api/medicines/{medicineId}");
        publicMedicine.GetProperty("uses").GetArrayLength().Should().Be(0);
        var filtered = await guest.GetFromJsonAsync<JsonElement>($"/api/medicines?diseaseId={disease.Id}");
        filtered.GetProperty("totalCount").GetInt32().Should().Be(0);
        (await admin.DeleteAsync($"/api/admin/medicines/{medicineId}/uses/{pair.Id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    [Fact]
    [Trait("ApiCase", "knowledge.lifecycle")]
    public async Task MedicineLifecycle_ShouldPublishWithoutApproval_KeepPublicUseAfterEdit_AndSoftDelete()
    {
        using var admin = await CreateAccountAsync(true);
        using var guest = factory.CreateClient();
        var pair = await PairAsync();
        var id = await CreateAsync(admin, "medicines", pair.Id);
        (await guest.GetAsync($"/api/medicines/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        var draft = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/medicines/{id}");
        var adminList = await admin.GetFromJsonAsync<JsonElement>("/api/admin/medicines?search=Fixture");
        adminList.GetProperty("items").EnumerateArray().Should().Contain(item => item.GetProperty("id").GetGuid() == id);
        draft.GetProperty("isApproved").GetBoolean().Should().BeFalse();

        (await admin.PutAsJsonAsync($"/api/admin/medicines/{id}/publication",
            new { isPublic = true, isActive = true })).StatusCode.Should().Be(HttpStatusCode.OK);
        await AssignUseAsync(admin, id, pair.Id);

        var publicItem = await guest.GetFromJsonAsync<JsonElement>($"/api/medicines/{id}");
        publicItem.GetProperty("id").GetGuid().Should().Be(id);
        publicItem.GetProperty("isApproved").GetBoolean().Should().BeFalse();
        publicItem.GetProperty("uses").GetArrayLength().Should().Be(1);

        using var update = await admin.PutAsJsonAsync($"/api/admin/medicines/{id}",
            Payload("medicines", pair.Id, "Updated content"));
        update.StatusCode.Should().Be(HttpStatusCode.OK);
        var updateResult = await update.Content.ReadFromJsonAsync<JsonElement>();
        updateResult.GetProperty("isPublic").GetBoolean().Should().BeTrue();
        updateResult.GetProperty("uses")[0].GetProperty("isApproved").GetBoolean().Should().BeFalse();
        var edited = await guest.GetFromJsonAsync<JsonElement>($"/api/medicines/{id}");
        edited.GetProperty("productName").GetString().Should().Be("Updated content");
        edited.GetProperty("uses").GetArrayLength().Should().Be(1);
        edited.GetProperty("uses")[0].GetProperty("isApproved").GetBoolean().Should().BeFalse();

        var filtered = await guest.GetFromJsonAsync<JsonElement>($"/api/medicines?plantId={pair.PlantId}&diseaseId={pair.DiseaseId}&search=Updated");
        filtered.GetProperty("items").EnumerateArray().Should().Contain(item => item.GetProperty("id").GetGuid() == id);
        var wrongPair = await guest.GetFromJsonAsync<JsonElement>($"/api/medicines?plantId={Guid.NewGuid()}");
        wrongPair.GetProperty("totalCount").GetInt32().Should().Be(0);

        (await admin.DeleteAsync($"/api/admin/medicines/{id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await guest.GetAsync($"/api/medicines/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        var hidden = await guest.GetFromJsonAsync<JsonElement>("/api/medicines?includeInactive=true&isApproved=false");
        hidden.GetProperty("items").EnumerateArray().Should().NotContain(item => item.GetProperty("id").GetGuid() == id);
        var retained = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/medicines/{id}");
        retained.GetProperty("isActive").GetBoolean().Should().BeFalse();
        retained.GetProperty("isPublic").GetBoolean().Should().BeFalse();
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.Medicines.AnyAsync(m => m.Id == id)).Should().BeTrue();
    }

    [Fact]
    [Trait("ApiCase", "knowledge.document_lifecycle")]
    public async Task DocumentLifecycle_ShouldRequireApproval_RevokeAfterEdit_AndSoftDelete()
    {
        using var admin = await CreateAccountAsync(true);
        using var guest = factory.CreateClient();
        var pair = await PairAsync();
        using var creation = await admin.PostAsJsonAsync("/api/admin/knowledge-documents", Payload("knowledge-documents", pair.Id));
        creation.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await ApiTestClient.Json(creation);
        var id = created.GetProperty("id").GetGuid();
        var adminRoute = $"/api/admin/knowledge-documents/{id}";
        var publicRoute = $"/api/knowledge-documents/{id}";
        creation.Headers.Location.Should().NotBeNull();
        creation.Headers.Location!.AbsolutePath.Should().Be(adminRoute);
        created.GetProperty("title").GetString().Should().Be("Fixture entry");
        created.GetProperty("isPublic").GetBoolean().Should().BeFalse();
        await AssertDocumentHiddenAsync(guest, publicRoute);
        var draft = await GetOkJsonAsync(admin, creation.Headers.Location.ToString());
        var adminList = await GetOkJsonAsync(admin, "/api/admin/knowledge-documents?search=Fixture");
        adminList.GetProperty("items").EnumerateArray().Should().Contain(item => item.GetProperty("id").GetGuid() == id);
        draft.GetProperty("isApproved").GetBoolean().Should().BeFalse();

        using var invalidPublish = await admin.PutAsJsonAsync($"{adminRoute}/publication",
            new { isApproved = false, isPublic = true, isActive = true });
        invalidPublish.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ApiTestClient.Json(invalidPublish)).GetProperty("message").GetString()
            .Should().Be("Only approved and active content can be public.");
        await AssertDocumentHiddenAsync(guest, publicRoute);
        await AssertPublishedDocumentAsync(admin, adminRoute, id);

        var publicItem = await GetOkJsonAsync(guest, publicRoute);
        publicItem.GetProperty("id").GetGuid().Should().Be(id);
        publicItem.GetProperty("plantDiseaseIds").EnumerateArray().Should().ContainSingle().Which.GetGuid().Should().Be(pair.Id);
        using var update = await admin.PutAsJsonAsync(adminRoute,
            Payload("knowledge-documents", pair.Id, "Updated content"));
        update.StatusCode.Should().Be(HttpStatusCode.OK);
        var updateResult = await update.Content.ReadFromJsonAsync<JsonElement>();
        updateResult.GetProperty("isApproved").GetBoolean().Should().BeFalse();
        updateResult.GetProperty("isPublic").GetBoolean().Should().BeFalse();
        await AssertDocumentHiddenAsync(guest, publicRoute);
        await AssertPublishedDocumentAsync(admin, adminRoute, id);
        var edited = await GetOkJsonAsync(guest, publicRoute);
        edited.GetProperty("isApproved").GetBoolean().Should().BeTrue();
        edited.GetProperty("title").GetString().Should().Be("Updated content");
        var filtered = await GetOkJsonAsync(guest, $"/api/knowledge-documents?plantId={pair.PlantId}&diseaseId={pair.DiseaseId}&search=Updated");
        filtered.GetProperty("items").EnumerateArray().Should().Contain(item => item.GetProperty("id").GetGuid() == id);
        var wrongPair = await GetOkJsonAsync(guest, $"/api/knowledge-documents?plantId={Guid.NewGuid()}");
        wrongPair.GetProperty("totalCount").GetInt32().Should().Be(0);

        using var removed = await admin.DeleteAsync(adminRoute);
        removed.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await removed.Content.ReadAsStringAsync()).Should().BeEmpty();
        await AssertDocumentHiddenAsync(guest, publicRoute);
        var hidden = await GetOkJsonAsync(guest, "/api/knowledge-documents?includeInactive=true&isApproved=false");
        hidden.GetProperty("items").EnumerateArray().Should().NotContain(item => item.GetProperty("id").GetGuid() == id);
        var retained = await GetOkJsonAsync(admin, adminRoute);
        retained.GetProperty("isActive").GetBoolean().Should().BeFalse();
        retained.GetProperty("isPublic").GetBoolean().Should().BeFalse();
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var saved = await db.KnowledgeDocuments.SingleAsync(item => item.Id == id);
        saved.IsActive.Should().BeFalse();
        saved.IsPublic.Should().BeFalse();
        saved.Title.Should().Be("Updated content");
    }

    private static async Task<JsonElement> GetOkJsonAsync(HttpClient client, string route)
    {
        using var response = await client.GetAsync(route);
        response.StatusCode.Should().Be(HttpStatusCode.OK, "GET {0} should return the requested representation", route);
        return await ApiTestClient.Json(response);
    }

    private static async Task AssertDocumentHiddenAsync(HttpClient guest, string route)
    {
        using var response = await guest.GetAsync(route);
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await ApiTestClient.Json(response)).GetProperty("message").GetString().Should().Be("Knowledge document not found.");
    }

    private static async Task AssertPublishedDocumentAsync(HttpClient admin, string route, Guid id)
    {
        using var response = await admin.PutAsJsonAsync($"{route}/publication",
            new { isApproved = true, isPublic = true, isActive = true });
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await ApiTestClient.Json(response);
        body.GetProperty("id").GetGuid().Should().Be(id);
        body.GetProperty("isApproved").GetBoolean().Should().BeTrue();
        body.GetProperty("isPublic").GetBoolean().Should().BeTrue();
        body.GetProperty("isActive").GetBoolean().Should().BeTrue();
    }

    [Theory]
    [InlineData("medicines", false)]
    [InlineData("knowledge-documents", false)]
    [InlineData("medicines", true)]
    [InlineData("knowledge-documents", true)]
    [Trait("ApiCase", "knowledge.authorization")]
    public async Task NonAdmin_ShouldNotReadOrMutateAdminResources(string resource, bool loggedIn)
    {
        using var client = loggedIn ? await CreateAccountAsync(false) : factory.CreateClient();
        var expected = loggedIn ? HttpStatusCode.Forbidden : HttpStatusCode.Unauthorized;
        foreach (var method in new[] { "GET", "POST", "PUT", "DELETE" })
        {
            using var request = new HttpRequestMessage(new HttpMethod(method),
                $"/api/admin/{resource}" + (method is "PUT" or "DELETE" ? $"/{Guid.NewGuid()}" : ""));
            request.Content = JsonContent.Create(new { });
            (await client.SendAsync(request)).StatusCode.Should().Be(expected);
        }
        using var publish = await client.PutAsJsonAsync($"/api/admin/{resource}/{Guid.NewGuid()}/publication",
            new { isApproved = true, isPublic = true, isActive = true });
        publish.StatusCode.Should().Be(expected);
        (await client.GetAsync($"/api/admin/{resource}/{Guid.NewGuid()}")).StatusCode.Should().Be(expected);
        if (resource == "medicines")
        {
            var usePath = $"/api/admin/medicines/{Guid.NewGuid()}/uses/{Guid.NewGuid()}";
            (await client.PutAsJsonAsync(usePath, new { })).StatusCode.Should().Be(expected);
            (await client.DeleteAsync(usePath)).StatusCode.Should().Be(expected);
        }
    }

    [Theory]
    [InlineData("medicines")]
    [InlineData("knowledge-documents")]
    [Trait("ApiCase", "knowledge.validation")]
    public async Task InvalidContent_ShouldBeRejected_AndPaginationValidated(string resource)
    {
        using var admin = await CreateAccountAsync(true);
        var pair = await PairAsync();
        foreach (var payload in new[] { new { } as object, Payload(resource, pair.Id, "   "),
                     Payload(resource, pair.Id, new string('x', 201)), Payload(resource, pair.Id, "Title", "javascript:alert(1)") })
            (await admin.PostAsJsonAsync($"/api/admin/{resource}", payload)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await admin.GetAsync($"/api/{resource}?pageNumber=0")).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await admin.GetAsync($"/api/{resource}?pageSize=101")).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await admin.GetAsync($"/api/admin/{resource}/{Guid.NewGuid()}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    [Trait("ApiCase", "knowledge.relations")]
    public async Task Relations_ShouldRejectUnknownPairs_AndPublishSavedUses()
    {
        using var admin = await CreateAccountAsync(true);
        using var guest = factory.CreateClient();
        var pair = await PairAsync();
        (await admin.PostAsJsonAsync("/api/admin/knowledge-documents", Payload("knowledge-documents", Guid.NewGuid())))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var id = await CreateAsync(admin, "medicines", pair.Id);
        await PublishAsync(admin, "medicines", id);
        (await admin.PutAsJsonAsync($"/api/admin/medicines/{id}/uses/{Guid.NewGuid()}",
            new { labelDirections = "Fixture label only" }))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
        await AssignUseAsync(admin, id, pair.Id);
        var saved = await guest.GetFromJsonAsync<JsonElement>($"/api/medicines/{id}");
        saved.GetProperty("uses").GetArrayLength().Should().Be(1);
        (await admin.DeleteAsync($"/api/admin/medicines/{id}/uses/{pair.Id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await guest.GetFromJsonAsync<JsonElement>($"/api/medicines/{id}")).GetProperty("uses").GetArrayLength().Should().Be(0);
    }

    [Theory]
    [InlineData(0.8f, "Disease", true, 0)]
    [InlineData(0.81f, "Disease", true, 1)]
    [InlineData(0.95f, "Healthy", true, 0)]
    [InlineData(0.95f, "NutrientDeficiency", true, 0)]
    [InlineData(0.95f, "Disease", false, 0)]
    [Trait("ApiCase", "knowledge.prediction_snapshot")]
    public async Task Diagnosis_ShouldUseOnlyEligibleMedicines_AndPreserveSnapshot(
        float confidence, string condition, bool published, int expected)
    {
        using var admin = await CreateAccountAsync(true);
        var pair = await PairAsync();
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            // Each theory uses its own eligible medicine: retire earlier fixture entries.
            await db.Medicines.ExecuteUpdateAsync(s => s.SetProperty(m => m.IsPublic, false));
            var disease = await db.Diseases.SingleAsync(d => d.Id == pair.DiseaseId);
            disease.ConditionType = "Disease";
            disease.IsContentApproved = true;
            disease.Medication = "Legacy text must not bypass active recommendations";
            await db.SaveChangesAsync();
        }
        var id = await CreateAsync(admin, "medicines", pair.Id);
        if (published) await PublishAsync(admin, "medicines", id);
        await AssignUseAsync(admin, id, pair.Id);
        await using (var conditionScope = factory.Services.CreateAsyncScope())
        {
            var db = conditionScope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.Diseases.SingleAsync(d => d.Id == pair.DiseaseId)).ConditionType = condition;
            await db.SaveChangesAsync();
        }
        using var application = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IPlantDiseasePredictor>();
            services.AddSingleton<IPlantDiseasePredictor>(new FixedPredictor(confidence));
        }));
        using var user = application.CreateClient();
        await AuthorizeAsync(user, false);
        using var upload = ImageRequest();
        var response = await user.PostAsync("/api/predictions", upload);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var prediction = await response.Content.ReadFromJsonAsync<JsonElement>();
        var recommendations = prediction.GetProperty("recommendedMedicines");
        recommendations.GetArrayLength().Should().Be(expected);
        if (expected == 1)
        {
            recommendations[0].GetProperty("medicineId").GetGuid().Should().Be(id);
            recommendations[0].GetProperty("labelDirections").GetString().Should().Be("Fixture label only");
        }
        prediction.GetProperty("medication").ToString().Should().NotContain("Legacy text");
        if (expected == 0) prediction.GetProperty("medication").ValueKind.Should().Be(JsonValueKind.Null);

        using var guest = application.CreateClient();
        await using var countScope = factory.Services.CreateAsyncScope();
        var countDb = countScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var before = await countDb.Predictions.CountAsync();
        using var guestUpload = ImageRequest();
        var guestResponse = await guest.PostAsync("/api/predictions", guestUpload);
        guestResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        (await guestResponse.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("recommendedMedicines").GetRawText()
            .Should().Be(recommendations.GetRawText());
        (await countDb.Predictions.CountAsync()).Should().Be(before);

        await admin.DeleteAsync($"/api/admin/medicines/{id}");
        var historical = await user.GetFromJsonAsync<JsonElement>($"/api/predictions/{prediction.GetProperty("id").GetGuid()}");
        historical.GetProperty("recommendedMedicines").GetRawText().Should().Be(recommendations.GetRawText());
    }

    [Theory]
    [InlineData("plants")]
    [InlineData("diseases")]
    [Trait("ApiCase", "knowledge.catalog_visibility")]
    public async Task ExistingCatalog_ShouldValidateNames_AndHideInactiveItemsFromGuest(string resource)
    {
        using var admin = await CreateAccountAsync(true);
        using var guest = factory.CreateClient();
        (await admin.PostAsJsonAsync($"/api/{resource}", new { name = " " })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var response = await admin.PostAsJsonAsync($"/api/{resource}", new { name = $"fixture_{Guid.NewGuid():N}" });
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var id = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        (await admin.PutAsJsonAsync($"/api/{resource}/{id}", new { name = " ", isActive = true })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await admin.DeleteAsync($"/api/{resource}/{id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await guest.GetAsync($"/api/{resource}/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        var items = await guest.GetFromJsonAsync<JsonElement[]>($"/api/{resource}?includeInactive=true");
        items.Should().NotContain(item => item.GetProperty("id").GetGuid() == id);
        (await admin.GetAsync($"/api/{resource}/{id}")).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    [Trait("ApiCase", "knowledge.disease_approval")]
    public async Task PublicDisease_ShouldExposeSavedActiveContentWithoutApproval()
    {
        using var admin = await CreateAccountAsync(true);
        using var guest = factory.CreateClient();
        var response = await admin.PostAsJsonAsync("/api/diseases", new { name = $"fixture_{Guid.NewGuid():N}", treatment = "Unreviewed treatment" });
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var id = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        var publicItem = await guest.GetFromJsonAsync<JsonElement>($"/api/diseases/{id}");
        publicItem.GetProperty("treatment").ToString().Should().Be("Unreviewed treatment");
        var adminItem = await admin.GetFromJsonAsync<JsonElement>($"/api/diseases/{id}");
        adminItem.GetProperty("treatment").GetString().Should().Be("Unreviewed treatment");
        var approvalPath = $"/api/admin/diseases/{id}/approval";
        (await guest.PutAsJsonAsync(approvalPath, new { isContentApproved = true })).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        using var user = await CreateAccountAsync(false);
        (await user.PutAsJsonAsync(approvalPath, new { isContentApproved = true })).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await admin.PutAsJsonAsync(approvalPath, new { isContentApproved = true })).StatusCode.Should().Be(HttpStatusCode.OK);
        var approved = await guest.GetFromJsonAsync<JsonElement>($"/api/diseases/{id}");
        approved.GetProperty("treatment").GetString().Should().Be("Unreviewed treatment");
        approved.GetProperty("isContentApproved").GetBoolean().Should().BeTrue();
        var edit = await admin.PutAsJsonAsync($"/api/diseases/{id}",
            new { name = adminItem.GetProperty("name").GetString(), treatment = "Changed treatment", isActive = true });
        edit.StatusCode.Should().Be(HttpStatusCode.OK);
        (await edit.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("isContentApproved").GetBoolean().Should().BeFalse();
        (await guest.GetFromJsonAsync<JsonElement>($"/api/diseases/{id}")).GetProperty("treatment").ToString().Should().Be("Changed treatment");
        var list = await guest.GetFromJsonAsync<JsonElement>("/api/diseases");
        list.EnumerateArray().Single(item => item.GetProperty("id").GetGuid() == id)
            .GetProperty("treatment").GetString().Should().Be("Changed treatment");
        (await admin.DeleteAsync($"/api/diseases/{id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await guest.GetAsync($"/api/diseases/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await guest.GetFromJsonAsync<JsonElement>("/api/diseases?includeInactive=true"))
            .EnumerateArray().Should().NotContain(item => item.GetProperty("id").GetGuid() == id);
        (await admin.PutAsJsonAsync($"/api/admin/diseases/{Guid.NewGuid()}/approval", new { isContentApproved = true }))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    [Trait("ApiCase", "knowledge.pair_availability")]
    public async Task ExistingPlantDiseaseMapping_ShouldBeDiscoverable_AndAdminCanChangeOnlyAvailability()
    {
        using var admin = await CreateAccountAsync(true);
        using var guest = factory.CreateClient();
        var pair = await PairAsync();
        var adminList = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/plant-diseases?plantId={pair.PlantId}");
        adminList.GetProperty("items").EnumerateArray().Should().Contain(p => p.GetProperty("id").GetGuid() == pair.Id);
        (await guest.GetAsync("/api/admin/plant-diseases")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        using var user = await CreateAccountAsync(false);
        (await user.GetAsync("/api/admin/plant-diseases")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await user.PutAsJsonAsync($"/api/admin/plant-diseases/{pair.Id}/availability", new { isActive = false }))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
        var list = await guest.GetFromJsonAsync<JsonElement>($"/api/plant-diseases?plantId={pair.PlantId}&diseaseId={pair.DiseaseId}");
        list.GetProperty("items").EnumerateArray().Should().Contain(p => p.GetProperty("id").GetGuid() == pair.Id);
        (await guest.PutAsJsonAsync($"/api/admin/plant-diseases/{pair.Id}/availability", new { isActive = false }))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        try
        {
            var update = await admin.PutAsJsonAsync($"/api/admin/plant-diseases/{pair.Id}/availability",
                new { isActive = false, classIndex = 99999, className = "MustNotChange" });
            update.StatusCode.Should().Be(HttpStatusCode.OK);
            var hidden = await guest.GetFromJsonAsync<JsonElement>($"/api/plant-diseases?plantId={pair.PlantId}&diseaseId={pair.DiseaseId}");
            hidden.GetProperty("items").EnumerateArray().Should().NotContain(p => p.GetProperty("id").GetGuid() == pair.Id);
            await using var scope = factory.Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var saved = await db.PlantDiseases.SingleAsync(p => p.Id == pair.Id);
            saved.ClassIndex.Should().Be(0);
            saved.ClassName.Should().Be("Ca_chua___Chay_la_som");
        }
        finally
        {
            (await admin.PutAsJsonAsync($"/api/admin/plant-diseases/{pair.Id}/availability", new { isActive = true }))
                .StatusCode.Should().Be(HttpStatusCode.OK);
        }
    }

    [Fact]
    [Trait("ApiCase", "knowledge.label_edit")]
    public async Task LabelEdit_ShouldKeepMedicineAndUsePublic()
    {
        using var admin = await CreateAccountAsync(true);
        using var guest = factory.CreateClient();
        var pair = await PairAsync();
        var id = await CreateAsync(admin, "medicines", pair.Id);
        await AssignUseAsync(admin, id, pair.Id);
        await PublishAsync(admin, "medicines", id);
        var response = await admin.PutAsJsonAsync($"/api/admin/medicines/{id}/uses/{pair.Id}",
            new { labelDirections = "Changed fixture instructions" });
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var edited = await response.Content.ReadFromJsonAsync<JsonElement>();
        edited.GetProperty("isApproved").GetBoolean().Should().BeFalse();
        var published = await guest.GetFromJsonAsync<JsonElement>($"/api/medicines/{id}");
        published.GetProperty("uses").GetArrayLength().Should().Be(1);
        published.GetProperty("uses")[0].GetProperty("labelDirections").GetString()
            .Should().Be("Changed fixture instructions");
    }

    [Fact]
    [Trait("ApiCase", "knowledge.document_links")]
    public async Task DocumentLinkEdit_ShouldReturnRevokedPublication_WithoutChangingArticleText()
    {
        using var admin = await CreateAccountAsync(true);
        using var guest = factory.CreateClient();
        var pair = await PairAsync();
        var id = await CreateAsync(admin, "knowledge-documents", pair.Id);
        await PublishAsync(admin, "knowledge-documents", id);
        using var before = await guest.GetAsync($"/api/knowledge-documents/{id}");
        before.StatusCode.Should().Be(HttpStatusCode.OK);
        var original = await ApiTestClient.Json(before);
        original.GetProperty("id").GetGuid().Should().Be(id);
        original.GetProperty("plantDiseaseIds").EnumerateArray().Should().ContainSingle().Which.GetGuid().Should().Be(pair.Id);
        var adminPath = $"/api/admin/knowledge-documents/{id}";
        using var response = await admin.PutAsJsonAsync(adminPath,
            new { title = "Fixture entry", content = "Fixture article content", sourceUrl = "https://example.test/source", plantDiseaseIds = Array.Empty<Guid>() });
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        AssertWithdrawn(await ApiTestClient.Json(response));
        using var after = await guest.GetAsync($"/api/knowledge-documents/{id}");
        after.StatusCode.Should().Be(HttpStatusCode.NotFound);
        using var saved = await admin.GetAsync(adminPath);
        saved.StatusCode.Should().Be(HttpStatusCode.OK);
        AssertWithdrawn(await ApiTestClient.Json(saved));

        void AssertWithdrawn(JsonElement document)
        {
            document.GetProperty("id").GetGuid().Should().Be(id);
            document.GetProperty("isApproved").GetBoolean().Should().BeFalse();
            document.GetProperty("isPublic").GetBoolean().Should().BeFalse();
            document.GetProperty("plantDiseaseIds").GetArrayLength().Should().Be(0);
            foreach (var field in new[] { "title", "content", "sourceUrl" })
                document.GetProperty(field).GetString().Should().Be(original.GetProperty(field).GetString());
        }
    }

    [Theory]
    [InlineData("private")]
    [InlineData("inactive")]
    [InlineData("pair-inactive")]
    [InlineData("plant-inactive")]
    [InlineData("disease-inactive")]
    [InlineData("wrong-pair")]
    public async Task RecommendationQuery_ShouldExcludeEachIneligibleRelationship(string reason)
    {
        var pairIds = await PairAsync();
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await using var transaction = await db.Database.BeginTransactionAsync();
        await db.Medicines.ExecuteUpdateAsync(s => s.SetProperty(m => m.IsPublic, false));
        var pair = await db.PlantDiseases.Include(p => p.Plant).Include(p => p.Disease)
            .SingleAsync(p => p.Id == pairIds.Id);
        var medicine = new AgriVision.Domain.Entities.Medicine
        {
            ProductName = "Eligibility fixture", ActiveIngredient = "Fixture ingredient", TargetUse = "Fixture target",
            SourceUrl = "https://example.test/source", SafetyWarning = "Test only", LabelReference = "Fixture label",
            IsApproved = true, IsPublic = true
        };
        medicine.Uses.Add(new AgriVision.Domain.Entities.MedicineUse
        {
            Medicine = medicine, PlantDisease = pair, LabelDirections = "Fixture directions",
            IsApproved = true
        });
        db.Medicines.Add(medicine);
        await db.SaveChangesAsync();
        var repository = new MedicineRepository(db);
        (await repository.GetEligibleUsesAsync(pair.Id)).Should().ContainSingle(u => u.MedicineId == medicine.Id);
        switch (reason)
        {
            case "private": medicine.IsPublic = false; break;
            case "inactive": medicine.IsActive = false; medicine.IsPublic = false; break;
            case "pair-inactive": pair.IsActive = false; break;
            case "plant-inactive": pair.Plant.IsActive = false; break;
            case "disease-inactive": pair.Disease.IsActive = false; break;
        }
        await db.SaveChangesAsync();
        (await repository.GetEligibleUsesAsync(reason == "wrong-pair" ? Guid.NewGuid() : pair.Id)).Should().BeEmpty();
        // Rollback keeps shared seed classes and earlier fixtures unchanged.
        await transaction.RollbackAsync();
    }

    [Fact]
    [Trait("ApiCase", "knowledge.document.public_active_links")]
    public async Task PublishedDocument_PublicDetailAndListFollowOnlyActivePairs()
    {
        using var admin = await CreateAccountAsync(true);
        using var guest = factory.CreateClient();
        var first = NewPair();
        var second = NewPair();
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.PlantDiseases.AddRange(first, second);
            await db.SaveChangesAsync();
        }
        const string adminList = "/api/admin/knowledge-documents";
        const string publicList = "/api/knowledge-documents";
        var pairIds = new[] { first.Id, second.Id };
        using var created = await admin.PostAsJsonAsync(adminList, new
        {
            title = "Coverage document",
            content = "Synthetic test content",
            sourceUrl = "https://example.test/source",
            plantDiseaseIds = pairIds
        });
        created.StatusCode.Should().Be(HttpStatusCode.Created);
        var documentId = (await ApiTestClient.Json(created)).GetProperty("id").GetGuid();
        await PublishAsync(admin, "knowledge-documents", documentId);

        await AssertDetail(guest, publicList, first.Id, second.Id);
        await AssertList(first, visible: true);
        await AssertList(second, visible: true);

        await Deactivate(first);
        await AssertDetail(guest, publicList, second.Id);
        await AssertList(first, visible: false);
        await AssertList(second, visible: true);

        await Deactivate(second);
        using var hidden = await guest.GetAsync($"{publicList}/{documentId}");
        hidden.StatusCode.Should().Be(HttpStatusCode.NotFound);
        await AssertList(first, visible: false);
        await AssertList(second, visible: false);
        var internalDocument = await AssertDetail(admin, adminList, pairIds);
        internalDocument.GetProperty("isActive").GetBoolean().Should().BeTrue();
        internalDocument.GetProperty("isApproved").GetBoolean().Should().BeTrue();
        internalDocument.GetProperty("isPublic").GetBoolean().Should().BeTrue();

        async Task<JsonElement> AssertDetail(HttpClient client, string path, params Guid[] expectedPairs)
        {
            using var response = await client.GetAsync($"{path}/{documentId}");
            response.StatusCode.Should().Be(HttpStatusCode.OK);
            var document = await ApiTestClient.Json(response);
            document.GetProperty("id").GetGuid().Should().Be(documentId);
            document.GetProperty("plantDiseaseIds").EnumerateArray().Select(id => id.GetGuid()).Should().BeEquivalentTo(expectedPairs);
            return document;
        }

        async Task AssertList(AgriVision.Domain.Entities.PlantDisease pair, bool visible)
        {
            using var response = await guest.GetAsync($"{publicList}?plantId={pair.PlantId}&diseaseId={pair.DiseaseId}");
            response.StatusCode.Should().Be(HttpStatusCode.OK);
            var result = await ApiTestClient.Json(response);
            result.GetProperty("totalCount").GetInt32().Should().Be(visible ? 1 : 0);
            result.GetProperty("items").EnumerateArray().Select(item => item.GetProperty("id").GetGuid())
                .Should().Equal(visible ? [documentId] : []);
        }

        async Task Deactivate(AgriVision.Domain.Entities.PlantDisease pair)
        {
            using var response = await admin.PutAsJsonAsync($"/api/admin/plant-diseases/{pair.Id}/availability", new { isActive = false });
            response.StatusCode.Should().Be(HttpStatusCode.OK);
            (await ApiTestClient.Json(response)).GetProperty("isActive").GetBoolean().Should().BeFalse();
        }

        static AgriVision.Domain.Entities.PlantDisease NewPair() => new()
        {
            Plant = new() { Name = $"Knowledge plant {Guid.NewGuid():N}" },
            Disease = new() { Name = $"Knowledge disease {Guid.NewGuid():N}", ConditionType = "Disease" }
        };
    }

    [Fact]
    [Trait("ApiCase", "knowledge.document_atomicity")]
    public async Task DocumentUpdate_ShouldRejectInvalidLinksWithoutPartiallySavingContent()
    {
        using var admin = await CreateAccountAsync(true);
        var pair = await PairAsync();
        var id = await CreateAsync(admin, "knowledge-documents", pair.Id);
        foreach (var links in new[] { new[] { pair.Id, Guid.NewGuid() }, new[] { pair.Id, pair.Id }, new[] { Guid.Empty } })
        {
            var response = await admin.PutAsJsonAsync($"/api/admin/knowledge-documents/{id}",
                new { title = "Must not save", content = "Changed", sourceUrl = "https://example.test/new", plantDiseaseIds = links });
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            var saved = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/knowledge-documents/{id}");
            saved.GetProperty("title").GetString().Should().Be("Fixture entry");
            saved.GetProperty("plantDiseaseIds").EnumerateArray().Select(p => p.GetGuid()).Should().Equal(pair.Id);
        }
    }

    [Theory]
    [InlineData(0, "Ca_chua___Chay_la_som", 0.95f, "Disease", 1)]
    [InlineData(0, "Ca_chua___Chay_la_som", 0.8f, "Disease", 0)]
    [InlineData(4, "Ca_chua___Khoe_manh", 0.95f, "Healthy", 0)]
    [InlineData(8, "Ca_chua___Virus_kham_la", 0.95f, "Disease", 0)]
    public async Task ImportedTomatoContent_IsRecommendedOnlyAboveThresholdForDiseaseClassesWithMedicines(
        int classIndex, string className, float confidence, string condition, int expected)
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        string originalCondition;
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Medicines.ExecuteUpdateAsync(s => s.SetProperty(m => m.IsPublic, false));
            var disease = await db.PlantDiseases.Where(p => p.ClassIndex == classIndex).Select(p => p.Disease).SingleAsync();
            originalCondition = disease.ConditionType;
            await db.Diseases.Where(d => d.Id == disease.Id).ExecuteUpdateAsync(s => s.SetProperty(d => d.ConditionType, condition));
        }
        try
        {
            // The importer never creates medicines for ToMV or Healthy; only class 0 receives one here.
            var path = CatalogContentTestData.WriteApproved(CatalogContentTestData.Content(suffix, CatalogContentTestData.ChayLaSom, 0, "Doc ky nhan san pham."));
            (await CatalogContentTestData.RunAsync(factory.Services, path)).Code.Should().Be(0);
            await using (var scope = factory.Services.CreateAsyncScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var pair0 = await db.PlantDiseases.Where(p => p.ClassIndex == 0).Select(p => p.DiseaseId).SingleAsync();
                await db.Diseases.Where(d => d.Id == pair0).ExecuteUpdateAsync(s => s.SetProperty(d => d.ConditionType, "Disease"));
            }

            using var application = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IPlantDiseasePredictor>();
                services.AddSingleton<IPlantDiseasePredictor>(new FixedClassPredictor(classIndex, className, confidence));
            }));
            using var user = application.CreateClient();
            await AuthorizeAsync(user, false);
            using var upload = ImageRequest();
            var response = await user.PostAsync("/api/predictions", upload);
            response.StatusCode.Should().Be(HttpStatusCode.Created);
            var recommendations = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("recommendedMedicines");
            recommendations.GetArrayLength().Should().Be(expected);
            if (expected == 1)
            {
                recommendations[0].GetProperty("productName").GetString().Should().Be(CatalogContentTestData.ProductName(suffix));
                recommendations[0].GetProperty("labelDirections").GetString().Should().Be("Doc ky nhan san pham.");
            }
        }
        finally
        {
            await using var scope = factory.Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Medicines.Where(m => m.ProductName == CatalogContentTestData.ProductName(suffix)).ExecuteDeleteAsync();
            await db.KnowledgeDocuments.Where(d => d.Title == CatalogContentTestData.DocumentTitle(suffix)).ExecuteDeleteAsync();
            await db.Diseases.Where(d => d.PlantDiseases.Any(p => p.ClassIndex == classIndex)).ExecuteUpdateAsync(s => s.SetProperty(d => d.ConditionType, originalCondition));
        }
    }

    private async Task<HttpClient> CreateAccountAsync(bool admin)
    {
        var client = factory.CreateClient();
        await AuthorizeAsync(client, admin);
        return client;
    }

    private async Task AuthorizeAsync(HttpClient client, bool admin)
    {
        var email = $"knowledge_{Guid.NewGuid():N}@example.test";
        AuthResponse auth;
        if (admin)
        {
            // Seed the required role before any session exists. Role-promotion/revocation
            // is covered by auth tests and must not make catalog fixtures clock-dependent.
            await using var scope = factory.Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Users.Add(new AgriVision.Domain.Entities.User
            {
                FullName = "Knowledge admin fixture", Email = email, Role = "Admin",
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("Password123!")
            });
            await db.SaveChangesAsync();
            using var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "Password123!"));
            login.EnsureSuccessStatusCode();
            auth = (await login.Content.ReadFromJsonAsync<AuthResponse>())!;
        }
        else
        {
            using var response = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest("Knowledge test", email, "Password123!"));
            response.EnsureSuccessStatusCode();
            auth = (await response.Content.ReadFromJsonAsync<AuthResponse>())!;
        }
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
    }

    private async Task<(Guid Id, Guid PlantId, Guid DiseaseId)> PairAsync()
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var pair = await db.PlantDiseases.Include(p => p.Disease).SingleAsync(p => p.ClassIndex == 0);
        pair.Disease.ConditionType = "Disease";
        pair.Disease.IsContentApproved = true;
        await db.SaveChangesAsync();
        return (pair.Id, pair.PlantId, pair.DiseaseId);
    }

    private static object Payload(string resource, Guid pair, string title = "Fixture entry", string source = "https://example.test/source") =>
        resource == "medicines" ? new { productName = title, activeIngredient = "Fixture ingredient", targetUse = "Fixture use",
            sourceUrl = source, safetyWarning = "Fixture only, not for actual use", labelReference = "https://example.test/label" } :
        new { title, content = "Fixture article content", sourceUrl = source, plantDiseaseIds = new[] { pair } };

    private static async Task<Guid> CreateAsync(HttpClient admin, string resource, Guid pair)
    {
        using var response = await admin.PostAsJsonAsync($"/api/admin/{resource}", Payload(resource, pair));
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        response.Headers.Location.Should().NotBeNull();
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private static async Task PublishAsync(HttpClient admin, string resource, Guid id)
    {
        using var response = await admin.PutAsJsonAsync($"/api/admin/{resource}/{id}/publication",
            new { isApproved = true, isPublic = true, isActive = true });
        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    private static async Task AssignUseAsync(HttpClient admin, Guid id, Guid pair)
    {
        using var response = await admin.PutAsJsonAsync($"/api/admin/medicines/{id}/uses/{pair}",
            new { labelDirections = "Fixture label only" });
        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    private static MultipartFormDataContent ImageRequest()
    {
        var request = new MultipartFormDataContent();
        request.Add(new ByteArrayContent([0xFF, 0xD8, 0xFF, 0x01]), "file", "leaf.jpg");
        return request;
    }

    private sealed class FixedPredictor(float confidence) : IPlantDiseasePredictor
    {
        public Task<AiPredictionResult> PredictAsync(IFormFile file, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task<AiPredictionResult> PredictAsync(Stream stream, string fileName, CancellationToken cancellationToken = default) =>
            Task.FromResult(new AiPredictionResult(0, "Ca_chua___Chay_la_som", confidence,
                [new AiPredictionTopKItem(0, "Ca_chua___Chay_la_som", confidence)]));
    }

    private sealed class FixedClassPredictor(int index, string className, float confidence) : IPlantDiseasePredictor
    {
        public Task<AiPredictionResult> PredictAsync(IFormFile file, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task<AiPredictionResult> PredictAsync(Stream stream, string fileName, CancellationToken cancellationToken = default) =>
            Task.FromResult(new AiPredictionResult(index, className, confidence, [new AiPredictionTopKItem(index, className, confidence)]));
    }
}
