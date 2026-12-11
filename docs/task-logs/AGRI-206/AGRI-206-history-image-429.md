# AGRI-206 - Lỗi 429 ở /history

- **Owner:** kats205 | **Branch:** `AGRI-206-history-image-429` (đã merge) | **Pull request:** [PR #108](https://github.com/KayPham05/AgriAI/pull/108)
- **Report:** [README.md](../../reports/AGRI-206/README.md) | **Status:** Done
- **Next / Blocker:** Dòng `Bug List` (Screen) chờ duyệt ghi; bug bản in lệch đề xuất tách riêng.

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

### [2026-12-09 22:44 +07:00] Sửa phát hiện Codex trên PR #108 (commit 3)
- **Changed:** `frontend/src/components/common/PrivateImage.tsx` - khi một ảnh nhận 429, ảnh của cùng tài khoản tạm dừng tới hết `Retry-After` (đặt trước khi trả slot, kiểm tra lại sau khi được cấp slot, không tốn lượt retry), tài khoản khác vẫn dùng slot trống theo FIFO, so mốc bằng `performance.now()`. `ReportModal.test.tsx`: mock "mở lại" và "đổi báo cáo" reject khi abort. `PrivateHistoryImage.test.tsx`: `afterEach` unmount rồi chạy timer đang chờ; thêm 4 test (tạm dừng hàng đợi, đổi tài khoản, FIFO sau tài khoản bị tạm dừng, slot vừa cấp khi có 429). `screen.json`: bước `WEB-HIST-03` dùng `Retry-After: 3`. README: khối trạng thái, bảng tái hiện (Chromium chỉ chạm quota 60/phút, concurrency 8 cô lập bằng phép thử song song riêng).
- **Verified:** CI commit 2 `f904dcc75a303afcad86d886de3d0a25e85f1c7a`: CI `48330053841` và Testcase `48330052779` success (`gh run view`). Local cho commit 3: Vitest 2 file 16/16 với `--sequence.shuffle --sequence.seed=108 --repeats=2` và seed 7; Vitest đầy đủ `--maxWorkers=3` 85 file / 613 test; `biome lint --error-on-warnings` sạch, `biome format` sạch trên 4 file đã sửa; `tsc --noEmit` rc=0; `test_config_contracts` 21/21; `git diff --check` sạch. Mỗi test mới đỏ trên bản code trước bản sửa tương ứng. Codex review chỉ đọc 4 vòng: vòng 4 không còn P1/P2; P3 cuối (assertion sau cooldown) đã sửa.
- **Remaining:** CI của SHA commit 3 chưa có kết quả khi ghi entry này; reviewer frontend duyệt; retest trên `main`.

### [2026-12-10 08:54 +07:00] Merge PR #108, retest trên main và kết thúc
- **Changed:** `docs/reports/AGRI-206/README.md`, task log này - khối trạng thái sang Done; không đổi code. PR #108 merge vào `main` thành `d59d68c` (2026-12-09T16:43:21Z).
- **Verified:** `main` `d59d68c`: CI `48352632390`, Testcase `48352632451` success; `Run History` Screen Failed 43/4 (`48276809209`) → Passed 47/0/0, API 87/0/0 (GET). Local trên `main` (2026-12-09, sau merge): Vitest 85 file / 613 test (`--maxWorkers=3`), `run screen` đạt, `tsc` sạch, `CorsContractTests` 2/2. Docker cô lập `agri206repro` dựng lại từ `d59d68c` (2026-12-10): request thô vẫn 429 theo thiết kế; Chromium `/history` 100 mẫu: 0 thẻ lỗi do 429 (trước 40), tối đa 6 request ảnh đồng thời, 100/100 ảnh với R2 stub. Kiểm tay: `/history` list và lưới, modal báo cáo, ảnh 404 đạt; bản in có ảnh nhưng báo cáo lệch khỏi trang (`@media print` không gỡ `translate`, có từ trước). Unrun: hộp thoại in thật, ảnh hết hạn; agy không chạy được (bị chặn quyền), kiểm bằng Playwright và built-in browser.
- **Remaining:** Ghi dòng `Bug List` (Screen) khi được duyệt; tách bug bản in lệch; Jira AGRI-206 do owner chuyển trạng thái.
