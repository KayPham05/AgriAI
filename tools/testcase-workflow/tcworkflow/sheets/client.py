"""Small Google Sheets API client with Service Account first authentication."""

from __future__ import annotations

import json
import os
import time
from http.client import IncompleteRead
from pathlib import Path
from urllib.parse import quote, urlencode
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets"
SYNC_SNAPSHOT_TAB = "_AgriVision Sync State"


def quote_sheet_name(tab_name: str) -> str:
    return "'" + str(tab_name).replace("'", "''") + "'"


class SheetsClient:
    _METADATA_MUTATING_REQUESTS = frozenset({
        "addSheet",
        "deleteSheet",
        "duplicateSheet",
        "updateSheetProperties",
        "appendDimension",
        "insertDimension",
        "deleteDimension",
    })

    def __init__(self, service_account_file: str | None = None, access_token: str | None = None) -> None:
        self.access_token = self._load_access_token(service_account_file, access_token)
        self._metadata_cache: dict[str, list[dict]] = {}
        self._locale_cache: dict[str, str] = {}

    @staticmethod
    def _load_access_token(service_account_file: str | None, access_token: str | None) -> str:
        key_path = service_account_file or os.getenv("GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE") or os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
        if key_path:
            path = Path(key_path)
            if not path.is_file():
                raise RuntimeError(f"Service Account file does not exist: {path}")
            try:
                from google.auth.transport.requests import Request as GoogleRequest
                from google.oauth2 import service_account
            except ImportError as error:
                raise RuntimeError("google-auth is required for Service Account Sheets access; install tools/testcase-workflow/requirements.txt") from error
            credentials = service_account.Credentials.from_service_account_file(str(path), scopes=[SHEETS_SCOPE])
            credentials.refresh(GoogleRequest())
            if not credentials.token:
                raise RuntimeError("Service Account token refresh returned no token")
            return credentials.token

        token = access_token or os.getenv("GOOGLE_SHEETS_ACCESS_TOKEN")
        if token:
            return token
        raise RuntimeError("Set GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE (preferred) or GOOGLE_SHEETS_ACCESS_TOKEN for --sheets")

    def request(self, method: str, url: str, body: dict | None = None, *, replay_safe: bool = True) -> dict:
        payload = None if body is None else json.dumps(body).encode("utf-8")
        request = Request(url, data=payload, method=method, headers={
            "Authorization": f"Bearer {self.access_token}",
            "Content-Type": "application/json",
        })
        for attempt in range(4):
            try:
                with urlopen(request, timeout=30) as response:
                    raw = response.read().decode("utf-8")
                return json.loads(raw) if raw else {}
            except HTTPError as error:
                detail = error.read().decode("utf-8", errors="replace")[:1000]
                if error.code not in {429, 500, 502, 503, 504} or attempt == 3:
                    raise RuntimeError(f"Google Sheets API {error.code}: {detail}") from error
                if not replay_safe and error.code != 429:
                    raise RuntimeError(f"Google Sheets API {error.code}: write may have applied; rerun sync after reading current state") from error
                time.sleep(2 ** attempt)
            except (URLError, TimeoutError, ConnectionError, IncompleteRead) as error:
                if not replay_safe:
                    raise RuntimeError("Google Sheets write may have applied; rerun sync after reading current state") from error
                if attempt == 3:
                    raise RuntimeError(f"Google Sheets API network error: {error}") from error
                time.sleep(2 ** attempt)
        raise RuntimeError("Google Sheets API request exhausted retries")

    @staticmethod
    def _range(tab_name: str, a1: str) -> str:
        return quote(f"{quote_sheet_name(tab_name)}!{a1}", safe="")

    def values(self, spreadsheet_id: str, tab_name: str, a1: str = "A:Z", *, formulas: bool = False) -> list[list[str]]:
        url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values/{self._range(tab_name, a1)}"
        if formulas:
            url += "?valueRenderOption=FORMULA"
        return self.request("GET", url).get("values", [])

    def batch_tab_values(self, spreadsheet_id: str, tab_names: list[str], *, formulas: bool = False) -> dict[str, list[list[str]]]:
        params = [("ranges", f"{quote_sheet_name(tab)}!A:Z") for tab in tab_names]
        if formulas:
            params.append(("valueRenderOption", "FORMULA"))
        url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values:batchGet?{urlencode(params)}"
        ranges = self.request("GET", url).get("valueRanges", [])
        if len(ranges) != len(tab_names):
            raise RuntimeError(f"Google Sheets batch read expected {len(tab_names)} ranges, got {len(ranges)}")
        return {tab: data.get("values", []) for tab, data in zip(tab_names, ranges)}

    def update(self, spreadsheet_id: str, tab_name: str, a1: str, values: list[list[Any]], *, raw: bool = False) -> dict:
        mode = "RAW" if raw else "USER_ENTERED"
        url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values/{self._range(tab_name, a1)}?valueInputOption={mode}"
        return self.request("PUT", url, {"range": f"{quote_sheet_name(tab_name)}!{a1}", "majorDimension": "ROWS", "values": values})

    def batch_update(self, spreadsheet_id: str, updates: list[tuple[str, str, list[list[Any]]]], *, raw: bool = False) -> dict:
        """Update multiple ranges in one Google Sheets values:batchUpdate request."""
        data = [
            {"range": f"{quote_sheet_name(tab_name)}!{a1}", "majorDimension": "ROWS", "values": values}
            for tab_name, a1, values in updates
        ]
        if not data:
            return {"totalUpdatedRanges": 0}
        url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values:batchUpdate"
        return self.request("POST", url, {"valueInputOption": "RAW" if raw else "USER_ENTERED", "data": data})

    def clear(self, spreadsheet_id: str, tab_name: str, a1: str) -> dict:
        url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values/{self._range(tab_name, a1)}:clear"
        return self.request("POST", url, {})

    def append(self, spreadsheet_id: str, tab_name: str, row: list[str], *, raw: bool = False) -> dict:
        encoded_range = self._range(tab_name, "A:Z")
        mode = "RAW" if raw else "USER_ENTERED"
        url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values/{encoded_range}:append?valueInputOption={mode}&insertDataOption=INSERT_ROWS"
        return self.request("POST", url, {"values": [row]}, replay_safe=False)

    def sheet_metadata(self, spreadsheet_id: str) -> list[dict]:
        cached = self._metadata_cache.get(spreadsheet_id)
        if cached is not None:
            return [dict(item) for item in cached]
        url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}?fields=sheets.properties"
        properties = [sheet.get("properties", {}) for sheet in self.request("GET", url).get("sheets", [])]
        self._metadata_cache[spreadsheet_id] = [dict(item) for item in properties]
        return [dict(item) for item in properties]

    def load_sync_snapshot(self, spreadsheet_id: str) -> dict | None:
        tab = SYNC_SNAPSHOT_TAB
        metadata = next((item for item in self.sheet_metadata(spreadsheet_id) if item.get("title") == tab), None)
        if metadata is None:
            return None
        rows = self.values(spreadsheet_id, tab, "A:A")
        try:
            version, count = rows[0][0].split(":")
            size = int(count)
            if not metadata.get("hidden") or version != "v1" or not 0 < size < len(rows):
                raise ValueError("invalid snapshot header")
            state = json.loads("".join(row[0] for row in rows[1:size + 1]))
            if not isinstance(state, dict) or not isinstance(state.get("cases"), dict) or not isinstance(state.get("pending"), list):
                raise ValueError("invalid snapshot structure")
            return state
        except (IndexError, ValueError) as error:
            raise RuntimeError(f"Invalid sync snapshot in {tab!r}") from error

    def save_sync_snapshot(self, spreadsheet_id: str, snapshot: dict) -> None:
        tab = SYNC_SNAPSHOT_TAB
        payload = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
        chunks = [payload[i:i + 20_000] for i in range(0, len(payload), 20_000)]
        rows = [f"v1:{len(chunks)}", *chunks]
        metadata = self.sheet_metadata(spreadsheet_id)
        existing = next((item for item in metadata if item.get("title") == tab), None)
        requests = []
        created_props: dict[str, Any] | None = None
        if existing is None:
            used_ids = {item["sheetId"] for item in metadata}
            sheet_id = next(i for i in range(len(used_ids) + 1) if i not in used_ids)
            created_props = {
                "sheetId": sheet_id, "title": tab, "hidden": True,
                "gridProperties": {"rowCount": len(rows), "columnCount": 1},
            }
            requests.append({"addSheet": {"properties": created_props}})
        else:
            if not existing.get("hidden"):
                raise RuntimeError(f"Sync snapshot tab {tab!r} must be hidden")
            sheet_id = existing["sheetId"]
            missing_rows = len(rows) - existing["gridProperties"]["rowCount"]
            if missing_rows > 0:
                requests.append({"appendDimension": {"sheetId": sheet_id, "dimension": "ROWS", "length": missing_rows}})
        requests.append({"updateCells": {
            "start": {"sheetId": sheet_id, "rowIndex": 0, "columnIndex": 0},
            "rows": [{"values": [{"userEnteredValue": {"stringValue": row}}]} for row in rows],
            "fields": "userEnteredValue",
        }})
        cached_metadata = self._metadata_cache.get(spreadsheet_id)
        try:
            self.batch_requests(spreadsheet_id, requests)
        except Exception:
            self._metadata_cache.pop(spreadsheet_id, None)
            raise
        if cached_metadata is not None:
            if created_props is not None:
                self._metadata_cache[spreadsheet_id] = [
                    *cached_metadata,
                    {**created_props, "gridProperties": dict(created_props["gridProperties"])},
                ]
            elif existing is not None:
                self._metadata_cache[spreadsheet_id] = [
                    {
                        **item,
                        "gridProperties": {
                            **item["gridProperties"],
                            "rowCount": max(int(item["gridProperties"].get("rowCount", 0)), len(rows)),
                        },
                    }
                    if item.get("title") == tab and isinstance(item.get("gridProperties"), dict)
                    else item
                    for item in cached_metadata
                ]

    def spreadsheet_locale(self, spreadsheet_id: str) -> str:
        cached = self._locale_cache.get(spreadsheet_id)
        if cached is not None:
            return cached
        url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}?fields=properties.locale"
        locale = str(self.request("GET", url).get("properties", {}).get("locale", ""))
        self._locale_cache[spreadsheet_id] = locale
        return locale

    def conditional_formats(self, spreadsheet_id: str) -> dict[int, list[dict]]:
        url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}?fields=sheets(properties(sheetId,title),conditionalFormats)"
        result: dict[int, list[dict]] = {}
        for sheet in self.request("GET", url).get("sheets", []):
            props = sheet.get("properties", {})
            if "sheetId" in props:
                result[int(props["sheetId"])] = list(sheet.get("conditionalFormats", []))
        return result

    @staticmethod
    def delete_conditional_format_request(sheet_id: int, index: int) -> dict:
        return {"deleteConditionalFormatRule": {"sheetId": sheet_id, "index": index}}

    def ensure_sheet(
        self,
        spreadsheet_id: str,
        tab_name: str,
        template_tab: str | None = None,
        *,
        clear_from_row: int | None = None,
    ) -> dict:
        sheets = self.sheet_metadata(spreadsheet_id)
        existing = next((sheet for sheet in sheets if sheet.get("title") == tab_name), None)
        if existing:
            return {**existing, "created": False}
        template = None
        if template_tab:
            template = next(
                (
                    sheet
                    for sheet in sheets
                    if sheet.get("title") == template_tab
                    or str(sheet.get("title", "")).strip() == str(template_tab).strip()
                ),
                None,
            )
        if template is None:
            template = next(
                (
                    sheet
                    for sheet in sheets
                    if str(sheet.get("title", "")).strip().startswith(("Template", "WEB-DIAG-01", "SR_001"))
                ),
                None,
            )
        if template is None:
            requests = [{"addSheet": {"properties": {"title": tab_name}}}]
        else:
            duplicate = {"sourceSheetId": template["sheetId"], "newSheetName": tab_name}
            requests = [{"duplicateSheet": duplicate}]
            if clear_from_row is not None:
                grid = template["gridProperties"]
                row_count = grid["rowCount"]
                column_count = grid["columnCount"]
                clear_case_values = clear_from_row <= row_count
                if clear_case_values or column_count > 26:
                    # Commit the copy and value clearing together so retries can reuse the tab.
                    used_ids = {sheet["sheetId"] for sheet in sheets}
                    new_sheet_id = next(i for i in range(len(used_ids) + 1) if i not in used_ids)
                    duplicate["newSheetId"] = new_sheet_id
                if clear_case_values:
                    requests.append({"updateCells": {
                        "range": {
                            "sheetId": new_sheet_id,
                            "startRowIndex": clear_from_row - 1,
                            "endRowIndex": row_count,
                            "startColumnIndex": 0,
                            "endColumnIndex": min(column_count, 26),
                        },
                        "fields": "userEnteredValue",
                    }})
                if column_count > 26:
                    requests.append({"updateCells": {
                        "range": {
                            "sheetId": new_sheet_id,
                            "startRowIndex": 0,
                            "endRowIndex": row_count,
                            "startColumnIndex": 26,
                            "endColumnIndex": min(column_count, 45),
                        },
                        "fields": "userEnteredValue",
                    }})
        cached_metadata = self._metadata_cache.get(spreadsheet_id)
        try:
            response = self.batch_requests(spreadsheet_id, requests)
        except Exception:
            self._metadata_cache.pop(spreadsheet_id, None)
            raise
        reply = (response.get("replies") or [{}])[0]
        properties = reply.get("duplicateSheet", {}).get("properties") or reply.get("addSheet", {}).get("properties", {})
        if cached_metadata is not None:
            if properties:
                self._metadata_cache[spreadsheet_id] = [*cached_metadata, dict(properties)]
            else:
                self._metadata_cache.pop(spreadsheet_id, None)
        return {**properties, "created": True}

    def insert_row(self, spreadsheet_id: str, sheet_id: int, row_number: int) -> dict:
        body = {"requests": [{"insertDimension": {"range": {"sheetId": sheet_id, "dimension": "ROWS", "startIndex": row_number - 1, "endIndex": row_number}, "inheritFromBefore": True}}]}
        return self.request("POST", f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}:batchUpdate", body, replay_safe=False)

    def batch_requests(self, spreadsheet_id: str, requests: list[dict]) -> dict:
        if not requests:
            return {}
        repeatable = {"updateCells", "repeatCell", "copyPaste", "setDataValidation"}
        replay_safe = all(request.keys() <= repeatable for request in requests)
        mutates_metadata = any(request.keys() & self._METADATA_MUTATING_REQUESTS for request in requests)
        mutates_locale = any(
            {"locale", "*"} & {field.strip() for field in request["updateSpreadsheetProperties"].get("fields", "").split(",")}
            for request in requests if "updateSpreadsheetProperties" in request
        )
        try:
            return self.request(
                "POST", f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}:batchUpdate",
                {"requests": requests}, replay_safe=replay_safe,
            )
        finally:
            if mutates_metadata:
                self._metadata_cache.pop(spreadsheet_id, None)
            if mutates_locale:
                self._locale_cache.pop(spreadsheet_id, None)

    @staticmethod
    def copy_row_style_requests(
        sheet_id: int,
        source_row: int,
        start_row: int,
        end_row: int,
        end_col: int,
        include_validation: bool = True,
    ) -> list[dict]:
        if end_row < start_row:
            return []
        source = {
            "sheetId": sheet_id,
            "startRowIndex": source_row - 1,
            "endRowIndex": source_row,
            "startColumnIndex": 0,
            "endColumnIndex": end_col,
        }
        destination = {
            "sheetId": sheet_id,
            "startRowIndex": start_row - 1,
            "endRowIndex": end_row,
            "startColumnIndex": 0,
            "endColumnIndex": end_col,
        }
        requests = [{"copyPaste": {"source": source, "destination": destination, "pasteType": "PASTE_FORMAT", "pasteOrientation": "NORMAL"}}]
        if include_validation:
            requests.append({"copyPaste": {"source": source, "destination": destination, "pasteType": "PASTE_DATA_VALIDATION", "pasteOrientation": "NORMAL"}})
        return requests

    @staticmethod
    def set_hyperlink_request(sheet_id: int, row_number: int, col_index: int, uri: str | None) -> dict:
        if uri:
            return {
                "updateCells": {
                    "range": {
                        "sheetId": sheet_id,
                        "startRowIndex": row_number - 1,
                        "endRowIndex": row_number,
                        "startColumnIndex": col_index,
                        "endColumnIndex": col_index + 1,
                    },
                    "rows": [{"values": [{"textFormatRuns": [{"startIndex": 0, "format": {"link": {"uri": uri}}}]}]}],
                    "fields": "textFormatRuns",
                }
            }
        return {
            "updateCells": {
                "range": {
                    "sheetId": sheet_id,
                    "startRowIndex": row_number - 1,
                    "endRowIndex": row_number,
                    "startColumnIndex": col_index,
                    "endColumnIndex": col_index + 1,
                },
                "rows": [
                    {
                        "values": [
                            {
                                "textFormatRuns": [],
                                "userEnteredFormat": {
                                    "textFormat": {
                                        "underline": False,
                                        "foregroundColor": {"red": 0, "green": 0, "blue": 0},
                                    }
                                },
                            }
                        ]
                    }
                ],
                "fields": "textFormatRuns,userEnteredFormat.textFormat(underline,foregroundColor,link)",
            }
        }

    @staticmethod
    def clear_validation_request(sheet_id: int, row_number: int, col_index: int) -> dict:
        return {
            "setDataValidation": {
                "range": {
                    "sheetId": sheet_id,
                    "startRowIndex": row_number - 1,
                    "endRowIndex": row_number,
                    "startColumnIndex": col_index,
                    "endColumnIndex": col_index + 1,
                },
                "rule": None,
            }
        }
