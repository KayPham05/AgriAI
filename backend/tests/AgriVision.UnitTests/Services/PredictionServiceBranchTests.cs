using System.Text.Json;
using AgriVision.Application.Common;
using AgriVision.Application.Common.Interfaces.Persistence;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.DTOs.Disease;
using AgriVision.Application.DTOs.Plant;
using AgriVision.Application.DTOs.PlantDisease;
using AgriVision.Application.DTOs.Prediction;
using AgriVision.Application.Services.Interfaces;
using AgriVision.Application.Services.Implementations;
using AgriVision.Domain.Entities;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Moq;

namespace AgriVision.UnitTests.Services;

public class PredictionServiceBranchTests
{
    private readonly Mock<IPredictionRepository> _predictions = new();
    private readonly Mock<IPlantDiseaseRepository> _plantDiseases = new();
    private readonly Mock<IImageStorage> _storage = new();
    private readonly Mock<IPlantDiseasePredictor> _predictor = new();
    private readonly Mock<IAgriculturalProfileRepository> _profiles = new();
    private readonly Mock<IMedicineService> _medicines = new();
    private readonly Mock<IImageUploadJournal> _journal = new();

    private PredictionService CreateSut(IGuestPredictionStore? guestStore = null) =>
        new(_predictions.Object, _plantDiseases.Object, _storage.Object, _predictor.Object,
            _profiles.Object, _medicines.Object, _journal.Object, null, guestStore);

    private static IFormFile CreateFile(string name = "leaf.jpg") =>
        new FormFile(new MemoryStream([0xFF, 0xD8, 0xFF, 0xD9]), 0, 4, "file", name)
        {
            Headers = new HeaderDictionary(),
            ContentType = "image/jpeg"
        };

    private static PlantDisease CreateValidPair(int index = 0, string plantName = "Ca_chua", string diseaseName = "Chay_la_som",
        bool pairActive = true, bool plantActive = true, bool diseaseActive = true)
    {
        var plant = new Plant { Id = Guid.NewGuid(), Name = plantName, VietnameseName = "Cà chua", IsActive = plantActive };
        var disease = new Disease
        {
            Id = Guid.NewGuid(),
            Name = diseaseName,
            VietnameseName = "Cháy lá sớm",
            Description = "Mô tả",
            Symptoms = "Triệu chứng",
            Treatment = "Điều trị",
            Prevention = "Phòng ngừa",
            IsActive = diseaseActive
        };
        return new PlantDisease
        {
            Id = Guid.NewGuid(),
            PlantId = plant.Id,
            DiseaseId = disease.Id,
            Plant = plant,
            Disease = disease,
            ClassIndex = index,
            ClassName = $"{plantName}___{diseaseName}",
            IsActive = pairActive
        };
    }

    private static PredictionResultDto SampleDto(Guid id, bool includeDetails = true, bool includeDetailPlantDisease = true)
    {
        var plantId = Guid.NewGuid();
        var diseaseId = Guid.NewGuid();
        var pdId = Guid.NewGuid();
        var pd = new PlantDiseaseDto(pdId, plantId, diseaseId, "Ca_chua___Chay_la_som", 0, true,
            new PlantDto(plantId, "Ca_chua", "Cà chua", null, null, true, DateTime.UtcNow),
            new DiseaseDto(diseaseId, "Chay_la_som", "Cháy lá sớm", null, null, null, null, true, DateTime.UtcNow));
        var details = includeDetails
            ? new[] { new PredictionDetailDto(0, "Ca_chua___Chay_la_som", 0.9, includeDetailPlantDisease ? pd : null) }
            : Array.Empty<PredictionDetailDto>();
        return new PredictionResultDto(id, string.Empty, null, pd, 0.9, details, DateTime.UtcNow);
    }

    [Fact]
    public async Task PredictAsync_InvalidAiConfidenceOrTopK_ThrowsInvalidAiResponse()
    {
        var invalidResults = new[]
        {
            new AiPredictionResult(0, "Ca_chua___Chay_la_som", 0.9f, null!),
            new AiPredictionResult(0, "Ca_chua___Chay_la_som", 0.9f, []),
            new AiPredictionResult(0, "Ca_chua___Chay_la_som", float.NaN, [new AiPredictionTopKItem(0, "Ca_chua___Chay_la_som", 0.9f)]),
            new AiPredictionResult(0, "Ca_chua___Chay_la_som", -0.1f, [new AiPredictionTopKItem(0, "Ca_chua___Chay_la_som", 0.9f)]),
            new AiPredictionResult(0, "Ca_chua___Chay_la_som", 1.2f, [new AiPredictionTopKItem(0, "Ca_chua___Chay_la_som", 0.9f)]),
            new AiPredictionResult(0, "Ca_chua___Chay_la_som", 0.9f, [null!]),
            new AiPredictionResult(0, "Ca_chua___Chay_la_som", 0.9f, [new AiPredictionTopKItem(0, "Ca_chua___Chay_la_som", float.PositiveInfinity)]),
            new AiPredictionResult(0, "Ca_chua___Chay_la_som", 0.9f, [new AiPredictionTopKItem(0, "Ca_chua___Chay_la_som", -0.01f)]),
            new AiPredictionResult(0, "Ca_chua___Chay_la_som", 0.9f, [new AiPredictionTopKItem(0, "Ca_chua___Chay_la_som", 1.5f)])
        };

        var sut = CreateSut();
        foreach (var bad in invalidResults)
        {
            _predictor.Setup(p => p.PredictAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(bad);

            await Assert.ThrowsAsync<InvalidAiResponseException>(() => sut.PredictAsync(CreateFile(), null));
        }
    }

    [Fact]
    public async Task PredictAsync_PrimaryOrTopKCatalogMismatch_ThrowsInvalidAiResponse()
    {
        var aiResult = new AiPredictionResult(0, "Ca_chua___Chay_la_som", 0.9f,
            [new AiPredictionTopKItem(0, "Ca_chua___Chay_la_som", 0.9f)]);
        _predictor.Setup(p => p.PredictAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(aiResult);

        var mismatchedPrimaryCases = new PlantDisease?[]
        {
            null,
            new PlantDisease { Id = Guid.NewGuid(), ClassIndex = 0, ClassName = "Ca_chua___Chay_la_som", Plant = null!, Disease = new Disease() },
            new PlantDisease { Id = Guid.NewGuid(), ClassIndex = 0, ClassName = "Ca_chua___Chay_la_som", Plant = new Plant(), Disease = null! },
            CreateValidPair(index: 2, diseaseName: "Chay_la_som"),
            new PlantDisease
            {
                Id = Guid.NewGuid(), ClassIndex = 0, ClassName = "Ca_chua___Other",
                Plant = new Plant { Name = "Ca_chua", IsActive = true },
                Disease = new Disease { Name = "Chay_la_som", IsActive = true }, IsActive = true
            },
            new PlantDisease
            {
                Id = Guid.NewGuid(), ClassIndex = 0, ClassName = "Ca_chua___Chay_la_som",
                Plant = new Plant { Name = "Ca_chua", IsActive = true },
                Disease = new Disease { Name = "Different", IsActive = true }, IsActive = true
            }
        };

        var sut = CreateSut();
        foreach (var candidate in mismatchedPrimaryCases)
        {
            _plantDiseases.Setup(r => r.GetByClassIndexAsync(0, It.IsAny<CancellationToken>()))
                .ReturnsAsync(candidate);
            await Assert.ThrowsAsync<InvalidAiResponseException>(() => sut.PredictAsync(CreateFile(), null));
        }

        // Valid primary, mismatched secondary in TopK
        var validPrimary = CreateValidPair(index: 0, diseaseName: "Chay_la_som");
        var aiWithSecond = new AiPredictionResult(0, "Ca_chua___Chay_la_som", 0.9f,
            [new AiPredictionTopKItem(0, "Ca_chua___Chay_la_som", 0.9f), new AiPredictionTopKItem(4, "Ca_chua___Khoe_manh", 0.05f)]);
        _predictor.Setup(p => p.PredictAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(aiWithSecond);
        _plantDiseases.Setup(r => r.GetByClassIndexAsync(0, It.IsAny<CancellationToken>())).ReturnsAsync(validPrimary);

        foreach (var badSecond in new PlantDisease?[]
        {
            null,
            new PlantDisease { Id = Guid.NewGuid(), ClassIndex = 4, ClassName = "Ca_chua___Khoe_manh", Plant = null!, Disease = new Disease() },
            new PlantDisease { Id = Guid.NewGuid(), ClassIndex = 4, ClassName = "Ca_chua___Khoe_manh", Plant = new Plant(), Disease = null! },
            CreateValidPair(index: 3, diseaseName: "Khoe_manh"),
            new PlantDisease
            {
                Id = Guid.NewGuid(), ClassIndex = 4, ClassName = "Ca_chua___Wrong",
                Plant = new Plant { Name = "Ca_chua", IsActive = true },
                Disease = new Disease { Name = "Khoe_manh", IsActive = true }, IsActive = true
            },
            new PlantDisease
            {
                Id = Guid.NewGuid(), ClassIndex = 4, ClassName = "Ca_chua___Khoe_manh",
                Plant = new Plant { Name = "Ca_chua", IsActive = true },
                Disease = new Disease { Name = "Other", IsActive = true }, IsActive = true
            }
        })
        {
            _plantDiseases.Setup(r => r.GetByClassIndexAsync(4, It.IsAny<CancellationToken>())).ReturnsAsync(badSecond);
            await Assert.ThrowsAsync<InvalidAiResponseException>(() => sut.PredictAsync(CreateFile(), null));
        }
    }

    [Fact]
    public async Task PredictAsync_GuestWithoutStore_ReturnsResultDirectly()
    {
        var pair = CreateValidPair(index: 0, diseaseName: "Chay_la_som");
        _predictor.Setup(p => p.PredictAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AiPredictionResult(0, "Ca_chua___Chay_la_som", 0.9f, [new AiPredictionTopKItem(0, "Ca_chua___Chay_la_som", 0.9f)]));
        _plantDiseases.Setup(r => r.GetByClassIndexAsync(0, It.IsAny<CancellationToken>())).ReturnsAsync(pair);
        _medicines.Setup(m => m.RecommendAsync(pair.Id, 0.9f, It.IsAny<CancellationToken>())).ReturnsAsync([]);

        var sut = CreateSut(guestStore: null);
        var result = await sut.PredictAsync(CreateFile("leaf.png"), userId: null);

        result.GuestToken.Should().BeNull();
        result.PredictedPlantDisease.ClassName.Should().Be("Ca_chua___Chay_la_som");
    }

    [Theory]
    [InlineData("guest.png", "image/png")]
    [InlineData("guest.webp", "image/webp")]
    [InlineData("guest.jpg", "image/jpeg")]
    public async Task ReadGuestImageAsync_ReturnsContentTypeOrNullWhenUnavailable(string fileName, string expectedContentType)
    {
        var store = new Mock<IGuestPredictionStore>();
        var entry = new GuestPrediction(SampleDto(Guid.NewGuid()), [1, 2, 3], fileName, DateTime.UtcNow.AddMinutes(10));
        store.Setup(s => s.Find("tok")).Returns(entry);

        var sut = CreateSut(store.Object);
        var downloaded = await sut.ReadGuestImageAsync("tok");

        Assert.NotNull(downloaded);
        downloaded.ContentType.Should().Be(expectedContentType);

        // Expired entry returns null
        var expired = new GuestPrediction(SampleDto(Guid.NewGuid()), [1], fileName, DateTime.UtcNow.AddMinutes(-1));
        store.Setup(s => s.Find("exp")).Returns(expired);
        Assert.Null(await sut.ReadGuestImageAsync("exp"));

        // Without store returns null
        Assert.Null(await CreateSut(guestStore: null).ReadGuestImageAsync("tok"));
    }

    [Fact]
    public async Task SaveGuestAsync_EdgeFailureAndNullPlantDiseaseBranches()
    {
        var userId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();

        // No store configured
        await Assert.ThrowsAsync<KeyNotFoundException>(() => CreateSut(null).SaveGuestAsync("tok", userId));

        var store = new Mock<IGuestPredictionStore>();
        var sut = CreateSut(store.Object);

        // Expired entry
        store.Setup(s => s.Find("expired")).Returns(new GuestPrediction(SampleDto(Guid.NewGuid()), [1], "g.jpg", DateTime.UtcNow.AddSeconds(-5)));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => sut.SaveGuestAsync("expired", userId));

        // Bound to another owner
        var ownedByOther = new GuestPrediction(SampleDto(Guid.NewGuid()), [1], "g.jpg", DateTime.UtcNow.AddMinutes(10)) { OwnerId = otherUserId };
        store.Setup(s => s.Find("foreign")).Returns(ownedByOther);
        await Assert.ThrowsAsync<KeyNotFoundException>(() => sut.SaveGuestAsync("foreign", userId));

        // Existing prediction in DB owned by another user
        var existingId = Guid.NewGuid();
        var entryExisting = new GuestPrediction(SampleDto(existingId), [1], "g.jpg", DateTime.UtcNow.AddMinutes(10));
        store.Setup(s => s.Find("existing-other")).Returns(entryExisting);
        _predictions.Setup(r => r.GetByIdAsync(existingId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Prediction { Id = existingId, UserId = otherUserId });
        await Assert.ThrowsAsync<KeyNotFoundException>(() => sut.SaveGuestAsync("existing-other", userId));

        // Empty details throws InvalidAiResponseException
        var emptyDetailsId = Guid.NewGuid();
        store.Setup(s => s.Find("empty-details")).Returns(new GuestPrediction(SampleDto(emptyDetailsId, includeDetails: false), [1], "g.jpg", DateTime.UtcNow.AddMinutes(10)));
        _predictions.Setup(r => r.GetByIdAsync(emptyDetailsId, It.IsAny<CancellationToken>())).ReturnsAsync((Prediction?)null);
        await Assert.ThrowsAsync<InvalidAiResponseException>(() => sut.SaveGuestAsync("empty-details", userId));

        // Detail with null PlantDisease saves with null PlantDiseaseId
        var nullDetailId = Guid.NewGuid();
        var nullDetailEntry = new GuestPrediction(SampleDto(nullDetailId, includeDetails: true, includeDetailPlantDisease: false), [1, 2], "g.jpg", DateTime.UtcNow.AddMinutes(10));
        store.Setup(s => s.Find("null-pd")).Returns(nullDetailEntry);
        _predictions.Setup(r => r.GetByIdAsync(nullDetailId, It.IsAny<CancellationToken>())).ReturnsAsync((Prediction?)null);
        _storage.Setup(s => s.UploadImageAsync(It.IsAny<Stream>(), "g.jpg", It.IsAny<ImageStorageContext>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Stream _, string _, ImageStorageContext ctx, CancellationToken _) => new ImageUploadResult(ImageStorageKey.Create(ctx, ".jpg"), ""));

        var saved = await sut.SaveGuestAsync("null-pd", userId);
        saved.Id.Should().Be(nullDetailId);
        saved.GuestToken.Should().BeNull();
    }

    [Fact]
    public async Task GetDeleteAndReadImage_OwnershipAndIntegrityBranches()
    {
        var userId = Guid.NewGuid();
        var otherId = Guid.NewGuid();
        var predId = Guid.NewGuid();
        var imgId = Guid.NewGuid();
        var sut = CreateSut();

        // GetPredictionByIdAsync: null userId and wrong owner return null
        var pred = new Prediction { Id = predId, UserId = otherId, PredictedPlantDisease = CreateValidPair(1) };
        _predictions.Setup(r => r.GetByIdAsync(predId, It.IsAny<CancellationToken>())).ReturnsAsync(pred);
        Assert.Null(await sut.GetPredictionByIdAsync(predId, CancellationToken.None, userId: null));
        Assert.Null(await sut.GetPredictionByIdAsync(predId, CancellationToken.None, userId: userId));

        // DeletePredictionAsync: non-admin fails, invalid image key fails, mismatched primary key fails, admin succeeds
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => sut.DeletePredictionAsync(predId, userId, isAdmin: false));

        var badImageKeyPred = new Prediction
        {
            Id = predId,
            UserId = null,
            Images = [new PredictionImage { Id = imgId, PredictionId = predId, ImagePublicId = "bad-key" }]
        };
        _predictions.Setup(r => r.GetByIdAsync(predId, It.IsAny<CancellationToken>())).ReturnsAsync(badImageKeyPred);
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.DeletePredictionAsync(predId, userId, isAdmin: true));

        var validKey = ImageStorageKey.Create(new ImageStorageContext(otherId, predId, imgId), ".jpg");
        var mismatchedPrimary = new Prediction
        {
            Id = predId,
            UserId = otherId,
            ImagePublicId = "users/00000000-0000-0000-0000-000000000001/predictions/other/other.jpg",
            Images = [new PredictionImage { Id = imgId, PredictionId = predId, ImagePublicId = validKey }]
        };
        _predictions.Setup(r => r.GetByIdAsync(predId, It.IsAny<CancellationToken>())).ReturnsAsync(mismatchedPrimary);
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.DeletePredictionAsync(predId, userId, isAdmin: true));

        // Admin deletes valid foreign prediction
        mismatchedPrimary.ImagePublicId = validKey;
        await sut.DeletePredictionAsync(predId, userId, isAdmin: true);
        _predictions.Verify(r => r.DeleteAsync(mismatchedPrimary, It.IsAny<CancellationToken>()), Times.Once);

        // ReadImageAsync: wrong owner returns null
        Assert.Null(await sut.ReadImageAsync(predId, imgId, userId));
    }

    [Fact]
    public async Task ReadStoredResult_HandlesNullSnapshotFallbackInactiveAndCorruptSnapshot()
    {
        var userId = Guid.NewGuid();
        var predId = Guid.NewGuid();
        var sut = CreateSut();

        // 1. Corrupt "null" snapshot throws InvalidOperationException
        _predictions.Setup(r => r.GetByIdAsync(predId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Prediction { Id = predId, UserId = userId, ResultSnapshotJson = "null" });
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.GetPredictionByIdAsync(predId, CancellationToken.None, userId));

        // 2. Legacy prediction (no snapshot) with null Plant/Disease/detail.PlantDisease and inactive flags
        var inactivePair = new PlantDisease
        {
            Id = Guid.NewGuid(),
            PlantId = Guid.NewGuid(),
            DiseaseId = Guid.NewGuid(),
            ClassIndex = 1,
            ClassName = "Ca_chua___Chay_la_som",
            IsActive = false,
            Plant = null!,
            Disease = null!
        };
        var legacyNullNav = new Prediction
        {
            Id = predId,
            UserId = userId,
            Confidence = 0.7f,
            CreatedAt = DateTime.UtcNow,
            PredictedPlantDisease = inactivePair,
            PredictionDetails =
            [
                new PredictionDetail { Id = Guid.NewGuid(), PredictionId = predId, PlantDisease = null!, Probability = 0.7f, Rank = 1 }
            ]
        };
        _predictions.Setup(r => r.GetByIdAsync(predId, It.IsAny<CancellationToken>())).ReturnsAsync(legacyNullNav);
        var mapped = await sut.GetPredictionByIdAsync(predId, CancellationToken.None, userId);
        Assert.NotNull(mapped);
        mapped.InformationPending.Should().BeTrue();
        mapped.PredictedPlantDisease.Plant.Name.Should().Be("Unknown");
        mapped.PredictedPlantDisease.Disease.Name.Should().Be("Unknown");

        // 3. Legacy prediction with active Plant & inactive Disease (null fields) -> pending text
        var pairInactiveDisease = CreateValidPair(index: 1, diseaseActive: false);
        pairInactiveDisease.Disease.Description = null;
        pairInactiveDisease.Disease.Symptoms = null;
        pairInactiveDisease.Disease.Treatment = null;
        pairInactiveDisease.Disease.Prevention = null;
        var legacyInactiveDisease = new Prediction
        {
            Id = predId,
            UserId = userId,
            Confidence = 0.9f,
            CreatedAt = DateTime.UtcNow,
            PredictedPlantDisease = pairInactiveDisease,
            PredictionDetails =
            [
                new PredictionDetail { Id = Guid.NewGuid(), PredictionId = predId, PlantDisease = pairInactiveDisease, Probability = 0.9f, Rank = 1 }
            ]
        };
        _predictions.Setup(r => r.GetByIdAsync(predId, It.IsAny<CancellationToken>())).ReturnsAsync(legacyInactiveDisease);
        var mappedPending = await sut.GetPredictionByIdAsync(predId, CancellationToken.None, userId);
        Assert.NotNull(mappedPending);
        mappedPending.PredictedPlantDisease.Disease.Description.Should().Be("Thông tin đang được cập nhật");
        mappedPending.InformationPending.Should().BeTrue();

        // 4. Active disease with null text fields also falls back to pending message
        var pairNullText = CreateValidPair(index: 1, diseaseActive: true);
        pairNullText.Disease.Description = null;
        pairNullText.Disease.Symptoms = null;
        pairNullText.Disease.Treatment = null;
        pairNullText.Disease.Prevention = null;
        legacyInactiveDisease.PredictedPlantDisease = pairNullText;
        legacyInactiveDisease.PredictionDetails = [new PredictionDetail { Id = Guid.NewGuid(), PredictionId = predId, PlantDisease = pairNullText, Probability = 0.9f, Rank = 1 }];
        var mappedNullText = await sut.GetPredictionByIdAsync(predId, CancellationToken.None, userId);
        Assert.NotNull(mappedNullText);
        mappedNullText.PredictedPlantDisease.Disease.Symptoms.Should().Be("Thông tin đang được cập nhật");
        mappedNullText.InformationPending.Should().BeFalse();

        // 5. Missing ClassIndex throws InvalidOperationException when details are materialized
        var noIndexPair = CreateValidPair(index: 0);
        noIndexPair.ClassIndex = null;
        legacyInactiveDisease.PredictedPlantDisease = noIndexPair;
        legacyInactiveDisease.PredictionDetails = [new PredictionDetail { Id = Guid.NewGuid(), PredictionId = predId, PlantDisease = noIndexPair, Probability = 0.9f, Rank = 1 }];
        var unmapped = await sut.GetPredictionByIdAsync(predId, CancellationToken.None, userId);
        Assert.NotNull(unmapped);
        Assert.Throws<InvalidOperationException>(() => unmapped.PredictionDetails.ToList());
    }
}
