# AGRI-206 - Lỗi 429 ở /history

- **Owner:** kats205 | **Branch:** `AGRI-206-history-image-429` | **Pull request:** [PR #108](https://github.com/KayPham05/AgriAI/pull/108)
- **Report:** [README.md](../../reports/AGRI-206/README.md) | **Status:** In Progress
- **Next / Blocker:** Push commit 2 (sửa app), xác nhận CI pass và dòng `Passed` trên `Run History`, rồi chờ reviewer.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-09 17:00 +07:00] Tái hiện và thêm test hồi quy
- **Changed:** `frontend/tests/component/views/PrivateHistoryImage.test.tsx`, `tools/testcase-workflow/config/cases/screen.json`, `tools/testcase-workflow/config/test-groups.json` - 3 test và 3 testcase `WEB-HIST-01..03`; chưa sửa code ứng dụng.
- **Verified:** Vitest file này: 3 test cũ pass, 3 test mới fail đúng lý do; `test_config_contracts.py` 21/21; `unittest discover` 193/193; biome và tsc sạch. Tái hiện Docker cô lập trên `main` `bd6dab0` (xem README). Unrun: Vitest đầy đủ, `workflow.py run screen`, coverage.
- **Remaining:** Mở PR Bug fix, xác nhận lượt CI Failed, commit 2 sửa `PrivateImage.tsx`.

### [2026-12-09 17:11 +07:00] CI fail của commit 1 và sửa PrivateImage
- **Changed:** `frontend/src/components/common/PrivateImage.tsx` - giới hạn 6 fetch đồng thời, tải theo viewport, retry 429 theo `Retry-After`; README và task log cập nhật số PR.
- **Verified:** Commit 1 (`bb53b56`): Testcase `48276809209` và CI `48276809588` fail đúng 3 test `WEB-HIST-01..03`; `Run History` Screen có dòng Failed của PR #108 (đọc GET). Local sau sửa: Vitest 603/603, `workflow.py run screen` 16/16, biome/tsc sạch. Unrun: CI sau sửa, `dotnet test` (không đổi backend).
- **Remaining:** Push commit 2, xác nhận CI pass và dòng `Passed` của PR #108, reviewer duyệt, retest trên `main`.

### [2026-12-09 21:55 +07:00] Codex review 7 vòng và sửa thêm trước commit 2
- **Changed:** `PrivateImage.tsx` (timeout 30 giây mỗi lượt tải, trả slot khi hủy ngay sau khi được cấp, `onSettledChange`, xóa state khi cleanup), `ReportModal.tsx` (nút in chờ ảnh tải xong hoặc lỗi, khóa theo mã báo cáo), `Program.cs` (CORS expose `Retry-After`), thêm `ReportModal.test.tsx` và `CorsContractTests` mới, siết `WEB-HIST-02/03`.
- **Verified:** Codex review chỉ đọc 7 vòng, vòng 7 không còn lỗi High/Medium. `dotnet test` `CorsContractTests` 2/2 (cần Docker). Vitest đầy đủ 85 file, 609 test đạt với `--maxWorkers=3`; chạy mặc định cùng Docker đang bật có vài test admin hết 5 giây (do tải máy, đạt khi chạy riêng). `workflow.py run screen` đạt, unittest workflow 193/193, biome và tsc sạch. Coverage `PrivateImage.tsx` branches 90,78%. Unrun: kiểm tra tay trên trình duyệt và bản in thật; Docker repro trên bản sửa.
- **Remaining:** Push commit 2, xác nhận CI pass và dòng `Passed` của PR #108, reviewer duyệt, retest trên `main`.
