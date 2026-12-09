# AGRI-206 — Lỗi 429 và ảnh thumbnail sai ở /history

- **Owner:** kats205 | **Branch:** `AGRI-206-history-image-429` | **Pull request:** pending
- **Jira:** [AGRI-206](https://phamtan.atlassian.net/browse/AGRI-206) (Bug, High, Severity Major) | **Task log:** [AGRI-206-history-image-429.md](../../task-logs/AGRI-206/AGRI-206-history-image-429.md)
- **Status:** In Progress. Commit 1 chỉ thêm test hồi quy (đang fail có chủ đích); chưa sửa code ứng dụng.
- **Next / Blocker:** CI fail của PR, rồi commit 2 sửa [PrivateImage.tsx](../../../frontend/src/components/common/PrivateImage.tsx).

## Tái hiện (`main` `bd6dab0`, stack Docker cô lập)

| Phép thử | Kết quả | Giới hạn |
|---|---|---|
| 20 request ảnh song song | 8 qua, 12 trả 429, `Retry-After: 1` | Concurrency 8 ([StorageTrafficLimits.cs:20](../../../backend/src/AgriVision.API/Middleware/StorageTrafficLimits.cs)) |
| 100 request, 6 song song | 60 qua, 40 trả 429 từ #61, `Retry-After: 60` | Policy `image` 60/phút (`StorageTrafficLimits.cs:23`) |
| Chromium mở `/history` với 100 mẫu | 60 qua, 40 trả 429; UI báo "Ảnh không còn khả dụng" | Cả hai |

R2 được giả lập (request qua giới hạn trả 503 thay cho ảnh); chỉ mã 429 là lỗi cần xét. Bằng chứng ngoài repo: `E:\AgriAI-evidence\AGRI-206\repro\` (`SUMMARY.txt`).

## Nguyên nhân

[PrivateImage.tsx:18-45](../../../frontend/src/components/common/PrivateImage.tsx) fetch ngay khi mount cho tới 100 thẻ; `:31-37` coi mọi `!response.ok`, kể cả 429, là ảnh không còn khả dụng và không retry.

## Test hồi quy

| ID | Test | Trước khi sửa |
|---|---|---|
| `WEB-HIST-01` | Giới hạn fetch đồng thời dưới 8 | Fail: 30 đồng thời |
| `WEB-HIST-02` | Chỉ tải khi thumbnail gần viewport | Fail: 30 fetch khi chưa hiển thị |
| `WEB-HIST-03` | Retry sau `Retry-After` khi 429 | Fail: không retry |

Nguồn: [PrivateHistoryImage.test.tsx](../../../frontend/tests/component/views/PrivateHistoryImage.test.tsx); registry: `tools/testcase-workflow/config/cases/screen.json`, `test-groups.json`.
