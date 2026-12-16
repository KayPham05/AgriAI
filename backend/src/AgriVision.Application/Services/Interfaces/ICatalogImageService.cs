using Microsoft.AspNetCore.Http;

namespace AgriVision.Application.Services.Interfaces;

public record CatalogImageDto(string? ImageUrl);
public record CatalogImageContent(byte[] Content, string ContentType, bool IsPublic, string Version);

public interface ICatalogImageService
{
    Task<CatalogImageDto> UploadAsync(string kind, Guid id, Guid actorId, IFormFile file, CancellationToken ct);
    Task RemoveAsync(string kind, Guid id, Guid actorId, CancellationToken ct);
    Task<CatalogImageContent?> ReadAsync(string kind, Guid id, bool isAdmin, CancellationToken ct);
}
