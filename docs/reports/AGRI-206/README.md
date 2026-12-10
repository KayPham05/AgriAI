# AGRI-206 — Lỗi 429 và ảnh thumbnail sai ở /history

- **Owner:** kats205 | **Branch:** `AGRI-206-history-image-429` (đã merge) | **Pull request:** [PR #108](https://github.com/KayPham05/AgriAI/pull/108), merge `d59d68c`
- **Jira:** [AGRI-206](https://phamtan.atlassian.net/browse/AGRI-206) (Bug, High, Severity Major) | **Task log:** [AGRI-206-history-image-429.md](../../task-logs/AGRI-206/AGRI-206-history-image-429.md)
- **Status:** Done. Fail trước sửa: Testcase `48276809209`, CI `48276809588` (`bb53b56`). Retest trên `main` `d59d68c`: CI `48352632390`, Testcase `48352632451` success; `Run History` Screen 47/0/0. Repro Docker sau sửa: 0/100 thẻ lỗi do 429 (trước 40/100), tối đa 6 request ảnh đồng thời.
- **Next / Blocker:** Dòng `Bug List` (Screen) chờ duyệt ghi. Bản in báo cáo bị lệch khỏi trang (có từ trước, không thuộc PR #108) đề xuất tách bug riêng.

## Tái hiện (`main` `bd6dab0`, stack Docker cô lập)

| Phép thử | Kết quả | Giới hạn |
|---|---|---|
| 20 request ảnh song song | 8 qua, 12 trả 429, `Retry-After: 1` | Concurrency 8 ([StorageTrafficLimits.cs:20](../../../backend/src/AgriVision.API/Middleware/StorageTrafficLimits.cs)) |
| 100 request, 6 song song | 60 qua, 40 trả 429 từ #61, `Retry-After: 60` | Policy `image` 60/phút (`StorageTrafficLimits.cs:23`) |
| 100 request song song, nới quota lên 10000/phút | 8 qua, 92 trả 429, `Retry-After: 1` | Chỉ concurrency 8 (cô lập) |
| Chromium mở `/history` với 100 mẫu | 60 qua, 40 trả 429; UI báo "Ảnh không còn khả dụng" | Chỉ quota 60/phút (HTTP/1.1, 6 kết nối nên không vượt 8) |

R2 được giả lập (request qua giới hạn trả 503 thay cho ảnh); chỉ mã 429 là lỗi cần xét. Giới hạn concurrency 8 chỉ được chạm bằng phép thử song song riêng (≥9 request cùng lúc, ví dụ HTTP/2 hoặc nhiều tab), không qua lượt Chromium. Bằng chứng ngoài repo: `E:\AgriAI-evidence\AGRI-206\repro\` (`SUMMARY.txt`).

## Nguyên nhân

[PrivateImage.tsx:18-45](../../../frontend/src/components/common/PrivateImage.tsx) fetch ngay khi mount cho tới 100 thẻ; `:31-37` coi mọi `!response.ok`, kể cả 429, là ảnh không còn khả dụng và không retry.

## Test hồi quy

| ID | Test | Trước khi sửa |
|---|---|---|
| `WEB-HIST-01` | Giới hạn fetch đồng thời dưới 8 | Fail: 30 đồng thời |
| `WEB-HIST-02` | Chỉ tải khi thumbnail gần viewport | Fail: 30 fetch khi chưa hiển thị |
| `WEB-HIST-03` | Retry sau `Retry-After` khi 429 | Fail: không retry |

Nguồn: [PrivateHistoryImage.test.tsx](../../../frontend/tests/component/views/PrivateHistoryImage.test.tsx); registry: `tools/testcase-workflow/config/cases/screen.json`, `test-groups.json`.

## Sửa và kiểm chứng local

[PrivateImage.tsx](../../../frontend/src/components/common/PrivateImage.tsx): tối đa 6 fetch đồng thời, chỉ tải khi thumbnail gần viewport (`IntersectionObserver`), retry tối đa 3 lần theo `Retry-After` khi 429; khi một ảnh nhận 429, mọi ảnh của cùng tài khoản tạm dừng tới hết `Retry-After` (backend tính quota theo người dùng) nên không gửi thêm request trong cửa sổ đã hết quota, còn tài khoản khác vẫn dùng slot trống theo thứ tự FIFO; timeout 30 giây mỗi lượt tải. [ReportModal.tsx](../../../frontend/src/components/modals/ReportModal.tsx): nút in chờ ảnh lá. CI sau commit 2 (`f904dcc`): CI `48330053841`, Testcase `48330052779` success. Kiểm chứng của commit 3: xem task log.
