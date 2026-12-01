"""Publish and verify the CI API TRX used by the testcase workflow."""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import tempfile
from hashlib import sha256
from pathlib import Path
from shutil import copyfile


REPORT_NAME = "api.trx"
MANIFEST_NAME = "source.json"
SUPPORTED_EVENTS = {"pull_request", "push"}
SHA_PATTERN = re.compile(r"[0-9a-f]{40}")


def read_source(directory: Path, commit_sha: str, event: str) -> dict[str, str]:
    """Require the tested git revision, event, CI run identity, and exact TRX bytes."""
    source = json.loads((directory / MANIFEST_NAME).read_text(encoding="utf-8"))
    if not isinstance(source, dict):
        raise ValueError("CI API artifact source must be an object")
    if not SHA_PATTERN.fullmatch(commit_sha) or source.get("commit_sha") != commit_sha:
        raise ValueError("CI API artifact commit SHA does not match the testcase checkout")
    if event not in SUPPORTED_EVENTS or source.get("event") != event:
        raise ValueError("CI API artifact event does not match the testcase event")
    for field in ("run_id", "run_attempt"):
        value = source.get(field)
        if not isinstance(value, str) or not re.fullmatch(r"[1-9][0-9]*", value):
            raise ValueError(f"Invalid CI API artifact {field}")
    if source.get("api_outcome") not in ("success", "failure"):
        raise ValueError("CI API artifact must record a completed API test step")
    if sha256((directory / REPORT_NAME).read_bytes()).hexdigest() != source.get("trx_sha256"):
        raise ValueError("CI API artifact TRX checksum does not match")
    return source


def stage_report(report: Path, directory: Path, api_outcome: str) -> None:
    commit_sha = os.environ["GITHUB_SHA"]
    checked_out_sha = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    if checked_out_sha != commit_sha:
        raise ValueError("CI checkout does not match the workflow commit SHA")
    directory.mkdir(parents=True, exist_ok=True)
    copyfile(report, directory / REPORT_NAME)
    source = {
        "commit_sha": commit_sha,
        "event": os.environ["GITHUB_EVENT_NAME"],
        "run_id": os.environ["GITHUB_RUN_ID"],
        "run_attempt": os.environ["GITHUB_RUN_ATTEMPT"],
        "api_outcome": api_outcome,
        "trx_sha256": sha256((directory / REPORT_NAME).read_bytes()).hexdigest(),
    }
    (directory / MANIFEST_NAME).write_text(json.dumps(source, indent=2) + "\n", encoding="utf-8")


def fetch_report(directory: Path, repository: str, head_sha: str, commit_sha: str, event: str) -> bool:
    if event not in SUPPORTED_EVENTS or not SHA_PATTERN.fullmatch(head_sha) or not SHA_PATTERN.fullmatch(commit_sha):
        return False
    # The REST list uses the PR head SHA, which may differ from the checked-out merge SHA.
    endpoint = f"repos/{repository}/actions/workflows/ci.yml/runs"
    query = [
        "gh", "api", "--method", "GET", endpoint,
        "-f", f"head_sha={head_sha}", "-f", f"event={event}", "-F", "per_page=5",
    ]
    result = subprocess.run(query, check=True, capture_output=True, text=True, timeout=15)
    for run in json.loads(result.stdout)["workflow_runs"]:
        if run.get("head_sha") != head_sha or run.get("event") != event:
            continue
        run_id = str(run["id"])
        attempt = str(run["run_attempt"])
        artifact = f"testcase-api-{commit_sha}-a{attempt}"
        with tempfile.TemporaryDirectory() as temporary:
            candidate = Path(temporary)
            download = subprocess.run(
                ["gh", "run", "download", run_id, "--repo", repository, "--name", artifact, "--dir", temporary],
                capture_output=True, text=True, timeout=15,
            )
            if download.returncode:
                continue
            try:
                source = read_source(candidate, commit_sha, event)
                if source["run_id"] != run_id or source["run_attempt"] != attempt:
                    raise ValueError("CI API artifact run or attempt does not match")
            except (ValueError, OSError) as error:
                print(f"Ignoring CI API artifact from run {run_id}, attempt {attempt}: {error}")
                continue
            directory.mkdir(parents=True, exist_ok=True)
            copyfile(candidate / REPORT_NAME, directory / REPORT_NAME)
            copyfile(candidate / MANIFEST_NAME, directory / MANIFEST_NAME)
            print(f"Verified CI API TRX from run {run_id}, attempt {attempt}, checkout {commit_sha}")
            return True
    return False


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    stage = commands.add_parser("stage")
    stage.add_argument("report", type=Path)
    stage.add_argument("directory", type=Path)
    stage.add_argument("outcome", choices=["success", "failure"])
    fetch = commands.add_parser("fetch")
    fetch.add_argument("directory", type=Path)
    fetch.add_argument("head_sha")
    args = parser.parse_args()
    if args.command == "stage":
        stage_report(args.report, args.directory, args.outcome)
        return
    try:
        if fetch_report(
            args.directory, os.environ["GITHUB_REPOSITORY"], args.head_sha,
            os.environ["GITHUB_SHA"], os.environ["GITHUB_EVENT_NAME"],
        ):
            return
    except (subprocess.SubprocessError, OSError, ValueError, KeyError) as error:
        print(f"Could not obtain CI API evidence ({type(error).__name__})")
    print("No verified CI API TRX is ready. Testcase workflow will run the API suite.")
    raise SystemExit(1)


if __name__ == "__main__":
    main()
