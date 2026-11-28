"""The preservation fixture must notice formatting as well as value mutations."""

import unittest

from tests.helpers.fixtures import ApiExpansionHarness
from tests.helpers.manual_fixtures import MANUAL_GID, MANUAL_TAB_NAME, find_report_row_by_tab


class ManualPreservationObserverTests(unittest.TestCase):
    def test_structural_requests_on_manual_report_row_are_observed(self):
        for operation in ("repeatCell", "setDataValidation", "copyPaste", "deleteDimension"):
            with self.subTest(operation=operation):
                harness = ApiExpansionHarness()
                row = find_report_row_by_tab(harness.books[harness.screen_sid]["Report"], MANUAL_TAB_NAME)
                target = {"sheetId": 0, "startRowIndex": row - 1, "endRowIndex": row,
                          "startColumnIndex": 0, "endColumnIndex": 17}
                payloads = {
                    "repeatCell": {"range": target, "cell": {"userEnteredFormat": {
                        "backgroundColor": {"red": 1},
                    }}, "fields": "userEnteredFormat.backgroundColor"},
                    "setDataValidation": {"range": target, "rule": {"condition": {
                        "type": "ONE_OF_LIST", "values": [{"userEnteredValue": "Auto"}],
                    }, "strict": True}},
                    "copyPaste": {"source": {**target, "startRowIndex": 0, "endRowIndex": 1},
                                  "destination": target, "pasteType": "PASTE_FORMAT"},
                    "deleteDimension": {"range": {"sheetId": 0, "dimension": "ROWS",
                                                   "startIndex": row - 1, "endIndex": row}},
                }
                payload = payloads[operation]
                harness.make_client().batch_requests(harness.screen_sid, [{operation: payload}])
                self.assertTrue(harness.manual_touched, f"{operation} silently touched Manual E2E Report row")

    def test_manual_tab_properties_are_observed_even_when_nested_in_properties(self):
        harness = ApiExpansionHarness()
        harness.make_client().batch_requests(harness.screen_sid, [{"updateSheetProperties": {
            "properties": {"sheetId": MANUAL_GID, "title": "Renamed Manual"}, "fields": "title",
        }}])
        self.assertTrue(harness.manual_touched, "renaming Manual E2E was not observed")

    def test_unrelated_report_rows_do_not_trigger_manual_mutation(self):
        harness = ApiExpansionHarness()
        row = find_report_row_by_tab(harness.books[harness.screen_sid]["Report"], MANUAL_TAB_NAME)
        harness.make_client().batch_requests(harness.screen_sid, [{"repeatCell": {"range": {
            "sheetId": 0, "startRowIndex": row, "endRowIndex": row + 1,
            "startColumnIndex": 0, "endColumnIndex": 17,
        }}}])
        self.assertEqual(harness.manual_touched, [])
