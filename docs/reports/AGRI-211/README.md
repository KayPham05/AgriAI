# AGRI-211 — Playwright Test (Node) cho 40 ca E2E UI + HTML report

- **Branch:** `AGRI-211-playwright-report-e2e` | **Pull request:** pending
- **Jira:** [AGRI-211](https://phamtan.atlassian.net/browse/AGRI-211) | **Task log:** [AGRI-211-playwright-report.md](../../task-logs/AGRI-211/AGRI-211-playwright-report.md)
- **Status:** In Progress — 40 ca `E2E-*` đã chuyển sang Playwright Test (TypeScript), pass 40/40; chờ review, commit và CI thực tế.
- **Design / Plan:** [playwright_node_migration_design.md](playwright_node_migration_design.md) | [plan](../../plans/AGRI-211-playwright-node-migration-plan.md)

| Hạng mục | Thực hiện | Nguồn |
|---|---|---|
| 40 ca E2E | 7 file spec, tiêu đề test = `selector` trong registry, tag `@E2E-<ID>` + `@P0/P1/P2` | [frontend/tests/e2e/](../../../frontend/tests/e2e/) |
| ApiStub / fixtures | Port 1:1 từ `support.py`; fixture `newContext` bắt `pageerror` | [support/](../../../frontend/tests/e2e/support/) |
| Báo cáo | HTML (`.cache/playwright-report`) + trace/screenshot/video khi fail (`.cache/playwright-test-results`) + JSON cho workflow | [playwright.config.ts](../../../frontend/playwright.config.ts), [agrivision-json-reporter.ts](../../../frontend/tests/e2e/support/agrivision-json-reporter.ts) |
| Workflow | `executors.py`/`reports.py`/`test-groups.json`/`screen.json` dùng `pnpm exec playwright test`; `LIVE-*` vẫn dùng Python | [tools/testcase-workflow/](../../../tools/testcase-workflow/) |
| CI | `playwright-contract` cài Chromium bằng pnpm, upload thêm `.cache/playwright-test-results` | [testcase-workflow.yml](../../../.github/workflows/testcase-workflow.yml) |
| Đã xoá | `test_*.py` (7), `run_suite.py`, `html_report.py`, `test_playwright_report.py`; revert `support.py`, `browser_results.py` (patch lưu ở `.cache/agri211-python-report.patch`, không commit) | — |

**Kiểm chứng (local, Next.js production standalone):** `playwright test` 40/40; `workflow.py run playwright` 40/40 (122.6s); `run-case E2E-AUTH-01` và `E2E-PROF-01` pass (`matches=1`); `tools/testcase-workflow` unit tests 193/193; `sync --dry-run` 40 ca E2E `unchanged`.
**Vitest:** `pnpm exec vitest run --maxWorkers=3` đạt 88/88 file, 640/640 test; chạy song song hết cỡ trên máy 16 luồng thì test admin/app timeout do tranh CPU (flaky có sẵn, không đổi `src/`).
**Chưa pass / chưa chạy:** `pnpm format:check` fail do CRLF checkout trên Windows; `sync --dry-run` còn 87 `add` (API/WEB) chưa rõ nguyên nhân; CI chưa chạy.
