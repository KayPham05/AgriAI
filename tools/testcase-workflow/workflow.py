#!/usr/bin/env python3
"""Command line entrypoint for the testcase workflow."""

from __future__ import annotations

import argparse
from contextlib import nullcontext
from pathlib import Path

from tcworkflow.registry.state import artifact_execution, import_results
from tcworkflow.runners.executors import run_all, run_case, run_group
from tcworkflow.runners.http_checks import check_guest_prediction, check_health
from tcworkflow.sheets.run_history import RunEvent, run_history
from tcworkflow.sheets.sync import sync


def main() -> None:
    parser = argparse.ArgumentParser()
    subparsers = parser.add_subparsers(dest="command", required=True)
    sync_parser = subparsers.add_parser("sync")
    sync_parser.add_argument("--dry-run", action="store_true")
    sync_parser.add_argument("--sheets", action="store_true")
    run_parser = subparsers.add_parser("run")
    run_parser.add_argument("group", choices=["api", "screen", "playwright"])
    run_parser.add_argument("--ci-artifact", type=Path, help="Verified CI API artifact directory")
    all_parser = subparsers.add_parser("run-all")
    all_parser.add_argument("--sheets", action="store_true")
    all_parser.add_argument("--guest-image")
    all_parser.add_argument("--health-url", default="http://localhost:5080/api/health")
    all_parser.add_argument("--guest-url", default="http://localhost:5080/api/predictions")
    case_parser = subparsers.add_parser("run-case")
    case_parser.add_argument("case_id")
    case_parser.add_argument("--health-url")
    case_parser.add_argument("--guest-url")
    case_parser.add_argument("--guest-image")
    health_parser = subparsers.add_parser("check-health")
    health_parser.add_argument("--url", default="http://localhost:5080/api/health")
    prediction_parser = subparsers.add_parser("check-guest-prediction")
    prediction_parser.add_argument("--url", default="http://localhost:5080/api/predictions")
    prediction_parser.add_argument("--file", required=True)
    import_parser = subparsers.add_parser("import-results")
    import_parser.add_argument("root")
    history_parser = subparsers.add_parser("run-history", help="Append Run History rows from downloaded run artifacts")
    history_parser.add_argument("artifacts", type=Path)
    history_parser.add_argument("--write", action="store_true", help="Append to Sheets; default prints the rows")
    args = parser.parse_args()
    emits_results = args.command in {"run", "run-all", "run-case", "check-health", "check-guest-prediction"}
    try:
        with artifact_execution() if emits_results else nullcontext():
            if args.command == "sync":
                sync(args.dry_run, args.sheets)
            elif args.command == "run":
                if not run_group(args.group, ci_artifact=args.ci_artifact):
                    raise SystemExit(1)
            elif args.command == "run-all":
                success = run_all(args.guest_image, args.health_url, args.guest_url)
                sync(False, args.sheets)
                if not success:
                    raise SystemExit(1)
            elif args.command == "run-case":
                if not run_case(args.case_id, args.health_url, args.guest_url, args.guest_image):
                    raise SystemExit(1)
            elif args.command == "check-health":
                if not check_health(args.url):
                    raise SystemExit(1)
            elif args.command == "run-history":
                for line in run_history(args.artifacts, RunEvent.from_env(), write=args.write):
                    print(line)
            elif args.command == "import-results":
                import_results(Path(args.root))
            elif args.command == "check-guest-prediction":
                if not check_guest_prediction(args.url, args.file):
                    raise SystemExit(1)
    except (RuntimeError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
