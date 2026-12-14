using AgriVision.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AgriVision.Infrastructure.Persistence;

internal static class PredictionImageDeletion
{
    // Read fresh rows after locking even if the request already loaded the prediction.
    private static async Task<Prediction?> LockAsync(AppDbContext db, Guid id, CancellationToken ct)
    {
        var prediction = (await db.Predictions.FromSql($"SELECT * FROM predictions WHERE id = {id} FOR UPDATE")
            .AsNoTracking().ToListAsync(ct)).SingleOrDefault();
        if (prediction == null) return null;
        prediction.Images = await db.PredictionImages
            .FromSql($"SELECT * FROM prediction_images WHERE prediction_id = {id} ORDER BY id FOR UPDATE")
            .AsNoTracking().ToListAsync(ct);
        return prediction;
    }

    public static async Task DeleteHistoryAsync(AppDbContext db, ImageDeletionTarget target,
        Prediction requested, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var prediction = await LockAsync(db, requested.Id, ct);
        if (prediction == null || prediction.UserId != requested.UserId)
            throw new KeyNotFoundException("Prediction not found.");

        var live = prediction.Images.Where(i => i.DeletedAt == null).ToList();
        if (!string.IsNullOrEmpty(prediction.ImagePublicId) &&
            !live.Any(i => i.ImagePublicId == prediction.ImagePublicId))
            throw new InvalidOperationException("Primary image storage key does not match its metadata.");
        foreach (var image in live)
            await EnqueueAsync(db, target, prediction, image, "history", ct);

        // Preserve explicit DELETE permission checks on both child tables.
        await db.PredictionDetails.Where(d => d.PredictionId == prediction.Id).ExecuteDeleteAsync(ct);
        await db.PredictionImages.Where(i => i.PredictionId == prediction.Id).ExecuteDeleteAsync(ct);
        await db.Predictions.Where(p => p.Id == prediction.Id).ExecuteDeleteAsync(ct);
        await tx.CommitAsync(ct);
    }

    public static async Task<bool> RetireAsync(AppDbContext db, ImageDeletionTarget target, Guid id,
        Guid? actor, DateTime cutoff, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var parent = await db.PredictionImages.Where(i => i.Id == id)
            .Select(i => (Guid?)i.PredictionId).SingleOrDefaultAsync(ct);
        var prediction = parent.HasValue ? await LockAsync(db, parent.Value, ct) : null;
        var image = prediction?.Images.SingleOrDefault(i => i.Id == id);
        if (prediction == null || image == null)
        {
            if (actor.HasValue) throw new KeyNotFoundException("Không tìm thấy ảnh.");
            return false;
        }
        if (image.DeletedAt != null || (!actor.HasValue && image.ExpiresAt > cutoff)) return false;

        await EnqueueAsync(db, target, prediction, image, actor.HasValue ? "admin" : "expiry", ct);
        if (prediction.ImagePublicId == image.ImagePublicId ||
            (prediction.ImagePublicId == null && !string.IsNullOrEmpty(image.ImagePath) && prediction.ImagePath == image.ImagePath))
            await db.Predictions.Where(p => p.Id == prediction.Id).ExecuteUpdateAsync(set => set
                .SetProperty(p => p.ImagePath, string.Empty).SetProperty(p => p.ImagePublicId, (string?)null), ct);
        await db.PredictionImages.Where(i => i.Id == id).ExecuteUpdateAsync(set => set
            .SetProperty(i => i.DeletedAt, cutoff).SetProperty(i => i.ImagePath, (string?)null)
            .SetProperty(i => i.ImagePublicId, (string?)null), ct);
        if (actor is Guid admin)
        {
            db.AdminAuditLogs.Add(new AdminAuditLog
            {
                ActorUserId = admin, TargetUserId = prediction.UserId, Action = "DeleteImage_" + id
            });
            await db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);
        return true;
    }

    private static async Task EnqueueAsync(AppDbContext db, ImageDeletionTarget target,
        Prediction prediction, PredictionImage image, string reason, CancellationToken ct)
    {
        var key = image.ImagePublicId;
        if (prediction.UserId is not Guid owner || !ImageDeletionTarget.Valid(key, owner, prediction.Id, image.Id))
            throw new InvalidOperationException("Image storage key does not match its metadata.");

        var inserted = await db.Database.ExecuteSqlAsync($"""
            INSERT INTO pending_image_deletions(target, object_key, owner_id, prediction_id, image_id, reason)
            VALUES ({target.Value}, {key}, {owner}, {prediction.Id}, {image.Id}, {reason})
            ON CONFLICT (target, object_key) DO NOTHING
            """, ct);
        if (inserted == 0 && !await db.Database.SqlQuery<int>($"""
            SELECT 1 AS "Value" FROM pending_image_deletions WHERE target = {target.Value}
                AND object_key = {key} AND owner_id = {owner} AND prediction_id = {prediction.Id} AND image_id = {image.Id}
            """).AnyAsync(ct))
            throw new InvalidOperationException("Conflicting image deletion.");
    }
}
