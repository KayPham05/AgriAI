using System.Net;
using System.Net.Http.Headers;
using AgriVision.ApiTests.Helpers;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Infrastructure.Persistence;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AgriVision.ApiTests.Controllers;

public class ErrorContractTests(AgriVisionFactory factory) : IClassFixture<AgriVisionFactory>
{
    [Fact]
    [Trait("ApiCase", "predictions.unexpected_error_redaction")]
    public async Task UnexpectedFailure_ReturnsServerErrorWithoutInternalMessage()
    {
        var predictor = new PredictDouble { Run = _ => throw new Exception("synthetic-sensitive-connection-secret") };
        var storage = new StorageDouble();
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IPlantDiseasePredictor>();
            services.AddSingleton<IPlantDiseasePredictor>(predictor);
            services.RemoveAll<IImageStorage>();
            services.AddSingleton<IImageStorage>(storage);
        }));
        using var client = app.CreateClient();
        using var form = new MultipartFormDataContent();
        var content = new ByteArrayContent([1, 2, 3]); content.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(content, "file", "leaf.png");
        using var response = await client.PostAsync("/api/predictions", form);
        response.StatusCode.Should().Be(HttpStatusCode.InternalServerError);
        response.Headers.Location.Should().BeNull();
        response.Content.Headers.ContentType!.MediaType.Should().Be("application/json");
        var body = await ApiTestClient.Json(response);
        body.GetProperty("statusCode").GetInt32().Should().Be(500);
        body.GetProperty("message").GetString().Should().Be("An unexpected error occurred. Please try again later.");
        body.GetRawText().Should().NotContain("synthetic-sensitive-connection-secret");
        predictor.Calls.Should().Be(1);
        storage.Uploads.Should().Be(0);
        await using var scope = app.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.Predictions.AnyAsync()).Should().BeFalse();
        (await db.PredictionImages.AnyAsync()).Should().BeFalse();
    }
}
