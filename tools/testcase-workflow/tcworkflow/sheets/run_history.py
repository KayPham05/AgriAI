"""Append one `Run History` row per workbook for a finished Testcase workflow run.

Artifacts of pull request runs are untrusted. Their zip files are never extracted:
only the expected JSON members are read, with size and shape checks, and rows are
appended with RAW input so no artifact text can become a formula.
"""

from __future__ import annotations

import json
import os
import re
import zipfile
import zlib
from contextlib import ExitStack
from dataclasses import dataclass
from functools import partial
from pathlib import Path, PurePosixPath
from typing import Any, Mapping

from tcworkflow.registry.loader import load_sheets
from tcworkflow.registry.results import result_entry, worse_status
from tcworkflow.registry.state import redact_sensitive
from tcworkflow.sheets.client import SheetsClient

RUN_HISTORY_TAB = "Run History"
HEADER = [
    "Time (UTC)", "Source", "SHA", "Run ID", "Attempt", "Conclusion",
    "Passed", "Failed", "Blocked", "Failed IDs", "Missing IDs", "Notes",
]
RUN_ID_COLUMN, ATTEMPT_COLUMN = HEADER.index("Run ID"), HEADER.index("Attempt")
WORKBOOKS = ("api", "screen")
ARTIFACT_WORKBOOK = {
    "testcase-backend-results": "api",
    "testcase-live-contract-results": "api",
    "testcase-frontend-results": "screen",
    "testcase-playwright-results": "screen",
}
SUMMARY_ARTIFACT, SUMMARY_FILE = "testcase-result-summary", "result-summary.json"
NO_SUMMARY = "Unknown: no result summary"
MAX_FILE_BYTES = 2_000_000
MAX_RESULT_FILES = 10
MAX_CELL_CHARS = 5_000
MAX_NOTES_CHARS = 400
SAFE_COMPRESSION = {zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED}
UNREADABLE = (OSError, ValueError, EOFError, RuntimeError, NotImplementedError, zipfile.BadZipFile, zlib.error)
ENV_PREFIX = "AGRIVISION_RUN_"


def _is_int(text: str) -> bool:
    return re.fullmatch(r"[0-9]{1,20}", text) is not None


@dataclass(frozen=True)
class RunEvent:
    run_id: str
    run_attempt: str
    head_sha: str
    conclusion: str
    event: str
    head_branch: str = ""
    pr_number: str = ""
    started_at: str = ""

    def __post_init__(self) -> None:
        if not _is_int(self.run_id) or not _is_int(self.run_attempt) or int(self.run_attempt) < 1:
            raise ValueError("run ID and attempt must be positive integers")
        if not re.fullmatch(r"[0-9a-f]{40}", self.head_sha):
            raise ValueError("head SHA must be 40 lowercase hex characters")
        if self.pr_number and not _is_int(self.pr_number):
            raise ValueError("pull request number must be an integer")
        if not self.conclusion or not self.event:
            raise ValueError("run conclusion and event are required")

    @classmethod
    def from_env(cls, env: Mapping[str, str] = os.environ) -> RunEvent:
        fields = ("run_id", "run_attempt", "head_sha", "conclusion", "event", "head_branch", "pr_number", "started_at")
        return cls(**{name: env.get(ENV_PREFIX + name.upper(), "").strip() for name in fields})

    def source(self) -> str:
        if self.event == "pull_request":
            return f"PR #{self.pr_number}" if self.pr_number else f"PR ({self.head_branch or 'unknown branch'})"
        return self.head_branch if self.event == "push" else f"{self.head_branch} ({self.event})"


def _clip(value: Any, limit: int) -> str:
    # Redact the whole text before the cut, so the cut never removes the context a pattern needs;
    # the patterns scan in linear time. Replace lone surrogates so the text can always be encoded.
    return redact_sensitive(str(value)).encode("utf-8", "replace").decode("utf-8")[:limit]


def _cell(value: Any, limit: int = MAX_CELL_CHARS) -> Any:
    return value if isinstance(value, int) else _clip(value, limit)


def _parse_entries(name: str, filename: str, entries: list[tuple[str, int, Any]], notes: list[str]) -> list[tuple[str, Any]]:
    if not entries or len(entries) > MAX_RESULT_FILES:
        notes.append(f"{name}: skipped ({len(entries)} {filename} files)")
        return []
    parsed = []
    for relative, size, read in entries:
        label = f"{name}/{_clip(relative, 200)}"
        if not 0 <= size <= MAX_FILE_BYTES:
            notes.append(f"{label}: skipped (link or over {MAX_FILE_BYTES} bytes)")
            continue
        try:
            parsed.append((label, json.loads(read().decode("utf-8"))))
        except UNREADABLE as error:
            notes.append(f"{label}: unreadable JSON ({type(error).__name__})")
    return parsed


def _read_member(bundle: zipfile.ZipFile, member: zipfile.ZipInfo) -> bytes:
    # Read at most one byte past the limit, so a member that lies about its size
    # never decompresses into a large buffer.
    with bundle.open(member) as handle:
        data = handle.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise ValueError("member larger than declared")
    return data


def artifact_json(artifacts: Path, name: str, filename: str, notes: list[str]) -> list[tuple[str, Any]] | None:
    """Parse each `filename` of artifact `name`; None if the artifact is absent.

    Accepts `<name>.zip`, `<name>/<artifact id>.zip` (one zip per uploaded artifact, for
    example from several attempts) and loose files under `<name>/`. Zips are never extracted.
    """
    folder = artifacts / name
    archives = [path for path in [artifacts / f"{name}.zip", *sorted(folder.glob("*.zip"))] if path.is_file()]
    loose = sorted(path for path in folder.rglob(filename) if path.is_file()) if folder.is_dir() else []
    if not archives and not loose:
        return None
    parsed: list[tuple[str, Any]] = []
    for archive in archives:
        label = name if archive.parent == artifacts else f"{name}/{archive.stem}"
        # Each zip is read and limited on its own, so files of one attempt never hide another.
        with ExitStack() as stack:
            try:
                bundle = stack.enter_context(zipfile.ZipFile(archive))
                members = [m for m in bundle.infolist() if not m.is_dir() and PurePosixPath(m.filename).name == filename]
            except UNREADABLE as error:
                notes.append(f"{label}: unreadable artifact ({type(error).__name__})")
                continue
            parsed += _parse_entries(label, filename, [
                (m.filename, m.file_size if m.compress_type in SAFE_COMPRESSION else -1, partial(_read_member, bundle, m))
                for m in members
            ], notes)
    if loose:
        entries = []
        for path in loose:
            try:
                size = -1 if path.is_symlink() else path.stat().st_size
            except OSError:
                size = -1
            entries.append((path.relative_to(folder).as_posix(), size, path.read_bytes))
        parsed += _parse_entries(name, filename, entries, notes)
    return parsed


def _same_run(payload: dict[str, Any], event: RunEvent, label: str, notes: list[str]) -> bool:
    # Count only this attempt. Results kept from an earlier attempt of the run are
    # reported but not counted, since a re-run job may have stopped before uploading.
    run_id, attempt = _clip(payload.get("run_id", ""), 40), _clip(payload.get("run_attempt", ""), 10)
    if (run_id, attempt) == (event.run_id, event.run_attempt):
        return True
    if run_id == event.run_id and _is_int(attempt) and int(attempt) < int(event.run_attempt):
        notes.append(f"{label}: not counted (results from attempt {attempt})")
    else:
        notes.append(f"{label}: skipped (run {run_id or '?'} attempt {attempt or '?'} does not match this run)")
    return False


def _artifact_cases(payload: Any, event: RunEvent, label: str, notes: list[str]) -> list[tuple[str, str]]:
    if not isinstance(payload, dict) or not isinstance(payload.get("cases"), list):
        notes.append(f"{label}: skipped (no cases list)")
        return []
    if not _same_run(payload, event, label, notes):
        return []
    found = []
    for index, case in enumerate(payload["cases"], start=1):
        # Skip only this entry, with the result summary's rules, so valid results still count.
        if (entry := result_entry(case)) is None:
            notes.append(f"{label}: skipped invalid cases[{index}]")
            continue
        found.append(entry)
    return found


def collect_results(artifacts: Path, event: RunEvent) -> tuple[dict[str, dict[str, str]], dict[str, list[str]]]:
    statuses: dict[str, dict[str, str]] = {workbook: {} for workbook in WORKBOOKS}
    notes: dict[str, list[str]] = {workbook: [] for workbook in WORKBOOKS}
    for name, workbook in ARTIFACT_WORKBOOK.items():
        payloads = artifact_json(artifacts, name, "results.json", notes[workbook])
        if payloads is None:
            notes[workbook].append(f"missing artifact {name}")
        for label, payload in payloads or []:
            for case_id, status in _artifact_cases(payload, event, label, notes[workbook]):
                if case_id in statuses[workbook]:
                    notes[workbook].append(f"{label}: duplicate result {case_id} (worse status kept)")
                statuses[workbook][case_id] = worse_status(statuses[workbook].get(case_id), status)
    return statuses, notes


def load_summary(artifacts: Path, event: RunEvent, notes: list[str]) -> dict[str, Any] | None:
    payloads = artifact_json(artifacts, SUMMARY_ARTIFACT, SUMMARY_FILE, notes)
    if payloads is None:
        notes.append(f"missing artifact {SUMMARY_ARTIFACT}")
    matching = []
    for candidate_label, candidate in payloads or []:
        if not isinstance(candidate, dict):
            notes.append(f"{candidate_label}: skipped (invalid structure)")
        elif _same_run(candidate, event, candidate_label, notes):
            matching.append((candidate_label, candidate))
    if len(matching) != 1:
        if matching:
            notes.append(f"{SUMMARY_ARTIFACT}: skipped ({len(matching)} summaries for this attempt)")
        return None
    label, payload = matching[0]
    expected, lists = payload.get("expected"), [payload.get(key) for key in ("missing", "failed", "errors")]
    errors = lists[2] if isinstance(lists[2], list) else []
    if expected == {} and errors and all(isinstance(item, str) for item in errors):
        notes.append(f"validation: {_clip(errors[0], 300)}")
        return None
    if (
        not isinstance(expected, dict) or not expected or not all(isinstance(items, list) for items in lists)
        or not all(isinstance(key, str) and isinstance(value, str) for key, value in expected.items())
        or not all(isinstance(item, str) for items in lists for item in items)
    ):
        notes.append(f"{label}: skipped (invalid structure)")
        return None
    return {"expected": expected, "exact_ids": payload.get("exact_ids") is True, **dict(zip(("missing", "failed", "errors"), lists))}


def build_rows(artifacts: Path, event: RunEvent) -> dict[str, list[Any]]:
    statuses, notes = collect_results(artifacts, event)
    shared: list[str] = []
    summary = load_summary(artifacts, event, shared)
    expected: dict[str, str] = summary["expected"] if summary else {}
    if summary and summary["errors"]:
        shared.append(f"validation: {_clip(summary['errors'][0], 300)}")
    for workbook in WORKBOOKS:
        # Like the validator with --expected-cases, results for IDs outside the expected set never count.
        if summary and summary["exact_ids"] and (unexpected := sorted(i for i in statuses[workbook] if i not in expected)):
            notes[workbook].append(f"not counted, IDs the validator does not expect: {', '.join(unexpected)}")
            for case_id in unexpected:
                del statuses[workbook][case_id]
        # An ID the summary assigns to a workbook counts there, whichever artifact reported it.
        if stray := sorted(i for i in statuses[workbook] if expected.get(i) in WORKBOOKS and expected[i] != workbook):
            notes[workbook].append(f"results for IDs of the other workbook, counted there: {', '.join(stray)}")
            for case_id in stray:
                target = statuses[expected[case_id]]
                target[case_id] = worse_status(target.get(case_id), statuses[workbook].pop(case_id))
    # Missing IDs come from the expected IDs and the results read here, not from the summary's own
    # list, so a summary job that could not download every artifact never marks a result missing.
    seen = {case_id for workbook in WORKBOOKS for case_id in statuses[workbook]}
    missing_ids = sorted(set(expected) - seen)
    if unassigned := [i for i in missing_ids if expected[i] not in WORKBOOKS]:
        shared.append(f"missing IDs without a workbook: {', '.join(unassigned)}")
    rows = {}
    for workbook in WORKBOOKS:
        found = statuses[workbook]
        counts = [sum(1 for status in found.values() if status == name) for name in ("Passed", "Failed", "Blocked")]
        # Like the validator, an expected ID that did not pass (for example Skipped) also fails.
        failed = {i for i, status in found.items() if status in {"Failed", "Blocked"} or (i in expected and status != "Passed")}
        own = notes[workbook]
        missing = NO_SUMMARY if summary is None else ", ".join(i for i in missing_ids if expected[i] == workbook)
        row = [
            event.started_at, event.source(), event.head_sha, event.run_id, event.run_attempt, event.conclusion,
            *counts, ", ".join(sorted(failed)), missing, "; ".join(dict.fromkeys([*own, *shared])),
        ]
        rows[workbook] = [_cell(value) for value in row[:-1]] + [_cell(row[-1], MAX_NOTES_CHARS)]
    return rows


def _key_count(values: list[list[Any]], key: tuple[str, str]) -> int:
    return sum(
        1 for row in values[1:]
        if len(row) > ATTEMPT_COLUMN and (str(row[RUN_ID_COLUMN]).strip(), str(row[ATTEMPT_COLUMN]).strip()) == key
    )


def write_rows(client: Any, sheets: Mapping[str, Mapping[str, Any]], rows: Mapping[str, list[Any]]) -> list[str]:
    """Append each row once per (run ID, attempt) key; the tab and header are created by hand."""
    report = []
    for workbook, row in rows.items():
        sid = sheets[workbook]["id"]
        if not any(item.get("title") == RUN_HISTORY_TAB for item in client.sheet_metadata(sid)):
            raise RuntimeError(f"{workbook} workbook has no {RUN_HISTORY_TAB!r} tab; create it with the documented header")
        values = client.values(sid, RUN_HISTORY_TAB, "A:L")
        if not values or [str(cell).strip() for cell in values[0]] != HEADER:
            raise RuntimeError(f"{workbook} {RUN_HISTORY_TAB!r} header must be: {' | '.join(HEADER)}")
        key = (str(row[RUN_ID_COLUMN]), str(row[ATTEMPT_COLUMN]))
        label = f"{workbook}: run {key[0]} attempt {key[1]}"
        if existing := _key_count(values, key):
            warning = f"; WARNING: {existing} rows share this key" if existing > 1 else ""
            report.append(f"{label} already recorded; skipped{warning}")
            continue
        client.append(sid, RUN_HISTORY_TAB, row, raw=True)
        count = _key_count(client.values(sid, RUN_HISTORY_TAB, "A:L"), key)
        if count == 0:
            raise RuntimeError(f"{label} was not found after append")
        report.append(f"{label} appended" + (f"; WARNING: {count} rows share this key" if count > 1 else ""))
    return report


def run_history(artifacts: Path, event: RunEvent, *, write: bool, client: Any = None) -> list[str]:
    if event.conclusion == "cancelled":
        return [f"Skipped cancelled run {event.run_id} attempt {event.run_attempt}; nothing written."]
    rows = build_rows(artifacts, event)
    if not write:
        return [json.dumps({"workbook": workbook, "row": row}, ensure_ascii=False) for workbook, row in rows.items()]
    if os.getenv("AGRIVISION_WRITE_SHEETS", "").lower() != "true":
        raise RuntimeError("Run History write blocked. Set AGRIVISION_WRITE_SHEETS=true explicitly.")
    return write_rows(client or SheetsClient(), load_sheets(), rows)
