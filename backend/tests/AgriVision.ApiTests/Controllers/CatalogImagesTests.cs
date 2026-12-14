using System.Net;
using System.Net.Http.Headers;
using AgriVision.ApiTests.Helpers;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Persistence;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AgriVision.ApiTests.Controllers;

public class CatalogImagesTests(AgriVisionFactory factory) : IClassFixture<AgriVisionFactory>
{
    private static readonly byte[] Png = Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=");

    private static MultipartFormDataContent FileBody(byte[] bytes, string contentType = "image/png")
    {
        var body = new MultipartFormDataContent();
        var file = new ByteArrayContent(bytes);
        file.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        body.Add(file, "file", "catalog.png");
        return body;
    }

    private static async Task<Guid> AddRecord(IServiceProvider services, string kind, string? imageKey = null)
    {
        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var id = Guid.NewGuid();
        if (kind == "plants") db.Plants.Add(new Plant { Id = id, Name = $"Image_{id:N}", ImageKey = imageKey });
        else db.Diseases.Add(new Disease { Id = id, Name = $"Image_{id:N}", ImageKey = imageKey });
        await db.SaveChangesAsync();
        return id;
    }

    [Theory]
    [InlineData("plants", "tomato-plant.jpg", "image/jpeg")]
    [InlineData("diseases", "tomato-bacterial-spot.webp", "image/webp")]
    public async Task TomatoReferences_UseR2AndCanBeReplacedWithoutDeletingSharedObjects(
        string kind, string bundledFile, string contentType)
    {
        var storage = new StorageDouble();
        await using var host = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<IImageStorage>();
            services.AddSingleton<IImageStorage>(storage);
        }));
        using var admin = host.CreateClient();
        using var guest = host.CreateClient();
        await ApiTestClient.Admin(admin, factory);
        var key = $"bundled/catalog/v1/{bundledFile}";
        var id = await AddRecord(host.Services, kind, key);
        var path = $"/api/catalog/{kind}/{id:D}/image";
        var storageKey = "category/tomato/reference/v1/" + bundledFile;
        byte[] referenceBytes = [1, 2, 3];
        (await guest.GetAsync(path)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        storage.Objects[storageKey] = referenceBytes;

        using var detail = await guest.GetAsync($"/api/{kind}/{id:D}");
        var bundledUrl = (await ApiTestClient.Json(detail)).GetProperty("imageUrl").GetString();
        bundledUrl.Should().Be($"{path}?v={bundledFile}");
        using var bundled = await guest.GetAsync(bundledUrl);
        bundled.StatusCode.Should().Be(HttpStatusCode.OK);
        bundled.Content.Headers.ContentType!.MediaType.Should().Be(contentType);
        (await bundled.Content.ReadAsByteArrayAsync()).Should().Equal(referenceBytes);

        using var body = FileBody(Png);
        using var upload = await admin.PutAsync(path, body);
        upload.StatusCode.Should().Be(HttpStatusCode.OK);
        var uploadedUrl = (await ApiTestClient.Json(upload)).GetProperty("imageUrl").GetString();
        uploadedUrl.Should().NotBe(bundledUrl);
        using var uploaded = await guest.GetAsync(uploadedUrl);
        (await uploaded.Content.ReadAsByteArrayAsync()).Should().Equal(Png);
        storage.DeleteRequests.Should().BeEmpty();
        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.PendingImageUploads.AnyAsync(entry => entry.Key == key)).Should().BeFalse();
    }

    [Fact]
    [Trait("ApiCase", "catalog.permanent-delete.image_cleanup")]
    public Task DeletePlant_RemovesItsImageAndCleanupJournal() =>
        AssertPlantDeletionWithImage(storageFails: false);

    [Fact]
    [Trait("ApiCase", "catalog.permanent-delete.image_cleanup_retry")]
    public Task DeletePlant_FailedObjectRemovalLeavesOneCleanupEntry() =>
        AssertPlantDeletionWithImage(storageFails: true);

    private async Task AssertPlantDeletionWithImage(bool storageFails)
    {
        var storage = new StorageDouble { FailDelete = storageFails };
        await using var host = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<IImageStorage>();
            services.AddSingleton<IImageStorage>(storage);
        }));
        using var admin = host.CreateClient();
        var actor = await ApiTestClient.Admin(admin, factory);
        var id = await AddRecord(host.Services, "plants");
        using var image = FileBody(Png);
        using var upload = await admin.PutAsync($"/api/catalog/plants/{id:D}/image", image);
        upload.StatusCode.Should().Be(HttpStatusCode.OK);

        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var key = await db.Plants.Where(plant => plant.Id == id).Select(plant => plant.ImageKey).SingleAsync();
        key.Should().NotBeNullOrWhiteSpace();
        storage.Objects.Keys.Should().Equal(key!);
        storage.Objects[key!].Should().Equal(Png);
        (await db.PendingImageUploads.CountAsync(item => item.Key == key)).Should().Be(0);

        (bool PlantExists, bool HasCleanupEntry)? stateAtDelete = null;
        storage.BeforeDeleteAsync = async (deleteKey, ct) =>
        {
            await using var observerScope = host.Services.CreateAsyncScope();
            var observer = observerScope.ServiceProvider.GetRequiredService<AppDbContext>();
            stateAtDelete = (
                await observer.Plants.AnyAsync(plant => plant.Id == id, ct),
                await observer.PendingImageUploads.AnyAsync(item => item.Key == deleteKey, ct));
        };

        using var response = await admin.DeleteAsync($"/api/admin/catalog/plants/{id:D}");
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await response.Content.ReadAsStringAsync()).Should().BeEmpty();
        stateAtDelete.Should().Be((PlantExists: false, HasCleanupEntry: true),
            "the catalog deletion and cleanup intent must be committed before the storage call");
        (await db.Plants.AnyAsync(plant => plant.Id == id)).Should().BeFalse();
        var action = $"DeleteCatalog_plants_{id:D}";
        var audit = await db.AdminAuditLogs.Where(item => item.Action == action).ToListAsync();
        audit.Should().ContainSingle().Which.ActorUserId.Should().Be(actor.User.Id);
        storage.DeleteRequests.Should().Equal(key!);
        storage.Objects.ContainsKey(key!).Should().Be(storageFails);
        (await db.PendingImageUploads.CountAsync(item => item.Key == key)).Should().Be(storageFails ? 1 : 0);
    }

    [Theory]
    [InlineData("plants")]
    [InlineData("diseases")]
    [Trait("ApiCase", "catalog.images.validation")]
    public async Task InvalidFiles_DoNotUploadOrReplaceTheSavedImage(string kind)
    {
        var storage = new StorageDouble();
        await using var host = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<IImageStorage>();
            services.AddSingleton<IImageStorage>(storage);
        }));
        using var admin = host.CreateClient();
        await ApiTestClient.Admin(admin, factory);
        var id = await AddRecord(host.Services, kind);
        var path = $"/api/catalog/{kind}/{id:D}/image";
        using var original = FileBody(Png);
        using var created = await admin.PutAsync(path, original);
        created.StatusCode.Should().Be(HttpStatusCode.OK);
        var originalUrl = (await ApiTestClient.Json(created)).GetProperty("imageUrl").GetString();
        var originalKey = storage.Objects.Keys.Single();

        (byte[] Bytes, string Mime)[] invalidFiles =
        [
            ([], "image/png"),
            ([1, 2, 3], "image/png"),
            (Png, "image/jpeg"),
            (Png, "image/svg+xml"),
            (new byte[5 * 1024 * 1024 + 1], "image/png")
        ];
        foreach (var (bytes, mime) in invalidFiles)
        {
            using var body = FileBody(bytes, mime);
            using var response = await admin.PutAsync(path, body);
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest, $"reject {bytes.Length} bytes declared as {mime}");
        }

        storage.Uploads.Should().Be(1);
        storage.Objects.Keys.Should().Equal(originalKey);
        using var detail = await admin.GetAsync($"/api/{kind}/{id:D}");
        (await ApiTestClient.Json(detail)).GetProperty("imageUrl").GetString().Should().Be(originalUrl);
        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.PendingImageUploads.AnyAsync(p => p.Key.StartsWith($"category/{(kind == "plants" ? "plant" : "disease")}/{id:D}/"))).Should().BeFalse();
    }

    [Theory]
    [InlineData("plants")]
    [InlineData("diseases")]
    [Trait("ApiCase", "catalog.images.size-boundary")]
    public async Task FileAtFiveMiB_IsAcceptedAndReturnedWithoutTruncation(string kind)
    {
        var storage = new StorageDouble();
        await using var host = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<IImageStorage>();
            services.AddSingleton<IImageStorage>(storage);
        }));
        using var admin = host.CreateClient();
        await ApiTestClient.Admin(admin, factory);
        var id = await AddRecord(host.Services, kind);
        // Padding exercises the file-size contract; image decoding is not part of this API's validation.
        var bytes = new byte[5 * 1024 * 1024];
        Png.CopyTo(bytes, 0);
        using var body = FileBody(bytes);
        using var uploaded = await admin.PutAsync($"/api/catalog/{kind}/{id:D}/image", body);
        uploaded.StatusCode.Should().Be(HttpStatusCode.OK);
        var url = (await ApiTestClient.Json(uploaded)).GetProperty("imageUrl").GetString();
        using var guest = host.CreateClient();
        using var downloaded = await guest.GetAsync(url);
        downloaded.StatusCode.Should().Be(HttpStatusCode.OK);
        (await downloaded.Content.ReadAsByteArrayAsync()).Should().Equal(bytes);
        storage.Uploads.Should().Be(1);
    }

    [Theory]
    [InlineData("plants", HttpStatusCode.NotFound)]
    [InlineData("diseases", HttpStatusCode.NotFound)]
    [InlineData("medicines", HttpStatusCode.NotFound)]
    [InlineData("knowledge-documents", HttpStatusCode.BadRequest)]
    [Trait("ApiCase", "catalog.images.missing-record")]
    public async Task MissingRecordOrUnsupportedKind_RejectsReadsAndWritesWithoutStorageUpload(string kind, HttpStatusCode expected)
    {
        var storage = new StorageDouble();
        await using var host = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<IImageStorage>();
            services.AddSingleton<IImageStorage>(storage);
        }));
        using var admin = host.CreateClient();
        await ApiTestClient.Admin(admin, factory);
        var path = $"/api/catalog/{kind}/{Guid.NewGuid():D}/image";
        using var body = FileBody(Png);
        using var uploaded = await admin.PutAsync(path, body);
        using var removed = await admin.DeleteAsync(path);
        using var read = await admin.GetAsync(path);
        uploaded.StatusCode.Should().Be(expected);
        removed.StatusCode.Should().Be(expected);
        read.StatusCode.Should().Be(expected);
        storage.Uploads.Should().Be(0);
        storage.Objects.Should().BeEmpty();
    }

    [Fact]
    public async Task MedicinePackaging_ComesFromTheCatalogAndSharesTheAdminImageLifecycle()
    {
        const string reference = "https://images.example.test/packaging.jpg";
        const string source = "https://example.test/medicine-label";
        const string referenceKey = "category/medicine/reference/amistar250sc/2670bf06185b743169933dc2dbc874269f6337080d97eef85f7a386d138769a5.jpg";
        var storage = new StorageDouble();
        await using var host = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<IImageStorage>();
            services.AddSingleton<IImageStorage>(storage);
        }));
        using var admin = host.CreateClient();
        using var guest = host.CreateClient();
        await ApiTestClient.Admin(admin, factory);
        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var pairId = await db.PlantDiseases.Select(p => p.Id).FirstAsync();
        var medicine = new Medicine
        {
            ProductName = "Amistar 250 SC", ActiveIngredient = "ingredient",
            SourceUrl = source, LabelReference = "label", SafetyWarning = "warning",
            ReferenceImageUrl = reference, ReferenceImageSourceUrl = source, IsPublic = true,
            Uses = [new MedicineUse { PlantDiseaseId = pairId, LabelDirections = "directions" }]
        };
        db.Medicines.Add(medicine);
        await db.SaveChangesAsync();
        var id = medicine.Id;
        db.ChangeTracker.Clear();
        await db.Medicines.Where(m => m.Id == id).ExecuteUpdateAsync(u => u.SetProperty(m => m.IsPublic, true));
        var medicinePath = $"/api/medicines/{id:D}";
        var imagePath = $"/api/catalog/medicines/{id:D}/image";

        using var listing = await guest.GetAsync($"/api/medicines?search=Amistar");
        listing.EnsureSuccessStatusCode();
        var item = (await ApiTestClient.Json(listing)).GetProperty("items").EnumerateArray().Should().ContainSingle().Which;
        var referenceUrl = item.GetProperty("imageUrl").GetString();
        referenceUrl.Should().StartWith(imagePath + "?v=");
        item.GetProperty("imageSourceUrl").GetString().Should().Be(source);
        (await guest.GetAsync(referenceUrl)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        storage.Objects[referenceKey] = Png;
        (await guest.GetByteArrayAsync(referenceUrl)).Should().Equal(Png);

        (await guest.DeleteAsync(imagePath)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await admin.DeleteAsync(imagePath)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var removed = await guest.GetAsync(medicinePath);
        (await ApiTestClient.Json(removed)).GetProperty("imageUrl").GetString().Should().BeNull();
        storage.DeleteRequests.Should().BeEmpty();

        using var body = FileBody(Png);
        using var upload = await admin.PutAsync(imagePath, body);
        upload.EnsureSuccessStatusCode();
        var uploadedUrl = (await ApiTestClient.Json(upload)).GetProperty("imageUrl").GetString();
        using var detail = await guest.GetAsync(medicinePath);
        var dto = await ApiTestClient.Json(detail);
        dto.GetProperty("imageUrl").GetString().Should().Be(uploadedUrl);
        dto.GetProperty("imageSourceUrl").GetString().Should().BeNull();
        (await guest.GetByteArrayAsync(uploadedUrl)).Should().Equal(Png);

        await db.Medicines.Where(m => m.Id == id).ExecuteUpdateAsync(u => u.SetProperty(m => m.IsPublic, false));
        (await guest.GetAsync(imagePath)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await admin.GetByteArrayAsync(uploadedUrl)).Should().Equal(Png);
        (await admin.DeleteAsync($"/api/admin/catalog/medicines/{id:D}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        storage.Objects.Keys.Should().ContainSingle().Which.Should().Be(referenceKey);
        (await db.Medicines.AnyAsync(m => m.Id == id)).Should().BeFalse();
    }

    [Theory]
    [InlineData("plants")]
    [InlineData("diseases")]
    [Trait("ApiCase", "catalog.images.lifecycle")]
    public async Task Images_RequireAdmin_PersistAndReplace_KeepOldOnFailure_AndHideInactiveCatalog(string kind)
    {
        var storage = new StorageDouble();
        await using var host = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<IImageStorage>();
            services.AddSingleton<IImageStorage>(storage);
        }));
        using var admin = host.CreateClient();
        await ApiTestClient.Admin(admin, factory);
        using var guest = host.CreateClient();
        using var user = host.CreateClient();
        await ApiTestClient.Register(user);
        var id = await AddRecord(host.Services, kind);
        var path = $"/api/catalog/{kind}/{id:D}/image";
        (await guest.GetAsync(path)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        using (var body = FileBody(Png)) (await guest.PutAsync(path, body)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await guest.DeleteAsync(path)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        using (var body = FileBody(Png)) (await user.PutAsync(path, body)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await user.DeleteAsync(path)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        using (var body = FileBody([1, 2, 3])) (await admin.PutAsync(path, body)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        storage.Uploads.Should().Be(0);
        using var initialBody = FileBody(Png);
        using var uploaded = await admin.PutAsync(path, initialBody);
        uploaded.StatusCode.Should().Be(HttpStatusCode.OK);
        var firstUrl = (await ApiTestClient.Json(uploaded)).GetProperty("imageUrl").GetString()!;
        using var detail = await guest.GetAsync($"/api/{kind}/{id}");
        (await ApiTestClient.Json(detail)).GetProperty("imageUrl").GetString().Should().Be(firstUrl);
        using var image = await guest.GetAsync(firstUrl);
        image.StatusCode.Should().Be(HttpStatusCode.OK);
        (await image.Content.ReadAsByteArrayAsync()).Should().Equal(Png);
        image.Headers.CacheControl!.Public.Should().BeTrue();
        image.Headers.CacheControl.MaxAge.Should().Be(TimeSpan.FromHours(1));
        image.Headers.CacheControl.NoStore.Should().BeFalse();
        image.Headers.GetValues("X-Content-Type-Options").Should().ContainSingle().Which.Should().Be("nosniff");
        image.Content.Headers.ContentType!.MediaType.Should().Be("image/png");

        using var unversioned = await guest.GetAsync(path);
        unversioned.StatusCode.Should().Be(HttpStatusCode.OK);
        unversioned.Headers.CacheControl!.Private.Should().BeTrue();
        unversioned.Headers.CacheControl.NoStore.Should().BeTrue();

        using var staleVersion = await guest.GetAsync($"{path}?v=stale-version.png");
        staleVersion.StatusCode.Should().Be(HttpStatusCode.OK);
        staleVersion.Headers.CacheControl!.Private.Should().BeTrue();
        staleVersion.Headers.CacheControl.NoStore.Should().BeTrue();

        storage.Missing = true;
        (await guest.GetAsync(firstUrl)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        storage.Missing = false;
        (await guest.GetAsync(firstUrl)).StatusCode.Should().Be(HttpStatusCode.OK);

        storage.FailUpload = true;
        using (var body = FileBody(Png)) (await admin.PutAsync(path, body)).StatusCode.Should().Be(HttpStatusCode.ServiceUnavailable);
        storage.FailUpload = false;
        using var retained = await guest.GetAsync($"/api/{kind}/{id}");
        (await ApiTestClient.Json(retained)).GetProperty("imageUrl").GetString().Should().Be(firstUrl);
        storage.Objects.Should().ContainSingle();

        using var replacementBody = FileBody(Png);
        using var replaced = await admin.PutAsync(path, replacementBody);
        replaced.StatusCode.Should().Be(HttpStatusCode.OK);
        var replacedUrl = (await ApiTestClient.Json(replaced)).GetProperty("imageUrl").GetString()!;
        replacedUrl.Should().NotBe(firstUrl);
        storage.Objects.Should().ContainSingle();
        (await admin.DeleteAsync($"/api/{kind}/{id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await guest.GetAsync(path)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        using var adminHiddenPreview = await admin.GetAsync(replacedUrl);
        adminHiddenPreview.StatusCode.Should().Be(HttpStatusCode.OK);
        adminHiddenPreview.Headers.CacheControl!.Private.Should().BeTrue();
        adminHiddenPreview.Headers.CacheControl.NoStore.Should().BeTrue();
        await using (var scope = host.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            if (kind == "plants") await db.Plants.Where(p => p.Id == id).ExecuteUpdateAsync(u => u.SetProperty(p => p.IsActive, true));
            else await db.Diseases.Where(d => d.Id == id).ExecuteUpdateAsync(u => u.SetProperty(d => d.IsActive, true));
        }
        (await guest.GetAsync(path)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await admin.DeleteAsync(path)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await admin.GetAsync(path)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await admin.DeleteAsync(path)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var withoutImage = await guest.GetAsync($"/api/{kind}/{id}");
        withoutImage.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ApiTestClient.Json(withoutImage)).GetProperty("imageUrl").ValueKind.Should().Be(System.Text.Json.JsonValueKind.Null);
        storage.Objects.Should().BeEmpty();
        await using var finalScope = host.Services.CreateAsyncScope();
        var finalDb = finalScope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await finalDb.PendingImageUploads.AnyAsync(p => p.Key.StartsWith($"category/{(kind == "plants" ? "plant" : "disease")}/{id:D}/"))).Should().BeFalse();
    }
}
