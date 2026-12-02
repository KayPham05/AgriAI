"""Verify API workbook publication and Manual E2E preservation."""

from collections import Counter
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from tcworkflow.registry import state as registry_state
from tcworkflow.runners.reports import parse_trx_case_results
from tcworkflow.sheets.client import SYNC_SNAPSHOT_TAB, SheetsClient
from tcworkflow.sheets.rows import DEPRECATED_CASE_PREFIX, MOVED_CASE_PREFIX
from tests.helpers.api_sheet_assertions import ApiSheetAssertions
from tests.helpers.fixtures import ApiSheetsHarness
from tests.helpers.manual_fixtures import (
    MANUAL_GID, MANUAL_IDS, MANUAL_TAB_NAME, MANUAL_TEMPLATE_ROW_LIMIT,
    detect_manual_execution_drift, evaluate_manual_default_formula, evaluate_manual_tab_summary,
    extend_manual_row_from_boundary, find_report_row_by_tab, find_report_total_row, validation_rules_for_row,
)


class ApiSheetSyncTests(ApiSheetAssertions, unittest.TestCase):
    def test_api_publication_journals_additions_preserves_manual_cells_and_is_idempotent(self):
        harness = ApiSheetsHarness()
        api_book, screen_book = harness.books[harness.api_sid], harness.books[harness.screen_sid]
        screen_report = screen_book["Report"]
        manual_row = find_report_row_by_tab(screen_report, MANUAL_TAB_NAME)
        manual_before = deepcopy(screen_book[MANUAL_TAB_NAME])
        manual_report_before = list(screen_report[manual_row - 1])
        manual_metadata_before = deepcopy(harness.manual_metadata_entry())
        manual_formatting_before = deepcopy((harness.manual_validations, harness.manual_basic_filter,
                                             harness.manual_conditional_formats, harness.manual_merges))
        old_tabs = {meta["title"]: meta["sheetId"] for meta in harness.metadata[harness.api_sid]}
        old_tab = "API-QA-01 GET /api/fixture"
        baseline_row = api_book[old_tab][15]
        self.assertEqual(baseline_row[7:9], ["400 Bad Request", "Previous response"])
        baseline_row[3], baseline_row[10] = "Reviewed manually", "Failed"
        registry = {case["id"]: case for case in harness.all_cases}
        previous = {"cases": {case["id"]: case for case in harness.prior_cases}, "pending": []}
        published = {"cases": registry, "pending": []}
        additions = registry.keys() - previous["cases"].keys()
        self.assertEqual(additions, {"API-QA-02", "API-QA-03"})
        first_publication = None
        load_snapshot = SheetsClient.load_sync_snapshot
        save_snapshot = SheetsClient.save_sync_snapshot

        with tempfile.TemporaryDirectory() as tmpdir:
            root = Path(tmpdir)
            artifact_dir, validated = self._write_ci_artifact(root, harness)
            self.assertEqual(validated["failed_cases"], [])
            ci_by_id = {case["id"]: case for case in validated["cases"]}
            self.assertFalse(set(MANUAL_IDS) & (registry.keys() | ci_by_id.keys()))
            for label, expected_snapshot in (("initial", previous), ("repeat", published)):
                with self.subTest(run=label):
                    tmp_state = root / label / "state.json"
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
                        gets = harness.run_sync(tmp_state)
                    self.assertEqual(snapshot_reads, [(harness.api_sid, expected_snapshot)])
                    if label == "initial":
                        journal, final = [call.args[2] for call in saves.call_args_list]
                        self.assertEqual(journal["cases"], previous["cases"])
                        self.assertCountEqual(journal["pending"], [registry[cid] for cid in additions])
                        self.assertEqual(final, published)
                    else:
                        saves.assert_not_called()

                    self.assertEqual(Counter(sid for sid, kind, _ in gets if kind == "metadata"),
                                     dict.fromkeys((harness.api_sid, harness.vp_sid, harness.screen_sid), 1))
                    self.assertFalse([kind for _, kind, _ in gets if any(r in kind for r in ("!A13:M14", "!A13:K14", "!A1:G2"))])
                    self.assertNotIn((harness.vp_sid, "locale"), {(sid, kind) for sid, kind, _ in gets})
                    self.assertEqual(sum(sid == harness.api_sid and kind == "values:batchGet" for sid, kind, _ in gets), 1)
                    self.assertLessEqual(len(gets), 14, gets)
                    rows = self._verify_contract_sheet(harness, ci_by_id)
                    self.assertEqual(api_book["Report bug"][4][1], old_tab)
                    self.assertEqual(rows["API-QA-01"][3], "Reviewed manually")
                    for cid in additions:
                        case = registry[cid]
                        self.assertEqual(rows[cid][:7], [cid, case["item"], case["name"], case["precondition"],
                                                         case["test_data"], case["params"], case["request_body"]])
                    for row in rows.values():
                        self.assertFalse(row[0].startswith(MOVED_CASE_PREFIX))
                        self.assertFalse(row[12].startswith(DEPRECATED_CASE_PREFIX))
                    per_tab, totals = self._check_api_dashboard_statuses(api_book)
                    self.assertEqual(per_tab[old_tab], {"Total": 2, "Passed": 2, "Not run": 0})
                    self.assertEqual(totals, {"Total": 3, "Passed": 3, "Not run": 0})
                    tabs = {meta["title"]: meta["sheetId"] for meta in harness.metadata[harness.api_sid]}
                    self.assertEqual({title: tabs[title] for title in old_tabs}, old_tabs)
                    if first_publication is None:
                        first_publication = deepcopy(rows), tabs
                    else:
                        self.assertEqual((rows, tabs), first_publication)
                    snapshot_meta = next(meta for meta in harness.metadata[harness.api_sid] if meta["title"] == SYNC_SNAPSHOT_TAB)
                    self.assertTrue(snapshot_meta["hidden"])
                    self.assertEqual(harness.make_client().load_sync_snapshot(harness.api_sid), published)
                    self.assertFalse(harness.manual_touched)
                    self.assertEqual(screen_book[MANUAL_TAB_NAME], manual_before)
                    manual_index = find_report_row_by_tab(screen_report, MANUAL_TAB_NAME)
                    self.assertEqual(screen_report[manual_index - 1], manual_report_before)
                    self.assertEqual(harness.hyperlinks[("Report", manual_index, 1)], f"#gid={MANUAL_GID}")
                    self.assertEqual(harness.manual_metadata_entry(), manual_metadata_before)
                    self.assertEqual((harness.manual_validations, harness.manual_basic_filter,
                                      harness.manual_conditional_formats, harness.manual_merges), manual_formatting_before)
                    total = find_report_total_row(screen_report)
                    self.assertEqual(screen_report[total - 1][3], f"=SUM(D6:D{total - 1})")
                    self.assertEqual(detect_manual_execution_drift(screen_book[MANUAL_TAB_NAME]), [])

    def test_api_results_in_one_tab_report_passed_and_blocked_independently(self):
        harness = ApiSheetsHarness()
        shared_cases = [case for case in harness.all_cases if case["id"] in {"API-QA-01", "API-QA-02"}]
        with tempfile.TemporaryDirectory() as tmpdir:
            root = Path(tmpdir)
            trx = root / "fixture.trx"
            trx.write_text("""<TestRun>
  <Results><UnitTestResult testId="existing" testName="Read fixture" outcome="Passed" /></Results>
  <TestDefinitions>
    <UnitTest id="existing"><TestMethod className="Fixture.ApiTests" name="ReadFixture" /></UnitTest>
  </TestDefinitions>
</TestRun>""", encoding="utf-8")
            results, _ = parse_trx_case_results(trx, shared_cases, "fixture", "2026-12-02", "api")
            self.assertEqual({result.id: result.status for result in results},
                             {"API-QA-01": "Passed", "API-QA-02": "Blocked"})
            state_path, _ = self._init_workspace(root, harness)
            with patch.object(registry_state, "STATE", state_path):
                for result in results:
                    registry_state.record_result(result)
            harness.run_sync(state_path)

        tab = "API-QA-01 GET /api/fixture"
        book = harness.books[harness.api_sid]
        self.assertEqual({row[0]: row[10] for row in book[tab][15:] if row and row[0]},
                         {"API-QA-01": "Passed", "API-QA-02": "Blocked"})
        counts, totals = self._check_api_dashboard_statuses(book)
        self.assertEqual(counts[tab], {"Total": 2, "Passed": 1, "Blocked": 1, "Not run": 0})
        self.assertEqual(totals, {"Total": 3, "Passed": 2, "Blocked": 1, "Not run": 0})

    def test_manual_execution_drift_is_reported_and_never_enrolled_into_automation(self):
        harness = ApiSheetsHarness()
        manual_tab = harness.books[harness.screen_sid][MANUAL_TAB_NAME]
        self.assertEqual(detect_manual_execution_drift(manual_tab), [])

        manual_tab[14][9] = "Auto"
        manual_tab[23][9] = "N/A"
        manual_tab[25][0], manual_tab[25][9] = "E2E-MAN-DRAFT", "Auto"  # Blank col C -> inactive draft

        drift = detect_manual_execution_drift(manual_tab)
        self.assertEqual(drift, [
            {"row": 15, "id": "E2E-DIAG-04", "expected": "Manual", "actual": "Auto"},
            {"row": 24, "id": "E2E-ADM-05", "expected": "Manual", "actual": "N/A"},
        ])
        drifted_ids = {entry["id"] for entry in drift}

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_state, validated = self._init_workspace(Path(tmpdir), harness)
            harness.run_sync(tmp_state)

            registry_ids = {case["id"] for case in harness.all_cases}
            artifact_ids = {case["id"] for case in validated["cases"]}
            snapshot = harness.make_client().load_sync_snapshot(harness.api_sid)
            saved_state = json.loads(tmp_state.read_text(encoding="utf-8"))
            for target in (registry_ids, artifact_ids, snapshot["cases"], saved_state["cases"], saved_state["latest_results"]):
                self.assertFalse(drifted_ids.intersection(target))
            self.assertEqual(set(snapshot["cases"]), registry_ids)
            self.assertEqual(harness.manual_touched, [])

    def test_report_preserves_manual_e2e_at_shifted_row_without_hardcoded_indices(self):
        extra_row = [
            "0", "Legacy Exploratory", "Kiểm thử bổ sung ngoài registry", "3", "3", "0", "0", "0",
            "0", "3", "0", "1", "1", "1", "Test Done", "100,00%", "legacy-exploratory-ev",
        ]
        harness = ApiSheetsHarness(extra_report_rows_before_manual=[extra_row])
        screen_report = harness.books[harness.screen_sid]["Report"]

        extra_before = find_report_row_by_tab(screen_report, "Legacy Exploratory")
        manual_before = find_report_row_by_tab(screen_report, MANUAL_TAB_NAME)
        total_before = find_report_total_row(screen_report)
        self.assertEqual((manual_before, total_before), (extra_before + 1, extra_before + 2))
        self.assertEqual(harness.hyperlinks[("Report", manual_before, 1)], f"#gid={MANUAL_GID}")
        manual_row_snapshot = list(screen_report[manual_before - 1])
        extra_row_snapshot = list(screen_report[extra_before - 1])

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_state, _ = self._init_workspace(Path(tmpdir), harness)
            harness.run_sync(tmp_state)
            harness.run_sync(tmp_state)

        self.assertEqual(harness.manual_touched, [])
        extra_after = find_report_row_by_tab(screen_report, "Legacy Exploratory")
        manual_after = find_report_row_by_tab(screen_report, MANUAL_TAB_NAME)
        total_after = find_report_total_row(screen_report)
        self.assertEqual((extra_after, manual_after, total_after), (extra_before, manual_before, total_before))
        self.assertEqual(screen_report[extra_after - 1], extra_row_snapshot)
        self.assertEqual(screen_report[manual_after - 1], manual_row_snapshot)
        self.assertEqual(harness.hyperlinks[("Report", manual_after, 1)], f"#gid={MANUAL_GID}")

        total_cells = screen_report[total_after - 1]
        for col_idx, col in enumerate(("D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N"), start=3):
            self.assertEqual(total_cells[col_idx], f"=SUM({col}6:{col}{total_after - 1})")
        self.assertEqual(total_cells[14:16], ["", f"=E{total_after}/D{total_after}"])
        pct_cells = screen_report[total_after]
        for col_idx, col in enumerate(("I", "J", "K", "L", "M", "N"), start=8):
            self.assertEqual(pct_cells[col_idx], f"=IFERROR({col}{total_after}/D{total_after};0)")

    def test_manual_11th_case_default_formulas_draft_row_and_row_100_101_boundary(self):
        harness = ApiSheetsHarness()

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_state, _ = self._init_workspace(Path(tmpdir), harness)
            harness.run_sync(tmp_state)

            manual_tab = harness.books[harness.screen_sid][MANUAL_TAB_NAME]
            screen_report = harness.books[harness.screen_sid]["Report"]

            # Enter ONLY columns A-H and L for E2E-MAN-11 on row 25, preserving default I25/J25 formulas
            manual_tab[24][0:8] = ["E2E-MAN-11", "Chẩn đoán", "Ca bổ sung", "Function", "Pre", "Desc 11", "1. Run", "Exp"]
            manual_tab[24][11] = "P2"
            self.assertEqual(manual_tab[24][8:10], ['=IF($A25="";"";"Not run")', '=IF($A25="";"";"Manual")'])
            self.assertEqual(evaluate_manual_default_formula(manual_tab[24][8], manual_tab[24], 25), "Not run")
            self.assertEqual(evaluate_manual_default_formula(manual_tab[24][9], manual_tab[24], 25), "Manual")

            # Partial-entry draft row (col A filled, col C blank): I26/J26 trigger on col A, excluded from C11
            manual_tab[25][0] = "E2E-MAN-DRAFT"
            self.assertEqual(manual_tab[25][2], "")
            self.assertEqual(manual_tab[25][8:10], ['=IF($A26="";"";"Not run")', '=IF($A26="";"";"Manual")'])
            self.assertEqual(evaluate_manual_default_formula(manual_tab[25][8], manual_tab[25], 26), "Not run")
            self.assertEqual(evaluate_manual_default_formula(manual_tab[25][9], manual_tab[25], 26), "Manual")

            summary = harness.refresh_manual_report_row()
            self.assertEqual((summary["total"], summary["passed"], summary["not_run"]), (11, 10, 1))
            self.assertEqual((summary["not_run_raw_cells"], summary["manual"], summary["active_manual"]), (2, 12, 11))
            self.assertEqual(detect_manual_execution_drift(manual_tab), [])

            harness.run_sync(tmp_state)

            self.assertEqual(harness.manual_touched, [])
            self.assertEqual(manual_tab[24][0], "E2E-MAN-11")
            self.assertEqual(manual_tab[24][8:10], ['=IF($A25="";"";"Not run")', '=IF($A25="";"";"Manual")'])
            self.assertEqual((manual_tab[25][0], manual_tab[25][2]), ("E2E-MAN-DRAFT", ""))

            manual_row = find_report_row_by_tab(screen_report, MANUAL_TAB_NAME)
            total_row = find_report_total_row(screen_report)
            self.assertEqual((screen_report[manual_row - 1][1], screen_report[manual_row - 1][3]), (MANUAL_TAB_NAME, "11"))
            self.assertEqual(screen_report[total_row - 1][3], f"=SUM(D6:D{total_row - 1})")
            report_tabs = [row[1] for row in screen_report[5:total_row - 1]]
            self.assertEqual(report_tabs.count(MANUAL_TAB_NAME), 1)
            for row in screen_report[5:total_row - 1]:
                if row[1] != MANUAL_TAB_NAME:
                    self.assertEqual(row[3], f"='{row[1]}'!C11")

            auto_total = sum(
                sum(1 for r in harness.books[harness.screen_sid][tab][14:]
                    if r and str(r[0]).strip() and len(r) > 2 and str(r[2]).strip())
                for tab in report_tabs if tab != MANUAL_TAB_NAME
            )
            manual_total = evaluate_manual_tab_summary(manual_tab)["total"]
            self.assertEqual(auto_total, sum(case["kind"] == "screen" for case in harness.all_cases))
            self.assertEqual(manual_total, 11)

            saved_state = json.loads(tmp_state.read_text(encoding="utf-8"))
            self.assertEqual(set(saved_state["cases"]), {case["id"] for case in harness.all_cases})
            self.assertNotIn("E2E-MAN-11", saved_state["cases"])
            self.assertNotIn("E2E-MAN-11", saved_state["latest_results"])
            self.assertNotIn("E2E-MAN-DRAFT", saved_state["latest_results"])

            # Row 100 vs row 101 boundary on fixture copy (Plan §2 item 4 & §5 line 94)
            self.assertEqual(len(manual_tab), MANUAL_TEMPLATE_ROW_LIMIT)
            self.assertEqual(manual_tab[99][8:10], ['=IF($A100="";"";"Not run")', '=IF($A100="";"";"Manual")'])
            self.assertEqual(evaluate_manual_default_formula(manual_tab[99][8], manual_tab[99], 100), "")
            self.assertEqual(evaluate_manual_default_formula(manual_tab[99][9], manual_tab[99], 100), "")
            row100_validations = validation_rules_for_row(harness.manual_validations, 100)
            self.assertEqual(set(row100_validations), {3, 8, 9, 11})

            manual_tab.append(["E2E-MAN-101", "Chẩn đoán", "Vượt biên 100", "Function", "Pre",
                               "Desc 101", "1. Run", "Exp", "", "", "", "P2"])
            self.assertEqual(len(manual_tab), 101)
            self.assertEqual(manual_tab[100][8:10], ["", ""])
            self.assertEqual(evaluate_manual_default_formula(manual_tab[100][8], manual_tab[100], 101), "")
            self.assertEqual(evaluate_manual_default_formula(manual_tab[100][9], manual_tab[100], 101), "")
            self.assertEqual(validation_rules_for_row(harness.manual_validations, 101), {})
            self.assertEqual(evaluate_manual_tab_summary(manual_tab)["total"], 12)
            self.assertEqual(
                detect_manual_execution_drift(manual_tab),
                [{"row": 101, "id": "E2E-MAN-101", "expected": "Manual", "actual": ""}],
            )

            extend_manual_row_from_boundary(manual_tab, harness.manual_validations, harness.manual_metadata_entry(), target_row=101)
            self.assertEqual(manual_tab[100][8:10], ['=IF($A101="";"";"Not run")', '=IF($A101="";"";"Manual")'])
            self.assertEqual(evaluate_manual_default_formula(manual_tab[100][8], manual_tab[100], 101), "Not run")
            self.assertEqual(evaluate_manual_default_formula(manual_tab[100][9], manual_tab[100], 101), "Manual")
            self.assertEqual(validation_rules_for_row(harness.manual_validations, 101), row100_validations)
            self.assertEqual(detect_manual_execution_drift(manual_tab), [])
            extended_summary = evaluate_manual_tab_summary(manual_tab)
            self.assertEqual((extended_summary["total"], extended_summary["active_manual"]), (12, 12))


if __name__ == "__main__":
    unittest.main()
