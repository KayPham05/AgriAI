using System.Text.Json.Nodes;
using AgriVision.Infrastructure.Persistence;
using FluentAssertions;

namespace AgriVision.UnitTests.Services;

public class CatalogContentFileBranchTests
{
    [Fact]
    public void TitleKey_And_Hash_HandleWhitespaceAndNullProperties()
    {
        CatalogContentFile.TitleKey("   ").Should().BeEmpty();
        CatalogContentFile.TitleKey("  Thuốc   A ").Should().Be("thuốc a");

        var obj = new JsonObject
        {
            ["name"] = "  Test ",
            ["optional"] = null,
            ["review"] = new JsonObject { ["status"] = "draft" },
            ["excluded"] = "ignored"
        };
        var hash1 = CatalogContentFile.Hash(obj, "excluded");
        var hash2 = CatalogContentFile.Hash(new JsonObject { ["optional"] = null, ["name"] = "Test" });
        hash1.Should().Be(hash2);
    }

    [Fact]
    public void Parse_ReportsNonObjectItemsInvalidSourcesMissingReviewsAndInvalidTypes()
    {
        const string json = """
        {
          "diseases": [
            "not-an-object",
            {
              "className": 123,
              "classIndex": "bad",
              "conditionType": "UnknownType",
              "description": "Only description",
              "sources": "not-an-array"
            },
            {
              "className": "Ca_chua___Chay_la_som",
              "classIndex": 0,
              "sources": [
                "not-a-source-object",
                { "url": 42 }
              ],
              "review": {
                "status": "unknown-status"
              }
            }
          ],
          "medicines": [
            42,
            {
              "productName": 1,
              "activeIngredient": null,
              "targetUse": 2,
              "labelReference": false,
              "safetyWarning": [],
              "sourceUrl": 99,
              "uses": [
                "not-a-use",
                {
                  "className": "Ca_chua___Khoe_manh",
                  "classIndex": 4,
                  "labelDirections": null,
                  "review": {
                    "status": "approved",
                    "reviewer": "",
                    "reviewedAt": "not-a-date",
                    "contentHash": "bad"
                  }
                },
                {
                  "className": "Ca_chua___Virus_kham_la",
                  "classIndex": 8,
                  "labelDirections": "Apply",
                  "review": {
                    "status": "approved",
                    "reviewer": "Claude",
                    "reviewedAt": "2026-12-01",
                    "contentHash": "bad"
                  }
                }
              ],
              "review": {
                "status": "approved",
                "reviewer": "Human",
                "reviewedAt": "bad-date",
                "contentHash": "bad"
              }
            }
          ],
          "documents": [
            false,
            {
              "title": 123,
              "content": null,
              "sourceUrl": null,
              "classNames": [123, "Unknown_Class"],
              "review": "not-an-object"
            },
            {
              "title": "Doc 2",
              "content": "Body",
              "sourceUrl": "https://example.test/doc",
              "classNames": "not-an-array",
              "review": {
                "status": "approved",
                "reviewer": "Human",
                "reviewedAt": "2026-12-01",
                "contentHash": "mismatch"
              }
            }
          ]
        }
        """;

        var result = CatalogContentFile.Parse(json);

        Assert.Null(result.Content);
        result.Errors.Should().Contain(e => e.Contains("$.diseases[0] must be an object."));
        result.Errors.Should().Contain(e => e.Contains("$.diseases[1].sources must be an array."));
        result.Errors.Should().Contain(e => e.Contains("$.diseases[1].review is required."));
        result.Errors.Should().Contain(e => e.Contains("$.diseases[2].sources[0] must be an object."));
        result.Errors.Should().Contain(e => e.Contains("$.diseases[2].review.status must be 'draft' or 'approved'."));
        result.Errors.Should().Contain(e => e.Contains("$.medicines[0] must be an object."));
        result.Errors.Should().Contain(e => e.Contains("$.medicines[1].uses[0] must be an object."));
        result.Errors.Should().Contain(e => e.Contains("'Ca_chua___Khoe_manh' must not have medicines."));
        result.Errors.Should().Contain(e => e.Contains("'Ca_chua___Virus_kham_la' must not have medicines."));
        result.Errors.Should().Contain(e => e.Contains("$.documents[0] must be an object."));
        result.Errors.Should().Contain(e => e.Contains("$.documents[1].classNames contains an unknown tomato class."));
        result.Errors.Should().Contain(e => e.Contains("$.documents[1].classNames must contain at least one tomato class."));
        result.Errors.Should().Contain(e => e.Contains("$.documents[1].review is required."));
        result.Errors.Should().Contain(e => e.Contains("$.documents[2].classNames must contain at least one tomato class."));
    }

    [Fact]
    public void Parse_RejectsNonObjectRootAndReviewPendingReasons()
    {
        var nonObject = CatalogContentFile.Parse("[]");
        Assert.Null(nonObject.Content);
        nonObject.Errors.Should().Contain("The root must be a JSON object.");

        // Approved review with missing reviewer / Claude / bad date / hash mismatch remain unapproved without parse errors
        const string validWithPendingReviews = """
        {
          "diseases": [
            {
              "className": "Ca_chua___Chay_la_som",
              "classIndex": 0,
              "sources": [{ "url": "https://example.test/source" }],
              "review": { "status": "approved", "reviewer": "Human", "reviewedAt": "2026-12-01", "contentHash": "wrong" }
            }
          ],
          "medicines": [
            {
              "productName": "Prod A",
              "activeIngredient": "Active A",
              "targetUse": "Target",
              "labelReference": "Label",
              "safetyWarning": "Warning",
              "sourceUrl": "https://example.test/med",
              "uses": [
                {
                  "className": "Ca_chua___Chay_la_som",
                  "classIndex": 0,
                  "labelDirections": "Spray",
                  "review": { "status": "approved", "reviewer": "Claude", "reviewedAt": "2026-12-01", "contentHash": "wrong" }
                }
              ],
              "review": { "status": "approved", "reviewer": "", "reviewedAt": "2026-12-01", "contentHash": "wrong" }
            }
          ],
          "documents": [
            {
              "title": "Guide",
              "content": "Detailed content",
              "sourceUrl": "https://example.test/guide",
              "classNames": ["Ca_chua___Chay_la_som"],
              "review": { "status": "approved", "reviewer": "Human", "reviewedAt": "12-01-2026", "contentHash": "wrong" }
            }
          ]
        }
        """;

        var parsed = CatalogContentFile.Parse(validWithPendingReviews);
        parsed.Errors.Should().BeEmpty();
        Assert.NotNull(parsed.Content);
        parsed.Content.EntryCount.Should().Be(4);
        parsed.Content.Diseases[0].Review.PendingReason.Should().Contain("contentHash");
        parsed.Content.Medicines[0].Review.PendingReason.Should().Contain("reviewer is missing");
        parsed.Content.Medicines[0].Uses[0].Review.PendingReason.Should().Contain("human");
        parsed.Content.Documents[0].Review.PendingReason.Should().Contain("yyyy-MM-dd");
    }
}
