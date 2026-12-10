# AGRI-208 - Writer Run History

- **Owner:** kats205 | **Branch:** `AGRI-208-run-history-writer` | **Pull request:** pending
- **Report:** [README.md](../../reports/AGRI-208/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Chờ reviewer; chưa kiểm với Google Sheets thật.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-10 12:31 +07:00] Đặt lại định dạng dòng Run History vừa ghi
- **Changed:** `tools/testcase-workflow/tcworkflow/sheets/{client,run_history}.py`, `tests/test_sheets_run_history.py`, `tests/helpers/fake_sheets.py` - sau `append` (INSERT_ROWS), dòng mới được đặt lại định dạng mặc định thay vì mang định dạng header; thêm test hồi quy.
- **Verified:** test mới đỏ rồi xanh; `compileall` exit 0; workflow unittest 194/194; `sync --dry-run` 131 unchanged; `git diff --check` sạch. Unrun: `.github/scripts`, dotnet, Vitest, Playwright, live HTTP, ghi Google Sheets thật.
- **Remaining:** Review PR; sau merge, quan sát dòng `Run History` kế tiếp trên hai workbook.
