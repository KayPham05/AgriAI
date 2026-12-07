using AgriVision.Application.Common.Interfaces.Persistence;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.Services.Implementations;
using AgriVision.Application.Services.Interfaces;
using FluentAssertions;
using Moq;
using AgriVision.Domain.Entities;
using System.Text.Json;
using AgriVision.Application.Common;

namespace AgriVision.UnitTests.Services;

public partial class PredictionServiceTests
{
    [Fact]
    public async Task NullTopKEntry_IsInvalidContractBeforeCatalog()
    {
        var catalog = new Mock<IPlantDiseaseRepository>(MockBehavior.Strict);
        _diseasePredictor.Result = new(0, "Ca_chua___Chay_la_som", .8f, [null!]);
        var service = new PredictionService(_predictionRepository, catalog.Object, _imageStorage,
            _diseasePredictor, _profileRepository.Object, Mock.Of<IMedicineService>(), _journal.Object);
        await FluentActions.Invoking(() => service.PredictAsync(CreateFile(), null))
            .Should().ThrowAsync<InvalidAiResponseException>();
        catalog.Invocations.Should().BeEmpty();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task InactiveSecondary_IsFiltered_AndEmptyTopKIsRejected(bool onlyInactive)
    {
        ConfigureHealthyClass();
        var primary = _plantDiseaseRepository.PlantDiseases.Single();
        var secondary = new PlantDisease
        {
            ClassIndex = 1, ClassName = "Ca_chua___Dom_la_Septoria", IsActive = false,
            Plant = primary.Plant, Disease = new Disease { Name = "Dom_la_Septoria" }
        };
        _plantDiseaseRepository.PlantDiseases = [primary, secondary];
        AiPredictionTopKItem[] top = onlyInactive
            ? [new(1, secondary.ClassName, .1f)]
            : [new(4, primary.ClassName!, .9f), new(1, secondary.ClassName, .1f)];
        _diseasePredictor.Result = new(4, primary.ClassName!, .9f, top);
        if (onlyInactive)
        {
            await FluentActions.Invoking(() => _predictionService.PredictAsync(CreateFile(), null))
                .Should().ThrowAsync<InvalidAiResponseException>();
        }
        else
        {
            var result = await _predictionService.PredictAsync(CreateFile(), null);
            result.PredictionDetails.Should().ContainSingle().Which.ClassIndex.Should().Be(4);
        }
        _imageStorage.UploadCount.Should().Be(0);
        _predictionRepository.AddedPredictions.Should().BeEmpty();
    }

    [Theory]
    [InlineData(3, "Ca_phe___Dom_chay_phoma")]
    [InlineData(0, "Ca_chua___Khoe_manh")]
    [InlineData(11, "Ca_chua___Chay_la_som")]
    public void TomatoScope_BrokenMappingIsInvalidContractNotUnsupportedSpecies(int index, string className)
    {
        FluentActions.Invoking(() => TomatoDiagnosisScope.EnsureSupported(index, className))
            .Should().Throw<InvalidAiResponseException>();
    }

    [Theory]
    [InlineData(10, "Ca_phe___Dom_chay_phoma")]
    [InlineData(10, "Khong_phai_ca_chua___Khong_phai_ca_chua")]
    [InlineData(25, "Lua___Dao_on")]
    public void TomatoScope_OutsideClassIsUnsupportedSpecies(int index, string className)
    {
        FluentActions.Invoking(() => TomatoDiagnosisScope.EnsureSupported(index, className))
            .Should().Throw<UnsupportedSpeciesException>();
    }

    [Fact]
    public async Task CatalogWithWrongPlant_IsRejectedBeforeStorage()
    {
        ConfigureHealthyClass();
        _plantDiseaseRepository.PlantDiseases.Single().Plant.Name = "Ca_phe";
        await FluentActions.Invoking(() => _predictionService.PredictAsync(CreateFile(), Guid.NewGuid()))
            .Should().ThrowAsync<InvalidAiResponseException>();
        _imageStorage.UploadCount.Should().Be(0);
        _predictionRepository.AddedPredictions.Should().BeEmpty();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task SavedOutsideHistoryAndGuestRetry_RemainReadableForOwner(bool snapshot)
    {
        ConfigureHealthyClass();
        var original = await _predictionService.PredictAsync(CreateFile(), null);
        var outside = original.PredictedPlantDisease with
        {
            ClassIndex = 10, ClassName = "Ca_phe___Dom_chay_phoma",
            Plant = original.PredictedPlantDisease.Plant with { Name = "Ca_phe" }
        };
        var legacy = _guestStore.Store(original with { PredictedPlantDisease = outside }, [1], "guest.jpg");
        var owner = Guid.NewGuid();
        _predictionRepository.AddedPredictions.Add(new Prediction
        {
            Id = legacy.Id, UserId = owner, Confidence = legacy.Confidence, CreatedAt = legacy.CreatedAt,
            ResultSnapshotJson = snapshot ? JsonSerializer.Serialize(legacy, new JsonSerializerOptions(JsonSerializerDefaults.Web)) : null,
            PredictedPlantDisease = new PlantDisease
            {
                ClassIndex = 10, ClassName = outside.ClassName,
                Plant = new Plant { Name = "Ca_phe" }, Disease = new Disease { Name = "Dom_chay_phoma" }
            }
        });
        var saved = await _predictionService.SaveGuestAsync(legacy.GuestToken!, owner);
        saved.PredictedPlantDisease.ClassName.Should().Be(outside.ClassName);
        (await _predictionService.GetPredictionByIdAsync(legacy.Id, userId: owner))!.HasHistoricalSnapshot.Should().Be(snapshot);
        (await _predictionService.GetPredictionByIdAsync(legacy.Id, userId: Guid.NewGuid())).Should().BeNull();
        (await _predictionService.GetPredictionHistoryAsync(owner)).Items.Single().PlantName.Should().Be("Ca_phe");
        _imageStorage.UploadCount.Should().Be(0);
        _predictionRepository.AddedPredictions.Should().ContainSingle();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task OutsideClassInSuccessfulAiResponse_IsInvalidContractBeforeCatalogOrSideEffects(bool secondary)
    {
        var catalog = new Mock<IPlantDiseaseRepository>(MockBehavior.Strict);
        var storage = new Mock<IImageStorage>(MockBehavior.Strict);
        var medicines = new Mock<IMedicineService>(MockBehavior.Strict);
        var guests = new Mock<IGuestPredictionStore>(MockBehavior.Strict);
        _diseasePredictor.Result = secondary
            ? new(0, "Ca_chua___Chay_la_som", .7f, [new(0, "Ca_chua___Chay_la_som", .7f), new(10, "Ca_phe___Dom_chay_phoma", .2f)])
            : new(10, "Ca_phe___Dom_chay_phoma", .8f, [new(10, "Ca_phe___Dom_chay_phoma", .8f)]);
        var service = new PredictionService(_predictionRepository, catalog.Object, storage.Object,
            _diseasePredictor, _profileRepository.Object, medicines.Object, _journal.Object, guestPredictions: guests.Object);

        var error = await FluentActions.Invoking(() => service.PredictAsync(CreateFile(), null))
            .Should().ThrowAsync<Exception>();
        error.Which.GetType().Name.Should().Be("InvalidAiResponseException");
        catalog.Invocations.Should().BeEmpty();
        storage.Invocations.Should().BeEmpty();
        medicines.Invocations.Should().BeEmpty();
        guests.Invocations.Should().BeEmpty();
        _predictionRepository.AddedPredictions.Should().BeEmpty();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task OldOutsideGuestResult_IsRejectedBeforeBindingOwnerOrUploading(bool secondary)
    {
        ConfigureHealthyClass();
        var guest = await _predictionService.PredictAsync(CreateFile(), null);
        var outside = guest.PredictedPlantDisease with { ClassIndex = 10, ClassName = "Ca_phe___Dom_chay_phoma" };
        var oldResult = secondary
            ? guest with { PredictionDetails = [new(10, outside.ClassName!, .2, outside)] }
            : guest with { PredictedPlantDisease = outside };
        var legacy = _guestStore.Store(oldResult, [1, 2], "guest.jpg");

        var error = await FluentActions.Invoking(() => _predictionService.SaveGuestAsync(legacy.GuestToken!, Guid.NewGuid()))
            .Should().ThrowAsync<Exception>();
        error.Which.GetType().Name.Should().Be("UnsupportedSpeciesException");
        _guestStore.Find(legacy.GuestToken!)!.OwnerId.Should().BeNull();
        _imageStorage.UploadCount.Should().Be(0);
        _predictionRepository.AddedPredictions.Should().BeEmpty();
    }
}
