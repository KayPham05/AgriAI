using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace AgriVision.Infrastructure.Persistence;

public static class ImageDeletionWorker
{
    private static readonly int[] DelayMinutes = [1, 5, 15, 60, 240];

    private sealed record Claim(Guid Id, Guid Token, int Attempts, string Target, string Key,
        Guid Owner, Guid Prediction, Guid Image);

    public static async Task<int> RunAsync(IServiceProvider services, TimeProvider? clock = null,
        CancellationToken ct = default)
    {
        clock ??= TimeProvider.System;
        await using var scope = services.CreateAsyncScope();
        var provider = scope.ServiceProvider;
        var logger = provider.GetRequiredService<ILogger<AppDbContext>>();
        var completed = 0;
        var failed = false;
        try
        {
            var db = provider.GetRequiredService<AppDbContext>();
            var storage = provider.GetRequiredService<IImageStorage>();
            var target = provider.GetRequiredService<ImageDeletionTarget>().Value;
            for (var i = 0; i < 50; i++)
            {
                var job = await ClaimAsync(db, clock.GetUtcNow(), ct);
                if (job == null) break;
                TimeSpan? retryAfter;
                string? error;
                (error, retryAfter) = await ValidateAsync(db, job, target, clock, ct);
                if (job.Token == Guid.Empty)
                {
                    failed = true;
                    logger.LogWarning("Deletion {Id} exhausted its last lease.", job.Id);
                    continue;
                }
                if (error == "lease_lost")
                {
                    failed = true;
                    logger.LogWarning("Deletion {Id} lost its lease margin; keeping for next claim.", job.Id);
                    continue;
                }
                if (error == null)
                {
                    (error, retryAfter) = await DeleteAsync(storage, job.Key, ct);
                }
                var now = clock.GetUtcNow();
                if (error == null)
                {
                    var rows = await db.Database.ExecuteSqlAsync($"""
                        DELETE FROM pending_image_deletions
                        WHERE id = {job.Id} AND lease_token = {job.Token} AND lease_until > {now}
                        """, ct);
                    if (rows == 1) completed++;
                    else failed = true;
                    continue;
                }

                failed = true;
                var retry = retryAfter.HasValue && job.Attempts <= DelayMinutes.Length;
                var next = now;
                if (retry)
                {
                    var delay = TimeSpan.FromMinutes(DelayMinutes[job.Attempts - 1]);
                    next += retryAfter > delay ? retryAfter.Value : delay;
                }
                var status = retry ? "pending" : "blocked";
                await db.Database.ExecuteSqlAsync($"""
                    UPDATE pending_image_deletions SET status = {status}, last_error = {error},
                        next_attempt = {next}, lease_token = NULL, lease_until = NULL
                    WHERE id = {job.Id} AND lease_token = {job.Token} AND lease_until > {now}
                    """, ct);
                logger.LogWarning("Deletion {Id} attempt {Attempt}: {Code}", job.Id, job.Attempts, error);
            }

            var counts = (await db.Database.SqlQueryRaw<Counts>("""
                SELECT count(*) FILTER (WHERE status <> 'blocked') AS "Pending",
                       count(*) FILTER (WHERE status = 'blocked') AS "Blocked",
                       min(created_at) AS "Oldest"
                FROM pending_image_deletions
                """).ToListAsync(ct)).Single();
            logger.LogInformation("Deleted {Completed}, pending {Pending}, blocked {Blocked}, oldest UTC {Oldest}",
                completed, counts.Pending, counts.Blocked, counts.Oldest);
            return failed || counts.Blocked > 0 ? 1 : 0;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError("Image deletion worker stopped after {Completed} confirmations ({Type}).",
                completed, ex.GetType().Name);
            return 1;
        }
    }

    private sealed record Counts(long Pending, long Blocked, DateTime? Oldest);

    // One autocommitted statement. Never keep a transaction open across storage I/O.
    private static async Task<Claim?> ClaimAsync(AppDbContext db, DateTimeOffset now, CancellationToken ct)
    {
        var until = now.AddMinutes(2);
        return (await db.Database.SqlQuery<Claim>($"""
            UPDATE pending_image_deletions SET
                status = CASE WHEN attempts = 6 THEN 'blocked' ELSE 'leased' END,
                last_error = CASE WHEN attempts = 6 THEN 'lease_exhausted' END,
                lease_token = CASE WHEN attempts < 6 THEN gen_random_uuid() END,
                lease_until = CASE WHEN attempts < 6 THEN {until} END,
                attempts = least(attempts + 1, 6)
            WHERE id = (
                SELECT id FROM pending_image_deletions
                WHERE (status = 'pending' AND next_attempt <= {now})
                   OR (status = 'leased' AND lease_until <= {now})
                ORDER BY next_attempt, id LIMIT 1 FOR UPDATE SKIP LOCKED
            )
            RETURNING id AS "Id", coalesce(lease_token, {Guid.Empty}) AS "Token", attempts AS "Attempts",
                target AS "Target", object_key AS "Key", owner_id AS "Owner", prediction_id AS "Prediction",
                image_id AS "Image"
            """).ToListAsync(ct)).SingleOrDefault();
    }

    private static async Task<(string? Error, TimeSpan? Retry)> ValidateAsync(
        AppDbContext db, Claim job, string target, TimeProvider clock, CancellationToken ct)
    {
        if (job.Token == Guid.Empty) return ("lease_exhausted", null);
        if (job.Target != target) return ("wrong_target", null);
        if (!ImageDeletionTarget.Valid(job.Key, job.Owner, job.Prediction, job.Image)) return ("invalid_key", null);
        if (await db.PendingImageUploads.AnyAsync(x => x.Key == job.Key, ct))
            return ("upload_pending", TimeSpan.Zero);
        if (await IsReferencedAsync(db, job.Key, ct)) return ("referenced", null);
        var stillHeld = await db.Database.SqlQuery<int>($"""
            SELECT 1 AS "Value" FROM pending_image_deletions
            WHERE id = {job.Id} AND lease_token = {job.Token} AND lease_until > {clock.GetUtcNow().AddSeconds(10)}
            """).AnyAsync(ct);
        return stillHeld ? (null, null) : ("lease_lost", TimeSpan.Zero);
    }

    internal static async Task<bool> IsReferencedAsync(AppDbContext db, string key, CancellationToken ct) =>
        await db.PredictionImages.AnyAsync(x => x.ImagePublicId == key, ct) ||
        await db.Predictions.AnyAsync(x => x.ImagePublicId == key, ct) ||
        await db.Users.AnyAsync(x => x.AvatarUrl == ImageStorageKey.AvatarUrlPrefix + key, ct) ||
        await db.Plants.AnyAsync(x => x.ImageKey == key, ct) ||
        await db.Diseases.AnyAsync(x => x.ImageKey == key, ct) ||
        await db.Medicines.AnyAsync(x => x.ImageKey == key, ct);

    private static async Task<(string? Error, TimeSpan? Retry)> DeleteAsync(IImageStorage storage, string key, CancellationToken ct)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        try
        {
            if (await storage.DeleteImageAsync(key, timeout.Token).WaitAsync(timeout.Token)) return (null, null);
            return ("unconfirmed", TimeSpan.Zero);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return ("timeout", TimeSpan.Zero); }
        catch (ImageStorageException error)
        {
            return error.Permanent ? ("provider_denied", null) : ("unavailable", error.RetryAfter ?? TimeSpan.Zero);
        }
        catch (Exception ex) when (ex is IOException or TimeoutException or HttpRequestException)
        {
            return ("network", TimeSpan.Zero);
        }
    }
}
