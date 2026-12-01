using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using AgriVision.ApiTests.Helpers;
using AgriVision.Application.DTOs.Auth;
using AgriVision.Application.DTOs.Prediction;
using AgriVision.Infrastructure.Persistence;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AgriVision.ApiTests.Controllers;

public class AgriculturalProfilesControllerTests : IClassFixture<AgriVisionFactory>
{
    private const string ProfilesUrl = "/api/agricultural-profiles";
    private readonly AgriVisionFactory _factory;

    public AgriculturalProfilesControllerTests(AgriVisionFactory factory) => _factory = factory;

    [Trait("ApiCase", "existing.AgriculturalProfilesControllerTests.Owner_CanCreateListReadUpdateAndDeleteProfile")]
    [Fact]
    public async Task Owner_CanCreateListReadUpdateAndDeleteProfile()
    {
        using var owner = _factory.CreateClient();
        var userId = await RegisterAsync(owner);
        using var response = await owner.PostAsJsonAsync(ProfilesUrl,
            new { name = "  Vườn nhà  ", description = "  Ghi chú canh tác  ", userId = Guid.NewGuid() });
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await response.Content.ReadFromJsonAsync<JsonElement>();
        var id = created.GetProperty("id").GetGuid();
        response.Headers.Location.Should().NotBeNull();
        response.Headers.Location!.AbsolutePath.Should().Be($"{ProfilesUrl}/{id}");
        created.GetProperty("userId").GetGuid().Should().Be(userId);
        created.GetProperty("name").GetString().Should().Be("Vườn nhà");
        created.GetProperty("description").GetString().Should().Be("Ghi chú canh tác");
        created.GetProperty("predictionCount").GetInt32().Should().Be(0);

        using var listResponse = await owner.GetAsync(ProfilesUrl);
        listResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        var list = await listResponse.Content.ReadFromJsonAsync<JsonElement[]>();
        list.Should().ContainSingle();
        list![0].GetProperty("id").GetGuid().Should().Be(id);
        using var detailResponse = await owner.GetAsync(response.Headers.Location);
        detailResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        var detail = await ApiTestClient.Json(detailResponse);
        detail.GetProperty("id").GetGuid().Should().Be(id);
        detail.GetProperty("name").GetString().Should().Be("Vườn nhà");

        using var updated = await owner.PutAsJsonAsync($"{ProfilesUrl}/{id}",
            new { name = " Vườn mới ", description = (string?)null, userId = Guid.NewGuid() });
        updated.StatusCode.Should().Be(HttpStatusCode.OK);
        var result = await updated.Content.ReadFromJsonAsync<JsonElement>();
        result.GetProperty("name").GetString().Should().Be("Vườn mới");
        result.GetProperty("description").ValueKind.Should().Be(JsonValueKind.Null);
        result.GetProperty("userId").GetGuid().Should().Be(userId);
        result.GetProperty("updatedAt").GetDateTime().Should().BeOnOrAfter(created.GetProperty("createdAt").GetDateTime());

        using var readBack = await owner.GetAsync($"{ProfilesUrl}/{id}");
        readBack.StatusCode.Should().Be(HttpStatusCode.OK);
        var saved = await ApiTestClient.Json(readBack);
        saved.GetProperty("name").GetString().Should().Be("Vườn mới");
        saved.GetProperty("description").ValueKind.Should().Be(JsonValueKind.Null);
        using var deleted = await owner.DeleteAsync($"{ProfilesUrl}/{id}");
        deleted.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await deleted.Content.ReadAsStringAsync()).Should().BeEmpty();
        using var missing = await owner.GetAsync($"{ProfilesUrl}/{id}");
        await AssertMissingProfileAsync(missing);
        using var afterDelete = await owner.GetAsync(ProfilesUrl);
        afterDelete.StatusCode.Should().Be(HttpStatusCode.OK);
        (await afterDelete.Content.ReadFromJsonAsync<JsonElement[]>()).Should().BeEmpty();
    }

    [Trait("ApiCase", "existing.AgriculturalProfilesControllerTests.Guest_CannotManageProfiles")]
    [Theory]
    [InlineData("GET", false)]
    [InlineData("GET", true)]
    [InlineData("POST", false)]
    [InlineData("PUT", true)]
    [InlineData("DELETE", true)]
    public async Task Guest_CannotManageProfiles(string method, bool hasId)
    {
        using var guest = _factory.CreateClient();
        using var owner = _factory.CreateClient();
        var ownerId = await RegisterAsync(owner);
        var profileId = await CreateProfileAsync(owner);
        var url = hasId ? $"{ProfilesUrl}/{profileId}" : ProfilesUrl;
        var attemptedName = $"Guest profile {Guid.NewGuid():N}";
        using var request = new HttpRequestMessage(new HttpMethod(method), url);
        if (method is "POST" or "PUT") request.Content = JsonContent.Create(new { name = attemptedName });
        using var response = await guest.SendAsync(request);
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        response.Headers.WwwAuthenticate.Should().ContainSingle().Which.Scheme.Should().Be("Bearer");
        (await response.Content.ReadAsStringAsync()).Should().BeEmpty();
        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var stored = await db.AgriculturalProfiles.AsNoTracking().SingleAsync(item => item.UserId == ownerId);
        stored.Id.Should().Be(profileId);
        stored.Name.Should().Be("Vườn nhà");
        (await db.AgriculturalProfiles.AnyAsync(item => item.Name == attemptedName)).Should().BeFalse();
    }

    [Fact]
    [Trait("ApiCase", "profiles.foreign_user")]
    public Task OtherUser_CannotReadChangeOrDeleteProfile() =>
        AssertForeignProfileAccessDenied(isAdmin: false);

    [Fact]
    [Trait("ApiCase", "profiles.foreign_admin")]
    public Task OtherAdmin_CannotReadChangeOrDeleteProfile() =>
        AssertForeignProfileAccessDenied(isAdmin: true);

    private async Task AssertForeignProfileAccessDenied(bool isAdmin)
    {
        using var owner = _factory.CreateClient();
        using var other = _factory.CreateClient();
        var ownerId = await RegisterAsync(owner);
        var otherId = await RegisterAsync(other);
        if (isAdmin)
        {
            await using var scope = _factory.Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = await db.Users.SingleAsync(user => user.Id == otherId);
            user.Role = "Admin";
            await db.SaveChangesAsync();
            // Reissue a token with the role to exercise an actual Admin principal.
            using var login = await other.PostAsJsonAsync("/api/auth/login",
                new LoginRequest(user.Email, "Password123!"));
            login.StatusCode.Should().Be(HttpStatusCode.OK);
            var auth = (await login.Content.ReadFromJsonAsync<AuthResponse>())!;
            auth.User.Role.Should().Be("Admin");
            other.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        }
        var id = await CreateProfileAsync(owner);
        using var list = await other.GetAsync(ProfilesUrl);
        list.StatusCode.Should().Be(HttpStatusCode.OK);
        (await list.Content.ReadFromJsonAsync<JsonElement[]>()).Should().BeEmpty();
        using var read = await other.GetAsync($"{ProfilesUrl}/{id}");
        await AssertMissingProfileAsync(read);
        using var change = await other.PutAsJsonAsync($"{ProfilesUrl}/{id}", new { name = "Stolen" });
        await AssertMissingProfileAsync(change);
        using var delete = await other.DeleteAsync($"{ProfilesUrl}/{id}");
        await AssertMissingProfileAsync(delete);
        using var readBack = await owner.GetAsync($"{ProfilesUrl}/{id}");
        readBack.StatusCode.Should().Be(HttpStatusCode.OK);
        var original = await ApiTestClient.Json(readBack);
        original.GetProperty("id").GetGuid().Should().Be(id);
        original.GetProperty("userId").GetGuid().Should().Be(ownerId);
        original.GetProperty("name").GetString().Should().Be("Vườn nhà");
    }

    [Trait("ApiCase", "existing.AgriculturalProfilesControllerTests.CreateAndUpdate_RejectEmptyNames")]
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("\t\r\n")]
    public async Task CreateAndUpdate_RejectEmptyNames(string? name)
    {
        using var owner = _factory.CreateClient();
        await RegisterAsync(owner);
        var id = await CreateProfileAsync(owner);
        (await owner.PostAsJsonAsync(ProfilesUrl, new { name })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await owner.PutAsJsonAsync($"{ProfilesUrl}/{id}", new { name })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await owner.GetFromJsonAsync<JsonElement[]>(ProfilesUrl)).Should().ContainSingle();
    }

    [Trait("ApiCase", "existing.AgriculturalProfilesControllerTests.NameBoundary_Allows150CharactersAndRejects151")]
    [Fact]
    public async Task NameBoundary_Allows150CharactersAndRejects151()
    {
        using var owner = _factory.CreateClient();
        await RegisterAsync(owner);
        var allowed = new string('a', 150);
        var tooLong = new string('a', 151);
        using var response = await owner.PostAsJsonAsync(ProfilesUrl, new { name = allowed });
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var profile = await response.Content.ReadFromJsonAsync<JsonElement>();
        var id = profile.GetProperty("id").GetGuid();
        profile.GetProperty("name").GetString().Should().Be(allowed);
        response.Headers.Location.Should().NotBeNull();
        response.Headers.Location!.AbsolutePath.Should().Be($"{ProfilesUrl}/{id}");
        using var invalidCreate = await owner.PostAsJsonAsync(ProfilesUrl, new { name = tooLong });
        using var invalidUpdate = await owner.PutAsJsonAsync($"{ProfilesUrl}/{id}", new { name = tooLong });
        foreach (var invalid in new[] { invalidCreate, invalidUpdate })
        {
            invalid.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            (await ApiTestClient.Json(invalid)).GetProperty("message").GetString()
                .Should().Be("Profile name must contain between 1 and 150 characters.");
        }
        using var detail = await owner.GetAsync(response.Headers.Location);
        detail.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ApiTestClient.Json(detail)).GetProperty("name").GetString().Should().Be(allowed);
        using var list = await owner.GetAsync(ProfilesUrl);
        list.StatusCode.Should().Be(HttpStatusCode.OK);
        var remaining = (await list.Content.ReadFromJsonAsync<JsonElement[]>()).Should().ContainSingle().Which;
        remaining.GetProperty("id").GetGuid().Should().Be(id);
    }

    private static async Task AssertMissingProfileAsync(HttpResponseMessage response)
    {
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await ApiTestClient.Json(response)).GetProperty("message").GetString().Should().Be("Agricultural profile not found.");
    }

    [Trait("ApiCase", "existing.AgriculturalProfilesControllerTests.Diagnosis_CanSelectOwnedProfile_AndDeletionPreservesHistorySnapshotAndImages")]
    [Fact]
    public async Task Diagnosis_CanSelectOwnedProfile_AndDeletionPreservesHistorySnapshotAndImages()
    {
        using var owner = _factory.CreateClient();
        var userId = await RegisterAsync(owner);
        var profileId = await CreateProfileAsync(owner);
        using var request = CreatePredictionRequest(profileId);
        var response = await owner.PostAsync("/api/predictions", request);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var prediction = (await response.Content.ReadFromJsonAsync<PredictionResultDto>())!;

        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var saved = await db.Predictions.AsNoTracking().SingleAsync(item => item.Id == prediction.Id);
        saved.UserId.Should().Be(userId);
        saved.AgriculturalProfileId.Should().Be(profileId);
        var snapshot = saved.ResultSnapshotJson;
        var image = await db.PredictionImages.AsNoTracking().SingleAsync(item => item.PredictionId == prediction.Id);
        image.UploadedAt.Should().BeOnOrAfter(saved.CreatedAt).And.BeOnOrBefore(DateTime.UtcNow);
        image.ExpiresAt.Should().Be(image.UploadedAt.AddDays(30));
        var detail = await owner.GetFromJsonAsync<JsonElement>($"{ProfilesUrl}/{profileId}");
        detail.GetProperty("predictionCount").GetInt32().Should().Be(1);
        var list = await owner.GetFromJsonAsync<JsonElement[]>(ProfilesUrl);
        list![0].GetProperty("predictionCount").GetInt32().Should().Be(1);
        var filtered = await owner.GetFromJsonAsync<JsonElement>($"/api/predictions?agriculturalProfileId={profileId}");
        filtered.GetProperty("totalCount").GetInt32().Should().Be(1);
        filtered.GetProperty("items")[0].GetProperty("id").GetGuid().Should().Be(prediction.Id);

        (await owner.DeleteAsync($"{ProfilesUrl}/{profileId}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var retained = await db.Predictions.AsNoTracking().SingleAsync(item => item.Id == prediction.Id);
        retained.AgriculturalProfileId.Should().BeNull();
        retained.ResultSnapshotJson.Should().Be(snapshot);
        (await db.PredictionImages.AsNoTracking().SingleAsync(item => item.Id == image.Id)).Should().BeEquivalentTo(image);
        (await db.PredictionDetails.CountAsync(item => item.PredictionId == prediction.Id)).Should().Be(2);
        (await owner.GetAsync($"/api/predictions/{prediction.Id}")).StatusCode.Should().Be(HttpStatusCode.OK);
        var history = await owner.GetFromJsonAsync<JsonElement>("/api/predictions");
        history.GetProperty("totalCount").GetInt32().Should().Be(1);
    }

    [Trait("ApiCase", "existing.AgriculturalProfilesControllerTests.Diagnosis_RejectsForeignOrMissingProfile_WithoutPersisting")]
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Diagnosis_RejectsForeignOrMissingProfile_WithoutPersisting(bool foreign)
    {
        using var owner = _factory.CreateClient();
        using var other = _factory.CreateClient();
        await RegisterAsync(owner);
        var userId = await RegisterAsync(other);
        var id = foreign ? await CreateProfileAsync(owner) : Guid.NewGuid();
        using var request = CreatePredictionRequest(id);
        (await other.PostAsync("/api/predictions", request)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.Predictions.CountAsync(item => item.UserId == userId)).Should().Be(0);
    }

    [Trait("ApiCase", "existing.AgriculturalProfilesControllerTests.Guest_CannotSelectProfileForDiagnosis")]
    [Fact]
    public async Task Guest_CannotSelectProfileForDiagnosis()
    {
        using var guest = _factory.CreateClient();
        using var request = CreatePredictionRequest(Guid.NewGuid());
        (await guest.PostAsync("/api/predictions", request)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Trait("ApiCase", "profiles.attach_prediction")]
    [Fact]
    public async Task Owner_CanAttachCompletedPrediction_Idempotently_WithoutChangingSnapshotOrImages()
    {
        using var owner = _factory.CreateClient();
        var userId = await RegisterAsync(owner);
        var profileId = await CreateProfileAsync(owner);
        using var upload = CreatePredictionRequest(null);
        var response = await owner.PostAsync("/api/predictions", upload);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var prediction = (await response.Content.ReadFromJsonAsync<PredictionResultDto>())!;
        prediction.AgriculturalProfileId.Should().BeNull();
        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var before = await db.Predictions.AsNoTracking().SingleAsync(p => p.Id == prediction.Id);
        var image = await db.PredictionImages.AsNoTracking().SingleAsync(p => p.PredictionId == prediction.Id);
        for (var attempt = 0; attempt < 2; attempt++)
            (await owner.PutAsJsonAsync($"/api/predictions/{prediction.Id}/agricultural-profile", new { agriculturalProfileId = profileId }))
                .StatusCode.Should().Be(HttpStatusCode.NoContent);
        var after = await db.Predictions.AsNoTracking().SingleAsync(p => p.Id == prediction.Id);
        after.AgriculturalProfileId.Should().Be(profileId);
        after.ResultSnapshotJson.Should().Be(before.ResultSnapshotJson);
        after.CreatedAt.Should().Be(before.CreatedAt);
        (await db.PredictionImages.AsNoTracking().SingleAsync(p => p.Id == image.Id)).Should().BeEquivalentTo(image);
        (await db.Predictions.CountAsync(p => p.UserId == userId)).Should().Be(1);
        var detail = await owner.GetFromJsonAsync<PredictionResultDto>($"/api/predictions/{prediction.Id}");
        detail!.AgriculturalProfileId.Should().Be(profileId);
        var profile = await owner.GetFromJsonAsync<JsonElement>($"{ProfilesUrl}/{profileId}");
        profile.GetProperty("predictionCount").GetInt32().Should().Be(1);
        var anotherProfile = await CreateProfileAsync(owner);
        (await owner.PutAsJsonAsync($"/api/predictions/{prediction.Id}/agricultural-profile", new { agriculturalProfileId = anotherProfile }))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Trait("ApiCase", "profiles.attach_prediction_access")]
    [Fact]
    public async Task AttachPrediction_RejectsGuestForeignMissingAndInvalidResources()
    {
        using var owner = _factory.CreateClient();
        using var other = _factory.CreateClient();
        using var guest = _factory.CreateClient();
        await RegisterAsync(owner);
        await RegisterAsync(other);
        var profileId = await CreateProfileAsync(owner);
        var otherProfile = await CreateProfileAsync(other);
        using var upload = CreatePredictionRequest(null);
        var response = await owner.PostAsync("/api/predictions", upload);
        var prediction = (await response.Content.ReadFromJsonAsync<PredictionResultDto>())!;
        var url = $"/api/predictions/{prediction.Id}/agricultural-profile";
        (await guest.PutAsJsonAsync(url, new { agriculturalProfileId = profileId })).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await other.PutAsJsonAsync(url, new { agriculturalProfileId = otherProfile })).StatusCode.Should().Be(HttpStatusCode.NotFound);
        foreach (var id in new[] { otherProfile, Guid.NewGuid() })
            (await owner.PutAsJsonAsync(url, new { agriculturalProfileId = id })).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await owner.PutAsJsonAsync($"/api/predictions/{Guid.NewGuid()}/agricultural-profile", new { agriculturalProfileId = profileId }))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        foreach (var body in new object[] { new { }, new { agriculturalProfileId = Guid.Empty }, new { agriculturalProfileId = "invalid" } })
            (await owner.PutAsJsonAsync(url, body)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var retained = await owner.GetFromJsonAsync<PredictionResultDto>($"/api/predictions/{prediction.Id}");
        retained!.AgriculturalProfileId.Should().BeNull();
        await using var scope = _factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var otherOwnerId = await db.AgriculturalProfiles.Where(profile => profile.Id == otherProfile).Select(profile => profile.UserId).SingleAsync();
        var otherUser = await db.Users.SingleAsync(user => user.Id == otherOwnerId);
        otherUser.Role = "Admin";
        await db.SaveChangesAsync();
        var login = await other.PostAsJsonAsync("/api/auth/login", new LoginRequest(otherUser.Email, "Password123!"));
        var auth = (await login.Content.ReadFromJsonAsync<AuthResponse>())!;
        other.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        (await other.PutAsJsonAsync(url, new { agriculturalProfileId = otherProfile })).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await owner.DeleteAsync($"{ProfilesUrl}/{profileId}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await owner.PutAsJsonAsync(url, new { agriculturalProfileId = profileId })).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }


    [Trait("ApiCase", "profiles.detach_prediction")]
    [Fact]
    public async Task DetachPrediction_OnlyOwnerCanRemoveLink_AndRetainsSavedResultAndImages()
    {
        using var owner = _factory.CreateClient();
        using var other = _factory.CreateClient();
        using var guest = _factory.CreateClient();
        await RegisterAsync(owner);
        await RegisterAsync(other);
        var profileId = await CreateProfileAsync(owner);
        var otherProfile = await CreateProfileAsync(other);
        using var upload = CreatePredictionRequest(profileId);
        var created = await owner.PostAsync("/api/predictions", upload);
        var prediction = (await created.Content.ReadFromJsonAsync<PredictionResultDto>())!;
        var url = $"/api/predictions/{prediction.Id}/agricultural-profile/{profileId}";
        var saved = (await owner.GetFromJsonAsync<PredictionResultDto>($"/api/predictions/{prediction.Id}"))!;
        (await guest.DeleteAsync(url)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await other.DeleteAsync(url)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await owner.DeleteAsync($"/api/predictions/{prediction.Id}/agricultural-profile/{otherProfile}"))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await owner.DeleteAsync(url)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var retained = (await owner.GetFromJsonAsync<PredictionResultDto>($"/api/predictions/{prediction.Id}"))!;
        retained.AgriculturalProfileId.Should().BeNull();
        retained.Images.Should().BeEquivalentTo(saved.Images);
        retained.Confidence.Should().Be(prediction.Confidence);
        var profile = await owner.GetFromJsonAsync<JsonElement>($"{ProfilesUrl}/{profileId}");
        profile.GetProperty("predictionCount").GetInt32().Should().Be(0);
        var history = await owner.GetFromJsonAsync<JsonElement>("/api/predictions");
        history.GetProperty("totalCount").GetInt32().Should().Be(1);
        var grouped = await owner.GetFromJsonAsync<JsonElement>($"/api/predictions?agriculturalProfileId={profileId}");
        grouped.GetProperty("totalCount").GetInt32().Should().Be(0);
    }

    private static async Task<Guid> RegisterAsync(HttpClient client)
    {
        var response = await client.PostAsJsonAsync("/api/auth/register",
            new RegisterRequest("Profile Test", $"profiles_{Guid.NewGuid():N}@example.test", "Password123!"));
        response.EnsureSuccessStatusCode();
        var auth = (await response.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        return auth.User.Id;
    }

    private static async Task<Guid> CreateProfileAsync(HttpClient client)
    {
        var response = await client.PostAsJsonAsync(ProfilesUrl, new { name = "Vườn nhà" });
        response.EnsureSuccessStatusCode();
        var profile = await response.Content.ReadFromJsonAsync<JsonElement>();
        return profile.GetProperty("id").GetGuid();
    }

    private static MultipartFormDataContent CreatePredictionRequest(Guid? profileId)
    {
        var request = new MultipartFormDataContent();
        request.Add(new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 0x01]), "file", "leaf.jpg");
        if (profileId.HasValue) request.Add(new StringContent(profileId.Value.ToString()), "agriculturalProfileId");
        return request;
    }
}
