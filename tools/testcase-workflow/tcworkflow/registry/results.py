"""Validate result artifacts without optional service dependencies."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

ALLOWED_STATUS = {"Passed", "Failed", "Blocked", "Skipped", "Deprecated"}
REQUIRED_RESULT_FIELDS = {"id", "status", "execution"}
# Worst first: when one ID is reported twice, the worse status is kept.
STATUS_ORDER = ("Failed", "Blocked", "Skipped", "Deprecated", "Passed")
RUN_ATTEMPT = re.compile(r"[1-9][0-9]{0,9}")


def result_entry(case: Any) -> tuple[str, str] | None:
    """Return the stripped (id, status) of one entry that validate_results accepts, else None."""
    if not isinstance(case, dict) or any(not isinstance(case.get(field), str) for field in REQUIRED_RESULT_FIELDS):
        return None
    case_id, status = case["id"].strip(), case["status"].strip()
    if not case_id or not case["execution"].strip() or status not in ALLOWED_STATUS:
        return None
    try:
        case_id.encode("utf-8")
    except UnicodeEncodeError:  # a lone surrogate from JSON escapes cannot be written out
        return None
    return case_id, status


def worse_status(current: str | None, new: str) -> str:
    """Keep the worse of two results for one ID, so a duplicate Passed never hides a Failed."""
    return new if current is None or STATUS_ORDER.index(new) < STATUS_ORDER.index(current) else current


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


def expected_workbooks(cases: list[dict[str, Any]], extra_ids: list[str], groups: dict[str, Any]) -> dict[str, str]:
    """Map each expected result ID to its workbook kind; group results take their cases' kind."""
    kinds = {str(case["id"]): str(case.get("kind", "")) for case in cases}
    expected = {str(case["id"]): str(case.get("kind", "")) for case in cases if case.get("runner")}
    for case_id in extra_ids:
        if case_id in expected:
            continue
        group = groups.get(case_id.removeprefix("RUN-")) if case_id.startswith("RUN-") else None
        members = group.get("case_ids") if isinstance(group, dict) else None
        group_kinds = {kinds.get(str(member), "") for member in members} if isinstance(members, list) else set()
        expected[case_id] = kinds.get(case_id) or (group_kinds.pop() if len(group_kinds) == 1 else "")
    return expected


def _same_run_up_to(payload: dict[str, Any], run: tuple[str, str]) -> bool:
    """True when the payload comes from `run`'s run ID at its attempt or an earlier one."""
    run_id, attempt = str(payload.get("run_id", "")), str(payload.get("run_attempt", ""))
    if run_id != run[0] or not RUN_ATTEMPT.fullmatch(attempt):
        return False
    # Artifact text is untrusted: only a short positive ASCII number is converted, so int() never raises.
    return int(attempt) <= int(run[1]) if RUN_ATTEMPT.fullmatch(run[1]) else attempt == run[1]


def describe_results(root: Path, expected: dict[str, str], run: tuple[str, str] = ("", "")) -> dict[str, Any]:
    """Summarize artifacts without raising, so a failed validation still leaves a record.

    With a known `(run_id, run_attempt)`, results of another run or of a later attempt are left
    out. An earlier attempt of the same run counts, as in the gate: after a partial re-run,
    download-artifact gives the old artifact of each job that was not re-run.
    """
    statuses: dict[str, str] = {}
    errors: list[str] = []
    for path in sorted(root.rglob("results.json")) if root.is_dir() else []:
        try:
            payload = _load_result_file(path)
        except (ValueError, RecursionError) as error:
            errors.append(str(error) if isinstance(error, ValueError) else f"invalid result artifact {path}: nested too deeply")
            continue
        if all(run) and not _same_run_up_to(payload, run):
            errors.append(f"{path}: results from another run attempt left out")
            continue
        # Count each valid entry on its own with the Run History writer's rules.
        for entry in filter(None, map(result_entry, payload["cases"])):
            statuses[entry[0]] = worse_status(statuses.get(entry[0]), entry[1])
    return {
        "schema_version": 1,
        "expected": dict(sorted(expected.items())),
        "missing": sorted(set(expected) - set(statuses)),
        "failed": sorted(
            case_id for case_id, status in statuses.items()
            if status in {"Failed", "Blocked"} or (case_id in expected and status != "Passed")
        ),
        "errors": errors,
    }
