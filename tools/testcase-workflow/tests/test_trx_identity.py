"""Reject unverified DisplayNames when a TRX supplies authoritative definitions."""

import tempfile
import unittest
from pathlib import Path

from tcworkflow.runners.reports import parse_trx_case_results


class TrxIdentityTests(unittest.TestCase):
    target = "AgriVision.ApiTests.Controllers.AdminContractTests.Admin_CannotDeactivateOrDemoteSelf"

    def parse(self, definitions):
        xml = f'''<TestRun>
          {definitions}
          <Results><UnitTestResult testId="result-id" testName="{self.target}"
            outcome="Passed" duration="00:00:00.01" /></Results>
        </TestRun>'''
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "results.trx"
            path.write_text(xml, encoding="utf-8")
            parsed, _ = parse_trx_case_results(path, [{
                "id": "API-ADMIN-02", "selector": f"FullyQualifiedName={self.target}",
            }], "identity-run", "2026-11-28T00:00:00Z", "api")
        return parsed[0]

    def test_unknown_result_id_cannot_fall_back_to_display_name_with_definitions(self):
        for definitions in (
            "<TestDefinitions />",
            '<TestDefinitions><UnitTest id="other-id"><TestMethod className="Other.Tests" '
            'name="OtherMethod" /></UnitTest></TestDefinitions>',
        ):
            with self.subTest(definitions=definitions):
                result = self.parse(definitions)
                self.assertEqual(result.status, "Blocked")
                self.assertIn("trx_matches=0", result.evidence)

    def test_incomplete_definition_cannot_fall_back_to_display_name(self):
        for method in ("", '<TestMethod name="OtherMethod" />', '<TestMethod className="Other.Tests" />'):
            with self.subTest(method=method):
                result = self.parse(f'<TestDefinitions><UnitTest id="result-id" name="{self.target}">'
                                    f'{method}</UnitTest></TestDefinitions>')
                self.assertEqual(result.status, "Blocked")
                self.assertIn("trx_matches=0", result.evidence)

    def test_legacy_trx_without_definitions_still_accepts_exact_name(self):
        result = self.parse("")
        self.assertEqual(result.status, "Passed")
        self.assertIn("trx_matches=1", result.evidence)
