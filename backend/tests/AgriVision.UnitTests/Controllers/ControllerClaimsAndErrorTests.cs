using System.Security.Claims;
using AgriVision.API.Controllers;
using AgriVision.API.Hubs;
using AgriVision.Application.Common.Interfaces.Authentication;
using AgriVision.Application.Common.Interfaces.Persistence;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.DTOs.Admin;
using AgriVision.Application.DTOs.Auth;
using AgriVision.Application.DTOs.Common;
using AgriVision.Application.DTOs.Disease;
using AgriVision.Application.DTOs.Plant;
using AgriVision.Application.DTOs.PlantDisease;
using AgriVision.Application.DTOs.Prediction;
using AgriVision.Application.DTOs.User;
using AgriVision.Application.Services.Interfaces;
using AgriVision.Domain.Entities;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging;
using Moq;

namespace AgriVision.UnitTests.Controllers;

public class ControllerClaimsAndErrorTests
{
    private static ClaimsPrincipal CreatePrincipal(string? userId = null, string? sid = null, bool useSubClaim = false, bool authenticated = true)
    {
        var claims = new List<Claim>();
        if (userId != null)
            claims.Add(new Claim(useSubClaim ? "sub" : ClaimTypes.NameIdentifier, userId));
        if (sid != null)
            claims.Add(new Claim("sid", sid));
        return new ClaimsPrincipal(authenticated ? new ClaimsIdentity(claims, "TestAuth") : new ClaimsIdentity(claims));
    }

    private static ControllerContext CreateContext(ClaimsPrincipal principal, string? authorizationHeader = null)
    {
        var httpContext = new DefaultHttpContext { User = principal };
        if (authorizationHeader != null)
            httpContext.Request.Headers["Authorization"] = authorizationHeader;
        return new ControllerContext { HttpContext = httpContext };
    }

    private static IFormFile CreateDummyFile() =>
        new FormFile(new MemoryStream([1, 2, 3]), 0, 3, "file", "leaf.jpg") { Headers = new HeaderDictionary(), ContentType = "image/jpeg" };

    private static PredictionResultDto SamplePredictionResult(Guid id)
    {
        var plantId = Guid.NewGuid();
        var diseaseId = Guid.NewGuid();
        return new(
            id,
            "/api/predictions/img",
            null,
            new PlantDiseaseDto(
                Guid.NewGuid(),
                plantId,
                diseaseId,
                "Ca_chua___Khoe_manh",
                0,
                true,
                new PlantDto(plantId, "Tomato", "Cà chua", null, null, true, DateTime.UtcNow),
                new DiseaseDto(diseaseId, "Healthy", "Khỏe mạnh", null, null, null, null, true, DateTime.UtcNow)),
            0.95,
            [],
            DateTime.UtcNow);
    }

    private static UserDto SampleUserDto(Guid id) =>
        new(id, "Test User", "u@example.com", "User", DateTime.UtcNow);

    #region PredictionsController

    [Fact]
    public async Task Predictions_Predict_WithAuthorizationHeaderWhenUnauthenticated_ReturnsChallenge()
    {
        var service = new Mock<IPredictionService>(MockBehavior.Strict);
        var controller = new PredictionsController(service.Object)
        {
            ControllerContext = CreateContext(CreatePrincipal(authenticated: false), "Bearer invalid-token")
        };

        var result = await controller.Predict(new PredictRequest { File = CreateDummyFile() }, CancellationToken.None);

        Assert.IsType<ChallengeResult>(result.Result);
    }

    [Fact]
    public async Task Predictions_Predict_AuthenticatedWithInvalidUserId_ReturnsUnauthorized()
    {
        var service = new Mock<IPredictionService>(MockBehavior.Strict);
        var controller = new PredictionsController(service.Object)
        {
            ControllerContext = CreateContext(CreatePrincipal("not-a-guid"))
        };

        var result = await controller.Predict(new PredictRequest { File = CreateDummyFile() }, CancellationToken.None);

        Assert.IsType<UnauthorizedResult>(result.Result);
    }

    [Fact]
    public async Task Predictions_Predict_AuthenticatedViaSubClaim_ReturnsCreated()
    {
        var userId = Guid.NewGuid();
        var predictionId = Guid.NewGuid();
        var file = CreateDummyFile();
        var service = new Mock<IPredictionService>();
        service.Setup(s => s.PredictAsync(file, userId, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(SamplePredictionResult(predictionId));

        var controller = new PredictionsController(service.Object)
        {
            ControllerContext = CreateContext(CreatePrincipal(userId.ToString(), useSubClaim: true))
        };

        var result = await controller.Predict(new PredictRequest { File = file }, CancellationToken.None);

        var created = Assert.IsType<CreatedAtActionResult>(result.Result);
        created.ActionName.Should().Be(nameof(PredictionsController.GetById));
        created.RouteValues!["id"].Should().Be(predictionId);
    }

    [Fact]
    public async Task Predictions_SaveGuest_InvalidClaim_ReturnsUnauthorized()
    {
        var controller = new PredictionsController(Mock.Of<IPredictionService>())
        {
            ControllerContext = CreateContext(CreatePrincipal("invalid"))
        };

        var result = await controller.SaveGuest(new SaveGuestPredictionRequest("tok"), CancellationToken.None);

        Assert.IsType<UnauthorizedResult>(result.Result);
    }

    [Fact]
    public async Task Predictions_ReadGuestImage_NotFound_SetsSecurityHeadersAndReturnsNotFound()
    {
        var service = new Mock<IPredictionService>();
        service.Setup(s => s.ReadGuestImageAsync("missing", It.IsAny<CancellationToken>()))
            .ReturnsAsync((ImageDownloadResult?)null);
        var controller = new PredictionsController(service.Object)
        {
            ControllerContext = CreateContext(CreatePrincipal(authenticated: false))
        };

        var result = await controller.ReadGuestImage("missing", CancellationToken.None);

        Assert.IsType<NotFoundResult>(result);
        controller.Response.Headers.CacheControl.ToString().Should().Be("no-store");
        controller.Response.Headers["X-Content-Type-Options"].ToString().Should().Be("nosniff");
    }

    [Theory]
    [InlineData(null)]
    [InlineData("not-a-guid")]
    public async Task Predictions_ProtectedActions_MissingOrInvalidUserClaim_ReturnUnauthorized(string? rawClaim)
    {
        var controller = new PredictionsController(Mock.Of<IPredictionService>())
        {
            ControllerContext = CreateContext(CreatePrincipal(rawClaim))
        };

        var id = Guid.NewGuid();
        var imgId = Guid.NewGuid();
        var profileId = Guid.NewGuid();

        Assert.IsType<UnauthorizedResult>((await controller.GetHistory(new PredictionFilterParams())).Result);
        Assert.IsType<UnauthorizedResult>((await controller.GetById(id, CancellationToken.None)).Result);
        Assert.IsType<UnauthorizedResult>(await controller.ReadImage(id, imgId, CancellationToken.None));
        Assert.IsType<UnauthorizedResult>(await controller.AssignProfile(id, new AssignPredictionProfileRequest(profileId), CancellationToken.None));
        Assert.IsType<UnauthorizedResult>(await controller.RemoveProfile(id, profileId, CancellationToken.None));
        Assert.IsType<UnauthorizedResult>(await controller.Delete(id, CancellationToken.None));
    }

    [Fact]
    public async Task Predictions_SubClaimFallback_RoutesAllProtectedActionsToService()
    {
        var userId = Guid.NewGuid();
        var predId = Guid.NewGuid();
        var imgId = Guid.NewGuid();
        var profileId = Guid.NewGuid();
        var service = new Mock<IPredictionService>();
        service.Setup(s => s.GetFilteredHistoryAsync(userId, It.IsAny<PredictionFilterParams>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new PagedResult<PredictionHistoryDto>([], 0, 1, 10));
        service.Setup(s => s.GetPredictionByIdAsync(predId, It.IsAny<CancellationToken>(), userId))
            .ReturnsAsync((PredictionResultDto?)null);
        service.Setup(s => s.ReadImageAsync(predId, imgId, userId, It.IsAny<CancellationToken>()))
            .ReturnsAsync((ImageDownloadResult?)null);
        service.Setup(s => s.AssignProfileAsync(predId, userId, profileId, It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        service.Setup(s => s.RemoveProfileAsync(predId, userId, profileId, It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        service.Setup(s => s.DeletePredictionAsync(predId, userId, false, It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);

        var controller = new PredictionsController(service.Object)
        {
            ControllerContext = CreateContext(CreatePrincipal(userId.ToString(), useSubClaim: true))
        };

        Assert.IsType<OkObjectResult>((await controller.GetHistory(new PredictionFilterParams())).Result);
        Assert.IsType<NotFoundResult>((await controller.GetById(predId, CancellationToken.None)).Result);
        Assert.IsType<NotFoundResult>(await controller.ReadImage(predId, imgId, CancellationToken.None));
        Assert.IsType<NoContentResult>(await controller.AssignProfile(predId, new AssignPredictionProfileRequest(profileId), CancellationToken.None));
        Assert.IsType<NoContentResult>(await controller.RemoveProfile(predId, profileId, CancellationToken.None));
        Assert.IsType<NoContentResult>(await controller.Delete(predId, CancellationToken.None));
    }

    #endregion

    #region TwoFactorController

    [Theory]
    [InlineData(null, false, false)]
    [InlineData("bad-guid", false, false)]
    [InlineData("valid", false, false)]
    [InlineData("valid", true, false)]
    public async Task TwoFactor_AuthorizedEndpoints_ReturnUnauthorizedWhenUserInvalidOrInactive(string? claimMode, bool userExists, bool isActive)
    {
        var userId = Guid.NewGuid();
        var rawClaim = claimMode == "valid" ? userId.ToString() : claimMode;
        var users = new Mock<IUserRepository>();
        users.Setup(r => r.GetByIdAsync(userId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(userExists ? new User { Id = userId, IsActive = isActive } : null);

        var controller = new TwoFactorController(users.Object, Mock.Of<IEmailTwoFactor>(), Mock.Of<IAuthService>())
        {
            ControllerContext = CreateContext(CreatePrincipal(rawClaim, useSubClaim: true))
        };

        Assert.IsType<UnauthorizedResult>(await controller.GetStatus(CancellationToken.None));
        Assert.IsType<UnauthorizedResult>(await controller.BeginSetup(CancellationToken.None, true));
        Assert.IsType<UnauthorizedResult>(await controller.VerifySetup(new EmailChallengeRequest(Guid.NewGuid(), "12345678"), CancellationToken.None, true));
        Assert.IsType<UnauthorizedResult>(await controller.ResendSetup(new ResendChallengeRequest(Guid.NewGuid()), CancellationToken.None, true));
    }

    [Fact]
    public async Task TwoFactor_BeginSetup_ConflictAndDisableBranches()
    {
        var user = new User { Id = Guid.NewGuid(), IsActive = true, EmailTwoFactorEnabled = true };
        var users = new Mock<IUserRepository>();
        users.Setup(r => r.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        var challengeId = Guid.NewGuid();
        var twoFactor = new Mock<IEmailTwoFactor>();
        twoFactor.Setup(t => t.IssueAsync(user, "TwoFactorDisable", It.IsAny<CancellationToken>())).ReturnsAsync(challengeId);
        twoFactor.Setup(t => t.ResendAsync(challengeId, user.Id, "TwoFactorDisable", It.IsAny<CancellationToken>())).ReturnsAsync((Guid?)null);

        var controller = new TwoFactorController(users.Object, twoFactor.Object, Mock.Of<IAuthService>())
        {
            ControllerContext = CreateContext(CreatePrincipal(user.Id.ToString(), useSubClaim: true))
        };

        Assert.IsType<ConflictResult>(await controller.BeginSetup(CancellationToken.None, enabled: true));
        Assert.IsType<OkObjectResult>(await controller.BeginSetup(CancellationToken.None, enabled: false));
        Assert.IsType<BadRequestObjectResult>(await controller.ResendSetup(new ResendChallengeRequest(challengeId), CancellationToken.None, enabled: false));
    }

    [Fact]
    public async Task TwoFactor_VerifyAndResendLogin_InvalidAndValidBranches()
    {
        var challengeId = Guid.NewGuid();
        var user = new User { Id = Guid.NewGuid(), Email = "a@example.com", IsActive = true };
        var twoFactor = new Mock<IEmailTwoFactor>();
        twoFactor.Setup(t => t.VerifyAsync(challengeId, "00000000", null, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync((User?)null);
        twoFactor.Setup(t => t.VerifyAsync(challengeId, "12345678", null, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(user);
        twoFactor.Setup(t => t.ResendAsync(challengeId, null, "TwoFactorLogin", It.IsAny<CancellationToken>()))
            .ReturnsAsync((Guid?)null);

        var auth = new Mock<IAuthService>();
        auth.Setup(a => a.CompleteLoginAsync(user, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AuthResponse("jwt", SampleUserDto(user.Id)));

        var controller = new TwoFactorController(Mock.Of<IUserRepository>(), twoFactor.Object, auth.Object)
        {
            ControllerContext = CreateContext(CreatePrincipal(authenticated: false))
        };

        Assert.IsType<BadRequestObjectResult>(await controller.VerifyLogin(new EmailChallengeRequest(challengeId, "00000000"), CancellationToken.None));
        Assert.IsType<OkObjectResult>(await controller.VerifyLogin(new EmailChallengeRequest(challengeId, "12345678"), CancellationToken.None));
        Assert.IsType<BadRequestObjectResult>(await controller.ResendLogin(new ResendChallengeRequest(challengeId), CancellationToken.None));
    }

    #endregion

    #region AuthController

    [Fact]
    public async Task Auth_Google_ReturnsOkOrAcceptedWhenTwoFactorRequired()
    {
        var user = new User { Id = Guid.NewGuid(), Email = "g@gmail.com" };
        var google = new Mock<IGoogleAccountLogin>();
        google.Setup(g => g.AuthenticateAsync("cred", It.IsAny<CancellationToken>())).ReturnsAsync(user);

        var auth = new Mock<IAuthService>();
        var challengeId = Guid.NewGuid();
        auth.SetupSequence(a => a.LoginAccountAsync(user, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AuthResponse("tok", SampleUserDto(user.Id)))
            .ThrowsAsync(new TwoFactorRequiredException(challengeId));

        var controller = new AuthController(auth.Object)
        {
            ControllerContext = CreateContext(CreatePrincipal(authenticated: false))
        };

        var okResult = await controller.Google(new GoogleLoginRequest("cred"), google.Object, CancellationToken.None);
        Assert.IsType<OkObjectResult>(okResult.Result);

        var acceptedResult = await controller.Google(new GoogleLoginRequest("cred"), google.Object, CancellationToken.None);
        Assert.IsType<AcceptedResult>(acceptedResult.Result);
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData("not-guid", null)]
    public async Task Auth_GetMeAndLogout_InvalidUserClaim_ReturnUnauthorized(string? userClaim, string? sid)
    {
        var controller = new AuthController(Mock.Of<IAuthService>())
        {
            ControllerContext = CreateContext(CreatePrincipal(userClaim, sid))
        };

        Assert.IsType<UnauthorizedResult>((await controller.GetMe(CancellationToken.None)).Result);
        Assert.IsType<UnauthorizedResult>(await controller.Logout(CancellationToken.None));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("not-a-guid")]
    public async Task Auth_Logout_InvalidSidClaim_ReturnsUnauthorized(string? sid)
    {
        var controller = new AuthController(Mock.Of<IAuthService>())
        {
            ControllerContext = CreateContext(CreatePrincipal(Guid.NewGuid().ToString(), sid, useSubClaim: true))
        };

        Assert.IsType<UnauthorizedResult>(await controller.Logout(CancellationToken.None));
    }

    [Fact]
    public async Task Auth_GetMeAndLogout_SubClaimFallback_Succeed()
    {
        var userId = Guid.NewGuid();
        var sid = Guid.NewGuid();
        var auth = new Mock<IAuthService>();
        auth.Setup(a => a.GetCurrentUserAsync(userId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(SampleUserDto(userId));
        auth.Setup(a => a.LogoutAsync(userId, sid, It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);

        var controller = new AuthController(auth.Object)
        {
            ControllerContext = CreateContext(CreatePrincipal(userId.ToString(), sid.ToString(), useSubClaim: true))
        };

        Assert.IsType<OkObjectResult>((await controller.GetMe(CancellationToken.None)).Result);
        Assert.IsType<NoContentResult>(await controller.Logout(CancellationToken.None));
    }

    #endregion

    #region UsersController

    [Fact]
    public async Task Users_MissingOrInvalidClaim_ThrowsUnauthorizedAccessException()
    {
        var controller = new UsersController(Mock.Of<IUserService>(), Mock.Of<IUserAvatarService>(), Mock.Of<IEmailTwoFactor>(), Mock.Of<IUserRepository>())
        {
            ControllerContext = CreateContext(CreatePrincipal("invalid-guid"))
        };

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => controller.GetProfile(CancellationToken.None));
    }

    [Fact]
    public async Task Users_ChangePassword_RejectsMissingOrInvalidCode()
    {
        var userId = Guid.NewGuid();
        var twoFactor = new Mock<IEmailTwoFactor>();
        twoFactor.Setup(t => t.VerifyPasswordChangeAsync(It.IsAny<Guid>(), "12345678", userId, It.IsAny<CancellationToken>()))
            .ReturnsAsync((User?)null);

        var controller = new UsersController(Mock.Of<IUserService>(), Mock.Of<IUserAvatarService>(), twoFactor.Object, Mock.Of<IUserRepository>())
        {
            ControllerContext = CreateContext(CreatePrincipal(userId.ToString(), useSubClaim: true))
        };

        Assert.IsType<BadRequestObjectResult>(await controller.ChangePassword(
            new ChangePasswordRequest("Old1!", "New1!", "New1!", null, "12345678"), CancellationToken.None));

        Assert.IsType<BadRequestObjectResult>(await controller.ChangePassword(
            new ChangePasswordRequest("Old1!", "New1!", "New1!", Guid.NewGuid(), "   "), CancellationToken.None));

        Assert.IsType<BadRequestObjectResult>(await controller.ChangePassword(
            new ChangePasswordRequest("Old1!", "New1!", "New1!", Guid.NewGuid(), "12345678"), CancellationToken.None));
    }

    [Fact]
    public async Task Users_RequestAndResendPasswordChangeCode_ErrorStatusMappings()
    {
        var user = new User { Id = Guid.NewGuid(), IsActive = true };
        var users = new Mock<IUserRepository>();
        users.Setup(r => r.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);

        var twoFactor = new Mock<IEmailTwoFactor>();
        twoFactor.SetupSequence(t => t.IssueAsync(user, "PasswordChange", It.IsAny<CancellationToken>()))
            .ThrowsAsync(new ChallengeCooldownException("Vui lòng đợi 30 giây trước khi gửi lại."))
            .ThrowsAsync(new InvalidOperationException("SMTP chưa cấu hình."))
            .ThrowsAsync(new IOException("Connection reset"));

        var challengeId = Guid.NewGuid();
        twoFactor.SetupSequence(t => t.ResendAsync(challengeId, user.Id, "PasswordChange", It.IsAny<CancellationToken>()))
            .ReturnsAsync((Guid?)null)
            .ThrowsAsync(new ChallengeCooldownException("Vui lòng đợi 30 giây trước khi gửi lại."))
            .ThrowsAsync(new InvalidOperationException("SMTP chưa cấu hình."))
            .ThrowsAsync(new IOException("Connection reset"));

        var controller = new UsersController(Mock.Of<IUserService>(), Mock.Of<IUserAvatarService>(), twoFactor.Object, users.Object)
        {
            ControllerContext = CreateContext(CreatePrincipal(user.Id.ToString()))
        };

        var r429 = Assert.IsType<ObjectResult>(await controller.RequestPasswordChangeCode(CancellationToken.None));
        r429.StatusCode.Should().Be(StatusCodes.Status429TooManyRequests);

        var r503InvalidOp = Assert.IsType<ObjectResult>(await controller.RequestPasswordChangeCode(CancellationToken.None));
        r503InvalidOp.StatusCode.Should().Be(StatusCodes.Status503ServiceUnavailable);

        var r503Unexpected = Assert.IsType<ObjectResult>(await controller.RequestPasswordChangeCode(CancellationToken.None));
        r503Unexpected.StatusCode.Should().Be(StatusCodes.Status503ServiceUnavailable);

        Assert.IsType<BadRequestObjectResult>(await controller.ResendPasswordChangeCode(new ResendCodeRequest(challengeId), CancellationToken.None));

        var resend429 = Assert.IsType<ObjectResult>(await controller.ResendPasswordChangeCode(new ResendCodeRequest(challengeId), CancellationToken.None));
        resend429.StatusCode.Should().Be(StatusCodes.Status429TooManyRequests);

        var resend503InvalidOp = Assert.IsType<ObjectResult>(await controller.ResendPasswordChangeCode(new ResendCodeRequest(challengeId), CancellationToken.None));
        resend503InvalidOp.StatusCode.Should().Be(StatusCodes.Status503ServiceUnavailable);

        var resend503Unexpected = Assert.IsType<ObjectResult>(await controller.ResendPasswordChangeCode(new ResendCodeRequest(challengeId), CancellationToken.None));
        resend503Unexpected.StatusCode.Should().Be(StatusCodes.Status503ServiceUnavailable);
    }

    [Fact]
    public async Task Users_RequestPasswordChangeCode_InactiveUserReturnsUnauthorized()
    {
        var userId = Guid.NewGuid();
        var users = new Mock<IUserRepository>();
        users.Setup(r => r.GetByIdAsync(userId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new User { Id = userId, IsActive = false });

        var controller = new UsersController(Mock.Of<IUserService>(), Mock.Of<IUserAvatarService>(), Mock.Of<IEmailTwoFactor>(), users.Object)
        {
            ControllerContext = CreateContext(CreatePrincipal(userId.ToString()))
        };

        Assert.IsType<UnauthorizedResult>(await controller.RequestPasswordChangeCode(CancellationToken.None));
    }

    [Fact]
    public async Task Users_ReadAvatar_ReturnsNotFoundOrFileWithSecurityHeaders()
    {
        var userId = Guid.NewGuid();
        var avatars = new Mock<IUserAvatarService>();
        avatars.Setup(a => a.ReadAsync(userId, "missing.jpg", It.IsAny<CancellationToken>()))
            .ReturnsAsync((ImageDownloadResult?)null);
        avatars.Setup(a => a.ReadAsync(userId, "ok.jpg", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ImageDownloadResult([9, 8, 7], "image/jpeg"));

        var controller = new UsersController(Mock.Of<IUserService>(), avatars.Object, Mock.Of<IEmailTwoFactor>(), Mock.Of<IUserRepository>())
        {
            ControllerContext = CreateContext(CreatePrincipal(userId.ToString()))
        };

        Assert.IsType<NotFoundResult>(await controller.ReadAvatar("missing.jpg", CancellationToken.None));
        var file = Assert.IsType<FileContentResult>(await controller.ReadAvatar("ok.jpg", CancellationToken.None));
        file.ContentType.Should().Be("image/jpeg");
        controller.Response.Headers.CacheControl.ToString().Should().Be("no-store");
        controller.Response.Headers["X-Content-Type-Options"].ToString().Should().Be("nosniff");
    }

    #endregion

    #region AdminUsersController, AgriculturalProfilesController, SessionNoticePublisher

    [Fact]
    public async Task AdminUsersAndProfiles_MissingClaimThrows_SubClaimSucceeds()
    {
        var adminService = new Mock<IAdminUserService>();
        var adminId = Guid.NewGuid();
        var targetId = Guid.NewGuid();
        adminService.Setup(s => s.SetUserRoleAsync(adminId, targetId, "Admin", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AdminUserListItemDto(targetId, "Target", "t@example.com", "Admin", true, null, DateTime.UtcNow, null, 0));

        var adminBad = new AdminUsersController(adminService.Object) { ControllerContext = CreateContext(CreatePrincipal("bad")) };
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            adminBad.UpdateRole(targetId, new UpdateUserRoleRequest("Admin"), CancellationToken.None));

        var adminSub = new AdminUsersController(adminService.Object) { ControllerContext = CreateContext(CreatePrincipal(adminId.ToString(), useSubClaim: true)) };
        Assert.IsType<OkObjectResult>((await adminSub.UpdateRole(targetId, new UpdateUserRoleRequest("Admin"), CancellationToken.None)).Result);

        var profileService = new Mock<IAgriculturalProfileService>();
        profileService.Setup(s => s.GetByUserIdAsync(adminId, It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);

        var profilesBad = new AgriculturalProfilesController(profileService.Object) { ControllerContext = CreateContext(CreatePrincipal("bad")) };
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => profilesBad.GetAll());

        var profilesSub = new AgriculturalProfilesController(profileService.Object) { ControllerContext = CreateContext(CreatePrincipal(adminId.ToString(), useSubClaim: true)) };
        Assert.IsType<OkObjectResult>((await profilesSub.GetAll()).Result);
    }

    [Fact]
    public async Task SessionNoticePublisher_DeliversAndSwallowsDeliveryExceptions()
    {
        var userId = Guid.NewGuid();
        var sessionId = Guid.NewGuid();
        var clientProxy = new Mock<IClientProxy>();
        clientProxy.Setup(c => c.SendCoreAsync(It.IsAny<string>(), It.IsAny<object?[]>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);

        var clients = new Mock<IHubClients>();
        clients.Setup(c => c.Group(SessionEventsHub.UserGroup(userId))).Returns(clientProxy.Object);
        clients.Setup(c => c.Groups(It.IsAny<IReadOnlyList<string>>())).Returns(clientProxy.Object);

        var hub = new Mock<IHubContext<SessionEventsHub>>();
        hub.SetupGet(h => h.Clients).Returns(clients.Object);
        var logger = new Mock<ILogger<SessionNoticePublisher>>();

        var publisher = new SessionNoticePublisher(hub.Object, logger.Object);

        await publisher.PublishAsync([], SessionNotice.Revoked("test"));
        clients.Verify(c => c.Groups(It.IsAny<IReadOnlyList<string>>()), Times.Never);

        await publisher.PublishAsync([sessionId], SessionNotice.Revoked("admin"));
        await publisher.PublishNotificationsChangedAsync(userId);
        clientProxy.Verify(c => c.SendCoreAsync(SessionEventsHub.NoticeEvent, It.IsAny<object?[]>(), It.IsAny<CancellationToken>()), Times.Once);
        clientProxy.Verify(c => c.SendCoreAsync(SessionEventsHub.DataChangedEvent, It.IsAny<object?[]>(), It.IsAny<CancellationToken>()), Times.Once);

        // Delivery failures must be logged, not rethrown.
        clientProxy.Setup(c => c.SendCoreAsync(It.IsAny<string>(), It.IsAny<object?[]>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("hub down"));

        await publisher.PublishAsync([sessionId], SessionNotice.Locked("locked"));
        await publisher.PublishNotificationsChangedAsync(userId);
    }

    #endregion
}
