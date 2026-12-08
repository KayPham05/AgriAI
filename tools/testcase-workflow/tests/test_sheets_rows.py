from tests.helpers.fake_sheets import RowClientFixture, parse_a1
from tests.helpers.fixtures import ApiSheetsHarness
import json
import tempfile
import unittest
from pathlib import Path
from urllib.parse import unquote

from tcworkflow.registry import loader as registry_loader
from tcworkflow.registry.loader import CONFIG
from tcworkflow.sheets.rows import build_sheet_row, column_number, upsert_row, validate_detail_schema

# Bug ID is typed by hand in the first column after each workbook's mapped range.
BUG_ID_COLUMNS = {"api": "N", "screen": "L"}


class SheetsRowsTests(unittest.TestCase):
    def test_detail_schema_requires_each_mapped_header_in_its_column(self):
        from unittest.mock import Mock

        layouts = {
            "api_table": [
                ["ID", "Item", "Testcase Name", "Precondition Test Case", "Test data", "Request",
                 "", "Expected Response", "", "Expected Database", "Result", "Excution", "Note"],
                ["", "", "", "", "", "params", "body", "Status code", "Body"],
            ],
            "screen_table": [
                ["No.", "Main Category", "Sub Category", "Type", "Pre-Conditions", "Test Descriptions",
                 "Steps", "Expected Result", "Testing result", "", "Remarks"],
                ["", "", "", "", "", "", "", "", "Chrome", "Excution"],
            ],
        }
        for mode, headers in layouts.items():
            with self.subTest(mode=mode):
                client = Mock()
                client.values.return_value = headers
                validate_detail_schema(client, "sheet", "Case", mode)
                client.values.return_value = [row[:3] + ["Reviewer notes"] + row[3:] for row in headers]
                with self.assertRaisesRegex(RuntimeError, "schema drift at D"):
                    validate_detail_schema(client, "sheet", "Case", mode)

                preloaded = [[] for _ in range(12)] + headers
                unused_client = Mock()
                validate_detail_schema(unused_client, "sheet", "Case", mode, rows=preloaded)
                unused_client.values.assert_not_called()
                drifted = [[] for _ in range(12)] + [
                    row[:3] + ["Reviewer notes"] + row[3:] for row in headers
                ]
                with self.assertRaisesRegex(RuntimeError, "schema drift at D"):
                    validate_detail_schema(unused_client, "sheet", "Case", mode, rows=drifted)
                unused_client.values.assert_not_called()

    def test_new_cases_skip_note_and_formula_rows_without_ids(self):
        rows = [["ID", "Evidence"], ["", "Reviewer draft"], ["", '=IF(TRUE,"","Reviewer note")'], []]
        for mode in ("api_table", "screen_table"):
            with self.subTest(mode=mode):
                original = [list(row) for row in rows]
                writes = []
                upsert_row(None, "sheet", "Case", {"id": "NEW", "detail_tab": "Case"},
                           {"id": "A", "evidence": "B"}, detail_mode=mode, data_start_row=2,
                           pending_updates=writes, tab_values_cache={("sheet", "Case"): original})
                self.assertEqual(writes[0][1], "A4:B4")
                self.assertEqual(original[:3], rows[:3])

    def test_upsert_is_idempotent_by_stable_case_id(self):
        class FakeClient(RowClientFixture):
            def values(self, *_args, **_kwargs):
                self.values_calls += 1
                return [["ID"], ["API-X-01"]]
        client = FakeClient()
        case = {"id": "API-X-01", "detail_tab": "API-X-01 GET /api/x", "kind": "api", "expected_result": "ok"}
        result = upsert_row(client, "sheet", case["detail_tab"], case, {"id": "A", "detail_tab": "B", "expected_result": "C"})
        self.assertEqual(result["action"], "update")
        self.assertEqual(len(client.writes), 1)

    def test_upsert_preserves_manual_business_columns(self):
        class FakeClient(RowClientFixture):
            def __init__(self):
                super().__init__()
                self.calls = 0
            def values(self, *_args, **_kwargs):
                self.calls += 1
                return [["ID"], ["API-X-01"]] if self.calls == 1 else [["API-X-01", "001", "=Reviewer!A1", "Not run", "QA note"]]
            def append(self, *_args):
                raise AssertionError("append should not be called")
        client = FakeClient()
        case = {"id": "API-X-01", "detail_tab": "API-X-01", "kind": "api", "expected_result": "new expected"}
        mapping = {"id": "A", "item": "B", "test_name": "C", "status": "D", "evidence": "E"}
        upsert_row(client, "sheet", "tab", case, mapping, {"status": "Passed", "evidence": "run-1"})
        merged = client.updated[3][0]
        self.assertEqual(merged[1:3], [None, None])
        self.assertEqual(merged[3:], ["Passed", "run-1"])

    def test_sheet_row_uses_explicit_column_mapping(self):
        row = build_sheet_row({"id": "API-X-01", "detail_tab": "API-X-01 GET /api/x", "status": "Passed", "execution": "Automation", "expected_result": "ok"}, {"id": "A", "detail_tab": "B", "status": "C", "execution": "D", "expected_result": "E"})
        self.assertEqual(row[:5], ["API-X-01", "API-X-01 GET /api/x", "Passed", "Auto", "ok"])

    def test_upsert_multiple_new_cases_in_same_tab_assigns_distinct_rows(self):
        class FakeClient(RowClientFixture):
            def __init__(self):
                self.values_calls = 0

            def values(self, *_args, **_kwargs):
                self.values_calls += 1
                return [["No.", "Category", "Status"]] + [[""] for _ in range(13)] + [[], []]

        client = FakeClient()
        pending = []
        cache = {}
        mapping = {"id": "A", "main_category": "B", "status": "C"}
        for idx in (1, 2, 3):
            case = {"id": f"E2E-AUTH-0{idx}", "detail_tab": "WEB-E2E-AUTH", "kind": "screen", "expected_result": "ok"}
            res = upsert_row(
                client,
                "sheet-screen",
                "WEB-E2E-AUTH",
                case,
                mapping,
                {"status": "Passed"},
                detail_mode="screen_table",
                data_start_row=15,
                pending_updates=pending,
                tab_values_cache=cache,
            )
            self.assertEqual(res["action"], "add")
            self.assertEqual(res["row"], 14 + idx)
        self.assertEqual([rng for _, rng, _ in pending], ["A15:C15", "A16:C16", "A17:C17"])
        self.assertEqual(client.values_calls, 2)

    def test_upsert_appends_below_latest_occupied_row_skipping_earlier_gaps(self):
        class FakeClient(RowClientFixture):
            def values(self, *_args, **_kwargs):
                return [["ID"]] + [[""] for _ in range(14)] + [["", "", ""], ["CASE-1", "Item", "Passed"]]

        pending = []
        cache = {}
        res = upsert_row(
            FakeClient(),
            "sheet-screen",
            "WEB-E2E-AUTH",
            {"id": "CASE-2", "detail_tab": "WEB-E2E-AUTH", "expected_result": "ok"},
            {"id": "A", "main_category": "B", "status": "C"},
            {"status": "Passed"},
            detail_mode="screen_table",
            data_start_row=15,
            pending_updates=pending,
            tab_values_cache=cache,
        )
        self.assertEqual(res["action"], "add")
        self.assertEqual(res["row"], 18)
        self.assertEqual(pending, [("WEB-E2E-AUTH", "A18:C18", [["CASE-2", "Prediction", "Passed"]])])

    def test_upsert_ignores_section_dividers_and_upgrades_stale_placeholders_preserving_manual_edits(self):
        rows = [["ID"]] + [[""] for _ in range(13)]
        rows.append(["Validate"])  # Row 15 section header
        rows.append([
            "API-PRED-01",
            "Prediction",
            "Old expected fallback",
            "System under test is available",
            "Configured fixture/input",
            "",
            "Multipart request without File",
            "4xx theo contract",
            "Old expected fallback",
            "QA custom DB invariant",
            "Passed",
            "Automation",
            "old evidence",
        ])  # Row 16
        while len(rows) < 45:
            rows.append([])
        rows.append(["Logic"])  # Row 46 section header
        while len(rows) < 66:
            rows.append([])
        rows.append(["Other"])  # Row 67 footer section header

        class FakeClient(RowClientFixture):
            def values(self, _sid, _tab, a1="A:Z", **kwargs):
                if a1 == "A16:M16":
                    return [rows[15]]
                return [list(r) for r in rows]

        mapping = json.loads((CONFIG / "sheets.json").read_text(encoding="utf-8"))["spreadsheets"]["api"]["detail_mapping"]
        pending = []
        cache = {}
        existing_case = {
            "id": "API-PRED-01",
            "detail_tab": "API-PRED-01 POST /api/predictions",
            "item": "Prediction upload",
            "name": "Reject missing file",
            "precondition": "API host running",
            "test_data": "0-byte file",
            "params": "None",
            "request_body": "Multipart without File",
            "expected_status": "400 Bad Request",
            "expected_body": "Validation error",
            "expected_result": "Old expected fallback",
            "expected_database": "No DB write",
        }
        res_upd = upsert_row(
            FakeClient(),
            "sheet-api",
            "API-PRED-01 POST /api/predictions",
            existing_case,
            mapping,
            {"status": "Blocked", "execution": "Automation", "evidence": "run-2"},
            detail_mode="api_table",
            data_start_row=16,
            pending_updates=pending,
            tab_values_cache=cache,
        )
        self.assertEqual(res_upd["action"], "update")
        self.assertEqual(res_upd["row"], 16)
        updated_row = pending[0][2][0]
        self.assertEqual(updated_row[1], "Prediction upload")
        self.assertEqual(updated_row[2], "Reject missing file")
        self.assertEqual(updated_row[3], "API host running")
        self.assertEqual(updated_row[4], "0-byte file")
        self.assertEqual(updated_row[5], "None")
        self.assertIsNone(updated_row[9])
        self.assertEqual(updated_row[10], "Blocked")
        self.assertEqual(updated_row[11], "Auto")

        new_case = {**existing_case, "id": "API-PRED-03"}
        res_add = upsert_row(
            FakeClient(),
            "sheet-api",
            "API-PRED-01 POST /api/predictions",
            new_case,
            mapping,
            {"status": "Passed", "execution": "Auto"},
            detail_mode="api_table",
            data_start_row=16,
            pending_updates=pending,
            tab_values_cache=cache,
        )
        self.assertEqual(res_add["action"], "add")
        self.assertEqual(res_add["row"], 17)

    def test_upsert_preserves_existing_manual_status_when_not_in_latest_results_and_defaults_new_rows(self):
        class FakeClient(RowClientFixture):
            def values(self, _sid, _tab, a1="A:Z", **kwargs):
                if a1 == "A16:M16":
                    return [["API-PRED-01", "Prediction upload", "Reject", "Pre", "Data", "None", "Body", "400", "Err", "No DB", "Passed", "Manual", "QA checked manually"]]
                return [["ID"]] + [[""] for _ in range(14)] + [["API-PRED-01", "Prediction upload", "Reject", "Pre", "Data", "None", "Body", "400", "Err", "No DB", "Passed", "Manual", "QA checked manually"]]

        mapping = json.loads((CONFIG / "sheets.json").read_text(encoding="utf-8"))["spreadsheets"]["api"]["detail_mapping"]
        pending = []
        cache = {}
        existing_case = {"id": "API-PRED-01", "detail_tab": "API-PRED-01 POST /api/predictions", "expected_result": "Err", "status": "Not run", "execution": "Auto"}
        res_upd = upsert_row(FakeClient(), "sheet-api", "API-PRED-01 POST /api/predictions", existing_case, mapping, result=None, detail_mode="api_table", data_start_row=16, pending_updates=pending, tab_values_cache=cache)
        self.assertEqual(res_upd["action"], "unchanged")
        self.assertEqual(pending, [])

        new_case = {**existing_case, "id": "API-PRED-02"}
        res_add = upsert_row(FakeClient(), "sheet-api", "API-PRED-01 POST /api/predictions", new_case, mapping, result=None, detail_mode="api_table", data_start_row=16, pending_updates=pending, tab_values_cache=cache)
        self.assertEqual(res_add["action"], "add")
        added_row = pending[0][2][0]
        self.assertEqual(added_row[10], "Not run")

    def test_upsert_places_columns_by_mapping_index_regardless_of_key_order_or_gaps(self):
        rows = [["ID", "KeepB", "Item", "Status"]] + [[""] for _ in range(14)] + [["CASE-1", "ManualB", "OldItem", "Not run"]]

        class FakeClient(RowClientFixture):
            def values(self, _sid, _tab, a1="A:Z", **kwargs):
                if a1 == "A16:D16":
                    return [rows[15]]
                return [list(r) for r in rows]

        mapping = {"status": "D", "id": "A", "item": "C"}
        pending = []
        cache = {}
        res = upsert_row(
            FakeClient(),
            "sid",
            "TAB",
            {"id": "CASE-1", "detail_tab": "TAB", "item": "NewItem", "expected_result": "ok"},
            mapping,
            {"status": "Passed"},
            detail_mode="api_table",
            data_start_row=16,
            pending_updates=pending,
            tab_values_cache=cache,
            previous_case={"id": "CASE-1", "detail_tab": "TAB", "item": "OldItem", "expected_result": "ok"},
        )
        self.assertEqual(res["action"], "update")
        self.assertEqual(pending, [("TAB", "A16:D16", [[None, None, "NewItem", "Passed"]])])

    def test_upsert_append_updates_tab_values_cache_when_pending_updates_none(self):
        class FakeClient(RowClientFixture):
            def __init__(self):
                self.appended = []
            def values(self, *_args, **_kwargs):
                return [["ID"]] + [[""] for _ in range(13)]
            def append(self, _sid, _tab, row):
                self.appended.append(row)

        client = FakeClient()
        cache = {}
        mapping = {"id": "A", "main_category": "B", "status": "C"}
        res1 = upsert_row(client, "sid", "WEB-E2E-AUTH", {"id": "C1", "detail_tab": "WEB-E2E-AUTH", "expected_result": "ok"}, mapping, None, detail_mode="screen_table", data_start_row=15, pending_updates=None, tab_values_cache=cache)
        res2 = upsert_row(client, "sid", "WEB-E2E-AUTH", {"id": "C2", "detail_tab": "WEB-E2E-AUTH", "expected_result": "ok"}, mapping, None, detail_mode="screen_table", data_start_row=15, pending_updates=None, tab_values_cache=cache)
        self.assertEqual(res1["row"], 15)
        self.assertEqual(res2["row"], 16)
        self.assertEqual(len(client.appended), 2)

    def test_sync_keeps_bug_id_cells_and_new_tabs_never_copy_the_template_bug_id(self):
        sheets = json.loads((CONFIG / "sheets.json").read_text(encoding="utf-8"))["spreadsheets"]
        for kind, column in BUG_ID_COLUMNS.items():
            mapped = max(column_number(letter) for letter in sheets[kind]["detail_mapping"].values())
            self.assertEqual(column_number(column), mapped + 1, f"{kind} Bug ID must be the first unmapped column")
        harness = ApiSheetsHarness()
        api_tab, screen_tab = "API-QA-01 GET /api/fixture", "WEB-DIAG-01 Diagnosis"
        api_book, screen_book = harness.books[harness.api_sid], harness.books[harness.screen_sid]

        def set_bug_id(grid, case_id, column, key):
            row = next(row for row in grid if row and row[0] == case_id)
            row.extend([""] * (column_number(column) - len(row)))
            row[column_number(column) - 1] = key
            return row

        api_row = set_bug_id(api_book[api_tab], "API-QA-01", "N", "AGRI-901")
        # The Screen template is a real tab: its first data row (15) carries a Bug ID too.
        screen_row = set_bug_id(screen_book[screen_tab], "WEB-FIXTURE-01", "L", "AGRI-902")
        # Change the registry copy only (prior_cases shares the dict), so sync rewrites the Screen row.
        index = next(i for i, case in enumerate(harness.all_cases) if case["id"] == "WEB-FIXTURE-01")
        harness.all_cases[index] = {**harness.all_cases[index], "expected": "Fixture is shown", "expected_result": "Fixture is shown"}
        template_row = api_book["Template"][15]
        template_row.extend([""] * (14 - len(template_row)))
        template_row[13] = "AGRI-903"
        new_screen_tab = "WEB-NEWTAB Fixture"
        harness.all_cases.append(registry_loader.normalize_case({
            "id": "WEB-NEWTAB-01", "kind": "screen", "tab": new_screen_tab, "summary_name": "New tab",
            "runner": "vitest", "name": "New tab", "main_category": "Fixture", "sub_category": "New tab",
            "type": "Function", "execution": "Auto", "expected": "Fixture is visible",
        }))
        written = []
        request = harness.fake_request

        def recording_request(method, url, body=None, **kwargs):
            sid = url.split("/spreadsheets/", 1)[1].split("/", 1)[0].split(":", 1)[0]
            if method == "PUT" and "/values/" in url:  # SheetsClient.update
                written.append((sid, (body or {})["range"]))
            elif method == "POST" and "/values:batchUpdate" in url:
                written.extend((sid, entry["range"]) for entry in (body or {}).get("data", []))
            elif method == "POST" and (":append?" in url or url.endswith(":clear")):
                written.append((sid, unquote(url.split("/values/", 1)[1].split(":", 1)[0])))
            return request(method, url, body, **kwargs)

        harness.fake_request = recording_request
        with tempfile.TemporaryDirectory() as tmp:
            harness.run_sync(Path(tmp) / "state.json")
        self.assertEqual(api_row[7], "200 OK", "the API row must have been rewritten")
        expected_column = column_number(sheets["screen"]["detail_mapping"]["expected_result"]) - 1
        self.assertEqual(screen_row[expected_column], "Fixture is shown", "the Screen row must have been rewritten")
        self.assertEqual((api_row[13], screen_row[11]), ("AGRI-901", "AGRI-902"))
        # Sync must not even send the Bug ID value it read back: a hand edit made meanwhile would be lost.
        bug_columns = {harness.api_sid: column_number("N") - 1, harness.screen_sid: column_number("L") - 1}
        detail_tabs = {api_tab, screen_tab, "API-QA-03 GET /api/fixture/items", new_screen_tab}
        self.assertTrue(written)
        for sid, a1 in written:
            tab, _, _, first, last = parse_a1(a1)
            if tab in detail_tabs:
                self.assertFalse(first <= bug_columns[sid] <= last, a1)
        new_api_tab = api_book["API-QA-03 GET /api/fixture/items"]
        self.assertNotIn("AGRI-903", [cell for row in new_api_tab for cell in row])
        self.assertNotIn("AGRI-902", [cell for row in screen_book[new_screen_tab] for cell in row])
