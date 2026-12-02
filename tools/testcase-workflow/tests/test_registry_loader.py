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
