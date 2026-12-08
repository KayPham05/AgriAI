from tcworkflow.registry.loader import load_cases
import json
import os
import subprocess
import sys
import time
import unittest
import tempfile
from unittest.mock import patch
from pathlib import Path

from tests.helpers import REPO_ROOT as ROOT
WORKFLOW = ROOT / "tools" / "testcase-workflow" / "workflow.py"
sys.path.insert(0, str(WORKFLOW.parent))
from tcworkflow.registry.state import CaseResult, deprecated_case_ids, emit_result, load_previous_cases_from_git, redact_sensitive
from workflow import main
from tcworkflow.registry.loader import normalize_case, normalize_tab_name
from validate_results import main as validate_main
from tcworkflow.registry.results import validate_results



class CliWorkflowTests(unittest.TestCase):
    def test_case_loader_accepts_legacy_and_canonical_fields(self):
        normalized = normalize_case({
            "id": "API-X-01",
            "kind": "API",
            "tab": "API-X-01 POST /api/x",
            "requirement": ["FR-1"],
            "expected": "ok",
        })
        self.assertEqual(normalized["kind"], "api")
        self.assertEqual(normalized["detail_tab"], "API-X-01 POST /api/x")
        self.assertEqual(normalized["expected_result"], "ok")

    def test_deprecated_case_ids_preserve_history(self):
        self.assertEqual(deprecated_case_ids({"OLD-1": {}, "KEEP-1": {}}, [{"id": "KEEP-1"}]), ["OLD-1"])

    def test_run_command_propagates_group_failure(self):
        with patch.object(sys, "argv", ["workflow.py", "run", "playwright"]), patch("workflow.run_group", return_value=False):
            with self.assertRaises(SystemExit) as error:
                main()
            self.assertEqual(error.exception.code, 1)

    def test_direct_checks_propagate_failure_and_return_normally_on_success(self):
        checks = [
            (["check-health"], "workflow.check_health"),
            (["check-guest-prediction", "--file", "fixture.jpg"], "workflow.check_guest_prediction"),
        ]
        for args, adapter in checks:
            with self.subTest(command=args[0]), patch.object(sys, "argv", ["workflow.py", *args]):
                with patch(adapter, return_value=False), self.assertRaises(SystemExit) as error:
                    main()
                self.assertEqual(error.exception.code, 1)
                with patch(adapter, return_value=True):
                    self.assertIsNone(main())

    def test_sensitive_values_are_redacted_from_evidence(self):
        value = redact_sensitive("guestToken=secret-value; Authorization: Bearer abc")
        self.assertNotIn("secret-value", value)
        self.assertNotIn("abc", value)
        self.assertIn("[REDACTED]", value)

    def test_sensitive_credentials_are_redacted(self):
        value = redact_sensitive("access_token=token-value; private_key=key-value")
        self.assertNotIn("token-value", value)
        self.assertNotIn("key-value", value)
        fake_jwt = ".".join(["eyJ" + "fake-header", "eyJ" + "fake-body", "fake-signature"])  # built at runtime, not a secret
        value = redact_sensitive(f"jwt {fake_jwt}; postgres://app:db-pass@db/x; Password=pw-value;")
        for secret in ("fake-header", "db-pass", "pw-value"):
            self.assertNotIn(secret, value)
        self.assertIn("postgres://app:[REDACTED]@db/x", value)
        self.assertEqual(redact_sensitive("http://localhost:5000/api user@example.com"), "http://localhost:5000/api user@example.com")
        self.assertEqual(redact_sensitive('Host=db;Password="two words;tail";Port=5'), "Host=db;Password=[REDACTED];Port=5")
        self.assertEqual(redact_sensitive("/search?q=password=reset&sort=recent"), "/search?q=password=reset&sort=recent")
        self.assertEqual(redact_sensitive("/login?password=pw-value&next=/"), "/login?password=[REDACTED]&next=/")
        self.assertEqual(redact_sensitive("Host=db;Password=a&b c;Port=5"), "Host=db;Password=[REDACTED];Port=5")
        self.assertEqual(redact_sensitive('Password="say ""hi"";x";Port=5'), "Password=[REDACTED];Port=5")
        # JSON bodies quote the key, and a quoted value may hold spaces or escaped quotes.
        self.assertEqual(
            redact_sensitive('{"access_token": "tok en\\"x", "guestToken":"g-value", "id": 1}'),
            '{"access_token": [REDACTED], "guestToken":[REDACTED], "id": 1}',
        )
        self.assertEqual(redact_sensitive('{"Authorization": "Bearer abc-value"}'), '{"Authorization": "Bearer [REDACTED]"}')
        self.assertEqual(redact_sensitive("redis://:pw-value@cache/0"), "redis://:[REDACTED]@cache/0")
        self.assertEqual(
            redact_sensitive("{'private_key': '-----BEGIN KEY-----\\nkey body\\n', 'id': 1}"),
            "{'private_key': [REDACTED], 'id': 1}",
        )
        self.assertEqual(
            redact_sensitive('{"password": "pw value", "user": "u"} pwd:x1 tail'),
            '{"password": [REDACTED], "user": "u"} pwd:[REDACTED]',
        )
        self.assertEqual(redact_sensitive("password: pw2 suffix\nnext: 1"), "password: [REDACTED]\nnext: 1")
        self.assertEqual(
            redact_sensitive("pwd: >\n  block line 1\n  block line 2\nuser: u"), "pwd: [REDACTED]\nuser: u"
        )
        # Blank lines stay inside the block; a sibling key at the same indent ends it.
        self.assertEqual(
            redact_sensitive("db:\n  password: |\n    first\n\n    second\n  user: u"),
            "db:\n  password: [REDACTED]\n  user: u",
        )
        self.assertEqual(
            redact_sensitive("- password: |\n    sample\n\n  host: db\n- pwd: >\n    other\n  port: 5"),
            "- password: [REDACTED]\n\n  host: db\n- pwd: [REDACTED]\n  port: 5",
        )
        # An empty token value must not take the next key, with LF or CRLF line ends.
        for end in ("\n", "\r\n"):
            text = end.join(["- password: |", "    one", "  access_token:", "  pwd: >-", "    two", "  host: db"])
            expected = end.join(["- password: [REDACTED]", "  access_token:", "  pwd: [REDACTED]", "  host: db"])
            self.assertEqual(redact_sensitive(text), expected)
        # A block that ends the text leaves no lone "\r".
        self.assertEqual(redact_sensitive("pwd: >\r\n  sample"), "pwd: [REDACTED]")
        self.assertEqual(redact_sensitive("- password: |\r\n    a\r\n"), "- password: [REDACTED]\r\n")
        # Redacting twice gives the same text, so evidence redacted again for a Sheets row keeps
        # the fields after the secret.
        for sample in (
            '{"access_token":"fixture","error":"expired"}',
            '{"password": "pw", "error": "expired"}',
            "Host=db;Password=pw;Port=5 Authorization: Bearer abc postgres://u:p@db/x",
        ):
            once = redact_sensitive(sample)
            self.assertEqual(redact_sensitive(once), once)
            self.assertIn("expired" if "expired" in sample else "Port=5", once)
        jwt_part = "eyJ" + "a.b.c"  # split so the source holds no JWT-like literal
        self.assertEqual(redact_sensitive(f"x-{jwt_part}.d"), "x-[REDACTED].d")
        self.assertEqual(redact_sensitive(f"x{jwt_part}"), f"x{jwt_part}", "No word boundary before eyJ, as before")

    def test_redaction_is_linear_on_long_text(self):
        nested = "".join(f"{'  ' * depth}- password: |\n{'  ' * depth}    x\n" for depth in range(400))
        for text in ("eyJ-" * 250_000, "a-" * 500_000, "x://" + "u:" * 500_000, "a." * 500_000, nested * 20):
            started = time.perf_counter()
            redact_sensitive(text)
            self.assertLess(time.perf_counter() - started, 5.0)

    def test_tab_name_is_trimmed_to_sheets_limit(self):
        name = normalize_tab_name("API-X-01 " + "x" * 200)
        self.assertLessEqual(len(name), 100)
        self.assertTrue(name.startswith("API-X-01"))

    def test_dry_run_reports_all_configured_cases_without_writing_state(self):
        result = subprocess.run(
            [sys.executable, str(WORKFLOW), "sync", "--dry-run"],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=True,
        )
        payload = json.loads(result.stdout)
        cases = load_cases()
        self.assertEqual(payload["case_count"], len(cases))
        self.assertTrue(payload["dry_run"])

    def test_result_artifact_validator_accepts_unique_cases(self):
        path = Path("results.json")
        with patch.object(Path, "rglob", return_value=[path]), patch.object(Path, "read_text", return_value=json.dumps({"cases": [{"id": "API-1", "status": "Passed", "execution": "Auto"}]})):
            summary = validate_results(Path("artifacts"))
        self.assertEqual(summary["case_count"], 1)

    def test_result_artifact_validator_rejects_duplicate_cases(self):
        path = Path("results.json")
        payload = {"cases": [
            {"id": "API-1", "status": "Passed", "execution": "Auto"},
            {"id": "API-1", "status": "Failed", "execution": "Auto"},
        ]}
        with patch.object(Path, "rglob", return_value=[path]), patch.object(Path, "read_text", return_value=json.dumps(payload)):
            with self.assertRaises(ValueError):
                validate_results(Path("artifacts"))

    def test_result_artifact_validator_rejects_invalid_status(self):
        path = Path("results.json")
        payload = {"cases": [{"id": "API-1", "status": "Unknown", "execution": "Auto"}]}
        with patch.object(Path, "rglob", return_value=[path]), patch.object(Path, "read_text", return_value=json.dumps(payload)):
            with self.assertRaises(ValueError):
                validate_results(Path("artifacts"))

    def test_result_artifact_validator_reports_failed_cases(self):
        path = Path("results.json")
        payload = {"cases": [{"id": "API-1", "status": "Blocked", "execution": "Auto"}]}
        with patch.object(Path, "rglob", return_value=[path]), patch.object(Path, "read_text", return_value=json.dumps(payload)):
            self.assertEqual(validate_results(Path("artifacts"))["failed_cases"], ["API-1"])

    def test_artifact_gate_uses_normalized_status_and_requires_pass_for_mandatory_ids(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)
            for status in (" Failed ", "Skipped", "Deprecated"):
                with self.subTest(status=status):
                    (path / "results.json").write_text(json.dumps({"cases": [
                        {"id": " REQUIRED ", "status": status, "execution": " Auto "},
                        {"id": "OPTIONAL", "status": "Skipped", "execution": "Auto"},
                    ]}), encoding="utf-8")
                    summary = validate_results(path, {"REQUIRED"})
                    self.assertEqual(summary["failed_cases"], ["REQUIRED"])
                    self.assertEqual(summary["cases"][0]["status"], status.strip())

    def test_result_artifact_validator_rejects_missing_expected_case(self):
        path = Path("results.json")
        payload = {"cases": [{"id": "API-1", "status": "Passed", "execution": "Auto"}]}
        with patch.object(Path, "rglob", return_value=[path]), patch.object(Path, "read_text", return_value=json.dumps(payload)):
            with self.assertRaises(ValueError):
                validate_results(Path("artifacts"), {"API-1", "API-2"})

    def test_result_artifact_validator_requires_explicit_ids_with_catalogue(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            root = Path(tmpdir)
            catalogue = root / "cases.json"
            catalogue.write_text(json.dumps({"cases": [{"id": "E2E-1", "kind": "screen", "runner": "playwright"}]}), encoding="utf-8")
            artifact = root / "results.json"
            cases = [{"id": "E2E-1", "status": "Passed", "execution": "Auto"}]
            artifact.write_text(json.dumps({"cases": cases}), encoding="utf-8")
            with patch.object(sys, "argv", ["validate_results.py", tmpdir, "--expected-cases", str(catalogue), "--expected-id", "RUN-playwright"]):
                with patch("sys.stderr") as stderr, self.assertRaises(SystemExit):
                    validate_main()
                self.assertIn("missing testcase results: ['RUN-playwright']", "".join(call.args[0] for call in stderr.write.call_args_list))
                cases.append({"id": "RUN-playwright", "status": "Passed", "execution": "Auto"})
                artifact.write_text(json.dumps({"cases": cases}), encoding="utf-8")
                self.assertEqual(validate_main(), 0)

    def test_catalogue_artifact_validation_rejects_unexpected_passed_ids(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            root = Path(tmpdir)
            catalogue = root / "catalogue.json"
            catalogue.write_text(json.dumps({"cases": [{"id": "API-KNOWN", "kind": "api", "runner": "dotnet"}]}), encoding="utf-8")
            records = [{"id": cid, "status": "Passed", "execution": "Auto"} for cid in ("API-KNOWN", "API-STALE")]
            (root / "results.json").write_text(json.dumps({"cases": records}), encoding="utf-8")
            cli = ["validate_results.py", tmpdir]
            with patch.object(sys, "argv", [*cli, "--expected-cases", str(catalogue)]):
                with patch("sys.stderr") as stderr, self.assertRaises(SystemExit):
                    validate_main()
                self.assertIn("unexpected testcase results: ['API-STALE']", "".join(call.args[0] for call in stderr.write.call_args_list))
            with patch.object(sys, "argv", [*cli, "--expected-id", "API-KNOWN"]):
                self.assertEqual(validate_main(), 0)

    def test_emit_result_appends_cases_to_artifact(self):
        with tempfile.TemporaryDirectory() as tmp, patch("tcworkflow.registry.state.record_result"), patch.dict(
            "os.environ", {"AGRIVISION_RESULT_DIR": tmp}, clear=True
        ):
            for cid, status in (("A", "Failed"), ("B", "Passed"), ("A", "Passed")):
                emit_result(CaseResult(cid, status, "Auto", run_id="one"))
            self.assertEqual(validate_results(Path(tmp), {"A", "B"})["failed_cases"], [])
            emit_result(CaseResult("A", "Passed", "Auto", run_id="two"))
            payload = json.loads((Path(tmp) / "results.json").read_text())
            self.assertEqual(payload["run_id"], "two")
            self.assertEqual(validate_results(Path(tmp), {"A"})["case_count"], 1)

    def test_cli_replaces_previous_execution_and_keeps_results_within_run_all(self):
        def run_fixture(*_args):
            emit_result(CaseResult("A", "Passed", "Auto", run_id="subgroup1"))
            emit_result(CaseResult("B", "Passed", "Auto", run_id="subgroup2"))
            return True

        with tempfile.TemporaryDirectory() as tmp, patch("tcworkflow.registry.state.record_result"), patch.dict(
            "os.environ", {"AGRIVISION_RESULT_DIR": tmp}, clear=True
        ), patch.object(sys, "argv", ["workflow.py", "run-all"]), patch("workflow.sync"):
            path = Path(tmp) / "results.json"
            with patch("workflow.run_all", side_effect=run_fixture):
                main()
            self.assertEqual(validate_results(Path(tmp), {"A", "B"})["case_count"], 2)
            first = json.loads(path.read_text())
            with patch("workflow.run_all", side_effect=SystemExit(1)), self.assertRaises(SystemExit):
                main()
            second = json.loads(path.read_text())
            self.assertNotEqual(first["run_id"], second["run_id"])
            self.assertEqual(second["cases"], [])

    def test_execution_lock_blocks_active_writer_and_recovers_after_process_kill(self):
        from tcworkflow.registry.state import artifact_execution

        with tempfile.TemporaryDirectory() as tmp, patch.dict(
            "os.environ", {"AGRIVISION_RESULT_DIR": tmp, "AGRIVISION_EXECUTION_ID": "", "GITHUB_RUN_ID": ""}
        ):
            path = Path(tmp) / "results.json"
            script = (
                "from tcworkflow.registry.state import artifact_execution; import time\n"
                "with artifact_execution(): time.sleep(30)"
            )
            with subprocess.Popen([sys.executable, "-c", script], cwd=WORKFLOW.parent) as child:
                try:
                    deadline = time.monotonic() + 5
                    while not path.exists() and child.poll() is None and time.monotonic() < deadline:
                        time.sleep(0.01)
                    self.assertTrue(path.exists(), "Child must acquire its lock and initialize the artifact")
                    first_id = json.loads(path.read_text())["run_id"]
                    with self.assertRaisesRegex(RuntimeError, "state lock is held"), artifact_execution():
                        self.fail("A second writer must fail while the first process holds the lock")
                finally:
                    if child.poll() is None:
                        child.kill()
                    child.wait(timeout=5)
            self.assertTrue((Path(tmp) / "execution.lock").exists())
            with artifact_execution():
                self.assertNotEqual(json.loads(path.read_text())["run_id"], first_id)

    def test_ci_artifact_keeps_both_commands_and_resets_on_attempt_change(self):
        with tempfile.TemporaryDirectory() as tmp, patch("tcworkflow.registry.state.record_result"), patch.dict(
            "os.environ", {"AGRIVISION_RESULT_DIR": tmp, "GITHUB_RUN_ID": "42",
                           "GITHUB_RUN_ATTEMPT": "1", "GITHUB_SHA": "old", "GITHUB_JOB": "live-contract"}, clear=True
        ):
            for case_id in ("API-HEALTH-01", "API-PRED-GUEST-01"):
                with patch.object(sys, "argv", ["workflow.py", "run-case", case_id]), patch(
                    "workflow.run_case", side_effect=lambda cid, *_args: emit_result(CaseResult(cid, "Passed", "Auto")) or True
                ):
                    main()
            self.assertEqual(validate_results(Path(tmp), {"API-HEALTH-01", "API-PRED-GUEST-01"})["case_count"], 2)
            with patch.dict("os.environ", {"GITHUB_RUN_ATTEMPT": "2", "GITHUB_SHA": "new"}):
                emit_result(CaseResult("API-HEALTH-01", "Passed", "Auto"))
            payload = json.loads((Path(tmp) / "results.json").read_text())
            self.assertEqual((payload["run_id"], payload["run_attempt"], payload["commit_sha"]), ("42", "2", "new"))
            self.assertEqual([item["id"] for item in payload["cases"]], ["API-HEALTH-01"])

    def test_load_previous_cases_from_git_reads_head_when_dirty_and_parent_when_clean(self):
        with tempfile.TemporaryDirectory() as tmpdir, patch.dict("os.environ", {"GIT_CONFIG_COUNT": "0"}):
            repo = Path(tmpdir)
            cfg_file = repo / "tools" / "testcase-workflow" / "config" / "cases.json"
            cfg_file.parent.mkdir(parents=True, exist_ok=True)
            git = lambda *args: subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True, text=True,
                env={k: v for k, v in os.environ.items() if not k.startswith("GIT_CONFIG_")})
            git("init", "--initial-branch=main")
            git("config", "user.name", "Test")
            git("config", "user.email", "test@example.invalid")
            git("config", "commit.gpgsign", "false")

            v1 = {"cases": [{"id": "API-V1", "kind": "api", "tab": "API-V1", "expected": "v1"}]}
            cfg_file.write_text(json.dumps(v1), encoding="utf-8")
            git("add", ".")
            git("commit", "-m", "v1")
            before_push = git("rev-parse", "HEAD").stdout.strip()

            v2 = {"cases": [{"id": "API-V2", "kind": "api", "tab": "API-V2", "expected": "v2"}]}
            cfg_file.write_text(json.dumps(v2), encoding="utf-8")
            git("add", ".")
            git("commit", "-m", "v2")

            with patch("tcworkflow.registry.state.ROOT", repo):
                clean_prev = load_previous_cases_from_git()
                self.assertEqual(list(clean_prev.keys()), ["API-V1"])

                cfg_file.write_text(json.dumps({"cases": [{"id": "API-V3", "kind": "api", "tab": "API-V3", "expected": "v3"}]}), encoding="utf-8")
                dirty_prev = load_previous_cases_from_git()
                self.assertEqual(list(dirty_prev.keys()), ["API-V2"])

            git("restore", str(cfg_file.relative_to(repo)))
            (repo / "notes.txt").write_text("Unrelated change in the same push", encoding="utf-8")
            git("add", "notes.txt")
            git("commit", "-m", "update notes")

            with patch("tcworkflow.registry.state.ROOT", repo), patch.dict("os.environ", {"AGRIVISION_CASES_BEFORE_SHA": before_push}):
                previous = load_previous_cases_from_git()
                self.assertEqual(deprecated_case_ids(previous, v2["cases"]), ["API-V1"])
            with patch("tcworkflow.registry.state.ROOT", repo), patch.dict("os.environ", {"AGRIVISION_CASES_BEFORE_SHA": "0" * 40}):
                self.assertEqual(load_previous_cases_from_git(), {})
            with patch("tcworkflow.registry.state.ROOT", repo), patch.dict("os.environ", {"AGRIVISION_CASES_BEFORE_SHA": "1" * 40}):
                with self.assertRaisesRegex(RuntimeError, "previous push commit"):
                    load_previous_cases_from_git()
