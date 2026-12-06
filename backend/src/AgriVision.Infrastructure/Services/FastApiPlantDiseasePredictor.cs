using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.Common;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace AgriVision.Infrastructure.Services;

public class FastApiPlantDiseasePredictor : IPlantDiseasePredictor
{
    private readonly HttpClient _httpClient;
    private readonly ILogger<FastApiPlantDiseasePredictor> _logger;

    public FastApiPlantDiseasePredictor(
        HttpClient httpClient,
        IConfiguration configuration,
        ILogger<FastApiPlantDiseasePredictor> logger)
    {
        _httpClient = httpClient;
        _logger = logger;

        var baseUrl = configuration["AiService:BaseUrl"] ?? "http://localhost:8000";
        _httpClient.BaseAddress = new Uri(baseUrl);
    }

    public async Task<AiPredictionResult> PredictAsync(IFormFile file, CancellationToken cancellationToken = default)
    {
        using var stream = file.OpenReadStream();
        return await PredictAsync(stream, file.FileName, cancellationToken);
    }

    public async Task<AiPredictionResult> PredictAsync(Stream imageStream, string fileName, CancellationToken cancellationToken = default)
    {
        using var content = new MultipartFormDataContent();
        content.Add(new StreamContent(imageStream), "file", fileName);

        try
        {
            using var response = await _httpClient.PostAsync("/predict", content, cancellationToken);
            if ((int)response.StatusCode >= 500)
            {
                _logger.LogError("FastAPI AI service returned {StatusCode} at {BaseUrl}.", (int)response.StatusCode, _httpClient.BaseAddress);
                throw new AiServiceException("AI service is unavailable. Please try again later.", HttpStatusCode.ServiceUnavailable);
            }
            if (!response.IsSuccessStatusCode)
            {
                var errorCode = await ReadErrorCodeAsync(response, cancellationToken);
                if (response.StatusCode == HttpStatusCode.UnprocessableEntity && errorCode == UnsupportedSpeciesException.Code)
                    throw new UnsupportedSpeciesException();
                if (IsRejectedUpload(response.StatusCode, errorCode))
                    throw new ArgumentException("Ảnh tải lên không hợp lệ hoặc không đọc được. Vui lòng chọn ảnh JPEG, PNG hoặc WEBP khác.");
                throw new InvalidAiResponseException();
            }
            var apiResult = await response.Content.ReadFromJsonAsync<FastApiPredictionResponse>(cancellationToken: cancellationToken);

            if (apiResult?.ClassIndex is not >= 0 || string.IsNullOrWhiteSpace(apiResult.ClassName)
                || apiResult.Confidence is not float confidence || !float.IsFinite(confidence)
                || confidence is < 0 or > 1 || apiResult.TopK is not { Count: > 0 }
                || apiResult.TopK.Any(item => item is null || item.ClassIndex is not >= 0
                    || string.IsNullOrWhiteSpace(item.ClassName)
                    || item.Confidence is not float score || !float.IsFinite(score)
                    || score is < 0 or > 1))
            {
                throw new InvalidAiResponseException();
            }

            return new AiPredictionResult(
                apiResult.ClassIndex.Value,
                apiResult.ClassName,
                confidence,
                apiResult.TopK.Select(item => new AiPredictionTopKItem(item.ClassIndex!.Value, item.ClassName!, item.Confidence!.Value))
            );
        }
        catch (JsonException ex)
        {
            throw new InvalidAiResponseException(innerException: ex);
        }
        catch (NotSupportedException ex)
        {
            throw new InvalidAiResponseException(innerException: ex);
        }
        catch (OperationCanceledException ex) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogError(ex, "FastAPI AI service timed out at {BaseUrl}.", _httpClient.BaseAddress);
            throw new AiServiceException("AI service timed out. Please try again later.", HttpStatusCode.ServiceUnavailable, ex);
        }
        catch (HttpRequestException ex)
        {
            _logger.LogError(ex, "FastAPI AI service request failed at {BaseUrl}.", _httpClient.BaseAddress);
            throw new AiServiceException("AI service is unavailable. Please try again later.", HttpStatusCode.ServiceUnavailable, ex);
        }
    }

    // FastAPI rejects image content the backend cannot inspect (corrupt, mislabeled or oversized pixels).
    private static bool IsRejectedUpload(HttpStatusCode statusCode, string? errorCode) => (statusCode, errorCode) switch
    {
        (HttpStatusCode.BadRequest, "INVALID_IMAGE") => true,
        (HttpStatusCode.RequestEntityTooLarge, "IMAGE_TOO_LARGE") => true,
        (HttpStatusCode.UnsupportedMediaType, "UNSUPPORTED_IMAGE") => true,
        _ => false
    };

    private static async Task<string?> ReadErrorCodeAsync(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        using var error = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(cancellationToken), cancellationToken: cancellationToken);
        return error.RootElement.ValueKind == JsonValueKind.Object &&
            error.RootElement.TryGetProperty("error", out var detail) && detail.ValueKind == JsonValueKind.Object &&
            detail.TryGetProperty("code", out var code) && code.ValueKind == JsonValueKind.String
                ? code.GetString()
                : null;
    }

    private class FastApiPredictionResponse
    {
        [JsonPropertyName("class_index")]
        public int? ClassIndex { get; set; }

        [JsonPropertyName("class_name")]
        public string? ClassName { get; set; }

        [JsonPropertyName("confidence")]
        public float? Confidence { get; set; }

        [JsonPropertyName("top_k")]
        public List<FastApiTopKResponse>? TopK { get; set; }
    }

    private class FastApiTopKResponse
    {
        [JsonPropertyName("class_index")]
        public int? ClassIndex { get; set; }

        [JsonPropertyName("class_name")]
        public string? ClassName { get; set; }

        [JsonPropertyName("confidence")]
        public float? Confidence { get; set; }
    }
}
