"""Tests for AGRI-145 API expansion sync, GET budget, and Manual E2E preservation."""

from __future__ import annotations

from copy import deepcopy
import json
from pathlib import Path
from typing import Any
from unittest.mock import patch

from tcworkflow.registry import loader as registry_loader
from tcworkflow.sheets.client import SYNC_SNAPSHOT_TAB
from tcworkflow.sheets.rows import build_sheet_row, column_number
from tcworkflow.sheets.sync import sync

from tests.helpers.manual_fixtures import build_manual_tab, build_manual_validations, evaluate_manual_tab_summary, find_report_row_by_tab, NEW_API_IDS, MANUAL_TAB_NAME, MANUAL_GID, MANUAL_TEMPLATE_ROW_LIMIT, MANUAL_EVIDENCE, API_HEADERS, SCREEN_HEADERS, VP_HEADERS
from tests.helpers.fake_sheets import InMemorySheetsClient

class ApiExpansionHarness(InMemorySheetsClient):
    def __init__(self, *, extra_report_rows_before_manual: list[list[str]] | None = None) -> None:
        self.sheets_cfg = registry_loader.load_sheets()
        self.all_cases = registry_loader.load_cases()
        self.prior_cases = [case for case in self.all_cases if case["id"] not in NEW_API_IDS]
        self.api_sid = self.sheets_cfg["api"]["id"]
        self.vp_sid = self.sheets_cfg["viewpoint"]["id"]
        self.screen_sid = self.sheets_cfg["screen"]["id"]
        self._screen_dash = self.sheets_cfg["screen"]["dashboard_mapping"]

        screen_tabs = list(dict.fromkeys(c["detail_tab"] for c in self.prior_cases if c["kind"] == "screen"))
        screen_report: list[list[str]] = [
            ["TEST REPORT"], [],
            ["No.", "Sheet name", "Screen", "Total Testcase", "Testing Result", "", "", "",
             "Excution", "", "", "Type", "", "", "Status Testing", "Progress", "Remarks"],
            ["", "", "", "", "Chrome"],
            ["", "", "", "", "Passed", "Failed", "Blocked", "Not run", "Automation", "Manual", "N/A", "UI", "Function", "Validate"],
        ]
        seq = 1
        for tab in screen_tabs:
            cnt = str(sum(1 for c in self.prior_cases if c["kind"] == "screen" and c["detail_tab"] == tab))
            screen_report.append([str(seq), tab, "Screen", cnt, cnt, "0", "0", "0", cnt, "0", "0", "0", "0", "0", "Test Done", "100%", ""])
            seq += 1
        for extra in extra_report_rows_before_manual or []:
            row_copy = list(extra)
            row_copy[0] = str(seq)
            screen_report.append(row_copy)
            seq += 1
        screen_report.extend([
            [str(seq), MANUAL_TAB_NAME, "Kiểm thử E2E thủ công", "10", "10", "0", "0", "0", "0", "10", "0", "2", "6", "2", "Test Done", "100,00%", MANUAL_EVIDENCE],
            ["", "", "Total", "52", "52", "0", "0", "0", "42", "10", "0", "14", "29", "9", "", "100,00%", ""],
            ["", "", "", "", "", "", "", "", "80,77%", "19,23%", "0,00%", "26,92%", "55,77%", "17,31%", "", "", ""],
        ])

        snap_payload = json.dumps({"cases": {c["id"]: c for c in self.prior_cases}, "pending": []}, ensure_ascii=False, separators=(",", ":"))
        old_res = {"status": "Passed", "execution": "Auto", "evidence": "old-ev"}
        api_map, scr_map = self.sheets_cfg["api"]["detail_mapping"], self.sheets_cfg["screen"]["detail_mapping"]
        self.books: dict[str, dict[str, list[list[str]]]] = {
            self.api_sid: {
                "Report bug": [
                    ["TEST REPORT"], [],
                    ["No.", "Sheet name", "API name", "Total Testcase", "Result", "", "", "", "Excution", "", "", "Status Testing", "Progress", "Remarks"],
                    ["", "", "", "", "Passed", "Failed", "Blocked", "Not run", "Automation", "Manual", "N/A"],
                    ["1", "API-PRED-01 POST /api/predictions", "CreatePrediction", "3", "3", "0", "0", "0", "3", "0", "0", "Test Done", "100%", ""],
                    ["2", "API-HEALTH-01 GET /api/health", "GetHealth", "1", "1", "0", "0", "0", "1", "0", "0", "Test Done", "100%", ""],
                    ["", "", "Total", "4", "4", "0", "0", "0", "4", "0", "0", "", "100%", ""],
                ],
                "Template": [[""] * 13 for _ in range(12)] + API_HEADERS + [["Validate"]] + [[""] * 13 for _ in range(40)],
                "API-HEALTH-01 GET /api/health": [[""] * 13 for _ in range(12)] + API_HEADERS + [["Validate"]] + [
                    build_sheet_row(next(c for c in self.prior_cases if c["id"] == "API-HEALTH-01"), api_map, old_res, detail_mode="api_table")
                ],
                "API-PRED-01 POST /api/predictions": [[""] * 13 for _ in range(12)] + API_HEADERS + [["Validate"]] + [
                    build_sheet_row(c, api_map, old_res, detail_mode="api_table")
                    for c in self.prior_cases if c["detail_tab"] == "API-PRED-01 POST /api/predictions"
                ],
                SYNC_SNAPSHOT_TAB: [["v1:1"], [snap_payload]],
            },
            self.vp_sid: {
                "Overview": [["No.", "Sheet name", "Screen", "Status", "Remarks"], ["1", "VP-API-01 Prediction Upload", "Màn hình chẩn đoán bệnh cây", "Done", "ok"]],
                "Template": VP_HEADERS + [[""] * 7],
                "VP-API-01 Prediction Upload": VP_HEADERS + [["1", "AgriVision AI", "Prediction", "Upload", "File thiếu", "Không gọi AI", "VP-API-01; kiểm thử validation"]],
            },
            self.screen_sid: {
                "Report": screen_report,
                MANUAL_TAB_NAME: build_manual_tab(),
                **{
                    tab: [[""] * 11 for _ in range(12)] + SCREEN_HEADERS + [
                        build_sheet_row(c, scr_map, old_res, detail_mode="screen_table")
                        for c in self.prior_cases if c["kind"] == "screen" and c["detail_tab"] == tab
                    ]
                    for tab in screen_tabs
                },
            },
        }
        self.metadata: dict[str, list[dict[str, Any]]] = {
            self.api_sid: [
                {"sheetId": 0, "title": "Report bug", "gridProperties": {"rowCount": 200, "columnCount": 15}},
                {"sheetId": 984, "title": "Template", "gridProperties": {"rowCount": 55, "columnCount": 14}},
                {"sheetId": 187, "title": "API-HEALTH-01 GET /api/health", "gridProperties": {"rowCount": 54, "columnCount": 14}},
                {"sheetId": 993, "title": "API-PRED-01 POST /api/predictions", "gridProperties": {"rowCount": 55, "columnCount": 14}},
                {"sheetId": 1, "title": SYNC_SNAPSHOT_TAB, "hidden": True, "gridProperties": {"rowCount": 5, "columnCount": 1}},
            ],
            self.vp_sid: [
                {"sheetId": 0, "title": "Overview", "gridProperties": {"rowCount": 100, "columnCount": 10}},
                {"sheetId": 57, "title": "Template", "gridProperties": {"rowCount": 100, "columnCount": 10}},
                {"sheetId": 130, "title": "VP-API-01 Prediction Upload", "gridProperties": {"rowCount": 100, "columnCount": 10}},
            ],
            self.screen_sid: [
                {"sheetId": 0, "title": "Report", "gridProperties": {"rowCount": 200, "columnCount": 18}},
                {"sheetId": MANUAL_GID, "title": MANUAL_TAB_NAME, "gridProperties": {"rowCount": MANUAL_TEMPLATE_ROW_LIMIT, "columnCount": 12}},
                *[{"sheetId": 1000 + idx, "title": tab, "gridProperties": {"rowCount": 200, "columnCount": 12}}
                  for idx, tab in enumerate(screen_tabs, start=1)],
            ],
        }
        self.manual_validations = build_manual_validations()
        self.manual_basic_filter = {"range": {"sheetId": MANUAL_GID, "startRowIndex": 13, "endRowIndex": MANUAL_TEMPLATE_ROW_LIMIT, "startColumnIndex": 8, "endColumnIndex": 10}}
        self.manual_conditional_formats = [
            {"ranges": [{"sheetId": MANUAL_GID, "startRowIndex": 14, "endRowIndex": MANUAL_TEMPLATE_ROW_LIMIT, "startColumnIndex": 0, "endColumnIndex": 1}]},
            {"ranges": [{"sheetId": MANUAL_GID, "startRowIndex": 14, "endRowIndex": MANUAL_TEMPLATE_ROW_LIMIT, "startColumnIndex": 8, "endColumnIndex": 9}]},
        ]
        self.manual_merges = [{"sheetId": MANUAL_GID, "startRowIndex": 12, "endRowIndex": 14, "startColumnIndex": 0, "endColumnIndex": 1}]
        self.manual_touched: list[str] = []
        self.get_log: list[tuple[str, str, str]] = []
        self.hyperlinks: dict[tuple[str, int, int], str | None] = {}
        manual_row = find_report_row_by_tab(screen_report, MANUAL_TAB_NAME)
        self.hyperlinks[("Report", manual_row, 1)] = f"#gid={MANUAL_GID}"


    def manual_metadata_entry(self) -> dict[str, Any]:
        return next(p for p in self.metadata[self.screen_sid] if p["title"] == MANUAL_TAB_NAME)


    def _record_structure_request(self, sid, key, payload):
        if key in {"addSheet", "duplicateSheet", "updateCells"} or not isinstance(payload, dict):
            return
        target_range = payload.get("destination", payload.get("range", {}))
        target = payload.get("sheetId", target_range.get("sheetId", payload.get("properties", {}).get("sheetId")))
        if sid != self.screen_sid or target is None:
            return
        title = self._title_by_sheet_id(sid, target)
        if title not in {MANUAL_TAB_NAME, "Report"}:
            return
        if target_range.get("dimension") == "ROWS":
            start, end = target_range.get("startIndex", 0), target_range.get("endIndex", len(self.books[sid][title]))
        else:
            start, end = target_range.get("startRowIndex", 0), target_range.get("endRowIndex", len(self.books[sid][title]))
        self._record_if_manual_touched(sid, title, start + 1, end, key)

    def _conditional_formats(self, sid, sheet_id):
        return deepcopy(self.manual_conditional_formats) if sid == self.screen_sid and sheet_id == MANUAL_GID else []

    def _current_manual_report_row(self) -> int | None:
        start = int(self._screen_dash["data_start_row"])
        col = column_number(self._screen_dash["sheet_name_column"]) - 1
        matches = [
            row_num for row_num, row in enumerate(self.books[self.screen_sid].get("Report", []), start=1)
            if row_num >= start and len(row) > col and str(row[col]).strip() == MANUAL_TAB_NAME
        ]
        return matches[0] if len(matches) == 1 else None


    def _record_if_manual_touched(self, sid: str, tab: str, start_row: int, end_row: int, action: str) -> None:
        if sid != self.screen_sid:
            return
        if tab == MANUAL_TAB_NAME:
            self.manual_touched.append(f"{action}:{tab}")
        elif tab == "Report":
            manual_row = self._current_manual_report_row()
            if manual_row is not None and start_row <= manual_row <= end_row:
                self.manual_touched.append(f"{action}:Report!row{manual_row}")


    def build_ci_cases(self) -> list[dict[str, str]]:
        return [
            {"id": c["id"], "status": "Passed", "execution": "Auto",
             "evidence": f"run_id=ci-run-new; selector={c.get('selector', c['id'])}"}
            for c in self.all_cases if c.get("runner")
        ] + [
            {"id": "RUN-api", "status": "Passed", "execution": "Auto", "evidence": "run_id=ci-run-new; per_case_count=12"},
            {"id": "RUN-screen", "status": "Passed", "execution": "Auto", "evidence": "run_id=ci-run-new; per_case_count=2"},
            {"id": "RUN-playwright", "status": "Passed", "execution": "Auto", "evidence": "run_id=ci-run-new; per_case_count=40"},
        ]


    def run_sync(self, tmp_state: Path) -> list[tuple[str, str, str]]:
        self.get_log.clear()
        with (
            patch("tcworkflow.registry.state.STATE", tmp_state),
            patch("tcworkflow.sheets.sync.SheetsClient", side_effect=self.make_client),
            patch.dict("os.environ", {"AGRIVISION_WRITE_SHEETS": "true"}),
        ):
            sync(dry_run=False, write_sheets=True)
        return list(self.get_log)


    def refresh_manual_report_row(self) -> dict[str, int]:
        """Recalculate Manual E2E summary values on its dynamically located Report row."""
        summary = evaluate_manual_tab_summary(self.books[self.screen_sid][MANUAL_TAB_NAME])
        report = self.books[self.screen_sid]["Report"]
        row = report[find_report_row_by_tab(report, MANUAL_TAB_NAME) - 1]
        metrics = ("total", "passed", "failed", "blocked", "not_run", "automation", "manual", "na", "ui", "function", "validate")
        for offset, key in enumerate(metrics, start=3):
            row[offset] = str(summary[key])
        return summary
