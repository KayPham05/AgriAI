using AgriVision.Application.Common.Interfaces.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace AgriVision.Infrastructure.Persistence;

public static class ImageExpiryCleanup
{
    public static async Task<int> RunAsync(IServiceProvider services, CancellationToken cancellationToken = default)
    {
        await using var scope = services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var storage = scope.ServiceProvider.GetRequiredService<IImageStorage>();
        var logger = scope.ServiceProvider.GetRequiredService<ILogger<AppDbContext>>();
        var now = DateTime.UtcNow;
        var target = scope.ServiceProvider.GetRequiredService<ImageDeletionTarget>();
        var images = await database.PredictionImages
            .Where(image => image.ExpiresAt <= now && image.DeletedAt == null)
            .Select(image => image.Id).ToListAsync(cancellationToken);
        var failed = false;
        var hidden = 0;
        foreach (var id in images)
        {
            try
            {
                if (await PredictionImageDeletion.RetireAsync(database, target, id, null, now, cancellationToken))
                    hidden++;
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                failed = true;
                logger.LogError("Image retirement failed for {ImageId} ({Type}).", id, exception.GetType().Name);
            }
        }
        // Durable intents survive lost acknowledgements and process termination.
        // One hour exceeds bounded request/upload/DB timeouts; do not touch live uploads.
        var staleBefore = now.AddHours(-1);
        var pending = await database.PendingImageUploads.Where(item => item.CreatedAt < staleBefore).ToListAsync(cancellationToken);
        foreach (var item in pending)
        {
            try
            {
                var referenced = await database.PredictionImages.AnyAsync(image => image.ImagePublicId == item.Key, cancellationToken)
                    || await database.Predictions.AnyAsync(prediction => prediction.ImagePublicId == item.Key, cancellationToken)
                    || await database.Users.AnyAsync(user => user.AvatarUrl == ImageStorageKey.AvatarUrlPrefix + item.Key, cancellationToken)
                    || await database.Plants.AnyAsync(plant => plant.ImageKey == item.Key, cancellationToken)
                    || await database.Diseases.AnyAsync(disease => disease.ImageKey == item.Key, cancellationToken)
                    || await database.Medicines.AnyAsync(medicine => medicine.ImageKey == item.Key, cancellationToken);
                if (!referenced && !await database.Database.SqlQuery<int>(
                    $"SELECT 1 AS \"Value\" FROM pending_image_deletions WHERE object_key = {item.Key}").AnyAsync(cancellationToken))
                {
                    if (!ImageStorageKey.IsSupported(item.Key) || !(item.Key.StartsWith("users/", StringComparison.Ordinal) || item.Key.StartsWith("category/", StringComparison.Ordinal)))
                        throw new InvalidOperationException("Invalid pending upload key.");
                    if (!await storage.DeleteImageAsync(item.Key, cancellationToken))
                        throw new InvalidOperationException("Pending upload deletion was not confirmed.");
                }
                database.PendingImageUploads.Remove(item);
                await database.SaveChangesAsync(cancellationToken);
            }
            catch (Exception error) when (error is not OperationCanceledException)
            {
                failed = true;
                database.Entry(item).State = EntityState.Unchanged;
                logger.LogError(error, "Pending image upload cleanup failed.");
            }
        }
        logger.LogInformation("Hidden {Hidden} of {ImageCount} expired images.", hidden, images.Count);
        var result = await ImageDeletionWorker.RunAsync(services, ct: cancellationToken);
        return failed ? 1 : result;
    }
}
