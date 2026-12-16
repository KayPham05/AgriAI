using System.Net;
using System.Text;
using AgriVision.Application.Common;
using AgriVision.Infrastructure.Services;
using FluentAssertions;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace AgriVision.UnitTests.Services;

public class FastApiPlantDiseasePredictorTests
{
    [Theory]
    [InlineData("{\"error\":{\"code\":\"UNSUPPORTED_SPECIES\",\"message\":\"private AI detail\"}}", 422)]
    [InlineData("{\"error\":{\"code\":\"VALIDATION_ERROR\"}}", 502)]
    [InlineData("not-json", 502)]
    public async Task RejectedImage_UsesStablePublicEnvelope(string body, int expectedStatus)
    {
        var predictor = CreatePredictor((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.UnprocessableEntity)
        { Content = new StringContent(body, Encoding.UTF8, "application/json") }));
        var context = new Microsoft.AspNetCore.Http.DefaultHttpContext();
        context.Response.Body = new MemoryStream();
        var middleware = new AgriVision.API.Middleware.GlobalExceptionMiddleware(
            async _ => await predictor.PredictAsync(new MemoryStream([1]), "leaf.jpg"),
            NullLogger<AgriVision.API.Middleware.GlobalExceptionMiddleware>.Instance);
        await middleware.InvokeAsync(context);
        context.Response.StatusCode.Should().Be(expectedStatus);
        context.Response.Body.Position = 0;
        using var json = await System.Text.Json.JsonDocument.ParseAsync(context.Response.Body);
        if (expectedStatus == 422)
            json.RootElement.GetProperty("code").GetString().Should().Be("UNSUPPORTED_SPECIES");
        json.RootElement.GetProperty("message").GetString().Should().NotContain("private AI detail");
    }

    [Theory]
    [InlineData(HttpStatusCode.BadRequest, "INVALID_IMAGE", 400)]
    [InlineData(HttpStatusCode.RequestEntityTooLarge, "IMAGE_TOO_LARGE", 400)]
    [InlineData(HttpStatusCode.UnsupportedMediaType, "UNSUPPORTED_IMAGE", 400)]
    [InlineData(HttpStatusCode.BadRequest, "SOMETHING_ELSE", 502)]
    [InlineData(HttpStatusCode.NotFound, "INVALID_IMAGE", 502)]
    public async Task RejectedUpload_IsUserErrorOnlyForKnownImageCodes(HttpStatusCode aiStatus, string code, int expectedStatus)
    {
        var body = $"{{\"error\":{{\"code\":\"{code}\",\"message\":\"private AI detail\"}}}}";
        var predictor = CreatePredictor((_, _) => Task.FromResult(new HttpResponseMessage(aiStatus)
        { Content = new StringContent(body, Encoding.UTF8, "application/json") }));
        var context = new Microsoft.AspNetCore.Http.DefaultHttpContext();
        context.Response.Body = new MemoryStream();
        var middleware = new AgriVision.API.Middleware.GlobalExceptionMiddleware(
            async _ => await predictor.PredictAsync(new MemoryStream([1]), "leaf.jpg"),
            NullLogger<AgriVision.API.Middleware.GlobalExceptionMiddleware>.Instance);
        await middleware.InvokeAsync(context);
        context.Response.StatusCode.Should().Be(expectedStatus);
        context.Response.Body.Position = 0;
        using var json = await System.Text.Json.JsonDocument.ParseAsync(context.Response.Body);
        json.RootElement.GetProperty("message").GetString().Should().NotContain("private AI detail");
    }

    [Fact]
    public async Task PredictAsync_ShouldReturnServiceUnavailable_WhenAiTimesOut()
    {
        var predictor = CreatePredictor((_, _) => throw new TaskCanceledException("Request timed out"));

        var act = () => predictor.PredictAsync(new MemoryStream([1, 2, 3]), "leaf.jpg");

        var error = await act.Should().ThrowAsync<AiServiceException>();
        error.Which.StatusCode.Should().Be(HttpStatusCode.ServiceUnavailable);
        error.Which.Message.Should().Contain("timed out");
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError)]
    [InlineData(HttpStatusCode.ServiceUnavailable)]
    public async Task PredictAsync_ShouldReturnServiceUnavailable_WhenAiReturnsHttpError(HttpStatusCode status)
    {
        var predictor = CreatePredictor((_, _) => Task.FromResult(new HttpResponseMessage(status)));

        var act = () => predictor.PredictAsync(new MemoryStream([1, 2, 3]), "leaf.jpg");

        var error = await act.Should().ThrowAsync<AiServiceException>();
        error.Which.StatusCode.Should().Be(HttpStatusCode.ServiceUnavailable);
        error.Which.Message.Should().Contain("unavailable");
    }

    [Theory]
    [InlineData("not-json")]
    [InlineData("{}")]
    [InlineData("{\"class_index\":1,\"class_name\":\"Tomato___Early_blight\",\"confidence\":1.5,\"top_k\":[]}")]
    public async Task PredictAsync_ShouldRejectInvalidAiResponse(string body)
    {
        var predictor = CreatePredictor((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json")
        }));

        var act = () => predictor.PredictAsync(new MemoryStream([1, 2, 3]), "leaf.jpg");

        var error = await act.Should().ThrowAsync<InvalidAiResponseException>();
        error.Which.Message.Should().Contain("invalid response");
    }

    [Fact]
    public async Task PredictAsync_ShouldReturnAiResult_WhenResponseIsValid()
    {
        const string body = """
            {"class_index":1,"class_name":"Tomato___Early_blight","confidence":0.94,
             "top_k":[{"class_index":1,"class_name":"Tomato___Early_blight","confidence":0.94}]}
            """;
        var predictor = CreatePredictor((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json")
        }));

        var result = await predictor.PredictAsync(new MemoryStream([1, 2, 3]), "leaf.jpg");

        result.ClassIndex.Should().Be(1);
        result.ClassName.Should().Be("Tomato___Early_blight");
        result.Confidence.Should().BeApproximately(0.94f, 0.0001f);
        result.TopK.Should().ContainSingle(item => item.ClassIndex == 1);
    }

    private static FastApiPlantDiseasePredictor CreatePredictor(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond)
    {
        var client = new HttpClient(new StubHandler(respond));
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["AiService:BaseUrl"] = "http://ai.test"
        }).Build();
        return new FastApiPlantDiseasePredictor(client, configuration, NullLogger<FastApiPlantDiseasePredictor>.Instance);
    }

    private sealed class StubHandler(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            respond(request, cancellationToken);
    }
}
