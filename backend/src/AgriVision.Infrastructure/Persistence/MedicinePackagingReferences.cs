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
            .ToDictionary(reference => reference.ProductKey, StringComparer.Ordinal));

    public static MedicinePackagingReference? Find(string productName) =>
        Seed.Value.GetValueOrDefault(Regex.Replace(productName.ToLowerInvariant(), "[^a-z0-9]", ""));

    public static string ReadVersion1Json()
    {
        using var stream = typeof(MedicinePackagingReferences).Assembly
            .GetManifestResourceStream("AgriVision.MedicinePackagingReferences.v1.json")
            ?? throw new InvalidOperationException("Missing medicine packaging reference data.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }
}
