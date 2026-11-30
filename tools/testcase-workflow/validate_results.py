#!/usr/bin/env python3
"""Validate testcase result artifacts before Google Sheets sync."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from tcworkflow.registry.results import validate_results
from tcworkflow.registry.loader import load_cases


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("--expected-cases", type=Path)
    parser.add_argument("--expected-id", action="append", default=[])
    args = parser.parse_args()
    try:
        expected = set(args.expected_id)
        exact = args.expected_cases is not None
        if exact:
            expected.update(str(case["id"]) for case in load_cases(args.expected_cases) if case.get("runner"))
        summary = validate_results(args.root, expected if exact else expected or None, exact_ids=exact)
    except (OSError, json.JSONDecodeError, ValueError) as error:
        parser.error(str(error))
    print(json.dumps({"valid": not summary["failed_cases"], "case_count": summary["case_count"], "failed_cases": summary["failed_cases"]}))
    return 1 if summary["failed_cases"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
