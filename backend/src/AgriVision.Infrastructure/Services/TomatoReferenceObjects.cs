namespace AgriVision.Infrastructure.Services;

internal static class TomatoReferenceObjects
{
    private const string CatalogPrefix = "bundled/catalog/v1/";
    private const string ObjectPrefix = "category/tomato/reference/v1/";

    private static readonly HashSet<string> Files = new(StringComparer.Ordinal)
    {
        "tomato-bacterial-spot.webp",
        "tomato-early-blight.jpg",
        "tomato-healthy.webp",
        "tomato-late-blight.jpg",
        "tomato-leaf-mold.jpg",
        "tomato-mosaic-virus.jpg",
        "tomato-plant.jpg",
        "tomato-septoria.jpg",
        "tomato-spider-mite.jpg",
        "tomato-target-spot.jpg",
        "tomato-yellow-leaf-curl.jpg",
    };

    public static bool IsReference(string? key) => key?.StartsWith(CatalogPrefix, StringComparison.Ordinal) == true;

    public static string? Find(string key) => Files.Contains(key[CatalogPrefix.Length..])
        ? ObjectPrefix + key[CatalogPrefix.Length..] : null;

    public static bool Contains(string key) => key.StartsWith(ObjectPrefix, StringComparison.Ordinal) &&
        Files.Contains(key[ObjectPrefix.Length..]);
}
