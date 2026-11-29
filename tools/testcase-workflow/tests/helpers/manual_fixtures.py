"""Tests for AGRI-145 API expansion sync, GET budget, and Manual E2E preservation."""

from __future__ import annotations

import re
from typing import Any

from tcworkflow.sheets.rows import DEPRECATED_CASE_PREFIX, MOVED_CASE_PREFIX

NEW_API_IDS = {
    "API-PRED-03", "API-PRED-04", "API-AUTH-01", "API-AUTH-02", "API-ADMIN-01",
    "API-ADMIN-02", "API-GUEST-SAVE-01", "API-GUEST-SAVE-02", "API-HIST-01", "API-HIST-02",
}
MANUAL_GID = 145100
MANUAL_TAB_NAME = "Manual E2E"
MANUAL_DATA_START_ROW = 15
MANUAL_TEMPLATE_ROW_LIMIT = 100
MANUAL_IDS = [
    "E2E-DIAG-04", "E2E-DIAG-06", "E2E-DIAG-08", "E2E-HIST-04", "E2E-HIST-05",
    "E2E-PROF-AGRI-04", "E2E-PROF-AGRI-05", "E2E-CAT-05", "E2E-CAT-06", "E2E-ADM-05",
]
MANUAL_TYPES = [
    "Validate", "Function", "Function", "Function", "Validate",
    "Function", "Function", "UI", "UI", "Function",
]
MANUAL_EVIDENCE = "Chạy tay Chrome 17–18/11/2026 · commit 89c40dd"

API_HEADERS = [
    ["ID", "Item", "Testcase Name", "Precondition Test Case", "Test data", "Request",
     "", "Expected Response", "", "Expected Database", "Result", "Excution", "Note"],
    ["", "", "", "", "", "params", "body", "Status code", "Body"],
]
SCREEN_HEADERS = [
    ["No.", "Main Category", "Sub Category", "Type", "Pre-Conditions", "Test Descriptions",
     "Steps", "Expected Result", "Testing result", "", "Remarks"],
    ["", "", "", "", "", "", "", "", "Chrome", "Excution"],
]
VP_HEADERS = [
    ["No.", "Tên bộ phận/ Tên hệ thống chức năng", "Đối tượng test", "", "", "Mục xác nhận", "Ghi chú"],
    ["", "", "Mục lớn", "Mục trung", "Mục nhỏ"],
]
_DEFAULT_IF_FORMULA_RE = re.compile(r'^=IF\(\$?A(\d+)=""([;,])""\2"([^"]*)"\)$')


def build_manual_tab() -> list[list[str]]:
    """Build the 100x12 Manual E2E sheet layout matching Plan §2."""
    rows = [[""] * 12 for _ in range(MANUAL_TEMPLATE_ROW_LIMIT)]
    rows[1][0] = "Manual E2E / Kiểm thử E2E thủ công"
    active = '$A15:$A;"<>[Moved]*";$K15:$K;"<>[Deprecated]*"'
    rows[3][0:3] = ["RESULT", "PASSED", f'=COUNTIFS(I15:I;"Passed";{active})']
    rows[4][1:3] = ["FAILED", f'=COUNTIFS(I15:I;"Failed";{active})']
    rows[5][1:3] = ["BLOCKED", f'=COUNTIFS(I15:I;"Blocked";{active})']
    rows[6][1:3] = ["NOT RUN", "=C11-SUM(C4:C6)"]
    rows[7][0:3] = ["EXCUTION", "AUTOMATION", f'=COUNTIFS(J15:J;"Auto";{active})']
    rows[7][5:7] = ["UI", f'=COUNTIFS(D15:D;"UI";{active})']
    rows[8][1:3] = ["MANUAL", f'=COUNTIFS(J15:J;"Manual";{active})']
    rows[8][5:7] = ["FUNCTION", f'=COUNTIFS(D15:D;"FUNCTION";{active})']
    rows[9][1:3] = ["N/A", f'=COUNTIFS(J15:J;"N/A";{active})']
    rows[9][5:7] = ["VALIDATE", f'=COUNTIFS(D15:D;"VALIDATE";{active})']
    rows[10][0], rows[10][2] = "Number of Testcase", f'=COUNTIFS($A15:$A;"<>";$C15:$C;"<>";{active})'
    rows[12] = ["No.", "Main Category", "Sub Category", "Type", "Pre-Conditions", "Test Descriptions",
                "Steps", "Expected Result", "Testing result", "", "Remarks", "Priority"]
    rows[13][8:10] = ["Chrome", "Excution"]
    for idx, (mid, mtype) in enumerate(zip(MANUAL_IDS, MANUAL_TYPES), start=MANUAL_DATA_START_ROW - 1):
        rows[idx] = [mid, "Cat", f"Sub {idx}", mtype, "Pre", f"Desc {mid}", "1. Step", "Exp",
                     "Passed", "Manual", MANUAL_EVIDENCE, "P1"]
    for row_idx in range(24, MANUAL_TEMPLATE_ROW_LIMIT):
        rows[row_idx][8] = f'=IF($A{row_idx + 1}="";"";"Not run")'
        rows[row_idx][9] = f'=IF($A{row_idx + 1}="";"";"Manual")'
    return rows


def build_manual_validations() -> list[dict[str, Any]]:
    """Build A15:L100 dropdown validation rules for Manual E2E (columns D, I, J, L)."""
    specs = (
        (3, ("Function", "UI", "Validate")),
        (8, ("Passed", "Failed", "Blocked", "Not run")),
        (9, ("Auto", "Manual", "N/A")),
        (11, ("P1", "P2", "P3")),
    )
    return [
        {"range": {"sheetId": MANUAL_GID, "startRowIndex": MANUAL_DATA_START_ROW - 1,
                   "endRowIndex": MANUAL_TEMPLATE_ROW_LIMIT, "startColumnIndex": col, "endColumnIndex": col + 1},
         "values": allowed}
        for col, allowed in specs
    ]


def evaluate_manual_default_formula(cell_value: Any, row: list[Any], row_number: int) -> str:
    """Evaluate Manual E2E default IF($A<row>=\"\";\"\";\"<default>\") formulas."""
    text = "" if cell_value is None else str(cell_value)
    if not text.startswith("="):
        return text
    match = _DEFAULT_IF_FORMULA_RE.fullmatch(text.strip())
    if not match:
        raise ValueError(f"Unsupported Manual E2E formula at row {row_number}: {text!r}")
    if int(match.group(1)) != row_number:
        raise ValueError(f"Formula row mismatch at row {row_number}: references $A{match.group(1)}")
    return "" if not (row and str(row[0]).strip()) else match.group(3)


def _is_archived_manual_row(row: list[Any]) -> bool:
    col_a = str(row[0]).strip() if len(row) > 0 else ""
    col_k = str(row[10]).strip() if len(row) > 10 else ""
    return col_a.startswith(MOVED_CASE_PREFIX) or col_k.startswith(DEPRECATED_CASE_PREFIX)


def evaluate_manual_tab_summary(
    manual_rows: list[list[Any]], *, data_start_row: int = MANUAL_DATA_START_ROW,
) -> dict[str, int]:
    """Evaluate open-ended C4:C11 and G8:G10 summary formulas on Manual E2E."""
    counts = dict.fromkeys(
        ("total", "passed", "failed", "blocked", "not_run", "not_run_raw_cells",
         "automation", "manual", "na", "active_manual", "ui", "function", "validate"),
        0,
    )
    status_keys = {"Passed": "passed", "Failed": "failed", "Blocked": "blocked", "Not run": "not_run_raw_cells"}
    exec_keys = {"Auto": "automation", "Manual": "manual", "N/A": "na"}
    type_keys = {"UI": "ui", "FUNCTION": "function", "VALIDATE": "validate"}
    for row_num, row in enumerate(manual_rows[data_start_row - 1:], start=data_start_row):
        if _is_archived_manual_row(row):
            continue
        col_a = str(row[0]).strip() if len(row) > 0 else ""
        col_c = str(row[2]).strip() if len(row) > 2 else ""
        col_d = str(row[3]).strip().upper() if len(row) > 3 else ""
        status = evaluate_manual_default_formula(row[8] if len(row) > 8 else "", row, row_num).strip()
        execution = evaluate_manual_default_formula(row[9] if len(row) > 9 else "", row, row_num).strip()
        if col_a and col_c:
            counts["total"] += 1
            if execution == "Manual":
                counts["active_manual"] += 1
        if status in status_keys:
            counts[status_keys[status]] += 1
        if execution in exec_keys:
            counts[exec_keys[execution]] += 1
        if col_d in type_keys:
            counts[type_keys[col_d]] += 1
    counts["not_run"] = counts["total"] - (counts["passed"] + counts["failed"] + counts["blocked"])
    return counts


def detect_manual_execution_drift(
    manual_rows: list[list[Any]], *, data_start_row: int = MANUAL_DATA_START_ROW,
) -> list[dict[str, Any]]:
    """Report active Manual E2E rows (non-empty ID & Sub Category) whose execution != 'Manual'."""
    drift: list[dict[str, Any]] = []
    for row_num, row in enumerate(manual_rows[data_start_row - 1:], start=data_start_row):
        if _is_archived_manual_row(row):
            continue
        case_id = str(row[0]).strip() if len(row) > 0 else ""
        sub_category = str(row[2]).strip() if len(row) > 2 else ""
        if not case_id or not sub_category:
            continue
        execution = evaluate_manual_default_formula(row[9] if len(row) > 9 else "", row, row_num).strip()
        if execution != "Manual":
            drift.append({"row": row_num, "id": case_id, "expected": "Manual", "actual": execution})
    return drift


def find_report_row_by_tab(
    report_rows: list[list[Any]], tab_name: str, *, data_start_row: int = 6, sheet_col: int = 1,
) -> int:
    """Locate the unique 1-based row number in a summary dashboard matching tab_name."""
    matches = [
        row_num for row_num, row in enumerate(report_rows, start=1)
        if row_num >= data_start_row and len(row) > sheet_col and str(row[sheet_col]).strip() == tab_name
    ]
    if len(matches) != 1:
        raise AssertionError(f"Expected 1 summary row for {tab_name!r}, found {matches}")
    return matches[0]


def find_report_total_row(
    report_rows: list[list[Any]], *, data_start_row: int = 6, sheet_col: int = 1,
    label_col: int = 2, label: str = "Total",
) -> int:
    """Locate the unique 1-based Total row (matching label in col C with blank col B)."""
    matches = [
        row_num for row_num, row in enumerate(report_rows, start=1)
        if row_num >= data_start_row and len(row) > label_col
        and str(row[label_col]).strip().casefold() == label.casefold()
        and (len(row) <= sheet_col or not str(row[sheet_col]).strip())
    ]
    if len(matches) != 1:
        raise AssertionError(f"Expected 1 Total row, found {matches}")
    return matches[0]


def validation_rules_for_row(validations: list[dict[str, Any]], row_number: int) -> dict[int, tuple[str, ...]]:
    """Return {column_index: allowed_values} for validation rules covering 1-based row_number."""
    row_index = row_number - 1
    active: dict[int, tuple[str, ...]] = {}
    for rule in validations:
        rng = rule["range"]
        if rng["startRowIndex"] <= row_index < rng["endRowIndex"]:
            for col_idx in range(rng["startColumnIndex"], rng["endColumnIndex"]):
                active[col_idx] = tuple(rule["values"])
    return active


def extend_manual_row_from_boundary(
    manual_rows: list[list[Any]], validations: list[dict[str, Any]], metadata_entry: dict[str, Any],
    target_row: int, *, source_row: int = MANUAL_TEMPLATE_ROW_LIMIT,
) -> None:
    """Explicitly copy default formulas and validation metadata from source_row to target_row."""
    while len(manual_rows) < target_row:
        manual_rows.append([""] * 12)
    src, dst = manual_rows[source_row - 1], manual_rows[target_row - 1]
    if len(dst) < 12:
        dst.extend([""] * (12 - len(dst)))
    for col_idx in (8, 9):
        dst[col_idx] = str(src[col_idx]).replace(f"$A{source_row}", f"$A{target_row}")
    for rule in validations:
        rng = rule["range"]
        if source_row <= rng["endRowIndex"] < target_row:
            rng["endRowIndex"] = target_row
    if isinstance(metadata_entry.get("gridProperties"), dict):
        metadata_entry["gridProperties"]["rowCount"] = max(int(metadata_entry["gridProperties"].get("rowCount", 0)), target_row)
