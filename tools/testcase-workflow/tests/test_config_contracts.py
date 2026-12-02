import json
import re
import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch

from tcworkflow.registry.loader import load_cases
from tests.helpers import REPO_ROOT as ROOT, WORKFLOW_DIR
from tests.helpers.csharp_selector import _validate_dotnet_selector_in_source
from tests.helpers.fixtures import FOLLOW_UP_ADDITIONS, FOLLOW_UP_TABS, SPLIT_API_CASES


class ConfigContractTests(unittest.TestCase):
    def test_tools_layout_has_no_root_test_files(self):
        self.assertEqual(sorted(WORKFLOW_DIR.glob("test_*.py")), [], "Move root test files into tests/")

    def test_python_files_stay_within_size_budget(self):
        for path in sorted(WORKFLOW_DIR.rglob("*.py")):
            relative = path.relative_to(WORKFLOW_DIR)
            budget = 450
            if len(relative.parts) == 1:
                budget = 200
            elif relative.parts[:2] == ("tests", "helpers"):
                budget = 350 if path.name == "fake_sheets.py" else 450
            elif relative.parts[0] == "tests" and path.name.startswith("test_"):
                budget = 550
            lines = len(path.read_text(encoding="utf-8").splitlines())
            self.assertLessEqual(lines, budget, f"{relative}: {lines} lines exceeds {budget}")

    def test_json_case_files_stay_within_size_budget(self):
        for path in sorted((WORKFLOW_DIR / "config/cases").glob("*.json")):
            lines = len(path.read_text(encoding="utf-8").splitlines())
            self.assertLessEqual(lines, 1000, f"{path.name}: {lines} lines exceeds 1000")

    def test_json_budget_guard_accepts_limit_and_rejects_one_line_over(self):
        with tempfile.TemporaryDirectory() as tmp, patch(f"{__name__}.WORKFLOW_DIR", Path(tmp)):
            source = Path(tmp) / "config/cases/budget_probe.json"
            source.parent.mkdir(parents=True)
            source.write_text('{"cases": []}\n' + "\n" * 999, encoding="utf-8")
            self.test_json_case_files_stay_within_size_budget()
            source.write_text(source.read_text(encoding="utf-8") + "\n", encoding="utf-8")
            with self.assertRaisesRegex(AssertionError, "budget_probe.json: 1001 lines exceeds 1000"):
                self.test_json_case_files_stay_within_size_budget()

    def test_layout_guards_reject_temporary_violations(self):
        with tempfile.TemporaryDirectory() as tmp, patch(f"{__name__}.WORKFLOW_DIR", Path(tmp)):
            root_test = Path(tmp) / "test_stray.py"
            root_test.write_text("# stray test\n")
            with self.assertRaisesRegex(AssertionError, "test_stray.py"):
                self.test_tools_layout_has_no_root_test_files()
            root_test.unlink()
            for relative, lines in [
                ("workflow.py", 201), ("tcworkflow/registry/oversized.py", 451),
                ("tests/test_oversized.py", 551), ("tests/helpers/oversized.py", 451),
                ("tests/helpers/fake_sheets.py", 351),
            ]:
                with self.subTest(path=relative):
                    path = Path(tmp) / relative
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_text("# oversized\n" * lines)
                    with self.assertRaisesRegex(AssertionError, path.name):
                        self.test_python_files_stay_within_size_budget()
                    path.write_text("# at budget\n" * (lines - 1))
                    self.test_python_files_stay_within_size_budget()
                    path.unlink()
            self.test_tools_layout_has_no_root_test_files()
            self.test_python_files_stay_within_size_budget()

    def test_test_groups_include_playwright(self):
        config_path = ROOT / "tools" / "testcase-workflow" / "config" / "test-groups.json"
        config = json.loads(config_path.read_text(encoding="utf-8"))
        self.assertIn("playwright", config["groups"])
        self.assertEqual(config["groups"]["playwright"]["command"], "python")
        cases_by_id = {
            c["id"]: c
            for c in load_cases()
        }
        pw_ids = config["groups"]["playwright"]["case_ids"]
        self.assertGreater(len(pw_ids), 0)
        for cid in pw_ids:
            self.assertIn(cid, cases_by_id)
            self.assertEqual(cases_by_id[cid].get("runner"), "playwright")

    def test_ci_workflow_requires_live_contract_artifacts(self):
        workflow_text = (ROOT / ".github/workflows/testcase-workflow.yml").read_text(encoding="utf-8")
        for marker in (
            "  live-contract:",
            "needs: [backend-tests, frontend-tests, playwright-contract, live-contract]",
            "--expected-cases tools/testcase-workflow/config/cases",
            "--expected-id RUN-api",
            "--expected-id RUN-screen",
            "--expected-id RUN-playwright",
            "--expected-id API-HEALTH-01",
            "--expected-id API-PRED-GUEST-01",
            "E2E_BASE_URL: http://127.0.0.1:3000",
        ):
            self.assertIn(marker, workflow_text, f"missing CI contract marker: {marker}")

    def test_case_metadata_sources_exist(self):
        cases = load_cases()
        for case in cases:
            source = case.get("source_test")
            if source:
                self.assertTrue((ROOT / source).is_file(), f"missing source_test for {case['id']}: {source}")
            if "min_trx_matches" in case:
                value = case["min_trx_matches"]
                self.assertFalse(isinstance(value, bool), f"invalid bool min_trx_matches for {case['id']}")
                self.assertIsInstance(value, int, f"min_trx_matches must be int for {case['id']}")
                self.assertGreaterEqual(value, 1, f"min_trx_matches must be >= 1 for {case['id']}")
            if case.get("runner") in {"dotnet", "vitest", "playwright"}:
                self.assertTrue(case.get("selector"), f"missing selector for {case['id']}")
                source_text = (ROOT / case["source_test"]).read_text(encoding="utf-8")
                if case["runner"] == "dotnet":
                    self.assertTrue(
                        case["selector"].startswith("FullyQualifiedName="),
                        f"dotnet selector must use exact FullyQualifiedName= for {case['id']}: {case['selector']}",
                    )
                    error = _validate_dotnet_selector_in_source(case["selector"], source_text)
                    self.assertIsNone(error, error)
                else:
                    selector = case["selector"].split("~", 1)[-1]
                    self.assertIn(selector, source_text, f"stale selector for {case['id']}: {case['selector']}")

    def test_api_group_matches_dotnet_cases_and_pinned_summary_names(self):
        cases = load_cases()
        groups = json.loads((ROOT / "tools" / "testcase-workflow" / "config" / "test-groups.json").read_text(encoding="utf-8"))["groups"]
        dotnet_ids = {c["id"] for c in cases if c.get("runner") == "dotnet"}
        api_group_ids = groups["api"]["case_ids"]
        self.assertEqual(len(api_group_ids), len(set(api_group_ids)))
        self.assertEqual(set(api_group_ids), dotnet_ids)
        self.assertEqual(len(dotnet_ids), 84)

        live_api_ids = {c["id"] for c in cases if c["kind"] == "api" and c.get("runner") in {"health", "guest_prediction"}}
        self.assertEqual(live_api_ids, {"API-HEALTH-01", "API-PRED-GUEST-01"})
        self.assertEqual(live_api_ids & set(api_group_ids), set())

        api_cases = [c for c in cases if c["kind"] == "api"]
        self.assertEqual(len(api_cases), 86)
        self.assertEqual(len(cases), 129)
        self.assertEqual(len({c["selector"] for c in api_cases if c.get("runner") == "dotnet"}), 84)

        min_matches = {c["id"]: c.get("min_trx_matches", 1) for c in api_cases if c.get("runner") == "dotnet"}
        self.assertEqual(
            {case_id: count for case_id, count in min_matches.items() if count > 1},
            {
                "API-ADMIN-05": 3,
                "API-AUTH-01": 2,
                "API-AUTH-05": 3,
                "API-AUTH-09": 11,
                "API-CHANGE-PASSWORD-02": 2,
                "API-CATALOG-01": 2,
                "API-GUEST-SAVE-02": 2,
                "API-HIST-03": 4,
                "API-HIST-04": 6,
                "API-PRED-01": 3,
                "API-PRED-06": 5,
                "API-PROFILE-02": 5,
                "API-MEDICINE-03": 2,
                "API-USER-PROFILE-02": 4,
                "API-USER-PROFILE-03": 2,
            },
        )

        expected_summary_by_tab = {
            "API-HEALTH-01 GET /api/health": "GetHealth",
            "API-PRED-01 POST /api/predictions": "CreatePrediction",
            "API-AUTH-01 POST /api/auth/login": "Login",
            "API-AUTH-02 GET /api/auth/me": "GetMe",
            "API-ADMIN-01 PUT /api/admin/users/{id}/role": "AdminAuthorization",
            "API-GUEST-SAVE-01 POST /api/predictions/guest/save": "GuestSave",
            "API-HIST-01 GET /api/predictions": "PredictionHistory",
            "API-HEALTH-03 GET /api/health/deps": "DependencyHealth",
            "API-RESET-01 POST /api/auth/reset-password": "ResetPassword",
            "API-IMAGE-01 GET /api/predictions/{id}/images/{imageId}": "PrivateImage",
            "API-HIST-05 DELETE /api/predictions/{id}": "DeletePrediction",
            "API-CATALOG-01 DELETE /api/admin/catalog/{kind}/{id}": "DeleteCatalog",
            "API-PROFILE-01 POST /api/agricultural-profiles": "CreateProfile",
            "API-PROFILE-02 GET /api/agricultural-profiles/{id}": "ProfileAccess",
            "API-KNOW-01 GET /api/knowledge-documents/{id}": "PublicKnowledge",
            **FOLLOW_UP_TABS,
        }
        actual_by_tab: dict[str, set[str]] = {}
        for case in api_cases:
            actual_by_tab.setdefault(case["tab"], set()).add(case.get("summary_name", ""))
        self.assertEqual(set(actual_by_tab), set(expected_summary_by_tab))
        for tab, expected_name in expected_summary_by_tab.items():
            self.assertEqual(actual_by_tab[tab], {expected_name}, f"inconsistent summary_name for {tab}")

    def test_api_split_keeps_distinct_selectors_and_existing_tabs(self):
        expected_suffixes = {
            "CreatePrediction": {"PRED-01", "PRED-02", "PRED-03", "PRED-04", "PRED-06", "PRED-07",
                                 "PRED-08", "PRED-09", "PRED-10", "PRED-11", "PRED-12", "PRED-13", "PRED-GUEST-01"},
            "GetHealth": {"HEALTH-01", "HEALTH-02"},
            "Login": {"AUTH-01", "AUTH-03", "AUTH-04", "AUTH-05", "AUTH-06"},
            "GetMe": {"AUTH-02"},
            "AdminAuthorization": {"ADMIN-01", "ADMIN-02", "ADMIN-03", "ADMIN-04", "ADMIN-05", "ADMIN-06", "ADMIN-07"},
            "GuestSave": {"GUEST-SAVE-01", "GUEST-SAVE-02", "GUEST-SAVE-03", "GUEST-SAVE-05"},
            "PredictionHistory": {"HIST-01", "HIST-02", "HIST-03", "HIST-04"},
            "DependencyHealth": {"HEALTH-03", "HEALTH-05", "HEALTH-06"},
            "ResetPassword": {"RESET-01", "RESET-02", "RESET-03"},
            "PrivateImage": {"IMAGE-01"},
            "DeletePrediction": {"HIST-05"},
            "DeleteCatalog": {"CATALOG-01", "CATALOG-02"},
            "CreateProfile": {"PROFILE-01", "PROFILE-04"},
            "ProfileAccess": {"PROFILE-02", "PROFILE-03", "PROFILE-05"},
            "PublicKnowledge": {"KNOW-01"},
        }
        for case in SPLIT_API_CASES:
            expected_suffixes[case["summary_name"]].remove(case["id"].removeprefix("API-"))
        self.assertTrue(all(not suffixes for suffixes in expected_suffixes.values()))
        baseline_ids = {case["id"] for case in SPLIT_API_CASES}
        cases_by_id = {case["id"]: case for case in load_cases() if case["id"] in baseline_ids}
        self.assertEqual(cases_by_id, {case["id"]: case for case in SPLIT_API_CASES})

        expected_cases = {
            "HEALTH-03": ("HealthContractTests", "Dependencies_ReportsHealthyAiAndDatabase",
                          "health.dependencies.healthy"),
            "HEALTH-05": ("HealthContractTests", "Dependencies_ReportsAiHttpFailureAndHealthyDatabase",
                          "health.dependencies.http_failure"),
            "HEALTH-06": ("HealthContractTests", "Dependencies_ReportsAiTransportFailureAndHealthyDatabase",
                          "health.dependencies.transport_failure"),
            "PROFILE-03": ("AgriculturalProfilesControllerTests", "OtherUser_CannotReadChangeOrDeleteProfile",
                            "profiles.foreign_user"),
            "PROFILE-05": ("AgriculturalProfilesControllerTests", "OtherAdmin_CannotReadChangeOrDeleteProfile",
                            "profiles.foreign_admin"),
            "ADMIN-01": ("AdminContractTests", "AllAdminRoutes_RejectGuest", "admin.authorization.guest"),
            "ADMIN-03": ("AdminContractTests", "Deactivation_RevokesTargetSessionAndAppearsInBothAuditAliases",
                         "admin.deactivate_revokes_and_audits"),
            "ADMIN-06": ("AdminContractTests", "AllAdminRoutes_RejectOrdinaryUser", "admin.authorization.user"),
            "ADMIN-07": ("AdminContractTests", "RoleChange_RevokesTargetSessionAndAppearsInBothAuditAliases",
                         "admin.role_change_revokes_and_audits"),
            "GUEST-SAVE-02": ("GuestPredictionsControllerTests", "GuestSave_RejectsMalformedToken",
                              "predictions.guest.save_invalid_token"),
            "GUEST-SAVE-05": ("GuestPredictionsControllerTests", "GuestSave_RejectsUnknownToken",
                              "predictions.guest.save_unknown_token"),
            "PRED-08": ("GuestPredictionsControllerTests", "GuestAiUnavailable_Returns503WithoutPersistingData",
                        "predictions.guest.ai_unavailable"),
            "PRED-10": ("PredictionContractTests", "FailedAi_DoesNotCreateHistoryOrOrphanObject",
                        "predictions.ai_failure_no_persistence"),
            "PRED-12": ("GuestPredictionsControllerTests", "GuestAiFailedResponse_Returns502WithoutPersistingData",
                        "predictions.guest.ai_bad_gateway"),
            "PRED-13": ("PredictionContractTests", "FailedStorage_DoesNotCreateHistoryOrOrphanObject",
                        "predictions.storage_failure_no_persistence"),
        }
        for suffix, (test_class, method, trait) in expected_cases.items():
            with self.subTest(case_id=f"API-{suffix}"):
                case = cases_by_id[f"API-{suffix}"]
                selector = f"FullyQualifiedName=AgriVision.ApiTests.Controllers.{test_class}.{method}"
                self.assertEqual(case["selector"], selector)
                source_class = "GuestPredictionSaveTests" if suffix.startswith("GUEST-SAVE-") else test_class
                source_path = f"backend/tests/AgriVision.ApiTests/Controllers/{source_class}.cs"
                self.assertEqual(case["source_test"], source_path)
                source = (ROOT / source_path).read_text(encoding="utf-8")
                attrs = re.search(
                    rf"((?:^    \[[^\n]+\]\n)+)^    public (?:async )?Task {method}\(",
                    source, re.MULTILINE,
                )
                self.assertIsNotNone(attrs, selector)
                is_theory = suffix == "GUEST-SAVE-02"
                self.assertIn("[Theory]" if is_theory else "[Fact]", attrs[1])
                self.assertEqual(attrs[1].count("[InlineData("), 2 if is_theory else 0)
                self.assertEqual(re.findall(r'\[Trait\("ApiCase", "([^"]+)"\)\]', attrs[1]), [trait])

    def test_api_follow_up_adds_the_planned_ids_without_moving_the_baseline(self):
        baseline_ids = {case["id"] for case in SPLIT_API_CASES}
        added_by_tab: dict[str, set[str]] = {}
        for case in load_cases():
            if case["kind"] != "api" or case["id"] in baseline_ids:
                continue
            self.assertEqual(case["runner"], "dotnet")
            added_by_tab.setdefault(case["summary_name"], set()).add(case["id"].removeprefix("API-"))
            for field in ("test_selector", "name", "test_data", "expected_status", "expected_body", "expected_database"):
                self.assertTrue(case[field], (case["id"], field))
        self.assertEqual(added_by_tab, FOLLOW_UP_ADDITIONS)

    def test_automated_e2e_and_manual_cases_are_strictly_separated(self):
        import re
        auto_doc = (ROOT / "docs" / "reports" / "AGRI-145" / "frontend_e2e_test_specification.md").read_text(encoding="utf-8")
        manual_doc = (ROOT / "docs" / "reports" / "AGRI-145" / "manual_e2e_test_cases.md").read_text(encoding="utf-8")
        auto_ids = set(re.findall(r"E2E-[A-Z0-9-]+", auto_doc))
        manual_ids = set(re.findall(r"E2E-[A-Z0-9-]+", manual_doc))
        self.assertEqual(len(auto_ids), 40)
        self.assertEqual(len(manual_ids), 10)
        self.assertEqual(auto_ids & manual_ids, set(), "Automated E2E spec and Manual spec must not share any testcase ID")

        cases = load_cases()
        cfg_e2e_ids = {c["id"] for c in cases if c["id"].startswith("E2E-")}
        group_ids = set(json.loads((ROOT / "tools" / "testcase-workflow" / "config" / "test-groups.json").read_text(encoding="utf-8"))["groups"]["playwright"]["case_ids"])
        self.assertEqual(cfg_e2e_ids, auto_ids)
        self.assertEqual(group_ids, auto_ids)
        self.assertEqual(cfg_e2e_ids & manual_ids, set())

        for py_file in (ROOT / "frontend" / "tests" / "browser" / "e2e").glob("*.py"):
            content = py_file.read_text(encoding="utf-8")
            found = set(re.findall(r"E2E-[A-Z0-9-]+", content))
            self.assertEqual(found & manual_ids, set(), f"Manual testcase IDs leaked into automation code {py_file.name}: {found & manual_ids}")
            self.assertNotIn("wait_for_timeout", content, f"Hardcoded sleep wait_for_timeout found in {py_file.name}")
            self.assertNotIn("page.pause", content, f"Interactive page.pause found in {py_file.name}")

        spec_priorities = dict(re.findall(r"\|\s*`(E2E-[A-Z0-9-]+)`\s*\|\s*\*\*(P[012])\*\*", auto_doc))
        code_priorities = {}
        for py_file in (ROOT / "frontend" / "tests" / "browser" / "e2e").glob("test_*.py"):
            for cid, prio in re.findall(r'@case_meta\("([^"]+)",\s*"(P[012])"\)', py_file.read_text(encoding="utf-8")):
                code_priorities[cid] = prio
        self.assertEqual(code_priorities, spec_priorities, "Priority mismatch between frontend_e2e_test_specification.md and @case_meta in test_*.py")

    def test_ci_accepts_source_only_pull_requests_and_limits_pushes_to_main(self):
        workflow = (ROOT / ".github/workflows/testcase-workflow.yml").read_text(encoding="utf-8")
        self.assertRegex(
            workflow,
            r"(?m)^on:\n  pull_request:\n  push:\n    branches: \[main\]\n  workflow_dispatch:$",
            "Expect all pull requests, main-only pushes, and manual dispatch",
        )

    def test_sheets_publish_requires_main_and_the_testcase_gate(self):
        workflow = (ROOT / ".github/workflows/testcase-workflow.yml").read_text(encoding="utf-8")
        _, separator, gate_and_sheets = workflow.partition("\n  testcase-gate:\n")
        self.assertTrue(separator, "Testcase jobs must have an aggregate gate")
        gate, sheets = gate_and_sheets.split("\n  sheets-sync:\n", 1)
        self.assertIn(
            "needs: [workflow-smoke, backend-tests, frontend-tests, playwright-contract, live-contract, test-result-summary]",
            gate,
        )
        self.assertIn("needs: [testcase-gate]", sheets)
        self.assertIn("success() && github.ref == 'refs/heads/main' &&", sheets)
        self.assertRegex(sheets, r"- name: Verify current main revision\n\s+run:")

    def test_ci_only_cancels_older_testcase_runs_for_the_same_pr(self):
        workflow = (ROOT / ".github/workflows/testcase-workflow.yml").read_text(encoding="utf-8")
        self.assertIn("group: testcase-${{ github.event_name == 'pull_request' && github.ref || github.run_id }}", workflow)
        self.assertIn("cancel-in-progress: ${{ github.event_name == 'pull_request' }}", workflow)

    def test_ci_uploads_api_trx_before_the_integration_suite(self):
        workflow = (ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8")
        self.assertLess(
            workflow.index("name: Upload API TRX for testcase mapping"),
            workflow.index("name: Run PostgreSQL and adapter integration tests with coverage"),
            "Publish API evidence before the independent integration suite so the testcase job can reuse it",
        )

    def test_cases_json_schema_guards(self):
        cases = load_cases()
        naming_rules = json.loads((ROOT / "tools" / "testcase-workflow" / "config" / "naming-rules.json").read_text(encoding="utf-8"))
        reserved_tabs = set(naming_rules["reserved_tabs"])
        placeholders = {"System under test is available", "Configured fixture/input", "Execute configured testcase"}

        for case in cases:
            cid = case["id"]
            self.assertNotIn(case["tab"], reserved_tabs, f"{cid} tab collides with reserved_tabs")
            self.assertTrue(str(case.get("name", "")).strip(), f"{cid} missing non-empty name")
            if case["kind"] == "screen":
                self.assertIn(case.get("type"), {"UI", "Function", "Validate"}, f"{cid} invalid type: {case.get('type')!r}")
                for field in ("precondition", "steps", "test_description"):
                    val = str(case.get(field, "")).strip()
                    self.assertTrue(val, f"{cid} missing {field}")
                    self.assertNotIn(val, placeholders, f"{cid} {field} still uses generic placeholder")
                self.assertNotEqual(case["test_description"].strip(), case["expected"].strip(), f"{cid} test_description duplicates expected")
            elif case["kind"] == "api":
                for field in ("expected_status", "params", "request_body", "test_data", "expected_body"):
                    self.assertTrue(str(case.get(field, "")).strip(), f"{cid} missing {field}")
                self.assertNotEqual(case["name"].strip(), case["expected_body"].strip(), f"{cid} name duplicates expected_body")
