using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using AgriVision.Application.Common;
using AgriVision.Application.Services.Implementations;

namespace AgriVision.Infrastructure.Persistence;

// One reviewed entry: the hash binds a reviewer's approval to the exact content that was read.
public sealed record EntryReview(string Kind, string Key, string Hash, bool Approved, string? PendingReason);

public sealed record DiseaseEntry(string ClassName, int ClassIndex, string? ConditionType, string? Description,
    string? Symptoms, string? Treatment, string? Prevention, EntryReview Review)
{
    public bool HasContent => Description != null || Symptoms != null || Treatment != null || Prevention != null;
}

public sealed record UseEntry(string ClassName, int ClassIndex, string LabelDirections, EntryReview Review);

public sealed record MedicineEntry(string ProductName, string ActiveIngredient, string TargetUse, string LabelReference,
    string SafetyWarning, string SourceUrl, IReadOnlyList<UseEntry> Uses, EntryReview Review);

public sealed record DocumentEntry(string Title, string Content, string SourceUrl, IReadOnlyList<string> ClassNames, EntryReview Review);

public sealed record CatalogContent(IReadOnlyList<DiseaseEntry> Diseases, IReadOnlyList<MedicineEntry> Medicines,
    IReadOnlyList<DocumentEntry> Documents)
{
    public int EntryCount => Diseases.Count + Medicines.Count + Medicines.Sum(m => m.Uses.Count) + Documents.Count;
}

public sealed record CatalogContentParseResult(CatalogContent? Content, IReadOnlyList<string> Errors);

// Parses and validates tomato_catalog_content.json without touching the database.
public static class CatalogContentFile
{
    public const string ReviewerClaude = "Claude";
    private static readonly HashSet<string> SharedDiseases = ["Ca_chua___Dom_vi_khuan", "Ca_chua___Khoe_manh"];
    private static readonly JsonSerializerOptions HashJson = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    public static CatalogContentParseResult Parse(string json)
    {
        try { return ParseCore(json); }
        // JsonNode objects are materialized lazily, so a duplicate property surfaces here rather than in JsonNode.Parse.
        catch (Exception error) when (error is JsonException or ArgumentException)
        {
            return new(null, [$"The file is not valid JSON: {error.Message}"]);
        }
    }

    private static CatalogContentParseResult ParseCore(string json)
    {
        var errors = new List<string>();
        var root = JsonNode.Parse(json);
        if (root is not JsonObject top) return new(null, ["The root must be a JSON object."]);
        Unknown(top, "$", ["diseases", "medicines", "documents"], errors);

        var diseases = Items(top, "diseases", errors).Select((node, i) => Disease(node, $"$.diseases[{i}]", errors)).OfType<DiseaseEntry>().ToList();
        var medicines = Items(top, "medicines", errors).Select((node, i) => Medicine(node, $"$.medicines[{i}]", errors)).OfType<MedicineEntry>().ToList();
        var documents = Items(top, "documents", errors).Select((node, i) => Document(node, $"$.documents[{i}]", errors)).OfType<DocumentEntry>().ToList();

        Duplicates(diseases.Select(d => d.ClassName), "disease className", errors);
        Duplicates(medicines.Select(m => MedicineKey(m.ProductName, m.ActiveIngredient)), "medicine productName+activeIngredient", errors);
        Duplicates(documents.Select(d => TitleKey(d.Title)), "document title", errors);
        return errors.Count > 0 ? new(null, errors) : new(new CatalogContent(diseases, medicines, documents), errors);
    }

    public static string MedicineKey(string productName, string activeIngredient) => $"{TitleKey(productName)}|{TitleKey(activeIngredient)}";

    public static string TitleKey(string value) =>
        (CatalogText.Normalize(value) ?? string.Empty).Normalize(NormalizationForm.FormC).ToLowerInvariant();

    // SHA-256 of the entry as canonical JSON: sorted keys, NFC, trimmed strings, `review` excluded.
    public static string Hash(JsonObject entry, params string[] excludedKeys)
    {
        var copy = new JsonObject();
        foreach (var (key, value) in entry)
            if (key != "review" && !excludedKeys.Contains(key)) copy[key] = value?.DeepClone();
        return Sha256(Canonical(copy)!.ToJsonString(HashJson));
    }

    public static string Sha256(string text) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text))).ToLowerInvariant();

    private static JsonNode? Canonical(JsonNode? node)
    {
        switch (node)
        {
            case null: return null;
            case JsonObject obj:
                var sorted = new JsonObject();
                foreach (var (key, value) in obj.OrderBy(p => p.Key, StringComparer.Ordinal)) sorted[key] = Canonical(value);
                return sorted;
            case JsonArray array:
                var items = new JsonArray();
                foreach (var item in array) items.Add(Canonical(item));
                return items;
            case JsonValue value when value.GetValueKind() == JsonValueKind.String:
                return JsonValue.Create(value.GetValue<string>().Normalize(NormalizationForm.FormC).Trim());
            default: return node.DeepClone();
        }
    }

    private static DiseaseEntry? Disease(JsonNode? node, string path, List<string> errors)
    {
        if (node is not JsonObject obj) { errors.Add($"{path} must be an object."); return null; }
        Unknown(obj, path, ["className", "classIndex", "conditionType", "description", "symptoms", "treatment", "prevention", "sources", "review"], errors);
        var (name, index) = ClassPair(obj, path, errors);
        var shared = name != null && SharedDiseases.Contains(name);
        string? Optional(string key) => obj.ContainsKey(key) ? Text(obj, key, path, errors) : null;
        var entry = new DiseaseEntry(name ?? "", index, Optional("conditionType"), Optional("description"), Optional("symptoms"),
            Optional("treatment"), Optional("prevention"), Review(obj, path, errors, "disease", name ?? "?", Hash(obj)));
        if (entry.ConditionType is not (null or "Disease" or "Healthy"))
            errors.Add($"{path}.conditionType must be 'Disease' or 'Healthy'.");
        // Shared rows belong to other plants too: only the condition type may be written there.
        if (shared && entry.HasContent) errors.Add($"{path}: the shared disease row '{name}' must not carry description/symptoms/treatment/prevention.");
        // Approval marks the whole disease content as reviewed, so a partial entry would approve fields nobody read.
        if (!shared && entry.HasContent && (entry.Description == null || entry.Symptoms == null || entry.Treatment == null || entry.Prevention == null))
            errors.Add($"{path}: description, symptoms, treatment and prevention must be given together.");
        if (obj["sources"] is JsonArray sources)
        {
            for (var i = 0; i < sources.Count; i++)
            {
                if (sources[i] is JsonObject source) Url(source, "url", $"{path}.sources[{i}]", errors);
                else errors.Add($"{path}.sources[{i}] must be an object.");
            }
        }
        else errors.Add($"{path}.sources must be an array.");
        return entry;
    }

    private static MedicineEntry? Medicine(JsonNode? node, string path, List<string> errors)
    {
        if (node is not JsonObject obj) { errors.Add($"{path} must be an object."); return null; }
        Unknown(obj, path, ["productName", "activeIngredient", "targetUse", "labelReference", "safetyWarning", "sourceUrl", "uses", "review"], errors);
        var product = Text(obj, "productName", path, errors, 200) ?? "";
        var active = Text(obj, "activeIngredient", path, errors) ?? "";
        var parent = new JsonObject { ["productName"] = product, ["activeIngredient"] = active };
        var uses = Items(obj, "uses", errors, path).Select((use, i) => Use(use, $"{path}.uses[{i}]", parent, errors)).OfType<UseEntry>().ToList();
        if (uses.Count == 0) errors.Add($"{path}.uses must contain at least one use.");
        Duplicates(uses.Select(u => u.ClassName), $"{path} use className", errors);
        // A medicine's own hash ignores its uses; each use has its own review.
        return new MedicineEntry(product, active, Text(obj, "targetUse", path, errors) ?? "", Text(obj, "labelReference", path, errors) ?? "",
            Text(obj, "safetyWarning", path, errors) ?? "", Url(obj, "sourceUrl", path, errors) ?? "", uses,
            Review(obj, path, errors, "medicine", $"{product} / {active}", Hash(obj, "uses")));
    }

    private static UseEntry? Use(JsonNode? node, string path, JsonObject parent, List<string> errors)
    {
        if (node is not JsonObject obj) { errors.Add($"{path} must be an object."); return null; }
        Unknown(obj, path, ["className", "classIndex", "labelDirections", "review"], errors);
        var (name, index) = ClassPair(obj, path, errors);
        if (name == "Ca_chua___Khoe_manh" || name == "Ca_chua___Virus_kham_la")
            errors.Add($"{path}: '{name}' must not have medicines.");
        // The use hash also covers its parent medicine, so a use cannot be approved for another product.
        var hashed = new JsonObject();
        foreach (var (key, value) in obj) if (key != "review") hashed[key] = value?.DeepClone();
        hashed["medicine"] = parent.DeepClone();
        var key2 = $"{parent["productName"]} / {parent["activeIngredient"]} / {name}";
        return new UseEntry(name ?? "", index, Text(obj, "labelDirections", path, errors) ?? "",
            Review(obj, path, errors, "use", key2, Hash(hashed)));
    }

    private static DocumentEntry? Document(JsonNode? node, string path, List<string> errors)
    {
        if (node is not JsonObject obj) { errors.Add($"{path} must be an object."); return null; }
        Unknown(obj, path, ["title", "content", "sourceUrl", "classNames", "review"], errors);
        var title = Text(obj, "title", path, errors, 200) ?? "";
        var names = new List<string>();
        if (obj["classNames"] is JsonArray array)
            foreach (var item in array)
            {
                var name = item is JsonValue v && v.GetValueKind() == JsonValueKind.String ? v.GetValue<string>() : null;
                if (name == null || !TomatoDiagnosisScope.Names.Contains(name)) errors.Add($"{path}.classNames contains an unknown tomato class.");
                else names.Add(name);
            }
        if (names.Count == 0) errors.Add($"{path}.classNames must contain at least one tomato class.");
        Duplicates(names, $"{path} classNames", errors);
        return new DocumentEntry(title, Text(obj, "content", path, errors) ?? "", Url(obj, "sourceUrl", path, errors) ?? "", names,
            Review(obj, path, errors, "document", title, Hash(obj)));
    }

    private static EntryReview Review(JsonObject obj, string path, List<string> errors, string kind, string key, string hash)
    {
        if (obj["review"] is not JsonObject review)
        {
            errors.Add($"{path}.review is required.");
            return new(kind, key, hash, false, "missing review");
        }
        Unknown(review, $"{path}.review", ["status", "reviewer", "reviewedAt", "contentHash"], errors);
        string? Read(string name) => review[name] is JsonValue v && v.GetValueKind() == JsonValueKind.String ? v.GetValue<string>().Trim() : null;
        var status = Read("status");
        if (status is not ("draft" or "approved")) { errors.Add($"{path}.review.status must be 'draft' or 'approved'."); return new(kind, key, hash, false, "invalid status"); }
        if (status == "draft") return new(kind, key, hash, false, "draft");
        var reviewer = Read("reviewer");
        if (string.IsNullOrEmpty(reviewer)) return new(kind, key, hash, false, "reviewer is missing");
        if (reviewer.Equals(ReviewerClaude, StringComparison.OrdinalIgnoreCase)) return new(kind, key, hash, false, "reviewer must be a human, not Claude");
        if (!string.Equals(Read("contentHash"), hash, StringComparison.OrdinalIgnoreCase))
            return new(kind, key, hash, false, "contentHash does not match the current content");
        return new(kind, key, hash, true, null);
    }

    private static (string? Name, int Index) ClassPair(JsonObject obj, string path, List<string> errors)
    {
        var name = obj["className"] is JsonValue n && n.GetValueKind() == JsonValueKind.String ? n.GetValue<string>() : null;
        var index = obj["classIndex"] is JsonValue i && i.GetValueKind() == JsonValueKind.Number && i.TryGetValue<int>(out var parsed) ? parsed : -1;
        if (name == null || index < 0 || index >= TomatoDiagnosisScope.Names.Count || TomatoDiagnosisScope.Names[index] != name)
        {
            errors.Add($"{path}: className/classIndex is not a valid tomato class pair.");
            return (null, -1);
        }
        return (name, index);
    }

    private static string? Text(JsonObject obj, string key, string path, List<string> errors, int? max = null)
    {
        try
        {
            if (obj[key] is not JsonValue value || value.GetValueKind() != JsonValueKind.String) throw new ArgumentException($"{key} is required.");
            return CatalogValidation.Text(value.GetValue<string>(), key, max);
        }
        catch (ArgumentException error) { errors.Add($"{path}: {error.Message}"); return null; }
    }

    private static string? Url(JsonObject obj, string key, string path, List<string> errors)
    {
        try
        {
            if (obj[key] is not JsonValue value || value.GetValueKind() != JsonValueKind.String) throw new ArgumentException($"{key} is required.");
            return CatalogValidation.Source(value.GetValue<string>());
        }
        catch (ArgumentException error) { errors.Add($"{path}.{key}: {error.Message}"); return null; }
    }

    private static IEnumerable<JsonNode?> Items(JsonObject obj, string key, List<string> errors, string path = "$")
    {
        if (obj[key] is JsonArray array) return array;
        errors.Add($"{path}.{key} must be an array.");
        return [];
    }

    private static void Unknown(JsonObject obj, string path, string[] allowed, List<string> errors)
    {
        foreach (var key in obj.Select(p => p.Key).Where(k => !allowed.Contains(k)))
            errors.Add($"{path}: unknown property '{key}'.");
    }

    private static void Duplicates(IEnumerable<string> keys, string what, List<string> errors)
    {
        foreach (var group in keys.GroupBy(k => k).Where(g => g.Count() > 1))
            errors.Add($"Duplicate {what}: {group.Key}");
    }
}
