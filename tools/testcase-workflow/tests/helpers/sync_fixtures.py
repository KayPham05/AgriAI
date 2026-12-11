from tests.helpers.fake_sheets import SyncSnapshotFixture

def make_style_sync_client(sheets_cfg):
    class FakeSyncClient(SyncSnapshotFixture):
        def __init__(self):
            self.requests_by_sid = {}
            self.updates_by_sid = {}

        def ensure_sheet(self, _sid, tab_name, _tpl=None, *, clear_from_row=None):
            ids = {"WEB-DIAG-01 Diagnosis": 101, "API-HEALTH-01 GET /api/health": 201}
            return {"sheetId": ids[tab_name], "title": tab_name, "created": False}

        def values(self, _sid, tab_name, a1="A:Z", **kwargs):
            screen_headers = [
                ["No.", "Main Category", "Sub Category", "Type", "Pre-Conditions", "Test Descriptions", "Steps", "Expected Result", "Testing result", "", "Remarks"],
                ["", "", "", "", "", "", "", "", "Chrome", "Excution"],
            ]
            api_headers = [
                ["ID", "Item", "Testcase Name", "Precondition", "Test data", "Request", "", "Expected", "", "DB", "Result", "Excution", "Note"],
                ["", "", "", "", "", "params", "body", "Status code", "Body"],
            ]
            if tab_name == "WEB-DIAG-01 Diagnosis":
                if a1 == "A13:K14":
                    return screen_headers
                rows = [[""] for _ in range(12)] + screen_headers
                rows.append(["WEB-PRED-01", "Prediction", "Diagnosis", "Function", "Ready", "Desc 1", "1. Open", "Exp 1", "Passed", "Auto", "ev1"])
                return rows
            if tab_name == "API-HEALTH-01 GET /api/health":
                if a1 == "A13:M14":
                    return api_headers
                rows = [[""] for _ in range(12)] + api_headers + [[""]]
                rows.append(["API-HEALTH-01", "Health check", "Health check", "Ready", "GET", "None", "None", "200 OK", "Healthy", "", "Passed", "Auto", "ev3"])
                return rows
            if tab_name == "Report":
                return [
                    ["", "Sheet Name", "Name", "Total Testcase", "Passed", "Failed", "Blocked", "Not run", "Auto", "Manual", "N/A", "UI", "Function", "Validate", "Status Testing", "Progress", "Remarks"],
                    [], [], [], [],
                    ["1", "WEB-DIAG-01 Diagnosis", "Diag", "2", "2", "0", "0", "0", "2", "0", "0"],
                    ["", "", "Total", "2", "2", "0", "0", "0", "2", "0", "0"],
                ]
            if tab_name == "Report bug":
                return [
                    ["No.", "Sheet name", "API name", "Total Testcase", "Passed", "Failed", "Blocked", "Not run", "Automation", "Manual", "N/A", "Status Testing", "Progress", "Remarks"],
                    [], [], [],
                    ["1", "API-HEALTH-01 GET /api/health", "GetHealth", "1", "1", "0", "0", "0", "1", "0", "0"],
                    ["", "", "Total", "1", "1", "0", "0", "0", "1", "0", "0"],
                ]
            return []

        def sheet_metadata(self, sid):
            if sid == sheets_cfg["screen"]["id"]:
                return [{"title": "Report", "sheetId": 0}, {"title": "WEB-DIAG-01 Diagnosis", "sheetId": 101}]
            return [{"title": "Report bug", "sheetId": 0}, {"title": "API-HEALTH-01 GET /api/health", "sheetId": 201}]

        def conditional_formats(self, sid):
            if sid == sheets_cfg["screen"]["id"]:
                return {
                    101: [
                        {"ranges": [{"sheetId": 101, "startRowIndex": 14, "endRowIndex": 16, "startColumnIndex": 8, "endColumnIndex": 9}]},
                        {"ranges": [{"sheetId": 101, "startRowIndex": 7, "endRowIndex": 8, "startColumnIndex": 8, "endColumnIndex": 9}]},
                    ]
                }
            return {}

        @staticmethod
        def delete_conditional_format_request(sheet_id, index):
            return {"deleteConditionalFormatRule": {"sheetId": sheet_id, "index": index}}

        @staticmethod
        def copy_row_style_requests(sheet_id, src, start, end, end_col, include_validation=True):
            return [{"copyPaste": {"sheetId": sheet_id, "src": src, "start": start, "end": end, "end_col": end_col, "include_validation": include_validation}}]

        @staticmethod
        def set_hyperlink_request(sheet_id, row_number, col_index, uri):
            return {"hyperlink": {"sheetId": sheet_id, "row": row_number, "uri": uri}}

        @staticmethod
        def clear_validation_request(*_args):
            return {"clearValidation": True}

        def clear(self, *_args):
            pass

        def batch_requests(self, sid, reqs):
            self.requests_by_sid.setdefault(sid, []).extend(reqs)

        def batch_update(self, sid, writes):
            self.updates_by_sid.setdefault(sid, []).extend(writes)

    return FakeSyncClient()
def make_local_sync_preserves_prior_auto_row_until_sheets_sync_succeeds():
    class FakeSyncClient(SyncSnapshotFixture):
        def __init__(self):
            self.updates = []
        def ensure_sheet(self, _sid, tab_name, _tpl=None, *, clear_from_row=None):
            return {"sheetId": 201, "title": tab_name, "created": False}
        def values(self, _sid, tab_name, a1="A:Z", **kwargs):
            if tab_name == "API-X-01 GET /api/x":
                headers = [
                    ["ID", "Item", "Testcase Name", "Precondition", "Test data", "Request", "", "Expected", "", "DB", "Result", "Excution", "Note"],
                    ["", "", "", "", "", "params", "body", "Status code", "Body"],
                ]
                if a1 == "A13:M14":
                    return headers
                rows = [[""] for _ in range(12)] + headers + [[""]]
                rows.append(["API-X-01", "Health", "Old auto name", "Old pre", "GET", "None", "None", "200 OK", "Old expected", "", "Passed", "Manual", "manual note"])
                return rows
            if tab_name == "Report bug":
                return [
                    ["No.", "Sheet name", "API name", "Total Testcase", "Passed", "Failed", "Blocked", "Not run", "Automation", "Manual", "N/A", "Status Testing", "Progress", "Remarks"],
                    [], [], [],
                    ["1", "API-X-01 GET /api/x", "GetX", "1", "1", "0", "0", "0", "0", "1", "0"],
                    ["", "", "Total", "1", "1", "0", "0", "0", "0", "1", "0"],
                ]
            return []
        def sheet_metadata(self, _sid):
            return [{"title": "Report bug", "sheetId": 0}, {"title": "API-X-01 GET /api/x", "sheetId": 201}]
        def conditional_formats(self, _sid):
            raise AssertionError("conditional_formats must not be queried when no screen tab is synced")
        def delete_conditional_format_request(self, *_args): return {}
        def copy_row_style_requests(self, *_args, **_kwargs): return []
        def set_hyperlink_request(self, *_args): return {"hyperlink": True}
        def clear_validation_request(self, *_args): return {"clearValidation": True}
        def clear(self, *_args): pass
        def batch_requests(self, *_args): pass
        def batch_update(self, _sid, writes):
            self.updates.extend(writes)

    return FakeSyncClient


def make_sync_reconstructs_previous_cases_from_git_when_state_empty_and_marks_deprecated_rows():
    class FakeSyncClient(SyncSnapshotFixture):
        def __init__(self):
            self.updates = []

        def ensure_sheet(self, _sid, tab_name, _tpl=None, *, clear_from_row=None):
            return {"sheetId": 201, "title": tab_name, "created": False}

        def values(self, _sid, tab_name, a1="A:Z", **kwargs):
            if tab_name in {"API-HEALTH-01 GET /api/health", "API-OLD-01 GET /api/old"}:
                headers = [
                    ["ID", "Item", "Testcase Name", "Precondition", "Test data", "Request", "", "Expected", "", "DB", "Result", "Excution", "Note"],
                    ["", "", "", "", "", "params", "body", "Status code", "Body"],
                ]
                if a1 == "A13:M14":
                    return headers
                rows = [[""] for _ in range(12)] + headers + [[""]]
                cid = "API-HEALTH-01" if "health" in tab_name else "API-OLD-01"
                evidence = "001\nReviewer evidence" if cid == "API-OLD-01" else "old"
                rows.append([cid, "Health", cid, "Ready", "GET", "None", "None", "200 OK", "Healthy", "", "Passed", "Auto", evidence])
                for written_tab, cell, values in self.updates:
                    if written_tab == tab_name and cell == "L16:L16":
                        rows[-1][11] = values[0][0]
                    elif written_tab == tab_name and cell == "M16:M16":
                        rows[-1][12] = values[0][0]
                return rows
            if tab_name == "Report bug":
                return [
                    ["No.", "Sheet name", "API name", "Total Testcase", "Passed", "Failed", "Blocked", "Not run", "Automation", "Manual", "N/A", "Status Testing", "Progress", "Remarks"],
                    [], [], [],
                    ["1", "API-HEALTH-01 GET /api/health", "GetHealth", "1", "1", "0", "0", "0", "1", "0", "0"],
                    ["", "", "Total", "1", "1", "0", "0", "0", "1", "0", "0"],
                ]
            return []

        def batch_tab_values(self, sid, tab_names, *, formulas=False):
            return {tab: self.values(sid, tab, formulas=formulas) for tab in tab_names}

        def sheet_metadata(self, _sid):
            return [
                {"title": "Report bug", "sheetId": 0},
                {"title": "API-HEALTH-01 GET /api/health", "sheetId": 201},
                {"title": "API-OLD-01 GET /api/old", "sheetId": 202},
            ]

        def insert_row(self, *_args):
            pass

        def copy_row_style_requests(self, *_args, **_kwargs):
            return []

        def set_hyperlink_request(self, *_args):
            return {"hyperlink": True}

        def clear_validation_request(self, *_args):
            return {"clearValidation": True}

        def clear(self, *_args):
            pass

        def batch_requests(self, *_args):
            pass

        def batch_update(self, _sid, writes):
            self.updates.extend(writes)

    return FakeSyncClient
