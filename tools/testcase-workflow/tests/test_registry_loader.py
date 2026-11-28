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
    def test_sync_keeps_legacy_api_viewpoint_screen_output_order(self):
        cases = [loader.normalize_case({"id": name, "kind": kind}) for name, kind in
                 [("WEB", "screen"), ("VP", "viewpoint"), ("API", "api")]]
        output = io.StringIO()
        with (patch.object(loader, "load_cases", return_value=cases),
              patch.object(state, "load_state", return_value={"cases": {c["id"]: c for c in cases}}),
              redirect_stdout(output)):
            sync(dry_run=True, write_sheets=False)
        self.assertEqual([c["id"] for c in json.loads(output.getvalue())["changes"]], ["API", "VP", "WEB"])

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
                {"id": "VP-1", "kind": "viewpoint"},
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
            legacy.write_text(json.dumps({"cases": cases}))
            git("add", ".")
            git("commit", "-m", "legacy registry")
            before = git("rev-parse", "HEAD").stdout.strip()
            legacy.unlink()
            split = config / "cases"
            split.mkdir()
            (split / "api.json").write_text(json.dumps({"cases": cases}))
            with patch.object(state, "ROOT", repo):
                previous = state.load_previous_cases_from_git()
                self.assertEqual(len(previous), 57)
                self.assertEqual(state.deprecated_case_ids(previous, loader.load_cases(split)), [])
            git("add", ".")
            with patch.object(state, "ROOT", repo):
                self.assertEqual(len(state.load_previous_cases_from_git()), 57)
            git("commit", "-m", "split registry")
            with patch.object(state, "ROOT", repo), patch.dict(os.environ, {"AGRIVISION_CASES_BEFORE_SHA": before}):
                self.assertEqual(len(state.load_previous_cases_from_git()), 57)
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
