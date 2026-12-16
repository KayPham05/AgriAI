"""Read-only migration classifier, compatibility probe and summary reporter for CI.

Analyzes Entity Framework Core migrations between a base and head revision,
classifies SQL operations (AUTO / REVIEW / BLOCK), checks old-backend
compatibility against the upgraded temporary PostgreSQL 16 schema, and renders
GitHub Job Summary output without touching staging secrets or infrastructure.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import secrets
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

MIGRATION_ATTR_RE = re.compile(r'\[Migration\("([^"]+)"\)\]')
NORMALIZE_RE = re.compile(r"[^a-z0-9]")

ASSET_PREFIXES = (
    "backend/src/AgriVision.Infrastructure/Assets/",
    "database/content/",
)


def normalize_medicine_name(value: str) -> str:
    """Normalize medicine product names matching PostgreSQL regexp_replace(..., '[^a-z0-9]', '', 'g')."""
    return NORMALIZE_RE.sub("", value.lower())


def check_medicine_normalization(
    db_names: list[str],
    ref_keys: list[str],
) -> dict[str, Any]:
    """Compare database medicine names against packaging reference keys after normalization."""
    db_groups: dict[str, list[str]] = {}
    for name in db_names:
        norm = normalize_medicine_name(name)
        db_groups.setdefault(norm, []).append(name)

    ref_groups: dict[str, list[str]] = {}
    for key in ref_keys:
        norm = normalize_medicine_name(key)
        ref_groups.setdefault(norm, []).append(key)

    db_collisions = {k: v for k, v in db_groups.items() if len(v) > 1}
    ref_collisions = {k: v for k, v in ref_groups.items() if len(v) > 1}
    matched = sorted(k for k in db_groups if k in ref_groups)
    unmatched_db = sorted(name for k, names in db_groups.items() if k not in ref_groups for name in names)
    unmatched_ref = sorted(key for k, keys in ref_groups.items() if k not in db_groups for key in keys)

    return {
        "db_count": len(db_names),
        "ref_count": len(ref_keys),
        "matched_count": len(matched),
        "matched_keys": matched,
        "unmatched_db": unmatched_db,
        "unmatched_ref": unmatched_ref,
        "db_collisions": db_collisions,
        "ref_collisions": ref_collisions,
        "has_collision": bool(db_collisions or ref_collisions),
    }


def _file_sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def discover_migrations(migrations_dir: Path) -> dict[str, dict[str, str]]:
    """Return {migration_id: {'file': rel_name, 'sha256': digest}} sorted by migration ID."""
    if not migrations_dir.exists():
        return {}
    found: dict[str, dict[str, str]] = {}
    for cs_file in sorted(migrations_dir.glob("*.cs")):
        if cs_file.name.endswith(".Designer.cs") or cs_file.name.endswith("ModelSnapshot.cs"):
            continue
        designer = migrations_dir / f"{cs_file.stem}.Designer.cs"
        text = cs_file.read_text(encoding="utf-8-sig", errors="replace")
        match = MIGRATION_ATTR_RE.search(text)
        if not match and designer.exists():
            match = MIGRATION_ATTR_RE.search(designer.read_text(encoding="utf-8-sig", errors="replace"))
        if not match:
            continue
        mig_id = match.group(1)
        digest_input = _file_sha256(cs_file)
        if designer.exists():
            digest_input += ":" + _file_sha256(designer)
        found[mig_id] = {
            "file": cs_file.name,
            "sha256": hashlib.sha256(digest_input.encode("utf-8")).hexdigest(),
        }
    return dict(sorted(found.items()))


def script_ranges(head: list[str], applied: set[str]) -> list[tuple[str, str]]:
    """EF scripts exclude the start ID and include the end ID of each pending run."""
    ranges = []
    previous = "0"
    start = None
    for migration in head:
        if migration in applied:
            if start is not None:
                ranges.append((start, previous))
                start = None
        elif start is None:
            start = previous
        previous = migration
    if start is not None:
        ranges.append((start, previous))
    return ranges


def detect_migration_delta(
    base_dir: Path,
    head_dir: Path,
    changed_files: list[str] | None = None,
) -> dict[str, Any]:
    """Compare migrations between base and head directories and detect asset changes."""
    base_migs = discover_migrations(base_dir)
    head_migs = discover_migrations(head_dir)

    added = [mid for mid in head_migs if mid not in base_migs]
    deleted = [mid for mid in base_migs if mid not in head_migs]
    modified = [
        mid for mid in base_migs
        if mid in head_migs and base_migs[mid]["sha256"] != head_migs[mid]["sha256"]
    ]

    assets_changed = sorted({
        f.replace("\\", "/")
        for f in (changed_files or [])
        if any(f.replace("\\", "/").startswith(prefix) for prefix in ASSET_PREFIXES)
    })

    return {
        "base_ids": list(base_migs.keys()),
        "head_ids": list(head_migs.keys()),
        "added_ids": added,
        "deleted_existing": deleted,
        "modified_existing": modified,
        "assets_changed": assets_changed,
    }


def split_sql_statements(sql_text: str) -> list[str]:
    """Split PostgreSQL script into statements respecting quotes, comments and dollar-quoting."""
    sql_text = sql_text.lstrip("\ufeff")
    statements: list[str] = []
    buf: list[str] = []
    i = 0
    n = len(sql_text)
    in_single = False
    in_double = False
    dollar_tag: str | None = None

    while i < n:
        ch = sql_text[i]
        nxt = sql_text[i : i + 2]

        if dollar_tag is not None:
            if sql_text.startswith(dollar_tag, i):
                buf.append(dollar_tag)
                i += len(dollar_tag)
                dollar_tag = None
            else:
                buf.append(ch)
                i += 1
            continue

        if not in_single and not in_double:
            if nxt == "--":
                end = sql_text.find("\n", i)
                if end == -1:
                    break
                i = end + 1
                continue
            if nxt == "/*":
                end = sql_text.find("*/", i + 2)
                i = n if end == -1 else end + 2
                continue
            if ch == "$":
                tag_match = re.match(r"\$[A-Za-z_0-9]*\$", sql_text[i:])
                if tag_match:
                    dollar_tag = tag_match.group(0)
                    buf.append(dollar_tag)
                    i += len(dollar_tag)
                    continue

        if ch == "'" and not in_double:
            if in_single and nxt == "''":
                buf.append("''")
                i += 2
                continue
            in_single = not in_single
            buf.append(ch)
            i += 1
            continue

        if ch == '"' and not in_single:
            in_double = not in_double
            buf.append(ch)
            i += 1
            continue

        if ch == ";" and not in_single and not in_double:
            stmt = "".join(buf).strip()
            if stmt:
                statements.append(stmt)
            buf = []
            i += 1
            continue

        buf.append(ch)
        i += 1

    tail = "".join(buf).strip()
    if tail:
        statements.append(tail)
    return statements


_BENIGN_WRAPPER_RE = re.compile(
    r"^(?:BEGIN(?:\s+TRANSACTION)?|COMMIT(?:\s+TRANSACTION)?|START\s+TRANSACTION|SET\s+.+)$",
    re.IGNORECASE | re.DOTALL,
)
_EF_HISTORY_RE = re.compile(
    r'^(?:CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+"__EFMigrationsHistory"|INSERT\s+INTO\s+"__EFMigrationsHistory")(?=\s|\(|$)',
    re.IGNORECASE | re.DOTALL,
)
_SIMPLE_PG_TYPE = (
    r"(?:text|uuid|boolean|bool|integer|int|int4|int8|bigint|smallint|int2|"
    r"double\s+precision|real|float8|float4|bytea|jsonb|json|date|"
    r"(?:numeric|decimal)(?:\(\s*\d+(?:\s*,\s*\d+)?\s*\))?|"
    r"(?:character\s+varying|varchar|character|char)(?:\(\s*\d+\s*\))?|"
    r"timestamp(?:\(\s*\d+\s*\))?(?:\s+with(?:out)?\s+time\s+zone)?|"
    r"timestamptz(?:\(\s*\d+\s*\))?)"
)
_AUTO_ADD_NULLABLE_COL_RE = re.compile(
    rf"^ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:\"?[A-Za-z_][A-Za-z0-9_]*\"?\.)?\"?[A-Za-z_][A-Za-z0-9_]*\"?"
    rf"\s+ADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?\"?[A-Za-z_][A-Za-z0-9_]*\"?"
    rf"\s+{_SIMPLE_PG_TYPE}(?:\s+NULL)?$",
    re.IGNORECASE | re.DOTALL,
)
_REVIEW_KEYWORDS_RE = re.compile(
    r"^(?:UPDATE|DELETE|INSERT|DROP|TRUNCATE|LOCK|CREATE|GRANT|REVOKE|ALTER\s+DEFAULT\s+PRIVILEGES|DO\b)\b",
    re.IGNORECASE,
)


def _classify_statement(stmt: str) -> str:
    """Return 'IGNORE', 'AUTO', 'REVIEW', or 'UNKNOWN' for one SQL statement."""
    cleaned = " ".join(stmt.split())
    if not cleaned:
        return "IGNORE"
    if _BENIGN_WRAPPER_RE.match(cleaned) or _EF_HISTORY_RE.match(cleaned):
        return "IGNORE"
    if _AUTO_ADD_NULLABLE_COL_RE.match(cleaned):
        return "AUTO"
    if cleaned.upper().startswith("ALTER TABLE "):
        return "REVIEW"
    if _REVIEW_KEYWORDS_RE.match(cleaned):
        return "REVIEW"
    return "UNKNOWN"


def classify_sql(
    sql_text: str,
    delta: dict[str, Any],
    *,
    apply_ok: bool = True,
    compat_ok: bool = True,
    medicine_collision: bool = False,
) -> dict[str, Any]:
    """Classify the full migration delta + SQL into AUTO, REVIEW, BLOCK, or NONE."""
    reasons: list[str] = []
    statements = split_sql_statements(sql_text)
    kinds = [_classify_statement(s) for s in statements]
    meaningful = [(s, k) for s, k in zip(statements, kinds) if k != "IGNORE"]

    if delta.get("deleted_existing"):
        reasons.append(f"Deleted existing migrations: {', '.join(delta['deleted_existing'])}")
    if delta.get("modified_existing"):
        reasons.append(f"Modified existing migrations: {', '.join(delta['modified_existing'])}")
    if not apply_ok:
        reasons.append("Applying SQL onto temporary PostgreSQL 16 failed")
    if not compat_ok:
        reasons.append("Old backend compatibility probe failed on upgraded schema")
    if medicine_collision:
        reasons.append("Normalized medicine name collision detected")
    if delta.get("added_ids") and not meaningful:
        reasons.append("New migration(s) produced no executable SQL statements")

    unknown = [s for s, k in meaningful if k == "UNKNOWN"]
    if unknown:
        reasons.append(f"Unclassified SQL statement(s): {unknown[0][:80]}")

    if reasons:
        return {
            "classification": "BLOCK",
            "reasons": reasons,
            "statement_count": len(meaningful),
            "review_statements": [s for s, k in meaningful if k == "REVIEW"],
        }

    if not delta.get("added_ids") and not meaningful and not delta.get("assets_changed"):
        return {
            "classification": "NONE",
            "reasons": ["No new migrations or data-impacting assets detected"],
            "statement_count": 0,
            "review_statements": [],
        }

    review_stmts = [s for s, k in meaningful if k == "REVIEW"]
    review_reasons: list[str] = []
    if review_stmts:
        review_reasons.append(f"Contains {len(review_stmts)} REVIEW SQL statement(s) (DDL/DML/permissions/constraints)")
    if delta.get("assets_changed"):
        review_reasons.append(f"Data-impacting assets changed: {', '.join(delta['assets_changed'])}")

    if review_reasons:
        return {
            "classification": "REVIEW",
            "reasons": review_reasons,
            "statement_count": len(meaningful),
            "review_statements": review_stmts,
        }

    return {
        "classification": "AUTO",
        "reasons": ["Only simple nullable column additions detected (staging still applies manually)"],
        "statement_count": len(meaningful),
        "review_statements": [],
    }


def _http_json(
    url: str,
    *,
    method: str = "GET",
    payload: dict[str, Any] | None = None,
    token: str | None = None,
    timeout: float = 10.0,
) -> tuple[int, Any]:
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    headers: dict[str, str] = {}
    if data is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            if not raw:
                return resp.status, None
            try:
                return resp.status, json.loads(raw)
            except json.JSONDecodeError:
                return resp.status, raw
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8", errors="replace")
        return err.code, raw
    except (urllib.error.URLError, TimeoutError, OSError) as err:
        return 0, str(err)


def probe_compat(
    base_url: str,
    *,
    medicines_names: list[str] | None = None,
    ref_keys: list[str] | None = None,
) -> dict[str, Any]:
    """Run health, read and write probes against the base backend running on upgraded schema."""
    base = base_url.rstrip("/")
    checks: list[dict[str, Any]] = []
    ok = True

    def record(name: str, passed: bool, detail: str) -> None:
        nonlocal ok
        if not passed:
            ok = False
        checks.append({"name": name, "passed": passed, "detail": detail})

    status, health = _http_json(f"{base}/api/health")
    health_ok = (
        status == 200
        and isinstance(health, dict)
        and health.get("status") == "Healthy"
        and health.get("checks", {}).get("database") == "Healthy"
    )
    record("health", health_ok, f"HTTP {status}")

    p_status, plants = _http_json(f"{base}/api/plants")
    record("read_plants", p_status == 200 and isinstance(plants, list), f"HTTP {p_status}")

    m_status, meds = _http_json(f"{base}/api/medicines")
    meds_ok = m_status == 200 and (isinstance(meds, list) or (isinstance(meds, dict) and isinstance(meds.get("items"), list)))
    record("read_medicines", meds_ok, f"HTTP {m_status}")

    email = f"ci-mig-{secrets.token_hex(6)}@example.com"
    password = f"CiMig!{secrets.token_hex(8)}"
    reg_status, _ = _http_json(
        f"{base}/api/auth/register",
        method="POST",
        payload={"fullName": "CI Migration Probe", "email": email, "password": password},
    )
    record("auth_register", reg_status in (200, 201), f"HTTP {reg_status}")

    log_status, log_body = _http_json(
        f"{base}/api/auth/login",
        method="POST",
        payload={"email": email, "password": password},
    )
    token = log_body.get("token") if isinstance(log_body, dict) else None
    record("auth_login", log_status == 200 and bool(token), f"HTTP {log_status}")

    if token:
        prof_status, prof_body = _http_json(
            f"{base}/api/agricultural-profiles",
            method="POST",
            payload={"name": "CI Probe Plot", "description": "compat check"},
            token=token,
        )
        prof_id = prof_body.get("id") if isinstance(prof_body, dict) else None
        record("write_profile", prof_status in (200, 201) and bool(prof_id), f"HTTP {prof_status}")

        list_status, list_body = _http_json(f"{base}/api/agricultural-profiles", token=token)
        found = isinstance(list_body, list) and any(
            isinstance(item, dict) and item.get("id") == prof_id for item in list_body
        )
        record("read_profile", list_status == 200 and found, f"HTTP {list_status}")

        if prof_id:
            del_status, _ = _http_json(f"{base}/api/agricultural-profiles/{prof_id}", method="DELETE", token=token)
            record("delete_profile", del_status in (200, 204), f"HTTP {del_status}")

    medicine_check = None
    if medicines_names is not None and ref_keys is not None:
        medicine_check = check_medicine_normalization(medicines_names, ref_keys)

    return {
        "compat_ok": ok,
        "checks": checks,
        "medicine_normalization": medicine_check,
        "rollback_note": (
            "Old backend keeps old image/reference behavior until new backend deploys; "
            "stop writes before reverting application image after DB commit."
        ),
    }


def render_summary(report: dict[str, Any]) -> str:
    """Format migration report as concise GitHub Job Summary Markdown."""
    cls = report["classification"]
    delta = report["delta"]
    compat = report.get("compat") or {}
    lines = [
        f"## Migration Check (Read-Only Staging Gate): `{cls}`",
        "",
        "| Field | Value |",
        "|---|---|",
        f"| Base SHA | `{report['base_sha']}` |",
        f"| Head SHA | `{report['head_sha']}` |",
        f"| Base EF count / Head EF count | `{len(delta['base_ids'])}` -> `{len(delta['head_ids'])}` |",
        f"| Added migrations | `{', '.join(delta['added_ids']) or 'None'}` |",
        f"| SQL apply on temp PG16 | `{report['apply_ok']}` |",
        f"| Base backend compatibility | `{compat.get('compat_ok', 'N/A')}` |",
        f"| Staging policy | All staging migrations remain manual |",
        "",
        "### Reasons",
    ]
    for reason in report.get("reasons", []):
        lines.append(f"- {reason}")

    if delta.get("assets_changed"):
        lines.extend(["", "### Data-impacting assets", *[f"- `{p}`" for p in delta["assets_changed"]]])

    if compat.get("checks"):
        lines.extend(["", "### Base backend probes on upgraded schema"])
        for chk in compat["checks"]:
            mark = "PASS" if chk["passed"] else "FAIL"
            lines.append(f"- [{mark}] `{chk['name']}` ({chk['detail']})")

    med_norm = compat.get("medicine_normalization")
    if med_norm:
        lines.extend([
            "",
            "### Medicine normalization check",
            f"- DB: {med_norm['db_count']}, Ref: {med_norm['ref_count']}, Matched: {med_norm['matched_count']}, "
            f"Unmatched DB: {len(med_norm['unmatched_db'])}, Collisions: {med_norm['has_collision']}",
        ])

    if compat.get("rollback_note"):
        lines.extend(["", f"> **Rollback limit:** {compat['rollback_note']}"])

    return "\n".join(lines) + "\n"


def _load_json(path: str | None) -> Any:
    if not path:
        return None
    p = Path(path)
    if not p.exists():
        return None
    return json.loads(p.read_text(encoding="utf-8"))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Read-only migration check helper")
    sub = parser.add_subparsers(dest="cmd", required=True)

    ranges_p = sub.add_parser("script-ranges")
    ranges_p.add_argument("--applied", type=Path, required=True)
    ranges_p.add_argument("--head-dir", type=Path, required=True)
    ranges_p.add_argument("--expected", type=Path, required=True)

    probe_p = sub.add_parser("probe-compat")
    probe_p.add_argument("--base-url", required=True)
    probe_p.add_argument("--out", required=True)
    probe_p.add_argument("--medicines-json")
    probe_p.add_argument("--ref-json")

    ana_p = sub.add_parser("analyze")
    ana_p.add_argument("--base-sha", required=True)
    ana_p.add_argument("--head-sha", required=True)
    ana_p.add_argument("--base-migrations-dir", required=True)
    ana_p.add_argument("--head-migrations-dir", required=True)
    ana_p.add_argument("--sql-file", required=True)
    ana_p.add_argument("--apply-ok", default="true")
    ana_p.add_argument("--compat-file")
    ana_p.add_argument("--changed-files")
    ana_p.add_argument("--summary-out", required=True)
    ana_p.add_argument("--report-out", required=True)

    args = parser.parse_args(argv)

    if args.cmd == "script-ranges":
        applied = set(args.applied.read_text(encoding="utf-8").splitlines())
        head = list(discover_migrations(args.head_dir))
        if not head or not applied.issubset(head):
            parser.error("Head migrations must include all applied migration IDs")
        args.expected.write_text("".join(f"{mid}\n" for mid in head), encoding="utf-8")
        for start, end in script_ranges(head, applied):
            print(start, end)
        return 0

    if args.cmd == "probe-compat":
        meds = _load_json(args.medicines_json)
        ref_raw = _load_json(args.ref_json)
        ref_keys = None
        if isinstance(ref_raw, dict):
            ref_keys = list(ref_raw.keys())
        elif isinstance(ref_raw, list):
            ref_keys = [str(item.get("productName", item)) if isinstance(item, dict) else str(item) for item in ref_raw]
        res = probe_compat(args.base_url, medicines_names=meds, ref_keys=ref_keys)
        Path(args.out).write_text(json.dumps(res, indent=2) + "\n", encoding="utf-8")
        return 0 if res["compat_ok"] else 1

    changed = []
    if args.changed_files and Path(args.changed_files).exists():
        changed = [line.strip() for line in Path(args.changed_files).read_text(encoding="utf-8").splitlines() if line.strip()]

    delta = detect_migration_delta(Path(args.base_migrations_dir), Path(args.head_migrations_dir), changed)
    sql_path = Path(args.sql_file)
    sql_text = sql_path.read_text(encoding="utf-8-sig") if sql_path.exists() else ""
    apply_ok = args.apply_ok.lower() == "true"
    compat_raw = _load_json(args.compat_file)
    if args.compat_file:
        compat_ok = isinstance(compat_raw, dict) and compat_raw.get("compat_ok") is True
    else:
        compat_ok = True
    compat = compat_raw if isinstance(compat_raw, dict) else {}
    med_collision = bool((compat.get("medicine_normalization") or {}).get("has_collision"))

    result = classify_sql(
        sql_text,
        delta,
        apply_ok=apply_ok,
        compat_ok=compat_ok,
        medicine_collision=med_collision,
    )
    report = {
        "base_sha": args.base_sha,
        "head_sha": args.head_sha,
        "apply_ok": apply_ok,
        "delta": delta,
        "compat": compat,
        **result,
    }
    summary = render_summary(report)
    Path(args.report_out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    Path(args.summary_out).write_text(summary, encoding="utf-8")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as fh:
            fh.write(summary)
    return 1 if report["classification"] == "BLOCK" else 0


if __name__ == "__main__":
    sys.exit(main())
