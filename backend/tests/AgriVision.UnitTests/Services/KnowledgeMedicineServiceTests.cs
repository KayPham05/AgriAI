using AgriVision.Application.Common.Interfaces.Persistence;
using AgriVision.Application.DTOs.Knowledge;
using AgriVision.Application.DTOs.Medicine;
using AgriVision.Application.Services.Implementations;
using AgriVision.Domain.Entities;
using FluentAssertions;
using Moq;

namespace AgriVision.UnitTests.Services;

public class KnowledgeMedicineServiceTests
{
    [Theory]
    [InlineData(0.8f, "Disease", true, true, false)]
    [InlineData(0.81f, "Disease", true, true, true)]
    [InlineData(0.9f, "Healthy", true, true, false)]
    [InlineData(0.9f, "NutrientDeficiency", true, true, false)]
    [InlineData(0.9f, "Disease", false, true, true)]
    [InlineData(0.9f, "Disease", true, false, false)]
    [InlineData(float.NaN, "Disease", true, true, false)]
    [InlineData(float.PositiveInfinity, "Disease", true, true, false)]
    [InlineData(1.1f, "Disease", true, true, false)]
    public async Task Recommendation_ShouldGateConfidenceAndCondition(float confidence, string condition, bool approved, bool active, bool expected)
    {
        var pair = new PlantDisease { Plant = new Plant(), Disease = new Disease { ConditionType = condition, IsContentApproved = approved }, IsActive = active };
        var pairs = new Mock<IPlantDiseaseRepository>();
        pairs.Setup(p => p.GetByIdAsync(pair.Id, It.IsAny<CancellationToken>())).ReturnsAsync(pair);
        var medicine = new Medicine { ProductName = "Fixture", SourceUrl = "https://example.test/source", SafetyWarning = "Test only" };
        var repository = new Mock<IMedicineRepository>();
        repository.Setup(r => r.GetEligibleUsesAsync(pair.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { new MedicineUse { MedicineId = medicine.Id, PlantDiseaseId = pair.Id, Medicine = medicine, LabelDirections = "Approved fixture label" } });

        var result = await new MedicineService(repository.Object, pairs.Object).RecommendAsync(pair.Id, confidence);

        result.Should().HaveCount(expected ? 1 : 0);
        if (expected)
        {
            result[0].MedicineId.Should().Be(medicine.Id);
            result[0].LabelDirections.Should().Be("Approved fixture label");
            result[0].SourceUrl.Should().Be("https://example.test/source");
            result[0].ImageUrl.Should().BeNull();
        }
        else repository.Verify(r => r.GetEligibleUsesAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Recommendation_ShouldIncludeCatalogImageUrlWhenMedicineHasImageKey()
    {
        var pair = new PlantDisease { Plant = new Plant(), Disease = new Disease { ConditionType = "Disease", IsContentApproved = true }, IsActive = true };
        var pairs = new Mock<IPlantDiseaseRepository>();
        pairs.Setup(p => p.GetByIdAsync(pair.Id, It.IsAny<CancellationToken>())).ReturnsAsync(pair);
        var medicine = new Medicine
        {
            ProductName = "Amistar 250 SC",
            SourceUrl = "https://example.test/source",
            SafetyWarning = "Test only",
            ImageKey = "catalog/medicines/amistar-250sc.jpg"
        };
        var repository = new Mock<IMedicineRepository>();
        repository.Setup(r => r.GetEligibleUsesAsync(pair.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { new MedicineUse { MedicineId = medicine.Id, PlantDiseaseId = pair.Id, Medicine = medicine, LabelDirections = "Approved fixture label" } });

        var result = await new MedicineService(repository.Object, pairs.Object).RecommendAsync(pair.Id, 0.92f);

        result.Should().ContainSingle();
        result[0].ImageUrl.Should().Be($"/api/catalog/medicines/{medicine.Id:D}/image?v=amistar-250sc.jpg");
    }

    [Fact]
    public async Task MedicinePublication_ShouldOnlyRequireActivity()
    {
        var medicine = new Medicine { ProductName = "Fixture", IsActive = true };
        var repository = new Mock<IMedicineRepository>();
        repository.Setup(r => r.GetAsync(medicine.Id, It.IsAny<bool>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(medicine);
        var service = new MedicineService(repository.Object, Mock.Of<IPlantDiseaseRepository>());

        var published = await service.PublishAsync(medicine.Id, new CatalogPublicationRequest(false, true, true));

        published.IsPublic.Should().BeTrue();
        published.IsApproved.Should().BeFalse();
        await FluentActions.Invoking(() => service.PublishAsync(
            medicine.Id, new CatalogPublicationRequest(false, true, false)))
            .Should().ThrowAsync<ArgumentException>();
    }

    [Theory]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public async Task DocumentPublication_ShouldRequireApprovalAndActivity(bool approved, bool active)
    {
        var document = new KnowledgeDocument
        {
            Title = "Fixture", Content = "Fixture", SourceUrl = "https://example.test/source"
        };
        var repository = new Mock<IKnowledgeDocumentRepository>();
        repository.Setup(r => r.GetAsync(document.Id, It.IsAny<bool>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(document);
        var service = new KnowledgeDocumentService(repository.Object, Mock.Of<IPlantDiseaseRepository>());

        await FluentActions.Invoking(() => service.PublishAsync(
            document.Id, new CatalogPublicationRequest(approved, true, active)))
            .Should().ThrowAsync<ArgumentException>();
    }

    [Theory]
    [InlineData("javascript:alert(1)")]
    [InlineData("file:///tmp/data")]
    [InlineData("relative/path")]
    [InlineData("https://user:password@example.test/source")]
    public async Task Content_ShouldRejectUnsafeSourceUrls(string source)
    {
        var service = new MedicineService(Mock.Of<IMedicineRepository>(), Mock.Of<IPlantDiseaseRepository>());
        var request = new CreateMedicineRequest("Name", "Ingredient", "Target", source, "Warning", "Label");
        await FluentActions.Invoking(() => service.CreateAsync(request)).Should().ThrowAsync<ArgumentException>();
    }

    [Fact]
    public async Task ContentEdit_ShouldReturnPersistedReviewState_AndRejectPartialInvalidChanges()
    {
        var entity = new Medicine { ProductName = "Original", IsApproved = true, IsPublic = true };
        var repository = new Mock<IMedicineRepository>();
        repository.Setup(r => r.GetAsync(entity.Id, true, It.IsAny<CancellationToken>())).ReturnsAsync(entity);
        repository.Setup(r => r.GetAsync(entity.Id, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Medicine { Id = entity.Id, ProductName = "Changed", IsApproved = false, IsPublic = false });
        var service = new MedicineService(repository.Object, Mock.Of<IPlantDiseaseRepository>());
        var invalid = new UpdateMedicineRequest("Changed", "Ingredient", "Target", "not-a-url", "Warning", "Label");
        await FluentActions.Invoking(() => service.UpdateAsync(entity.Id, invalid)).Should().ThrowAsync<ArgumentException>();
        entity.ProductName.Should().Be("Original");
        var result = await service.UpdateAsync(entity.Id, invalid with { SourceUrl = "https://example.test/source" });
        result.ProductName.Should().Be("Changed");
        result.IsApproved.Should().BeFalse();
        result.IsPublic.Should().BeFalse();
    }

    [Fact]
    public async Task DocumentUpdate_ShouldKeepOldContentAndLinks_WhenAnyNewPairIsInvalid()
    {
        var entity = new KnowledgeDocument { Title = "Original", Content = "Original content" };
        var repository = new Mock<IKnowledgeDocumentRepository>();
        repository.Setup(r => r.GetAsync(entity.Id, true, It.IsAny<CancellationToken>())).ReturnsAsync(entity);
        var service = new KnowledgeDocumentService(repository.Object, Mock.Of<IPlantDiseaseRepository>());
        var request = new UpdateKnowledgeDocumentRequest("Changed", "Changed content", "https://example.test/source", [Guid.NewGuid()]);

        await FluentActions.Invoking(() => service.UpdateAsync(entity.Id, request)).Should().ThrowAsync<ArgumentException>();

        entity.Title.Should().Be("Original");
        entity.Content.Should().Be("Original content");
        repository.Verify(r => r.SaveAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Theory]
    [InlineData("Other product", "Original ingredient", false)]
    [InlineData("Amistar 250 SC", "Other ingredient", false)]
    [InlineData(" amistar 250 sc ", " original ingredient ", true)]
    public async Task MedicineEdit_ShouldExposeReferencePackagingOnlyForTheSameProduct(
        string name, string ingredient, bool keepPackaging)
    {
        const string imageUrl = "https://example.test/packaging.png";
        const string sourceUrl = "https://example.test/packaging-source";
        var medicine = new Medicine
        {
            ProductName = "Amistar 250 SC", ActiveIngredient = "Original ingredient", IsPublic = true,
            ReferenceImageUrl = imageUrl, ReferenceImageSourceUrl = sourceUrl
        };
        var repository = new Mock<IMedicineRepository>();
        repository.Setup(r => r.GetAsync(medicine.Id, It.IsAny<bool>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(medicine);
        var service = new MedicineService(repository.Object, Mock.Of<IPlantDiseaseRepository>());

        await service.UpdateAsync(medicine.Id, new(name, ingredient, "Changed use", sourceUrl, "Warning", "Label"));

        var item = await service.GetAsync(medicine.Id, publicOnly: true);
        if (keepPackaging)
            item.ImageUrl.Should().StartWith($"/api/catalog/medicines/{medicine.Id:D}/image?v=");
        else
            item.ImageUrl.Should().BeNull();
        item.ImageSourceUrl.Should().Be(keepPackaging ? sourceUrl : null);
        medicine.ReferenceImageUrl.Should().Be(keepPackaging ? imageUrl : null);
        medicine.ReferenceImageSourceUrl.Should().Be(keepPackaging ? sourceUrl : null);
    }

    [Fact]
    public async Task LabelDirectionsEdit_ShouldPersistDirections_WhenFlagsAreOmitted()
    {
        var pair = new PlantDisease { Plant = new Plant(), Disease = new Disease { ConditionType = "Disease" } };
        var entity = new Medicine();
        entity.Uses.Add(new MedicineUse { MedicineId = entity.Id, PlantDiseaseId = pair.Id,
            PlantDisease = pair, LabelDirections = "Original", IsApproved = true, IsLabelVerified = true });
        var repository = new Mock<IMedicineRepository>();
        repository.Setup(r => r.GetAsync(entity.Id, true, It.IsAny<CancellationToken>())).ReturnsAsync(entity);
        var saved = new Medicine { Id = entity.Id };
        saved.Uses.Add(new MedicineUse { MedicineId = entity.Id, PlantDiseaseId = pair.Id,
            PlantDisease = pair, LabelDirections = "Changed", IsApproved = false, IsLabelVerified = false });
        repository.Setup(r => r.GetAsync(entity.Id, false, It.IsAny<CancellationToken>())).ReturnsAsync(saved);
        var pairs = new Mock<IPlantDiseaseRepository>();
        pairs.Setup(p => p.GetByIdAsync(pair.Id, It.IsAny<CancellationToken>())).ReturnsAsync(pair);
        var service = new MedicineService(repository.Object, pairs.Object);
        // Deserialize an actual partial flag payload to exercise the JSON contract's defaults.
        var request = System.Text.Json.JsonSerializer.Deserialize<AssignMedicineUseRequest>(
            "{\"labelDirections\":\"Changed\"}", new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web))!;

        var result = await service.AssignUseAsync(entity.Id, pair.Id, request);

        result.IsApproved.Should().BeFalse();
        result.LabelDirections.Should().Be("Changed");
    }

    [Fact]
    public async Task ResolveImageUrlsAsync_ReturnsCatalogUrlsForMedicinesWithImages_AndNullForOthers()
    {
        var withUploadedImage = new Medicine
        {
            ProductName = "Custom Med",
            IsPublic = true,
            IsActive = true,
            ImageKey = "category/medicines/custom/photo.png"
        };
        var withReferenceImage = new Medicine
        {
            ProductName = "Amistar 250 SC",
            IsPublic = true,
            IsActive = true,
            ReferenceImageUrl = "https://example.test/amistar.png"
        };
        var withoutImage = new Medicine
        {
            ProductName = "Perolis 170SC",
            IsPublic = true,
            IsActive = true
        };
        var repository = new Mock<IMedicineRepository>();
        repository.Setup(r => r.GetVisibleByIdsAsync(It.IsAny<IEnumerable<Guid>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([withUploadedImage, withReferenceImage, withoutImage]);
        var service = new MedicineService(repository.Object, Mock.Of<IPlantDiseaseRepository>());

        var resolved = await service.ResolveImageUrlsAsync([withUploadedImage.Id, withReferenceImage.Id, withoutImage.Id]);

        resolved[withUploadedImage.Id].Should().Be($"/api/catalog/medicines/{withUploadedImage.Id:D}/image?v=photo.png");
        resolved[withReferenceImage.Id].Should().StartWith($"/api/catalog/medicines/{withReferenceImage.Id:D}/image?v=");
        resolved[withoutImage.Id].Should().BeNull();
    }

    [Fact]
    public async Task ResolveImageUrlsAsync_ResolvesTriforceVersion3PackagingReference()
    {
        var triforce = new Medicine
        {
            ProductName = "Triforce 500WG",
            IsPublic = true,
            IsActive = true,
            ReferenceImageUrl = "https://example.test/triforce.jpg"
        };
        var repository = new Mock<IMedicineRepository>();
        repository.Setup(r => r.GetVisibleByIdsAsync(It.IsAny<IEnumerable<Guid>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([triforce]);
        var service = new MedicineService(repository.Object, Mock.Of<IPlantDiseaseRepository>());

        var resolved = await service.ResolveImageUrlsAsync([triforce.Id]);

        resolved[triforce.Id].Should().StartWith($"/api/catalog/medicines/{triforce.Id:D}/image?v=");
    }
}
