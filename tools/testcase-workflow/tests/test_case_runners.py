import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from tests.helpers import REPO_ROOT as ROOT
WORKFLOW = ROOT / "tools" / "testcase-workflow" / "workflow.py"
sys.path.insert(0, str(WORKFLOW.parent))
from tcworkflow.runners.executors import run_all, run_case, run_group
from tcworkflow.registry.state import CaseResult
from tcworkflow.runners.reports import parse_playwright_group


def report_target(command, kwargs):
    """Playwright writes its JSON report where the PLAYWRIGHT_JSON_REPORT env points; other runners use argv."""
    env = kwargs.get("env") or {}
    return Path(env["PLAYWRIGHT_JSON_REPORT"]) if "PLAYWRIGHT_JSON_REPORT" in env else Path(command[-1])


class CaseRunnerTests(unittest.TestCase):
    def test_run_group_playwright_emits_per_case_results_and_run_summary(self):
        emitted = []
        config = json.loads((WORKFLOW.parent / "config/test-groups.json").read_text(encoding="utf-8"))
        expected_ids = config["groups"]["playwright"]["case_ids"]

        def fake_subprocess_run(cmd, **_kwargs):
            self.assertNotIn("--json-report", cmd)
            self.assertEqual(cmd[1:4], ["exec", "playwright", "test"])
            cases = [
                {"id": "E2E-AUTH-01", "test": "e2e.test_auth.AuthBrowserTests.test_register", "status": "Passed"},
                {"id": "E2E-ADM-01", "test": "e2e.test_admin.AdminBrowserTests.test_admin_portal", "status": "Passed"},
            ]
            cases.extend({"id": cid, "test": "e2e.fixture", "status": "Passed"} for cid in expected_ids if cid not in {"E2E-AUTH-01", "E2E-ADM-01"})
            report_target(cmd, _kwargs).write_text(json.dumps({
                "browser": "chromium-headless",
                "build_mode": "next-production",
                "total": len(cases),
                "passed": len(cases),
                "failed": 0,
                "cases": cases,
            }), encoding="utf-8")
            return subprocess.CompletedProcess(cmd, 0, stdout="line1\nline2", stderr="Ran 2 tests")

        with patch("tcworkflow.runners.executors.subprocess.run", side_effect=fake_subprocess_run), patch("tcworkflow.registry.state.emit_result", side_effect=emitted.append):
            ok = run_group("playwright")

        self.assertTrue(ok)
        self.assertEqual([item.id for item in emitted[:2]], ["E2E-AUTH-01", "E2E-ADM-01"])
        self.assertEqual({item.id for item in emitted[:-1]}, set(expected_ids))
        self.assertEqual(emitted[-1].id, "RUN-playwright")
        self.assertNotIn("\n", emitted[0].evidence)
        self.assertIn("selector=e2e.test_auth.AuthBrowserTests.test_register", emitted[0].evidence)
        self.assertEqual(emitted[-1].status, "Passed")
        self.assertIn("40/40 Playwright E2E UI cases passed", emitted[-1].actual)

    def test_run_group_playwright_rejects_partial_report_with_successful_exit(self):
        def fake_subprocess_run(cmd, **_kwargs):
            report_target(cmd, _kwargs).write_text(json.dumps({
                "total": 1, "passed": 1, "failed": 0,
                "cases": [{"id": "E2E-AUTH-01", "test": "e2e.test_auth", "status": "Passed"}],
            }), encoding="utf-8")
            return subprocess.CompletedProcess(cmd, 0)

        with patch("tcworkflow.runners.executors.subprocess.run", side_effect=fake_subprocess_run), patch("tcworkflow.registry.state.emit_result") as emit:
            self.assertFalse(run_group("playwright"))
        results = {call.args[0].id: call.args[0] for call in emit.call_args_list}
        self.assertEqual(results["RUN-playwright"].status, "Failed")
        self.assertEqual(results["E2E-ADM-01"].status, "Blocked")

    def test_playwright_failure_retains_assertion_and_locator(self):
        error = (
            "Traceback (most recent call last):\n"
            "  File \"test_catalog.py\", line 163, in test_medicines\n"
            "AssertionError: Locator expected to be visible\n"
            "Locator: get_by_text(\"1 result\")\n"
            "Actual value: <element(s) not found>\n"
            "- alert"
        )
        with tempfile.TemporaryDirectory() as directory:
            report = Path(directory) / "playwright.json"
            report.write_text(json.dumps({"cases": [{
                "id": "E2E-CAT-03", "test": "test_medicines", "status": "Failed", "detail": error,
            }]}), encoding="utf-8")
            [case], summary = parse_playwright_group(
                report, {"E2E-CAT-03"}, CaseResult("RUN-playwright", "Blocked", "Auto"), 1,
            )

        self.assertIn("AssertionError: Locator expected to be visible", case.actual)
        self.assertIn('get_by_text("1 result")', case.actual)
        self.assertEqual((case.status, summary.status), ("Failed", "Failed"))

    def test_run_all_executes_api_screen_and_playwright_groups(self):
        with patch("tcworkflow.runners.executors.run_group", return_value=True) as run_group_mock, patch("tcworkflow.registry.loader.load_cases", return_value=[]):
            self.assertTrue(run_all())
        self.assertEqual([call.args[0] for call in run_group_mock.call_args_list], ["api", "screen", "playwright"])

    def test_run_case_vitest_uses_platform_appropriate_pnpm_executable(self):
        fake_case = {
            "id": "WEB-PRED-01",
            "runner": "vitest",
            "source_path": "frontend/tests/integration/diagnosis/GuestDiagnosis.test.tsx",
            "selector": "runs anonymously",
        }

        def start_vitest(command, **_kwargs):
            Path(command[command.index("--outputFile") + 1]).write_text(json.dumps({
                "testResults": [{
                    "name": fake_case["source_path"],
                    "assertionResults": [{"title": fake_case["selector"], "status": "passed"}],
                }],
            }), encoding="utf-8")
            return subprocess.CompletedProcess(command, 0, stdout="ok", stderr="")

        for fake_os, expected_exec in (("posix", "pnpm"), ("nt", "pnpm.cmd")):
            with (
                patch("tcworkflow.registry.loader.load_cases", return_value=[fake_case]),
                patch("tcworkflow.runners.executors.os", SimpleNamespace(name=fake_os)),
                patch("tcworkflow.registry.state.emit_result"),
                patch("tcworkflow.runners.executors.subprocess.run", side_effect=start_vitest) as run_mock,
            ):
                self.assertTrue(run_case("WEB-PRED-01"))
            self.assertEqual(run_mock.call_args.args[0][0], expected_exec)

    def test_run_case_requires_report_evidence_when_process_exits_zero(self):
        for runner, expected_evidence in (("vitest", "vitest_matches=0"), ("dotnet", "trx_matches=0"), ("playwright", "Skipped")):
            with self.subTest(runner=runner):
                case = {
                    "id": "CASE-01",
                    "runner": runner,
                    "source_path": "frontend/tests/integration/diagnosis/GuestDiagnosis.test.tsx",
                    "selector": "missing",
                }

                def run_without_execution(command, **_kwargs):
                    if "--outputFile" in command:
                        Path(command[-1]).write_text('{"testResults": []}', encoding="utf-8")
                    elif "--results-directory" in command:
                        filename = next(arg.split("=", 1)[1] for arg in command if arg.startswith("trx;LogFileName="))
                        (Path(command[-1]) / filename).write_text("<TestRun/>", encoding="utf-8")
                    elif "playwright" in command:
                        report_target(command, _kwargs).write_text('{"cases": [{"id": "CASE-01", "status": "Skipped"}]}', encoding="utf-8")
                    return subprocess.CompletedProcess(command, 0, stdout="", stderr="")

                with (
                    patch("tcworkflow.registry.loader.load_cases", return_value=[case]),
                    patch("tcworkflow.runners.executors.subprocess.run", side_effect=run_without_execution),
                    patch("tcworkflow.registry.state.emit_result") as emit,
                ):
                    self.assertFalse(run_case(case["id"]))
                result = emit.call_args.args[0]
                self.assertEqual(result.status, "Blocked")
                self.assertIn(expected_evidence, result.evidence)
                self.assertNotEqual(result.exit_code, 0)

    def test_run_group_emits_fallback_per_case_when_report_is_missing(self):
        emitted = []
        with patch("tcworkflow.runners.executors.subprocess.run", return_value=subprocess.CompletedProcess(["dotnet"], 1, stdout="", stderr="build failed")), patch("tcworkflow.registry.state.emit_result", side_effect=emitted.append):
            ok = run_group("api")
        self.assertFalse(ok)
        by_id = {item.id: item for item in emitted}
        self.assertEqual(by_id["API-PRED-01"].status, "Failed")
        self.assertEqual(by_id["API-PRED-02"].status, "Failed")
        self.assertEqual(by_id["RUN-api"].status, "Failed")

    def test_run_group_does_not_pass_when_report_is_missing_after_exit_zero(self):
        for group_name, case_id in (("api", "API-PRED-01"), ("screen", "WEB-PRED-01"), ("playwright", "E2E-AUTH-01")):
            with self.subTest(group=group_name):
                completed = subprocess.CompletedProcess([], 0, stdout="", stderr="")
                with patch("tcworkflow.runners.executors.subprocess.run", return_value=completed), patch("tcworkflow.registry.state.emit_result") as emit:
                    self.assertFalse(run_group(group_name))
                results = {call.args[0].id: call.args[0] for call in emit.call_args_list}
                self.assertEqual(results[case_id].status, "Blocked")
                self.assertEqual(results[f"RUN-{group_name}"].status, "Blocked")
                self.assertNotEqual(results[f"RUN-{group_name}"].exit_code, 0)

    def test_run_group_records_blocked_artifacts_for_invalid_reports(self):
        fixtures = (
            ("api", b"<TestRun", 0),
            ("api", b'<TestRun><Counters total="unknown"/></TestRun>', 1),
            ("screen", b'{"testResults":', 0),
            ("screen", b'{"testResults":[null]}', 0),
            ("screen", b"\xff", 0),
            ("playwright", b'{"cases":', 0),
            ("playwright", b'{"cases":[null]}', 0),
        )
        groups = json.loads((WORKFLOW.parent / "config/test-groups.json").read_text(encoding="utf-8"))["groups"]

        for group, payload, returncode in fixtures:
            with self.subTest(group=group, payload=payload, returncode=returncode):
                def write_invalid_report(command, **_kwargs):
                    destination = report_target(command, _kwargs)
                    if group == "api":
                        destination /= "api-results.trx"
                    destination.write_bytes(payload)
                    return subprocess.CompletedProcess(command, returncode)

                with (
                    patch("tcworkflow.runners.executors.subprocess.run", side_effect=write_invalid_report),
                    patch("tcworkflow.registry.state.emit_result") as emit,
                ):
                    try:
                        self.assertFalse(run_group(group))
                    except (ValueError, AttributeError, SyntaxError) as error:
                        self.fail(f"Invalid report escaped the runner: {type(error).__name__}")

                results = [call.args[0] for call in emit.call_args_list]
                self.assertCountEqual([result.id for result in results], [*groups[group]["case_ids"], f"RUN-{group}"])
                self.assertTrue(all(result.blocker and result.exit_code != 0 for result in results))
                self.assertTrue(all(result.status == "Blocked" for result in results[:-1]))
                self.assertEqual(results[-1].status, "Failed" if returncode else "Blocked")
                self.assertIn("report is invalid or unreadable", results[-1].blocker)

    def test_run_case_blocks_unreadable_playwright_report(self):
        case = {"id": "CASE-01", "runner": "playwright", "selector": "fixture"}

        def write_report(command, **_kwargs):
            report_target(command, _kwargs).write_text('{"cases": [null]}', encoding="utf-8")
            return subprocess.CompletedProcess(command, 0)

        with (
            patch("tcworkflow.registry.loader.load_cases", return_value=[case]),
            patch("tcworkflow.runners.executors.subprocess.run", side_effect=write_report),
            patch("tcworkflow.registry.state.emit_result") as emit,
        ):
            try:
                self.assertFalse(run_case(case["id"]))
            except AttributeError:
                self.fail("Invalid Playwright records escaped the single-case runner")

        result = emit.call_args.args[0]
        self.assertEqual(result.status, "Blocked")
        self.assertEqual(result.selector, case["selector"])
        self.assertIn("report is invalid or unreadable", result.blocker)

    def test_run_group_blocks_incomplete_case_configuration(self):
        with (
            patch("tcworkflow.registry.loader.load_cases", return_value=[]),
            patch("tcworkflow.runners.executors.subprocess.run") as start,
            patch("tcworkflow.registry.state.emit_result") as emit,
        ):
            self.assertFalse(run_group("screen"))

        start.assert_not_called()
        run = emit.call_args.args[0]
        self.assertEqual((run.id, run.status, run.exit_code), ("RUN-screen", "Blocked", 1))
        self.assertIn("WEB-PRED-01", run.blocker)
        self.assertIn("WEB-PRED-02", run.blocker)

    def test_run_group_playwright_overrides_inherited_report_env_and_requires_fresh_report(self):
        stale = tempfile.NamedTemporaryFile(suffix=".json", delete=False)
        stale.write(b'{"cases": []}')
        stale.close()
        seen = {}

        def crash_without_report(cmd, **kwargs):
            seen["env"] = kwargs["env"]
            seen["cmd"] = cmd
            return subprocess.CompletedProcess(cmd, 0)

        try:
            with (
                patch.dict(os.environ, {"PLAYWRIGHT_JSON_REPORT": stale.name, "PLAYWRIGHT_HTML_OPEN": "on-failure"}),
                patch("tcworkflow.runners.executors.subprocess.run", side_effect=crash_without_report),
                patch("tcworkflow.registry.state.emit_result") as emit,
            ):
                self.assertFalse(run_group("playwright"))
        finally:
            os.unlink(stale.name)

        self.assertNotEqual(seen["env"]["PLAYWRIGHT_JSON_REPORT"], stale.name)
        self.assertEqual(seen["env"]["PLAYWRIGHT_HTML_OPEN"], "never")
        self.assertNotIn("--json-report", seen["cmd"])
        summary = emit.call_args_list[-1].args[0]
        self.assertEqual(summary.id, "RUN-playwright")
        self.assertIn("Playwright JSON report not produced", summary.blocker)

    def test_run_case_playwright_uses_exact_grep_and_isolated_report_dir(self):
        case = {"id": "E2E-AUTH-01", "runner": "playwright", "selector": "test_register"}
        calls = []

        def start(command, **kwargs):
            calls.append((command, kwargs))
            report_target(command, kwargs).write_text(json.dumps({"cases": [
                {"id": "E2E-AUTH-01", "test": "test_register", "status": "Passed"},
            ]}), encoding="utf-8")
            return subprocess.CompletedProcess(command, 0, stdout="", stderr="")

        for fake_os, expected_exec in (("posix", "pnpm"), ("nt", "pnpm.cmd")):
            with (
                patch("tcworkflow.registry.loader.load_cases", return_value=[case]),
                patch("tcworkflow.runners.executors.os", SimpleNamespace(name=fake_os, environ={})),
                patch("tcworkflow.runners.executors.subprocess.run", side_effect=start),
                patch("tcworkflow.registry.state.emit_result"),
            ):
                self.assertTrue(run_case("E2E-AUTH-01"))
            command, kwargs = calls[-1]
            self.assertEqual(command, [expected_exec, "exec", "playwright", "test", "--grep", "@E2E-AUTH-01(?![0-9A-Z-])"])
            self.assertEqual(Path(kwargs["cwd"]).name, "frontend")
            report_dir = Path(kwargs["env"]["PLAYWRIGHT_REPORT_DIR"])
            self.assertEqual(report_dir.parts[-2:], ("playwright-report-case", "E2E-AUTH-01"))
            self.assertEqual(kwargs["env"]["PLAYWRIGHT_HTML_OUTPUT_DIR"], str(report_dir))
            self.assertEqual(kwargs["env"]["PLAYWRIGHT_HTML_REPORT"], str(report_dir))
            output_dir = Path(kwargs["env"]["PLAYWRIGHT_OUTPUT_DIR"])
            self.assertEqual(output_dir.parts[-2:], ("playwright-test-results-case", "E2E-AUTH-01"))
            self.assertNotIn("|", command[-1].replace("(?!", ""))

    def test_run_all_skips_redundant_run_case_for_grouped_dotnet_and_vitest(self):
        cases = [
            {"id": "API-PRED-01", "runner": "dotnet"},
            {"id": "API-UNGROUPED", "runner": "dotnet"},
            {"id": "WEB-PRED-01", "runner": "vitest"},
            {"id": "API-HEALTH-01", "runner": "health"},
        ]
        with (
            patch("tcworkflow.runners.executors.run_group", return_value=True),
            patch("tcworkflow.registry.loader.load_cases", return_value=cases),
            patch("tcworkflow.runners.executors.run_case", return_value=True) as run_case_mock,
        ):
            self.assertTrue(run_all())
        called_ids = [call.args[0] for call in run_case_mock.call_args_list]
        self.assertEqual(called_ids, ["API-UNGROUPED", "API-HEALTH-01"])
