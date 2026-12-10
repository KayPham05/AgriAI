import json
import os
import re
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from tcworkflow.registry.loader import load_cases, normalize_tab_name
from tcworkflow.sheets.run_history import ARTIFACT_JOB, ARTIFACT_WORKBOOK, RECORDED_CONCLUSIONS, SUMMARY_ARTIFACT
from tests.helpers import REPO_ROOT as ROOT, WORKFLOW_DIR
from tests.helpers.csharp_selector import _validate_dotnet_selector_in_source

REQUIRED_CASE_FILES = {"api.json", "screen.json"}
ALLOWED_CASE_FILES = REQUIRED_CASE_FILES | {
    "api_catalog_content.json", "api_health.json", "api_identity.json", "api_prediction.json",
}
REQUIRED_CONFIG_FILES = {"naming-rules.json", "runtime.json", "sheets.json", "test-groups.json"}
# Retain the refactored publication suite at its existing path.
LEGACY_WAVE_FILES = {"tests/test_api_expansion_sync.py"}
BANNED_NAME_ALL_RE = re.compile(
    r"(?i)(follow_up|expansion|wave|phase|(?:^|[_-])pr\d+(?:[_.-]|$)|agri[_-]\d+|"
    r"_baseline|_delta|_v2(?:$|[_.-])|_new(?:$|[_.-])|_temp(?:$|[_.-])|"
    r"_backup(?:$|[_.-])|_copy(?:$|[_.-])|_old(?:$|[_.-])|_draft(?:$|[_.-]))"
)
BANNED_NAME_CASES_TESTS_RE = re.compile(r"(?i)(_split(?:$|[_.-])|_batch(?:$|[_.-]))")
TAB_PATTERNS = {
    ("api", None): re.compile(r"^API-[A-Z0-9-]+-\d{2} (?:GET|POST|PUT|PATCH|DELETE) /\S+$"),
    ("screen", "vitest"): re.compile(r"^WEB-[A-Z0-9-]+-\d{2} .+$"),
    ("screen", "playwright"): re.compile(r"^WEB-E2E-[A-Z0-9-]+$"),
}


SPEC_TEST_RE = re.compile(
    r"test\(\s*'([^']+)'\s*,\s*\{\s*tag:\s*\[\s*'@(E2E-[A-Z0-9-]+)'\s*,\s*'@(P[0-2])'", re.S,
)


def scan_spec_tests(source: str) -> list[tuple[str, str, str]]:
    """Return (title, case ID, priority) for each tagged Playwright test declaration."""
    return SPEC_TEST_RE.findall(source)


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
        self.assertEqual(config["groups"]["playwright"]["command"], "pnpm.cmd")
        self.assertEqual(config["groups"]["playwright"]["args"], ["exec", "playwright", "test"])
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
            self.assertFalse({"viewpoint", "viewpoint_refs"} & case.keys(), f"Retired metadata: {case['id']}")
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
                    error = _validate_dotnet_selector_in_source(
                        case["selector"], source_text, min_trx_matches=case.get("min_trx_matches", 1),
                    )
                    self.assertIsNone(error, error)
                else:
                    selector = case["selector"].split("~", 1)[-1]
                    self.assertIn(selector, source_text, f"stale selector for {case['id']}: {case['selector']}")

    def test_api_group_matches_dotnet_cases_with_distinct_selectors(self):
        api_cases = [case for case in load_cases() if case["kind"] == "api"]
        groups = json.loads((WORKFLOW_DIR / "config/test-groups.json").read_text(encoding="utf-8"))["groups"]
        group_ids = groups["api"]["case_ids"]
        dotnet_cases = [case for case in api_cases if case.get("runner") == "dotnet"]
        self.assertTrue(dotnet_cases, "API group must contain runnable cases")
        self.assertCountEqual(group_ids, [case["id"] for case in dotnet_cases])
        selectors = [case["selector"] for case in dotnet_cases]
        self.assertEqual(len(selectors), len(set(selectors)), "Duplicate API selectors")
        live_by_id = {case["id"]: case.get("runner") for case in api_cases if case.get("runner") != "dotnet"}
        self.assertEqual(live_by_id, {"API-HEALTH-01": "health", "API-PRED-GUEST-01": "guest_prediction"})

    def test_automated_e2e_and_manual_cases_are_strictly_separated(self):
        reports = ROOT / "docs/reports/AGRI-145"
        e2e_dir = ROOT / "frontend/tests/e2e"
        auto_doc = (reports / "frontend_e2e_test_specification.md").read_text(encoding="utf-8")
        manual_doc = (reports / "manual_e2e_test_cases.md").read_text(encoding="utf-8")
        id_pattern = r"E2E-[A-Z0-9-]+"
        table_id = rf"(?m)^\|\s*`({id_pattern})`\s*\|"
        automated = re.findall(table_id + r"\s*\*\*(P[012])\*\*", auto_doc)
        manual_ids = set(re.findall(id_pattern, manual_doc))
        spec_priorities = dict(automated)
        self.assertTrue(spec_priorities, "The automated specification must contain case rows")
        self.assertCountEqual(re.findall(table_id, auto_doc), spec_priorities.keys())
        self.assertEqual(set(re.findall(id_pattern, auto_doc)), spec_priorities.keys())
        self.assertCountEqual(re.findall(table_id, manual_doc), manual_ids)
        self.assertFalse(spec_priorities.keys() & manual_ids, "Automated and Manual specifications overlap")

        cases = load_cases()
        groups = json.loads((WORKFLOW_DIR / "config/test-groups.json").read_text(encoding="utf-8"))["groups"]
        playwright = {case["id"]: case for case in cases if case.get("runner") == "playwright"}
        self.assertEqual({case["id"] for case in cases if case["id"].startswith("E2E-")}, playwright.keys())
        self.assertEqual(playwright.keys(), spec_priorities.keys())
        self.assertCountEqual(groups["playwright"]["case_ids"], playwright.keys())
        grouped_ids = {cid for group in groups.values() for cid in group.get("case_ids", [])}
        self.assertFalse(grouped_ids & manual_ids, "Manual testcase IDs leaked into automated runner groups")

        code_priorities = {}
        for spec_file in sorted(e2e_dir.glob("*.spec.ts")):
            content = spec_file.read_text(encoding="utf-8")
            found = set(re.findall(id_pattern, content))
            self.assertFalse(found & manual_ids, f"Manual IDs in automation source {spec_file.name}: {found & manual_ids}")
            for banned in ("waitForTimeout", "page.pause", ".only("):
                self.assertNotIn(banned, content, f"{banned} in {spec_file.name}")
            for title, case_id, priority in scan_spec_tests(content):
                self.assertNotIn(case_id, code_priorities, f"Duplicate E2E tag: {case_id}")
                self.assertIn(case_id, playwright, f"Unregistered E2E tag: {case_id}")
                self.assertEqual(playwright[case_id]["selector"], title, case_id)
                self.assertEqual(playwright[case_id]["source_path"], spec_file.relative_to(ROOT).as_posix(), case_id)
                code_priorities[case_id] = priority
        self.assertEqual(code_priorities, spec_priorities, "E2E specification and spec tag priorities differ")

    def test_spec_scan_tolerates_multiline_declarations_and_detects_wrong_selector(self):
        source = """test(
  'test_actual_title',
  { tag: ['@E2E-AUTH-01', '@P0'] },
  async ({ page }) => {},
);
test('test_two', { tag: ['@E2E-AUTH-02', '@P1'] }, async () => {});
"""
        self.assertEqual(
            scan_spec_tests(source),
            [("test_actual_title", "E2E-AUTH-01", "P0"), ("test_two", "E2E-AUTH-02", "P1")],
        )
        registry = {"E2E-AUTH-01": {"selector": "test_registered_title"}}
        title = scan_spec_tests(source)[0][0]
        self.assertNotEqual(registry["E2E-AUTH-01"]["selector"], title)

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

    def test_run_history_writer_uses_workflow_run_with_least_privilege(self):
        workflow = (ROOT / ".github/workflows/testcase-run-history.yml").read_text(encoding="utf-8")
        tested = (ROOT / ".github/workflows/testcase-workflow.yml").read_text(encoding="utf-8")
        self.assertTrue(tested.startswith("name: Testcase workflow\n"))
        self.assertIn('on:\n  workflow_run:\n    workflows: ["Testcase workflow"]\n    types: [completed]\n', workflow)
        self.assertIn("\npermissions:\n  actions: read\n  contents: read\n\njobs:\n", workflow)
        for forbidden in ("pull_request_target", "concurrency", "write-all", ": write", "ref:"):
            self.assertNotIn(forbidden, workflow)
        self.assertIn("vars.AGRIVISION_WRITE_RUN_HISTORY == 'true'", workflow)
        # Runs the writer skips download nothing and never decode the key, so they cannot fail first.
        recorded = re.findall(r"contains\(fromJSON\('(\[[^']*\])'\), github\.event\.workflow_run\.conclusion\)", workflow)
        self.assertEqual(len(recorded), 2, "RECORDED and WRITE_ENABLED must both use the writer's list")
        self.assertEqual([sorted(json.loads(item)) for item in recorded], [sorted(RECORDED_CONCLUSIONS)] * 2)
        self.assertIn("WRITE_ENABLED: ${{ vars.AGRIVISION_WRITE_RUN_HISTORY == 'true' && contains(", workflow)
        self.assertRegex(workflow, r"- name: Download result artifacts of the finished run\n\s+if: \$\{\{ env\.RECORDED == 'true' \}\}\n")
        self.assertNotIn("!= 'cancelled'", workflow)
        self.assertIn("RUN_ID: ${{ github.event.workflow_run.id }}", workflow)
        self.assertNotIn("download-artifact", workflow, "Download zips without extracting them")
        for name in [*ARTIFACT_WORKBOOK, SUMMARY_ARTIFACT]:
            self.assertRegex(workflow, rf"[ (\[]{re.escape(name)}[ )\]\n]")
            self.assertRegex(tested, rf"(?m)^\s+name: {re.escape(name)}$")
        script = workflow.split("- name: Append Run History rows", 1)[1].split("run: |", 1)[1].split("- name:", 1)[0]
        self.assertIn("workflow.py run-history", script)
        self.assertNotIn("${{", script, "Pass event fields through env, never inline them into the script")
        download = workflow.split("- name: Download result artifacts", 1)[1].split("- name:", 1)[0]
        self.assertIn("gh api --paginate", download, "Read every page of artifacts")
        self.assertIn("--retry 3 --retry-all-errors", download)
        # A re-run of the writer for an old attempt must still reach that attempt's artifacts.
        self.assertIn("ATTEMPT_STARTED_AT: ${{ github.event.workflow_run.run_started_at }}", download)
        self.assertIn("(.created_at // \"\") < $ENV.ATTEMPT_STARTED_AT", download)
        # Oldest first by creation time, then ID: artifact IDs do not follow creation time.
        self.assertIn("sort -t $'\\t' -k4,4 -k2,2n \"$RUNNER_TEMP/artifacts.tsv\"", download)
        self.assertRegex(download, r'::error::[^\n]*exit 1; \}', "A failed download must stop before any row is written")
        # Jobs a partial re-run kept: the shell map, the writer and the tested workflow name the same jobs.
        self.assertEqual(set(ARTIFACT_JOB), {*ARTIFACT_WORKBOOK, SUMMARY_ARTIFACT})
        for name, job in ARTIFACT_JOB.items():
            self.assertIn(f"[{name}]={job}", download)
            self.assertRegex(tested, rf"(?m)^  {re.escape(job)}:$")
        self.assertIn('"repos/$GITHUB_REPOSITORY/actions/runs/$RUN_ID/attempts/$RUN_ATTEMPT/jobs?per_page=100"', download)
        self.assertIn("RUN_ATTEMPT: ${{ github.event.workflow_run.run_attempt }}", download)
        for variable, path in (("JOBS", "run-jobs.tsv"), ("ARTIFACTS", "artifacts.tsv")):
            self.assertIn(f"AGRIVISION_RUN_{variable}_FILE: ${{{{ runner.temp }}}}/{path}", workflow)
            self.assertIn(f'> "$RUNNER_TEMP/{path}"', download)
        self.assertIn("--summary-out .cache/result-summary/result-summary.json", tested)
        downloads = re.findall(r"uses: actions/download-artifact@v4\n\s+with:\n(?:\s+#[^\n]*\n)*\s+pattern: ([^\n]+)\n", tested)
        self.assertEqual(downloads, ["testcase-*-results", "testcase-*-results"], "The optional summary must not block the gate or publish")
        self.assertEqual(tested.count("uses: actions/download-artifact@v4"), 2)
        self.assertRegex(tested, r"- name: Validate result artifacts\n(\s+#[^\n]*\n)*\s+if: \$\{\{ !cancelled\(\) \}\}\n")
        self.assertRegex(
            tested, r"- name: Upload result summary for Run History\n(\s+#[^\n]*\n)*\s+continue-on-error: true\n",
            "A failed Run History upload must not block testcase-gate",
        )
        self.assertRegex(tested, r"if: \$\{\{ always\(\) \}\}\n\s+uses: actions/upload-artifact@v4\n\s+with:\n\s+name: testcase-result-summary")

    def test_service_account_secret_only_reaches_testcase_sheets_jobs(self):
        for path in sorted((ROOT / ".github/workflows").glob("*.yml")):
            jobs = re.split(r"(?m)^  (?=[\w-]+:\n)", path.read_text(encoding="utf-8").split("\njobs:\n", 1)[-1])
            for job in jobs:
                if "secrets.GCP_SA_KEY_BASE64" in job:
                    with self.subTest(workflow=path.name, job=job.split(":", 1)[0]):
                        self.assertRegex(job, r"(?m)^    environment: testcase-sheets$")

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
        reserved_tabs = {normalize_tab_name(name).casefold() for name in naming_rules["reserved_tabs"]}
        self.assertTrue({"manual e2e", "_agrivision sync state", "bug list", "run history"} <= reserved_tabs)
        self.assertEqual(naming_rules.get("screen_e2e"), "WEB-E2E-<AREA>")
        placeholders = {"System under test is available", "Configured fixture/input", "Execute configured testcase"}

        summaries = {}
        for case in cases:
            cid = case["id"]
            normalized_tab = normalize_tab_name(case["tab"])
            tab_key = (case["kind"], normalized_tab.casefold())
            summary = case.get("summary_name")
            self.assertTrue(isinstance(summary, str) and summary.strip(), f"{cid} missing non-empty summary_name")
            self.assertEqual(summaries.setdefault(tab_key, summary), summary, f"Inconsistent summary_name for {normalized_tab}")
            self.assertNotIn(normalized_tab.casefold(), reserved_tabs, f"{cid} tab collides with reserved_tabs")
            pattern = TAB_PATTERNS.get((case["kind"], case.get("runner"))) or TAB_PATTERNS.get((case["kind"], None))
            self.assertIsNotNone(pattern, f"no tab pattern configured for {cid} ({case['kind']}, {case.get('runner')})")
            self.assertRegex(normalized_tab, pattern, f"{cid} tab violates naming pattern: {normalized_tab!r}")
            self.assertTrue(str(case.get("name", "")).strip(), f"{cid} missing non-empty name")
            if case["kind"] == "screen":
                self.assertIn(case.get("type"), {"UI", "Function", "Validate"}, f"{cid} invalid type: {case.get('type')!r}")
                for field in ("precondition", "steps", "test_description"):
                    val = str(case.get(field, "")).strip()
                    self.assertTrue(val, f"{cid} missing {field}")
                    self.assertNotIn(val, placeholders, f"{cid} {field} still uses generic placeholder")
                self.assertNotEqual(case["test_description"].strip(), case["expected"].strip(), f"{cid} test_description duplicates expected")
            elif case["kind"] == "api":
                for field in ("expected_status", "params", "request_body", "test_data", "expected_body", "expected_database", "test_selector"):
                    self.assertIn(field, case, f"{cid} missing {field}")
                    value = case.get(field)
                    if field == "params" and value is None:
                        continue  # Older cases use JSON null for no request parameters.
                    self.assertTrue(isinstance(value, str) and value.strip(), f"{cid} missing non-empty {field}")
                self.assertNotEqual(case["name"].strip(), case["expected_body"].strip(), f"{cid} name duplicates expected_body")

    def _validate_vitest_group(self, cases: list[dict], screen_group: dict, frontend_dir: Path) -> None:
        vitest_cases = [c for c in cases if c.get("runner") == "vitest"]
        group_ids = screen_group["case_ids"]
        self.assertEqual(len(group_ids), len(set(group_ids)), "duplicate IDs in groups.screen.case_ids")
        self.assertEqual(set(group_ids), {c["id"] for c in vitest_cases})
        frontend_dir = frontend_dir.resolve()
        working_dir = (frontend_dir.parent / screen_group["working_directory"]).resolve()
        self.assertEqual(working_dir, frontend_dir, "groups.screen.working_directory must resolve to frontend/")
        args = list(screen_group.get("args", []))
        self.assertIn("run", args, "groups.screen.args must invoke vitest run")
        declared = [arg for arg in args[args.index("run") + 1:] if not arg.startswith("-")]
        self.assertTrue(declared, "groups.screen.args must declare at least one Vitest test path")
        targets = []
        for target in declared:
            relative = Path(target)
            resolved = (working_dir / relative).resolve()
            self.assertTrue(resolved.is_relative_to(frontend_dir), f"Vitest target outside frontend/: {target}")
            self.assertFalse(relative.anchor or ".." in relative.parts, f"Vitest target must be relative to frontend/: {target}")
            self.assertTrue(resolved.exists(), f"missing Vitest target in groups.screen.args: {target}")
            targets.append(resolved)
        for case in vitest_cases:
            source = Path(case.get("source_path") or case.get("source_test") or "")
            resolved = (frontend_dir.parent / source).resolve()
            self.assertTrue(
                source.parts[:1] == ("frontend",) and ".." not in source.parts
                and resolved.is_relative_to(frontend_dir) and resolved.is_file(),
                f"{case['id']} source_path must identify a file under frontend/: {source}",
            )
            self.assertTrue(
                any(resolved.is_relative_to(target) for target in targets),
                f"{case['id']} source file {source} is not covered by groups.screen.args: {declared}",
            )

    def test_screen_vitest_group_matches_cases_and_covers_all_source_files(self):
        cases = load_cases()
        groups = json.loads((ROOT / "tools/testcase-workflow/config/test-groups.json").read_text(encoding="utf-8"))["groups"]
        self._validate_vitest_group(cases, groups["screen"], ROOT / "frontend")

    def test_vitest_guard_rejects_wrong_directory_paths_and_missing_coverage(self):
        with tempfile.TemporaryDirectory() as tmp:
            frontend = Path(tmp) / "frontend"
            tests = frontend / "tests"
            tests.mkdir(parents=True)
            for name in ("mapped.test.tsx", "unmapped.test.tsx"):
                (tests / name).touch()
            cases = [{"id": "WEB-1", "runner": "vitest", "source_path": "frontend/tests/mapped.test.tsx"}]
            prefix = ["exec", "vitest", "run"]
            for directory, target, error in (
                ("frontend", "tests/unmapped.test.tsx", "not covered"),
                (".", "tests/mapped.test.tsx", "working_directory"),
                ("frontend", "../tests/mapped.test.tsx", "outside frontend"),
            ):
                with self.subTest(directory=directory, target=target):
                    group = {"working_directory": directory, "case_ids": ["WEB-1"], "args": prefix + [target]}
                    with self.assertRaisesRegex(AssertionError, error):
                        self._validate_vitest_group(cases, group, frontend)
            group = {"working_directory": "frontend", "case_ids": ["WEB-1"], "args": prefix + ["tests"]}
            self._validate_vitest_group(cases, group, frontend)

    def test_strict_allowlists_and_single_kind_shards(self):
        config_dir = WORKFLOW_DIR / "config"
        # Pass an explicit environment so Windows retains empty Git config values.
        listing = subprocess.run(
            ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "config", "tests/helpers"],
            cwd=WORKFLOW_DIR, check=True, capture_output=True, encoding="utf-8", env=os.environ.copy(),
        )
        # Check the working tree, including deletions that have not been staged yet.
        paths = {path for path in listing.stdout.split("\0") if path and (WORKFLOW_DIR / path).is_file()}
        config_files = {path.removeprefix("config/") for path in paths if path.startswith("config/")}
        config_root_files = {path for path in config_files if not path.startswith("cases/")}
        self.assertFalse(config_root_files - REQUIRED_CONFIG_FILES, f"Unexpected entries in config/: {sorted(config_root_files - REQUIRED_CONFIG_FILES)}")
        missing_config = {name for name in REQUIRED_CONFIG_FILES if name not in config_root_files or not (config_dir / name).is_file()}
        self.assertFalse(missing_config, f"Missing required config files: {sorted(missing_config)}")

        cases_dir = config_dir / "cases"
        case_paths = {path.removeprefix("cases/") for path in config_files if path.startswith("cases/")}
        case_files = {path for path in case_paths if path.endswith(".json")}
        missing_cases = {name for name in REQUIRED_CASE_FILES if name not in case_files or not (cases_dir / name).is_file()}
        self.assertFalse(missing_cases, f"Missing required case files: {sorted(missing_cases)}")
        self.assertTrue(case_files <= ALLOWED_CASE_FILES, f"Unlisted case JSON files: {sorted(case_files - ALLOWED_CASE_FILES)}")
        self.assertFalse(case_paths - case_files, f"Unexpected non-JSON entries in config/cases/: {sorted(case_paths - case_files)}")

        helper_jsons = {
            path.removeprefix("tests/helpers/") for path in paths
            if path.startswith("tests/helpers/") and path.casefold().endswith(".json")
        }
        self.assertFalse(helper_jsons, f"Disallowed helper JSON files: {sorted(helper_jsons)}")

        for area in ("config/cases", "tcworkflow", "tests"):
            area_dir = WORKFLOW_DIR / area
            if not area_dir.is_dir():
                continue
            for path in sorted(area_dir.rglob("*")):
                if not path.is_file() or "__pycache__" in path.parts or path.suffix == ".pyc":
                    continue
                rel = path.relative_to(WORKFLOW_DIR).as_posix()
                if rel in LEGACY_WAVE_FILES:
                    continue
                self.assertIsNone(BANNED_NAME_ALL_RE.search(path.name), f"Banned wave/temp filename: {rel}")
                if area in {"config/cases", "tests"}:
                    self.assertIsNone(BANNED_NAME_CASES_TESTS_RE.search(path.name), f"Banned split/batch filename: {rel}")

        for path in sorted(cases_dir.glob("*.json")):
            kinds = {str(c.get("kind", "")).strip().lower() for c in json.loads(path.read_text(encoding="utf-8")).get("cases", [])}
            self.assertLessEqual(len(kinds), 1, f"{path.name} mixes multiple testcase kinds: {sorted(kinds)}")

    def test_anti_sprawl_guards_reject_temporary_violations(self):
        with tempfile.TemporaryDirectory() as tmp, patch(f"{__name__}.WORKFLOW_DIR", Path(tmp)):
            root = Path(tmp)
            subprocess.run(["git", "-C", tmp, "init", "--quiet"], check=True, capture_output=True, env=os.environ.copy())
            for rel, body in {
                ".gitignore": "/config/state.lock\n",
                "config/runtime.json": "{}", "config/sheets.json": "{}",
                "config/test-groups.json": "{}", "config/naming-rules.json": "{}",
                "config/state.lock": "",
                "config/cases/api.json": '{"cases": [{"id": "API-1", "kind": "api"}]}',
                "config/cases/screen.json": '{"cases": [{"id": "WEB-1", "kind": "screen"}]}',
                "tcworkflow/sheets/batching.py": "# technical module name is allowed\n",
                "tests/helpers/__init__.py": "",
            }.items():
                p = root / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(body, encoding="utf-8")
            self.test_strict_allowlists_and_single_kind_shards()

            violations = [
                ("config/cases/viewpoint.json", '{"cases": []}', "Unlisted case JSON"),
                ("config/cases/api_misc.json", '{"cases": []}', "Unlisted case JSON"),
                ("config/extra.json", "{}", "Unexpected entries in config/"),
                ("tests/helpers/new_baseline.json", "{}", "Disallowed helper JSON"),
                ("tests/helpers/nested/fixture.json", "{}", "Disallowed helper JSON"),
                ("tcworkflow/sheets/sync_wave2.py", "# bad\n", "Banned wave/temp filename"),
                ("tests/test_api_split.py", "# bad\n", "Banned split/batch filename"),
                ("config/cases/api_follow_up.json", '{"cases": [{"id": "API-EXTRA-99", "kind": "api"}]}', "Unlisted case JSON"),
                ("config/cases/api_health.json", '{"cases": [{"id": "A1", "kind": "api"}, {"id": "S1", "kind": "screen"}]}', "mixes multiple testcase kinds"),
            ]
            for rel, body, pattern in violations:
                with self.subTest(violation=rel):
                    p = root / rel
                    p.parent.mkdir(parents=True, exist_ok=True)
                    p.write_text(body, encoding="utf-8")
                    try:
                        with self.assertRaisesRegex(AssertionError, pattern):
                            self.test_strict_allowlists_and_single_kind_shards()
                    finally:
                        p.unlink(missing_ok=True)
            self.test_strict_allowlists_and_single_kind_shards()
            subprocess.run(["git", "-C", tmp, "add", "--force", "--", "config/state.lock"], check=True, capture_output=True, env=os.environ.copy())
            with self.assertRaisesRegex(AssertionError, r"Unexpected entries in config/.*state\.lock"):
                self.test_strict_allowlists_and_single_kind_shards()
