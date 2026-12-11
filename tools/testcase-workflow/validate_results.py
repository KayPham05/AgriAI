#!/usr/bin/env python3
"""Validate testcase result artifacts before Google Sheets sync."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

from tcworkflow.registry.results import describe_results, expected_workbooks, validate_results
from tcworkflow.registry.loader import CONFIG, load_cases, read_json


def _test_groups() -> dict[str, Any]:
    try:
        groups = read_json(CONFIG / "test-groups.json").get("groups", {})
    # Any unreadable groups file (including bad UTF-8) only loses the summary's workbook split;
    # it must not change the validation exit code.
    except (OSError, ValueError, AttributeError, RecursionError):
        return {}
    return groups if isinstance(groups, dict) else {}


def _write_summary(path: Path, root: Path, workbooks: dict[str, str], error: str, exact: bool) -> None:
    run = (os.getenv("GITHUB_RUN_ID", ""), os.getenv("GITHUB_RUN_ATTEMPT", ""))
    report = describe_results(root, workbooks, run)
    # With --expected-cases the validator rejects IDs outside "expected"; the writer then leaves them out too.
    report["exact_ids"] = exact
    report["errors"] = list(dict.fromkeys([error, *report["errors"]] if error else report["errors"]))
    report["valid"] = not error and not report["failed"] and not report["missing"]
    report["run_id"], report["run_attempt"] = run
    path.parent.mkdir(parents=True, exist_ok=True)
    # Error text can quote artifact IDs; escape lone surrogates instead of losing the summary.
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", errors="backslashreplace")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("--expected-cases", type=Path)
    parser.add_argument("--expected-id", action="append", default=[])
    parser.add_argument("--summary-out", type=Path, help="Always write a JSON summary for the Run History writer")
    args = parser.parse_args()
    workbooks: dict[str, str] = {}
    error = ""
    summary = None
    exact = args.expected_cases is not None
    try:
        cases = load_cases(args.expected_cases) if exact else []
        workbooks = expected_workbooks(cases, args.expected_id, _test_groups() if args.summary_out else {})
        expected = set(workbooks)
        summary = validate_results(args.root, expected if exact else expected or None, exact_ids=exact)
    except (OSError, json.JSONDecodeError, ValueError, RecursionError) as caught:
        error = "result artifact nested too deeply" if isinstance(caught, RecursionError) else str(caught)
    if args.summary_out is not None:
        try:
            _write_summary(args.summary_out, args.root, workbooks, error, exact)
        except OSError as caught:  # the summary is only a record; keep the validation exit code
            print(f"warning: result summary not written: {caught}", file=sys.stderr)
    if summary is None:
        parser.error(error)
    print(json.dumps({"valid": not summary["failed_cases"], "case_count": summary["case_count"], "failed_cases": summary["failed_cases"]}))
    return 1 if summary["failed_cases"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
