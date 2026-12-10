# AGRI-207 - Bản in báo cáo bị lệch

- **Owner:** kats205 | **Branch:** `AGRI-207-print-layout` | **Pull request:** [PR #111](https://github.com/KayPham05/AgriAI/pull/111)
- **Report:** [README.md](../../reports/AGRI-207/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Reviewer frontend duyệt; kiểm tra in thật sau merge.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-10 12:40 +07:00] Tái hiện và sửa CSS in
- **Changed:** `frontend/src/index.css` (`.report-dialog` trong `@media print`: thêm `translate: none`, `animation: none`), `frontend/tests/tooling/printLayout.test.ts` (test mới) - bản in không còn giữ `translate` của dialog.
- **Verified:** test mới đỏ trước sửa, `vitest run tests/tooling/printLayout.test.ts tests/component/modals --maxWorkers=3` 22/22, `tsc --noEmit` sạch, `biome format` file test. Unrun: Vitest đầy đủ, kiểm tra in thật trên trình duyệt, `biome format src/index.css` (báo lệch CRLF có sẵn).
- **Remaining:** Reviewer duyệt; kiểm tra bản in thật.
