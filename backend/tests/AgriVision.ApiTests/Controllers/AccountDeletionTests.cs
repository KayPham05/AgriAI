using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using AgriVision.ApiTests.Helpers;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Persistence;
using AgriVision.TestSupport;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AgriVision.ApiTests.Controllers;

public class AccountDeletionTests(AgriVisionFactory factory) : IClassFixture<AgriVisionFactory>
{
    [Fact]
    [Trait("ApiCase", "user.deletion.capability")]
    public async Task Capability_UsesExplicitServerAvailability_AndRetainsAnonymousHistory()
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "true"));
        using var client = host.CreateClient();
        await ApiTestClient.Register(client);
        using var response = await client.GetAsync("/api/users/account-deletion");
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await ApiTestClient.Json(response);
        body.GetProperty("available").GetBoolean().Should().BeTrue();
        body.GetProperty("retentionPolicy").GetString().Should().Be("anonymized-history");
    }

    [Fact]
    [Trait("ApiCase", "user.deletion.disabled")]
    public async Task DisabledFeature_CannotIssueADeletionChallenge()
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "false"));
        using var client = host.CreateClient();
        var account = await ApiTestClient.Register(client);
        using var capability = await client.GetAsync("/api/users/account-deletion");
        capability.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ApiTestClient.Json(capability)).GetProperty("available").GetBoolean().Should().BeFalse();
        using var response = await client.PostAsync("/api/users/account-deletion/code", null);
        response.StatusCode.Should().Be(HttpStatusCode.ServiceUnavailable);
        await using var scope = host.Services.CreateAsyncScope();
        (await scope.ServiceProvider.GetRequiredService<AppDbContext>().UserActionTokens
            .AnyAsync(t => t.UserId == account.User.Id && t.Purpose == "AccountDeletion")).Should().BeFalse();
    }

    [Fact]
    [Trait("ApiCase", "user.deletion.confirm")]
    [Trait("ApiCase", "user.deletion.receipt")]
    public async Task Confirm_DeletesPrivateData_RetainsAnonymizedFacts_AndReceiptWorksAfterRevocation()
    {
        var storage = new DeletionStorage();
        await using var host = factory.WithWebHostBuilder(builder => {
            builder.UseSetting("AccountDeletion:Enabled", "true");
            builder.ConfigureServices(services => { services.RemoveAll<IImageStorage>(); services.AddSingleton<IImageStorage>(storage); });
        });
        using var client = host.CreateClient();
        var account = await ApiTestClient.Register(client);
        var png = Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=");
        using (var upload = await client.PostAsync("/api/users/avatar", FileBody(png))) upload.EnsureSuccessStatusCode();
        Guid predictionId;
        using (var prediction = await client.PostAsync("/api/predictions", FileBody(png)))
        {
            prediction.StatusCode.Should().Be(HttpStatusCode.Created);
            predictionId = (await ApiTestClient.Json(prediction)).GetProperty("id").GetGuid();
        }
        await using (var scope = host.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var garden = new AgriculturalProfile { UserId = account.User.Id, Name = "Private QA garden" };
            db.AgriculturalProfiles.Add(garden);
            var prediction = await db.Predictions.SingleAsync(p => p.Id == predictionId);
            prediction.AgriculturalProfileId = garden.Id;
            var snapshot = JsonNode.Parse(prediction.ResultSnapshotJson!)!.AsObject();
            snapshot["privateEmail"] = account.User.Email;
            prediction.ResultSnapshotJson = snapshot.ToJsonString();
            db.AdminAuditLogs.Add(new AdminAuditLog { TargetUserId = account.User.Id, Action = "DeactivateUser" });
            await db.SaveChangesAsync();
        }
        var issued = await Issue(client);
        var code = Code(account.User.Email);
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code, acknowledgedImpact = true
        })) response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        using (var profile = await client.GetAsync("/api/users/profile")) profile.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        using var guest = host.CreateClient();
        using (var status = await Receipt(guest, issued))
        {
            status.StatusCode.Should().Be(HttpStatusCode.OK);
            var body = await ApiTestClient.Json(status);
            body.GetProperty("state").GetString().Should().Be("completed");
            body.GetProperty("retentionPolicy").GetString().Should().Be("anonymized-history");
            body.ToString().Should().NotContain(account.User.Email);
        }
        using (var missing = await guest.GetAsync($"/api/users/account-deletion/{issued.RequestId}")) missing.StatusCode.Should().Be(HttpStatusCode.NotFound);
        await using (var scope = host.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.Users.AnyAsync(u => u.Id == account.User.Id)).Should().BeFalse();
            (await db.UserSessions.AnyAsync(s => s.UserId == account.User.Id)).Should().BeFalse();
            (await db.UserActionTokens.AnyAsync(s => s.UserId == account.User.Id)).Should().BeFalse();
            (await db.AgriculturalProfiles.AnyAsync(s => s.UserId == account.User.Id)).Should().BeFalse();
            var history = await db.Predictions.Include(p => p.Images).SingleAsync(p => p.Id == predictionId);
            history.UserId.Should().BeNull(); history.AgriculturalProfileId.Should().BeNull();
            history.ImagePublicId.Should().BeNull(); history.ImagePath.Should().BeEmpty();
            history.Confidence.Should().BeGreaterThan(0);
            history.ResultSnapshotJson.Should().NotBeNull().And.NotContain(account.User.Email).And.NotContain("Private QA garden");
            history.Images.Should().OnlyContain(image => image.ImagePath == null && image.ImagePublicId == null && image.DeletedAt != null);
            (await db.AdminAuditLogs.AnyAsync(a => a.ActorUserId == account.User.Id || a.TargetUserId == account.User.Id)).Should().BeFalse();
        }
        storage.Objects.Should().BeEmpty();
    }

    [Fact]
    [Trait("ApiCase", "user.deletion.validation")]
    [Trait("ApiCase", "user.deletion.resend")]
    public async Task WrongCode_ForeignOwner_PurposeAndAcknowledgement_CannotDelete()
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "true"));
        using var client = host.CreateClient();
        var account = await ApiTestClient.Register(client);
        var issued = await Issue(client);
        var correct = Code(account.User.Email);
        var wrong = (correct[0] == '0' ? "1" : "0") + correct[1..];
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code = wrong, acknowledgedImpact = true
        })) response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code = correct, acknowledgedImpact = false
        })) response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using var other = host.CreateClient();
        await ApiTestClient.Register(other);
        using (var response = await other.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code = correct, acknowledgedImpact = true
        })) response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        using (var response = await client.PostAsJsonAsync("/api/auth/two-factor/setup/verify?enabled=true", new { challengeId = issued.ChallengeId, code = correct }))
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion/code/resend", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId
        })) response.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        using (var profile = await client.GetAsync("/api/users/profile")) profile.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    [Trait("ApiCase", "user.deletion.inflight")]
    public async Task PendingUpload_PreventsDestructiveWork_AndKeepsAccount()
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "true"));
        using var client = host.CreateClient();
        var account = await ApiTestClient.Register(client);
        var issued = await Issue(client);
        await using (var scope = host.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.PendingImageUploads.Add(new PendingImageUpload { UserId = account.User.Id,
                Key = $"users/{account.User.Id:D}/avatars/{Guid.NewGuid():D}.png" });
            await db.SaveChangesAsync();
        }
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code = Code(account.User.Email), acknowledgedImpact = true
        })) response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        using (var profile = await client.GetAsync("/api/users/profile")) profile.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    [Trait("ApiCase", "user.deletion.storage-failure")]
    public async Task UnconfirmedStorageDeletion_KeepsAccountAndReceiptFailed_ThenCanRetry()
    {
        var storage = new DeletionStorage { RejectDeletion = true };
        await using var host = factory.WithWebHostBuilder(builder => {
            builder.UseSetting("AccountDeletion:Enabled", "true");
            builder.ConfigureServices(services => { services.RemoveAll<IImageStorage>(); services.AddSingleton<IImageStorage>(storage); });
        });
        using var client = host.CreateClient();
        var account = await ApiTestClient.Register(client);
        using (var upload = await client.PostAsync("/api/users/avatar", FileBody(Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=")))) upload.EnsureSuccessStatusCode();
        var issued = await Issue(client);
        var input = new { requestId = issued.RequestId, challengeId = issued.ChallengeId, code = Code(account.User.Email), acknowledgedImpact = true };
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", input)) response.StatusCode.Should().Be(HttpStatusCode.ServiceUnavailable);
        using (var profile = await client.GetAsync("/api/users/profile")) profile.StatusCode.Should().Be(HttpStatusCode.OK);
        using (var status = await Receipt(client, issued)) (await ApiTestClient.Json(status)).GetProperty("state").GetString().Should().Be("failed");
        storage.Objects.Should().NotBeEmpty();
        storage.RejectDeletion = false;
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", input)) response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        using (var status = await Receipt(client, issued)) (await ApiTestClient.Json(status)).GetProperty("state").GetString().Should().Be("completed");
    }

    [Fact]
    [Trait("ApiCase", "user.deletion.legacy-image")]
    public async Task LegacyUntrackedPrivateImage_PreventsDeletionWithoutLosingAccount()
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "true"));
        using var client = host.CreateClient();
        var account = await ApiTestClient.Register(client);
        await using (var scope = host.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Predictions.Add(new Prediction { UserId = account.User.Id, ImagePath = "https://legacy.example/private-photo.png" });
            await db.SaveChangesAsync();
        }
        var issued = await Issue(client);
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code = Code(account.User.Email), acknowledgedImpact = true
        })) response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        using (var profile = await client.GetAsync("/api/users/profile")) profile.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    [Trait("ApiCase", "user.deletion.authorization")]
    public async Task GuestAndAdmin_CannotUseMobileSelfDeletion()
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "true"));
        using var client = host.CreateClient();
        using (var response = await client.PostAsync("/api/users/account-deletion/code", null)) response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        var account = await ApiTestClient.Register(client);
        await using (var scope = host.Services.CreateAsyncScope())
            await scope.ServiceProvider.GetRequiredService<AppDbContext>().Users.Where(u => u.Id == account.User.Id)
                .ExecuteUpdateAsync(update => update.SetProperty(u => u.Role, "Admin"));
        using (var login = await client.PostAsJsonAsync("/api/auth/login", new { email = account.User.Email, password = ApiTestClient.Password }))
        {
            login.EnsureSuccessStatusCode();
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", (await ApiTestClient.Json(login)).GetProperty("token").GetString());
        }
        using (var response = await client.PostAsync("/api/users/account-deletion/code", null)) response.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    [Trait("ApiCase", "user.deletion.replacement")]
    public async Task Resend_ReplacesChallenge_AndExpiredOrConsumedCodesCannotDelete()
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "true"));
        using var client = host.CreateClient();
        var account = await ApiTestClient.Register(client);
        var issued = await Issue(client);
        var originalCode = Code(account.User.Email);
        await using (var scope = host.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.UserActionTokens.Where(t => t.Id == issued.ChallengeId).ExecuteUpdateAsync(update => update
                .SetProperty(t => t.CreatedAt, DateTime.UtcNow.AddMinutes(-2)).SetProperty(t => t.ExpiresAt, DateTime.UtcNow.AddMinutes(-1)));
        }
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code = originalCode, acknowledgedImpact = true
        })) response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        Guid replacement;
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion/code/resend", new { requestId = issued.RequestId, challengeId = issued.ChallengeId }))
        {
            response.StatusCode.Should().Be(HttpStatusCode.OK);
            replacement = (await ApiTestClient.Json(response)).GetProperty("challengeId").GetGuid();
            replacement.Should().NotBe(issued.ChallengeId);
        }
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code = originalCode, acknowledgedImpact = true
        })) response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = replacement, code = Code(account.User.Email), acknowledgedImpact = true
        })) response.StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    [Fact]
    [Trait("ApiCase", "user.deletion.receipt-security")]
    public async Task Receipt_RejectsWrongProofAndExpiry_AndRemainsReadableWhenFeatureDisabled()
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "true"));
        using var client = host.CreateClient();
        await ApiTestClient.Register(client);
        var issued = await Issue(client);
        using (var wrong = await Receipt(client, issued with { StatusToken = new string('0',64) })) wrong.StatusCode.Should().Be(HttpStatusCode.NotFound);
        await using var disabled = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "false"));
        using var guest = disabled.CreateClient();
        using (var status = await Receipt(guest, issued)) (await ApiTestClient.Json(status)).GetProperty("state").GetString().Should().Be("pending");
        await using (var scope = host.Services.CreateAsyncScope())
            await scope.ServiceProvider.GetRequiredService<AppDbContext>().AccountDeletionReceipts.Where(r => r.Id == issued.RequestId)
                .ExecuteUpdateAsync(update => update.SetProperty(r => r.CreatedAt, DateTime.UtcNow.AddDays(-2)).SetProperty(r => r.ExpiresAt, DateTime.UtcNow.AddDays(-1)));
        using (var expired = await Receipt(guest, issued)) expired.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    [Trait("ApiCase", "user.deletion.upload-race")]
    public async Task UploadReservationConcurrentWithDeletion_CannotOutliveDeletedOwner()
    {
        var storage = new DeletionStorage();
        await using var host = factory.WithWebHostBuilder(builder => {
            builder.UseSetting("AccountDeletion:Enabled", "true");
            builder.ConfigureServices(services => { services.RemoveAll<IImageStorage>(); services.AddSingleton<IImageStorage>(storage); });
        });
        using var client = host.CreateClient();
        var account = await ApiTestClient.Register(client);
        using (var upload = await client.PostAsync("/api/users/avatar", FileBody(Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=")))) upload.EnsureSuccessStatusCode();
        var issued = await Issue(client);
        var entered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        storage.BeforeDelete = async () => { entered.TrySetResult(); await release.Task; };
        var confirm = client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code = Code(account.User.Email), acknowledgedImpact = true
        });
        try
        {
            await entered.Task.WaitAsync(TimeSpan.FromSeconds(5));
            await using var scope = host.Services.CreateAsyncScope();
            var journal = scope.ServiceProvider.GetRequiredService<IImageUploadJournal>();
            var context = new ImageStorageContext(account.User.Id, Guid.Empty, Guid.NewGuid(), IsAvatar: true);
            var reservation = journal.ReserveAsync(context, ImageStorageKey.Create(context, ".png"), CancellationToken.None);
            release.TrySetResult();
            using (var response = await confirm) response.StatusCode.Should().Be(HttpStatusCode.NoContent);
            var failure = await Record.ExceptionAsync(() => reservation);
            failure.Should().BeOfType<UnauthorizedAccessException>();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.PendingImageUploads.AnyAsync(p => p.UserId == account.User.Id)).Should().BeFalse();
            storage.Objects.Should().BeEmpty();
        }
        finally { release.TrySetResult(); }
    }

    [Theory]
    [InlineData("external-avatar")]
    [InlineData("foreign-avatar")]
    [InlineData("foreign-image")]
    [InlineData("primary-untracked")]
    [InlineData("untracked-image")]
    [Trait("ApiCase", "user.deletion.image-ownership")]
    public async Task UnverifiableImageOwnership_BlocksDeletionWithoutConsumingCode(string scenario)
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "true"));
        using var client = host.CreateClient();
        var account = await ApiTestClient.Register(client);
        await using (var scope = host.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var owner = await db.Users.SingleAsync(u => u.Id == account.User.Id);
            if (scenario == "external-avatar") owner.AvatarUrl = "https://legacy.example/private.png";
            else if (scenario == "foreign-avatar") owner.AvatarUrl = "/api/users/avatar/" + ImageStorageKey.Create(new(Guid.NewGuid(), Guid.Empty, Guid.NewGuid(), IsAvatar: true), ".png");
            else
            {
                var prediction = new Prediction { UserId = owner.Id };
                if (scenario == "primary-untracked") prediction.ImagePublicId = "untracked-private-object";
                else
                {
                    var image = new PredictionImage { PredictionId = prediction.Id, ImagePath = "/private.png", ExpiresAt = DateTime.UtcNow.AddDays(1) };
                    if (scenario == "foreign-image") image.ImagePublicId = ImageStorageKey.Create(new(Guid.NewGuid(),prediction.Id,image.Id), ".png");
                    prediction.Images.Add(image);
                }
                db.Predictions.Add(prediction);
            }
            await db.SaveChangesAsync();
        }
        var issued = await Issue(client);
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code = Code(account.User.Email), acknowledgedImpact = true
        })) response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        await using var check = host.Services.CreateAsyncScope();
        var verified = check.ServiceProvider.GetRequiredService<AppDbContext>();
        (await verified.Users.AnyAsync(u => u.Id == account.User.Id)).Should().BeTrue();
        (await verified.UserActionTokens.SingleAsync(t => t.Id == issued.ChallengeId)).ConsumedAt.Should().BeNull();
    }

    [Fact]
    [Trait("ApiCase", "user.deletion.retired-image")]
    public async Task PreviouslyDeletedImage_DoesNotPreventAnonymousHistoryRetention()
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "true"));
        using var client = host.CreateClient();
        var account = await ApiTestClient.Register(client);
        var prediction = new Prediction { UserId = account.User.Id };
        prediction.Images.Add(new PredictionImage { PredictionId = prediction.Id, DeletedAt = DateTime.UtcNow, ExpiresAt = DateTime.UtcNow.AddDays(1) });
        await using (var scope = host.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Predictions.Add(prediction); await db.SaveChangesAsync();
        }
        var issued = await Issue(client);
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code = Code(account.User.Email), acknowledgedImpact = true
        })) response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        await using var check = host.Services.CreateAsyncScope();
        var history = await check.ServiceProvider.GetRequiredService<AppDbContext>().Predictions.SingleAsync(p => p.Id == prediction.Id);
        history.UserId.Should().BeNull();history.ImagePath.Should().BeEmpty();
    }

    [Theory]
    [InlineData("0")]
    [InlineData("169")]
    [Trait("ApiCase", "user.deletion.receipt-configuration")]
    public async Task InvalidReceiptLifetime_DoesNotIssueAChallenge(string hours)
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "true").UseSetting("AccountDeletion:ReceiptLifetimeHours", hours));
        using var client = host.CreateClient();var account = await ApiTestClient.Register(client);
        using (var response = await client.PostAsync("/api/users/account-deletion/code", null)) response.StatusCode.Should().Be(HttpStatusCode.ServiceUnavailable);
        await using var check = host.Services.CreateAsyncScope();
        var db = check.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.AccountDeletionReceipts.AnyAsync(r => r.UserId == account.User.Id)).Should().BeFalse();
        (await db.UserActionTokens.AnyAsync(t => t.UserId == account.User.Id && t.Purpose == "AccountDeletion")).Should().BeFalse();
    }

    [Fact]
    [Trait("ApiCase", "user.deletion.malformed-proof")]
    public async Task MalformedProofAndForeignResend_DoNotRevealOrReplaceADeletionChallenge()
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("AccountDeletion:Enabled", "true"));
        using var client = host.CreateClient();var account = await ApiTestClient.Register(client);var issued = await Issue(client);
        foreach (var proof in new[] { "short", new string('g',64) })
            using (var response = await Receipt(client, issued with { StatusToken = proof })) response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion/code/resend", new { requestId = Guid.NewGuid(), challengeId = issued.ChallengeId }))
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code = "１２３４５６７８", acknowledgedImpact = true
        })) response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using (var response = await client.PostAsJsonAsync("/api/users/account-deletion", new {
            requestId = issued.RequestId, challengeId = issued.ChallengeId, code = Code(account.User.Email), acknowledgedImpact = true
        })) response.StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    private sealed record Issued(Guid RequestId, Guid ChallengeId, string StatusToken);
    private static async Task<Issued> Issue(HttpClient client)
    {
        using var response = await client.PostAsync("/api/users/account-deletion/code", null);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await ApiTestClient.Json(response);
        return new(body.GetProperty("requestId").GetGuid(), body.GetProperty("challengeId").GetGuid(), body.GetProperty("statusToken").GetString()!);
    }
    private string Code(string email) => Regex.Match(factory.Inbox.Read(email, "Mã xóa tài khoản AgriAI").Last(), @">([0-9]{8})</div>").Groups[1].Value;
    private static Task<HttpResponseMessage> Receipt(HttpClient client, Issued issued)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, $"/api/users/account-deletion/{issued.RequestId}");
        request.Headers.Add("X-Deletion-Receipt", issued.StatusToken);
        return client.SendAsync(request);
    }
    private static MultipartFormDataContent FileBody(byte[] bytes)
    {
        var body = new MultipartFormDataContent();
        var file = new ByteArrayContent(bytes); file.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        body.Add(file, "file", "qa.png"); return body;
    }
    private sealed class DeletionStorage : IImageStorage
    {
        public System.Collections.Concurrent.ConcurrentDictionary<string, byte[]> Objects { get; } = new();
        public bool RejectDeletion { get; set; }
        public Func<Task>? BeforeDelete { get; set; }
        public Task<ImageUploadResult> UploadImageAsync(IFormFile file, ImageStorageContext context, CancellationToken ct = default) => UploadImageAsync(file.OpenReadStream(), file.FileName, context, ct);
        public async Task<ImageUploadResult> UploadImageAsync(Stream stream, string name, ImageStorageContext context, CancellationToken ct = default)
        {
            using var bytes = new MemoryStream(); await stream.CopyToAsync(bytes, ct);
            var key = ImageStorageKey.Create(context, Path.GetExtension(name)); Objects[key] = bytes.ToArray(); return new(key, "");
        }
        public Task<ImageDownloadResult?> ReadImageAsync(string key, CancellationToken ct = default) => Task.FromResult(Objects.TryGetValue(key, out var bytes) ? new ImageDownloadResult(bytes, "image/png") : null);
        public async Task<bool> DeleteImageAsync(string key, CancellationToken ct = default)
        {
            if (BeforeDelete is not null) await BeforeDelete();
            if (RejectDeletion) return false;
            Objects.TryRemove(key, out _); return true;
        }
    }
}
