import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from tests.helpers import REPO_ROOT as ROOT
WORKFLOW = ROOT / "tools" / "testcase-workflow" / "workflow.py"
sys.path.insert(0, str(WORKFLOW.parent))
from tcworkflow.runners.executors import parse_trx_case_results, parse_vitest_case_results, run_case, run_group


class RunnerReportTests(unittest.TestCase):
    def test_run_group_api_parses_trx_per_case_for_theory_failure_and_non_executed(self):
        trx_xml = """<?xml version="1.0" encoding="utf-8"?>
<TestRun xmlns="http://microsoft.com/schemas/VisualStudio/TeamTest/2010">
  <TestDefinitions>
    <UnitTest id="t1" name="InvalidGuestUpload">
      <TestMethod className="AgriVision.ApiTests.Controllers.GuestPredictionsControllerTests" name="InvalidGuestUpload_ShouldFailBeforeInferenceOrStorage" />
    </UnitTest>
    <UnitTest id="t2" name="InvalidExtension">
      <TestMethod className="AgriVision.ApiTests.Controllers.PredictionsControllerTests" name="CreatePrediction_ShouldReturnBadRequest_WhenFileExtensionIsInvalid" />
    </UnitTest>
  </TestDefinitions>
  <Results>
    <UnitTestResult testId="t1" testName="InvalidGuestUpload(null, true)" outcome="Passed" duration="00:00:00.1000000" />
    <UnitTestResult testId="t1" testName="InvalidGuestUpload('', false)" outcome="Passed" duration="00:00:00.2000000" />
    <UnitTestResult testId="t1" testName="InvalidGuestUpload('empty.jpg', true)" outcome="Passed" duration="00:00:00.1500000" />
    <UnitTestResult testId="t2" testName="CreatePrediction_ShouldReturnBadRequest_WhenFileExtensionIsInvalid" outcome="Failed" duration="00:00:00.0500000">
      <Output><ErrorInfo><Message>Expected 400 BadRequest but found 500</Message></ErrorInfo></Output>
    </UnitTestResult>
  </Results>
  <ResultSummary outcome="Failed">
    <Counters total="4" executed="4" passed="3" failed="1" />
  </ResultSummary>
</TestRun>"""
        emitted = []

        def fake_run(cmd, **_kwargs):
            res_dir = Path(cmd[cmd.index("--results-directory") + 1])
            (res_dir / "api-results.trx").write_text(trx_xml, encoding="utf-8")
            return subprocess.CompletedProcess(cmd, 1, stdout="failed", stderr="")

        with patch("tcworkflow.runners.executors.subprocess.run", side_effect=fake_run), patch("tcworkflow.registry.state.emit_result", side_effect=emitted.append):
            ok = run_group("api")

        self.assertFalse(ok)
        by_id = {item.id: item for item in emitted}
        self.assertEqual(by_id["API-PRED-01"].status, "Passed")
        self.assertEqual(by_id["API-PRED-01"].evidence_kind, "per_case")
        self.assertIn("trx_matches=3", by_id["API-PRED-01"].evidence)
        self.assertEqual(by_id["API-PRED-02"].status, "Failed")
        self.assertIn("Expected 400 BadRequest", by_id["API-PRED-02"].actual)
        self.assertEqual(by_id["RUN-api"].status, "Failed")
        self.assertIn("3/4 api tests passed", by_id["RUN-api"].actual)

        # NonExecuted outcome or missing selector must mark Blocked, never Passed
        with tempfile.TemporaryDirectory() as tmpdir:
            trx_path = Path(tmpdir) / "sample.trx"
            trx_path.write_text(
                trx_xml.replace('outcome="Failed"', 'outcome="NotExecuted"'),
                encoding="utf-8",
            )
            cases = [
                {"id": "API-PRED-02", "selector": "FullyQualifiedName~PredictionsControllerTests.CreatePrediction_ShouldReturnBadRequest_WhenFileExtensionIsInvalid"},
                {"id": "API-MISSING", "selector": "FullyQualifiedName~MissingMethod"},
            ]
            parsed, _counts = parse_trx_case_results(trx_path, cases, "r1", "2026-11-18T00:00:00Z", "api")
            self.assertEqual([c.status for c in parsed], ["Blocked", "Blocked"])

    def test_trx_parser_enforces_exact_fqn_and_min_trx_matches_precedence(self):
        trx_xml = """<?xml version="1.0" encoding="utf-8"?>
<TestRun xmlns="http://microsoft.com/schemas/VisualStudio/TeamTest/2010">
  <TestDefinitions>
    <UnitTest id="t_pred1" name="InvalidGuestUpload">
      <TestMethod className="AgriVision.ApiTests.Controllers.GuestPredictionsControllerTests" name="InvalidGuestUpload_ShouldFailBeforeInferenceOrStorage" />
    </UnitTest>
    <UnitTest id="t_auth1" name="LoginTheory">
      <TestMethod className="AgriVision.ApiTests.Controllers.SecurityAuthorizationTests" name="Login_ShouldRejectWrongPasswordAndUnknownAccount_WithSamePublicError" />
    </UnitTest>
    <UnitTest id="t_near" name="NearMethod">
      <TestMethod className="AgriVision.ApiTests.Controllers.SecurityAuthorizationTests" name="Login_ShouldRejectWrongPasswordAndUnknownAccount_WithSamePublicErrorV2" />
    </UnitTest>
    <UnitTest id="t_other_class" name="SameMethodOtherClass">
      <TestMethod className="AgriVision.ApiTests.Controllers.OtherTests" name="Admin_CannotDeactivateOrDemoteSelf" />
    </UnitTest>
    <UnitTest id="t_guest2" name="MalformedTokens">
      <TestMethod className="AgriVision.ApiTests.Controllers.GuestPredictionsControllerTests" name="GuestSave_RejectsMalformedOrMissingTokens" />
    </UnitTest>
    <UnitTest id="t_admin1" name="AdminTheory">
      <TestMethod className="AgriVision.ApiTests.Controllers.AdminContractTests" name="AllAdminRoutes_RejectGuestAndOrdinaryUser" />
    </UnitTest>
  </TestDefinitions>
  <Results>
    <UnitTestResult testId="t_pred1" testName="InvalidGuestUpload(1)" outcome="Passed" duration="00:00:00.1000000" />
    <UnitTestResult testId="t_pred1" testName="InvalidGuestUpload(2)" outcome="Passed" duration="00:00:00.1000000" />
    <UnitTestResult testId="t_auth1" testName="Login(false)" outcome="Passed" duration="00:00:00.1000000" />
    <UnitTestResult testId="t_auth1" testName="Login(true)" outcome="Failed" duration="00:00:00.1000000">
      <Output><ErrorInfo><Message>Expected 401</Message></ErrorInfo></Output>
    </UnitTestResult>
    <UnitTestResult testId="t_near" testName="NearMethod" outcome="Passed" duration="00:00:00.0500000" />
    <UnitTestResult testId="t_other_class" testName="Admin_CannotDeactivateOrDemoteSelf" outcome="Passed" duration="00:00:00.0500000" />
    <UnitTestResult testId="t_guest2" testName="Tokens(empty)" outcome="Failed" duration="00:00:00.0500000">
      <Output><ErrorInfo><Message>Expected 400</Message></ErrorInfo></Output>
    </UnitTestResult>
    <UnitTestResult testId="t_admin1" testName="Admin(false)" outcome="Passed" duration="00:00:00.0500000" />
    <UnitTestResult testId="t_admin1" testName="Admin(true)" outcome="NotExecuted" duration="00:00:00.0000000" />
  </Results>
</TestRun>"""
        cases = [
            {
                "id": "API-PRED-01",
                "selector": "FullyQualifiedName=AgriVision.ApiTests.Controllers.GuestPredictionsControllerTests.InvalidGuestUpload_ShouldFailBeforeInferenceOrStorage",
                "min_trx_matches": 3,
            },
            {
                "id": "API-AUTH-01",
                "selector": "FullyQualifiedName=AgriVision.ApiTests.Controllers.SecurityAuthorizationTests.Login_ShouldRejectWrongPasswordAndUnknownAccount_WithSamePublicError",
                "min_trx_matches": 2,
            },
            {
                "id": "API-ADMIN-02",
                "selector": "FullyQualifiedName=AgriVision.ApiTests.Controllers.AdminContractTests.Admin_CannotDeactivateOrDemoteSelf",
                "min_trx_matches": 1,
            },
            {
                "id": "API-GUEST-SAVE-02",
                "selector": "FullyQualifiedName=AgriVision.ApiTests.Controllers.GuestPredictionsControllerTests.GuestSave_RejectsMalformedOrMissingTokens",
                "min_trx_matches": 3,
            },
            {
                "id": "API-ADMIN-01",
                "selector": "FullyQualifiedName=AgriVision.ApiTests.Controllers.AdminContractTests.AllAdminRoutes_RejectGuestAndOrdinaryUser",
                "min_trx_matches": 2,
            },
            {
                "id": "API-MISSING",
                "selector": "FullyQualifiedName=AgriVision.ApiTests.Controllers.SecurityAuthorizationTests.DoesNotExist",
                "min_trx_matches": 1,
            },
        ]
        with tempfile.TemporaryDirectory() as tmpdir:
            trx_path = Path(tmpdir) / "api.trx"
            trx_path.write_text(trx_xml, encoding="utf-8")
            parsed, _ = parse_trx_case_results(trx_path, cases, "r-exact", "2026-11-27T00:00:00Z", "api")
            by_id = {item.id: item for item in parsed}
            # Under-matched (2/3 Passed) -> Blocked
            self.assertEqual(by_id["API-PRED-01"].status, "Blocked")
            self.assertIn("2/3", by_id["API-PRED-01"].actual)
            # Theory Passed + Failed -> Failed
            self.assertEqual(by_id["API-AUTH-01"].status, "Failed")
            # Near-identical / same method in other class -> no match -> Blocked
            self.assertEqual(by_id["API-ADMIN-02"].status, "Blocked")
            self.assertIn("trx_matches=0", by_id["API-ADMIN-02"].evidence)
            # Both missing rows (1/3) AND Failed -> Failed takes precedence
            self.assertEqual(by_id["API-GUEST-SAVE-02"].status, "Failed")
            # Passed + NotExecuted -> Blocked
            self.assertEqual(by_id["API-ADMIN-01"].status, "Blocked")
            # 0 results -> Blocked
            self.assertEqual(by_id["API-MISSING"].status, "Blocked")

            # Add 3rd Passed row for API-PRED-01 -> now Passed
            trx_three = trx_xml.replace(
                '<UnitTestResult testId="t_pred1" testName="InvalidGuestUpload(2)" outcome="Passed" duration="00:00:00.1000000" />',
                '<UnitTestResult testId="t_pred1" testName="InvalidGuestUpload(2)" outcome="Passed" duration="00:00:00.1000000" />\n'
                '    <UnitTestResult testId="t_pred1" testName="InvalidGuestUpload(3)" outcome="Passed" duration="00:00:00.1000000" />',
            )
            trx_path.write_text(trx_three, encoding="utf-8")
            parsed_three, _ = parse_trx_case_results(trx_path, [cases[0]], "r-exact-3", "2026-11-27T00:00:00Z", "api")
            self.assertEqual(parsed_three[0].status, "Passed")
            self.assertIn("trx_matches=3", parsed_three[0].evidence)

            # Same min_trx_matches rule applies to run_case()
            pred1_case = {**cases[0], "runner": "dotnet"}
            def run_two_rows(cmd, **_kwargs):
                res_dir = Path(cmd[cmd.index("--results-directory") + 1])
                (res_dir / "api-results.trx").write_text(trx_xml, encoding="utf-8")
                return subprocess.CompletedProcess(cmd, 0, stdout="", stderr="")
            def run_three_rows(cmd, **_kwargs):
                res_dir = Path(cmd[cmd.index("--results-directory") + 1])
                (res_dir / "api-results.trx").write_text(trx_three, encoding="utf-8")
                return subprocess.CompletedProcess(cmd, 0, stdout="", stderr="")
            with patch("tcworkflow.registry.loader.load_cases", return_value=[pred1_case]), patch("tcworkflow.registry.state.emit_result") as emit:
                with patch("tcworkflow.runners.executors.subprocess.run", side_effect=run_two_rows):
                    self.assertFalse(run_case("API-PRED-01"))
                self.assertEqual(emit.call_args.args[0].status, "Blocked")
                with patch("tcworkflow.runners.executors.subprocess.run", side_effect=run_three_rows):
                    self.assertTrue(run_case("API-PRED-01"))
                self.assertEqual(emit.call_args.args[0].status, "Passed")

            for bad_min in (0, -1, True, "3"):
                with self.subTest(bad_min=bad_min), self.assertRaises(ValueError):
                    parse_trx_case_results(trx_path, [{**cases[0], "min_trx_matches": bad_min}], "r-bad", "2026-11-27T00:00:00Z", "api")

    def test_trx_exact_fqn_rejects_spoofed_display_name_and_allows_minimal_trx_fallback(self):
        target_fqn = "AgriVision.ApiTests.Controllers.AdminContractTests.Admin_CannotDeactivateOrDemoteSelf"
        case = {"id": "API-ADMIN-02", "selector": f"FullyQualifiedName={target_fqn}", "min_trx_matches": 1}

        spoofed_trx = f"""<?xml version="1.0" encoding="utf-8"?>
<TestRun xmlns="http://microsoft.com/schemas/VisualStudio/TeamTest/2010">
  <TestDefinitions>
    <UnitTest id="t_other_class" name="OtherClassTest">
      <TestMethod className="AgriVision.ApiTests.Controllers.OtherTests" name="DifferentMethod" />
    </UnitTest>
    <UnitTest id="t_other_ns" name="OtherNamespaceTest">
      <TestMethod className="Other.Namespace.AdminContractTests" name="Admin_CannotDeactivateOrDemoteSelf" />
    </UnitTest>
  </TestDefinitions>
  <Results>
    <UnitTestResult testId="t_other_class" testName="{target_fqn}" outcome="Passed" duration="00:00:00.0500000" />
    <UnitTestResult testId="t_other_ns" testName="{target_fqn}" outcome="Passed" duration="00:00:00.0500000" />
  </Results>
</TestRun>"""

        minimal_trx = f"""<?xml version="1.0" encoding="utf-8"?>
<TestRun xmlns="http://microsoft.com/schemas/VisualStudio/TeamTest/2010">
  <Results>
    <UnitTestResult testId="t_min" testName="{target_fqn}" outcome="Passed" duration="00:00:00.0500000" />
    <UnitTestResult testId="t_near" testName="{target_fqn}V2" outcome="Passed" duration="00:00:00.0500000" />
  </Results>
</TestRun>"""

        with tempfile.TemporaryDirectory() as tmpdir:
            spoofed_path = Path(tmpdir) / "spoofed.trx"
            spoofed_path.write_text(spoofed_trx, encoding="utf-8")
            parsed_spoofed, _ = parse_trx_case_results(spoofed_path, [case], "r-spoof", "2026-11-28T00:00:00Z", "api")
            self.assertEqual(parsed_spoofed[0].status, "Blocked")
            self.assertIn("trx_matches=0", parsed_spoofed[0].evidence)

            minimal_path = Path(tmpdir) / "minimal.trx"
            minimal_path.write_text(minimal_trx, encoding="utf-8")
            parsed_minimal, _ = parse_trx_case_results(minimal_path, [case], "r-min", "2026-11-28T00:00:00Z", "api")
            self.assertEqual(parsed_minimal[0].status, "Passed")
            self.assertIn("trx_matches=1", parsed_minimal[0].evidence)

            non_match_case = {
                "id": "API-OTHER",
                "selector": "FullyQualifiedName=AgriVision.ApiTests.Controllers.AdminContractTests.MissingMethod",
                "min_trx_matches": 1,
            }
            parsed_missing, _ = parse_trx_case_results(minimal_path, [non_match_case], "r-min-miss", "2026-11-28T00:00:00Z", "api")
            self.assertEqual(parsed_missing[0].status, "Blocked")
            self.assertIn("trx_matches=0", parsed_missing[0].evidence)

    def test_run_group_screen_parses_vitest_json_per_case_by_source_and_selector(self):
        emitted = []

        def fake_run(cmd, **_kwargs):
            out_file = Path(cmd[cmd.index("--outputFile") + 1])
            out_file.write_text(json.dumps({
                "numTotalTests": 2,
                "numPassedTests": 1,
                "numFailedTests": 1,
                "testResults": [
                    {
                        "name": "E:/AgriAI/frontend/tests/integration/diagnosis/GuestDiagnosis.test.tsx",
                        "assertionResults": [
                            {
                                "fullName": "guest diagnosis runs anonymously, retains the tab result, and saves it",
                                "title": "runs anonymously, retains the tab result, and saves it",
                                "status": "passed",
                                "duration": 120.5,
                                "failureMessages": [],
                            },
                        ],
                    },
                    {
                        "name": "E:/AgriAI/frontend/tests/integration/diagnosis/LandingPrediction.test.tsx",
                        "assertionResults": [
                            {
                                "fullName": "landing shows a server error and retries with the same selected image",
                                "title": "shows a server error and retries with the same selected image",
                                "status": "failed",
                                "duration": 88.0,
                                "failureMessages": ["AssertionError: expected alert to be visible"],
                            },
                        ],
                    },
                ],
            }), encoding="utf-8")
            return subprocess.CompletedProcess(cmd, 1, stdout="vitest out", stderr="")

        with patch("tcworkflow.runners.executors.subprocess.run", side_effect=fake_run), patch("tcworkflow.registry.state.emit_result", side_effect=emitted.append):
            ok = run_group("screen")

        self.assertFalse(ok)
        by_id = {item.id: item for item in emitted}
        self.assertEqual(by_id["WEB-PRED-01"].status, "Passed")
        self.assertEqual(by_id["WEB-PRED-01"].evidence_kind, "per_case")
        self.assertIn("vitest_matches=1", by_id["WEB-PRED-01"].evidence)
        self.assertEqual(by_id["WEB-PRED-02"].status, "Failed")
        self.assertIn("AssertionError: expected alert to be visible", by_id["WEB-PRED-02"].actual)
        self.assertEqual(by_id["RUN-screen"].status, "Failed")

        # Skipped Vitest test must be Blocked, never Passed
        with tempfile.TemporaryDirectory() as tmpdir:
            report = Path(tmpdir) / "vitest.json"
            report.write_text(json.dumps({
                "numTotalTests": 1,
                "numPassedTests": 0,
                "numFailedTests": 0,
                "testResults": [{
                    "name": "/repo/frontend/tests/integration/diagnosis/GuestDiagnosis.test.tsx",
                    "assertionResults": [{
                        "fullName": "runs anonymously, retains the tab result",
                        "title": "runs anonymously, retains the tab result",
                        "status": "skipped",
                        "duration": 0,
                        "failureMessages": [],
                    }],
                }],
            }), encoding="utf-8")
            parsed, _ = parse_vitest_case_results(
                report,
                [{"id": "WEB-PRED-01", "source_path": "frontend/tests/integration/diagnosis/GuestDiagnosis.test.tsx", "selector": "runs anonymously, retains the tab result"}],
                "r2",
                "2026-11-18T00:00:00Z",
                "screen",
            )
            self.assertEqual(parsed[0].status, "Blocked")
