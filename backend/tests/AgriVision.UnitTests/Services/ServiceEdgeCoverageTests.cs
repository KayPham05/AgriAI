using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Text;
using AgriVision.Application.Common;
using AgriVision.Application.Common.Interfaces.Authentication;
using AgriVision.Application.Common.Interfaces.Persistence;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.DTOs.Auth;
using AgriVision.Application.DTOs.Disease;
using AgriVision.Application.DTOs.Knowledge;
using AgriVision.Application.DTOs.Plant;
using AgriVision.Application.DTOs.PlantDisease;
using AgriVision.Application.DTOs.Prediction;
using AgriVision.Application.DTOs.User;
using AgriVision.Application.Services.Implementations;
using AgriVision.Application.Services.Interfaces;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure;
using AgriVision.Infrastructure.Authentication;
using AgriVision.Infrastructure.Services;
using Amazon.Runtime.Internal;
using Amazon.Runtime.Internal.Transform;
using Amazon.S3;
using Amazon.S3.Model;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace AgriVision.UnitTests.Services;

public class ServiceEdgeCoverageTests
{
    #region UserAvatarService

    private static byte[] ValidPngBytes()
    {
        var bytes = new byte[32];
        new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }.CopyTo(bytes, 0);
        Encoding.ASCII.GetBytes("IHDR").CopyTo(bytes, 12);
        return bytes;
    }

    private static byte[] ValidJpegBytes() => [255, 216, 255, 224, 0, 16, 255, 217];

    [Fact]
    public async Task UserAvatarService_RejectsInvalidMagicBytesAndOversizedStream()
    {
        var sut = new UserAvatarService(Mock.Of<IUserRepository>(), Mock.Of<IUserService>(), Mock.Of<IImageStorage>(),
            Mock.Of<IImageUploadJournal>(), Mock.Of<IUnitOfWork>(), NullLogger<UserAvatarService>.Instance);
        var userId = Guid.NewGuid();

        // PNG bytes labeled as image/jpeg -> rejected
        var pngAsJpeg = new FormFile(new MemoryStream(ValidPngBytes()), 0, 32, "file", "a.jpg")
        {
            Headers = new HeaderDictionary(),
            ContentType = "image/jpeg"
        };
        await Assert.ThrowsAsync<ArgumentException>(() => sut.UploadAsync(userId, pngAsJpeg));

        // JPEG with bad footer -> rejected
        var badJpeg = new FormFile(new MemoryStream([255, 216, 255, 0, 0]), 0, 5, "file", "a.jpg")
        {
            Headers = new HeaderDictionary(),
            ContentType = "image/jpeg"
        };
        await Assert.ThrowsAsync<ArgumentException>(() => sut.UploadAsync(userId, badJpeg));

        // Short bytes -> rejected
        var tiny = new FormFile(new MemoryStream([255, 216]), 0, 2, "file", "a.jpg")
        {
            Headers = new HeaderDictionary(),
            ContentType = "image/jpeg"
        };
        await Assert.ThrowsAsync<ArgumentException>(() => sut.UploadAsync(userId, tiny));

        // Stream reporting > 15MB even though Length property claims 10 bytes
        var lyingFile = new Mock<IFormFile>();
        lyingFile.SetupGet(f => f.Length).Returns(10);
        lyingFile.SetupGet(f => f.ContentType).Returns("image/jpeg");
        lyingFile.Setup(f => f.OpenReadStream()).Returns(new MemoryStream(new byte[UserAvatarService.MaxBytes + 1]));
        await Assert.ThrowsAsync<ArgumentException>(() => sut.UploadAsync(userId, lyingFile.Object));
    }

    [Fact]
    public async Task UserAvatarService_UploadErrorPathsAndCleanupBranches()
    {
        var userId = Guid.NewGuid();
        var users = new Mock<IUserRepository>();
        var profiles = new Mock<IUserService>();
        var storage = new Mock<IImageStorage>();
        var journal = new Mock<IImageUploadJournal>();
        var uow = new Mock<IUnitOfWork>();
        uow.Setup(u => u.ExecuteInTransactionAsync(It.IsAny<Func<Task>>(), It.IsAny<CancellationToken>()))
            .Returns((Func<Task> action, CancellationToken _) => action());

        var sut = new UserAvatarService(users.Object, profiles.Object, storage.Object, journal.Object, uow.Object, NullLogger<UserAvatarService>.Instance);

        IFormFile MakeJpeg() => new FormFile(new MemoryStream(ValidJpegBytes()), 0, ValidJpegBytes().Length, "file", "a.jpg")
        {
            Headers = new HeaderDictionary(),
            ContentType = "image/jpeg"
        };

        // 1. Storage returns mismatched PublicId -> throws InvalidOperationException and cleans up uploaded key
        storage.Setup(s => s.UploadImageAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageStorageContext>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ImageUploadResult("wrong-key", ""));
        storage.Setup(s => s.DeleteImageAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.UploadAsync(userId, MakeJpeg()));

        // 2. Storage returns valid key, user missing in transaction -> KeyNotFoundException + cleanup delete returns false
        storage.Setup(s => s.UploadImageAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageStorageContext>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Stream _, string _, ImageStorageContext ctx, CancellationToken _) => new ImageUploadResult(ImageStorageKey.Create(ctx, ".jpg"), ""));
        users.Setup(u => u.GetByIdForUpdateAsync(userId, It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);
        storage.Setup(s => s.DeleteImageAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        await Assert.ThrowsAsync<KeyNotFoundException>(() => sut.UploadAsync(userId, MakeJpeg()));

        // 3. Invalid previous avatar key belonging to another user -> InvalidOperationException
        var otherUserId = Guid.NewGuid();
        users.Setup(u => u.GetByIdForUpdateAsync(userId, It.IsAny<CancellationToken>())).ReturnsAsync(new User { Id = userId });
        users.Setup(u => u.GetAvatarUrlAsync(userId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(ImageStorageKey.AvatarUrlPrefix + $"users/{otherUserId:D}/avatars/{Guid.NewGuid():D}.jpg");
        await Assert.ThrowsAsync<InvalidOperationException>(() => sut.UploadAsync(userId, MakeJpeg()));

        // 4. Upload fails before uploaded=true -> cleanup deletes unacknowledged key without completing journal
        storage.Setup(s => s.UploadImageAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageStorageContext>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new ImageStorageException("upload failed"));
        storage.Setup(s => s.DeleteImageAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);
        await Assert.ThrowsAsync<ImageStorageException>(() => sut.UploadAsync(userId, MakeJpeg()));
    }

    #endregion

    #region UserService and AuthService

    [Fact]
    public async Task UserService_ValidationMissingUserAndEmailNotificationFailure()
    {
        var userId = Guid.NewGuid();
        var users = new Mock<IUserRepository>();
        var sessions = new Mock<IUserSessionRepository>();
        var uow = new Mock<IUnitOfWork>();
        uow.Setup(u => u.ExecuteInTransactionAsync(It.IsAny<Func<Task>>(), It.IsAny<CancellationToken>()))
            .Returns((Func<Task> action, CancellationToken _) => action());
        var emailSender = new Mock<IAccountEmailSender>();
        var logger = new Mock<ILogger<UserService>>();

        var sut = new UserService(users.Object, sessions.Object, uow.Object, emailSender.Object, logger.Object);

        await Assert.ThrowsAsync<ArgumentException>(() => sut.UpdateProfileAsync(userId, new UpdateProfileRequest(null!)));
        await Assert.ThrowsAsync<ArgumentException>(() => sut.ChangePasswordAsync(userId, new ChangePasswordRequest("", "NewPass1!", "NewPass1!")));
        await Assert.ThrowsAsync<ArgumentException>(() => sut.ChangePasswordAsync(userId, new ChangePasswordRequest("OldPass1!", "", "")));
        await Assert.ThrowsAsync<ArgumentException>(() => sut.ChangePasswordAsync(userId, new ChangePasswordRequest("OldPass1!", "12345", "12345")));

        // User not found inside transaction
        users.Setup(r => r.GetByIdForUpdateAsync(userId, It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);
        await Assert.ThrowsAsync<KeyNotFoundException>(() => sut.ChangePasswordAsync(userId, new ChangePasswordRequest("OldPass1!", "NewPass1!", "NewPass1!")));

        // Google-only user (PasswordHash == null)
        users.Setup(r => r.GetByIdForUpdateAsync(userId, It.IsAny<CancellationToken>())).ReturnsAsync(new User { Id = userId, PasswordHash = null });
        await Assert.ThrowsAsync<ArgumentException>(() => sut.ChangePasswordAsync(userId, new ChangePasswordRequest("OldPass1!", "NewPass1!", "NewPass1!")));

        // Password change succeeds, email notification throws -> swallowed and logged
        var user = new User { Id = userId, Email = "u@example.com", PasswordHash = BCrypt.Net.BCrypt.HashPassword("OldPass1!") };
        users.Setup(r => r.GetByIdForUpdateAsync(userId, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        users.Setup(r => r.GetByIdAsync(userId, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        emailSender.Setup(e => e.SendAsync(user.Email, It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new IOException("smtp down"));

        await sut.ChangePasswordAsync(userId, new ChangePasswordRequest("OldPass1!", "NewPass1!", "NewPass1!"));
        sessions.Verify(s => s.RevokeAllSessionsByUserIdAsync(userId, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task AuthService_AccountLoginTwoFactorMissingInactiveAndNoticeFailure()
    {
        var users = new Mock<IUserRepository>();
        var sessions = new Mock<IUserSessionRepository>();
        var jwt = new Mock<IJwtTokenGenerator>();
        jwt.Setup(j => j.GenerateToken(It.IsAny<User>(), It.IsAny<Guid?>())).Returns("tok");
        var uow = new Mock<IUnitOfWork>();
        uow.Setup(u => u.ExecuteInTransactionAsync(It.IsAny<Func<Task<AuthResponse>>>(), It.IsAny<CancellationToken>()))
            .Returns((Func<Task<AuthResponse>> action, CancellationToken _) => action());
        var emailSender = new Mock<IAccountEmailSender>();
        emailSender.Setup(e => e.SendAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new IOException("smtp down"));
        var logger = new Mock<ILogger<AuthService>>();

        var sut = new AuthService(users.Object, jwt.Object, sessions.Object, uow.Object, emailSender.Object, logger.Object, twoFactor: null);

        // Inactive user on LoginAccountAsync
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => sut.LoginAccountAsync(new User { IsActive = false }, CancellationToken.None));

        // TwoFactor enabled without service configured
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sut.LoginAccountAsync(new User { IsActive = true, EmailTwoFactorEnabled = true }, CancellationToken.None));

        // CompleteLoginAsync when account missing or inactive
        var activeUser = new User { Id = Guid.NewGuid(), Email = "a@example.com", IsActive = true };
        users.Setup(r => r.GetByEmailForUpdateAsync(activeUser.Email, It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => sut.CompleteLoginAsync(activeUser, CancellationToken.None));

        users.Setup(r => r.GetByEmailForUpdateAsync(activeUser.Email, It.IsAny<CancellationToken>())).ReturnsAsync(new User { Email = activeUser.Email, IsActive = false });
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => sut.CompleteLoginAsync(activeUser, CancellationToken.None));

        // CompleteLoginAsync succeeds even when login notice email fails
        users.Setup(r => r.GetByEmailForUpdateAsync(activeUser.Email, It.IsAny<CancellationToken>())).ReturnsAsync(activeUser);
        var res = await sut.CompleteLoginAsync(activeUser, CancellationToken.None);
        res.Token.Should().Be("tok");

        // GetCurrentUserAsync missing user throws KeyNotFoundException
        users.Setup(r => r.GetByIdAsync(activeUser.Id, It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);
        await Assert.ThrowsAsync<KeyNotFoundException>(() => sut.GetCurrentUserAsync(activeUser.Id));
    }

    #endregion

    #region ImageStorageKey, CatalogValidation, TomatoDiagnosisScope

    [Fact]
    public void ImageStorageKey_CoversCatalogValidationAndSupportEdgeCases()
    {
        var userId = Guid.NewGuid();
        var recordId = Guid.NewGuid();
        var imageId = Guid.NewGuid();

        // Invalid catalog contexts
        Assert.Throws<ArgumentException>(() => ImageStorageKey.Create(new ImageStorageContext(userId, Guid.Empty, imageId, IsAvatar: true, CatalogKind: "plants", CatalogId: recordId), ".jpg"));
        Assert.Throws<ArgumentException>(() => ImageStorageKey.Create(new ImageStorageContext(userId, Guid.Empty, imageId, CatalogKind: "unknown", CatalogId: recordId), ".jpg"));
        Assert.Throws<ArgumentException>(() => ImageStorageKey.Create(new ImageStorageContext(userId, Guid.Empty, imageId, CatalogKind: "plants", CatalogId: null), ".jpg"));
        Assert.Throws<ArgumentException>(() => ImageStorageKey.Create(new ImageStorageContext(userId, Guid.Empty, imageId, CatalogKind: "plants", CatalogId: Guid.Empty), ".jpg"));
        Assert.Throws<ArgumentException>(() => ImageStorageKey.Create(new ImageStorageContext(Guid.Empty, Guid.Empty, imageId, CatalogKind: "plants", CatalogId: recordId), ".jpg"));
        Assert.Throws<ArgumentException>(() => ImageStorageKey.Create(new ImageStorageContext(userId, Guid.Empty, Guid.Empty, CatalogKind: "plants", CatalogId: recordId), ".jpg"));
        Assert.Throws<ArgumentException>(() => ImageStorageKey.Create(new ImageStorageContext(userId, Guid.Empty, imageId, CatalogKind: "plants", CatalogId: recordId), ".gif"));

        // IsSupported on category/{plant|disease|medicine} invalid variants
        ImageStorageKey.IsSupported($"category/other/{recordId:D}/{userId:D}/{imageId:D}.jpg").Should().BeFalse();
        ImageStorageKey.IsSupported($"category/plant/not-guid/{userId:D}/{imageId:D}.jpg").Should().BeFalse();
        ImageStorageKey.IsSupported($"category/plant/{Guid.Empty:D}/{userId:D}/{imageId:D}.jpg").Should().BeFalse();
        ImageStorageKey.IsSupported($"category/plant/{recordId:D}/not-guid/{imageId:D}.jpg").Should().BeFalse();
        ImageStorageKey.IsSupported($"category/plant/{recordId:D}/{Guid.Empty:D}/{imageId:D}.jpg").Should().BeFalse();
        ImageStorageKey.IsSupported($"category/plant/{recordId:D}/{userId:D}/not-guid.jpg").Should().BeFalse();
        ImageStorageKey.IsSupported($"category/plant/{recordId:D}/{userId:D}/{Guid.Empty:D}.jpg").Should().BeFalse();
        ImageStorageKey.IsSupported($"category/plant/{recordId:D}/{userId:D}/{imageId:D}.bmp").Should().BeFalse();
        ImageStorageKey.IsSupported($"category/plant/{recordId:D}/{userId:D}/{imageId:D}.JPG").Should().BeFalse();
        ImageStorageKey.IsSupported($"category/medicine/{recordId:D}/{userId:D}/{imageId:D}.webp").Should().BeTrue();

        ImageStorageKey.IsAvatarForUser("not-valid", userId).Should().BeFalse();
        ImageStorageKey.IsAvatarForUser($"users/{userId:D}/avatars/{imageId:D}.jpg", userId).Should().BeTrue();
        ImageStorageKey.IsAvatarForUser($"users/{Guid.NewGuid():D}/avatars/{imageId:D}.jpg", userId).Should().BeFalse();
    }

    [Fact]
    public async Task CatalogValidationAndTomatoScope_CoverEdgeCases()
    {
        var plantRepo = new Mock<IPlantRepository>();
        var plantService = new PlantService(plantRepo.Object);
        await Assert.ThrowsAsync<ArgumentException>(() =>
            plantService.CreateAsync(new CreatePlantRequest("New Plant", null, null, null, "NotACategory")));

        var medService = new MedicineService(Mock.Of<IMedicineRepository>(), Mock.Of<IPlantDiseaseRepository>());
        await Assert.ThrowsAsync<ArgumentException>(() => medService.ListAsync(new CatalogFilterParams(Search: new string('a', 201)), true));
        await Assert.ThrowsAsync<ArgumentException>(() => medService.ListAsync(new CatalogFilterParams(PlantId: Guid.Empty), true));
        await Assert.ThrowsAsync<ArgumentException>(() => medService.ListAsync(new CatalogFilterParams(DiseaseId: Guid.Empty), true));

        var knowledgeService = new KnowledgeDocumentService(Mock.Of<IKnowledgeDocumentRepository>(), Mock.Of<IPlantDiseaseRepository>());
        await Assert.ThrowsAsync<ArgumentException>(() => knowledgeService.PublishAsync(Guid.NewGuid(), new CatalogPublicationRequest(IsApproved: true, IsActive: false, IsPublic: true)));
        await Assert.ThrowsAsync<ArgumentException>(() => knowledgeService.PublishAsync(Guid.NewGuid(), new CatalogPublicationRequest(IsApproved: false, IsActive: true, IsPublic: true)));

        Assert.Throws<InvalidAiResponseException>(() => TomatoDiagnosisScope.EnsureAiContract(-1, "Ca_chua___Chay_la_som"));
        Assert.Throws<InvalidAiResponseException>(() => TomatoDiagnosisScope.EnsureAiContract(99, "Ca_chua___Chay_la_som"));
        Assert.Throws<InvalidAiResponseException>(() => TomatoDiagnosisScope.EnsureAiContract(1, "Ca_chua___Khoe_manh"));
        Assert.Throws<UnsupportedSpeciesException>(() => TomatoDiagnosisScope.EnsureSupported(null, "Lua___Dao_on"));
        Assert.Throws<UnsupportedSpeciesException>(() => TomatoDiagnosisScope.EnsureSupported(10, "Outside"));
        Assert.Throws<InvalidAiResponseException>(() => TomatoDiagnosisScope.EnsureSupported(99, "Ca_chua___Chay_la_som"));
    }

    #endregion

    #region FastApiPlantDiseasePredictor, R2ImageStorage, DependencyInjection, JwtTokenGenerator, GuestPredictionStore

    private sealed class StubHttpHandler(Func<HttpRequestMessage, HttpResponseMessage> responder) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(responder(request));
    }

    [Theory]
    [InlineData("{\"class_index\":1,\"class_name\":\"Ca_chua___Chay_la_som\",\"confidence\":0.9,\"top_k\":[null]}")]
    [InlineData("{\"class_index\":1,\"class_name\":\"Ca_chua___Chay_la_som\",\"confidence\":0.9,\"top_k\":[{\"class_index\":-1,\"class_name\":\"Ca_chua___Chay_la_som\",\"confidence\":0.9}]}")]
    [InlineData("{\"class_index\":1,\"class_name\":\"Ca_chua___Chay_la_som\",\"confidence\":0.9,\"top_k\":[{\"class_index\":1,\"class_name\":\" \",\"confidence\":0.9}]}")]
    [InlineData("{\"class_index\":1,\"class_name\":\"Ca_chua___Chay_la_som\",\"confidence\":0.9,\"top_k\":[{\"class_index\":1,\"class_name\":\"Ca_chua___Chay_la_som\",\"confidence\":null}]}")]
    [InlineData("{\"class_index\":1,\"class_name\":\"Ca_chua___Chay_la_som\",\"confidence\":0.9,\"top_k\":[{\"class_index\":1,\"class_name\":\"Ca_chua___Chay_la_som\",\"confidence\":-0.1}]}")]
    [InlineData("{\"class_index\":1,\"class_name\":\"Ca_chua___Chay_la_som\",\"confidence\":0.9,\"top_k\":[{\"class_index\":1,\"class_name\":\"Ca_chua___Chay_la_som\",\"confidence\":1.2}]}")]
    public async Task FastApiPredictor_InvalidTopKPayloads_ThrowInvalidAiResponse(string body)
    {
        var client = new HttpClient(new StubHttpHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json")
        }));
        var config = new ConfigurationBuilder().AddInMemoryCollection().Build(); // Exercises default BaseUrl fallback
        var sut = new FastApiPlantDiseasePredictor(client, config, NullLogger<FastApiPlantDiseasePredictor>.Instance);

        await Assert.ThrowsAsync<InvalidAiResponseException>(() =>
            sut.PredictAsync(new MemoryStream([1, 2, 3]), "leaf.jpg"));
    }

    [Theory]
    [InlineData("[]")]
    [InlineData("{\"error\":123}")]
    [InlineData("{\"error\":{\"code\":123}}")]
    public async Task FastApiPredictor_MalformedErrorEnvelope_ThrowsInvalidAiResponse(string errorBody)
    {
        var client = new HttpClient(new StubHttpHandler(_ => new HttpResponseMessage(HttpStatusCode.UnprocessableEntity)
        {
            Content = new StringContent(errorBody, Encoding.UTF8, "application/json")
        }));
        var config = new ConfigurationBuilder().AddInMemoryCollection().Build();
        var sut = new FastApiPlantDiseasePredictor(client, config, NullLogger<FastApiPlantDiseasePredictor>.Instance);

        await Assert.ThrowsAsync<InvalidAiResponseException>(() =>
            sut.PredictAsync(new MemoryStream([1, 2, 3]), "leaf.jpg"));
    }

    [Fact]
    public async Task R2ImageStorage_CoversFormFileUploadReferenceReadAndRetryAfter()
    {
        var s3 = new Mock<IAmazonS3>();
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["R2:BucketName"] = "test-bucket" })
            .Build();
        var sut = new R2ImageStorage(s3.Object, config);
        var ctx = new ImageStorageContext(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        s3.Setup(c => c.PutObjectAsync(It.IsAny<PutObjectRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new PutObjectResponse());

        var formFile = new FormFile(new MemoryStream([1, 2, 3]), 0, 3, "file", "leaf.webp");
        var upload = await sut.UploadImageAsync(formFile, ctx);
        upload.PublicId.Should().EndWith(".webp");

        var pngUpload = await sut.UploadImageAsync(new MemoryStream([1, 2]), "leaf.png", ctx);
        pngUpload.PublicId.Should().EndWith(".png");

        // Reference object read (.webp and .png content types)
        const string refKey = "category/tomato/reference/v1/tomato-healthy.webp";
        s3.Setup(c => c.GetObjectAsync(It.Is<GetObjectRequest>(r => r.Key == refKey), It.IsAny<CancellationToken>()))
            .ReturnsAsync(() => new GetObjectResponse { ContentLength = 3, ResponseStream = new MemoryStream([1, 2, 3]) });
        var downloaded = await sut.ReadImageAsync(refKey);
        Assert.NotNull(downloaded);
        downloaded.ContentType.Should().Be("image/webp");

        // PNG and WEBP keys read
        s3.Setup(c => c.GetObjectAsync(It.Is<GetObjectRequest>(r => r.Key == pngUpload.PublicId), It.IsAny<CancellationToken>()))
            .ReturnsAsync(() => new GetObjectResponse { ContentLength = 2, ResponseStream = new MemoryStream([1, 2]) });
        var pngDown = await sut.ReadImageAsync(pngUpload.PublicId);
        Assert.NotNull(pngDown);
        pngDown.ContentType.Should().Be("image/png");

        s3.Setup(c => c.GetObjectAsync(It.Is<GetObjectRequest>(r => r.Key == upload.PublicId), It.IsAny<CancellationToken>()))
            .ReturnsAsync(() => new GetObjectResponse { ContentLength = 3, ResponseStream = new MemoryStream([1, 2, 3]) });
        var webpDown = await sut.ReadImageAsync(upload.PublicId);
        Assert.NotNull(webpDown);
        webpDown.ContentType.Should().Be("image/webp");

        // Delete with Retry-After delta seconds and Retry-After HTTP date
        var webRespDelta = new Mock<IWebResponseData>();
        webRespDelta.Setup(r => r.IsHeaderPresent("Retry-After")).Returns(true);
        webRespDelta.Setup(r => r.GetHeaderValue("Retry-After")).Returns("15");
        var s3ExDelta = new AmazonS3Exception("throttled", new HttpErrorResponseException(webRespDelta.Object))
        {
            StatusCode = HttpStatusCode.TooManyRequests
        };
        s3.Setup(c => c.DeleteObjectAsync(It.IsAny<DeleteObjectRequest>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(s3ExDelta);
        var thrownDelta = await Assert.ThrowsAsync<ImageStorageException>(() => sut.DeleteImageAsync(upload.PublicId));
        thrownDelta.RetryAfter.Should().Be(TimeSpan.FromSeconds(15));
        thrownDelta.Permanent.Should().BeFalse();

        var futureDate = DateTimeOffset.UtcNow.AddSeconds(45).ToString("R");
        var webRespDate = new Mock<IWebResponseData>();
        webRespDate.Setup(r => r.IsHeaderPresent("Retry-After")).Returns(true);
        webRespDate.Setup(r => r.GetHeaderValue("Retry-After")).Returns(futureDate);
        var s3ExDate = new AmazonS3Exception("throttled", new HttpErrorResponseException(webRespDate.Object))
        {
            StatusCode = HttpStatusCode.TooManyRequests
        };
        s3.Setup(c => c.DeleteObjectAsync(It.IsAny<DeleteObjectRequest>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(s3ExDate);
        var thrownDate = await Assert.ThrowsAsync<ImageStorageException>(() => sut.DeleteImageAsync(upload.PublicId));
        Assert.NotNull(thrownDate.RetryAfter);
    }

    [Theory]
    [InlineData("http://acc.r2.cloudflarestorage.com", "b", "k", "s")]
    [InlineData("https://example.com", "b", "k", "s")]
    [InlineData("https://acc.r2.cloudflarestorage.com/sub", "b", "k", "s")]
    [InlineData("https://acc.r2.cloudflarestorage.com:8443", "b", "k", "s")]
    [InlineData("https://acc.r2.cloudflarestorage.com/#frag", "b", "k", "s")]
    [InlineData("https://acc.r2.cloudflarestorage.com/?q=1", "b", "k", "s")]
    [InlineData("https://user:pass@acc.r2.cloudflarestorage.com", "b", "k", "s")]
    [InlineData("https://acc.r2.cloudflarestorage.com", "b", "", "s")]
    [InlineData("https://acc.r2.cloudflarestorage.com", "b", "k", "")]
    [InlineData("https://acc.r2.cloudflarestorage.com", "", "k", "s")]
    public void DependencyInjection_RejectsInvalidR2SettingsAndDetectsDrift(string url, string bucket, string accessKey, string secretKey)
    {
        var values = new Dictionary<string, string?>
        {
            ["ConnectionStrings:DefaultConnection"] = "Host=localhost;Database=test;Username=u;Password=p",
            ["Smtp:Host"] = "smtp.example.test",
            ["R2:ServiceUrl"] = url,
            ["R2:BucketName"] = bucket,
            ["R2:AccessKeyId"] = accessKey,
            ["R2:SecretAccessKey"] = secretKey
        };
        var config = new ConfigurationBuilder().AddInMemoryCollection(values).Build();
        var services = new ServiceCollection();
        services.AddSingleton<IConfiguration>(config);
        services.AddInfrastructureServices(config);
        using var provider = services.BuildServiceProvider();

        Assert.NotNull(provider.GetService<IAccountEmailSender>());
        Assert.Throws<ImageStorageException>(() => provider.GetRequiredService<IAmazonS3>());
    }

    [Fact]
    public void DependencyInjection_DetectsRuntimeR2TargetChange()
    {
        var values = new Dictionary<string, string?>
        {
            ["ConnectionStrings:DefaultConnection"] = "Host=localhost;Database=test;Username=u;Password=p",
            ["R2:ServiceUrl"] = "https://acc.r2.cloudflarestorage.com",
            ["R2:BucketName"] = "bucket-a",
            ["R2:AccessKeyId"] = "ak",
            ["R2:SecretAccessKey"] = "sk"
        };
        var config = new ConfigurationBuilder().AddInMemoryCollection(values).Build();
        var services = new ServiceCollection();
        services.AddInfrastructureServices(config);
        using var provider = services.BuildServiceProvider();

        config["R2:BucketName"] = "bucket-b";
        using var scope = provider.CreateScope();
        Assert.Throws<ImageStorageException>(() => scope.ServiceProvider.GetRequiredService<IImageStorage>());
    }

    [Fact]
    public void JwtTokenGenerator_UsesDefaultsAndHandlesInvalidExpiryMinutes()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["JwtSettings:Secret"] = "0123456789abcdef0123456789abcdef",
                ["JwtSettings:ExpiryMinutes"] = "not-a-number"
            })
            .Build();
        var generator = new JwtTokenGenerator(config);
        var user = new User { Id = Guid.NewGuid(), Email = "jwt@example.com", FullName = "JWT User", Role = "User" };

        var token = generator.GenerateToken(user);
        var parsed = new JwtSecurityTokenHandler().ReadJwtToken(token);

        parsed.Issuer.Should().Be("AgriVisionAPI");
        parsed.Audiences.Should().Contain("AgriVisionApp");
    }

    [Fact]
    public void GuestPredictionStore_RejectsInvalidTokens()
    {
        using var store = new GuestPredictionStore();
        Assert.Null(store.Find(""));
        Assert.Null(store.Find("too-short"));
        Assert.Null(store.Find(new string('A', 64)));
    }

    #endregion
}
