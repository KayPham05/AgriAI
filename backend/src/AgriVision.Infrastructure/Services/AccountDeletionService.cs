using System.Security.Cryptography;
using System.Text;
using AgriVision.Application.Common.Interfaces.Authentication;
using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.Services.Interfaces;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Authentication;
using AgriVision.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace AgriVision.Infrastructure.Services;

public sealed class AccountDeletionService(AppDbContext db, IEmailTwoFactor codes, IConfiguration configuration,
    IServiceProvider services, IServiceScopeFactory scopes, ILogger<AccountDeletionService> logger,
    IDataChangePublisher? dataChanges = null) : IAccountDeletionService
{
    public const string RetentionPolicy = "anonymized-history";
    public bool Enabled => configuration.GetValue<bool>("AccountDeletion:Enabled");

    public async Task<DeletionChallenge> IssueAsync(Guid userId, CancellationToken ct)
    {
        EnsureEnabled();
        var lifetime = configuration.GetValue("AccountDeletion:ReceiptLifetimeHours", 24);
        if (lifetime is < 1 or > 168) throw new InvalidOperationException("Invalid deletion receipt lifetime.");
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var user = await LockUser(userId, ct) ?? throw new UnauthorizedAccessException();
        var challenge = await codes.IssueAsync(user, "AccountDeletion", ct);
        var secret = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32));
        var now = DateTime.UtcNow;
        var receipt = new AccountDeletionReceipt {
            UserId = userId, ChallengeId = challenge, SecretHash = HashSecret(secret),
            CreatedAt = now, ExpiresAt = now.AddHours(lifetime)
        };
        db.AccountDeletionReceipts.Add(receipt);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return new(receipt.Id, challenge, secret, RetentionPolicy);
    }

    public async Task<Guid?> ResendAsync(Guid userId, ResendAccountDeletion request, CancellationToken ct)
    {
        EnsureEnabled();
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        if (await LockUser(userId, ct) is null) return null;
        var receipt = await db.AccountDeletionReceipts.SingleOrDefaultAsync(r => r.Id == request.RequestId
            && r.UserId == userId && r.ChallengeId == request.ChallengeId && r.State != "completed"
            && r.ExpiresAt > DateTime.UtcNow, ct);
        if (receipt is null) return null;
        var replacement = await codes.ResendAsync(request.ChallengeId, userId, "AccountDeletion", ct);
        if (replacement is null) return null;
        receipt.ChallengeId = replacement.Value;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return replacement;
    }

    public async Task<string> ConfirmAsync(Guid userId, ConfirmAccountDeletion request, CancellationToken ct)
    {
        EnsureEnabled();
        if (!request.AcknowledgedImpact || request.Code is null || request.Code.Length != 8
            || request.Code.Any(c => c is < '0' or > '9')) return "rejected";
        try
        {
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            if (await LockUser(userId, ct) is null) return "missing";
            var receipt = await db.AccountDeletionReceipts.AsNoTracking().SingleOrDefaultAsync(r => r.Id == request.RequestId
                && r.UserId == userId && r.ExpiresAt > DateTime.UtcNow, ct);
            if (receipt is null) return "missing";
            if (receipt.ChallengeId != request.ChallengeId || receipt.State == "completed") return "rejected";
            // Reservations lock this same user row before any storage PUT.
            // Existing intents may still be uploading: perform no destructive work.
            if (await db.PendingImageUploads.AnyAsync(p => p.UserId == userId, ct)) return "busy";
            if (!await ConsumeCode(userId, request.ChallengeId, request.Code, ct))
            {
                await transaction.CommitAsync(ct); // Keep failed-attempt accounting.
                return "rejected";
            }
            var keys = await CollectKeys(userId, ct);
            if (keys is null) return "metadata-conflict";
            if (keys.Count > 0 && !await DeleteObjects(keys, ct)) throw new InvalidOperationException("Storage deletion unconfirmed.");
            await Anonymize(userId, ct);
            var now = DateTime.UtcNow;
            await db.AccountDeletionReceipts.Where(r => r.UserId == userId).ExecuteUpdateAsync(update => update
                .SetProperty(r => r.UserId, (Guid?)null).SetProperty(r => r.State, "completed")
                .SetProperty(r => r.CompletedAt, now), ct);
            await db.Users.Where(u => u.Id == userId).ExecuteDeleteAsync(ct);
            await transaction.CommitAsync(ct);
            if (dataChanges is not null)
            {
                await dataChanges.PublishUserChangesAsync(userId,
                [
                    DataChangeScopes.Account,
                    DataChangeScopes.Predictions,
                    DataChangeScopes.Profiles,
                    DataChangeScopes.Notifications,
                ]);
            }
            return "completed";
        }
        catch (Exception error)
        {
            logger.LogWarning("Account deletion {RequestId} needs reconciliation ({ErrorType}).", request.RequestId, error.GetType().Name);
            return await Reconcile(request.RequestId, userId);
        }
    }

    public async Task<DeletionStatus?> ReadStatusAsync(Guid requestId, string? statusToken, CancellationToken ct)
    {
        if (statusToken is null || statusToken.Length != 64 || statusToken.Any(c => !Uri.IsHexDigit(c))) return null;
        var receipt = await db.AccountDeletionReceipts.AsNoTracking()
            .SingleOrDefaultAsync(r => r.Id == requestId && r.ExpiresAt > DateTime.UtcNow, ct);
        if (receipt is null || !CryptographicOperations.FixedTimeEquals(
            Convert.FromHexString(receipt.SecretHash), Convert.FromHexString(HashSecret(statusToken)))) return null;
        return new(receipt.State, RetentionPolicy);
    }

    private async Task<User?> LockUser(Guid userId, CancellationToken ct)
    {
        var user = await db.Users.FromSqlInterpolated($"SELECT * FROM users WHERE id = {userId} FOR UPDATE")
            .AsNoTracking().SingleOrDefaultAsync(ct);
        return user is { IsActive: true, Role: "User" } ? user : null;
    }

    private async Task<bool> ConsumeCode(Guid userId, Guid challengeId, string code, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var hash = EmailChallengeHash.Create(configuration["JwtSettings:Secret"]!, challengeId, code);
        var eligible = db.UserActionTokens.Where(t => t.Id == challengeId && t.UserId == userId
            && t.Purpose == "AccountDeletion" && t.ConsumedAt == null && t.FailedAttempts < 5 && t.ExpiresAt > now);
        var consumed = await eligible.Where(t => t.TokenHash == hash)
            .ExecuteUpdateAsync(update => update.SetProperty(t => t.ConsumedAt, now), ct);
        if (consumed == 0) await eligible.Where(t => t.TokenHash != hash).ExecuteUpdateAsync(update =>
            update.SetProperty(t => t.FailedAttempts, t => t.FailedAttempts + 1), ct);
        return consumed == 1;
    }

    private async Task<HashSet<string>?> CollectKeys(Guid userId, CancellationToken ct)
    {
        var keys = new HashSet<string>(StringComparer.Ordinal);
        var avatar = await db.Users.Where(u => u.Id == userId).Select(u => u.AvatarUrl).SingleAsync(ct);
        if (avatar is not null)
        {
            if (!avatar.StartsWith(ImageStorageKey.AvatarUrlPrefix, StringComparison.Ordinal)) return null;
            var key = avatar[ImageStorageKey.AvatarUrlPrefix.Length..];
            if (!ImageStorageKey.IsAvatarForUser(key, userId)) return null;
            keys.Add(key);
        }
        var images = await db.PredictionImages.Where(i => i.Prediction.UserId == userId)
            .Select(i => new { i.Id, i.PredictionId, Key = i.ImagePublicId, i.ImagePath }).ToListAsync(ct);
        foreach (var image in images)
        {
            if (image.Key is null)
            {
                if (!string.IsNullOrEmpty(image.ImagePath)) return null;
                continue;
            }
            if (!ImageStorageKey.Matches(image.Key, new(userId, image.PredictionId, image.Id))) return null;
            keys.Add(image.Key);
        }
        var predictions = await db.Predictions.Where(p => p.UserId == userId)
            .Select(p => new { p.Id, Key = p.ImagePublicId, p.ImagePath }).ToListAsync(ct);
        return predictions.Any(p => p.Key is null ? !string.IsNullOrEmpty(p.ImagePath)
            : !images.Any(i => i.PredictionId == p.Id && i.Key == p.Key)) ? null : keys;
    }

    private async Task<bool> DeleteObjects(HashSet<string> keys, CancellationToken ct)
    {
        var storage = services.GetRequiredService<IImageStorage>();
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        using var slots = new SemaphoreSlim(4);
        var results = await Task.WhenAll(keys.Select(async key => {
            await slots.WaitAsync(timeout.Token);
            try { return await storage.DeleteImageAsync(key, timeout.Token); }
            finally { slots.Release(); }
        }));
        return results.All(confirmed => confirmed);
    }

    private async Task Anonymize(Guid userId, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        await db.PredictionImages.Where(i => i.Prediction.UserId == userId).ExecuteUpdateAsync(update => update
            .SetProperty(i => i.ImagePath, (string?)null).SetProperty(i => i.ImagePublicId, (string?)null)
            .SetProperty(i => i.DeletedAt, i => i.DeletedAt ?? now), ct);
        // Keep the public result contract's facts, warnings and guidance. Strip
        // private ownership/image/profile/guest-token and unknown root fields.
        // Bulk SQL avoids materializing an entire user's historical snapshots.
        await db.Database.ExecuteSqlInterpolatedAsync($$"""
            UPDATE predictions SET
              result_snapshot = CASE WHEN result_snapshot IS NULL THEN NULL ELSE
                (SELECT COALESCE(jsonb_object_agg(key, value), '{}'::jsonb)
                 FROM jsonb_each(result_snapshot)
                 WHERE key IN ('predictedPlantDisease','confidence','predictionDetails','createdAt',
                   'warning','informationPending','medication','recommendedMedicines','hasHistoricalSnapshot',
                   'capturedBeforeCatalogDeletion'))
                || jsonb_build_object('id', id, 'imagePath', '', 'imagePublicId', NULL,
                    'images', '[]'::jsonb, 'agriculturalProfileId', NULL, 'guestToken', NULL, 'guestExpiresAt', NULL)
                END,
              user_id = NULL, agricultural_profile_id = NULL, image_path = '', image_public_id = NULL
            WHERE user_id = {{userId}}
            """, ct);
        // Profiles, identities, sessions, action tokens and personal notifications
        // cascade on user deletion. Audit/actor references use SetNull.
    }

    private async Task<string> Reconcile(Guid requestId, Guid userId)
    {
        try
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            await using var scope = scopes.CreateAsyncScope();
            var fresh = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await using var transaction = await fresh.Database.BeginTransactionAsync(timeout.Token);
            // Serialize reconciliation with another confirmation for this owner.
            var owner = await fresh.Users.FromSqlInterpolated($"SELECT * FROM users WHERE id = {userId} FOR UPDATE")
                .AsNoTracking().SingleOrDefaultAsync(timeout.Token);
            var receipt = await fresh.AccountDeletionReceipts.AsNoTracking().SingleOrDefaultAsync(r => r.Id == requestId, timeout.Token);
            // A lost commit acknowledgement must not overwrite real completion.
            if (receipt?.State == "completed") return "completed";
            if (receipt?.UserId != userId || owner is null) return "pending";
            await fresh.AccountDeletionReceipts.Where(r => r.Id == requestId && r.UserId == userId && r.State != "completed")
                .ExecuteUpdateAsync(update => update.SetProperty(r => r.State, "failed"), timeout.Token);
            await transaction.CommitAsync(timeout.Token);
            return "failed";
        }
        catch (Exception error)
        {
            logger.LogWarning("Deletion receipt reconciliation unavailable ({ErrorType}).", error.GetType().Name);
            return "pending";
        }
    }

    private void EnsureEnabled()
    {
        if (!Enabled) throw new InvalidOperationException("Account deletion is unavailable.");
    }
    private static string HashSecret(string secret) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(secret)));
}
