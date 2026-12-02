"""Regression tests for the opt-in Sheets publication markers."""

from copy import deepcopy
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from tcworkflow.sheets import sync as sheets_sync
from tcworkflow.sheets.client import SheetsClient
from tests.helpers.fixtures import ApiExpansionHarness


class SheetsPublicationTests(unittest.TestCase):
    def _prepare_publication(self, harness):
        client = harness.make_client()
        targets = [(harness.api_sid, "Report bug"), (harness.screen_sid, "Report")]
        for sid, tab in targets:
            dashboard = next(item for item in harness.metadata[sid] if item["title"] == tab)
            dashboard["gridProperties"]["columnCount"] = 45
            client.update(sid, tab, "AL1:AM2", [
                ["Lần publish hoàn tất", "previous"],
                ["Lượt ghi chưa xác nhận", ""],
            ], raw=True)
        return client, targets

    def test_failed_initial_marker_write_leaves_testcase_data_and_snapshot_untouched(self):
        harness = ApiExpansionHarness()
        client, targets = self._prepare_publication(harness)
        previous_snapshot = client.load_sync_snapshot(harness.api_sid)
        before = {sid: client.values(sid, tab) for sid, tab in targets}
        update = SheetsClient.update

        def reject_screen_marker(client, sid, tab, a1, values, **kwargs):
            if sid == harness.screen_sid and a1 == "AM2":
                raise RuntimeError("Screen marker write failed")
            return update(client, sid, tab, a1, values, **kwargs)

        with tempfile.TemporaryDirectory() as tmpdir:
            state_path = Path(tmpdir) / "state.json"
            with patch.object(SheetsClient, "update", autospec=True, side_effect=reject_screen_marker):
                with self.assertRaisesRegex(RuntimeError, "Screen marker write failed"):
                    harness.run_sync(state_path)
        self.assertEqual(client.load_sync_snapshot(harness.api_sid), previous_snapshot)
        for sid, tab in targets:
            self.assertEqual(client.values(sid, tab), before[sid])
            self.assertEqual(client.values(sid, tab, "AM1"), [["previous"]])

    def test_partial_workbook_write_keeps_both_publish_markers_pending_until_retry(self):
        harness = ApiExpansionHarness()
        client, targets = self._prepare_publication(harness)
        previous_snapshot = client.load_sync_snapshot(harness.api_sid)
        update_summary = sheets_sync.update_summary_dashboard
        seen_api = False

        def fail_after_api_summary(client, sid, *args):
            nonlocal seen_api
            update_summary(client, sid, *args)
            if sid == harness.api_sid:
                seen_api = True
                raise RuntimeError("Sync interrupted after API dashboard write")

        with tempfile.TemporaryDirectory() as tmpdir:
            state_path = Path(tmpdir) / "state.json"
            with patch.object(sheets_sync, "update_summary_dashboard", side_effect=fail_after_api_summary):
                with self.assertRaisesRegex(RuntimeError, "after API dashboard"):
                    harness.run_sync(state_path)
            self.assertTrue(seen_api)
            journal = client.load_sync_snapshot(harness.api_sid)
            self.assertEqual(journal["cases"], previous_snapshot["cases"])
            self.assertTrue(journal["pending"])
            for sid, tab in targets:
                marks = client.values(sid, tab, "AM1:AM2")
                self.assertEqual(marks[0], ["previous"])
                self.assertTrue(marks[1][0])

            harness.run_sync(state_path)
            self.assertEqual(client.load_sync_snapshot(harness.api_sid)["pending"], [])
            for sid, tab in targets:
                marks = client.values(sid, tab, "AM1:AM2")
                self.assertNotEqual(marks[0], ["previous"])
                self.assertEqual(marks[1], [""])

    def test_incomplete_publish_marker_setup_stops_before_sheet_writes(self):
        harness = ApiExpansionHarness()
        client = harness.make_client()
        dashboard = harness.metadata[harness.api_sid][0]
        dashboard["gridProperties"]["columnCount"] = 45
        client.update(harness.api_sid, dashboard["title"], "AL1:AM2", [
            ["Lần publish hoàn tất", "previous"],
            ["Lượt ghi chưa xác nhận", ""],
        ], raw=True)
        books_before = deepcopy(harness.books)
        with tempfile.TemporaryDirectory() as tmpdir:
            state_path = Path(tmpdir) / "state.json"
            with self.assertRaisesRegex(RuntimeError, "both workbooks"):
                harness.run_sync(state_path)
        self.assertEqual(harness.books, books_before)

    def test_publish_marker_waits_for_both_workbook_readbacks(self):
        harness = ApiExpansionHarness()
        client, destinations = self._prepare_publication(harness)

        update_summary = sheets_sync.update_summary_dashboard

        def update_then_corrupt(client, sid, *args):
            update_summary(client, sid, *args)
            if sid == harness.api_sid:
                client.update(sid, "API-PRED-01 POST /api/predictions", "K16", [["Corrupted status"]])

        with tempfile.TemporaryDirectory() as tmpdir:
            state_path = Path(tmpdir) / "state.json"
            with patch.object(sheets_sync, "update_summary_dashboard", side_effect=update_then_corrupt):
                with self.assertRaisesRegex(RuntimeError, "publish readback.*API-PRED-01"):
                    harness.run_sync(state_path)
            for sid, tab in destinations:
                marks = client.values(sid, tab, "AM1:AM2")
                self.assertEqual(marks[0], ["previous"])
                self.assertTrue(marks[1][0])

            harness.run_sync(state_path)
            for sid, tab in destinations:
                marks = client.values(sid, tab, "AM1:AM2")
                self.assertNotEqual(marks[0], ["previous"])
                self.assertTrue(all(not value for row in marks[1:] for value in row))
            self.assertEqual(client.load_sync_snapshot(harness.api_sid)["pending"], [])

    def test_publish_marker_retries_failed_screen_finalization(self):
        harness = ApiExpansionHarness()
        client, destinations = self._prepare_publication(harness)

        update = SheetsClient.update

        def fail_screen_finalization(client, sid, tab, a1, values, **kwargs):
            if sid == harness.screen_sid and a1 == "AM1:AM2":
                raise RuntimeError("Screen finalization failed")
            return update(client, sid, tab, a1, values, **kwargs)

        with tempfile.TemporaryDirectory() as tmpdir:
            state_path = Path(tmpdir) / "state.json"
            with patch.object(SheetsClient, "update", autospec=True, side_effect=fail_screen_finalization):
                with self.assertRaisesRegex(RuntimeError, "Screen finalization failed"):
                    harness.run_sync(state_path)
            api = client.values(harness.api_sid, "Report bug", "AM1:AM2")
            screen = client.values(harness.screen_sid, "Report", "AM1:AM2")
            self.assertNotEqual(api[0], ["previous"])
            self.assertEqual(api[1], [""])
            self.assertEqual(screen[0], ["previous"])
            self.assertTrue(screen[1][0])
            self.assertEqual(client.load_sync_snapshot(harness.api_sid)["pending"], [])

            harness.run_sync(state_path)
            for sid, tab in destinations:
                marks = client.values(sid, tab, "AM1:AM2")
                self.assertNotEqual(marks[0], ["previous"])
                self.assertEqual(marks[1], [""])
