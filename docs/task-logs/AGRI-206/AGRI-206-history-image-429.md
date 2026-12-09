# AGRI-206 - Lỗi 429 ở /history

- **Owner:** kats205 | **Branch:** `AGRI-206-history-image-429` | **Pull request:** pending
- **Report:** [README.md](../../reports/AGRI-206/README.md) | **Status:** In Progress
- **Next / Blocker:** Chờ CI fail của PR (kỳ vọng Failed trên `Run History`), rồi commit 2 sửa app.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-09 17:00 +07:00] Tái hiện và thêm test hồi quy
- **Changed:** `frontend/tests/component/views/PrivateHistoryImage.test.tsx`, `tools/testcase-workflow/config/cases/screen.json`, `tools/testcase-workflow/config/test-groups.json` - 3 test và 3 testcase `WEB-HIST-01..03`; chưa sửa code ứng dụng.
- **Verified:** Vitest file này: 3 test cũ pass, 3 test mới fail đúng lý do; `test_config_contracts.py` 21/21; `unittest discover` 193/193; biome và tsc sạch. Tái hiện Docker cô lập trên `main` `bd6dab0` (xem README). Unrun: Vitest đầy đủ, `workflow.py run screen`, coverage.
- **Remaining:** Mở PR Bug fix, xác nhận lượt CI Failed, commit 2 sửa `PrivateImage.tsx`.
