import json
import os
import subprocess
import sys
import tempfile
import time
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from tcworkflow.sheets import run_history as history
from tcworkflow.sheets.run_history import HEADER, NO_SUMMARY, RUN_HISTORY_TAB, RunEvent, run_history
from tests.helpers import WORKFLOW_DIR
from tests.helpers.fake_sheets import InMemorySheetsClient

SHEETS = {"api": {"id": "api-book"}, "screen": {"id": "screen-book"}}
SHA = "a" * 40


class HistoryBooks(InMemorySheetsClient):
    def __init__(self, tabs=(RUN_HISTORY_TAB,), header=HEADER):
        self.get_log = []
        self.books = {book["id"]: {tab: [list(header)] for tab in tabs} for book in SHEETS.values()}
        self.metadata = {
            book["id"]: [{"sheetId": index, "title": tab} for index, tab in enumerate(tabs)]
            for book in SHEETS.values()
        }
        self.row_formats = {(book["id"], tab, 1): "header" for book in SHEETS.values() for tab in tabs}

    def row_format(self, workbook, row_number):
        return self.row_formats.get((SHEETS[workbook]["id"], RUN_HISTORY_TAB, row_number))

    def rows(self, workbook):
        return self.books[SHEETS[workbook]["id"]][RUN_HISTORY_TAB][1:]


def event(**overrides):
    values = {
        "run_id": "101", "run_attempt": "1", "head_sha": SHA, "conclusion": "success",
        "event": "pull_request", "head_branch": "AGRI-145-bug-reporting", "pr_number": "95",
        "started_at": "2026-12-08T05:00:00Z",
    }
    return RunEvent(**{**values, **overrides})


def write_artifact(root, name, cases, *, run_id="101", attempt="1", rel="results.json"):
    path = root / name / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = {"run_id": run_id, "run_attempt": attempt, "cases": [{"id": i, "status": s, "execution": "Auto"} for i, s in cases]}
    path.write_text(json.dumps(payload), encoding="utf-8")


def write_summary(root, missing=(), expected=None, errors=(), failed=(), run_id="101", attempt="1", exact=None):
    path = root / history.SUMMARY_ARTIFACT / history.SUMMARY_FILE
    path.parent.mkdir(parents=True, exist_ok=True)
    expected = expected or {"API-1": "api", "API-2": "api", "WEB-1": "screen", "E2E-1": "screen"}
    path.write_text(json.dumps({
        "run_id": run_id, "run_attempt": attempt, "expected": expected,
        "missing": list(missing), "failed": list(failed), "errors": list(errors),
        **({} if exact is None else {"exact_ids": exact}),
    }), encoding="utf-8")


def zip_payload(root, name, artifact_id, payload, filename="results.json"):
    (root / name).mkdir(exist_ok=True)
    with zipfile.ZipFile(root / name / f"{artifact_id}.zip", "w") as bundle:
        bundle.writestr(filename, json.dumps(payload))


def write_tsv(path, rows):
    path.write_text("".join("\t".join(row) + "\n" for row in rows), encoding="utf-8")
    return str(path)


def passing_run(root, run_id="101", attempt="1"):
    run = {"run_id": run_id, "attempt": attempt}
    write_artifact(root, "testcase-backend-results", [("API-1", "Passed"), ("RUN-api", "Passed")], **run)
    write_artifact(root, "testcase-live-contract-results", [("API-2", "Passed")], **run)
    write_artifact(root, "testcase-frontend-results", [("WEB-1", "Passed")], **run)
    write_artifact(root, "testcase-playwright-results", [("E2E-1", "Passed")], rel="test-results/playwright/results.json", **run)
    write_summary(root, **run)


class RunHistoryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.books = HistoryBooks()
        env = patch.dict(os.environ, {"AGRIVISION_WRITE_SHEETS": "true"})
        env.start()
        self.addCleanup(env.stop)
        sheets = patch.object(history, "load_sheets", return_value=SHEETS)
        sheets.start()
        self.addCleanup(sheets.stop)

    def write(self, run=None):
        return run_history(self.root, run or event(), write=True, client=self.books.make_client())

    def test_passing_run_appends_one_raw_row_per_workbook(self):
        passing_run(self.root)
        report = self.write()
        self.assertEqual(report, ["api: run 101 attempt 1 appended", "screen: run 101 attempt 1 appended"])
        self.assertEqual(self.books.rows("api"), [[
            "2026-12-08T05:00:00Z", "PR #95", SHA, "101", "1", "success", 3, 0, 0, "", "", "",
        ]])
        self.assertEqual(self.books.rows("screen")[0][6:12], [2, 0, 0, "", "", ""])
        self.assertEqual({entry[3] for entry in self.books.append_log}, {"RAW"})

    def test_appended_rows_do_not_keep_the_header_format(self):
        # INSERT_ROWS copies the format of the row above, so the first row looked like the header.
        passing_run(self.root)
        self.write()
        for workbook in ("api", "screen"):
            self.assertIsNone(self.books.row_format(workbook, 2))
        passing_run(self.root, run_id="102")
        self.write(event(run_id="102"))
        self.assertEqual([row[3] for row in self.books.rows("api")], ["101", "102"])
        self.assertEqual([self.books.row_format("api", 2), self.books.row_format("api", 3)], [None, None])
        self.assertEqual(self.books.row_format("api", 1), "header")

    def test_failed_run_lists_failed_and_missing_ids_per_workbook(self):
        write_artifact(self.root, "testcase-backend-results", [("API-1", "Failed"), ("RUN-api", "Failed")])
        write_artifact(self.root, "testcase-frontend-results", [("WEB-1", "Passed")])
        write_artifact(self.root, "testcase-playwright-results", [("E2E-1", "Blocked")])
        expected = {"API-1": "api", "API-2": "api", "RUN-api": "api", "WEB-1": "screen", "E2E-1": "screen", "RUN-x": ""}
        write_summary(self.root, missing=["API-2", "RUN-x"], expected=expected, errors=["missing testcase results: ['API-2']"])
        self.write(event(conclusion="failure", event="push", head_branch="main", pr_number=""))
        api, screen = self.books.rows("api")[0], self.books.rows("screen")[0]
        self.assertEqual(api[1], "main")
        # A missing ID without a workbook shows in both Missing IDs cells, so neither looks complete.
        self.assertEqual(api[5:11], ["failure", 0, 2, 0, "API-1, RUN-api", "API-2; unknown workbook: RUN-x"])
        self.assertEqual(screen[6:11], [1, 0, 1, "E2E-1", "unknown workbook: RUN-x"])
        self.assertIn("missing artifact testcase-live-contract-results", api[11])
        self.assertNotIn("testcase-live-contract-results", screen[11])
        for row in (api, screen):
            self.assertIn("validation: missing testcase results", row[11])

    def test_summary_with_a_workbook_outside_the_allowlist_is_not_used(self):
        passing_run(self.root)
        write_summary(self.root, expected={"API-1": "api", "API-2": "qa"})
        rows = history.build_rows(self.root, event())
        for row in rows.values():
            self.assertEqual(row[10], NO_SUMMARY)
            self.assertIn("result-summary.json: skipped (invalid structure)", row[11])

    def test_bad_artifacts_are_skipped_with_a_reason(self):
        write_artifact(self.root, "testcase-backend-results", [("API-1", "Passed")], run_id="999")
        (self.root / "testcase-live-contract-results").mkdir()
        (self.root / "testcase-live-contract-results/results.json").write_text("{broken", encoding="utf-8")
        write_artifact(self.root, "testcase-frontend-results", [("WEB-1", "Passed")] * 50)
        write_artifact(self.root, "testcase-playwright-results", [("E2E-1", "Maybe")])
        write_summary(self.root)
        with patch.object(history, "MAX_FILE_BYTES", 600):
            self.write()
        api, screen = self.books.rows("api")[0], self.books.rows("screen")[0]
        self.assertEqual(api[6:9] + screen[6:9], [0, 0, 0, 0, 0, 0])
        self.assertIn("run 999 attempt 1 does not match this run", api[11])
        self.assertIn("results.json: unreadable JSON (JSONDecodeError)", api[11])
        self.assertIn("testcase-frontend-results/results.json: skipped (link or over 600 bytes)", screen[11])
        self.assertIn("testcase-playwright-results/results.json: skipped invalid cases[1]", screen[11])

    def test_missing_summary_never_infers_missing_ids_or_passed(self):
        write_artifact(self.root, "testcase-backend-results", [("API-1", "Passed")])
        self.write(event(conclusion="failure"))
        for workbook in ("api", "screen"):
            row = self.books.rows(workbook)[0]
            self.assertEqual(row[10], NO_SUMMARY)
            self.assertIn("missing artifact testcase-result-summary", row[11])
        self.assertIn("missing artifact testcase-frontend-results", self.books.rows("screen")[0][11])
        self.assertEqual(self.books.rows("screen")[0][6:9], [0, 0, 0])

    def test_rerun_of_a_key_is_skipped_and_a_new_attempt_appends_without_old_results(self):
        passing_run(self.root)
        self.write()
        self.assertEqual(self.write(), [
            "api: run 101 attempt 1 already recorded; skipped", "screen: run 101 attempt 1 already recorded; skipped",
        ])
        self.write(event(run_attempt="2"))
        rows = self.books.rows("api")
        self.assertEqual([row[4] for row in rows], ["1", "2"])
        self.assertEqual(rows[1][6:11], [0, 0, 0, "", NO_SUMMARY])
        self.assertIn("testcase-backend-results/results.json: not counted (results from attempt 1)", rows[1][11])
        self.assertIn("result-summary.json: not counted (results from attempt 1)", rows[1][11])

    def test_existing_duplicate_key_is_reported_without_appending(self):
        passing_run(self.root)
        book = self.books.books["api-book"][RUN_HISTORY_TAB]
        book += [["", "", "", "101", "1"], ["", "", "", "101", "1"]]
        report = self.write()
        self.assertEqual(report[0], "api: run 101 attempt 1 already recorded; skipped; WARNING: 2 rows share this key")
        self.assertEqual(len(book), 3)

    def test_wrong_json_types_and_skipped_required_ids_are_reported(self):
        write_artifact(self.root, "testcase-backend-results", [("API-1", ["Passed"])])
        write_artifact(self.root, "testcase-frontend-results", [("WEB-1", "Skipped")])
        write_summary(self.root, failed=["WEB-1"], missing=["API-1", "API-2"])
        self.write(event(conclusion="failure"))
        api, screen = self.books.rows("api")[0], self.books.rows("screen")[0]
        self.assertIn("testcase-backend-results/results.json: skipped invalid cases[1]", api[11])
        self.assertEqual(api[6:11], [0, 0, 0, "", "API-1, API-2"])
        self.assertEqual(screen[6:10], [0, 0, 0, "WEB-1"])
        write_summary(self.root, run_id="999")
        self.assertEqual(history.build_rows(self.root, event())["api"][10], NO_SUMMARY)
        (self.root / history.SUMMARY_ARTIFACT / history.SUMMARY_FILE).write_text('{"run_id": "101", "run_attempt": "1", "expected": []}')
        self.assertIn("skipped (invalid structure)", history.build_rows(self.root, event())["api"][11])

    def test_interleaved_keys_keep_every_row(self):
        passing_run(self.root)
        self.write()
        other = self.root / "other"
        passing_run(other, run_id="202")
        run_history(other, event(run_id="202"), write=True, client=self.books.make_client())
        self.write()
        self.assertEqual([row[3] for row in self.books.rows("screen")], ["101", "202"])

    def test_runs_whose_jobs_did_not_finish_are_skipped_without_reading_or_writing(self):
        # A run that waits for approval keeps its run ID and attempt once approved, so a row
        # written now would make the writer skip the real results later.
        passing_run(self.root)
        for conclusion in ("cancelled", "action_required", "skipped", "stale", "startup_failure", "neutral"):
            with self.subTest(conclusion):
                report = self.write(event(conclusion=conclusion))
                self.assertEqual(report, [f"Skipped {conclusion} run 101 attempt 1; nothing written."])
                self.assertEqual(self.books.get_log, [])
                self.assertEqual(self.books.rows("api"), [])
        self.write(event(conclusion="timed_out"))
        self.assertEqual([row[5] for row in self.books.rows("api")], ["timed_out"])

    def test_formula_like_text_is_written_verbatim(self):
        formula = '=HYPERLINK("https://example.invalid","x")'
        write_artifact(self.root, "testcase-backend-results", [(formula, "Failed")])
        write_summary(self.root)
        self.write(event(head_branch="=1+1", pr_number=""))
        row = self.books.rows("api")[0]
        self.assertEqual((row[1], row[9]), ("PR (=1+1)", formula))
        self.assertEqual({entry[3] for entry in self.books.append_log}, {"RAW"})

    def test_missing_tab_or_header_and_disabled_writes_fail_before_append(self):
        passing_run(self.root)
        for books, pattern in (
            (HistoryBooks(tabs=("Report",)), "has no 'Run History' tab"),
            (HistoryBooks(header=["Run ID"]), "header must be"),
        ):
            with self.subTest(pattern), self.assertRaisesRegex(RuntimeError, pattern):
                run_history(self.root, event(), write=True, client=books.make_client())
            self.assertFalse(getattr(books, "append_log", []))
        with patch.dict(os.environ, {"AGRIVISION_WRITE_SHEETS": ""}), self.assertRaisesRegex(RuntimeError, "write blocked"):
            self.write()
        self.assertFalse(getattr(self.books, "append_log", []))

    def test_zipped_artifacts_are_read_without_extraction_and_bad_zips_are_reported(self):
        source = self.root / "source"
        passing_run(source)
        artifacts = self.root / "zips"
        artifacts.mkdir()
        for folder in source.iterdir():
            with zipfile.ZipFile(artifacts / f"{folder.name}.zip", "w", zipfile.ZIP_DEFLATED) as bundle:
                for path in folder.rglob("*"):
                    if path.is_file():
                        bundle.write(path, path.relative_to(folder).as_posix())
        with zipfile.ZipFile(artifacts / "testcase-live-contract-results.zip", "a") as bundle:
            bundle.writestr("../../escape/notes.txt", "ignored")
        (artifacts / "testcase-frontend-results.zip").write_bytes(b"not a zip")
        with zipfile.ZipFile(artifacts / "testcase-playwright-results.zip", "w", zipfile.ZIP_DEFLATED) as bundle:
            bundle.writestr("results.json", " " * 5000)
        with patch.object(history, "MAX_FILE_BYTES", 4000):
            rows = history.build_rows(artifacts, event())
        self.assertEqual(rows["api"][6:12], [3, 0, 0, "", "", ""])
        self.assertIn("testcase-frontend-results: unreadable artifact (BadZipFile)", rows["screen"][11])
        self.assertIn("testcase-playwright-results/results.json: skipped (link or over 4000 bytes)", rows["screen"][11])
        self.assertEqual(rows["screen"][6:9], [0, 0, 0])
        self.assertFalse((self.root / "escape").exists())
        self.assertEqual(sorted(path.name for path in artifacts.iterdir()), sorted(f"{f.name}.zip" for f in source.iterdir()))

    def test_odd_attempts_compression_and_empty_expected_summary_are_reported(self):
        write_artifact(self.root, "testcase-backend-results", [("API-1", "Passed")], attempt="١")
        with zipfile.ZipFile(self.root / "testcase-frontend-results.zip", "w", zipfile.ZIP_BZIP2) as bundle:
            bundle.writestr("results.json", json.dumps({"run_id": "101", "run_attempt": "1", "cases": []}))
        path = self.root / history.SUMMARY_ARTIFACT / history.SUMMARY_FILE
        path.parent.mkdir(parents=True)
        path.write_text(json.dumps({
            "run_id": "101", "run_attempt": "1", "expected": {}, "missing": [], "failed": [],
            "errors": ["no case JSON files found under cases"],
        }), encoding="utf-8")
        rows = history.build_rows(self.root, event())
        self.assertIn("does not match this run", rows["api"][11])
        self.assertIn("testcase-frontend-results/results.json: skipped (link or over", rows["screen"][11])
        self.assertIn("validation: no case JSON files found under cases", rows["api"][11])
        self.assertEqual(rows["api"][10], NO_SUMMARY)

    def test_artifacts_of_several_attempts_and_partly_invalid_files(self):
        def zipped(name, artifact_id, attempt, cases, filename="results.json"):
            folder = self.root / name
            folder.mkdir(exist_ok=True)
            if filename == "results.json":
                payload = {"run_id": "101", "run_attempt": attempt, "cases": [{"id": i, "status": s, "execution": "Auto"} for i, s in cases]}
            else:
                payload = {"run_id": "101", "run_attempt": attempt, "expected": {"API-1": "api", "API-2": "api"},
                           "missing": cases, "failed": [], "errors": []}
            with zipfile.ZipFile(folder / f"{artifact_id}.zip", "w") as bundle:
                bundle.writestr(filename, json.dumps(payload))

        zipped("testcase-backend-results", "7", "1", [("API-1", "Failed")])
        zipped("testcase-backend-results", "9", "2", [("API-1", "Passed"), ("API-2", ["Passed"])])
        zipped(history.SUMMARY_ARTIFACT, "8", "1", ["API-1"], history.SUMMARY_FILE)
        zipped(history.SUMMARY_ARTIFACT, "10", "2", ["API-2"], history.SUMMARY_FILE)
        row = history.build_rows(self.root, event(run_attempt="2"))["api"]
        self.assertEqual(row[6:11], [1, 0, 0, "", "API-2"])
        self.assertIn("testcase-backend-results/7/results.json: not counted (results from attempt 1)", row[11])
        self.assertIn("testcase-backend-results/9/results.json: skipped invalid cases[2]", row[11])
        first = history.build_rows(self.root, event(run_attempt="1"))["api"]
        # Missing IDs are the expected IDs without a result here, not the summary's own list.
        self.assertEqual(first[6:11], [0, 1, 0, "API-1", "API-2"])

    def test_results_of_jobs_kept_from_an_earlier_attempt_count_after_a_partial_rerun(self):
        # Times of run 46883140829: attempt 2 re-ran only backend-tests. GitHub lists the other jobs
        # under attempt 2 with their attempt 1 times, and the gate passed with their attempt 1 results.
        def results(attempt, *cases):
            return {"run_id": "101", "run_attempt": attempt, "cases": [{"id": i, "status": "Passed", "execution": "Auto"} for i in cases]}

        zip_payload(self.root, "testcase-backend-results", "900", {**results("1"), "cases": [{"id": "API-1", "status": "Failed", "execution": "Auto"}]})
        zip_payload(self.root, "testcase-backend-results", "901", results("2", "API-1", "RUN-api"))
        zip_payload(self.root, "testcase-live-contract-results", "902", results("1", "API-2"))
        zip_payload(self.root, "testcase-frontend-results", "903", results("1", "WEB-1"))
        zip_payload(self.root, "testcase-playwright-results", "904", results("1", "E2E-1"))
        zip_payload(self.root, history.SUMMARY_ARTIFACT, "905", {
            "run_id": "101", "run_attempt": "1", "expected": {"API-1": "api", "API-2": "api", "WEB-1": "screen", "E2E-1": "screen"},
            "missing": [], "failed": [], "errors": [],
        }, history.SUMMARY_FILE)
        jobs = write_tsv(self.root / "jobs.tsv", [
            ["backend-tests", "2026-12-02T12:47:56Z", "2026-12-02T12:48:15Z"],
            ["frontend-tests", "2026-12-02T12:38:58Z", "2026-12-02T12:39:32Z"],
            ["live-contract", "2026-12-02T12:38:58Z", "2026-12-02T12:42:32Z"],
            ["playwright-contract", "2026-12-02T12:38:57Z", "2026-12-02T12:41:28Z"],
            ["test-result-summary", "2026-12-02T12:38:40Z", "2026-12-02T12:44:00Z"],
            ["workflow-smoke", "2026-12-02T12:38:36Z", "2026-12-02T12:38:54Z"],
        ])
        listed = [
            ["testcase-backend-results", "900", "10", "2026-12-02T12:42:49Z", "earlier"],
            ["testcase-backend-results", "901", "10", "2026-12-02T12:48:11Z", "this"],
            ["testcase-live-contract-results", "902", "10", "2026-12-02T12:42:27Z", "earlier"],
            ["testcase-frontend-results", "903", "10", "2026-12-02T12:39:28Z", "earlier"],
            ["testcase-playwright-results", "904", "10", "2026-12-02T12:41:23Z", "earlier"],
            ["testcase-result-summary", "905", "10", "2026-12-02T12:43:59Z", "earlier"],
        ]
        artifacts = write_tsv(self.root / "artifacts.tsv", listed)
        rerun = event(run_attempt="2", started_at="2026-12-02T12:47:50Z")
        env = {"AGRIVISION_RUN_JOBS_FILE": jobs, "AGRIVISION_RUN_ARTIFACTS_FILE": artifacts}
        with patch.dict(os.environ, env):
            self.write(rerun)
        api, screen = self.books.rows("api")[0], self.books.rows("screen")[0]
        self.assertEqual(api[6:11], [3, 0, 0, "", ""])
        self.assertEqual(screen[6:11], [2, 0, 0, "", ""])
        self.assertIn("testcase-frontend-results/903/results.json: counted from attempt 1 (job not re-run)", screen[11])
        self.assertIn("testcase-backend-results/900/results.json: not counted (results from attempt 1)", api[11])
        # An artifact counts only if a kept job uploaded it while it ran, and only under its own name.
        self.assertEqual(history.kept_artifacts(rerun, jobs, artifacts), {
            ("testcase-live-contract-results", "902"), ("testcase-frontend-results", "903"),
            ("testcase-playwright-results", "904"), (history.SUMMARY_ARTIFACT, "905"),
        })
        for changed in (
            ["testcase-frontend-results", "903", "10", "2026-12-02T12:30:00Z", "earlier"],  # before the job started
            ["testcase-playwright-results", "903", "10", "2026-12-02T12:39:28Z", "earlier"],  # listed under another name
            [history.SUMMARY_ARTIFACT, "905", "10", "2026-12-02T12:44:01Z", "earlier"],  # after the job finished
            ["testcase-frontend-results", "903", "10", "not-a-time", "earlier"],
        ):
            edited = [changed if entry[1] == changed[1] else entry for entry in listed]
            kept = history.kept_artifacts(rerun, jobs, write_tsv(self.root / "edited.tsv", edited))
            with self.subTest(changed):
                original = next(entry for entry in listed if entry[1] == changed[1])
                self.assertNotIn((original[0], original[1]), kept)
        # Without job metadata, or with jobs that all ran in this attempt, nothing earlier counts.
        self.assertEqual(history.kept_artifacts(rerun, "", artifacts), set())
        self.assertEqual(history.kept_artifacts(event(run_attempt="2", started_at="2026-12-02T12:38:00Z"), jobs, artifacts), set())

    def test_file_limit_applies_per_zip_and_duplicates_keep_the_worse_status(self):
        folder = self.root / "testcase-backend-results"
        folder.mkdir()
        with zipfile.ZipFile(folder / "7.zip", "w") as bundle:
            for index in range(history.MAX_RESULT_FILES + 1):
                bundle.writestr(f"g{index}/results.json", json.dumps({"run_id": "101", "run_attempt": "1", "cases": []}))
        with zipfile.ZipFile(folder / "9.zip", "w") as bundle:
            bundle.writestr("results.json", json.dumps({"run_id": "101", "run_attempt": "2", "cases": [
                {"id": "API-1", "status": "Failed", "execution": "Auto"}, {"id": " API-1", "status": "Passed ", "execution": "Auto"}, {"id": "API-2", "status": "Passed", "execution": ""}, {"id": "WEB-1", "status": "Failed", "execution": "Auto"},
            ]}))
        write_summary(self.root, attempt="2")
        rows = history.build_rows(self.root, event(run_attempt="2"))
        row = rows["api"]
        self.assertEqual(row[6:11], [0, 1, 0, "API-1", "API-2"])
        self.assertEqual(rows["screen"][6:11], [0, 1, 0, "WEB-1", "E2E-1"])
        self.assertIn("testcase-backend-results/7: skipped (11 results.json files)", row[11])
        self.assertIn("duplicate result API-1 (worse status kept)", row[11])
        self.assertIn("results for IDs of the other workbook, counted there: WEB-1", row[11])

    def test_cells_are_redacted_and_notes_are_capped(self):
        passing_run(self.root)
        write_artifact(self.root, "testcase-backend-results", [("", "Passed")] * 50, rel="extra/results.json")
        fake_jwt = ".".join(["eyJ" + "fake-header", "eyJ" + "fake-body", "fake-signature"])  # built at runtime, not a secret
        secrets = ["secret-token", fake_jwt, "pa55word", "hunter2"]
        write_summary(self.root, errors=[
            f"Authorization: Bearer {secrets[0]} {secrets[1]} postgres://user:{secrets[2]}@db/x Password={secrets[3]}; \ud800"
            + "x" * 1000,
        ])
        rows = history.build_rows(self.root, event())
        self.assertIn("validation: Authorization: Bearer [REDACTED]", rows["screen"][11])
        # The 300 character cut falls just before "@": redaction must run on the full text first.
        url = "postgres://user:cut-secret"
        write_summary(self.root, errors=["x" * (300 - len(url)) + url + "@db/x"])
        cut = history.build_rows(self.root, event())["screen"]
        self.assertIn("postgres://user:[REDACTED]", cut[11])
        rows = {**rows, "cut": cut}
        secrets.append("cut-secret")
        for row in rows.values():
            text = json.dumps(row, ensure_ascii=False)
            text.encode("utf-8")  # lone surrogates are replaced, so the cell can be sent
            for secret in secrets:
                self.assertNotIn(secret, text)
            self.assertLessEqual(len(row[11]), history.MAX_NOTES_CHARS)
        self.assertEqual(len(rows["api"][11]), history.MAX_NOTES_CHARS)

    def test_long_artifact_text_is_clipped_quickly(self):
        # Runs such as "a-a-a-..." and "eyJ-eyJ-..." once made the URL and JWT patterns scan in
        # quadratic time. The whole text is still redacted, so a secret far past the cut stays hidden.
        long_text = "postgres://user:early-secret@db " + "a-" * 500_000 + "eyJ-" * 250_000 + "x://u:late-secret@db"
        started = time.perf_counter()
        cell = history._clip(long_text, history.MAX_NOTES_CHARS)
        self.assertLess(time.perf_counter() - started, 5.0)
        self.assertNotIn("early-secret", cell)
        self.assertNotIn("late-secret", history.redact_sensitive(long_text))
        self.assertEqual(len(cell), history.MAX_NOTES_CHARS)

    def test_ids_outside_an_exact_summary_are_not_counted(self):
        passing_run(self.root)
        write_artifact(self.root, "testcase-backend-results", [("API-EXTRA", "Passed")], rel="extra/results.json")
        expected = {"API-1": "api", "RUN-api": "api", "API-2": "api", "WEB-1": "screen", "E2E-1": "screen"}
        write_summary(self.root, expected=expected, exact=True)
        api = history.build_rows(self.root, event())["api"]
        self.assertEqual(api[6:11], [3, 0, 0, "", ""])
        self.assertIn("not counted, IDs the validator does not expect: API-EXTRA", api[11])
        # Without --expected-cases the validator accepts extra IDs, so they still count.
        write_summary(self.root, expected=expected)
        self.assertEqual(history.build_rows(self.root, event())["api"][6], 4)

    def test_header_contract_matches_the_documented_tab(self):
        self.assertEqual(HEADER, [
            "Time (UTC)", "Source", "SHA", "Run ID", "Attempt", "Conclusion",
            "Passed", "Failed", "Blocked", "Failed IDs", "Missing IDs", "Notes",
        ])

    def test_event_fields_are_validated(self):
        for field, value in (
            ("run_id", "12a"), ("run_attempt", "0"), ("run_attempt", "١"), ("head_sha", "abc"),
            ("pr_number", "x"), ("conclusion", ""),
        ):
            with self.subTest(field), self.assertRaises(ValueError):
                event(**{field: value})

    def test_cli_prints_rows_from_environment_without_sheets_access(self):
        passing_run(self.root)
        env = {
            **os.environ, "AGRIVISION_RUN_RUN_ID": "101", "AGRIVISION_RUN_RUN_ATTEMPT": "1",
            "AGRIVISION_RUN_HEAD_SHA": SHA, "AGRIVISION_RUN_CONCLUSION": "success", "AGRIVISION_RUN_EVENT": "push",
            "AGRIVISION_RUN_HEAD_BRANCH": "main", "GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE": "",
            "GOOGLE_APPLICATION_CREDENTIALS": "", "GOOGLE_SHEETS_ACCESS_TOKEN": "",
        }
        result = subprocess.run(
            [sys.executable, str(WORKFLOW_DIR / "workflow.py"), "run-history", str(self.root)],
            capture_output=True, text=True, env=env, cwd=WORKFLOW_DIR,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        lines = [json.loads(line) for line in result.stdout.splitlines()]
        self.assertEqual([line["workbook"] for line in lines], ["api", "screen"])
        self.assertEqual(lines[0]["row"][1:7], ["main", SHA, "101", "1", "success", 3])
        result = subprocess.run(
            [sys.executable, str(WORKFLOW_DIR / "workflow.py"), "run-history", str(self.root)],
            capture_output=True, text=True, env={**env, "AGRIVISION_RUN_HEAD_SHA": "bad"}, cwd=WORKFLOW_DIR,
        )
        self.assertEqual(result.returncode, 2)
        self.assertIn("head SHA", result.stderr)


if __name__ == "__main__":
    unittest.main()
