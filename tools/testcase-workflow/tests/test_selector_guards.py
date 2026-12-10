import sys
import unittest

from tests.helpers import REPO_ROOT as ROOT
WORKFLOW = ROOT / "tools" / "testcase-workflow" / "workflow.py"
sys.path.insert(0, str(WORKFLOW.parent))


from tests.helpers.csharp_selector import _validate_dotnet_selector_in_source

class SelectorGuardTests(unittest.TestCase):
    def test_dotnet_selector_guard_detects_bad_namespace_class_and_method(self):
        source = (
            "namespace AgriVision.ApiTests.Controllers;\n\n"
            "public partial class GuestPredictionsControllerTests\n{\n"
            "    [Theory]\n"
            "    [InlineData(\"\", 400)]\n"
            "    public async Task GuestSave_RejectsMalformedOrMissingTokens(string token, int code) {}\n"
            "}\n\n"
            "public partial class GuestPredictionsControllerTests\n{\n"
            "    [Fact, Trait(\"ApiCase\", \"partial.second\")]\n"
            "    public async Task SecondPartialDeclaration_Fact() {}\n"
            "}\n\n"
            "public sealed class PredictionsControllerTests(AgriVisionFactory factory) : IClassFixture<AgriVisionFactory>\n{\n"
            "    [Trait(\"ApiCase\", \"pred.valid\")]\n"
            "    [Fact]\n"
            "    public async Task CreatePrediction_ShouldReturn503_WhenAiIsUnavailable()\n"
            "    {\n"
            "        var fake = \"[Fact] public async Task FakeInsideString() {}\";\n"
            "        void LocalHelper() {}\n"
            "    }\n\n"
            "    public async Task PublicHelperWithoutTestAttribute() {}\n\n"
            "    [Trait(\"ApiCase\", \"missing.fact\")]\n"
            "    public async Task PublicHelperWithOnlyTrait() {}\n\n"
            "    private static async Task LoginAsync(HttpClient client) {}\n\n"
            "    [Fact]\n"
            "    private async Task PrivateFactMethod() {}\n\n"
            "    private sealed class FailingDeletionStorage : IImageStorage\n"
            "    {\n"
            "        public Task<bool> DeleteImageAsync(string publicId) => Task.FromResult(false);\n"
            "        [Fact]\n"
            "        public async Task NestedClassFact() {}\n"
            "    }\n"
            "}\n\n"
            "public class OtherControllerTests\n{\n"
            "    [Fact]\n"
            "    public async Task MethodOnlyInOtherClass() {}\n"
            "}\n\n"
            "private sealed class PrivateTopLevelHelper\n{\n"
            "    [Fact]\n"
            "    public async Task HelperFact() {}\n"
            "}\n"
        )
        for valid_selector in (
            "FullyQualifiedName=AgriVision.ApiTests.Controllers.GuestPredictionsControllerTests.GuestSave_RejectsMalformedOrMissingTokens",
            "FullyQualifiedName~GuestPredictionsControllerTests.GuestSave_RejectsMalformedOrMissingTokens",
            "FullyQualifiedName~AgriVision.ApiTests.Controllers.GuestPredictionsControllerTests.GuestSave_RejectsMalformedOrMissingTokens",
            "FullyQualifiedName=AgriVision.ApiTests.Controllers.GuestPredictionsControllerTests.SecondPartialDeclaration_Fact",
            "FullyQualifiedName=AgriVision.ApiTests.Controllers.PredictionsControllerTests.CreatePrediction_ShouldReturn503_WhenAiIsUnavailable",
            "FullyQualifiedName~PredictionsControllerTests.CreatePrediction_ShouldReturn503_WhenAiIsUnavailable",
            "FullyQualifiedName=AgriVision.ApiTests.Controllers.OtherControllerTests.MethodOnlyInOtherClass",
        ):
            with self.subTest(valid_selector=valid_selector):
                self.assertIsNone(_validate_dotnet_selector_in_source(valid_selector, source))

        theory = "FullyQualifiedName=AgriVision.ApiTests.Controllers.GuestPredictionsControllerTests.GuestSave_RejectsMalformedOrMissingTokens"
        self.assertIsNone(_validate_dotnet_selector_in_source(theory, source, min_trx_matches=1))
        self.assertIn("requires min_trx_matches=1", _validate_dotnet_selector_in_source(theory, source, min_trx_matches=2))

        for bad_selector, expected_error in (
            ("FullyQualifiedName=Wrong.Namespace.GuestPredictionsControllerTests.GuestSave_RejectsMalformedOrMissingTokens", "namespace"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.GuestPredictionSaveTests.GuestSave_RejectsMalformedOrMissingTokens", "class"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.GuestPredictionsControllerTests.MissingMethod", "method"),
            ("FullyQualifiedName~WrongClass.GuestSave_RejectsMalformedOrMissingTokens", "class"),
            ("FullyQualifiedName~Wrong.Namespace.GuestPredictionsControllerTests.GuestSave_RejectsMalformedOrMissingTokens", "namespace"),
            ("FullyQualifiedName=GuestPredictionsControllerTests.GuestSave_RejectsMalformedOrMissingTokens", "namespace.Class.Method"),
            # (a) Method in a different class in the same file (nested helper or sibling class) / non-public class
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.PredictionsControllerTests.MethodOnlyInOtherClass", "method"),
            ("FullyQualifiedName~PredictionsControllerTests.MethodOnlyInOtherClass", "method"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.PredictionsControllerTests.DeleteImageAsync", "method"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.PredictionsControllerTests.NestedClassFact", "method"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.FailingDeletionStorage.DeleteImageAsync", "class"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.FailingDeletionStorage.NestedClassFact", "class"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.PrivateTopLevelHelper.HelperFact", "class"),
            ("FullyQualifiedName~PrivateTopLevelHelper.HelperFact", "class"),
            # (b) Private helper method inside the right class (with or without [Fact])
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.PredictionsControllerTests.LoginAsync", "method"),
            ("FullyQualifiedName~PredictionsControllerTests.LoginAsync", "method"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.PredictionsControllerTests.PrivateFactMethod", "method"),
            # (c) Public non-test method without [Fact]/[Theory] (including directly after a [Fact] method)
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.PredictionsControllerTests.PublicHelperWithoutTestAttribute", "method"),
            ("FullyQualifiedName~PredictionsControllerTests.PublicHelperWithoutTestAttribute", "method"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.PredictionsControllerTests.PublicHelperWithOnlyTrait", "method"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.PredictionsControllerTests.FakeInsideString", "method"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.PredictionsControllerTests.LocalHelper", "method"),
        ):
            with self.subTest(bad_selector=bad_selector):
                error = _validate_dotnet_selector_in_source(bad_selector, source)
                self.assertIsNotNone(error)
                self.assertIn(expected_error, error)

        # Also guard against real helper classes and private helpers in PredictionsControllerTests.cs.
        real_pred_source = (
            ROOT / "backend" / "tests" / "AgriVision.ApiTests" / "Controllers" / "PredictionsControllerTests.cs"
        ).read_text(encoding="utf-8")
        for bad_real_selector, expected_error in (
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.PredictionsControllerTests.LoginAsync", "method"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.PredictionsControllerTests.DeleteImageAsync", "method"),
            ("FullyQualifiedName=AgriVision.ApiTests.Controllers.FailingDeletionStorage.DeleteImageAsync", "class"),
        ):
            with self.subTest(bad_real_selector=bad_real_selector):
                error = _validate_dotnet_selector_in_source(bad_real_selector, real_pred_source)
                self.assertIsNotNone(error)
                self.assertIn(expected_error, error)
