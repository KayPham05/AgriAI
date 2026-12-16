using AgriVision.Application.Common.Interfaces.Persistence;
using AgriVision.Application.Common;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.DTOs.Common;
using AgriVision.Application.DTOs.Disease;
using AgriVision.Application.DTOs.Plant;
using AgriVision.Application.DTOs.PlantDisease;
using AgriVision.Application.DTOs.Prediction;
using AgriVision.Application.Services.Interfaces;
using AgriVision.Domain.Entities;
using Microsoft.AspNetCore.Http;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace AgriVision.Application.Services.Implementations;

public class PredictionService : IPredictionService
{
    private readonly IPredictionRepository _predictionRepository;
    private readonly IPlantDiseaseRepository _plantDiseaseRepository;
    private readonly IImageStorage _imageStorage;
    private readonly IImageUploadJournal _uploadJournal;
    private readonly IPlantDiseasePredictor _diseasePredictor;
    private readonly IAgriculturalProfileRepository _profileRepository;
    private readonly IMedicineService _medicineService;
    private readonly ILogger<PredictionService> _logger;
    private readonly IGuestPredictionStore? _guestPredictions;

    private static readonly string[] AllowedExtensions = { ".jpg", ".jpeg", ".png", ".webp" };
    private static readonly JsonSerializerOptions SnapshotJsonOptions = new(JsonSerializerDefaults.Web);

    public PredictionService(
        IPredictionRepository predictionRepository,
        IPlantDiseaseRepository plantDiseaseRepository,
        IImageStorage imageStorage,
        IPlantDiseasePredictor diseasePredictor,
        IAgriculturalProfileRepository profileRepository,
        IMedicineService medicineService,
        IImageUploadJournal uploadJournal,
        ILogger<PredictionService>? logger = null,
        IGuestPredictionStore? guestPredictions = null)
    {
        _predictionRepository = predictionRepository;
        _plantDiseaseRepository = plantDiseaseRepository;
        _imageStorage = imageStorage;
        _uploadJournal = uploadJournal;
        _diseasePredictor = diseasePredictor;
        _profileRepository = profileRepository;
        _medicineService = medicineService;
        _logger = logger ?? NullLogger<PredictionService>.Instance;
        _guestPredictions = guestPredictions;
    }

    public async Task<PredictionResultDto> PredictAsync(IFormFile file, Guid? userId, Guid? agriculturalProfileId = null, CancellationToken cancellationToken = default)
    {
        if (agriculturalProfileId.HasValue)
        {
            if (!userId.HasValue)
                throw new UnauthorizedAccessException("Authentication is required to select an agricultural profile.");
            if (agriculturalProfileId.Value == Guid.Empty)
                throw new ArgumentException("Agricultural profile ID must not be empty.", nameof(agriculturalProfileId));
            var profile = await _profileRepository.GetByIdAsync(agriculturalProfileId.Value, cancellationToken);
            if (profile == null || profile.UserId != userId.Value)
                throw new KeyNotFoundException("Agricultural profile not found.");
        }

        if (file == null || file.Length == 0)
        {
            throw new ArgumentException("No image file uploaded.");
        }

        if (file.Length > 15 * 1024 * 1024) throw new ArgumentException("Image exceeds 15 MB.");

        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!AllowedExtensions.Contains(extension))
        {
            throw new ArgumentException($"Invalid file extension '{extension}'. Allowed extensions are: {string.Join(", ", AllowedExtensions)}");
        }

        byte[] imageBytes;
        await using (var requestStream = file.OpenReadStream())
        await using (var buffer = new MemoryStream())
        {
            await requestStream.CopyToAsync(buffer, cancellationToken);
            imageBytes = buffer.ToArray();
        }

        await using var predictionStream = new MemoryStream(imageBytes, writable: false);
        var aiResult = await _diseasePredictor.PredictAsync(predictionStream, file.FileName, cancellationToken);
        TomatoDiagnosisScope.EnsureAiContract(aiResult.ClassIndex, aiResult.ClassName);
        var topItems = aiResult.TopK?.ToArray() ?? throw new InvalidAiResponseException();
        if (topItems.Length == 0 || !float.IsFinite(aiResult.Confidence) || aiResult.Confidence is < 0 or > 1 ||
            topItems.Any(item => item is null || !float.IsFinite(item.Confidence) || item.Confidence is < 0 or > 1))
            throw new InvalidAiResponseException();
        foreach (var item in topItems)
            TomatoDiagnosisScope.EnsureAiContract(item.ClassIndex, item.ClassName);

        // 3. Find matching PlantDisease in database
        var primaryPlantDisease = await _plantDiseaseRepository.GetByClassIndexAsync(aiResult.ClassIndex, cancellationToken);
        if (primaryPlantDisease == null || primaryPlantDisease.Plant is null || primaryPlantDisease.Disease is null ||
            primaryPlantDisease.ClassIndex != aiResult.ClassIndex ||
            primaryPlantDisease.ClassName != aiResult.ClassName ||
            $"{primaryPlantDisease.Plant.Name}___{primaryPlantDisease.Disease.Name}" != aiResult.ClassName)
        {
            throw new InvalidAiResponseException("AI class index/name does not match the database catalog.");
        }

        // Never replace a disabled winning class with a lower-confidence class.
        if (!primaryPlantDisease.IsActive || !primaryPlantDisease.Plant.IsActive || !primaryPlantDisease.Disease.IsActive)
            throw new ArgumentException("Cây hoặc tình trạng được nhận diện hiện đã ngừng hoạt động. Chưa thể cung cấp kết quả dự đoán cho ảnh này.");

        // 4. Create Prediction domain entity
        var prediction = new Prediction
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            AgriculturalProfileId = agriculturalProfileId,
            PredictedPlantDiseaseId = primaryPlantDisease.Id,
            Confidence = aiResult.Confidence,
            CreatedAt = DateTime.UtcNow
        };

        // 5. Add prediction details (Top-K)
        int rank = 1;
        foreach (var topItem in topItems)
        {
            var pdItem = await _plantDiseaseRepository.GetByClassIndexAsync(topItem.ClassIndex, cancellationToken);
            if (pdItem == null || pdItem.Plant is null || pdItem.Disease is null ||
                pdItem.ClassIndex != topItem.ClassIndex || pdItem.ClassName != topItem.ClassName ||
                $"{pdItem.Plant.Name}___{pdItem.Disease.Name}" != topItem.ClassName)
                throw new InvalidAiResponseException("AI top-k class index/name does not match the database catalog.");

            if (!pdItem.IsActive || !pdItem.Plant.IsActive || !pdItem.Disease.IsActive) continue;

            prediction.PredictionDetails.Add(new PredictionDetail
            {
                Id = Guid.NewGuid(),
                PredictionId = prediction.Id,
                PlantDiseaseId = pdItem.Id,
                PlantDisease = pdItem,
                Probability = topItem.Confidence,
                Rank = rank++
            });
        }

        if (prediction.PredictionDetails.Count == 0)
            throw new InvalidAiResponseException("AI top-k has no active catalog entries.");

        // Resolve recommendations before upload so a catalog failure cannot leave an orphan image.
        var medicines = await _medicineService.RecommendAsync(primaryPlantDisease.Id, aiResult.Confidence, cancellationToken);

        var result = MapToResultDto(prediction, primaryPlantDisease) with
        {
            RecommendedMedicines = medicines,
            Medication = medicines.Count == 0 ? null : string.Join("\n\n", medicines.Select(m =>
                $"{m.ProductName} ({m.ActiveIngredient})\n{m.LabelDirections}\n{m.SafetyWarning}\nNguồn: {m.SourceUrl}\nNhãn: {m.LabelReference}"))
        };
        result = result with { PredictionDetails = result.PredictionDetails.ToArray() };
        if (!userId.HasValue)
            return _guestPredictions?.Store(result, imageBytes, $"guest{extension}") ?? result;

        return await PersistAsync(prediction, result, imageBytes, file.FileName, userId.Value, cancellationToken);
    }

    public async Task<ImageDownloadResult?> ReadGuestImageAsync(string guestToken, CancellationToken cancellationToken = default)
    {
        var entry = _guestPredictions?.Find(guestToken);
        if (entry == null) return null;
        await entry.Gate.WaitAsync(cancellationToken);
        try
        {
            if (entry.IsSaved || entry.ExpiresAt <= DateTime.UtcNow) return null;
            var contentType = Path.GetExtension(entry.FileName).ToLowerInvariant() switch
            {
                ".png" => "image/png", ".webp" => "image/webp", _ => "image/jpeg"
            };
            return new ImageDownloadResult(entry.Image, contentType);
        }
        finally { entry.Gate.Release(); }
    }

    public async Task<PredictionResultDto> SaveGuestAsync(string guestToken, Guid userId, CancellationToken cancellationToken = default)
    {
        var entry = _guestPredictions?.Find(guestToken)
            ?? throw new KeyNotFoundException("Kết quả tạm đã hết hạn hoặc máy chủ đã khởi động lại. Vui lòng kiểm tra lá lại.");
        await entry.Gate.WaitAsync(cancellationToken);
        try
        {
            if (entry.ExpiresAt <= DateTime.UtcNow || (entry.OwnerId.HasValue && entry.OwnerId != userId))
                throw new KeyNotFoundException("Không tìm thấy kết quả tạm cho tài khoản này.");
            var existing = await _predictionRepository.GetByIdAsync(entry.Result.Id, cancellationToken);
            if (existing != null)
            {
                if (existing.UserId != userId) throw new KeyNotFoundException("Không tìm thấy kết quả.");
                entry.OwnerId = userId;
                entry.IsSaved = true;
                return await ReadStoredResultAsync(existing, cancellationToken);
            }
            if (entry.IsSaved)
                throw new KeyNotFoundException("Kết quả đã được lưu trước đó và không còn trong lịch sử. Vui lòng kiểm tra lá lại.");

            TomatoDiagnosisScope.EnsureSupported(entry.Result.PredictedPlantDisease.ClassIndex, entry.Result.PredictedPlantDisease.ClassName);
            var details = entry.Result.PredictionDetails.ToArray();
            foreach (var detail in details)
            {
                TomatoDiagnosisScope.EnsureSupported(detail.ClassIndex, detail.ClassName);
                if (detail.PlantDisease != null)
                    TomatoDiagnosisScope.EnsureSupported(detail.PlantDisease.ClassIndex, detail.PlantDisease.ClassName);
            }
            if (details.Length == 0)
                throw new InvalidAiResponseException("Guest top-k is empty.");

            // Bind the first save attempt to its authenticated owner, including retries.
            entry.OwnerId = userId;
            var primary = await _plantDiseaseRepository.GetByIdAsync(entry.Result.PredictedPlantDisease.Id, cancellationToken);
            var prediction = new Prediction
            {
                Id = entry.Result.Id, UserId = userId, CreatedAt = entry.Result.CreatedAt,
                PredictedPlantDiseaseId = primary?.Id, Confidence = entry.Result.Confidence
            };
            var rank = 1;
            foreach (var detail in details)
            {
                var pair = detail.PlantDisease == null ? null
                    : await _plantDiseaseRepository.GetByIdAsync(detail.PlantDisease.Id, cancellationToken);
                prediction.PredictionDetails.Add(new PredictionDetail
                {
                    PredictionId = prediction.Id, PlantDiseaseId = pair?.Id,
                    Probability = detail.Confidence, Rank = rank++
                });
            }
            var saved = await PersistAsync(prediction, entry.Result, entry.Image, entry.FileName, userId, cancellationToken);
            entry.IsSaved = true;
            return saved;
        }
        finally { entry.Gate.Release(); }
    }

    private async Task<PredictionResultDto> PersistAsync(Prediction prediction, PredictionResultDto result,
        byte[] imageBytes, string fileName, Guid userId, CancellationToken cancellationToken)
    {
        var extension = Path.GetExtension(fileName).ToLowerInvariant();

        string? pendingKey = null;
        var persisted = false;
        var uploadAcknowledged = false;
        try
        {
            var uploadedAt = DateTime.UtcNow;
            var image = new PredictionImage
            {
                PredictionId = prediction.Id, Position = 0,
                Confidence = prediction.Confidence, UploadedAt = uploadedAt,
                ExpiresAt = uploadedAt.AddDays(30)
            };
            var context = new ImageStorageContext(userId, prediction.Id, image.Id);
            var key = ImageStorageKey.Create(context, extension);
            await _uploadJournal.ReserveAsync(context, key, cancellationToken);
            pendingKey = key;
            await using var storageStream = new MemoryStream(imageBytes, writable: false);
            var uploadResult = await _imageStorage.UploadImageAsync(storageStream, fileName, context, cancellationToken);
            uploadAcknowledged = true;
            pendingKey = uploadResult.PublicId;
            prediction.ImagePublicId = image.ImagePublicId = uploadResult.PublicId;
            image.ImagePath = $"/api/predictions/{prediction.Id}/images/{image.Id}";
            prediction.ImagePath = image.ImagePath;
            prediction.Images.Add(image);
            result = result with
            {
                ImagePath = prediction.ImagePath, ImagePublicId = prediction.ImagePublicId,
                Images = ProjectImages(prediction), HasHistoricalSnapshot = true,
                GuestToken = null, GuestExpiresAt = null
            };
            prediction.ResultSnapshotJson = JsonSerializer.Serialize(result, SnapshotJsonOptions);
            await _predictionRepository.AddAsync(prediction, cancellationToken);
            persisted = true;
            return result;
        }
        finally
        {
            if (pendingKey != null)
            {
                using var cleanup = new CancellationTokenSource(TimeSpan.FromSeconds(10));
                try
                {
                    if (!persisted) persisted = await _predictionRepository.GetByIdAsync(prediction.Id, cleanup.Token) != null;
                    var deleted = !persisted && await _imageStorage.DeleteImageAsync(pendingKey, cleanup.Token);
                    // An unacknowledged PUT may finish after DELETE; keep the intent for delayed reconciliation.
                    if (persisted || (deleted && uploadAcknowledged))
                        await _uploadJournal.CompleteAsync(pendingKey, cleanup.Token);
                    else _logger.LogWarning("Image cleanup remains pending for {Key}.", pendingKey);
                }
                catch (Exception error)
                {
                    _logger.LogError(error, "Image cleanup remains pending for {Key}.", pendingKey);
                }
            }
        }
    }

    public async Task<PredictionResultDto?> GetPredictionByIdAsync(Guid id, CancellationToken cancellationToken = default, Guid? userId = null)
    {
        var prediction = await _predictionRepository.GetByIdAsync(id, cancellationToken);
        if (prediction == null || !userId.HasValue || prediction.UserId != userId)
        {
            return null;
        }

        return await ReadStoredResultAsync(prediction, cancellationToken);
    }

    public async Task<PagedResult<PredictionHistoryDto>> GetPredictionHistoryAsync(Guid userId, int pageNumber = 1, int pageSize = 10, CancellationToken cancellationToken = default)
    {
        return await GetFilteredHistoryAsync(userId, new PredictionFilterParams(null, null, null, null, null, pageNumber, pageSize), cancellationToken);
    }

    public async Task<PagedResult<PredictionHistoryDto>> GetFilteredHistoryAsync(Guid userId, PredictionFilterParams filterParams, CancellationToken cancellationToken = default)
    {
        if (filterParams.PageNumber < 1 || filterParams.PageSize < 1)
        {
            throw new ArgumentException("Page number and page size must be positive.");
        }

        if (filterParams.PageNumber > 1_000_000 || filterParams.PageSize > 100)
        {
            throw new ArgumentException("Page number must not exceed 1000000 and page size must not exceed 100.");
        }

        if (filterParams.FromDate.HasValue && filterParams.ToDate.HasValue && filterParams.FromDate.Value > filterParams.ToDate.Value)
        {
            throw new ArgumentException("Từ ngày không được lớn hơn đến ngày.");
        }

        var (predictions, totalCount) = await _predictionRepository.GetFilteredByUserIdAsync(userId, filterParams, cancellationToken);

        var historyItems = predictions.Select(p =>
        {
            var stored = ReadStoredResult(p);
            return new PredictionHistoryDto(p.Id, stored.ImagePath,
                stored.PredictedPlantDisease.Plant.Name, stored.PredictedPlantDisease.Plant.VietnameseName ?? "Chưa xác định",
                stored.PredictedPlantDisease.Disease.Name, stored.PredictedPlantDisease.Disease.VietnameseName ?? "Chưa xác định",
                stored.Confidence, p.CreatedAt)
            { HasHistoricalSnapshot = stored.HasHistoricalSnapshot, Images = stored.Images, AgriculturalProfileId = p.AgriculturalProfileId };
        }).ToList();

        return new PagedResult<PredictionHistoryDto>(historyItems, filterParams.PageNumber, filterParams.PageSize, totalCount);
    }

    public async Task RemoveProfileAsync(Guid id, Guid userId, Guid profileId, CancellationToken cancellationToken = default)
    {
        if (!await _predictionRepository.RemoveProfileAsync(id, userId, profileId, cancellationToken))
            throw new KeyNotFoundException("Prediction or agricultural profile not found.");
    }

    public async Task AssignProfileAsync(Guid id, Guid userId, Guid profileId, CancellationToken cancellationToken = default)
    {
        if (profileId == Guid.Empty)
            throw new ArgumentException("Agricultural profile ID must not be empty.", nameof(profileId));
        if (!await _predictionRepository.AssignProfileAsync(id, userId, profileId, cancellationToken))
            throw new KeyNotFoundException("Prediction or agricultural profile not found.");
    }

    public async Task DeletePredictionAsync(Guid id, Guid userId, bool isAdmin = false, CancellationToken cancellationToken = default)
    {
        var prediction = await _predictionRepository.GetByIdAsync(id, cancellationToken);
        if (prediction == null)
        {
            throw new KeyNotFoundException($"Prediction with ID '{id}' not found.");
        }

        if (!isAdmin && prediction.UserId != userId)
        {
            throw new UnauthorizedAccessException("You are not authorized to delete this prediction history record.");
        }

        foreach (var image in prediction.Images.Where(image => image.DeletedAt == null))
        {
            if (!prediction.UserId.HasValue || !ImageStorageKey.Matches(image.ImagePublicId,
                new ImageStorageContext(prediction.UserId.Value, prediction.Id, image.Id)))
                throw new InvalidOperationException("Image storage key does not match its metadata.");
        }

        if (!string.IsNullOrEmpty(prediction.ImagePublicId) &&
            !prediction.Images.Any(image => image.ImagePublicId == prediction.ImagePublicId))
            throw new InvalidOperationException("Primary image storage key does not match its metadata.");

        await _predictionRepository.DeleteAsync(prediction, cancellationToken);
    }

    public async Task<ImageDownloadResult?> ReadImageAsync(Guid id, Guid imageId, Guid userId, CancellationToken cancellationToken = default)
    {
        var prediction = await _predictionRepository.GetByIdAsync(id, cancellationToken);
        if (prediction == null || prediction.UserId != userId) return null;
        var image = prediction.Images.SingleOrDefault(item => item.Id == imageId);
        if (image == null || image.DeletedAt.HasValue || image.ExpiresAt <= DateTime.UtcNow ||
            string.IsNullOrEmpty(image.ImagePublicId) || !ImageStorageKey.Matches(image.ImagePublicId, new ImageStorageContext(userId, id, imageId)))
            return null;
        return await _imageStorage.ReadImageAsync(image.ImagePublicId, cancellationToken);
    }

    private static PredictionResultDto MapToResultDto(Prediction prediction, PlantDisease primaryPlantDisease)
    {
        var plantDto = primaryPlantDisease.Plant != null
            ? new PlantDto(primaryPlantDisease.Plant.Id, primaryPlantDisease.Plant.Name, primaryPlantDisease.Plant.VietnameseName, primaryPlantDisease.Plant.ScientificName, primaryPlantDisease.Plant.Description, primaryPlantDisease.Plant.IsActive, primaryPlantDisease.Plant.CreatedAt, primaryPlantDisease.Plant.Category)
            : new PlantDto(Guid.Empty, "Unknown", "Chưa xác định", null, null, true, DateTime.UtcNow);

        var disease = primaryPlantDisease.Disease;
        var visible = primaryPlantDisease.IsActive && primaryPlantDisease.Plant?.IsActive == true && disease?.IsActive == true;
        const string pending = "Thông tin đang được cập nhật";
        var diseaseDto = disease != null
            ? new DiseaseDto(disease.Id, disease.Name, disease.VietnameseName,
                visible ? disease.Description ?? pending : pending,
                visible ? disease.Symptoms ?? pending : pending,
                visible ? disease.Treatment ?? pending : pending,
                visible ? disease.Prevention ?? pending : pending, disease.IsActive, disease.CreatedAt)
                { IsContentApproved = disease.IsContentApproved, ConditionType = disease.ConditionType }
            : new DiseaseDto(Guid.Empty, "Unknown", "Chưa xác định", null, null, null, null, true, DateTime.UtcNow);

        var primaryPlantDiseaseDto = new PlantDiseaseDto(
            primaryPlantDisease.Id,
            primaryPlantDisease.PlantId,
            primaryPlantDisease.DiseaseId,
            primaryPlantDisease.ClassName,
            primaryPlantDisease.ClassIndex,
            primaryPlantDisease.IsActive,
            plantDto,
            diseaseDto
        );

        var details = prediction.PredictionDetails.OrderBy(d => d.Rank).Select(d =>
        {
            var pd = d.PlantDisease ?? primaryPlantDisease;
            var detailVisible = pd.IsActive && pd.Plant?.IsActive == true && pd.Disease?.IsActive == true;
            var pdPlant = pd.Plant != null ? new PlantDto(pd.Plant.Id, pd.Plant.Name, pd.Plant.VietnameseName, pd.Plant.ScientificName, pd.Plant.Description, pd.Plant.IsActive, pd.Plant.CreatedAt, pd.Plant.Category) : plantDto;
            var pdDisease = pd.Disease != null ? new DiseaseDto(pd.Disease.Id, pd.Disease.Name, pd.Disease.VietnameseName,
                detailVisible ? pd.Disease.Description ?? pending : pending,
                detailVisible ? pd.Disease.Symptoms ?? pending : pending,
                detailVisible ? pd.Disease.Treatment ?? pending : pending,
                detailVisible ? pd.Disease.Prevention ?? pending : pending,
                pd.Disease.IsActive, pd.Disease.CreatedAt)
                { IsContentApproved = pd.Disease.IsContentApproved, ConditionType = pd.Disease.ConditionType } : diseaseDto;

            var pdDto = new PlantDiseaseDto(pd.Id, pd.PlantId, pd.DiseaseId, pd.ClassName, pd.ClassIndex, pd.IsActive, pdPlant, pdDisease);
            return new PredictionDetailDto(pd.ClassIndex ?? throw new InvalidOperationException("Prediction has no AI mapping."), pd.ClassName!, d.Probability, pdDto);
        });

        return new PredictionResultDto(
            prediction.Id,
            prediction.ImagePath,
            prediction.ImagePublicId,
            primaryPlantDiseaseDto,
            prediction.Confidence,
            details,
            prediction.CreatedAt
        )
        {
            AgriculturalProfileId = prediction.AgriculturalProfileId,
            Images = ProjectImages(prediction),
            Warning = prediction.Confidence <= 0.8f ? "Độ tin cậy thấp; cần kiểm tra lại kết quả." : null,
            InformationPending = !visible,
            // Medication is populated only from verified medicine uses when predicting.
            Medication = null
        };
    }

    private static IReadOnlyList<PredictionImageDto> ProjectImages(Prediction prediction) =>
        prediction.Images.OrderBy(image => image.Position).Select(image =>
        {
            var expired = image.DeletedAt.HasValue || image.ExpiresAt <= DateTime.UtcNow;
            var readable = !expired && prediction.UserId.HasValue && ImageStorageKey.Matches(image.ImagePublicId, new ImageStorageContext(prediction.UserId.Value, prediction.Id, image.Id));
            return new PredictionImageDto(image.Id, readable ? $"/api/predictions/{prediction.Id}/images/{image.Id}" : null,
                image.Confidence, image.ExpiresAt, expired);
        }).ToList();

    public static void PreserveBeforeCatalogDeletion(Prediction prediction)
    {
        if (prediction.ResultSnapshotJson != null) return;
        var snapshot = JsonSerializer.SerializeToNode(MapToResultDto(prediction, prediction.PredictedPlantDisease), SnapshotJsonOptions)!;
        // Preserve legacy content without claiming it was captured at prediction time.
        snapshot["capturedBeforeCatalogDeletion"] = true;
        prediction.ResultSnapshotJson = snapshot.ToJsonString();
    }

    private async Task<PredictionResultDto> ReadStoredResultAsync(Prediction prediction, CancellationToken cancellationToken)
    {
        var result = ReadStoredResult(prediction);
        if (result.RecommendedMedicines.Count == 0 ||
            !result.RecommendedMedicines.Any(m => string.IsNullOrWhiteSpace(m.ImageUrl)))
        {
            return result;
        }

        var missingIds = result.RecommendedMedicines
            .Where(m => string.IsNullOrWhiteSpace(m.ImageUrl))
            .Select(m => m.MedicineId)
            .Distinct()
            .ToArray();
        var resolved = await _medicineService.ResolveImageUrlsAsync(missingIds, cancellationToken);
        if (resolved == null || resolved.Count == 0) return result;

        var updated = result.RecommendedMedicines
            .Select(m => string.IsNullOrWhiteSpace(m.ImageUrl) &&
                resolved.TryGetValue(m.MedicineId, out var url) &&
                !string.IsNullOrWhiteSpace(url)
                ? m with { ImageUrl = url }
                : m)
            .ToList();
        return result with { RecommendedMedicines = updated };
    }

    private static PredictionResultDto ReadStoredResult(Prediction prediction)
    {
        var result = prediction.ResultSnapshotJson == null
            ? MapToResultDto(prediction, prediction.PredictedPlantDisease)
            : JsonSerializer.Deserialize<PredictionResultDto>(prediction.ResultSnapshotJson, SnapshotJsonOptions)
                ?? throw new InvalidOperationException("The stored prediction snapshot is invalid.");
        var images = ProjectImages(prediction);
        var expired = images.Count > 0 ? images[0].IsExpired : prediction.CreatedAt.AddDays(30) <= DateTime.UtcNow;
        return result with
        {
            // Grouping is live metadata; deletion must not restore a stale link from the immutable snapshot.
            AgriculturalProfileId = prediction.AgriculturalProfileId,
            Images = images,
            ImagePath = images.FirstOrDefault()?.ImagePath ?? string.Empty,
            ImagePublicId = expired || images.FirstOrDefault()?.ImagePath == null ? null : prediction.ImagePublicId,
            HasHistoricalSnapshot = prediction.ResultSnapshotJson != null &&
                !System.Text.Json.Nodes.JsonNode.Parse(prediction.ResultSnapshotJson)!.AsObject().ContainsKey("capturedBeforeCatalogDeletion")
        };
    }
}
