"""Validate result artifacts without optional service dependencies."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ALLOWED_STATUS = {"Passed", "Failed", "Blocked", "Skipped", "Deprecated"}
REQUIRED_RESULT_FIELDS = {"id", "status", "execution"}


def _load_result_file(path: Path) -> dict[str, Any]:
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise ValueError(f"invalid result artifact {path}: {error}") from error
    if not isinstance(payload, dict) or not isinstance(payload.get("cases"), list):
        raise ValueError(f"result artifact {path} must contain a cases list")
    return payload


def validate_results(root: Path, expected_ids: set[str] | None = None, *, exact_ids: bool = False) -> dict[str, Any]:
    files = sorted(root.rglob("results.json"))
    if not files:
        raise ValueError(f"no results.json artifact found under {root}")

    seen: set[str] = set()
    cases: list[dict[str, Any]] = []
    for path in files:
        payload = _load_result_file(path)
        for index, case in enumerate(payload["cases"], start=1):
            if not isinstance(case, dict):
                raise ValueError(f"{path}: cases[{index}] must be an object")
            missing = REQUIRED_RESULT_FIELDS - set(case)
            if missing:
                raise ValueError(f"{path}: cases[{index}] missing {sorted(missing)}")
            if any(not isinstance(case[field], str) for field in REQUIRED_RESULT_FIELDS):
                raise ValueError(f"{path}: cases[{index}] must use strings for id, status and execution")
            case_id = case["id"].strip()
            status = case["status"].strip()
            execution = case["execution"].strip()
            if not execution:
                raise ValueError(f"{path}: {case_id} has empty execution")
            if not case_id:
                raise ValueError(f"{path}: cases[{index}] has empty id")
            if status not in ALLOWED_STATUS:
                raise ValueError(f"{path}: {case_id} has invalid status {status!r}")
            if case_id in seen:
                raise ValueError(f"duplicate testcase result: {case_id}")
            seen.add(case_id)
            cases.append({**case, "id": case_id, "status": status, "execution": execution})

    if not cases:
        raise ValueError("result artifacts contain no testcase results")
    if expected_ids is not None:
        missing = sorted(expected_ids - seen)
        if missing:
            raise ValueError(f"missing testcase results: {missing}")
        if exact_ids and (unexpected := sorted(seen - expected_ids)):
            raise ValueError(f"unexpected testcase results: {unexpected}")
    failed = [
        case["id"] for case in cases
        if case["status"] in {"Failed", "Blocked"}
        or (expected_ids is not None and case["id"] in expected_ids and case["status"] != "Passed")
    ]
    return {"artifact_files": [str(path) for path in files], "case_count": len(cases), "failed_cases": failed, "cases": cases}
