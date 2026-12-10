"""Reusable stateful Sheets transport and focused write-recording adapters."""

from __future__ import annotations

from copy import deepcopy
import re
from typing import Any
from urllib.parse import parse_qs, unquote, urlsplit

from tcworkflow.sheets.client import SheetsClient
from tcworkflow.sheets.rows import column_number


def parse_a1(range_str: str) -> tuple[str, int, int, int, int]:
    tab_part, cell_part = range_str.split("!", 1)
    tab = tab_part.strip("'").replace("''", "'")
    start, _, end = cell_part.partition(":")
    m1 = re.fullmatch(r"([A-Z]+)(\d*)", start)
    m2 = re.fullmatch(r"([A-Z]+)(\d*)", end or start)
    if not m1 or not m2:
        raise ValueError(f"Invalid A1 range: {range_str!r}")
    return tab, int(m1[2]) if m1[2] else 1, int(m2[2]) if m2[2] else 1000, column_number(m1[1]) - 1, column_number(m2[1]) - 1


class InMemorySheetsClient:
    """Stateful Sheets API simulation; fixtures supply books and metadata."""

    def _record_if_manual_touched(self, *args):
        """Fixture hook for observing cell mutations."""

    def _record_structure_request(self, sid, key, payload):
        """Fixture hook for observing structural mutations."""

    def _conditional_formats(self, sid, sheet_id):
        return []

    def _apply_range(self, sid: str, range_str: str, values: list[list[Any]]) -> None:
        tab, r1, _r2, c1, _c2 = parse_a1(range_str)
        self._record_if_manual_touched(sid, tab, r1, r1 + max(len(values), 1) - 1, f"write({range_str})")
        grid = self.books[sid][tab]
        for dr, row in enumerate(values):
            idx = r1 - 1 + dr
            while len(grid) <= idx:
                grid.append([])
            for dc, val in enumerate(row):
                if val is None:
                    continue
                col = c1 + dc
                while len(grid[idx]) <= col:
                    grid[idx].append("")
                grid[idx][col] = val


    def _clear_range(self, sid: str, range_str: str) -> None:
        tab, r1, r2, c1, c2 = parse_a1(range_str)
        grid = self.books[sid][tab]
        end = min(r2, len(grid))
        self._record_if_manual_touched(sid, tab, r1, max(r1, end), f"clear({range_str})")
        for idx in range(r1 - 1, end):
            for col in range(c1, min(c2 + 1, len(grid[idx]))):
                grid[idx][col] = ""


    def _title_by_sheet_id(self, sid: str, sheet_id: int) -> str:
        return next(p["title"] for p in self.metadata[sid] if p["sheetId"] == sheet_id)

    def _values(self, sid: str, a1: str) -> list[list[Any]]:
        tab, r1, r2, c1, c2 = parse_a1(a1)
        grid = self.books[sid][tab]
        return [row[c1:c2 + 1] for row in grid[r1 - 1:min(r2, len(grid))]]


    def _handle_batch_requests(self, sid: str, requests: list[dict[str, Any]]) -> dict[str, Any]:
        replies: list[dict[str, Any]] = []
        for req in requests:
            for key, payload in req.items():
                self._record_structure_request(sid, key, payload)
            if "duplicateSheet" in req:
                spec = req["duplicateSheet"]
                src = next(p for p in self.metadata[sid] if p["sheetId"] == spec["sourceSheetId"])
                new_id = spec.get("newSheetId", max(p["sheetId"] for p in self.metadata[sid]) + 1)
                props = {"sheetId": new_id, "title": spec["newSheetName"], "gridProperties": dict(src["gridProperties"])}
                self.metadata[sid].append(props)
                self.books[sid][spec["newSheetName"]] = deepcopy(self.books[sid][src["title"]])
                replies.append({"duplicateSheet": {"properties": dict(props)}})
            elif "addSheet" in req:
                props = dict(req["addSheet"]["properties"])
                self.metadata[sid].append(props)
                self.books[sid][props["title"]] = [[""] for _ in range(props.get("gridProperties", {}).get("rowCount", 10))]
                replies.append({"addSheet": {"properties": dict(props)}})
            elif "insertDimension" in req:
                rng = req["insertDimension"]["range"]
                title = self._title_by_sheet_id(sid, rng["sheetId"])
                self.books[sid][title].insert(rng["startIndex"], [])
                self.hyperlinks = {
                    (h_tab, h_row + 1 if h_tab == title and h_row >= rng["startIndex"] + 1 else h_row, h_col): uri
                    for (h_tab, h_row, h_col), uri in self.hyperlinks.items()
                }
                replies.append({})
            elif "updateCells" in req:
                uc = req["updateCells"]
                if "start" in uc:
                    title = self._title_by_sheet_id(sid, uc["start"]["sheetId"])
                    r1 = uc["start"]["rowIndex"] + 1
                    self._record_if_manual_touched(sid, title, r1, r1 + max(len(uc.get("rows", [])), 1) - 1, "updateCells")
                    grid = self.books[sid][title]
                    for dr, row in enumerate(uc.get("rows", [])):
                        r_idx = uc["start"]["rowIndex"] + dr
                        while len(grid) <= r_idx:
                            grid.append([])
                        for dc, cell in enumerate(row.get("values", [])):
                            c_idx = uc["start"]["columnIndex"] + dc
                            while len(grid[r_idx]) <= c_idx:
                                grid[r_idx].append("")
                            grid[r_idx][c_idx] = cell.get("userEnteredValue", {}).get("stringValue", "")
                elif "range" in uc:
                    rng = uc["range"]
                    title = self._title_by_sheet_id(sid, rng["sheetId"])
                    self._record_if_manual_touched(sid, title, rng["startRowIndex"] + 1, rng["endRowIndex"], "updateCellsRange")
                    if "rows" not in uc:
                        grid = self.books[sid][title]
                        for r_idx in range(rng["startRowIndex"], min(rng["endRowIndex"], len(grid))):
                            for c_idx in range(rng["startColumnIndex"], min(rng["endColumnIndex"], len(grid[r_idx]))):
                                grid[r_idx][c_idx] = ""
                    elif uc.get("fields") == "textFormatRuns":
                        uri = uc["rows"][0]["values"][0]["textFormatRuns"][0]["format"]["link"]["uri"]
                        self.hyperlinks[(title, rng["startRowIndex"] + 1, rng["startColumnIndex"])] = uri
                replies.append({})
            elif "repeatCell" in req and "userEnteredFormat" in req["repeatCell"].get("fields", "") and "userEnteredFormat" not in req["repeatCell"].get("cell", {}):
                rng = req["repeatCell"]["range"]
                title = self._title_by_sheet_id(sid, rng["sheetId"])
                for row in range(rng["startRowIndex"] + 1, rng["endRowIndex"] + 1):
                    self.__dict__.setdefault("row_formats", {}).pop((sid, title, row), None)
                replies.append({})
            else:
                replies.append({})
        return {"replies": replies}


    def fake_request(self, method: str, url: str, body: dict[str, Any] | None = None, *, replay_safe: bool = True) -> dict[str, Any]:
        del replay_safe
        sid = re.search(r"/spreadsheets/([^/?:]+)", url).group(1)
        if method == "GET":
            if "fields=sheets.properties" in url:
                self.get_log.append((sid, "metadata", url))
                return {"sheets": [{"properties": dict(p)} for p in self.metadata[sid]]}
            if "fields=properties.locale" in url:
                self.get_log.append((sid, "locale", url))
                return {"properties": {"locale": "vi_VN"}}
            if "conditionalFormats" in url:
                self.get_log.append((sid, "conditional_formats", url))
                return {"sheets": [
                    {"properties": dict(p),
                     "conditionalFormats": self._conditional_formats(sid, p["sheetId"])}
                    for p in self.metadata[sid]
                ]}
            if "/values:batchGet?" in url:
                ranges = parse_qs(urlsplit(url).query)["ranges"]
                self.get_log.append((sid, "values:batchGet", url))
                return {"valueRanges": [{"range": a1, "values": self._values(sid, a1)} for a1 in ranges]}
            decoded = unquote(url.split("/values/", 1)[1].split("?", 1)[0])
            tab, *_ = parse_a1(decoded)
            self.get_log.append((sid, f"values:{tab}!{decoded.split('!', 1)[1]}", decoded))
            return {"values": self._values(sid, decoded)}
        if method == "POST" and url.endswith(":batchUpdate") and "/values:" not in url:
            return self._handle_batch_requests(sid, (body or {}).get("requests", []))
        if method == "POST" and "/values:batchUpdate" in url:
            for entry in (body or {}).get("data", []):
                self._apply_range(sid, entry["range"], entry["values"])
            return {"totalUpdatedRanges": len((body or {}).get("data", []))}
        if method == "POST" and ":append?" in url:
            return self._append(sid, url, (body or {}).get("values", []))
        if method == "POST" and url.endswith(":clear"):
            self._clear_range(sid, unquote(url.split("/values/", 1)[1].removesuffix(":clear")))
        return {}


    def _append(self, sid: str, url: str, rows: list[list[Any]]) -> dict[str, Any]:
        """Insert rows after the last non-empty row, like values.append with INSERT_ROWS."""
        tab, *_ = parse_a1(unquote(url.split("/values/", 1)[1].split(":append?", 1)[0]))
        grid = self.books[sid][tab]
        end = max((i + 1 for i, row in enumerate(grid) if any(str(cell).strip() for cell in row)), default=0)
        self._record_if_manual_touched(sid, tab, end + 1, end + max(len(rows), 1), f"append({tab})")
        grid[end:end] = deepcopy(rows)
        # Like INSERT_ROWS, new rows take the format of the row above them.
        formats = self.__dict__.setdefault("row_formats", {})
        inherited = formats.get((sid, tab, end))
        for offset in range(len(rows)):
            if inherited is not None:
                formats[(sid, tab, end + 1 + offset)] = inherited
        mode = parse_qs(urlsplit(url).query).get("valueInputOption", [""])[0]
        self.__dict__.setdefault("append_log", []).append((sid, tab, deepcopy(rows), mode))
        return {"updates": {"updatedRows": len(rows)}}

    def make_client(self) -> SheetsClient:
        client = SheetsClient(access_token="test")
        client.request = self.fake_request  # type: ignore[method-assign]
        return client




class SyncSnapshotFixture:
    snapshot = None

    def load_sync_snapshot(self, _sid):
        return self.snapshot

    def save_sync_snapshot(self, _sid, snapshot):
        self.snapshot = snapshot



class SummaryClientFixture:
    def __init__(self):
        self.batches = []
        self.cleared = []
        self.style_reqs = []

    def batch_update(self, _sid, writes):
        self.batches.append(writes)

    def batch_requests(self, _sid, requests):
        self.style_reqs.extend(requests)

    def clear(self, *args):
        self.cleared.append(args)



class RowClientFixture:
    """Shared write recorder for focused row-reader overrides."""

    def __init__(self):
        self.writes = []
        self.appended = []
        self.values_calls = 0

    def update(self, *args):
        self.updated = args
        self.writes.append(("update", args))

    def append(self, *args, **kwargs):
        self.appended.append(args[2])
        self.writes.append(("append", args))
