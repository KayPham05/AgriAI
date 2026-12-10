"""Load and normalize testcase source configuration using only the stdlib."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[4]
CONFIG = ROOT / "tools/testcase-workflow/config"
KINDS = {"api", "screen"}
RETIRED_KINDS = {"viewpoint"}


def read_json(path: Path) -> dict[str, Any]:
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def normalize_tab_name(value: str) -> str:
    clean = " ".join(str(value).strip().split())
    if len(clean) <= 100:
        return clean
    suffix = hashlib.sha1(clean.encode("utf-8")).hexdigest()[:8]
    return f"{clean[:91]}-{suffix}"


def normalize_case(case: dict[str, Any], *, allow_retired: bool = False) -> dict[str, Any]:
    if not isinstance(case, dict):
        raise ValueError("testcase must be an object")
    case_id = case.get("id")
    if not isinstance(case_id, str) or not case_id.strip():
        raise ValueError("testcase id must be a non-empty string")
    kind = str(case.get("kind", "")).strip().lower()
    if kind not in KINDS and not (allow_retired and kind in RETIRED_KINDS):
        raise ValueError(f"unsupported testcase kind: {kind!r}")
    if "min_trx_matches" in case and case["min_trx_matches"] is not None:
        min_matches = case["min_trx_matches"]
        if isinstance(min_matches, bool) or not isinstance(min_matches, int) or min_matches < 1:
            raise ValueError(f"invalid min_trx_matches for {case.get('id')!r}: {min_matches!r}")
    detail_tab = case.get("detail_tab", case.get("tab"))
    expected = case.get("expected_result", case.get("expected", ""))
    normalized = dict(case)
    normalized.update({
        "kind": kind,
        "detail_tab": normalize_tab_name(detail_tab or case["id"]),
        "expected_result": str(expected),
        "requirement_refs": case.get("requirement_refs", case.get("requirement", [])),
        "source_path": case.get("source_path", case.get("source_test", "")),
        "api_case_keys": case.get("api_case_keys", []),
    })
    normalized["tab"] = normalized["detail_tab"]
    normalized["expected"] = normalized["expected_result"]
    return normalized


def _check_duplicate_case_ids(cases: list[dict[str, Any]]) -> None:
    seen: set[str] = set()
    duplicates: list[str] = []
    for case in cases:
        if case["id"] in seen:
            duplicates.append(case["id"])
        seen.add(case["id"])
    if duplicates:
        raise ValueError(f"duplicate case IDs: {', '.join(duplicates)}")


def normalize_cases(items: list[dict[str, Any]], *, allow_retired: bool = False) -> list[dict[str, Any]]:
    cases = [normalize_case(case, allow_retired=allow_retired) for case in items]
    _check_duplicate_case_ids(cases)
    return cases


def load_cases(path: Path | None = None) -> list[dict[str, Any]]:
    source = path if path is not None else CONFIG / "cases"
    paths = sorted(source.glob("*.json")) if source.is_dir() else [source]
    if not paths:
        raise ValueError(f"no case JSON files found under {source}")
    cases = []
    for file in paths:
        payload = read_json(file)
        if not isinstance(payload, dict) or not isinstance(payload.get("cases"), list):
            raise ValueError(f"{file}: catalogue must contain a cases list")
        for index, case in enumerate(payload["cases"], start=1):
            try:
                cases.append(normalize_case(case))
            except ValueError as error:
                raise ValueError(f"{file}: cases[{index}]: {error}") from error
    _check_duplicate_case_ids(cases)
    if not cases:
        raise ValueError(f"case registry must contain at least one case: {source}")
    return cases


def load_sheets() -> dict[str, dict[str, Any]]:
    sheets = read_json(CONFIG / "sheets.json")["spreadsheets"]
    if set(sheets) != KINDS:
        raise ValueError(f"sheets.json must contain exactly {sorted(KINDS)}")
    return sheets
