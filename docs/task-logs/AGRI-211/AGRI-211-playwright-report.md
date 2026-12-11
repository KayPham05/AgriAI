# AGRI-211 - Playwright HTML Report & Failure Artifacts

- **Branch:** `AGRI-211-playwright-report-e2e` | **Pull request:** pending
- **Report:** [README.md](../../reports/AGRI-211/README.md) | **Status:** In Progress (Playwright Node 40/40, chờ review/CI)
- **Next / Blocker:** Review, commit khi được yêu cầu; chạy CI thực tế.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-10 15:35 +07:00] Hoàn tất Phần A — Playwright HTML report & failure artifacts
- **Changed:** `frontend/tests/browser/e2e/{html_report.py,browser_results.py,support.py,run_suite.py}`, `frontend/tests/browser/test_playwright_report.py`, `.github/workflows/testcase-workflow.yml`, `docs/reports/AGRI-145/frontend_e2e_test_specification.md`, `docs/plans/2026-12-10-agri-211-playwright-report.md` — xuất HTML report mặc định tại `.cache/playwright-report/index.html`, bật `trace.zip`/`screenshot.png`/`video.webm` cho ca fail/retry, hỗ trợ `--retries`, và upload artifact `testcase-playwright-report` trên CI.
- **Verified:** `python -m compileall -q frontend/tests/browser tools/testcase-workflow`, `python -m unittest frontend/tests/browser/test_playwright_report.py -v` (3/3 passed), `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v` (passed, exit 0), `python tools/testcase-workflow/workflow.py sync --dry-run`, `git diff --check` (sạch). Chưa chạy toàn bộ 40 ca E2E trên Next.js server hay push CI thực tế.
- **Remaining:** Bổ sung E2E test (Phần B) nếu cần sau này; commit/PR khi được yêu cầu.

### [2026-12-10 16:52 +07:00] Chuyển 40 ca E2E sang Playwright Test (Node) và dọn runner Python
- **Changed:** `frontend/tests/e2e/**`, `frontend/playwright.config.ts`, `frontend/package.json`, `tools/testcase-workflow/` (config, runners, tests), `.github/workflows/testcase-workflow.yml`, rules/docs liên quan - 40 ca `E2E-*` chạy bằng `@playwright/test` với reporter JSON cho workflow; xoá `test_*.py`, `run_suite.py`, `html_report.py`; `LIVE-*` giữ Python. Thay hướng Python HTML report ở entry trước (patch lưu tại `.cache/agri211-python-report.patch`, không commit).
- **Verified:** `playwright test` 40/40; `workflow.py run playwright` 40/40; `run-case` E2E-AUTH-01 và E2E-PROF-01 pass; unittest `tools/testcase-workflow` 193/193; `sync --dry-run` 40 ca E2E unchanged; `compileall` và import `run_live_suite` OK. Unrun/Blocked: CI; `pnpm test` có test admin/app timeout do tải máy (không sửa file liên quan); `pnpm format:check` đỏ do CRLF trên Windows. Chi tiết: [README](../../reports/AGRI-211/README.md).
- **Remaining:** Review và commit khi được yêu cầu; chạy CI; `sync --dry-run` còn 87 `add` (API/WEB) và `VP-API-01` deprecated, chưa xác định nguyên nhân.

### [2026-12-10 17:10 +07:00] Xác minh lại Vitest
- **Changed:** Không đổi mã; chỉ chạy lại để làm rõ các timeout admin/app ở entry trước.
- **Verified:** `pnpm exec vitest run --maxWorkers=3` đạt 88/88 file, 640/640 test; `AdminOverview.test.tsx` chạy riêng pass (2/2, dưới 1s mỗi test). Timeout trước đó do chạy song song hết cỡ trên máy 16 luồng đang tải; Unrun/Blocked: CI, `format:check` (CRLF).
- **Remaining:** Review và commit khi được yêu cầu; chạy CI; làm rõ 87 `add` và `VP-API-01` trong `sync --dry-run`.

### [2026-12-10 18:30 +07:00] Sửa phát hiện review PR #116
- **Changed:** `fixtures.ts` (quay và đính kèm video cho context tạo bằng `newContext`), `executors.py` + `playwright.config.ts` (thư mục artifact và HTML riêng cho `run-case`, ghim `PLAYWRIGHT_HTML_OPEN=never`), `agrivision-json-reporter.ts` (hỗ trợ `--repeat-each`, lượt thiếu/skip không bao giờ thành `Passed`), `start-standalone.mjs` (auto-start copy `.next/static` và `public`), khôi phục giới hạn 1.000 dòng cho `config/cases/*.json` cùng hai test guard (về đúng `origin/main`), giữ nguyên mục lịch sử `run_suite.py` trong `production_test_automation_guide.md`.
- **Verified:** `playwright test` 40/40 (cổng 3100); auto-start + `--repeat-each=2` 4/4 và JSON đúng; video `.webm` giữ khi fail và xoá khi pass; unittest `tools/testcase-workflow` 195/195; Vitest `tests/tooling` 26/26; typecheck và Biome lint sạch. Codex review lượt 2 không chạy được (hết hạn mức), thay bằng Claude `/code-review high`: 1 phát hiện đã sửa, 1 nit về timeout nhóm 420s chưa xử lý.
- **Remaining:** Theo dõi CI của PR #116; kiểm tra thời gian job `playwright-contract` so với `timeout_seconds` 420; chờ duyệt design spec.

### [2026-12-11 08:05 +07:00] Document full and targeted test commands

- **Changed:** Added commands for full suites, testcase selection, Playwright UI and headed execution.
- **Verified:** Playwright lists 40 tests and the targeted browser case passed; targeted Vitest and Python tests passed; run-all CLI help and whitespace checks passed.
- **Remaining:** Full suites and GitHub Actions were not run for this documentation change. The local .NET test listing did not complete.
