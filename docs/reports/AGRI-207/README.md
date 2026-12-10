# AGRI-207 — Bản in báo cáo bị lệch khỏi trang

- **Owner:** kats205 | **Branch:** `AGRI-207-print-layout` | **Pull request:** [PR #111](https://github.com/KayPham05/AgriAI/pull/111)
- **Jira:** AGRI-207 (Bug) | **Task log:** [AGRI-207-print-layout.md](../../task-logs/AGRI-207/AGRI-207-print-layout.md)
- **Status:** Ready for PR. Test hồi quy đỏ trước sửa, xanh sau sửa; chưa kiểm tra bản in thật trên trình duyệt.
- **Next / Blocker:** Reviewer frontend duyệt; retest in thật sau merge.

## Nguyên nhân

[ReportModal.tsx:35](../../../frontend/src/components/modals/ReportModal.tsx) dùng `DialogContent`, vốn căn giữa bằng `-translate-x-1/2 -translate-y-1/2`. Tailwind v4 sinh thuộc tính `translate`, nhưng `@media print` ở [index.css](../../../frontend/src/index.css) chỉ đặt `transform: none`, nên `translate` vẫn còn khi in và trang bị dịch lệch. Animation vào của dialog cũng chưa được tắt khi in.

## Sửa

`@media print` → `.report-dialog` thêm `translate: none` và `animation: none`.

## Test hồi quy

| Test | Trước khi sửa | Sau khi sửa |
|---|---|---|
| `tests/tooling/printLayout.test.ts` (`translate`, `animation`) | Fail 3/3 (bản đầu có thêm `scale`) | Pass 2/2 |
