"""Shared assertions for the API registry promotion fixtures."""

from collections import Counter
import json
from pathlib import Path
from typing import Any
from unittest.mock import patch

from tcworkflow.registry import state as registry_state
from tcworkflow.registry.results import validate_results

from tests.helpers.fixtures import ApiExpansionHarness
from tests.helpers.manual_fixtures import find_report_total_row


class ApiSheetAssertions:
    def _init_workspace(self, tmp_root: Path, harness: ApiExpansionHarness,
                        expected_count: int = 59) -> tuple[Path, dict[str, Any]]:
        artifact_dir, validated = self._write_ci_artifact(tmp_root, harness, expected_count)
        tmp_state = tmp_root / "state.json"
        with patch.object(registry_state, "STATE", tmp_state):
            registry_state.import_results(artifact_dir)
        return tmp_state, validated

    def _write_ci_artifact(self, tmp_root: Path, harness: ApiExpansionHarness,
                           expected_count: int) -> tuple[Path, dict[str, Any]]:
        ci_cases = harness.build_ci_cases()
        self.assertEqual(len(ci_cases), expected_count)
        artifact_dir = tmp_root / "artifacts"
        artifact_dir.mkdir()
        (artifact_dir / "results.json").write_text(json.dumps({"cases": ci_cases}), encoding="utf-8")
        expected_ids = {c["id"] for c in harness.all_cases if c.get("runner")} | {"RUN-api", "RUN-screen", "RUN-playwright"}
        validated = validate_results(artifact_dir, expected_ids, exact_ids=True)
        return artifact_dir, validated

    def _check_api_dashboard_statuses(
        self, book: dict[str, list[list[str]]],
    ) -> tuple[dict[str, Counter[str]], Counter[str]]:
        report = book["Report bug"]
        total = find_report_total_row(report, data_start_row=5)
        self.assertEqual(report[total - 1][3:8], [f"=SUM({col}5:{col}{total - 1})" for col in "DEFGH"])
        counts_by_tab = {}
        totals: Counter[str] = Counter()
        active_criteria = '$A16:$A;"<>[Moved]*";$M16:$M;"<>[Deprecated]*"'
        for overview_row in report[4:total - 1]:
            tab = overview_row[1]
            rows = book[tab]
            self.assertEqual(overview_row[3:8], [f"='{tab}'!C{n}" for n in (11, 5, 6, 7, 8)], tab)
            self.assertEqual(rows[10][2], f'=COUNTIFS($A16:$A;"<>";$C16:$C;"<>";{active_criteria})', tab)
            self.assertEqual(rows[7][2], "=C11-SUM(C5:C7)", tab)
            for number, status in enumerate(("Passed", "Failed", "Blocked"), start=5):
                self.assertEqual(rows[number - 1][2], f'=COUNTIFS(K16:K;"{status}";{active_criteria})', tab)
            # Apply the verified COUNTIFS criteria to the fake workbook's detail rows.
            active = [
                row for row in rows[15:]
                if row
                and not row[0].casefold().startswith("[moved]")
                and (len(row) < 13 or not row[12].casefold().startswith("[deprecated]"))
            ]
            counts = Counter(row[10] for row in active if len(row) >= 11 and row[10] in {"Passed", "Failed", "Blocked"})
            terminal = counts.total()
            counts["Total"] = sum(1 for row in active if len(row) >= 3 and row[0] and row[2])
            counts["Not run"] = counts["Total"] - terminal
            counts_by_tab[tab] = counts
            totals.update(counts)
        return counts_by_tab, totals

    def _verify_contract_sheet(self, harness, expected_summary, registry, ci_by_id,
                               suffixes_by_name):
        api_book = harness.books[harness.api_sid]
        tabs = {meta["title"]: meta["sheetId"] for meta in harness.metadata[harness.api_sid]
                if meta["title"].startswith("API-")}
        self.assertEqual(set(tabs), set(expected_summary))
        report = api_book["Report bug"]
        total = find_report_total_row(report, data_start_row=5)
        entries = report[4:total - 1]
        self.assertEqual(len(entries), len(expected_summary))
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
