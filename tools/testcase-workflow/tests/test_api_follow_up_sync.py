"""Verify the 52-to-86 API promotion on a fake workbook with a published snapshot."""

from collections import Counter
from copy import deepcopy
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from tcworkflow.registry import state as registry_state
from tcworkflow.registry.loader import load_cases
from tcworkflow.sheets.client import SYNC_SNAPSHOT_TAB, SheetsClient

from tests.helpers.api_sheet_assertions import ApiSheetAssertions
from tests.helpers.fixtures import FOLLOW_UP_ADDITIONS, FOLLOW_UP_TABS, SPLIT_API_CASES, ApiExpansionHarness
from tests.helpers.manual_fixtures import MANUAL_IDS, MANUAL_TAB_NAME, find_report_row_by_tab


class ApiFollowUpSyncTests(ApiSheetAssertions, unittest.TestCase):
    def test_follow_up_publishes_86_api_rows_twice_from_clean_local_state(self):
        current = [case for case in load_cases() if case["kind"] == "api"]
        harness = ApiExpansionHarness(target_api_cases=current, baseline_api_cases=SPLIT_API_CASES)
        api_book = harness.books[harness.api_sid]
        screen_book = harness.books[harness.screen_sid]
        previous_api_tabs = {case["tab"]: case["summary_name"] for case in SPLIT_API_CASES}
        expected_summary = previous_api_tabs | FOLLOW_UP_TABS
        expected_by_group = {name: set(suffixes) for name, suffixes in FOLLOW_UP_ADDITIONS.items()}
        for case in SPLIT_API_CASES:
            expected_by_group.setdefault(case["summary_name"], set()).add(case["id"].removeprefix("API-"))
        old_tabs = {meta["title"]: meta["sheetId"] for meta in harness.metadata[harness.api_sid]}
        previous = harness.make_client().load_sync_snapshot(harness.api_sid)
        self.assertEqual(previous, {"cases": {case["id"]: case for case in harness.prior_cases}, "pending": []})
        self.assertEqual((len(previous["cases"]), len(previous_api_tabs)), (95, 15))

        pred_tab = next(tab for tab, name in previous_api_tabs.items() if name == "CreatePrediction")
        edited_row = next(row for row in api_book[pred_tab][15:] if row[0] == "API-PRED-01")
        edited_row[3] = "Reviewed manually against the upload form"
        manual_before = deepcopy(screen_book[MANUAL_TAB_NAME])
        manual_report_before = list(screen_book["Report"][find_report_row_by_tab(screen_book["Report"], MANUAL_TAB_NAME) - 1])
        registry = {case["id"]: case for case in harness.all_cases}
        checked_reads = 0
        first_rows = None
        first_tabs = None
        published = {"cases": registry, "pending": []}
        expected_additions = {cid: case for cid, case in registry.items() if cid not in previous["cases"]}
        self.assertEqual(len(expected_additions), 34)
        expected_reads = (previous, published)
        load_snapshot = SheetsClient.load_sync_snapshot
        save_snapshot = SheetsClient.save_sync_snapshot
        with tempfile.TemporaryDirectory() as dir_path:
            root = Path(dir_path)
            artifact_dir, artifact = self._write_ci_artifact(root, harness, expected_count=131)
            self.assertEqual((artifact["case_count"], artifact["failed_cases"]), (131, []))
            ci_by_id = {case["id"]: case for case in artifact["cases"]}
            self.assertEqual(set(MANUAL_IDS) & (registry.keys() | ci_by_id.keys()), set())
            for number, expected_snapshot in enumerate(expected_reads, start=1):
                with self.subTest(sync_run=number):
                    tmp_state = root / f"sync-{number}" / "state.json"
                    self.assertFalse(tmp_state.exists())
                    with patch.object(registry_state, "STATE", tmp_state):
                        registry_state.import_results(artifact_dir)
                        imported = registry_state.load_state()
                    self.assertEqual(imported["cases"], {})
                    self.assertEqual(imported["latest_results"], ci_by_id)
                    snapshot_reads = []

                    def record_snapshot(client, sid):
                        snapshot = load_snapshot(client, sid)
                        snapshot_reads.append((sid, snapshot))
                        return snapshot

                    with (
                        patch.object(registry_state, "load_previous_cases_from_git", side_effect=AssertionError("Expected workbook snapshot")),
                        patch.object(SheetsClient, "load_sync_snapshot", autospec=True, side_effect=record_snapshot),
                        patch.object(SheetsClient, "save_sync_snapshot", autospec=True, side_effect=save_snapshot) as saves,
                    ):
                        reads = harness.run_sync(tmp_state)
                    self.assertEqual(snapshot_reads, [(harness.api_sid, expected_snapshot)])
                    if number == 1:
                        journal, final = [call.args[2] for call in saves.call_args_list]
                        self.assertEqual(journal["cases"], previous["cases"])
                        self.assertEqual({case["id"]: case for case in journal["pending"]}, expected_additions)
                        self.assertEqual(len(journal["pending"]), 34)
                        self.assertEqual(final, published)
                    else:
                        saves.assert_not_called()
                    checked_reads += len(reads)
                    self.assertLessEqual(len(reads), 30)
                    self.assertEqual(
                        Counter(sid for sid, kind, _ in reads if kind == "metadata"),
                        dict.fromkeys((harness.api_sid, harness.vp_sid, harness.screen_sid), 1),
                    )
                    rows = self._verify_contract_sheet(harness, expected_summary, registry, ci_by_id, expected_by_group)
                    self.assertEqual(len(rows), 86)
                    for cid, case in expected_additions.items():
                        self.assertEqual(rows[cid][:7], [
                            cid, case["item"], case["name"], case["precondition"],
                            case["test_data"], str(case["params"]), case["request_body"],
                        ], cid)
                    self.assertEqual(rows["API-PRED-01"][3], "Reviewed manually against the upload form")
                    per_tab, totals = self._check_api_dashboard_statuses(api_book)
                    self.assertEqual(totals, {"Total": 86, "Passed": 86, "Not run": 0})
                    for tab, name in expected_summary.items():
                        count = len(expected_by_group[name])
                        self.assertEqual(per_tab[tab], {"Total": count, "Passed": count, "Not run": 0})
                    tabs = {meta["title"]: meta["sheetId"] for meta in harness.metadata[harness.api_sid]}
                    self.assertEqual({title: tabs[title] for title in old_tabs}, old_tabs)
                    if first_rows is None:
                        first_rows, first_tabs = deepcopy(rows), tabs
                    else:
                        self.assertEqual(rows, first_rows)
                        self.assertEqual(tabs, first_tabs)
                    snapshot_meta = next(meta for meta in harness.metadata[harness.api_sid] if meta["title"] == SYNC_SNAPSHOT_TAB)
                    self.assertTrue(snapshot_meta["hidden"])
                    self.assertEqual(harness.make_client().load_sync_snapshot(harness.api_sid), published)
                    self.assertEqual(len(published["cases"]), 129)
                    self.assertEqual(screen_book[MANUAL_TAB_NAME], manual_before)
                    manual_idx = find_report_row_by_tab(screen_book["Report"], MANUAL_TAB_NAME)
                    self.assertEqual(screen_book["Report"][manual_idx - 1], manual_report_before)
                    self.assertEqual(harness.manual_touched, [])
        self.assertLess(checked_reads, 60)
