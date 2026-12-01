using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using AgriVision.ApiTests.Helpers;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.DTOs.Auth;
using AgriVision.Application.DTOs.Prediction;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Persistence;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AgriVision.ApiTests.Controllers;

public class StorageSecurityTests(AgriVisionFactory factory) : IClassFixture<AgriVisionFactory>
{
    [Trait("ApiCase", "existing.StorageSecurityTests.GuestBudget_RejectsSecondRequest_WithRetryAfter")]
    [Fact]
    public async Task GuestBudget_RejectsSecondRequest_WithRetryAfter()
    {
        using var app = factory.WithWebHostBuilder(builder => builder.UseSetting("TrafficLimits:PredictionRequestsPerMinute", "1"));
        using var client = app.CreateClient();
        using var first = Image();
        (await client.PostAsync("/api/predictions", first)).StatusCode.Should().Be(HttpStatusCode.OK);
        using var second = Image();
        var response = await client.PostAsync("/api/predictions", second);
        response.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        response.Headers.RetryAfter.Should().NotBeNull();
    }

    [Trait("ApiCase", "existing.StorageSecurityTests.ConcurrencyBudget_RejectsNinthInference_AndReleasesPermits")]
    [Fact]
    public async Task ConcurrencyBudget_RejectsNinthInference_AndReleasesPermits()
    {
        var predictor = new BlockingPredictor();
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IPlantDiseasePredictor>();
            services.AddSingleton<IPlantDiseasePredictor>(predictor);
        }));
        using var client = app.CreateClient();
        var forms = Enumerable.Range(0, 8).Select(_ => Image()).ToArray();
        var requests = forms.Select(form => client.PostAsync("/api/predictions", form)).ToArray();
        try
        {
            await predictor.Started.Task.WaitAsync(TimeSpan.FromSeconds(30));
            using var ninth = Image();
            (await client.PostAsync("/api/predictions", ninth)).StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
            using var authClient = app.CreateClient();
            (await authClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
                "Limiter isolation", $"limiter_{Guid.NewGuid():N}@example.test", "Password123!")))
                .StatusCode.Should().Be(HttpStatusCode.OK);
        }
        finally { predictor.Release.TrySetResult(); }
        foreach (var response in await Task.WhenAll(requests)) response.StatusCode.Should().Be(HttpStatusCode.OK);
        foreach (var form in forms) form.Dispose();
        using var next = Image();
        (await client.PostAsync("/api/predictions", next)).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Trait("ApiCase", "existing.StorageSecurityTests.Quota_RejectsSecondStoredImage_WithoutLeavingPendingUpload")]
    [Fact]
    public async Task Quota_RejectsSecondStoredImage_WithoutLeavingPendingUpload()
    {
        using var app = factory.WithWebHostBuilder(builder => builder.UseSetting("StorageLimits:MaxImagesPerUser", "1"));
        using var client = app.CreateClient();
        var auth = await Register(client);
        using var first = Image();
        (await client.PostAsync("/api/predictions", first)).StatusCode.Should().Be(HttpStatusCode.Created);
        using var second = Image();
        (await client.PostAsync("/api/predictions", second)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        await using var scope = app.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.PredictionImages.CountAsync(image => image.Prediction.UserId == auth.User.Id)).Should().Be(1);
        (await db.PendingImageUploads.CountAsync(item => item.UserId == auth.User.Id)).Should().Be(0);
    }

    [Trait("ApiCase", "existing.StorageSecurityTests.DownloadBudget_IsPerOwner_AndLogoutRevokesOnlyCurrentSession")]
    [Fact]
    public async Task DownloadBudget_IsPerOwner_AndLogoutRevokesOnlyCurrentSession()
    {
        var storage = new StorageDouble();
        using var app = factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("TrafficLimits:ImageRequestsPerMinute", "1");
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IImageStorage>();
                services.AddSingleton<IImageStorage>(storage);
            });
        });
        using var owner = app.CreateClient();
        using var secondSession = app.CreateClient();
        using var other = app.CreateClient();
        using var foreign = app.CreateClient();
        var account = await Register(owner);
        await Register(other);
        await Register(foreign);
        using var login = await secondSession.PostAsJsonAsync("/api/auth/login", new LoginRequest(account.User.Email, ApiTestClient.Password));
        login.StatusCode.Should().Be(HttpStatusCode.OK);
        var session = (await login.Content.ReadFromJsonAsync<AuthResponse>())!;
        session.Token.Should().NotBe(account.Token);
        secondSession.DefaultRequestHeaders.Authorization = new("Bearer", session.Token);
        using var firstFile = Image([1, 2, 3]);
        using var otherFile = Image([4, 5, 6]);
        using var firstPrediction = await owner.PostAsync("/api/predictions", firstFile);
        using var otherPrediction = await other.PostAsync("/api/predictions", otherFile);
        firstPrediction.StatusCode.Should().Be(HttpStatusCode.Created);
        otherPrediction.StatusCode.Should().Be(HttpStatusCode.Created);
        var firstImage = (await firstPrediction.Content.ReadFromJsonAsync<PredictionResultDto>())!.ImagePath;
        var otherImage = (await otherPrediction.Content.ReadFromJsonAsync<PredictionResultDto>())!.ImagePath;
        firstImage.Should().NotBe(otherImage);

        using var firstRead = await owner.GetAsync(firstImage);
        firstRead.StatusCode.Should().Be(HttpStatusCode.OK);
        (await firstRead.Content.ReadAsByteArrayAsync()).Should().Equal(1, 2, 3);
        storage.Reads.Should().Be(1);
        using var limited = await secondSession.GetAsync(firstImage);
        limited.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        limited.Headers.RetryAfter!.Delta.Should().BeGreaterThan(TimeSpan.Zero);
        storage.Reads.Should().Be(1);
        using var otherRead = await other.GetAsync(otherImage);
        otherRead.StatusCode.Should().Be(HttpStatusCode.OK);
        (await otherRead.Content.ReadAsByteArrayAsync()).Should().Equal(4, 5, 6);
        storage.Reads.Should().Be(2);
        using var foreignRead = await foreign.GetAsync(firstImage);
        foreignRead.StatusCode.Should().Be(HttpStatusCode.NotFound);
        storage.Reads.Should().Be(2);

        using var logout = await owner.PostAsync("/api/auth/logout", null);
        logout.StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var revoked = await owner.GetAsync("/api/auth/me");
        revoked.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        using var stillActive = await secondSession.GetAsync("/api/auth/me");
        stillActive.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ApiTestClient.Json(stillActive)).GetProperty("id").GetGuid().Should().Be(account.User.Id);
        using var otherMe = await other.GetAsync("/api/auth/me");
        otherMe.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    private static MultipartFormDataContent Image(byte[]? payload = null)
    {
        var form = new MultipartFormDataContent();
        var bytes = new ByteArrayContent(payload ?? [1, 2, 3]);
        bytes.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(bytes, "file", "leaf.png");
        return form;
    }

    private static async Task<AuthResponse> Register(HttpClient client)
    {
        var response = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest("Security fixture", $"security_{Guid.NewGuid():N}@example.test", "Password123!"));
        response.EnsureSuccessStatusCode();
        var auth = (await response.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        return auth;
    }

    private sealed class BlockingPredictor : IPlantDiseasePredictor
    {
        private int _started;
        public TaskCompletionSource Started { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public TaskCompletionSource Release { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public Task<AiPredictionResult> PredictAsync(Microsoft.AspNetCore.Http.IFormFile file, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public async Task<AiPredictionResult> PredictAsync(Stream stream, string name, CancellationToken cancellationToken = default)
        {
            if (Interlocked.Increment(ref _started) == 8) Started.TrySetResult();
            await Release.Task.WaitAsync(cancellationToken);
            return new(0, "Ca_chua___Chay_la_som", 0.94f, [new(0, "Ca_chua___Chay_la_som", 0.94f)]);
        }
    }


}
