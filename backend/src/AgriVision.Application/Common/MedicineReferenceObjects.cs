using System.Text.Json;

namespace AgriVision.Application.Common;

internal static class MedicineReferenceObjects
{
    private static readonly Lazy<Dictionary<string, string>> Catalog = new(() =>
    {
        using var stream = typeof(MedicineReferenceObjects).Assembly.GetManifestResourceStream("medicine_reference_objects.json")
            ?? throw new InvalidOperationException("The medicine reference object catalog is missing.");
        return JsonSerializer.Deserialize<Dictionary<string, string>>(stream)
            ?? throw new InvalidOperationException("The medicine reference object catalog is invalid.");
    });

    public static string? Find(string? productName) => productName == null
        ? null
        : Catalog.Value.GetValueOrDefault(string.Concat(productName.ToLowerInvariant().Where(char.IsAsciiLetterOrDigit)));

    public static bool Contains(string key) => key.StartsWith("category/medicine/reference/", StringComparison.Ordinal) &&
        Catalog.Value.ContainsValue(key);
}
