using AgriVision.Application.Common.Interfaces.Services;

namespace AgriVision.Infrastructure.Services;

internal static class BundledCatalogImages
{
    private const string Prefix = "bundled/catalog/v1/";

    public static bool IsBundled(string? key) => key?.StartsWith(Prefix, StringComparison.Ordinal) == true;

    public static async Task<ImageDownloadResult?> ReadAsync(string key, CancellationToken ct)
    {
        var name = key[Prefix.Length..];
        if (name.Contains('/') || name.Contains('\\')) return null;

        var contentType = Path.GetExtension(name) switch
        {
            ".jpg" => "image/jpeg",
            ".webp" => "image/webp",
            _ => null
        };
        if (contentType == null) return null;

        using var source = typeof(BundledCatalogImages).Assembly
            .GetManifestResourceStream($"AgriVision.CatalogReferences.{name}");
        if (source == null) return null;

        using var output = new MemoryStream();
        await source.CopyToAsync(output, ct);
        return new ImageDownloadResult(output.ToArray(), contentType);
    }
}
