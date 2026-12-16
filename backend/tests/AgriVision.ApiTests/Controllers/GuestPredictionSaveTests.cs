using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using AgriVision.ApiTests.Helpers;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.DTOs.Auth;
using AgriVision.Application.DTOs.Prediction;
using AgriVision.Infrastructure.Persistence;
using FluentAssertions;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AgriVision.ApiTests.Controllers;

public partial class GuestPredictionsControllerTests
{
    [Fact]
    [Trait("ApiCase", "predictions.guest.save_roundtrip")]
    public async Task GuestSave_RequiresLogin_PersistsOriginalSnapshot_AndIsIdempotent()
    {
        var predictor = new RecordingPredictor();
        using var application = _factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IPlantDiseasePredictor>();
            services.AddSingleton<IPlantDiseasePredictor>(predictor);
        }));
        using var client = application.CreateClient();
        using var upload = CreateImageRequest();
        using var predictionResponse = await client.PostAsync("/api/predictions", upload);
        predictionResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        var guest = (await predictionResponse.Content.ReadFromJsonAsync<PredictionResultDto>())!;
        guest.GuestToken.Should().HaveLength(64);
        guest.GuestExpiresAt.Should().BeAfter(DateTime.UtcNow);
        var request = new SaveGuestPredictionRequest(guest.GuestToken!);
        using var unauthorized = await client.PostAsJsonAsync("/api/predictions/guest/save", request);
        unauthorized.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        using (var preview = await client.SendAsync(GuestImageRequest(guest.GuestToken!)))
        {
            preview.StatusCode.Should().Be(HttpStatusCode.OK);
            preview.Headers.CacheControl!.NoStore.Should().BeTrue();
            preview.Content.Headers.ContentType!.MediaType.Should().Be("image/jpeg");
            (await preview.Content.ReadAsByteArrayAsync()).Should().Equal(0xFF, 0xD8, 0xFF, 0xE0, 0x01);
        }
        using var registration = await client.PostAsJsonAsync("/api/auth/register",
            new RegisterRequest("Guest save owner", $"guest_save_{Guid.NewGuid():N}@example.com", "Password123!"));
        registration.EnsureSuccessStatusCode();
        var session = (await registration.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.Token);
        using var savedResponse = await client.PostAsJsonAsync("/api/predictions/guest/save", request);
        savedResponse.StatusCode.Should().Be(HttpStatusCode.Created);
        var saved = (await savedResponse.Content.ReadFromJsonAsync<PredictionResultDto>())!;
        saved.Id.Should().Be(guest.Id);
        saved.CreatedAt.Should().Be(guest.CreatedAt);
        saved.PredictedPlantDisease.Should().BeEquivalentTo(guest.PredictedPlantDisease);
        saved.PredictionDetails.Should().BeEquivalentTo(guest.PredictionDetails);
        saved.GuestToken.Should().BeNull();
        saved.HasHistoricalSnapshot.Should().BeTrue();
        saved.Images.Should().ContainSingle();
        using var retry = await client.PostAsJsonAsync("/api/predictions/guest/save", request);
        retry.StatusCode.Should().Be(HttpStatusCode.Created);
        (await retry.Content.ReadFromJsonAsync<PredictionResultDto>())!.Id.Should().Be(guest.Id);
        using var history = await client.GetAsync(savedResponse.Headers.Location);
        history.StatusCode.Should().Be(HttpStatusCode.OK);
        using var image = await client.GetAsync(saved.Images.Single().ImagePath);
        image.StatusCode.Should().Be(HttpStatusCode.OK);
        using var oldPreview = await client.SendAsync(GuestImageRequest(guest.GuestToken!));
        oldPreview.StatusCode.Should().Be(HttpStatusCode.NotFound);
        predictor.Calls.Should().Be(1);
        await using var scope = application.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.Predictions.CountAsync(p => p.Id == guest.Id && p.UserId == session.User.Id)).Should().Be(1);
        (await db.PredictionImages.CountAsync(i => i.PredictionId == guest.Id)).Should().Be(1);
        using var otherRegistration = await client.PostAsJsonAsync("/api/auth/register",
            new RegisterRequest("Other owner", $"other_{Guid.NewGuid():N}@example.com", "Password123!"));
        otherRegistration.EnsureSuccessStatusCode();
        var other = (await otherRegistration.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", other.Token);
        using var stolen = await client.PostAsJsonAsync("/api/predictions/guest/save", request);
        stolen.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    [Trait("ApiCase", "predictions.guest.save_rate_limit")]
    public async Task GuestSave_EnforcesImageRateLimitWithoutPersistingRejectedPrediction()
    {
        var predictor = new RecordingPredictor();
        var storage = new StorageDouble();
        using var application = _factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("TrafficLimits:ImageRequestsPerMinute", "1");
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IPlantDiseasePredictor>();
                services.RemoveAll<IImageStorage>();
                services.AddSingleton<IPlantDiseasePredictor>(predictor);
                services.AddSingleton<IImageStorage>(storage);
            });
        });
        using var guest = application.CreateClient();
        var first = await CreateGuestPredictionAsync(guest);
        var second = await CreateGuestPredictionAsync(guest);
        second.Id.Should().NotBe(first.Id);
        second.GuestToken.Should().NotBe(first.GuestToken);

        using var owner = application.CreateClient();
        var account = await ApiTestClient.Register(owner);
        owner.DefaultRequestHeaders.Authorization = null;
        using var login = await owner.PostAsJsonAsync("/api/auth/login", new LoginRequest(account.User.Email, ApiTestClient.Password));
        login.StatusCode.Should().Be(HttpStatusCode.OK);
        var session = (await login.Content.ReadFromJsonAsync<AuthResponse>())!;
        session.User.Id.Should().Be(account.User.Id);
        owner.DefaultRequestHeaders.Authorization = new("Bearer", session.Token);

        using var savedResponse = await owner.PostAsJsonAsync("/api/predictions/guest/save", new SaveGuestPredictionRequest(first.GuestToken!));
        using var rejected = await owner.PostAsJsonAsync("/api/predictions/guest/save", new SaveGuestPredictionRequest(second.GuestToken!));

        savedResponse.StatusCode.Should().Be(HttpStatusCode.Created);
        savedResponse.Headers.Location!.AbsolutePath.Should().BeEquivalentTo($"/api/predictions/{first.Id}");
        var saved = (await savedResponse.Content.ReadFromJsonAsync<PredictionResultDto>())!;
        saved.Id.Should().Be(first.Id);
        saved.PredictionDetails.Should().BeEquivalentTo(first.PredictionDetails);
        saved.HasHistoricalSnapshot.Should().BeTrue();
        saved.GuestToken.Should().BeNull();
        var savedImage = saved.Images.Should().ContainSingle().Which;
        rejected.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        rejected.Headers.RetryAfter.Should().NotBeNull();
        rejected.Headers.RetryAfter!.Delta.Should().BeGreaterThan(TimeSpan.Zero);
        rejected.Headers.Location.Should().BeNull();
        (await ApiTestClient.Json(rejected)).GetProperty("message").GetString()
            .Should().Be("Too many requests. Please try again later.");

        using var read = await owner.GetAsync(savedResponse.Headers.Location);
        read.StatusCode.Should().Be(HttpStatusCode.OK);
        (await read.Content.ReadFromJsonAsync<PredictionResultDto>())!.Id.Should().Be(first.Id);
        predictor.Calls.Should().Be(2);
        storage.Uploads.Should().Be(1);
        storage.Objects.Values.Should().ContainSingle().Which.Should().Equal(0xFF, 0xD8, 0xFF, 0xE0, 0x01);
        await using var scope = application.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.Predictions.Where(p => p.UserId == account.User.Id).Select(p => p.Id).ToArrayAsync())
            .Should().Equal(first.Id);
        (await db.Predictions.AnyAsync(p => p.Id == second.Id)).Should().BeFalse();
        (await db.PredictionImages.Where(i => i.PredictionId == first.Id).Select(i => i.Id).ToArrayAsync())
            .Should().Equal(savedImage.Id);
        (await db.PredictionImages.AnyAsync(i => i.PredictionId == second.Id)).Should().BeFalse();
        (await db.PendingImageUploads.AnyAsync(i => i.UserId == account.User.Id)).Should().BeFalse();
    }

    private static async Task<PredictionResultDto> CreateGuestPredictionAsync(HttpClient guest)
    {
        using var image = CreateImageRequest();
        using var response = await guest.PostAsync("/api/predictions", image);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var prediction = (await response.Content.ReadFromJsonAsync<PredictionResultDto>())!;
        prediction.GuestToken.Should().HaveLength(64);
        prediction.Images.Should().BeEmpty();
        return prediction;
    }

    [Fact]
    [Trait("ApiCase", "predictions.guest.saved_delete_replay")]
    public async Task GuestSave_DeletedPredictionCannotBeResurrectedByReplay()
    {
        var predictor = new RecordingPredictor();
        var storage = new StorageDouble();
        using var app = CreateGuestApplication(predictor, storage);
        using var guest = app.CreateClient();
        var prediction = await CreateGuestPredictionAsync(guest);
        using var owner = app.CreateClient();
        var account = await ApiTestClient.Register(owner);
        var guestSave = new SaveGuestPredictionRequest(prediction.GuestToken!);

        using var created = await owner.PostAsJsonAsync("/api/predictions/guest/save", guestSave);
        created.StatusCode.Should().Be(HttpStatusCode.Created);
        var path = $"/api/predictions/{prediction.Id}";
        created.Headers.Location!.AbsolutePath.Should().BeEquivalentTo(path);
        var saved = (await created.Content.ReadFromJsonAsync<PredictionResultDto>())!;
        saved.Id.Should().Be(prediction.Id);
        var imageId = saved.Images.Should().ContainSingle().Which.Id;
        storage.Objects.Should().ContainSingle();

        using var deleted = await owner.DeleteAsync(created.Headers.Location);
        deleted.StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var replay = await owner.PostAsJsonAsync("/api/predictions/guest/save", guestSave);
        replay.StatusCode.Should().Be(HttpStatusCode.NotFound);
        predictor.Calls.Should().Be(1);
        storage.Uploads.Should().Be(1);
        storage.Objects.Should().ContainSingle();
        storage.DeleteRequests.Should().BeEmpty();
        (await ImageDeletionWorker.RunAsync(app.Services)).Should().Be(0);
        storage.Objects.Should().BeEmpty();

        await using var scope = app.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.Predictions.AnyAsync(item => item.Id == prediction.Id || item.UserId == account.User.Id)).Should().BeFalse();
        (await db.PredictionImages.AnyAsync(item => item.PredictionId == prediction.Id || item.Id == imageId)).Should().BeFalse();
        (await db.PendingImageUploads.AnyAsync(item => item.UserId == account.User.Id)).Should().BeFalse();
    }

    [Fact]
    [Trait("ApiCase", "predictions.guest.save_unknown_token")]
    public Task GuestSave_RejectsUnknownToken() =>
        AssertGuestSaveRejected("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", HttpStatusCode.NotFound);

    [Theory]
    [InlineData("")]
    [InlineData("short")]
    [Trait("ApiCase", "predictions.guest.save_invalid_token")]
    public Task GuestSave_RejectsMalformedToken(string token) =>
        AssertGuestSaveRejected(token, HttpStatusCode.BadRequest);

    private async Task AssertGuestSaveRejected(string token, HttpStatusCode expected)
    {
        using var client = _factory.CreateClient();
        using var registration = await client.PostAsJsonAsync("/api/auth/register",
            new RegisterRequest("Token validation", $"token_{Guid.NewGuid():N}@example.com", "Password123!"));
        registration.EnsureSuccessStatusCode();
        var session = (await registration.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.Token);
        var before = await ReadStoredIdsAsync();
        using var response = await client.PostAsJsonAsync("/api/predictions/guest/save", new SaveGuestPredictionRequest(token));
        response.StatusCode.Should().Be(expected);
        (await ReadStoredIdsAsync()).Should().BeEquivalentTo(before);
    }

    [Fact]
    [Trait("ApiCase", "predictions.guest.preview_missing")]
    public async Task GuestPreview_RejectsUnknownTokenWithoutAccessingStorage()
    {
        var storage = new RejectingStorage();
        using var app = CreateGuestApplication(new RecordingPredictor(), storage);
        using var client = app.CreateClient();
        using var response = await client.SendAsync(GuestImageRequest(new string('A', 64)));
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        response.Headers.CacheControl!.NoStore.Should().BeTrue();
        storage.Calls.Should().Be(0);
    }

    private static HttpRequestMessage GuestImageRequest(string token)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/predictions/guest/image");
        request.Headers.Add("X-Guest-Prediction", token);
        return request;
    }
}
