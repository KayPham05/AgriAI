"""Regression checks for the bug-fix pull request declaration check."""

import contextlib
import io
import json
import os
import unittest
from pathlib import Path
from unittest.mock import patch

import check_bug_pr
from check_bug_pr import check_pull_request, parse_labels

TEMPLATE = Path(__file__).resolve().parents[1] / "pull_request_template.md"

FILLED_BUG_SECTION = """
## Bug
### Jira
AGRI-301

### Root cause
History thumbnails were requested all at once and hit the concurrency limiter.

### Fix
Load thumbnails sequentially and retry on HTTP 429.

### Regression test IDs
WEB-HIST-07

### Evidence before fix
https://github.com/KayPham05/AgriAI/actions/runs/1

### Evidence after fix
https://github.com/KayPham05/AgriAI/actions/runs/2
"""


def body(*checked: str, bug_section: str = "") -> str:
    options = ["Bug fix", "Feature", "Refactor", "Documentation", "Test"]
    lines = ["## Jira Issue", "AGRI-301", "", "## Loại thay đổi"]
    lines += [f"- [{'x' if option in checked else ' '}] {option}" for option in options]
    return "\n".join(lines) + "\n" + bug_section


class BugPullRequestCheckTests(unittest.TestCase):
    def test_feature_pull_request_without_bug_declaration_passes(self) -> None:
        errors = check_pull_request("AGRI-145 Add run history writer", body("Feature"), [])
        self.assertEqual(errors, [])

    def test_feature_with_fix_commits_is_judged_only_by_pull_request_fields(self) -> None:
        errors = check_pull_request("AGRI-200 Catalog content", body("Feature"), ["enhancement"])
        self.assertEqual(errors, [])

    def test_complete_bug_fix_declaration_passes(self) -> None:
        errors = check_pull_request(
            "AGRI-301 Retry history thumbnails", body("Bug fix", bug_section=FILLED_BUG_SECTION), ["bug"]
        )
        self.assertEqual(errors, [])

    def test_fix_title_without_label_or_declaration_fails(self) -> None:
        errors = check_pull_request("fix(api): AGRI-1 reject empty body", body("Feature"), [])
        self.assertTrue(any("label `bug`" in error for error in errors))
        self.assertTrue(any("Bug fix" in error for error in errors))

    def test_fix_title_without_space_after_colon_requires_bug_declaration(self) -> None:
        for title in ("fix:AGRI-1 Retry request", "fix(api):AGRI-1 Retry request"):
            with self.subTest(title=title):
                errors = check_pull_request(title, body("Feature"), [])
                self.assertTrue(any("chưa chọn `Bug fix`" in error for error in errors), errors)

    def test_fix_title_variants_are_detected(self) -> None:
        for title in ("fix: AGRI-1 x", "fix(api): AGRI-1 x", "fix!: AGRI-1 x", "Fix(ui): AGRI-1 x"):
            with self.subTest(title=title):
                self.assertTrue(check_bug_pr.is_fix_title(title))
        for title in ("AGRI-1 fix login", "fixture: AGRI-1 x", "feat(fix): AGRI-1 x"):
            with self.subTest(title=title):
                self.assertFalse(check_bug_pr.is_fix_title(title))

    def test_bug_label_without_bug_fix_declaration_fails(self) -> None:
        errors = check_pull_request("AGRI-145 Rehearse failing assertion", body("Test"), ["bug"])
        self.assertTrue(any("Bug fix" in error for error in errors))

    def test_bug_fix_declaration_without_label_fails(self) -> None:
        errors = check_pull_request(
            "AGRI-301 Retry history thumbnails", body("Bug fix", bug_section=FILLED_BUG_SECTION), []
        )
        self.assertEqual(len(errors), 1)
        self.assertIn("label `bug`", errors[0])

    def test_missing_or_placeholder_jira_key_fails(self) -> None:
        for jira in ("", "AGRI-XXX", "Jira bug pending", "<!-- AGRI-123 -->"):
            with self.subTest(jira=jira):
                section = FILLED_BUG_SECTION.replace("AGRI-301", jira, 1)
                errors = check_pull_request("AGRI-301 Fix", body("Bug fix", bug_section=section), ["bug"])
                self.assertTrue(any("Jira" in error for error in errors))

    def test_each_missing_bug_subsection_is_reported(self) -> None:
        for heading in check_bug_pr.BUG_SUBSECTIONS:
            with self.subTest(heading=heading):
                start = FILLED_BUG_SECTION.index(f"### {heading}")
                end = FILLED_BUG_SECTION.find("###", start + 4)
                section = FILLED_BUG_SECTION[:start] + (FILLED_BUG_SECTION[end:] if end != -1 else "")
                errors = check_pull_request("AGRI-301 Fix", body("Bug fix", bug_section=section), ["bug"])
                self.assertTrue(any(heading in error for error in errors), errors)

    def test_comment_only_subsection_counts_as_empty(self) -> None:
        section = FILLED_BUG_SECTION.replace(
            "Load thumbnails sequentially and retry on HTTP 429.", "<!-- Describe the fix -->"
        )
        errors = check_pull_request("AGRI-301 Fix", body("Bug fix", bug_section=section), ["bug"])
        self.assertEqual(errors, ["Mục `## Bug` thiếu nội dung `### Fix`."])

    def test_missing_or_unchecked_change_type_fails(self) -> None:
        for text in ("## Summary\nNo template", body()):
            with self.subTest(text=text[:20]):
                errors = check_pull_request("AGRI-145 Docs", text, [])
                self.assertTrue(any("Loại thay đổi" in error for error in errors))

    def test_shell_like_body_is_treated_as_text(self) -> None:
        marker = Path(os.environ.get("TEMP", ".")) / "check_bug_pr_should_not_exist"
        payload = f"$(touch {marker}) `touch {marker}` ; rm -rf /"
        errors = check_pull_request(payload, body("Feature") + payload, [])
        self.assertEqual(errors, [])
        self.assertFalse(marker.exists())

    def test_template_passes_after_selecting_a_non_bug_type(self) -> None:
        text = TEMPLATE.read_text(encoding="utf-8").replace("- [ ] Feature", "- [x] Feature", 1)
        self.assertEqual(check_pull_request("AGRI-145 Add template", text, []), [])

    def test_unfilled_template_declaring_bug_fix_reports_every_subsection(self) -> None:
        text = TEMPLATE.read_text(encoding="utf-8").replace("- [ ] Bug fix", "- [x] Bug fix", 1)
        errors = check_pull_request("AGRI-145 Fix", text, ["bug"])
        for heading in check_bug_pr.BUG_SUBSECTIONS:
            self.assertTrue(any(heading in error for error in errors), heading)

    def test_template_matches_project_rules(self) -> None:
        rules = (TEMPLATE.parents[1] / ".agents" / "rules" / "project_rules.md").read_text(encoding="utf-8")
        template = TEMPLATE.read_text(encoding="utf-8").replace("\r\n", "\n").strip()
        self.assertIn(template, rules.replace("\r\n", "\n"))

    def test_workflow_reruns_on_edits_and_keeps_pull_request_text_out_of_the_shell(self) -> None:
        workflow = (TEMPLATE.parent / "workflows" / "bug-fix-pr.yml").read_text(encoding="utf-8")
        triggers = "types: [opened, edited, reopened, synchronize, labeled, unlabeled]"
        self.assertIn(triggers, workflow)
        self.assertIn("permissions:\n  contents: read\n\n", workflow)
        self.assertNotIn("pull_request_target", workflow)
        self.assertNotIn("paths", workflow)
        run_lines = [line for line in workflow.splitlines() if line.strip().startswith("run:")]
        self.assertEqual(run_lines, ["        run: python .github/scripts/check_bug_pr.py"])
        for name in ("PR_TITLE", "PR_BODY", "PR_LABELS"):
            self.assertIn(f"          {name}: ${{{{", workflow)
        # A cancelled run of the latest event would leave the required check cancelled.
        self.assertNotIn("\nconcurrency:", workflow)

    def test_fenced_checkbox_does_not_declare_bug_fix(self) -> None:
        for fence in ("```", "~~~"):
            with self.subTest(fence=fence):
                example = f"\n## Notes\n{fence}markdown\n## Loại thay đổi\n- [x] Bug fix\n{fence}\n"
                errors = check_pull_request("AGRI-145 Template docs", body("Feature") + example, [])
                self.assertEqual(errors, [])

    def test_fenced_checkbox_inside_change_type_section_is_ignored(self) -> None:
        text = body("Feature").replace("- [ ] Bug fix", "```\n- [x] Bug fix\n```")
        self.assertEqual(check_pull_request("AGRI-145 Template docs", text, []), [])

    def test_indented_code_checkbox_is_not_a_tick(self) -> None:
        indented = "## Jira Issue\nAGRI-145\n\n## Loại thay đổi\n\n    - [x] Feature\n"
        errors = check_pull_request("AGRI-145 Docs", indented, [])
        self.assertEqual(errors, ["Mục `## Loại thay đổi` chưa chọn loại thay đổi nào."])
        text = body("Feature").replace("- [ ] Bug fix", "\n    - [x] Bug fix")
        self.assertEqual(check_pull_request("AGRI-145 Docs", text, []), [])

    def test_inline_triple_backtick_does_not_open_a_fence(self) -> None:
        text = "```example``` is inline code.\n" + body("Bug fix", bug_section=FILLED_BUG_SECTION)
        self.assertEqual(check_pull_request("AGRI-301 Fix", text, ["bug"]), [])

    def test_comment_marker_inside_fence_is_literal(self) -> None:
        section = FILLED_BUG_SECTION.replace(
            "https://github.com/KayPham05/AgriAI/actions/runs/1", "```html\n<!-- broken markup\n```"
        ).replace(
            "### Evidence after fix\n", "### Evidence after fix\n<!-- Passing CI run or retest result. -->\n"
        )
        errors = check_pull_request("AGRI-301 Fix", body("Bug fix", bug_section=section), ["bug"])
        self.assertEqual(errors, [])

    def fill_template(self, **subsections: str) -> str:
        """Fill the real template below each guidance comment, as authors do."""
        template = TEMPLATE.read_text(encoding="utf-8").replace("- [ ] Bug fix", "- [x] Bug fix", 1)
        values = {"Jira": "AGRI-301", "Root cause": "Cause", "Fix": "Fix", "Regression test IDs": "WEB-HIST-07",
                  "Evidence before fix": "Run 1 failed", "Evidence after fix": "Run 2 passed"}
        values.update({key.replace("_", " ").capitalize(): value for key, value in subsections.items()})
        for heading, text in values.items():
            start = template.index(f"### {heading}\n")
            comment_end = template.index("-->\n", start) + len("-->\n")
            template = template[:comment_end] + text + "\n" + template[comment_end:]
        return template

    def test_unclosed_comment_never_hides_later_headings(self) -> None:
        for root_cause in (
            "    <!-- broken markup",
            "\t<!-- broken markup",
            "- Parser received malformed HTML:\n    ```html\n    <!-- broken markup\n    ```",
            "Opened `<!--` and never closed it",
            "1. ```text\n   ParserError: invalid HTML\n   ```",
            "- ```text\n  ParserError: invalid HTML\n  ```",
            "2) ~~~\n   log\n   ~~~",
            "```diff\n- ```\n- old text\n+ new text\n```",
        ):
            with self.subTest(root_cause=root_cause):
                text = self.fill_template(root_cause=root_cause)
                self.assertEqual(check_pull_request("AGRI-301 Fix markup", text, ["bug"]), [])

    def test_multi_line_comment_is_not_hidden(self) -> None:
        # Only single-line comments are dropped; a multi-line one is read as text.
        hidden = body("Feature").replace("- [ ] Bug fix", "<!--\n- [x] Bug fix\n-->")
        errors = check_pull_request("AGRI-145 Docs", hidden, [])
        self.assertTrue(any("label `bug`" in error for error in errors))

    def test_list_indented_fence_is_code(self) -> None:
        text = body("Feature") + "\n## Notes\n- Example:\n    ```\n    ## Loại thay đổi\n    - [x] Bug fix\n    ```\n"
        self.assertEqual(check_pull_request("AGRI-145 Docs", text, []), [])

    def test_fenced_bug_section_does_not_satisfy_subsections(self) -> None:
        fenced = "\n## Notes\n```\n" + FILLED_BUG_SECTION + "```\n"
        errors = check_pull_request("AGRI-301 Fix", body("Bug fix") + fenced, ["bug"])
        for heading in check_bug_pr.BUG_SUBSECTIONS:
            self.assertTrue(any(heading in error for error in errors), heading)

    def test_fenced_evidence_inside_a_subsection_counts_as_content(self) -> None:
        section = FILLED_BUG_SECTION.replace(
            "https://github.com/KayPham05/AgriAI/actions/runs/1",
            "```text\n## Failed: WEB-HIST-07\n- [x] Bug fix\n```",
        )
        errors = check_pull_request("AGRI-301 Fix", body("Bug fix", bug_section=section), ["bug"])
        self.assertEqual(errors, [])

    def test_indented_code_with_fence_text_does_not_hide_later_subsections(self) -> None:
        root_cause = "The renderer mishandled this input:\n\n    ```markdown\n    Example input"
        text = self.fill_template(root_cause=root_cause)
        self.assertEqual(check_pull_request("AGRI-301 Fix markup", text, ["bug"]), [])

    def test_indented_backticks_do_not_end_a_top_level_fence(self) -> None:
        evidence = "```text\n    ```\n## Example heading inside the log\n```"
        text = self.fill_template(evidence_before_fix=evidence)
        self.assertEqual(check_pull_request("AGRI-301 Fix markup", text, ["bug"]), [])

    def test_list_fence_does_not_extend_beyond_its_list_item(self) -> None:
        evidence = "- ```text\n  Example input"
        text = self.fill_template(evidence_before_fix=evidence)
        self.assertEqual(check_pull_request("AGRI-301 Fix markup", text, ["bug"]), [])

    def test_heading_nested_in_a_list_does_not_end_the_bug_section(self) -> None:
        root_cause = "- The renderer mishandled this input:\n  ## Example heading\n  Example input"
        text = self.fill_template(root_cause=root_cause)
        self.assertEqual(check_pull_request("AGRI-301 Fix markup", text, ["bug"]), [])

    def test_empty_fenced_evidence_is_rejected(self) -> None:
        for evidence in ("~~~text\n\n~~~", "- ~~~text\n  \n  ~~~"):
            with self.subTest(evidence=evidence):
                text = self.fill_template(evidence_before_fix=evidence)
                errors = check_pull_request("AGRI-301 Fix markup", text, ["bug"])
                self.assertEqual(errors, ["Mục `## Bug` thiếu nội dung `### Evidence before fix`."])

    def test_collapsed_evidence_headings_do_not_end_the_bug_section(self) -> None:
        for evidence in (
            "<details>\n\n<summary>CI report</summary>\n\n## Regression report\n\nA test failed.\n\n</details>",
            "<details open><summary>CI report</summary>\n\n<details>\n\n### Inner report\n\n"
            "~~~html\n</details>\n~~~\n\n</details>\n\n## Regression report\n\nA test failed.\n\n</details>",
            "<details><summary>Previous run</summary>Test failed.</details>\n\n"
            "<details>\n\n## Regression report\n\nA test failed.\n\n</details>",
            "<details>\n\n## Regression report\n\nA test failed.</details>",
            "<details>\n\nThe output contains an escaped \\</details>\n\n"
            "## Regression report\n\nA test failed.\n\n</details>",
        ):
            with self.subTest(evidence=evidence):
                text = self.fill_template(evidence_before_fix=evidence)
                self.assertEqual(check_pull_request("AGRI-301 Fix markup", text, ["bug"]), [])

    def test_collapsed_example_does_not_change_the_selected_type(self) -> None:
        example = "\n## Notes\n\n<details>\n\n## Loại thay đổi\n- [x] Bug fix\n\n</details>\n"
        self.assertEqual(check_pull_request("AGRI-145 Docs", body("Feature") + example, []), [])

    def test_unclosed_details_does_not_hide_later_bug_subsections(self) -> None:
        text = self.fill_template(evidence_before_fix="<details>\n\nA test failed.")
        self.assertEqual(check_pull_request("AGRI-301 Fix markup", text, ["bug"]), [])

    def test_empty_list_evidence_is_rejected(self) -> None:
        for evidence in (
            "- ", "*", "+", "1.", "2)", "- <!-- Add evidence -->", "-\n  - \n", "- -",
            "<details>\n\n- \n\n</details>",
        ):
            with self.subTest(evidence=evidence):
                text = self.fill_template(evidence_before_fix=evidence)
                errors = check_pull_request("AGRI-301 Fix markup", text, ["bug"])
                self.assertEqual(errors, ["Mục `## Bug` thiếu nội dung `### Evidence before fix`."])

    def test_list_marker_in_fenced_output_is_kept_as_evidence(self) -> None:
        text = self.fill_template(evidence_before_fix="~~~text\n-\n~~~")
        self.assertEqual(check_pull_request("AGRI-301 Fix markup", text, ["bug"]), [])

    def test_labels_are_parsed_from_json_array_only(self) -> None:
        self.assertEqual(parse_labels('["bug", "enhancement"]'), ["bug", "enhancement"])
        self.assertEqual(parse_labels(""), [])
        for raw in ("bug", '{"name": "bug"}', "[1]"):
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                parse_labels(raw)

    def test_main_reads_environment_and_exits_on_errors(self) -> None:
        env = {"PR_TITLE": "fix: AGRI-1 x", "PR_BODY": body("Feature"), "PR_LABELS": json.dumps([])}
        with patch.dict("os.environ", env, clear=True), contextlib.redirect_stdout(io.StringIO()) as out:
            with self.assertRaises(SystemExit) as raised:
                check_bug_pr.main()
        self.assertEqual(raised.exception.code, 1)
        self.assertIn("::error::", out.getvalue())

    def test_main_passes_and_writes_summary(self) -> None:
        summary = Path(os.environ.get("TEMP", ".")) / "check_bug_pr_summary.md"
        self.addCleanup(lambda: summary.unlink(missing_ok=True))
        env = {
            "PR_TITLE": "AGRI-145 Docs",
            "PR_BODY": body("Documentation"),
            "PR_LABELS": "[]",
            "GITHUB_STEP_SUMMARY": str(summary),
        }
        with patch.dict("os.environ", env, clear=True), contextlib.redirect_stdout(io.StringIO()):
            check_bug_pr.main()
        self.assertIn("PASS", summary.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
