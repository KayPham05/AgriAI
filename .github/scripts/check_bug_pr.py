"""Require a complete bug declaration on pull requests that fix a bug.

The title, body and labels arrive through environment variables and are only
parsed as text. A pull request counts as a bug fix when its body ticks
``Bug fix`` under ``## Loại thay đổi`` or its title starts with ``fix:`` /
``fix(scope):``. Such a pull request needs the ``bug`` label, a Jira key and
every ``### `` subsection of ``## Bug``. A ``bug`` label without the
``Bug fix`` declaration also fails, so the label and declaration always agree.
"""

from __future__ import annotations

import json
import os
import re
import sys

BUG_LABEL = "bug"
BUG_FIX_OPTION = "bug fix"
CHANGE_TYPE_HEADING = "Loại thay đổi"
BUG_HEADING = "Bug"
JIRA_SUBSECTION = "Jira"
BUG_SUBSECTIONS = (
    JIRA_SUBSECTION,
    "Root cause",
    "Fix",
    "Regression test IDs",
    "Evidence before fix",
    "Evidence after fix",
)

FIX_TITLE = re.compile(r"fix(?:\([^)\s]+\))?!?:", re.IGNORECASE)
JIRA_KEY = re.compile(r"\bAGRI-\d+\b")
# Only single-line comments are dropped, as in the template. An unclosed ``<!--`` stays as text,
# so it can never hide the headings after it; a tick inside a multi-line comment still counts.
HTML_COMMENT = re.compile(r"<!--.*?-->")
# Up to three spaces of indentation: four or more is an indented code block.
CHECKBOX = re.compile(r"^ {0,3}[-*+]\s+\[([ xX])\]\s+(.+?)\s*$")
LIST_ITEM = re.compile(r"^ {0,3}(?:[-*+]|\d{1,9}[.)])(?P<padding> +|$)")
FENCE = re.compile(r"^ {0,3}(`{3,}|~{3,})")

DETAILS_OPEN = re.compile(r"""^ {0,3}<details(?: (?:[^"'<>]|"[^"]*"|'[^']*')*)?>""", re.IGNORECASE)
DETAILS_CLOSE = re.compile(r"(?<!\\)</details *> *$", re.IGNORECASE)

Line = tuple[str, bool]  # (text, is_literal)


def is_fix_title(title: str) -> bool:
    return FIX_TITLE.match(title.strip()) is not None


def parse_labels(raw: str) -> list[str]:
    """Parse ``toJSON(github.event.pull_request.labels.*.name)`` output."""
    if not raw.strip():
        return []
    labels = json.loads(raw)
    if not isinstance(labels, list) or not all(isinstance(label, str) for label in labels):
        raise ValueError("PR_LABELS must be a JSON array of label names")
    return labels


def _opens_fence(text: str) -> str:
    match = FENCE.match(text)
    # A backtick fence cannot carry a backtick in its info string; ```x``` is inline code.
    if not match or (match.group(1)[0] == "`" and "`" in text[match.end():]):
        return ""
    return match.group(1)


def _closes_fence(text: str, fence: str) -> bool:
    match = FENCE.match(text)
    return bool(
        match
        and match.group(1)[0] == fence[0]
        and len(match.group(1)) >= len(fence)
        and not text[match.end():].strip()
    )


def _markdown_lines(body: str) -> list[Line]:
    """Mark fenced and nested text as literal and discard fence delimiters."""
    lines: list[Line] = []
    list_indents = [0]
    fence = ""
    for text in body.splitlines():
        text = text.expandtabs(4)
        if text.strip():
            indent = len(text) - len(text.lstrip(" "))
            while list_indents[-1] > indent:
                list_indents.pop()
                fence = ""  # A list fence ends when its containing item ends.

        contents = text[list_indents[-1]:]
        if fence:
            if _closes_fence(contents, fence):
                fence = ""
                lines.append(("", True))
            else:
                lines.append((text, True))
            continue

        nested = list_indents[-1] > 0
        while item := LIST_ITEM.match(contents):
            padding = len(item.group("padding"))
            # More than four spaces after a marker start indented code within the item.
            offset = item.start("padding") + (padding if 1 <= padding <= 4 else 1)
            list_indents.append(list_indents[-1] + offset)
            contents = contents[offset:]

        fence = _opens_fence(contents)
        if fence:
            lines.append(("", True))
        else:
            visible = HTML_COMMENT.sub("", contents)
            # Keep the original list prefix for checkboxes when the item contains text.
            lines.append((text[:list_indents[-1]] + visible if visible.strip() else "", nested))
    _mark_collapsed_details(lines)
    return lines


def _mark_collapsed_details(lines: list[Line]) -> None:
    """Keep collapsed text as evidence while hiding its headings and checkboxes."""
    pending: list[tuple[int, int]] = []
    starts: dict[int, int] = {}
    ends: dict[int, int] = {}
    for index, (text, is_literal) in enumerate(lines):
        if is_literal or text.startswith("    ") or text.lstrip(" ").startswith(">"):
            continue
        opening = DETAILS_OPEN.match(text)
        if opening:
            pending.append((index, opening.end()))
        closing = DETAILS_CLOSE.search(text)
        if closing and pending:
            start, offset = pending.pop()
            starts[start] = offset
            ends[index] = closing.start()

    # Only paired tags hide headings. A lone opening tag cannot swallow the form.
    depth = 0
    for index, (text, _) in enumerate(lines):
        if index in starts:
            depth += 1
        if depth:
            start = starts.get(index, 0)
            end = ends.get(index)
            lines[index] = (text[start:end], True)
        if index in ends:
            depth -= 1


def _sections(lines: list[Line], level: int) -> dict[str, list[Line]]:
    """Map each heading of exactly ``level`` to its lines up to the next heading of that level or higher."""
    sections: dict[str, list[Line]] = {}
    current: list[Line] | None = None
    heading = re.compile(rf"^ {{0,3}}(#{{1,{level}}})\s+(.+?)(?:\s+#+)?\s*$")
    for text, is_literal in lines:
        match = None if is_literal else heading.match(text)
        if match:
            current = sections.setdefault(match.group(2), []) if len(match.group(1)) == level else None
        elif current is not None:
            current.append((text, is_literal))
    return sections


def _has_content(lines: list[Line]) -> bool:
    return any(text.strip() for text, _ in lines)


def _checked_options(lines: list[Line]) -> set[str]:
    checked = set()
    for text, is_literal in lines:
        match = None if is_literal else CHECKBOX.match(text)
        if match and match.group(1) in "xX":
            checked.add(match.group(2).casefold())
    return checked


def check_pull_request(title: str, body: str, labels: list[str]) -> list[str]:
    top_sections = _sections(_markdown_lines(body), 2)
    errors: list[str] = []

    change_type = top_sections.get(CHANGE_TYPE_HEADING)
    checked = _checked_options(change_type or [])
    if change_type is None:
        errors.append(f"Thiếu mục `## {CHANGE_TYPE_HEADING}` theo `.github/pull_request_template.md`.")
    elif not checked:
        errors.append(f"Mục `## {CHANGE_TYPE_HEADING}` chưa chọn loại thay đổi nào.")

    declared = BUG_FIX_OPTION in checked
    has_label = BUG_LABEL in {label.casefold() for label in labels}
    if not (declared or has_label or is_fix_title(title)):
        return errors

    if not declared:
        reason = "có label `bug`" if has_label else "tiêu đề có dạng `fix:`"
        errors.append(f"PR {reason} nhưng chưa chọn `Bug fix` trong `## {CHANGE_TYPE_HEADING}`.")
    if not has_label:
        errors.append("PR sửa bug phải có label `bug`.")

    subsections = _sections(top_sections.get(BUG_HEADING, []), 3)
    for name in BUG_SUBSECTIONS:
        content = subsections.get(name, [])
        if not _has_content(content):
            errors.append(f"Mục `## {BUG_HEADING}` thiếu nội dung `### {name}`.")
        elif name == JIRA_SUBSECTION and not JIRA_KEY.search("\n".join(text for text, _ in content)):
            errors.append(f"`### {JIRA_SUBSECTION}` phải có key Jira dạng `AGRI-<số>`.")
    return errors


def main() -> None:
    try:
        labels = parse_labels(os.environ.get("PR_LABELS", ""))
    except ValueError as error:
        errors = [f"Không đọc được label của PR: {error}"]
    else:
        errors = check_pull_request(os.environ.get("PR_TITLE", ""), os.environ.get("PR_BODY", ""), labels)

    for error in errors:
        print(f"::error::{error}")
    verdict = "FAIL" if errors else "PASS"
    print(f"Bug fix PR check: {verdict}")
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        lines = [f"### Bug fix PR check: {verdict}", *(f"- {error}" for error in errors)]
        with open(summary_path, "a", encoding="utf-8") as summary:
            summary.write("\n".join(lines) + "\n")
    if errors:
        sys.exit(1)


if __name__ == "__main__":
    main()
