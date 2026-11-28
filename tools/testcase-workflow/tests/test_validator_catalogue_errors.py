"""An unreadable or empty mandatory catalogue must never weaken the result gate."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from tests.helpers import WORKFLOW_DIR


class ValidatorCatalogueErrorTests(unittest.TestCase):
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
from tcworkflow.registry import loader, results, state
print("registry-stdlib-ok")
'''
        result = subprocess.run([sys.executable, "-S", "-c", script], cwd=WORKFLOW_DIR,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "registry-stdlib-ok")
