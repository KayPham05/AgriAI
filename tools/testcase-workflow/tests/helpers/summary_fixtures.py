from tests.helpers.fake_sheets import SummaryClientFixture

def make_update_summary_dashboard_assigns_distinct_rows_and_sums_updated_counts():
    class FakeClient(SummaryClientFixture):
        def __init__(self):
            super().__init__()
            self.copy_calls = []

        def values(self, *_args, **_kwargs):
            return [
                ["", "Sheet Name", "Name", "Total Testcase", "Passed", "Failed", "Blocked", "Not run", "Auto", "Manual", "N/A", "UI", "Function", "Validate", "Status Testing", "Progress", "Remarks"],
                [],
                [],
                [],
                [],
                ["", "", "", "", "", "", "", "", "", "", ""],
                ["", "", "", "", "", "", "", "", "", "", ""],
                ["", "", "Total", "0", "0", "0", "0", "0", "0", "0", "0"],
            ]

        def sheet_metadata(self, *_args):
            return [
                {"title": "Report", "sheetId": 10},
                {"title": "WEB-E2E-AUTH", "sheetId": 21},
                {"title": "WEB-E2E-ADMIN", "sheetId": 22},
            ]


        def copy_row_style_requests(self, sheet_id, src, start, end, end_col, include_validation=True):
            self.copy_calls.append((sheet_id, src, start, end, end_col, include_validation))
            return [{"copyPaste": {"destination": {"startRowIndex": start - 1, "endRowIndex": end}}}]

        def set_hyperlink_request(self, sheet_id, row_number, col_index, uri):
            return {"updateCells": {"row": row_number, "col": col_index, "uri": uri}}

    return FakeClient


def make_update_summary_dashboard_api_uses_live_formulas_skips_blank_gaps_and_preserves_existing_style():
    class FakeClient(SummaryClientFixture):
        def __init__(self):
            super().__init__()
            self.copy_calls = []

        def values(self, *_args, **_kwargs):
            return [
                ["No.", "Sheet name", "API name", "Total Testcase", "Passed", "Failed", "Blocked", "Not run", "Automation", "Manual", "N/A", "Status Testing", "Progress", "Remarks"],
                [],
                [],
                [],
                ["1", "[API001] POST/api/Voucher", "CreateVoucher", "111", "90", "17", "4", "0", "8", "100", "3"],
                [],
                ["9", "API-PRED-01 POST /api/predictions", "CreatePrediction", "3", "3", "0", "0", "0", "3", "0", "0"],
                ["", "", "Total", "114", "93", "17", "4", "0", "11", "100", "3"],
            ]

        def sheet_metadata(self, *_args):
            return [
                {"title": "Report bug", "sheetId": 0},
                {"title": "API-PRED-01 POST /api/predictions", "sheetId": 51},
                {"title": "API-HEALTH-01 GET /api/health", "sheetId": 52},
            ]

        def insert_row(self, _sid, _sheet_id, row_num):
            self.inserted = row_num


        def copy_row_style_requests(self, sheet_id, src, start, end, end_col, include_validation=True):
            self.copy_calls.append((sheet_id, src, start, end, end_col, include_validation))
            return [{"copyPaste": {"start": start, "end": end}}]

        def set_hyperlink_request(self, sheet_id, row_number, col_index, uri):
            return {"hyperlink": {"row": row_number, "uri": uri}}

        def clear_validation_request(self, *_args):
            return {"clearValidation": True}

    return FakeClient


def make_update_summary_list_populates_no_screen_and_valid_viewpoint_status():
    class FakeClient(SummaryClientFixture):
        def __init__(self):
            super().__init__()
            self.copy_calls = []

        def values(self, *_args, **_kwargs):
            return [
                ["No.", "Sheet name", "Screen", "Status", "Remarks"],
                ["1", "SR_001", "Màn hình cửa hàng", "Done", ""],
                [],
                ["9", "VP-API-01 Prediction Upload", "", "To do", "old", "", "", "stray"],
            ]

        def sheet_metadata(self, *_args):
            return [{"title": "Overview", "sheetId": 0}, {"title": "VP-API-01 Prediction Upload", "sheetId": 99}]


        def copy_row_style_requests(self, sheet_id, src, start, end, end_col, include_validation=True):
            self.copy_calls.append((sheet_id, src, start, end, end_col, include_validation))
            return []

        def set_hyperlink_request(self, sheet_id, row_number, col_index, uri):
            return {"hyperlink": {"row": row_number, "col": col_index, "uri": uri}}

    return FakeClient


def make_update_summary_dashboard_parses_vi_vn_thousands_separators_and_ignores_decimals():
    class FakeClient(SummaryClientFixture):
        def __init__(self, rows):
            super().__init__()
            self.rows = rows
        def values(self, *_args, **_kwargs):
            return self.rows
        def sheet_metadata(self, *_args):
            return [{"title": "Report bug", "sheetId": 0}]
        def insert_row(self, *_args): pass
        def copy_row_style_requests(self, *_args, **_kwargs): return []
        def set_hyperlink_request(self, *_args): return {}
        def clear_validation_request(self, *_args): return {}

    return FakeClient


def make_update_summary_list_uses_dynamic_mapping_bounds_and_preserves_legacy_notes_and_unmapped_columns(rows):
    class FakeClient(SummaryClientFixture):
        def __init__(self):
            super().__init__()
            self.read_ranges = []
        def values(self, _sid, _tab, a1, **_kwargs):
            self.read_ranges.append(a1)
            return [list(r) for r in rows]
        def sheet_metadata(self, *_args):
            return [{"title": "Overview", "sheetId": 0}, {"title": "VP-API-01 Prediction Upload", "sheetId": 99}]
        def copy_row_style_requests(self, sheet_id, src, start, end, end_col, include_validation=True):
            return [{"copyPaste": {"end_col": end_col}}]
        def set_hyperlink_request(self, sheet_id, row_number, col_index, uri):
            return {"hyperlink": {"row": row_number, "col": col_index, "uri": uri}}

    return FakeClient


def make_formula_separator_and_detail_summary_adapt_to_locale_and_custom_layout():
    class EnUsClient(SummaryClientFixture):
        def spreadsheet_locale(self, _sid):
            return "en_US"
        def values(self, *_args, **_kwargs):
            return [
                ["No.", "Sheet name", "API name", "Total Testcase", "Passed", "Failed", "Blocked", "Not run", "Automation", "Manual", "N/A", "Status Testing", "Progress", "Remarks"],
                [], [], [],
                ["1", "API-X-01", "GetX", "1", "1", "0", "0", "0", "1", "0", "0"],
                ["", "", "Total", "1", "1", "0", "0", "0", "1", "0", "0"],
            ]
        def sheet_metadata(self, *_args):
            return [{"title": "Report bug", "sheetId": 0}, {"title": "API-X-01", "sheetId": 77}]
        def clear_validation_request(self, *_args): return {}
        def copy_row_style_requests(self, *_args, **_kwargs): return []
        def set_hyperlink_request(self, *_args): return {}

    return EnUsClient
