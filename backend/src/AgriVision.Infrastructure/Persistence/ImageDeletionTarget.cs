using AgriVision.Application.Common.Interfaces.Services;
using AgriVision.Infrastructure.Services;
using Microsoft.Extensions.Configuration;

namespace AgriVision.Infrastructure.Persistence;

public sealed class ImageDeletionTarget(IConfiguration configuration)
{
    private readonly string? _value = Uri.TryCreate(configuration["R2:ServiceUrl"], UriKind.Absolute, out var uri)
        && uri.Scheme == "https" && uri.IsDefaultPort && uri.AbsolutePath == "/" &&
        configuration["R2:BucketName"] is { Length: > 0 } bucket
            ? $"{uri.Host}/{bucket}"
            : null;

    public string Value => _value ?? throw new ImageStorageException("Missing deletion target.");

    internal static bool Valid(string? key, Guid owner, Guid prediction, Guid image) =>
        owner != Guid.Empty && prediction != Guid.Empty && image != Guid.Empty &&
        key != null && ImageStorageKey.IsSupported(key) &&
        key == ImageStorageKey.Create(new(owner, prediction, image), Path.GetExtension(key));
}
