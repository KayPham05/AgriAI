"""Exercise raw TRX evidence across successive API group invocations."""

import json
from hashlib import sha256
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from tcworkflow.registry import state as registry_state
from tcworkflow.runners.executors import _preserve_api_trx, run_group


TEST_FQN = "AgriVision.ApiTests.Controllers.ContractTests.ExercisesContract"
CASE = {"id": "API-FIXTURE-01", "selector": f"FullyQualifiedName={TEST_FQN}"}


def sample_trx(outcome: str) -> bytes:
    return (
        '<TestRun xmlns="http://microsoft.com/schemas/VisualStudio/TeamTest/2010">\r\n'
        f'<Results><UnitTestResult testId="t1" testName="{TEST_FQN}" outcome="{outcome}" />'
        '</Results></TestRun>\r\n'
    ).encode("utf-8")


class ApiTrxArtifactTests(unittest.TestCase):
    def setUp(self):
        workspace = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.artifacts = workspace / "results"
        self.enterContext(patch.dict("os.environ", {"AGRIVISION_RESULT_DIR": str(self.artifacts)}))
        config = workspace / "config"
        config.mkdir()
        (config / "test-groups.json").write_text(json.dumps({"groups": {"api": {
            "command": "dotnet", "args": ["test"], "working_directory": "backend", "case_ids": [CASE["id"]],
        }}}), encoding="utf-8")
        self.enterContext(patch("tcworkflow.registry.loader.CONFIG", config))
        self.enterContext(patch("tcworkflow.registry.loader.load_cases", return_value=[CASE]))
        self.enterContext(patch("tcworkflow.registry.state.record_result"))
        self.enterContext(patch("builtins.print"))

    def run_invocation(self, content: bytes | None, exit_code: int, *, timeout: bool = False):
        report_dir = None

        def run_dotnet(command, **_kwargs):
            nonlocal report_dir
            report_dir = Path(command[command.index("--results-directory") + 1])
            if content is not None:
                # A nested runner report should still become the exact published TRX.
                nested = report_dir / "nested"
                nested.mkdir()
                (nested / "actual.trx").write_bytes(content)
            if timeout:
                raise subprocess.TimeoutExpired(command, 600)
            return subprocess.CompletedProcess(command, exit_code, stdout="", stderr="")

        with patch("tcworkflow.runners.executors.subprocess.run", side_effect=run_dotnet):
            with registry_state.artifact_execution():
                passed = run_group("api")

        self.assertIsNotNone(report_dir)
        self.assertFalse(report_dir.exists())
        payload = json.loads((self.artifacts / "results.json").read_text(encoding="utf-8"))
        results = {result["id"]: result for result in payload["cases"]}
        self.assertEqual(set(results), {CASE["id"], "RUN-api"})
        return passed, results[CASE["id"]], results["RUN-api"]

    def assert_trx(self, case, run, expected):
        self.assertEqual(case["run_id"], run["run_id"])
        relative = f"trx/{run['run_id']}/api-results.trx"
        self.assertIn(f"trx={relative}", run["evidence"])
        self.assertIn(f"trx={relative}", case["evidence"])
        artifact = self.artifacts / relative
        self.assertEqual(artifact.read_bytes(), expected)
        return artifact

    def test_keeps_exact_bytes_for_pass_and_fail_without_reusing_an_older_run(self):
        successful_trx, failed_trx = sample_trx("Passed"), sample_trx("Failed")
        passed, case, run = self.run_invocation(successful_trx, 0)
        self.assertTrue(passed)
        self.assertEqual((case["status"], run["status"]), ("Passed", "Passed"))
        first_artifact = self.assert_trx(case, run, successful_trx)

        passed, case, run = self.run_invocation(failed_trx, 1)
        self.assertFalse(passed)
        self.assertEqual((case["status"], run["status"]), ("Failed", "Failed"))
        second_artifact = self.assert_trx(case, run, failed_trx)
        self.assertNotEqual(first_artifact, second_artifact)

        passed, case, run = self.run_invocation(None, 0)
        self.assertFalse(passed)
        self.assertEqual((case["status"], run["status"]), ("Blocked", "Blocked"))
        self.assertIn("api report not produced", run["blocker"])
        self.assertNotIn("trx=", case["evidence"])
        self.assertNotIn("trx=", run["evidence"])
        self.assertEqual(set(self.artifacts.rglob("*.trx")), {first_artifact, second_artifact})
        self.assertEqual(first_artifact.read_bytes(), successful_trx)

    def test_preserves_invalid_trx_and_report_already_written_on_timeout(self):
        invalid = b"<unterminated"
        passed, case, run = self.run_invocation(invalid, 1)
        self.assertFalse(passed)
        self.assertIn("report is invalid or unreadable", run["blocker"])
        self.assert_trx(case, run, invalid)

        complete = sample_trx("Passed")
        passed, case, run = self.run_invocation(complete, 0, timeout=True)
        self.assertFalse(passed)
        self.assertEqual((case["status"], run["status"]), ("Blocked", "Blocked"))
        self.assertIn("timeout after", run["blocker"])
        self.assert_trx(case, run, complete)

    def test_preserves_trx_when_run_directory_already_exists(self):
        report = self.artifacts.parent / "report.trx"
        content = sample_trx("Passed")
        report.write_bytes(content)
        run_id = "a" * 32
        expected = self.artifacts / "trx" / run_id / "api-results.trx"
        expected.parent.mkdir(parents=True)

        reference = _preserve_api_trx(report, run_id)

        self.assertEqual(reference, f"trx/{run_id}/api-results.trx")
        self.assertEqual(expected.read_bytes(), content)

    def test_reuses_exact_ci_report_and_preserves_provenance(self):
        source = self.artifacts.parent / "ci"
        source.mkdir()
        report = sample_trx("Passed")
        (source / "api.trx").write_bytes(report)
        commit = "a" * 40
        manifest = {
            "commit_sha": commit, "event": "pull_request", "run_id": "17", "run_attempt": "2",
            "api_outcome": "success", "trx_sha256": sha256(report).hexdigest(),
        }
        (source / "source.json").write_text(json.dumps(manifest), encoding="utf-8")
        with patch.dict("os.environ", {"GITHUB_SHA": commit, "GITHUB_EVENT_NAME": "pull_request"}):
            with patch("tcworkflow.runners.executors.subprocess.run") as dotnet, registry_state.artifact_execution():
                self.assertTrue(run_group("api", ci_artifact=source))
            dotnet.assert_not_called()

        payload = json.loads((self.artifacts / "results.json").read_text(encoding="utf-8"))
        results = {result["id"]: result for result in payload["cases"]}
        self.assert_trx(results[CASE["id"]], results["RUN-api"], report)
        for result in results.values():
            self.assertIn(f"ci_run_id=17; ci_run_attempt=2; ci_commit_sha={commit}", result["evidence"])

        manifest["api_outcome"] = "failure"
        (source / "source.json").write_text(json.dumps(manifest), encoding="utf-8")
        with patch.dict("os.environ", {"GITHUB_SHA": commit, "GITHUB_EVENT_NAME": "pull_request"}):
            with patch("tcworkflow.runners.executors.subprocess.run") as dotnet, registry_state.artifact_execution():
                self.assertFalse(run_group("api", ci_artifact=source))
            dotnet.assert_not_called()
        payload = json.loads((self.artifacts / "results.json").read_text(encoding="utf-8"))
        results = {result["id"]: result for result in payload["cases"]}
        self.assertEqual(results["RUN-api"]["status"], "Failed")
        self.assert_trx(results[CASE["id"]], results["RUN-api"], report)

        with patch.dict("os.environ", {"GITHUB_SHA": "b" * 40, "GITHUB_EVENT_NAME": "pull_request"}):
            with self.assertRaisesRegex(ValueError, "commit SHA"):
                run_group("api", ci_artifact=source)
