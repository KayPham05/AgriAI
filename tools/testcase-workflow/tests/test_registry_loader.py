"""Registry layouts, historical Git transitions and clean-cache acceptance."""

import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from contextlib import redirect_stdout
from unittest.mock import patch

from tcworkflow.registry import loader, state
from tcworkflow.sheets.sync import sync
from tests.helpers import WORKFLOW_DIR


class RegistryLayoutTests(unittest.TestCase):
    def test_sync_keeps_api_before_screen_in_output(self):
        cases = [loader.normalize_case({"id": name, "kind": kind}) for name, kind in
                 [("WEB", "screen"), ("API", "api")]]
        output = io.StringIO()
        with (patch.object(loader, "load_cases", return_value=cases),
              patch.object(state, "load_state", return_value={"cases": {c["id"]: c for c in cases}}),
              redirect_stdout(output)):
            sync(dry_run=True, write_sheets=False)
        self.assertEqual([c["id"] for c in json.loads(output.getvalue())["changes"]], ["API", "WEB"])

    def test_load_cases_merges_files_in_filename_order_and_keeps_single_file_support(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            (directory / "z.json").write_text(json.dumps({"cases": [{"id": "Z", "kind": "api"}]}))
            (directory / "a.json").write_text(json.dumps({"cases": [{"id": "A", "kind": "screen"}]}))
            (directory / "notes.txt").write_text("ignored")
            self.assertEqual([c["id"] for c in loader.load_cases(directory)], ["A", "Z"])
            self.assertEqual([c["id"] for c in loader.load_cases(directory / "z.json")], ["Z"])

    def test_load_cases_rejects_duplicate_ids_across_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            for name in ("a.json", "b.json"):
                (directory / name).write_text(json.dumps({"cases": [{"id": "DUP", "kind": "api"}]}))
            with self.assertRaisesRegex(ValueError, "duplicate case IDs: DUP"):
                loader.load_cases(directory)

    def test_viewpoint_kind_is_rejected_in_the_active_registry(self):
        with self.assertRaisesRegex(ValueError, "unsupported testcase kind: 'viewpoint'"):
            loader.normalize_case({"id": "VP-1", "kind": "viewpoint"})

    def test_load_cases_rejects_a_directory_without_case_json_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            (directory / "notes.txt").write_text("not a case catalogue", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "no case JSON files found"):
                loader.load_cases(directory)

    def test_atomic_write_creates_missing_cache_parents(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / ".cache/testcase-workflow/state.json"
            state.write_json_atomic(path, {"cases": {"API-1": {"id": "API-1"}}})
            self.assertEqual(json.loads(path.read_text()), {"cases": {"API-1": {"id": "API-1"}}})
            self.assertEqual(list(path.parent.glob("*.tmp")), [])

    def test_state_lock_creates_missing_cache_parents_and_releases(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / ".cache/testcase-workflow/state.json"
            with state.state_lock(path):
                self.assertTrue(path.with_suffix(".lock").is_file())
                with self.assertRaisesRegex(RuntimeError, "state lock is held"):
                    with state.state_lock(path):
                        self.fail("second writer acquired the lock")
            with state.state_lock(path):
                state.write_json_atomic(path, {"cases": {}})
            self.assertEqual(json.loads(path.read_text()), {"cases": {}})

    def test_validator_cli_accepts_file_and_directory_catalogues_without_site_packages(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            catalog = root / "cases"
            catalog.mkdir()
            (catalog / "api.json").write_text(json.dumps({"cases": [
                {"id": "API-1", "kind": "api", "runner": "dotnet"},
                {"id": "API-DESIGN-01", "kind": "api"},
            ]}))
            (root / "results.json").write_text(json.dumps({"cases": [
                {"id": "API-1", "status": "Passed", "execution": "Auto"},
            ]}))
            for expected in (catalog / "api.json", catalog):
                with self.subTest(expected=expected):
                    result = subprocess.run([
                        sys.executable, "-S", str(WORKFLOW_DIR / "validate_results.py"),
                        str(root), "--expected-cases", str(expected),
                    ], capture_output=True, text=True)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(json.loads(result.stdout), {
                        "valid": True, "case_count": 1, "failed_cases": [],
                    })

    def test_validator_summary_is_written_on_success_and_failure_without_changing_exit_codes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            catalog = root / "api.json"
            catalog.write_text(json.dumps({"cases": [
                {"id": "API-1", "kind": "api", "runner": "dotnet"},
                {"id": "WEB-1", "kind": "screen", "runner": "vitest"},
            ]}), encoding="utf-8")
            results = root / "artifacts"
            results.mkdir()
            out = root / "summary" / "result-summary.json"
            command = [
                sys.executable, "-S", str(WORKFLOW_DIR / "validate_results.py"), str(results),
                "--expected-cases", str(catalog), "--summary-out", str(out),
            ]
            for name, cases, code in (
                ("pass", [("API-1", "Passed"), ("WEB-1", "Passed")], 0),
                ("fail", [("API-1", "Failed"), ("WEB-1", "Passed")], 1),
                ("missing", [("WEB-1", "Blocked")], 2),
            ):
                with self.subTest(name):
                    out.unlink(missing_ok=True)
                    (results / "results.json").write_text(json.dumps({"run_id": "101", "run_attempt": "2", "cases": [
                        {"id": case_id, "status": status, "execution": "Auto"} for case_id, status in cases
                    ]}), encoding="utf-8")
                    env = {**os.environ, "GITHUB_RUN_ID": "101", "GITHUB_RUN_ATTEMPT": "2"}
                    result = subprocess.run(command, capture_output=True, text=True, env=env)
                    self.assertEqual(result.returncode, code, result.stderr)
                    summary = json.loads(out.read_text(encoding="utf-8"))
                    self.assertEqual((summary["run_id"], summary["run_attempt"]), ("101", "2"))
                    self.assertIs(summary["exact_ids"], True)
                    self.assertEqual(summary["expected"], {"API-1": "api", "WEB-1": "screen"})
                    self.assertEqual(summary["valid"], code == 0)
                    self.assertEqual(summary["missing"], ["API-1"] if name == "missing" else [])
                    self.assertEqual(summary["failed"], {"pass": [], "fail": ["API-1"], "missing": ["WEB-1"]}[name])
                    self.assertEqual(bool(summary["errors"]), name == "missing")
            stale = results / "old" / "results.json"
            stale.parent.mkdir()
            stale.write_text(json.dumps({"run_id": "101", "run_attempt": "1", "cases": [
                {"id": "API-1", "status": "Skipped", "execution": "Auto"},
            ]}), encoding="utf-8")
            (results / "results.json").write_text(json.dumps({"run_id": "101", "run_attempt": "2", "cases": [
                {"id": "WEB-1", "status": "Passed", "execution": "Auto"},
            ]}), encoding="utf-8")
            # An earlier attempt of the same run is a job that a partial re-run kept: it counts, as in the gate.
            # A malformed attempt (zero, or digits too long for int()) is left out without stopping the summary.
            for (run_id, attempt), counted in (
                (("101", "1"), True), (("101", "3"), False), (("99", "1"), False),
                (("101", "0"), False), (("101", "1" * 5000), False), (("101", "١"), False),
            ):
                with self.subTest(run_id=run_id, attempt=attempt[:10]):
                    stale.write_text(json.dumps({"run_id": run_id, "run_attempt": attempt, "cases": [
                        {"id": "API-1", "status": "Skipped", "execution": "Auto"},
                    ]}), encoding="utf-8")
                    out.unlink(missing_ok=True)
                    result = subprocess.run(command, capture_output=True, text=True, env={**os.environ, "GITHUB_RUN_ID": "101", "GITHUB_RUN_ATTEMPT": "2"})
                    self.assertEqual(result.returncode, 1, result.stderr)
                    summary = json.loads(out.read_text(encoding="utf-8"))
                    self.assertEqual(
                        (summary["missing"], summary["failed"]), ([], ["API-1"]) if counted else (["API-1"], [])
                    )
                    left_out = "results from another run attempt left out" in " ".join(summary["errors"])
                    self.assertEqual(left_out, not counted)
            stale.unlink()
            (results / "results.json").write_text("{broken", encoding="utf-8")
            result = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(result.returncode, 2)
            summary = json.loads(out.read_text(encoding="utf-8"))
            self.assertEqual(summary["missing"], ["API-1", "WEB-1"])
            self.assertEqual(len(summary["errors"]), 1)
            # An error quoting a lone surrogate ID still leaves a summary and exit code 2.
            (results / "results.json").write_text(json.dumps({"cases": [
                {"id": "\ud800", "status": "Nope", "execution": "Auto"},
            ]}), encoding="utf-8")
            result = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(result.returncode, 2, result.stderr)
            self.assertIn("\\ud800 has invalid status", out.read_text(encoding="utf-8"))
            # A summary that cannot be written only warns; the validation exit code stays.
            (results / "results.json").write_text(json.dumps({"cases": [
                {"id": "API-1", "status": "Passed", "execution": "Auto"}, {"id": "WEB-1", "status": "Passed", "execution": "Auto"},
            ]}), encoding="utf-8")
            unwritable = [*command[:-1], str(root)]
            result = subprocess.run(unwritable, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("warning: result summary not written", result.stderr)

    def test_unreadable_groups_file_only_loses_the_workbook_split(self):
        import validate_results

        bad_utf8 = UnicodeDecodeError("utf-8", b"\xff", 0, 1, "invalid start byte")
        for error in (bad_utf8, json.JSONDecodeError("bad", "{", 0), OSError("missing"), RecursionError("deep")):
            with self.subTest(type(error).__name__), patch.object(validate_results, "read_json", side_effect=error):
                self.assertEqual(validate_results._test_groups(), {})

    def test_result_summary_skips_only_invalid_entries(self):
        from tcworkflow.registry.results import describe_results
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "results.json").write_text(json.dumps({"cases": [
                {"id": "API-1", "status": "Passed", "execution": "Auto"}, {"id": "API-2", "status": ["Passed"], "execution": "Auto"}, {"id": "API-3", "status": "Maybe", "execution": "Auto"},
            ]}), encoding="utf-8")
            summary = describe_results(Path(tmp), {"API-1": "api", "API-2": "api", "API-3": "api"})
        self.assertEqual((summary["missing"], summary["failed"]), (["API-2", "API-3"], []))
        with tempfile.TemporaryDirectory() as tmp:
            # Stripped like the strict validator, worse duplicate kept, deep nesting reported.
            for folder, text in (
                ("a", json.dumps({"cases": [{"id": " API-1 ", "status": "Failed", "execution": "Auto"}, {"id": "API-2", "status": "Passed ", "execution": "Auto"}]})),
                ("b", json.dumps({"cases": [
                    {"id": "API-1", "status": "Passed", "execution": "Auto"}, {"id": "\ud800", "status": "Failed", "execution": "Auto"}, {"id": "L" * 101, "status": "Passed", "execution": "Auto"},
                ]})),
                ("c", "[" * 100_000 + "]" * 100_000),
            ):
                (Path(tmp) / folder).mkdir()
                (Path(tmp) / folder / "results.json").write_text(text, encoding="utf-8")
            summary = describe_results(Path(tmp), {"API-1": "api", "API-2": "api", "L" * 101: "api"})
        self.assertEqual((summary["missing"], summary["failed"]), ([], ["API-1"]))
        self.assertEqual(len(summary["errors"]), 1)
        self.assertIn("nested too deeply", summary["errors"][0])

    def test_expected_workbooks_assign_group_results_to_their_cases_kind(self):
        from tcworkflow.registry.results import expected_workbooks
        cases = [
            {"id": "API-1", "kind": "api", "runner": "dotnet"},
            {"id": "WEB-1", "kind": "screen", "runner": "playwright"},
            {"id": "API-DESIGN", "kind": "api"},
        ]
        groups = {
            "api": {"case_ids": ["API-1"]}, "playwright": {"case_ids": ["WEB-1"]},
            "mixed": {"case_ids": ["API-1", "WEB-1"]}, "null": None, "bad": {"case_ids": None},
        }
        ids = ["RUN-api", "RUN-playwright", "RUN-mixed", "RUN-unknown", "RUN-null", "RUN-bad", "API-1"]
        self.assertEqual(expected_workbooks(cases, ids, groups), {
            "API-1": "api", "WEB-1": "screen", "RUN-api": "api", "RUN-playwright": "screen",
            "RUN-mixed": "", "RUN-unknown": "", "RUN-null": "", "RUN-bad": "",
        })

    def test_git_transition_preserves_all_cases_for_old_split_and_untracked_layouts(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {"GIT_CONFIG_COUNT": "0"}):
            repo = Path(tmp)
            config = repo / "tools/testcase-workflow/config"
            config.mkdir(parents=True)
            cases = [{"id": f"API-{i}", "kind": "api"} for i in range(57)]

            def git(*args):
                return subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True, text=True)

            git("init", "--initial-branch=main")
            git("config", "user.name", "Test")
            git("config", "user.email", "test@example.invalid")
            git("config", "commit.gpgsign", "false")
            legacy = config / "cases.json"
            retired = {"id": "VP-1", "kind": "viewpoint", "tab": "Legacy Viewpoint"}
            legacy.write_text(json.dumps({"cases": [*cases, retired]}))
            git("add", ".")
            git("commit", "-m", "legacy registry")
            before = git("rev-parse", "HEAD").stdout.strip()
            legacy.unlink()
            split = config / "cases"
            split.mkdir()
            (split / "api.json").write_text(json.dumps({"cases": cases}))
            with patch.object(state, "ROOT", repo):
                previous = state.load_previous_cases_from_git()
                self.assertEqual(set(previous), {case["id"] for case in [*cases, retired]})
                self.assertEqual(state.deprecated_case_ids(previous, loader.load_cases(split)), [retired["id"]])
            git("add", ".")
            with patch.object(state, "ROOT", repo):
                self.assertIn(retired["id"], state.load_previous_cases_from_git())
            git("commit", "-m", "split registry")
            with patch.object(state, "ROOT", repo), patch.dict(os.environ, {"AGRIVISION_CASES_BEFORE_SHA": before}):
                self.assertIn(retired["id"], state.load_previous_cases_from_git())
            split_sha = git("rev-parse", "HEAD").stdout.strip()
            with patch.object(state, "ROOT", repo), patch.dict(os.environ, {"AGRIVISION_CASES_BEFORE_SHA": split_sha}):
                self.assertEqual(len(state.load_previous_cases_from_git()), 57)
            # No tracked change: an untracked JSON must still choose HEAD, not HEAD^1.
            (repo / "notes.txt").write_text("unrelated commit")
            git("add", "notes.txt")
            git("commit", "-m", "notes")
            (split / "extra.json").write_text(json.dumps({"cases": [{"id": "NEW", "kind": "screen"}]}))
            with patch.object(state, "ROOT", repo):
                self.assertEqual(len(state.load_previous_cases_from_git()), 57)
            # Change HEAD's registry so incorrect HEAD^1 selection becomes observable.
            git("add", ".")
            git("commit", "-m", "add screen")
            (split / "new.json").write_text(json.dumps({"cases": []}))
            with patch.object(state, "ROOT", repo):
                previous = state.load_previous_cases_from_git()
                self.assertEqual(len(previous), 58)
                self.assertIn("NEW", previous)


class ValidatorCatalogueErrorTests(unittest.TestCase):
    def test_cli_rejects_invalid_catalogue_shapes_with_source_context(self):
        valid_case = {"id": "API-1", "kind": "api", "runner": "dotnet"}
        invalid_payloads = [
            (None, None), ([], None), ("catalogue", None), ({}, None),
            ({"cases": None}, None), ({"cases": {}}, None),
            ({"cases": "API-1"}, None), ({"cases": 1}, None),
        ]
        invalid_cases = [None, [], "API-2", 1, {"kind": "api"}]
        invalid_cases.extend({"id": value, "kind": "api"}
                             for value in (None, 1, True, [], {}, "", " \t"))
        invalid_cases.extend([
            {"id": "API-2"}, {"id": "API-2", "kind": "unknown"},
            {"id": "API-2", "kind": "api", "min_trx_matches": 0},
        ])
        invalid_payloads.extend(({"cases": [valid_case, case]}, "cases[2]")
                                for case in invalid_cases)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            catalogue = root / "catalogue"
            catalogue.mkdir()
            source = catalogue / "invalid.json"
            (root / "results.json").write_text(json.dumps({"cases": [
                {"id": "API-1", "status": "Passed", "execution": "Auto"},
            ]}), encoding="utf-8")
            for payload, location in invalid_payloads:
                source.write_text(json.dumps(payload), encoding="utf-8")
                for expected in (source, catalogue):
                    with self.subTest(payload=payload, expected=expected.name):
                        result = subprocess.run([
                            sys.executable, "-S", str(WORKFLOW_DIR / "validate_results.py"),
                            str(root), "--expected-cases", str(expected),
                        ], capture_output=True, text=True)
                        self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
                        self.assertEqual(result.stdout, "")
                        self.assertIn("error:", result.stderr)
                        self.assertIn(str(source), result.stderr)
                        if location:
                            self.assertIn(location, result.stderr)
                        self.assertNotIn("Traceback", result.stderr)

    def test_normalize_case_rejects_missing_empty_and_nonstring_ids(self):
        for case in [{"kind": "api"}] + [
            {"id": value, "kind": "api"}
            for value in (None, 1, True, [], {}, "", " \t")
        ]:
            with self.subTest(case=case), self.assertRaisesRegex(ValueError, "id"):
                loader.normalize_case(case)

    def test_cli_rejects_empty_missing_and_malformed_catalogues_cleanly(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "results.json").write_text(json.dumps({"cases": [
                {"id": "SOME-RESULT", "status": "Passed", "execution": "Auto"},
            ]}), encoding="utf-8")
            empty_directory = root / "empty"
            empty_directory.mkdir()
            empty_file = root / "empty.json"
            empty_file.write_text('{"cases": []}', encoding="utf-8")
            malformed_file = root / "malformed.json"
            malformed_file.write_text("{broken", encoding="utf-8")
            for source in (empty_directory, empty_file, root / "missing.json", malformed_file):
                with self.subTest(source=source.name):
                    result = subprocess.run([
                        sys.executable, "-S", str(WORKFLOW_DIR / "validate_results.py"),
                        str(root), "--expected-cases", str(source),
                    ], capture_output=True, text=True)
                    self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
                    self.assertIn("error:", result.stderr)
                    self.assertNotIn("Traceback", result.stderr)
                    self.assertEqual(result.stdout, "")

    def test_registry_modules_cannot_eager_import_services_or_third_party_packages(self):
        script = '''
import sys, importlib.abc
class Guard(importlib.abc.MetaPathFinder):
    def find_spec(self, fullname, path=None, target=None):
        if fullname.startswith(("tcworkflow.sheets", "tcworkflow.runners")) or fullname.split(".")[0] not in sys.stdlib_module_names | {"tcworkflow"}:
            raise ImportError("forbidden registry dependency: " + fullname)
sys.meta_path.insert(0, Guard())
from tcworkflow.registry import loader, results
import tcworkflow.registry.state
print("registry-stdlib-ok")
'''
        result = subprocess.run([sys.executable, "-S", "-c", script], cwd=WORKFLOW_DIR,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "registry-stdlib-ok")
