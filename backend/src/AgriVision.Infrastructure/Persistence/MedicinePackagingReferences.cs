using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace AgriVision.Infrastructure.Persistence;

internal sealed record MedicinePackagingReference(
    [property: JsonPropertyName("product_key")] string ProductKey,
    [property: JsonPropertyName("image_url")] string ImageUrl,
    [property: JsonPropertyName("source_url")] string SourceUrl);

internal static class MedicinePackagingReferences
{
    private static readonly Lazy<Dictionary<string, MedicinePackagingReference>> Seed = new(() =>
        JsonSerializer.Deserialize<MedicinePackagingReference[]>(ReadVersion1Json())!
            .Concat(JsonSerializer.Deserialize<MedicinePackagingReference[]>(ReadVersion2Json())!)
            .Concat(JsonSerializer.Deserialize<MedicinePackagingReference[]>(ReadVersion3Json())!)
            .ToDictionary(reference => reference.ProductKey, StringComparer.Ordinal));

    public static MedicinePackagingReference? Find(string productName) =>
        Seed.Value.GetValueOrDefault(Regex.Replace(productName.ToLowerInvariant(), "[^a-z0-9]", ""));

    public static string ReadVersion1Json() => ReadJson("v1");

    public static string ReadVersion2Json() => ReadJson("v2");

    public static string ReadVersion3Json() => ReadJson("v3");

    private static string ReadJson(string version)
    {
        using var stream = typeof(MedicinePackagingReferences).Assembly
            .GetManifestResourceStream($"AgriVision.MedicinePackagingReferences.{version}.json")
            ?? throw new InvalidOperationException($"Missing medicine packaging reference data ({version}).");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }
}
