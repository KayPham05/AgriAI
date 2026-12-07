using System.Text.Json.Nodes;
using AgriVision.Infrastructure.Persistence;

namespace AgriVision.TestSupport;

// Builds small catalog content files for importer tests. Names carry a suffix so tests can share one database.
public static class CatalogContentTestData
{
    public const string MocSuong = "Ca_chua___Moc_suong";
    public const string ChayLaSom = "Ca_chua___Chay_la_som";

    public static string ProductName(string suffix) => $"Thuoc_{suffix}";
    public static string DocumentTitle(string suffix) => $"Tai lieu {suffix}";

    private static JsonObject Draft() => new() { ["status"] = "draft", ["reviewer"] = null, ["reviewedAt"] = null, ["contentHash"] = "" };

    public static JsonObject Content(string suffix, string className = MocSuong, int classIndex = 6, string directions = "Doc ky nhan san pham.") => new()
    {
        ["diseases"] = new JsonArray(new JsonObject
        {
            ["className"] = className, ["classIndex"] = classIndex, ["description"] = $"Mo ta {suffix}", ["symptoms"] = "Trieu chung",
            ["treatment"] = "Xu ly", ["prevention"] = "Phong ngua", ["sources"] = new JsonArray(), ["review"] = Draft()
        }),
        ["medicines"] = new JsonArray(new JsonObject
        {
            ["productName"] = ProductName(suffix), ["activeIngredient"] = $"Hoat chat {suffix}", ["targetUse"] = "Mốc sương trên cà chua",
            ["labelReference"] = "Thong tu 75/2025", ["safetyWarning"] = "Doc nhan truoc khi dung.", ["sourceUrl"] = "https://example.test/registry",
            ["uses"] = new JsonArray(new JsonObject
            {
                ["className"] = className, ["classIndex"] = classIndex, ["labelDirections"] = directions, ["review"] = Draft()
            }),
            ["review"] = Draft()
        }),
        ["documents"] = new JsonArray(new JsonObject
        {
            ["title"] = DocumentTitle(suffix), ["content"] = $"Noi dung {suffix}", ["sourceUrl"] = "https://example.test/doc",
            ["classNames"] = new JsonArray(className), ["review"] = Draft()
        })
    };

    // Writes the content to a temp file with every entry approved by a human reviewer, except kinds rejected by `approve`.
    public static string WriteApproved(JsonObject root, Func<string, bool>? approve = null)
    {
        var content = CatalogContentFile.Parse(root.ToJsonString()).Content ?? throw new InvalidOperationException("Test content is invalid.");
        void Review(JsonNode? entry, EntryReview review)
        {
            entry!["review"] = approve?.Invoke(review.Kind) ?? true
                ? new JsonObject { ["status"] = "approved", ["reviewer"] = "Test Reviewer", ["reviewedAt"] = "2026-12-07", ["contentHash"] = review.Hash }
                : Draft();
        }
        for (var i = 0; i < content.Diseases.Count; i++) Review(root["diseases"]![i], content.Diseases[i].Review);
        for (var i = 0; i < content.Medicines.Count; i++)
        {
            Review(root["medicines"]![i], content.Medicines[i].Review);
            for (var j = 0; j < content.Medicines[i].Uses.Count; j++) Review(root["medicines"]![i]!["uses"]![j], content.Medicines[i].Uses[j].Review);
        }
        for (var i = 0; i < content.Documents.Count; i++) Review(root["documents"]![i], content.Documents[i].Review);
        return Write(root);
    }

    public static string Write(JsonObject root)
    {
        var path = Path.Combine(Path.GetTempPath(), $"catalog_content_{Guid.NewGuid():N}.json");
        File.WriteAllText(path, root.ToJsonString());
        return path;
    }

    public static async Task<(int Code, string Output)> RunAsync(IServiceProvider services, string path, bool dryRun = false)
    {
        var output = new StringWriter();
        var code = await CatalogContentImport.RunAsync(services, new CatalogContentImportOptions(path, dryRun), output, output);
        return (code, output.ToString());
    }
}
