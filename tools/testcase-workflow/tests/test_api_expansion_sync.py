"""Tests for AGRI-145 API expansion sync, GET budget, and Manual E2E preservation."""

from __future__ import annotations

from collections import Counter
from copy import deepcopy
import json
from pathlib import Path
import tempfile
from typing import Any
import unittest

from tcworkflow.registry import loader as registry_loader
from tcworkflow.runners.reports import parse_trx_case_results
from tcworkflow.sheets.client import SYNC_SNAPSHOT_TAB
from tcworkflow.sheets.rows import DEPRECATED_CASE_PREFIX, MOVED_CASE_PREFIX
from tcworkflow.registry.results import validate_results

from tests.helpers.manual_fixtures import MANUAL_GID, MANUAL_TAB_NAME, MANUAL_TEMPLATE_ROW_LIMIT, MANUAL_IDS, evaluate_manual_default_formula, evaluate_manual_tab_summary, detect_manual_execution_drift, find_report_row_by_tab, find_report_total_row, validation_rules_for_row, extend_manual_row_from_boundary
from tests.helpers.fixtures import ACCEPTANCE_API_CASES, ApiExpansionHarness, PUBLISHED_API_SUMMARY

ACCEPTANCE_API_SUMMARY = {
    **PUBLISHED_API_SUMMARY,
    "API-HEALTH-03 GET /api/health/deps": "DependencyHealth",
    "API-RESET-01 POST /api/auth/reset-password": "ResetPassword",
    "API-IMAGE-01 GET /api/predictions/{id}/images/{imageId}": "PrivateImage",
    "API-HIST-05 DELETE /api/predictions/{id}": "DeletePrediction",
    "API-CATALOG-01 DELETE /api/admin/catalog/{kind}/{id}": "DeleteCatalog",
    "API-PROFILE-01 POST /api/agricultural-profiles": "CreateProfile",
    "API-PROFILE-02 GET /api/agricultural-profiles/{id}": "ProfileAccess",
    "API-KNOW-01 GET /api/knowledge-documents/{id}": "PublicKnowledge",
}
ACCEPTANCE_ID_SUFFIXES = {
    "CreatePrediction": {"PRED-01", "PRED-02", "PRED-03", "PRED-04", "PRED-GUEST-01",
                         "PRED-06", "PRED-07", "PRED-08", "PRED-09", "PRED-10", "PRED-11"},
    "GetHealth": {"HEALTH-01", "HEALTH-02"},
    "Login": {"AUTH-01", "AUTH-03", "AUTH-04", "AUTH-05", "AUTH-06"},
    "GetMe": {"AUTH-02"},
    "AdminAuthorization": {"ADMIN-01", "ADMIN-02", "ADMIN-03", "ADMIN-04", "ADMIN-05"},
    "GuestSave": {"GUEST-SAVE-01", "GUEST-SAVE-02", "GUEST-SAVE-03"},
    "PredictionHistory": {"HIST-01", "HIST-02", "HIST-03", "HIST-04"},
    "DependencyHealth": {"HEALTH-03"},
    "ResetPassword": {"RESET-01", "RESET-02", "RESET-03"},
    "PrivateImage": {"IMAGE-01"},
    "DeletePrediction": {"HIST-05"},
    "DeleteCatalog": {"CATALOG-01", "CATALOG-02"},
    "CreateProfile": {"PROFILE-01", "PROFILE-04"},
    "ProfileAccess": {"PROFILE-02", "PROFILE-03"},
    "PublicKnowledge": {"KNOW-01"},
}
SPLIT_ADDITIONS = {
    "DependencyHealth": {"HEALTH-05", "HEALTH-06"},
    "ProfileAccess": {"PROFILE-05"},
    "AdminAuthorization": {"ADMIN-06", "ADMIN-07"},
    "GuestSave": {"GUEST-SAVE-05"},
    "CreatePrediction": {"PRED-12", "PRED-13"},
}
SPLIT_ID_SUFFIXES = {
    name: suffixes | SPLIT_ADDITIONS.get(name, set())
    for name, suffixes in ACCEPTANCE_ID_SUFFIXES.items()
}
SPLIT_ORIGINAL_IDS = {
    "API-HEALTH-03", "API-PROFILE-03", "API-ADMIN-01", "API-ADMIN-03",
    "API-GUEST-SAVE-02", "API-PRED-08", "API-PRED-10",
}


class ApiExpansionSyncTests(unittest.TestCase):
    def _init_workspace(self, tmp_root: Path, harness: ApiExpansionHarness,
                        expected_count: int = 59) -> tuple[Path, dict[str, Any]]:
        ci_cases = harness.build_ci_cases()
        self.assertEqual(len(ci_cases), expected_count)
        artifact_dir = tmp_root / "artifacts"
        artifact_dir.mkdir()
        (artifact_dir / "results.json").write_text(json.dumps({"cases": ci_cases}), encoding="utf-8")
        expected_ids = {c["id"] for c in harness.all_cases if c.get("runner")} | {"RUN-api", "RUN-screen", "RUN-playwright"}
        validated = validate_results(artifact_dir, expected_ids, exact_ids=True)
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

    def test_four_and_fourteen_api_baselines_publish_all_contract_cases_twice(self):
        for baseline in (4, 14):
            with self.subTest(baseline=baseline), tempfile.TemporaryDirectory() as tmp_dir:
                self._verify_contract_promotion(baseline, Path(tmp_dir))

    def _verify_contract_promotion(self, baseline: int, tmp_root: Path):
        harness = ApiExpansionHarness(prior_api_count=baseline, target_api_cases=ACCEPTANCE_API_CASES)
        api_book = harness.books[harness.api_sid]
        pred_tab = "API-PRED-01 POST /api/predictions"
        pred_row = next(row for row in api_book[pred_tab][15:] if row[0] == "API-PRED-01")
        old_design = pred_row[7:9]
        self.assertEqual(old_design[0], "400 Bad Request (4xx contract)")
        manually_edited_precondition = "Verified by reviewer on the upload form"
        pred_row[3] = manually_edited_precondition
        pred_row[10] = "Failed"

        report = api_book["Report bug"]
        original_total = find_report_total_row(report, data_start_row=5)
        baseline_overview = dict(row[1:3] for row in report[4:original_total - 1])
        self.assertEqual(len(baseline_overview), {4: 2, 14: 7}[baseline])
        self.assertEqual(sum(len(api_book[tab][15:]) for tab in baseline_overview), baseline)
        before_sheets = {meta["title"]: meta["sheetId"] for meta in harness.metadata[harness.api_sid]}
        manual_before = deepcopy(harness.books[harness.screen_sid][MANUAL_TAB_NAME])
        screen_report_before = harness.books[harness.screen_sid]["Report"]
        manual_row_before = list(screen_report_before[find_report_row_by_tab(screen_report_before, MANUAL_TAB_NAME) - 1])

        state_path, validated = self._init_workspace(tmp_root, harness, expected_count=89)
        self.assertEqual((validated["case_count"], validated["failed_cases"]), (89, []))
        registry = {case["id"]: case for case in harness.all_cases}
        ci_by_id = {case["id"]: case for case in validated["cases"]}
        self.assertEqual(set(MANUAL_IDS) & (registry.keys() | ci_by_id.keys()), set())

        read_counts = Counter()
        published_api_rows = None
        for run in (1, 2):
            with self.subTest(sync_run=run):
                gets = harness.run_sync(state_path)
                reads = Counter(sid for sid, _, _ in gets)
                self.assertEqual(set(reads), {harness.api_sid, harness.vp_sid, harness.screen_sid})
                self.assertLessEqual(sum(reads.values()), 30, dict(reads))
                self.assertEqual(Counter(sid for sid, kind, _ in gets if kind == "metadata"),
                                 {harness.api_sid: 1, harness.vp_sid: 1, harness.screen_sid: 1})
                read_counts.update(reads)

                current_api_rows = self._verify_contract_sheet(harness, ACCEPTANCE_API_SUMMARY, registry, ci_by_id)
                fixed = current_api_rows["API-PRED-01"]
                self.assertNotEqual(fixed[7:9], old_design)
                self.assertEqual(fixed[3], manually_edited_precondition)
                if published_api_rows is not None:
                    self.assertEqual(current_api_rows, published_api_rows)
                published_api_rows = deepcopy(current_api_rows)
                self.assertEqual(dict(row[1:3] for row in report[4:original_total - 1]), baseline_overview)

                snapshot = harness.make_client().load_sync_snapshot(harness.api_sid)
                self.assertEqual(snapshot, {"cases": registry, "pending": []})
                self.assertEqual(set(MANUAL_IDS) & snapshot["cases"].keys(), set())
                self.assertEqual(harness.books[harness.screen_sid][MANUAL_TAB_NAME], manual_before)
                screen_report = harness.books[harness.screen_sid]["Report"]
                manual_index = find_report_row_by_tab(screen_report, MANUAL_TAB_NAME)
                self.assertEqual(screen_report[manual_index - 1], manual_row_before)
                self.assertEqual(harness.hyperlinks[("Report", manual_index, 1)], f"#gid={MANUAL_GID}")
                self.assertEqual(harness.manual_touched, [])
                for meta in harness.metadata[harness.api_sid]:
                    if meta["title"] in before_sheets:
                        self.assertEqual(meta["sheetId"], before_sheets[meta["title"]])

        self.assertLess(sum(read_counts.values()), 60, dict(read_counts))

    def test_split_sync_publishes_52_rows_twice_from_clean_local_state(self):
        current = [case for case in registry_loader.load_cases() if case["kind"] == "api"]
        harness = ApiExpansionHarness(target_api_cases=current, baseline_api_cases=ACCEPTANCE_API_CASES)
        api_book = harness.books[harness.api_sid]
        tab_names = ACCEPTANCE_API_SUMMARY.keys()
        before_tabs = {meta["title"]: meta["sheetId"] for meta in harness.metadata[harness.api_sid]}
        before_rows = {row[0]: deepcopy(row) for tab in tab_names for row in api_book[tab][15:] if row and row[0]}
        manual_before = deepcopy(harness.books[harness.screen_sid][MANUAL_TAB_NAME])
        split_ids = {f"API-{suffix}" for suffixes in SPLIT_ADDITIONS.values() for suffix in suffixes}
        self.assertEqual(len(before_rows), 44)
        self.assertEqual({case["id"] for case in current} - before_rows.keys(), split_ids)
        registry = {case["id"]: case for case in harness.all_cases}
        observed = None
        for run in (1, 2):
            with self.subTest(run=run), tempfile.TemporaryDirectory() as tmp_dir:
                state_path, validated = self._init_workspace(Path(tmp_dir), harness, expected_count=97)
                self.assertEqual((validated["case_count"], validated["failed_cases"]), (97, []))
                ci_by_id = {case["id"]: case for case in validated["cases"]}
                harness.run_sync(state_path)
                rows = self._verify_contract_sheet(harness, ACCEPTANCE_API_SUMMARY, registry, ci_by_id, SPLIT_ID_SUFFIXES)
                for case_id in split_ids | SPLIT_ORIGINAL_IDS:
                    case = registry[case_id]
                    self.assertEqual(rows[case_id][:7], [
                        case_id, case["item"], case["name"], case["precondition"],
                        case["test_data"], str(case["params"]), case["request_body"],
                    ], case_id)
                    if case_id in SPLIT_ORIGINAL_IDS:
                        self.assertNotEqual(rows[case_id][2], before_rows[case_id][2], case_id)
                _, totals = self._check_api_dashboard_statuses(api_book)
                self.assertEqual(totals, {"Passed": 52})
                if observed is not None:
                    self.assertEqual(rows, observed)
                observed = deepcopy(rows)
                self.assertEqual({meta["title"]: meta["sheetId"] for meta in harness.metadata[harness.api_sid]}, before_tabs)
                hidden = next(meta for meta in harness.metadata[harness.api_sid] if meta["title"] == SYNC_SNAPSHOT_TAB)
                self.assertTrue(hidden["hidden"])
                snapshot = harness.make_client().load_sync_snapshot(harness.api_sid)
                self.assertEqual(snapshot, {"cases": registry, "pending": []})
                self.assertEqual(len(snapshot["cases"]), 95)
                self.assertEqual(set(MANUAL_IDS) & (registry.keys() | ci_by_id.keys()), set())
                self.assertEqual(harness.books[harness.screen_sid][MANUAL_TAB_NAME], manual_before)
                self.assertEqual(harness.manual_touched, [])

    def test_split_profile_results_report_passed_and_blocked_independently(self):
        current = [case for case in registry_loader.load_cases() if case["kind"] == "api"]
        harness = ApiExpansionHarness(target_api_cases=current, baseline_api_cases=ACCEPTANCE_API_CASES)
        profile_cases = [case for case in current if case["id"] in {"API-PROFILE-03", "API-PROFILE-05"}]
        with tempfile.TemporaryDirectory() as tmp_dir:
            root = Path(tmp_dir)
            trx = root / "profile.trx"
            trx.write_text("""<TestRun>
  <Results>
    <UnitTestResult testId="foreign-user" testName="Foreign user denies profile access" outcome="Passed" />
  </Results>
  <TestDefinitions>
    <UnitTest id="foreign-user">
      <TestMethod className="AgriVision.ApiTests.Controllers.AgriculturalProfilesControllerTests"
                  name="OtherUser_CannotReadChangeOrDeleteProfile" />
    </UnitTest>
  </TestDefinitions>
</TestRun>""", encoding="utf-8")
            results, _ = parse_trx_case_results(trx, profile_cases, "profile-fixture", "2026-12-01", "api")
            by_id = {case.id: case for case in results}
            self.assertEqual({cid: result.status for cid, result in by_id.items()},
                             {"API-PROFILE-03": "Passed", "API-PROFILE-05": "Blocked"})
            state_path, _ = self._init_workspace(root, harness, expected_count=97)
            state = json.loads(state_path.read_text(encoding="utf-8"))
            for cid, result in by_id.items():
                state["latest_results"][cid].update(status=result.status, evidence=result.evidence)
            state_path.write_text(json.dumps(state), encoding="utf-8")
            harness.run_sync(state_path)

        tab = "API-PROFILE-02 GET /api/agricultural-profiles/{id}"
        book = harness.books[harness.api_sid]
        profile_rows = book[tab]
        self.assertEqual({row[0]: row[10] for row in profile_rows[15:] if row and row[0]},
                         {"API-PROFILE-02": "Passed", "API-PROFILE-03": "Passed", "API-PROFILE-05": "Blocked"})
        counts, totals = self._check_api_dashboard_statuses(book)
        self.assertEqual(counts[tab], {"Passed": 2, "Blocked": 1})
        self.assertEqual(totals, {"Passed": 51, "Blocked": 1})

    def _check_api_dashboard_statuses(
        self, book: dict[str, list[list[str]]],
    ) -> tuple[dict[str, Counter[str]], Counter[str]]:
        report = book["Report bug"]
        total = find_report_total_row(report, data_start_row=5)
        self.assertEqual(report[total - 1][4:7], [f"=SUM({col}5:{col}{total - 1})" for col in "EFG"])
        counts_by_tab = {}
        totals: Counter[str] = Counter()
        for overview_row in report[4:total - 1]:
            tab = overview_row[1]
            rows = book[tab]
            self.assertEqual(overview_row[4:7], [f"='{tab}'!C{n}" for n in (5, 6, 7)], tab)
            for number, status in enumerate(("Passed", "Failed", "Blocked"), start=5):
                self.assertEqual(rows[number - 1][2],
                                 f'=COUNTIFS(K16:K;"{status}";$A16:$A;"<>[Moved]*";$M16:$M;"<>[Deprecated]*")', tab)
            # Apply the verified COUNTIFS criteria to the fake workbook's detail rows.
            counts = Counter(
                row[10] for row in rows[15:]
                if len(row) >= 13 and row[10] in {"Passed", "Failed", "Blocked"}
                and not row[0].casefold().startswith("[moved]")
                and not row[12].casefold().startswith("[deprecated]")
            )
            counts_by_tab[tab] = counts
            totals.update(counts)
        return counts_by_tab, totals

    def _verify_contract_sheet(self, harness, expected_summary, registry, ci_by_id,
                               suffixes_by_name=ACCEPTANCE_ID_SUFFIXES):
        api_book = harness.books[harness.api_sid]
        tabs = {meta["title"]: meta["sheetId"] for meta in harness.metadata[harness.api_sid]
                if meta["title"].startswith("API-")}
        self.assertEqual(set(tabs), set(expected_summary))
        report = api_book["Report bug"]
        total = find_report_total_row(report, data_start_row=5)
        entries = report[4:total - 1]
        self.assertEqual(len(entries), 15)
        self.assertEqual(dict(row[1:3] for row in entries), expected_summary)
        self.assertEqual(report[total - 1][2:4], ["Total", f"=SUM(D5:D{total - 1})"])

        all_rows = {}
        for num, overview_row in enumerate(entries, start=5):
            tab, name = overview_row[1:3]
            self.assertEqual(harness.hyperlinks[("Report bug", num, 1)], f"#gid={tabs[tab]}")
            self.assertEqual(overview_row[3:5], [f"='{tab}'!C11", f"='{tab}'!C5"])
            active = [row for row in api_book[tab][15:] if row and row[0]]
            self.assertCountEqual([row[0] for row in active], [f"API-{suffix}" for suffix in suffixes_by_name[name]])
            for row in active:
                cid = row[0]
                self.assertNotIn(cid, all_rows)
                case = registry[cid]
                self.assertEqual(row[7:13], [case["expected_status"], case["expected_body"],
                                             case["expected_database"], "Passed", "Auto", ci_by_id[cid]["evidence"]], cid)
                all_rows[cid] = row

        self.assertEqual(set(all_rows), {cid for cid, case in registry.items() if case["kind"] == "api"})
        self.assertEqual(len(all_rows), sum(map(len, suffixes_by_name.values())))
        return all_rows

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
