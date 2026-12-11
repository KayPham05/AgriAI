import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from tcworkflow.runners.ci_api_artifact import fetch_report, read_source, stage_report


class CiApiArtifactTests(unittest.TestCase):
    def setUp(self):
        self.workspace = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.report = self.workspace / "api.trx"
        self.report.write_bytes(b"<TestRun />\r\n")
        self.sha = "a" * 40
        self.env = {
            "GITHUB_SHA": self.sha, "GITHUB_EVENT_NAME": "pull_request",
            "GITHUB_RUN_ID": "83", "GITHUB_RUN_ATTEMPT": "2",
        }
        self.enterContext(patch("tcworkflow.runners.ci_api_artifact.subprocess.check_output", return_value=self.sha + "\n"))

    def test_stage_binds_report_bytes_to_the_checkout(self):
        staged = self.workspace / "staged"
        with patch("tcworkflow.runners.ci_api_artifact.os.environ", self.env):
            stage_report(self.report, staged, "failure")

        metadata = read_source(staged, self.sha, "pull_request")
        self.assertEqual((metadata["run_id"], metadata["run_attempt"], metadata["api_outcome"]), ("83", "2", "failure"))
        self.assertEqual((staged / "api.trx").read_bytes(), self.report.read_bytes())
        with self.assertRaisesRegex(ValueError, "event"):
            read_source(staged, self.sha, "push")
        (staged / "api.trx").write_bytes(b"<OtherRun />")
        with self.assertRaisesRegex(ValueError, "checksum"):
            read_source(staged, self.sha, "pull_request")

        stale = self.workspace / "stale"
        with patch("tcworkflow.runners.ci_api_artifact.os.environ", {**self.env, "GITHUB_SHA": "f" * 40}):
            with self.assertRaisesRegex(ValueError, "checkout"):
                stage_report(self.report, stale, "success")
        self.assertFalse(stale.exists())

    def test_fetch_rejects_wrong_attempt_and_uses_the_matching_checkout(self):
        head = "b" * 40
        runs = [
            {"head_sha": head, "event": "pull_request", "id": 84, "run_attempt": 3},
            {"head_sha": head, "event": "pull_request", "id": 83, "run_attempt": 2},
        ]
        expected_run_ids = iter(["84", "83"])

        def gh(command, **_kwargs):
            if command[1] == "api":
                self.assertIn("repos/example/agri/actions/workflows/ci.yml/runs", command)
                self.assertIn(f"head_sha={head}", command)
                return subprocess.CompletedProcess(command, 0, json.dumps({"workflow_runs": runs}))
            _, _, _, run_id, *_ = command
            self.assertEqual(run_id, next(expected_run_ids))
            self.assertEqual(command[command.index("--name") + 1], f"testcase-api-{self.sha}-a{3 if run_id == '84' else 2}")
            output = Path(command[command.index("--dir") + 1])
            # The first download supplies valid bytes from the wrong attempt.
            with patch("tcworkflow.runners.ci_api_artifact.os.environ", {**self.env, "GITHUB_RUN_ID": run_id}):
                stage_report(self.report, output, "success")
            return subprocess.CompletedProcess(command, 0, "")

        verified = self.workspace / "verified"
        with patch("tcworkflow.runners.ci_api_artifact.subprocess.run", side_effect=gh):
            self.assertTrue(fetch_report(verified, "example/agri", head, self.sha, "pull_request"))
        self.assertEqual(read_source(verified, self.sha, "pull_request")["run_id"], "83")

    def test_unavailable_report_and_manual_runs_keep_the_native_api_runner(self):
        destination = self.workspace / "empty"
        with patch("tcworkflow.runners.ci_api_artifact.subprocess.run") as gh:
            gh.return_value = subprocess.CompletedProcess([], 0, json.dumps({"workflow_runs": []}))
            self.assertFalse(fetch_report(destination, "example/agri", self.sha, self.sha, "push"))
            self.assertFalse(fetch_report(destination, "example/agri", self.sha, self.sha, "workflow_dispatch"))
            gh.assert_called_once()
        self.assertFalse(destination.exists())
