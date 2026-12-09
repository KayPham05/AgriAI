# AGRI-206 — Lỗi 429 và ảnh thumbnail sai ở /history

- **Owner:** kats205 | **Branch:** `AGRI-206-history-image-429` | **Pull request:** [PR #108](https://github.com/KayPham05/AgriAI/pull/108)
- **Jira:** [AGRI-206](https://phamtan.atlassian.net/browse/AGRI-206) (Bug, High, Severity Major) | **Task log:** [AGRI-206-history-image-429.md](../../task-logs/AGRI-206/AGRI-206-history-image-429.md)
- **Status:** In Progress. Commit 1 thêm test hồi quy (CI fail có chủ đích, run `48276809209`); commit 2 sửa `PrivateImage.tsx`, `ReportModal.tsx` và CORS `Retry-After`, chờ CI.
- **Next / Blocker:** CI pass của commit 2, reviewer frontend duyệt, retest trên `main`.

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

## Sửa và kiểm chứng local

[PrivateImage.tsx](../../../frontend/src/components/common/PrivateImage.tsx): tối đa 6 fetch đồng thời, chỉ tải khi thumbnail gần viewport (`IntersectionObserver`), retry tối đa 3 lần theo `Retry-After` khi 429. Vitest đầy đủ 603/603 (coverage branches 74,55%, `PrivateImage.tsx` 88,7%); `workflow.py run screen` 16/16, gồm `WEB-HIST-01..03`; biome và tsc sạch. Chưa có bằng chứng CI sau sửa.
