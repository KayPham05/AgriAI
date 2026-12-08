"""Testcase registry, persisted state, and result artifacts."""

from __future__ import annotations

import errno
import json
import os
import re
import subprocess
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any
from uuid import uuid4

from .results import validate_results
from . import loader
from .loader import ROOT, CONFIG

STATE = ROOT / loader.read_json(CONFIG / "runtime.json")["state_file"]
SENSITIVE_PATTERNS = (
    (re.compile(r"(?i)(authorization\s*:\s*bearer\s+)[^\s;]+"), r"\1[REDACTED]"),
    (re.compile(r"(?i)(guestToken\s*[=:]\s*)[^;\s]+"), r"\1[REDACTED]"),
    (re.compile(r"(?i)(access_token\s*[=:]\s*)[^;\s]+"), r"\1[REDACTED]"),
    (re.compile(r"(?i)(private_key\s*[=:]\s*)[^;\s]+"), r"\1[REDACTED]"),
    (re.compile(r"\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+"), "[REDACTED]"),
    (re.compile(r"(?i)(\b[a-z][a-z0-9+.-]*://[^\s:/@]+:)[^\s@/]+@"), r"\1[REDACTED]@"),
    # A password URL parameter ends at "&"; a query value such as q=password=x is left alone.
    (re.compile(r"(?i)((?<=[?&])(?:password|pwd)=)[^&#\s]*"), r"\1[REDACTED]"),
    # A connection-string password ends at ";" or the line end, quoted values may double quotes.
    (
        re.compile(r"""(?i)((?<![=\w?&])(?:password|pwd)\s*=\s*)("(?:[^"]|"")*"|'(?:[^']|'')*'|[^;\r\n]*)"""),
        r"\1[REDACTED]",
    ),
)


@dataclass(frozen=True)
class CaseResult:
    id: str
    status: str
    execution: str
    actual: str = ""
    command: str = ""
    evidence: str = ""
    blocker: str = ""
    run_at: str = ""
    run_id: str = ""
    evidence_kind: str = "execution"
    group: str = ""
    exit_code: int | None = None
    duration_seconds: float | None = None
    selector: str = ""


def write_json_atomic(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + f".{os.getpid()}.tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)


@contextmanager
def state_lock(path: Path | None = None, *, wait: bool = False):
    path = path or STATE
    path.parent.mkdir(parents=True, exist_ok=True)
    lock_path = path.with_suffix(".lock")
    # The kernel releases the lock on exit, including when the process is killed.
    # Keep the lock file so other processes always open the same inode.
    with lock_path.open("a+b") as handle:
        try:
            if os.name == "nt":
                import msvcrt

                handle.seek(0)
                msvcrt.locking(handle.fileno(), msvcrt.LK_LOCK if wait else msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(handle, fcntl.LOCK_EX if wait else fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as error:
            if error.errno not in {errno.EACCES, errno.EAGAIN}:
                raise
            raise RuntimeError(f"state lock is held: {lock_path}") from error
        yield


def redact_sensitive(value: str) -> str:
    redacted = str(value)
    for pattern, replacement in SENSITIVE_PATTERNS:
        redacted = pattern.sub(replacement, redacted)
    return redacted


def deprecated_case_ids(previous_cases: dict[str, Any], current_cases: list[dict[str, Any]]) -> list[str]:
    current_ids = {case["id"] for case in current_cases}
    return sorted(case_id for case_id in previous_cases if case_id not in current_ids)


def load_previous_cases_from_git() -> dict[str, dict[str, Any]]:
    """Read either historical registry layout when local state lacks a snapshot."""
    rel_dir = "tools/testcase-workflow/config/cases"
    legacy_path = rel_dir + ".json"
    before_push = os.getenv("AGRIVISION_CASES_BEFORE_SHA", "").strip()
    if before_push:
        if not re.fullmatch(r"[0-9a-fA-F]{40}|[0-9a-fA-F]{64}", before_push):
            raise RuntimeError("Invalid previous push commit SHA")
        if not before_push.strip("0"):
            return {}
        ref = before_push
        commit = subprocess.run(
            ["git", "cat-file", "-e", f"{ref}^{{commit}}"],
            cwd=ROOT,
            capture_output=True,
            check=False,
        )
        if commit.returncode != 0:
            raise RuntimeError(f"Cannot read previous push commit {ref} from local Git history")
    else:
        dirty = subprocess.run(
            ["git", "diff", "--quiet", "HEAD", "--", legacy_path, rel_dir],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        untracked = subprocess.run(
            ["git", "ls-files", "--others", "--exclude-standard", "--", legacy_path, rel_dir],
            cwd=ROOT, capture_output=True, text=True, check=False,
        )
        has_untracked = any(name.endswith(".json") for name in untracked.stdout.splitlines())
        ref = "HEAD" if dirty.returncode == 1 or has_untracked else "HEAD^1"
    listing = subprocess.run(
        ["git", "ls-tree", "-r", "--name-only", ref, "--", rel_dir],
        cwd=ROOT,
        capture_output=True, text=True, encoding="utf-8", check=False,
    )
    paths = sorted(name for name in listing.stdout.splitlines()
                   if Path(name).parent.as_posix() == rel_dir and name.endswith(".json"))
    items = []
    for rel_path in paths or [legacy_path]:
        show = subprocess.run(
            ["git", "show", f"{ref}:{rel_path}"], cwd=ROOT,
            capture_output=True, text=True, encoding="utf-8", check=False,
        )
        if show.returncode != 0 or not show.stdout.strip():
            return {}
        try:
            items.extend(json.loads(show.stdout).get("cases", []))
        except json.JSONDecodeError:
            return {}
    return {case["id"]: case for case in loader.normalize_cases(items, allow_retired=True)}


def load_state() -> dict[str, Any]:
    return loader.read_json(STATE) if STATE.exists() else {"schema_version": 2, "cases": {}, "runs": []}


def import_results(root: Path) -> None:
    summary = validate_results(root)
    with state_lock(wait=True):
        state = load_state()
        latest = state.setdefault("latest_results", {})
        for result in summary["cases"]:
            latest[result["id"]] = result
        state["runs"] = (state.get("runs", []) + summary["cases"])[-200:]
        write_json_atomic(STATE, state)


def record_result(result: CaseResult) -> None:
    with state_lock(wait=True):
        state = load_state()
        state.setdefault("latest_results", {})[result.id] = asdict(result)
        state.setdefault("runs", []).append(asdict(result))
        state["runs"] = state["runs"][-200:]
        write_json_atomic(STATE, state)


_local_execution = ContextVar("local_execution", default="")


def _artifact_header(fallback: str) -> dict[str, Any]:
    return {
        "schema_version": 1,
        "run_id": os.getenv("AGRIVISION_EXECUTION_ID") or os.getenv("GITHUB_RUN_ID") or _local_execution.get() or fallback,
        "run_attempt": os.getenv("GITHUB_RUN_ATTEMPT", ""),
        "commit_sha": os.getenv("GITHUB_SHA", ""),
        "job": os.getenv("GITHUB_JOB", ""),
    }


def _current_artifact(path: Path, fallback: str) -> dict[str, Any]:
    header = _artifact_header(fallback)
    if path.exists():
        existing = loader.read_json(path)
        if all(existing.get(k) == v for k, v in header.items()):
            return existing
    return {**header, "cases": []}


@contextmanager
def artifact_execution():
    directory = os.getenv("AGRIVISION_RESULT_DIR")
    if not directory:
        yield
        return
    path = Path(directory) / "results.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    with state_lock(path.parent / "execution.lock"):
        token = _local_execution.set(uuid4().hex)
        try:
            write_json_atomic(path, _current_artifact(path, ""))
            yield
        finally:
            _local_execution.reset(token)


def emit_result(result: CaseResult) -> None:
    result_dir = os.getenv("AGRIVISION_RESULT_DIR")
    if result_dir:
        output_dir = Path(result_dir)
        output_dir.mkdir(parents=True, exist_ok=True)
        output_path = output_dir / "results.json"
        with state_lock(output_path):
            payload = _current_artifact(output_path, result.run_id)
            payload["cases"] = [case for case in payload["cases"] if case["id"] != result.id] + [asdict(result)]
            write_json_atomic(output_path, payload)
    try:
        record_result(result)
    except OSError:
        if not result_dir:
            raise
    print(json.dumps(asdict(result), ensure_ascii=False, indent=2))
