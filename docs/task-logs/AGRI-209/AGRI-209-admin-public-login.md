# AGRI-209 - Admin public-page login routing

- **Owner:** kats205 | **Branch:** `AGRI-209-admin-public-login` | **Pull request:** pending
- **Report:** [README.md](../../reports/AGRI-209/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Chờ reviewer; chưa tái hiện trên trình duyệt thật.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-10 13:00 +07:00] Sửa chuyển hướng admin đăng nhập từ trang công khai
- **Changed:** `frontend/src/providers/AppProvider.tsx`, `frontend/tests/integration/app/App.authTiming.test.tsx`, `tools/testcase-workflow/config/{cases/screen,test-groups}.json` - admin đăng nhập ở trang công khai được đưa về `/` rồi `/admin`; thêm `WEB-AUTH-01`, `WEB-AUTH-02`.
- **Verified:** test đỏ trước sửa (7 failed, 5 passed), sau sửa 25/25 (App.authTiming + App.routing); `pnpm typecheck`, `biome check` hai tệp, `compileall`, workflow unittest 194/194, `sync --dry-run` (2 ca add), `git diff --check` sạch. Unrun: toàn bộ Vitest, Playwright, backend, Docker, trình duyệt thật, ghi Google Sheets.
- **Remaining:** Review PR; sau merge cập nhật Bug List dòng A7.
