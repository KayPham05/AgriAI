using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using AgriVision.ApiTests.Helpers;
using AgriVision.Application.Common.Interfaces.Authentication;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.DTOs.Admin;
using AgriVision.Application.DTOs.AgriculturalProfile;
using AgriVision.Application.DTOs.Auth;
using AgriVision.Application.DTOs.Medicine;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Persistence;
using AgriVision.Infrastructure.Services;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AgriVision.ApiTests.Controllers;

public class EndpointBoundaryAndLimitTests(AgriVisionFactory factory) : IClassFixture<AgriVisionFactory>
{
    private static readonly byte[] MinimalValidPng =
    [
        137, 80, 78, 71, 13, 10, 26, 10,
        0, 0, 0, 13, 73, 72, 68, 82,
        0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0
    ];

    #region Pagination & Query Filter Boundaries

    [Fact]
    public async Task AdminUsers_EnforcesPaginationAndSearchUpperBounds()
    {
        using var admin = factory.CreateClient();
        await ApiTestClient.Admin(admin, factory);

        var maxSearch = Uri.EscapeDataString(new string('a', 150));
        using var exact = await admin.GetAsync($"/api/admin/users?pageNumber=1000000&pageSize=100&search={maxSearch}");
        exact.StatusCode.Should().Be(HttpStatusCode.OK);
        var exactBody = await ApiTestClient.Json(exact);
        exactBody.GetProperty("pageNumber").GetInt32().Should().Be(1000000);
        exactBody.GetProperty("pageSize").GetInt32().Should().Be(100);

        string[] invalidQueries =
        [
            "pageNumber=1000001",
            "pageSize=101",
            $"pageSize={int.MaxValue}",
            $"search={Uri.EscapeDataString(new string('a', 151))}"
        ];

        foreach (var query in invalidQueries)
        {
            using var response = await admin.GetAsync($"/api/admin/users?{query}");
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest, $"query '{query}' should be rejected");
            var body = await ApiTestClient.Json(response);
            body.TryGetProperty("message", out _).Should().BeTrue();
        }
    }

    [Theory]
    [InlineData("/api/admin/images", true)]
    [InlineData("/api/admin/sessions", true)]
    [InlineData("/api/users/notifications", false)]
    public async Task AdminPageQueryEndpoints_EnforceExactAndOverLimitPaginationAndSearch(string route, bool requiresAdmin)
    {
        using var client = factory.CreateClient();
        if (requiresAdmin) await ApiTestClient.Admin(client, factory);
        else await ApiTestClient.Register(client);

        var maxSearch = Uri.EscapeDataString(new string('s', 150));
        using var exact = await client.GetAsync($"{route}?pageNumber=1000000&pageSize=100&search={maxSearch}");
        exact.StatusCode.Should().Be(HttpStatusCode.OK);
        var exactBody = await ApiTestClient.Json(exact);
        exactBody.GetProperty("pageNumber").GetInt32().Should().Be(1000000);
        exactBody.GetProperty("pageSize").GetInt32().Should().Be(100);

        string[] invalidQueries =
        [
            "pageNumber=0",
            "pageNumber=-1",
            "pageNumber=1000001",
            "pageSize=0",
            "pageSize=-1",
            "pageSize=101",
            $"pageSize={int.MaxValue}",
            $"search={Uri.EscapeDataString(new string('s', 151))}"
        ];

        foreach (var query in invalidQueries)
        {
            using var response = await client.GetAsync($"{route}?{query}");
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest, $"{route}?{query} should return 400");
            AssertJsonOrProblemDetails(response);
        }
    }

    [Fact]
    public async Task PredictionsHistory_EnforcesPaginationUpperBoundsOverflowAndDateRangeBoundaries()
    {
        using var client = factory.CreateClient();
        await ApiTestClient.Register(client);

        using var valid = await client.GetAsync("/api/predictions?pageNumber=1000000&pageSize=100&fromDate=2026-12-10&toDate=2026-12-10");
        valid.StatusCode.Should().Be(HttpStatusCode.OK);
        var validBody = await ApiTestClient.Json(valid);
        validBody.GetProperty("pageNumber").GetInt32().Should().Be(1000000);
        validBody.GetProperty("pageSize").GetInt32().Should().Be(100);

        string[] invalidQueries =
        [
            "pageNumber=0",
            "pageNumber=-1",
            "pageNumber=1000001",
            "pageSize=0",
            "pageSize=-1",
            "pageSize=101",
            $"pageSize={int.MaxValue}",
            "pageNumber=30000000&pageSize=100",
            "fromDate=2026-12-11&toDate=2026-12-10"
        ];

        foreach (var query in invalidQueries)
        {
            using var response = await client.GetAsync($"/api/predictions?{query}");
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest, $"predictions query '{query}' should return 400");
            AssertJsonOrProblemDetails(response);
        }
    }

    [Theory]
    [InlineData("/api/admin/audit-logs")]
    [InlineData("/api/admin/users/audit-logs")]
    public async Task AdminAuditLogs_EnforcePaginationUpperBoundsAndPreventOverflow(string route)
    {
        using var admin = factory.CreateClient();
        await ApiTestClient.Admin(admin, factory);

        using var exact = await admin.GetAsync($"{route}?pageNumber=1000000&pageSize=1000");
        exact.StatusCode.Should().Be(HttpStatusCode.OK);
        var exactBody = await ApiTestClient.Json(exact);
        exactBody.GetProperty("pageNumber").GetInt32().Should().Be(1000000);
        exactBody.GetProperty("pageSize").GetInt32().Should().Be(1000);

        string[] invalidQueries =
        [
            "pageNumber=1000001",
            "pageSize=1001",
            $"pageSize={int.MaxValue}",
            "pageNumber=30000000&pageSize=100"
        ];

        foreach (var query in invalidQueries)
        {
            using var response = await admin.GetAsync($"{route}?{query}");
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest, $"{route}?{query} should return 400");
            AssertJsonOrProblemDetails(response);
        }
    }

    [Theory]
    [InlineData("/api/admin/medicines", true)]
    [InlineData("/api/medicines", false)]
    [InlineData("/api/admin/knowledge-documents", true)]
    [InlineData("/api/knowledge-documents", false)]
    public async Task CatalogFilterEndpoints_EnforceSearchLengthPageOverflowAndEmptyGuids(string route, bool requiresAdmin)
    {
        using var client = factory.CreateClient();
        if (requiresAdmin) await ApiTestClient.Admin(client, factory);

        var maxSearch = Uri.EscapeDataString(new string('c', 200));
        using var exactSearch = await client.GetAsync($"{route}?pageNumber=1&pageSize=100&search={maxSearch}");
        exactSearch.StatusCode.Should().Be(HttpStatusCode.OK);

        // (21474837 - 1) * 100 = 2_147_483_600 <= int.MaxValue (2_147_483_647) -> accepted
        using var exactOffset = await client.GetAsync($"{route}?pageNumber=21474837&pageSize=100");
        exactOffset.StatusCode.Should().Be(HttpStatusCode.OK);

        // (21474838 - 1) * 100 = 2_147_483_700 > int.MaxValue -> rejected with 400
        string[] invalidQueries =
        [
            $"search={Uri.EscapeDataString(new string('c', 201))}",
            "pageSize=101",
            $"pageSize={int.MaxValue}",
            "pageNumber=21474838&pageSize=100",
            $"plantId={Guid.Empty}",
            $"diseaseId={Guid.Empty}"
        ];

        foreach (var query in invalidQueries)
        {
            using var response = await client.GetAsync($"{route}?{query}");
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest, $"{route}?{query} should return 400");
            AssertJsonOrProblemDetails(response);
        }
    }

    #endregion

    #region String Length & Payload Field Boundaries

    [Fact]
    public async Task GoogleLogin_EnforcesCredentialLengthBoundary_BeforeCallingAuthenticator()
    {
        var googleDouble = new GoogleAccountLoginDouble();
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IGoogleAccountLogin>();
            services.AddSingleton<IGoogleAccountLogin>(googleDouble);
        }));
        using var client = app.CreateClient();

        using var empty = await client.PostAsJsonAsync("/api/auth/google", new { credential = "" });
        empty.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        AssertJsonOrProblemDetails(empty);

        using var overLimit = await client.PostAsJsonAsync("/api/auth/google", new { credential = new string('g', 8193) });
        overLimit.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        AssertJsonOrProblemDetails(overLimit);
        googleDouble.Calls.Should().Be(0);

        using var atLimit = await client.PostAsJsonAsync("/api/auth/google", new { credential = new string('g', 8192) });
        atLimit.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        googleDouble.Calls.Should().Be(1);
    }

    [Theory]
    [InlineData(false, HttpStatusCode.Conflict, "GOOGLE_LINK_PASSWORD_REQUIRED")]
    [InlineData(true, HttpStatusCode.TooManyRequests, "LOGIN_LOCKED")]
    public async Task GoogleLogin_ReportsPasswordProofAndLockoutSeparately(bool locked, HttpStatusCode status, string code)
    {
        var authenticator = new GoogleAccountLoginDouble(locked
            ? new LoginLockedException(30)
            : new GoogleLinkPasswordRequiredException());
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IGoogleAccountLogin>();
            services.AddSingleton<IGoogleAccountLogin>(authenticator);
        }));
        using var client = app.CreateClient();
        using var response = await client.PostAsJsonAsync("/api/auth/google", new { credential = "synthetic-google-token" });

        response.StatusCode.Should().Be(status);
        (await ApiTestClient.Json(response)).GetProperty("code").GetString().Should().Be(code);
        if (locked) response.Headers.RetryAfter?.Delta.Should().Be(TimeSpan.FromSeconds(30));
    }

    [Fact]
    public async Task PasswordRecovery_EnforcesEmailCodeAndPasswordLengthAndUtf8ByteBoundaries()
    {
        var recoveryDouble = new PasswordRecoveryDouble();
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IPasswordRecovery>();
            services.AddSingleton<IPasswordRecovery>(recoveryDouble);
        }));
        using var client = app.CreateClient();

        // 255-char email (over StringLength(254))
        var overEmail = new string('a', 243) + "@example.com"; // 243 + 12 = 255
        overEmail.Length.Should().Be(255);
        using var overEmailResponse = await client.PostAsJsonAsync("/api/auth/forgot-password", new { email = overEmail });
        overEmailResponse.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        AssertJsonOrProblemDetails(overEmailResponse);
        recoveryDouble.RequestCalls.Should().Be(0);

        // Verify code format boundaries (7 digits, 9 digits, non-digits)
        foreach (var badCode in new[] { "1234567", "123456789", "1234567a" })
        {
            using var verifyBad = await client.PostAsJsonAsync("/api/auth/reset-password/verify", new { code = badCode });
            verifyBad.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            AssertJsonOrProblemDetails(verifyBad);
        }
        recoveryDouble.VerifyCalls.Should().Be(0);

        // Reset password: under 6 chars (5), over 72 chars (73), and <= 72 chars but > 72 UTF-8 bytes
        using var underPassword = await client.PostAsJsonAsync("/api/auth/reset-password", new { code = "12345678", password = "12345" });
        underPassword.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        using var overPassword = await client.PostAsJsonAsync("/api/auth/reset-password", new { code = "12345678", password = new string('A', 73) });
        overPassword.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // 40 Vietnamese 'ệ' chars = Length 40 (passes StringLength(72)), but 120 UTF-8 bytes (> 72)
        using var overUtf8Bytes = await client.PostAsJsonAsync("/api/auth/reset-password", new { code = "12345678", password = new string('ệ', 40) });
        overUtf8Bytes.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ApiTestClient.Json(overUtf8Bytes)).GetProperty("message").GetString()
            .Should().Be("Mật khẩu vượt quá độ dài cho phép.");
        recoveryDouble.ResetCalls.Should().Be(0);

        // Exact 72 ASCII bytes passes validation and reaches recovery service
        using var exactPassword = await client.PostAsJsonAsync("/api/auth/reset-password", new { code = "12345678", password = new string('A', 72) });
        exactPassword.StatusCode.Should().Be(HttpStatusCode.NoContent);
        recoveryDouble.ResetCalls.Should().Be(1);
    }

    [Fact]
    public async Task AgriculturalProfile_EnforcesDescriptionMaxLengthBoundary_WithoutSideEffects()
    {
        using var client = factory.CreateClient();
        var auth = await ApiTestClient.Register(client);

        // Whitespace-only description normalizes to null
        using var createdWhitespace = await client.PostAsJsonAsync("/api/agricultural-profiles",
            new CreateAgriculturalProfileRequest("Vườn Biên", "   \t\r\n  "));
        createdWhitespace.StatusCode.Should().Be(HttpStatusCode.Created);
        var createdDto = (await createdWhitespace.Content.ReadFromJsonAsync<AgriculturalProfileDto>())!;
        createdDto.Description.Should().BeNull();

        // Exact 2000-char description (after trimming outer whitespace) is accepted on update
        var maxDescription = new string('m', 2000);
        using var updatedExact = await client.PutAsJsonAsync($"/api/agricultural-profiles/{createdDto.Id}",
            new UpdateAgriculturalProfileRequest("Vườn Biên", $"  {maxDescription}  "));
        updatedExact.StatusCode.Should().Be(HttpStatusCode.OK);
        var updatedDto = (await updatedExact.Content.ReadFromJsonAsync<AgriculturalProfileDto>())!;
        updatedDto.Description.Should().Be(maxDescription);

        // Over-limit description (2001 chars) on create is rejected without persisting a new row
        using var failedCreate = await client.PostAsJsonAsync("/api/agricultural-profiles",
            new CreateAgriculturalProfileRequest("Vườn Quá Dài", new string('d', 2001)));
        failedCreate.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        AssertJsonOrProblemDetails(failedCreate);

        // Over-limit description (2001 chars) and over-limit name (151 chars) on update leave persisted record intact
        using var failedDescUpdate = await client.PutAsJsonAsync($"/api/agricultural-profiles/{createdDto.Id}",
            new UpdateAgriculturalProfileRequest("Vườn Đổi Tên", new string('d', 2001)));
        failedDescUpdate.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        AssertJsonOrProblemDetails(failedDescUpdate);

        using var failedNameUpdate = await client.PutAsJsonAsync($"/api/agricultural-profiles/{createdDto.Id}",
            new UpdateAgriculturalProfileRequest(new string('n', 151), "Should not persist"));
        failedNameUpdate.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.AgriculturalProfiles.CountAsync(p => p.UserId == auth.User.Id)).Should().Be(1);
        }

        using var fetched = await client.GetAsync($"/api/agricultural-profiles/{createdDto.Id}");
        fetched.StatusCode.Should().Be(HttpStatusCode.OK);
        var persisted = (await fetched.Content.ReadFromJsonAsync<AgriculturalProfileDto>())!;
        persisted.Name.Should().Be("Vườn Biên");
        persisted.Description.Should().Be(maxDescription);
    }

    [Fact]
    public async Task AdminMedicines_EnforcesFieldLengthRequiredTextAndSourceUrlBoundaries_WithoutSideEffects()
    {
        using var admin = factory.CreateClient();
        await ApiTestClient.Admin(admin, factory);

        // Exact 200-char ProductName is accepted
        var exactName = ("Med_" + Guid.NewGuid().ToString("N")).PadRight(200, 'x');
        using var created = await admin.PostAsJsonAsync("/api/admin/medicines", new CreateMedicineRequest(
            exactName, "Mancozeb 80%", "Trừ nấm lá", "https://example.test/label", "Đeo găng tay.", "Nhãn chuẩn."));
        created.StatusCode.Should().Be(HttpStatusCode.Created);
        var createdMedicine = (await created.Content.ReadFromJsonAsync<MedicineDto>())!;
        createdMedicine.ProductName.Should().Be(exactName);

        int countBefore;
        Guid diseasePairId;
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            countBefore = await db.Medicines.CountAsync();
            diseasePairId = await db.PlantDiseases
                .Where(pd => pd.IsActive && pd.Plant.IsActive && pd.Disease.IsActive)
                .Select(pd => pd.Id)
                .FirstAsync();
        }

        CreateMedicineRequest[] invalidCreates =
        [
            new(new string('p', 201), "Mancozeb", "Target", "https://example.test/ok", "Warn", "Ref"),
            new("Valid Med", "   ", "Target", "https://example.test/ok", "Warn", "Ref"),
            new("Valid Med", "Mancozeb", "Target", "https://example.test/ok", "   ", "Ref"),
            new("Valid Med", "Mancozeb", "Target", "https://example.test/ok", "Warn", "   "),
            new("Valid Med", "Mancozeb", "Target", "/relative/url", "Warn", "Ref"),
            new("Valid Med", "Mancozeb", "Target", "ftp://example.test/label", "Warn", "Ref"),
            new("Valid Med", "Mancozeb", "Target", "javascript:alert(1)", "Warn", "Ref"),
            new("Valid Med", "Mancozeb", "Target", "https://user:secret@example.test/label", "Warn", "Ref")
        ];

        foreach (var payload in invalidCreates)
        {
            using var response = await admin.PostAsJsonAsync("/api/admin/medicines", payload);
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            AssertJsonOrProblemDetails(response);
        }

        // Invalid update leaves persisted medicine unchanged
        using var badUpdate = await admin.PutAsJsonAsync($"/api/admin/medicines/{createdMedicine.Id}",
            new UpdateMedicineRequest(new string('u', 201), "NewIng", "NewTarget", "https://example.test/new", "NewWarn", "NewRef"));
        badUpdate.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Blank LabelDirections rejected without creating MedicineUse
        using var badUse = await admin.PutAsJsonAsync($"/api/admin/medicines/{createdMedicine.Id}/uses/{diseasePairId}",
            new AssignMedicineUseRequest("   "));
        badUse.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.Medicines.CountAsync()).Should().Be(countBefore);
            var persisted = await db.Medicines.Include(m => m.Uses).SingleAsync(m => m.Id == createdMedicine.Id);
            persisted.ProductName.Should().Be(exactName);
            persisted.Uses.Should().BeEmpty();
        }
    }

    [Fact]
    public async Task AdminWarningsAndLockReason_EnforceLengthBoundaries_WithoutSideEffects()
    {
        using var admin = factory.CreateClient();
        using var member = factory.CreateClient();
        await ApiTestClient.Admin(admin, factory);
        var memberAuth = await ApiTestClient.Register(member);

        // Create one stored prediction image for the member so we can test WarnImage too
        using var predForm = MultipartPng(MinimalValidPng, "leaf.png");
        using var predRes = await member.PostAsync("/api/predictions", predForm);
        predRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var predBody = await ApiTestClient.Json(predRes);
        var imageId = predBody.GetProperty("images")[0].GetProperty("id").GetGuid();

        int noticesBefore;
        int auditsBefore;
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            noticesBefore = await db.UserNotifications.CountAsync(n => n.UserId == memberAuth.User.Id);
            auditsBefore = await db.AdminAuditLogs.CountAsync(a => a.TargetUserId == memberAuth.User.Id);
        }

        // Invalid warnings (empty, whitespace-only, 1001 chars) on both user & image endpoints
        foreach (var badMessage in new[] { "", "   ", new string('w', 1001) })
        {
            using var warnUserBad = await admin.PostAsJsonAsync($"/api/admin/users/{memberAuth.User.Id}/warnings", new WarningRequest(badMessage));
            warnUserBad.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            AssertJsonOrProblemDetails(warnUserBad);

            using var warnImageBad = await admin.PostAsJsonAsync($"/api/admin/images/{imageId}/warnings", new WarningRequest(badMessage));
            warnImageBad.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            AssertJsonOrProblemDetails(warnImageBad);
        }

        // Over-limit lock reason (501 chars) rejected without deactivating user
        using var badLock = await admin.PutAsJsonAsync($"/api/admin/users/{memberAuth.User.Id}/status",
            new UpdateUserStatusRequest(false, new string('r', 501)));
        badLock.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        AssertJsonOrProblemDetails(badLock);

        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.UserNotifications.CountAsync(n => n.UserId == memberAuth.User.Id)).Should().Be(noticesBefore);
            (await db.AdminAuditLogs.CountAsync(a => a.TargetUserId == memberAuth.User.Id)).Should().Be(auditsBefore);
            (await db.Users.AsNoTracking().SingleAsync(u => u.Id == memberAuth.User.Id)).IsActive.Should().BeTrue();
        }

        // Exact 1000-char warnings accepted on both user & image endpoints
        var maxWarning = new string('w', 1000);
        using var warnUserOk = await admin.PostAsJsonAsync($"/api/admin/users/{memberAuth.User.Id}/warnings", new WarningRequest(maxWarning));
        warnUserOk.StatusCode.Should().Be(HttpStatusCode.NoContent);

        using var warnImageOk = await admin.PostAsJsonAsync($"/api/admin/images/{imageId}/warnings", new WarningRequest(maxWarning));
        warnImageOk.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Exact 500-char lock reason accepted
        var maxReason = new string('r', 500);
        using var okLock = await admin.PutAsJsonAsync($"/api/admin/users/{memberAuth.User.Id}/status",
            new UpdateUserStatusRequest(false, maxReason));
        okLock.StatusCode.Should().Be(HttpStatusCode.OK);
        var lockedUser = await ApiTestClient.Json(okLock);
        lockedUser.GetProperty("isActive").GetBoolean().Should().BeFalse();
        lockedUser.GetProperty("lockReason").GetString().Should().Be(maxReason);
    }

    #endregion

    #region File Size Exact-Max & Kestrel RequestSizeLimit Boundaries

    [Fact]
    public async Task AvatarUpload_AcceptsExact15MiBPng_AndKestrelRejectsTotalBodyOver16MiB()
    {
        await using var fixture = new KestrelFactory();
        await fixture.InitializeAsync();
        var storage = new StorageDouble();
        using var app = fixture.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IImageStorage>();
            services.AddSingleton<IImageStorage>(storage);
        }));
        using var bootstrap = app.CreateClient();
        using var client = new HttpClient { BaseAddress = fixture.Address, Timeout = TimeSpan.FromSeconds(30) };
        await ApiTestClient.Register(client);

        // Over 16 MiB total multipart request rejected at Kestrel layer before storage upload
        using var oversized = MultipartPng(MinimalValidPng, "avatar.png");
        for (var i = 0; i < 17; i++)
            oversized.Add(new StringContent(new string('x', 1024 * 1024)), "pad" + i);
        using var overRequest = new HttpRequestMessage(HttpMethod.Post, "/api/users/avatar") { Content = oversized };
        overRequest.Headers.ExpectContinue = true;
        using var overResponse = await client.SendAsync(overRequest, HttpCompletionOption.ResponseHeadersRead);
        overResponse.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var diagnostic = await overResponse.Content.ReadAsStringAsync();
        diagnostic.Should().ContainEquivalentOf("request body too large").And.Contain("16777216");
        storage.Uploads.Should().Be(0);

        using var profileBefore = await client.GetAsync("/api/users/profile");
        (await ApiTestClient.Json(profileBefore)).GetProperty("avatarUrl").ValueKind.Should().Be(JsonValueKind.Null);

        // Exact 15 MiB valid PNG accepted and stored verbatim
        var exactBytes = PaddedPng(15 * 1024 * 1024);
        using var exactForm = MultipartPng(exactBytes, "exact15mb.png");
        using var exactResponse = await client.PostAsync("/api/users/avatar", exactForm);
        exactResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        storage.Uploads.Should().Be(1);
        storage.Objects.Values.Single().Length.Should().Be(15 * 1024 * 1024);
        (await ApiTestClient.Json(exactResponse)).GetProperty("avatarUrl").GetString().Should().NotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task CatalogImageUpload_AcceptsExact5MiBPng_AndKestrelRejectsTotalBodyOverLimit()
    {
        await using var fixture = new KestrelFactory();
        await fixture.InitializeAsync();
        var storage = new StorageDouble();
        using var app = fixture.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IImageStorage>();
            services.AddSingleton<IImageStorage>(storage);
        }));
        using var bootstrap = app.CreateClient();
        using var admin = new HttpClient { BaseAddress = fixture.Address, Timeout = TimeSpan.FromSeconds(30) };
        await ApiTestClient.Admin(admin, fixture);

        Guid plantId;
        string? initialImageKey;
        await using (var scope = app.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var plant = await db.Plants.AsNoTracking().FirstAsync();
            plantId = plant.Id;
            initialImageKey = plant.ImageKey;
        }

        // Over CatalogImageService.MaxBytes + 65536 (5_308_416 bytes) rejected at Kestrel layer before storage upload
        using var oversized = MultipartPng(MinimalValidPng, "plant.png");
        for (var i = 0; i < 6; i++)
            oversized.Add(new StringContent(new string('x', 1024 * 1024)), "pad" + i);
        using var overRequest = new HttpRequestMessage(HttpMethod.Put, $"/api/catalog/plants/{plantId}/image") { Content = oversized };
        overRequest.Headers.ExpectContinue = true;
        using var overResponse = await admin.SendAsync(overRequest, HttpCompletionOption.ResponseHeadersRead);
        overResponse.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var diagnostic = await overResponse.Content.ReadAsStringAsync();
        diagnostic.Should().ContainEquivalentOf("request body too large").And.Contain((CatalogImageService.MaxBytes + 65536).ToString());
        storage.Uploads.Should().Be(0);

        await using (var scope = app.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.Plants.AsNoTracking().SingleAsync(p => p.Id == plantId)).ImageKey.Should().Be(initialImageKey);
        }

        // Exact 5 MiB valid PNG accepted and stored verbatim
        var exactBytes = PaddedPng(CatalogImageService.MaxBytes);
        using var exactForm = MultipartPng(exactBytes, "exact5mb.png");
        using var exactResponse = await admin.PutAsync($"/api/catalog/plants/{plantId}/image", exactForm);
        exactResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        storage.Uploads.Should().Be(1);
        storage.Objects.Values.Single().Length.Should().Be(CatalogImageService.MaxBytes);
    }

    #endregion

    #region Rate Limiting Policies ("auth" & "account-challenges")

    [Fact]
    public async Task AuthRateLimitPolicy_RejectsSecondRegisterWith429AndRetryAfter_WithoutCreatingUser()
    {
        using var app = factory.WithWebHostBuilder(builder =>
            builder.UseSetting("TrafficLimits:AuthRequestsPerMinute", "1"));
        using var client = app.CreateClient();

        var firstEmail = $"rl_reg1_{Guid.NewGuid():N}@example.test";
        var secondEmail = $"rl_reg2_{Guid.NewGuid():N}@example.test";

        using var first = await client.PostAsJsonAsync("/api/auth/register",
            new RegisterRequest("Rate Limit 1", firstEmail, ApiTestClient.Password));
        first.StatusCode.Should().Be(HttpStatusCode.OK);

        using var second = await client.PostAsJsonAsync("/api/auth/register",
            new RegisterRequest("Rate Limit 2", secondEmail, ApiTestClient.Password));
        second.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        second.Headers.RetryAfter.Should().NotBeNull();
        (await ApiTestClient.Json(second)).GetProperty("message").GetString()
            .Should().Be("Too many requests. Please try again later.");

        await using var scope = app.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.Users.AnyAsync(u => u.Email == secondEmail)).Should().BeFalse();
    }

    [Fact]
    public async Task AuthRateLimitPolicy_RejectsSecondLoginWith429AndRetryAfter()
    {
        // Register user first using the unrestricted fixture host
        using var setupClient = factory.CreateClient();
        var auth = await ApiTestClient.Register(setupClient);

        // Start a rate-limited host sharing the same DB container
        using var app = factory.WithWebHostBuilder(builder =>
            builder.UseSetting("TrafficLimits:AuthRequestsPerMinute", "1"));
        using var client = app.CreateClient();

        using var first = await client.PostAsJsonAsync("/api/auth/login",
            new LoginRequest(auth.User.Email, ApiTestClient.Password));
        first.StatusCode.Should().Be(HttpStatusCode.OK);

        using var second = await client.PostAsJsonAsync("/api/auth/login",
            new LoginRequest(auth.User.Email, ApiTestClient.Password));
        second.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        second.Headers.RetryAfter.Should().NotBeNull();
        (await ApiTestClient.Json(second)).GetProperty("message").GetString()
            .Should().Be("Too many requests. Please try again later.");
    }

    [Fact]
    public async Task AccountChallengesRateLimitPolicy_RejectsOverLimitForgotPasswordAndTwoFactorLogin_With429AndNoSideEffects()
    {
        var recoveryDouble = new PasswordRecoveryDouble();
        // Non-Testing environment disables the Testing-only 10_000 floor in Program.cs
        using var forgotApp = factory.WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Development");
            builder.UseSetting("TrafficLimits:AccountChallengesPerMinute", "1");
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IPasswordRecovery>();
                services.AddSingleton<IPasswordRecovery>(recoveryDouble);
            });
        });
        using var forgotClient = forgotApp.CreateClient();

        using var firstForgot = await forgotClient.PostAsJsonAsync("/api/auth/forgot-password",
            new { email = "limit@example.test" });
        firstForgot.StatusCode.Should().Be(HttpStatusCode.Accepted);
        recoveryDouble.RequestCalls.Should().Be(1);

        using var secondForgot = await forgotClient.PostAsJsonAsync("/api/auth/forgot-password",
            new { email = "limit@example.test" });
        secondForgot.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        secondForgot.Headers.RetryAfter.Should().NotBeNull();
        (await ApiTestClient.Json(secondForgot)).GetProperty("message").GetString()
            .Should().Be("Too many requests. Please try again later.");
        recoveryDouble.RequestCalls.Should().Be(1);

        // Two-factor login endpoint under the same "account-challenges" policy
        using var twoFactorApp = factory.WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Development");
            builder.UseSetting("TrafficLimits:AccountChallengesPerMinute", "1");
        });
        using var twoFactorClient = twoFactorApp.CreateClient();

        using var firstTwoFactor = await twoFactorClient.PostAsJsonAsync("/api/auth/two-factor/login",
            new { challengeId = Guid.NewGuid(), code = "12345678" });
        firstTwoFactor.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        using var secondTwoFactor = await twoFactorClient.PostAsJsonAsync("/api/auth/two-factor/login",
            new { challengeId = Guid.NewGuid(), code = "12345678" });
        secondTwoFactor.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        secondTwoFactor.Headers.RetryAfter.Should().NotBeNull();
        (await ApiTestClient.Json(secondTwoFactor)).GetProperty("message").GetString()
            .Should().Be("Too many requests. Please try again later.");
    }

    #endregion

    #region Helpers & Doubles

    private static byte[] PaddedPng(int exactSize)
    {
        var bytes = new byte[exactSize];
        MinimalValidPng.CopyTo(bytes, 0);
        return bytes;
    }

    private static MultipartFormDataContent MultipartPng(byte[] bytes, string fileName)
    {
        var form = new MultipartFormDataContent();
        var content = new ByteArrayContent(bytes);
        content.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(content, "file", fileName);
        return form;
    }

    private static void AssertJsonOrProblemDetails(HttpResponseMessage response)
    {
        response.Content.Headers.ContentType.Should().NotBeNull();
        response.Content.Headers.ContentType!.MediaType.Should()
            .Match(type => type == "application/json" || type == "application/problem+json");
    }

    private sealed class GoogleAccountLoginDouble(Exception? failure = null) : IGoogleAccountLogin
    {
        public int Calls;

        public Task<User> AuthenticateAsync(string credential, string currentPassword, CancellationToken cancellationToken) =>
            AuthenticateAsync(credential, cancellationToken);

        public Task<User> AuthenticateAsync(string credential, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref Calls);
            throw failure ?? new UnauthorizedAccessException("Synthetic invalid Google token.");
        }
    }

    private sealed class PasswordRecoveryDouble : IPasswordRecovery
    {
        public int RequestCalls;
        public int VerifyCalls;
        public int ResetCalls;

        public Task RequestAsync(string email, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref RequestCalls);
            return Task.CompletedTask;
        }

        public Task<bool> VerifyAsync(string code, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref VerifyCalls);
            return Task.FromResult(true);
        }

        public Task<bool> ResetAsync(string code, string password, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref ResetCalls);
            return Task.FromResult(true);
        }
    }

    #endregion
}
