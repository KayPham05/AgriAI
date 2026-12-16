using System.Text.Json.Nodes;
using AgriVision.Infrastructure.Persistence;
using FluentAssertions;

namespace AgriVision.UnitTests.Services;

public class CatalogContentFileTests
{
    private const string Pair = "Ca_chua___Moc_suong";

    private static JsonObject Draft() => new() { ["status"] = "draft", ["reviewer"] = null, ["reviewedAt"] = null, ["contentHash"] = "" };

    private static JsonObject Use(string className = Pair, int index = 6) => new()
    {
        ["className"] = className, ["classIndex"] = index, ["labelDirections"] = "Doc nhan.", ["review"] = Draft()
    };

    private static JsonObject Medicine(string product = "Thuoc A") => new()
    {
        ["productName"] = product, ["activeIngredient"] = "Hoat chat X", ["targetUse"] = "Mốc sương", ["labelReference"] = "Thong tu",
        ["safetyWarning"] = "Doc nhan", ["sourceUrl"] = "https://example.org/a", ["uses"] = new JsonArray(Use()), ["review"] = Draft()
    };

    private static JsonObject Document(string title = "Tai lieu") => new()
    {
        ["title"] = title, ["content"] = "Noi dung", ["sourceUrl"] = "https://example.org/d",
        ["classNames"] = new JsonArray(Pair), ["review"] = Draft()
    };

    private static JsonObject Disease(string className = Pair, int index = 6) => new()
    {
        ["className"] = className, ["classIndex"] = index, ["description"] = "Mo ta", ["symptoms"] = "Trieu chung", ["treatment"] = "Xu ly",
        ["prevention"] = "Phong ngua", ["sources"] = new JsonArray(), ["review"] = Draft()
    };

    private static string File(JsonObject? disease = null, JsonObject? medicine = null, JsonObject? document = null) => new JsonObject
    {
        ["diseases"] = new JsonArray(disease ?? Disease()),
        ["medicines"] = new JsonArray(medicine ?? Medicine()),
        ["documents"] = new JsonArray(document ?? Document())
    }.ToJsonString();

    private static JsonObject Approve(JsonObject entry, string hash, string reviewer = "Nguyen Van A")
    {
        entry["review"] = new JsonObject { ["status"] = "approved", ["reviewer"] = reviewer, ["reviewedAt"] = "2026-12-07", ["contentHash"] = hash };
        return entry;
    }

    [Fact]
    public void Parse_RepositoryContent_IsValidAndEntirelySigned()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory != null && !System.IO.File.Exists(Path.Combine(directory.FullName, "database", "content", "tomato_catalog_content.json")))
            directory = directory.Parent;
        directory.Should().NotBeNull("the content file is tracked in the repository");

        var result = CatalogContentFile.Parse(System.IO.File.ReadAllText(Path.Combine(directory!.FullName, "database", "content", "tomato_catalog_content.json")));

        result.Errors.Should().BeEmpty();
        var content = result.Content!;
        content.Diseases.Should().HaveCount(10);
        content.Diseases.Should().OnlyContain(d => d.HasContent, "every tomato class, including Dom_vi_khuan and Khoe_manh, has its own content");
        content.Medicines.Should().HaveCount(26);
        content.Medicines.Sum(m => m.Uses.Count).Should().Be(33);
        content.Documents.Should().HaveCount(10);
        content.EntryCount.Should().Be(79);
        var all = content.Diseases.Select(d => d.Review).Concat(content.Medicines.Select(m => m.Review))
            .Concat(content.Medicines.SelectMany(m => m.Uses).Select(u => u.Review)).Concat(content.Documents.Select(d => d.Review)).ToList();
        all.Should().OnlyContain(r => r.Approved && r.PendingReason == null, "every entry is signed by the human reviewer");
        all.Select(r => r.Hash).Distinct().Should().HaveCount(content.EntryCount, "every entry has its own hash");
    }

    [Fact]
    public void Hash_IgnoresKeyOrderWhitespaceUnicodeFormAndReview_ButChangesWithContent()
    {
        var a = JsonNode.Parse("""{"b":"Cà chua","a":["x"," y "],"review":{"status":"draft"}}""")!.AsObject();
        var b = JsonNode.Parse("{\"a\":[\"x\",\"y\"],\"b\":\"Ca\\u0300 chua\",\"review\":{\"status\":\"approved\",\"reviewer\":\"Z\"}}")!.AsObject();
        var changed = JsonNode.Parse("""{"b":"Cà chua!","a":["x","y"]}""")!.AsObject();

        CatalogContentFile.Hash(a).Should().Be(CatalogContentFile.Hash(b));
        CatalogContentFile.Hash(a).Should().NotBe(CatalogContentFile.Hash(changed));
        CatalogContentFile.Hash(a).Should().MatchRegex("^[0-9a-f]{64}$");
    }

    [Fact]
    public void Hash_IsDeterministic_ForAFixedEntry() =>
        CatalogContentFile.Hash(JsonNode.Parse("""{"k":"v"}""")!.AsObject())
            .Should().Be(CatalogContentFile.Sha256("""{"k":"v"}"""));

    [Fact]
    public void Medicine_HashExcludesUses_AndUseHashDependsOnParentMedicine()
    {
        var one = CatalogContentFile.Parse(File(medicine: Medicine("Thuoc A"))).Content!.Medicines.Single();
        var withExtraUse = Medicine("Thuoc A");
        ((JsonArray)withExtraUse["uses"]!).Add(Use("Ca_chua___Chay_la_som", 0));
        var two = CatalogContentFile.Parse(File(medicine: withExtraUse)).Content!.Medicines.Single();
        var other = CatalogContentFile.Parse(File(medicine: Medicine("Thuoc B"))).Content!.Medicines.Single();

        two.Review.Hash.Should().Be(one.Review.Hash, "a medicine hash does not cover its uses");
        two.Uses.Single(u => u.ClassName == Pair).Review.Hash.Should().Be(one.Uses.Single().Review.Hash);
        other.Uses.Single().Review.Hash.Should().NotBe(one.Uses.Single().Review.Hash, "a use is bound to its parent medicine");
    }

    [Fact]
    public void Review_ApprovedOnlyWithHumanReviewerAndMatchingHash()
    {
        var hash = CatalogContentFile.Parse(File()).Content!.Documents.Single().Review.Hash;

        EntryReview Review(JsonObject document) => CatalogContentFile.Parse(File(document: document)).Content!.Documents.Single().Review;

        Review(Approve(Document(), hash)).Approved.Should().BeTrue();
        Review(Approve(Document(), hash.ToUpperInvariant())).Approved.Should().BeTrue();
        Review(Approve(Document(), hash, "Claude")).PendingReason.Should().Contain("Claude");
        Review(Approve(Document(), hash, " claude ")).Approved.Should().BeFalse();
        Review(Approve(Document(), hash, "  ")).PendingReason.Should().Contain("reviewer");
        Review(Approve(Document(), new string('0', 64))).PendingReason.Should().Contain("contentHash");
        var edited = Approve(Document(), hash);
        edited["content"] = "Noi dung da sua";
        Review(edited).Approved.Should().BeFalse("editing content after approval invalidates it");
        Review(Document()).PendingReason.Should().Be("draft");
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("rac")]
    [InlineData("07/12/2026")]
    [InlineData("2026-02-30")]
    [InlineData("missing")]
    public void Review_ApprovedNeedsAReviewDate(string? reviewedAt)
    {
        var hash = CatalogContentFile.Parse(File()).Content!.Documents.Single().Review.Hash;
        var document = Approve(Document(), hash);
        if (reviewedAt == "missing") document["review"]!.AsObject().Remove("reviewedAt");
        else document["review"]!["reviewedAt"] = reviewedAt;

        var review = CatalogContentFile.Parse(File(document: document)).Content!.Documents.Single().Review;

        review.Approved.Should().BeFalse();
        review.PendingReason.Should().Contain("reviewedAt");
    }

    [Theory]
    [InlineData("className", "Ca_chua___Nhen_do", "className/classIndex")]
    [InlineData("classIndex", 99, "className/classIndex")]
    [InlineData("unexpected", "x", "unknown property")]
    public void Parse_RejectsInvalidDiseaseEntries(string key, object value, string message)
    {
        var disease = Disease();
        disease[key] = JsonValue.Create(value);

        CatalogContentFile.Parse(File(disease: disease)).Errors.Should().Contain(e => e.Contains(message));
    }

    [Fact]
    public void Parse_RejectsPartialDiseaseContent_BecauseApprovalCoversTheWholeDisease()
    {
        var partial = Disease();
        partial.Remove("symptoms");

        CatalogContentFile.Parse(File(disease: partial)).Errors.Should().Contain(e => e.Contains("must be given together"));
    }

    [Fact]
    public void Parse_FormerlySharedDiseaseRows_AcceptFullContent_ButNotPartialContent()
    {
        // The catalog is tomato-only, so these rows may carry tomato content; the import still refuses a row another plant shares.
        foreach (var (name, index, condition) in new[] { ("Ca_chua___Dom_vi_khuan", 3, "Disease"), ("Ca_chua___Khoe_manh", 4, "Healthy") })
        {
            var full = Disease(name, index);
            full["conditionType"] = condition;
            CatalogContentFile.Parse(File(disease: full)).Errors.Should().BeEmpty();

            var partial = Disease(name, index);
            partial.Remove("treatment");
            CatalogContentFile.Parse(File(disease: partial)).Errors.Should().Contain(e => e.Contains("must be given together"));
        }

        var onlyCondition = new JsonObject
        {
            ["className"] = "Ca_chua___Dom_vi_khuan", ["classIndex"] = 3, ["conditionType"] = "Disease",
            ["sources"] = new JsonArray(), ["review"] = Draft()
        };
        CatalogContentFile.Parse(File(disease: onlyCondition)).Errors.Should().BeEmpty();
    }

    [Fact]
    public void Parse_RejectsMedicinesOnHealthyAndMosaicClasses()
    {
        foreach (var (name, index) in new[] { ("Ca_chua___Khoe_manh", 4), ("Ca_chua___Virus_kham_la", 8) })
        {
            var medicine = Medicine();
            medicine["uses"] = new JsonArray(Use(name, index));
            CatalogContentFile.Parse(File(medicine: medicine)).Errors.Should().Contain(e => e.Contains("must not have medicines"));
        }
    }

    [Fact]
    public void Parse_RejectsDuplicateNaturalKeys_AndBadFields()
    {
        var duplicated = new JsonObject
        {
            ["diseases"] = new JsonArray(Disease()),
            ["medicines"] = new JsonArray(Medicine(), Medicine("  thuoc a ")),
            ["documents"] = new JsonArray(Document(), Document(" TAI LIEU "))
        }.ToJsonString();
        var errors = CatalogContentFile.Parse(duplicated).Errors;
        errors.Should().Contain(e => e.StartsWith("Duplicate medicine"));
        errors.Should().Contain(e => e.StartsWith("Duplicate document title"));

        var bad = Medicine(new string('x', 201));
        bad["sourceUrl"] = "ftp://example.org/a";
        bad["safetyWarning"] = "   ";
        var badErrors = CatalogContentFile.Parse(File(medicine: bad)).Errors;
        badErrors.Should().Contain(e => e.Contains("200"));
        badErrors.Should().Contain(e => e.Contains("sourceUrl"));
        badErrors.Should().Contain(e => e.Contains("safetyWarning"));

        var noUses = Medicine();
        noUses["uses"] = new JsonArray();
        CatalogContentFile.Parse(File(medicine: noUses)).Errors.Should().Contain(e => e.Contains("at least one use"));
    }

    [Theory]
    [InlineData("not json")]
    [InlineData("[]")]
    [InlineData("{\"diseases\":[],\"medicines\":[],\"documents\":[],\"extra\":1}")]
    [InlineData("{\"diseases\":[],\"medicines\":[]}")]
    public void Parse_RejectsMalformedFiles(string json) =>
        CatalogContentFile.Parse(json).Content.Should().BeNull();

    [Fact]
    public void Parse_RejectsDuplicateJsonKeys() =>
        CatalogContentFile.Parse("""{"diseases":[],"diseases":[],"medicines":[],"documents":[]}""").Content.Should().BeNull();

    [Theory]
    [InlineData("--import-catalog-content a.json", "a.json", false)]
    [InlineData("--import-catalog-content a.json --dry-run", "a.json", true)]
    [InlineData("--import-catalog-content --dry-run a.json", "a.json", true)]
    public void TryParseArguments_AcceptsPathAndDryRun(string command, string path, bool dryRun)
    {
        var args = command.Split(' ');
        CatalogContentImport.TryParseArguments(args, out var options, out var error).Should().BeTrue();
        error.Should().BeNull();
        options.Should().Be(new CatalogContentImportOptions(path, dryRun));
    }

    [Theory]
    [InlineData("")]
    [InlineData("--import-catalog-content")]
    [InlineData("--import-catalog-content --dry-run")]
    [InlineData("--import-catalog-content a.json b.json")]
    [InlineData("--import-catalog-content a.json --dry-run --dry-run")]
    [InlineData("--import-catalog-content a.json --force")]
    public void TryParseArguments_RejectsWrongSyntax(string command)
    {
        var args = command.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        CatalogContentImport.TryParseArguments(args, out var options, out var error).Should().BeFalse();
        options.Should().BeNull();
        error.Should().Contain("Usage");
    }

    [Theory]
    [InlineData("missing")]
    [InlineData("invalid")]
    [InlineData("malformed-path")]
    public async Task RunAsync_WritesFailuresToTheErrorStream(string kind)
    {
        var path = kind == "malformed-path" ? "bad\0name.json" : Path.Combine(Path.GetTempPath(), $"catalog_content_{Guid.NewGuid():N}.json");
        if (kind == "invalid") await System.IO.File.WriteAllTextAsync(path, "{}");
        var output = new StringWriter();
        var error = new StringWriter();

        // These failures happen before the database is touched, so no service provider is needed.
        var code = await CatalogContentImport.RunAsync(null!, new CatalogContentImportOptions(path, false), output, error);

        code.Should().Be(1);
        error.ToString().Should().StartWith("ERROR:");
        output.ToString().Should().BeEmpty();
    }
}
