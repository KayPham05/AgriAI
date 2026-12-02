"""Track and verify an opt-in testcase publication across both workbooks."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
import os
import re
from typing import Any

from tcworkflow.sheets.client import SheetsClient
from tcworkflow.sheets.rows import column_number, normalize_sheet_status


PUBLICATION_KINDS = ("api", "screen")
PUBLISH_LABEL = "Lần publish hoàn tất"
PENDING_LABEL = "Lượt ghi chưa xác nhận"


def marker_targets(client: SheetsClient, sheets: dict[str, dict[str, Any]]) -> list[tuple[str, str]]:
    targets = []
    for kind in PUBLICATION_KINDS:
        sheet = sheets.get(kind)
        if sheet is None:
            continue
        sid, tab = sheet["id"], sheet["summary_tab"]
        summary = next((item for item in client.sheet_metadata(sid) if item["title"] == tab), {})
        width = summary.get("gridProperties", {}).get("columnCount", 0)
        if width < column_number("AL"):
            continue
        values = client.values(sid, tab, "AL1:AL2")
        labels = [row[0] if row else "" for row in values]
        if labels == [PUBLISH_LABEL, PENDING_LABEL] and width >= column_number("AM"):
            targets.append((sid, tab))
        elif {PUBLISH_LABEL, PENDING_LABEL}.intersection(labels):
            raise RuntimeError(f"Incomplete Sheets publication marker setup: {tab}")
    if len(targets) == 1:
        raise RuntimeError("Initialize Sheets publication markers in both workbooks before syncing")
    return targets


def publication_origin() -> str:
    sha = os.getenv("GITHUB_SHA", "")
    run = os.getenv("GITHUB_RUN_ID", "")
    attempt = os.getenv("GITHUB_RUN_ATTEMPT", "")
    repo = os.getenv("GITHUB_REPOSITORY", "")
    server = os.getenv("GITHUB_SERVER_URL", "")
    if (
        os.getenv("GITHUB_ACTIONS") == "true"
        and re.fullmatch(r"[0-9a-f]{40}", sha)
        and run.isdecimal() and attempt.isdecimal()
        and repo and server
    ):
        return f"CI | {sha} | {server}/{repo}/actions/runs/{run}/attempts/{attempt}"
    return "Thủ công"


def publication_mark(origin: str) -> str:
    return f"{datetime.now(timezone.utc).isoformat(timespec='seconds')} | {origin}"


def verify_testcase_readback(
    client: SheetsClient,
    sheets: dict[str, dict[str, Any]],
    cases: dict[str, dict[str, Any]],
    expected_rows: dict[str, list[Any]],
    results: dict[str, Any],
) -> None:
    for kind in PUBLICATION_KINDS:
        sheet = sheets[kind]
        expected = defaultdict(dict)
        start_row = sheet["detail_data_start_row"]
        id_index = column_number(sheet["detail_mapping"]["id"]) - 1
        status_index = column_number(sheet["detail_mapping"]["status"]) - 1
        for case_id, case in cases.items():
            if case["kind"] == kind:
                result_status = results.get(case_id, {}).get("status")
                expected_status = (
                    normalize_sheet_status(result_status, sheet["detail_mode"])
                    if result_status and str(result_status).strip()
                    else expected_rows[case_id][status_index]
                )
                expected[case["detail_tab"]][case_id] = expected_status
        if not expected:
            continue
        actual_tabs = client.batch_tab_values(sheet["id"], list(expected), formulas=True)
        for tab, expected_statuses in expected.items():
            actual = defaultdict(list)
            for row in actual_tabs[tab][start_row - 1:]:
                if len(row) > id_index and (case_id := str(row[id_index]).strip()) in cases:
                    actual[case_id].append(row[status_index] if len(row) > status_index else "")
            mismatches = sorted(
                case_id for case_id in actual.keys() | expected_statuses.keys()
                if actual.get(case_id) != ([expected_statuses[case_id]] if case_id in expected_statuses else None)
            )
            if mismatches:
                raise RuntimeError(f"Sheets publish readback mismatch in {tab}: {', '.join(mismatches)}")
