"""Run-all executes cases in runners and coordinates publication at the CLI."""

import subprocess
import sys
import unittest
from contextlib import nullcontext
from unittest.mock import patch

from tests.helpers import WORKFLOW_DIR
from tcworkflow.runners.executors import run_all
from workflow import main


class RunAllBoundaryTests(unittest.TestCase):
    def test_runner_aggregates_failures_without_skipping_groups_or_live_cases(self):
        cases = [{"id": "LIVE-HEALTH", "runner": "health"},
                 {"id": "LIVE-GUEST", "runner": "guest_prediction"}]
        for group_ok, case_ok, expected in ((False, True, False), (True, False, False), (True, True, True)):
            with self.subTest(group_ok=group_ok, case_ok=case_ok):
                with (patch("tcworkflow.runners.executors.run_group", return_value=group_ok) as groups,
                      patch("tcworkflow.registry.loader.load_cases", return_value=cases),
                      patch("tcworkflow.runners.executors.run_case", return_value=case_ok) as live_cases):
                    self.assertIs(run_all(), expected)
                self.assertEqual([call.args[0] for call in groups.call_args_list], ["api", "screen", "playwright"])
                self.assertEqual([call.args[0] for call in live_cases.call_args_list], ["LIVE-HEALTH", "LIVE-GUEST"])

    def test_runners_import_without_loading_sheets(self):
        script = '''
import sys, importlib.abc
class NoSheets(importlib.abc.MetaPathFinder):
    def find_spec(self, fullname, path=None, target=None):
        if fullname.startswith("tcworkflow.sheets"):
            raise ImportError("runners must not depend on sheets")
sys.meta_path.insert(0, NoSheets())
from tcworkflow.runners import executors, reports, http_checks
print("independent-runners-ok")
'''
        result = subprocess.run([sys.executable, "-S", "-c", script], cwd=WORKFLOW_DIR,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "independent-runners-ok")

    def test_cli_syncs_after_all_cases_and_preserves_failure_exit(self):
        for passed in (True, False):
            for write_sheets in (True, False):
                with self.subTest(passed=passed, write_sheets=write_sheets):
                    events = []

                    def execute(*args):
                        events.append(("run", args))
                        return passed

                    def publish(dry_run, write):
                        events.append(("sync", dry_run, write))

                    args = ["workflow.py", "run-all", "--guest-image", "fixture.jpg",
                            "--health-url", "http://backend.test/health",
                            "--guest-url", "http://backend.test/predictions"]
                    if write_sheets:
                        args.append("--sheets")
                    with (patch.object(sys, "argv", args),
                          patch("workflow.artifact_execution", return_value=nullcontext()),
                          patch("workflow.run_all", side_effect=execute),
                          patch("workflow.sync", side_effect=publish)):
                        if passed:
                            self.assertIsNone(main())
                        else:
                            with self.assertRaises(SystemExit) as error:
                                main()
                            self.assertEqual(error.exception.code, 1)
                    self.assertEqual(events, [
                        ("run", ("fixture.jpg", "http://backend.test/health", "http://backend.test/predictions")),
                        ("sync", False, write_sheets),
                    ])
