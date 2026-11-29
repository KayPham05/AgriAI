"""Tests for AGRI-145 API expansion sync, GET budget, and Manual E2E preservation."""

from __future__ import annotations

from copy import deepcopy
import json
from pathlib import Path
import tempfile
from typing import Any
import unittest

from tcworkflow.registry import loader as registry_loader
from tcworkflow.sheets.rows import DEPRECATED_CASE_PREFIX, MOVED_CASE_PREFIX
from tcworkflow.registry.results import validate_results

from tests.helpers.manual_fixtures import MANUAL_GID, MANUAL_TAB_NAME, MANUAL_TEMPLATE_ROW_LIMIT, MANUAL_IDS, evaluate_manual_default_formula, evaluate_manual_tab_summary, detect_manual_execution_drift, find_report_row_by_tab, find_report_total_row, validation_rules_for_row, extend_manual_row_from_boundary
from tests.helpers.fixtures import ApiExpansionHarness

class ApiExpansionSyncTests(unittest.TestCase):
    def _init_workspace(self, tmp_root: Path, harness: ApiExpansionHarness) -> tuple[Path, dict[str, Any]]:
        ci_cases = harness.build_ci_cases()
        self.assertEqual(len(ci_cases), 59)
        artifact_dir = tmp_root / "artifacts"
        artifact_dir.mkdir()
        (artifact_dir / "results.json").write_text(json.dumps({"cases": ci_cases}), encoding="utf-8")
        expected_ids = {c["id"] for c in harness.all_cases if c.get("runner")} | {"RUN-api", "RUN-screen", "RUN-playwright"}
        validated = validate_results(artifact_dir, expected_ids)
        tmp_state = tmp_root / "state.json"
        tmp_state.write_text(json.dumps({
            "schema_version": 2, "cases": {}, "latest_results": {c["id"]: c for c in ci_cases}, "runs": [],
        }), encoding="utf-8")
        return tmp_state, validated

    def test_api_expansion_reuses_metadata_and_buffer_is_idempotent_and_preserves_manual_e2e(self):
        harness = ApiExpansionHarness()
        self.assertEqual((len(harness.all_cases), len(harness.prior_cases)), (57, 47))

        screen_report = harness.books[harness.screen_sid]["Report"]
        manual_row_before = find_report_row_by_tab(screen_report, MANUAL_TAB_NAME)
        manual_gid = harness.manual_metadata_entry()["sheetId"]
        self.assertEqual(manual_gid, MANUAL_GID)
        self.assertEqual(harness.hyperlinks[("Report", manual_row_before, 1)], f"#gid={MANUAL_GID}")

        manual_before = {
            "rows": deepcopy(harness.books[harness.screen_sid][MANUAL_TAB_NAME]),
            "report_row": list(screen_report[manual_row_before - 1]),
            "gid": manual_gid,
            "validations": deepcopy(harness.manual_validations),
            "basicFilter": deepcopy(harness.manual_basic_filter),
            "conditionalFormats": deepcopy(harness.manual_conditional_formats),
            "merges": deepcopy(harness.manual_merges),
        }

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_state, validated = self._init_workspace(Path(tmpdir), harness)
            self.assertEqual((validated["case_count"], validated["failed_cases"]), (59, []))
            self.assertEqual(set(MANUAL_IDS) & {c["id"] for c in validated["cases"]}, set())

            run1_gets = harness.run_sync(tmp_state)
            run2_gets = harness.run_sync(tmp_state)

            for label, gets in (("run1", run1_gets), ("run2", run2_gets)):
                meta_by_sid = {sid: sum(1 for s, kind, _ in gets if s == sid and kind == "metadata")
                               for sid in (harness.api_sid, harness.vp_sid, harness.screen_sid)}
                self.assertEqual(meta_by_sid, {harness.api_sid: 1, harness.vp_sid: 1, harness.screen_sid: 1}, f"{label}: {meta_by_sid}")
                header_gets = [g for g in gets if any(r in g[1] for r in ("!A13:M14", "!A13:K14", "!A1:G2"))]
                self.assertEqual(header_gets, [], f"{label} redundant header GETs: {header_gets}")
                vp_locale_gets = [g for g in gets if g[0] == harness.vp_sid and g[1] == "locale"]
                self.assertEqual(vp_locale_gets, [], f"{label} unexpected viewpoint locale GETs: {vp_locale_gets}")
                self.assertLessEqual(len(gets), 34, f"{label} GET count: {len(gets)}")
                self.assertLess(len(gets), 60)

            api_tabs = [p["title"] for p in harness.metadata[harness.api_sid] if p["title"].startswith("API-")]
            self.assertEqual(len(api_tabs), 7)
            api_ids = []
            for tab in api_tabs:
                for row in harness.books[harness.api_sid][tab][15:]:
                    if row and str(row[0]).strip():
                        api_ids.append(str(row[0]).strip())
                        self.assertFalse(str(row[0]).startswith(MOVED_CASE_PREFIX))
                        self.assertFalse(str(row[12]).startswith(DEPRECATED_CASE_PREFIX))
            self.assertEqual((len(api_ids), len(set(api_ids))), (14, 14))

            report_bug = harness.books[harness.api_sid]["Report bug"]
            api_total_row = find_report_total_row(report_bug, data_start_row=5)
            summary_entries = [(row[1], row[2]) for row in report_bug[4:api_total_row - 1]]
            self.assertEqual(summary_entries, [
                ("API-PRED-01 POST /api/predictions", "CreatePrediction"),
                ("API-HEALTH-01 GET /api/health", "GetHealth"),
                ("API-AUTH-01 POST /api/auth/login", "Login"),
                ("API-AUTH-02 GET /api/auth/me", "GetMe"),
                ("API-ADMIN-01 PUT /api/admin/users/{id}/role", "AdminAuthorization"),
                ("API-GUEST-SAVE-01 POST /api/predictions/guest/save", "GuestSave"),
                ("API-HIST-01 GET /api/predictions", "PredictionHistory"),
            ])
            self.assertEqual(report_bug[api_total_row - 1][2:4], ["Total", f"=SUM(D5:D{api_total_row - 1})"])
            for row_idx, (tab_title, _) in enumerate(summary_entries, start=5):
                expected_gid = next(p["sheetId"] for p in harness.metadata[harness.api_sid] if p["title"] == tab_title)
                self.assertEqual(harness.hyperlinks[("Report bug", row_idx, 1)], f"#gid={expected_gid}")

            published_snap = harness.make_client().load_sync_snapshot(harness.api_sid)
            self.assertEqual((len(published_snap["cases"]), published_snap["pending"]), (57, []))
            self.assertEqual(set(published_snap["cases"]) & set(MANUAL_IDS), set())

            manual_row_after = find_report_row_by_tab(screen_report, MANUAL_TAB_NAME)
            total_row_after = find_report_total_row(screen_report)
            self.assertEqual(harness.manual_touched, [])
            self.assertEqual(harness.books[harness.screen_sid][MANUAL_TAB_NAME], manual_before["rows"])
            self.assertEqual(screen_report[manual_row_after - 1], manual_before["report_row"])
            self.assertEqual(harness.hyperlinks[("Report", manual_row_after, 1)], f"#gid={MANUAL_GID}")
            self.assertEqual(harness.manual_metadata_entry()["sheetId"], manual_before["gid"])
            self.assertEqual(harness.manual_validations, manual_before["validations"])
            self.assertEqual(harness.manual_basic_filter, manual_before["basicFilter"])
            self.assertEqual(harness.manual_conditional_formats, manual_before["conditionalFormats"])
            self.assertEqual(harness.manual_merges, manual_before["merges"])
            self.assertEqual(screen_report[total_row_after - 1][3], f"=SUM(D6:D{total_row_after - 1})")
            self.assertEqual(detect_manual_execution_drift(harness.books[harness.screen_sid][MANUAL_TAB_NAME]), [])

    def test_manual_execution_drift_is_reported_and_never_enrolled_into_automation(self):
        harness = ApiExpansionHarness()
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

            cases_cfg_ids = {c["id"] for c in registry_loader.load_cases()}
            loaded_case_ids = {c["id"] for c in registry_loader.load_cases()}
            groups_cfg = json.loads((registry_loader.CONFIG / "test-groups.json").read_text(encoding="utf-8"))["groups"]
            grouped_ids = {cid for g in groups_cfg.values() for cid in g.get("case_ids", [])}
            artifact_ids = {c["id"] for c in validated["cases"]}
            published_snap = harness.make_client().load_sync_snapshot(harness.api_sid)
            saved_state = json.loads(tmp_state.read_text(encoding="utf-8"))

            for target in (cases_cfg_ids, loaded_case_ids, grouped_ids, artifact_ids,
                           set(published_snap["cases"]), set(saved_state["cases"]), set(saved_state["latest_results"])):
                self.assertEqual(drifted_ids & target, set())
            self.assertEqual((len(published_snap["cases"]), validated["case_count"]), (57, 59))
            self.assertEqual(harness.manual_touched, [])

    def test_report_preserves_manual_e2e_at_shifted_row_without_hardcoded_indices(self):
        extra_row = [
            "0", "Legacy Exploratory", "Kiểm thử bổ sung ngoài registry", "3", "3", "0", "0", "0",
            "0", "3", "0", "1", "1", "1", "Test Done", "100,00%", "legacy-exploratory-ev",
        ]
        harness = ApiExpansionHarness(extra_report_rows_before_manual=[extra_row])
        screen_report = harness.books[harness.screen_sid]["Report"]

        extra_before = find_report_row_by_tab(screen_report, "Legacy Exploratory")
        manual_before = find_report_row_by_tab(screen_report, MANUAL_TAB_NAME)
        total_before = find_report_total_row(screen_report)
        self.assertEqual((extra_before, manual_before, total_before), (16, 17, 18))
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
        self.assertEqual((extra_after, manual_after, total_after), (16, 17, 18))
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
        harness = ApiExpansionHarness()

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
            self.assertEqual((auto_total, manual_total, auto_total + manual_total), (42, 11, 53))

            saved_state = json.loads(tmp_state.read_text(encoding="utf-8"))
            self.assertEqual(len(saved_state["cases"]), 57)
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
