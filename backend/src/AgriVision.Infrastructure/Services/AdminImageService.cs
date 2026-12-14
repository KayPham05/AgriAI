using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Application.Services.Interfaces;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AgriVision.Infrastructure.Services;

public sealed class AdminImageService(AppDbContext db, IImageStorage storage, ImageDeletionTarget target) : IAdminImageService
{
    private static bool ValidKey(PredictionImage image) => image.Prediction.UserId is Guid owner &&
        ImageStorageKey.Matches(image.ImagePublicId, new ImageStorageContext(owner, image.PredictionId, image.Id));

    public async Task<ImageDownloadResult?> ReadAsync(Guid id, CancellationToken ct)
    {
        var image = await db.PredictionImages.AsNoTracking().Include(i => i.Prediction).SingleOrDefaultAsync(i => i.Id == id, ct);
        if (image == null || image.DeletedAt != null || image.ExpiresAt <= DateTime.UtcNow || !ValidKey(image)) return null;
        return await storage.ReadImageAsync(image.ImagePublicId!, ct);
    }

    public async Task DeleteAsync(Guid actorId, Guid id, CancellationToken ct)
    {
        await PredictionImageDeletion.RetireAsync(db, target, id, actorId, DateTime.UtcNow, ct);
    }
}
