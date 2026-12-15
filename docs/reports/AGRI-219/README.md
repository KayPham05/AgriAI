# AGRI-219 — Chuẩn hóa tên bệnh tiếng Việt có dấu trên giao diện

- **Trạng thái:** Ready for PR
- **Nhánh:** `AGRI-219-220-ui-polish` (base `origin/main` `7b8f6730`)
- **Kiểm tra mới (2026-12-15 09:24 +07:00):** Frontend `tsc --noEmit` & `biome lint` pass (0 lỗi, 310 tệp), Vitest **693/693 pass** (gồm 22/22 test `diseaseNames.test.ts`); Backend `dotnet build` pass (0 warning, 0 error), `AgriVision.UnitTests` **304/304 pass**.
- **Chưa chạy / Bị chặn:** Backend `IntegrationTests`/`ApiTests` (Docker daemon chưa chạy trên máy local), Playwright E2E, và chạy `--migrate` lên DB thật.

## Nguồn thay đổi

| Phạm vi | Tệp | Nội dung |
| --- | --- | --- |
| Migration | `backend/src/AgriVision.Infrastructure/Persistence/Migrations/20261215091500_TomatoVietnameseDiseaseNames.cs` | Cập nhật `diseases.vietnamese_name` cho 9 lớp bệnh cà chua chưa có dấu, giữ nguyên bản ghi admin đã sửa tùy chỉnh |
| Frontend helper | `frontend/src/lib/diseaseNames.ts` | Chuẩn hóa nhãn không dấu từ dataset/snapshot cũ sang tiếng Việt có dấu chuẩn |
| Frontend API | `frontend/src/services/knowledgeApi.ts`, `frontend/src/services/predictionApi.ts` | Áp dụng `formatDiseaseDisplayName` cho `recordName`, `loadAllPairs`, kết quả chẩn đoán và lịch sử |
| Unit tests | `frontend/tests/unit/diseaseNames.test.ts` | 22 test case kiểm tra toàn bộ 10 lớp cà chua và bảo toàn tên tùy chỉnh |

[Nhật ký công việc](../../task-logs/AGRI-219/AGRI-219-vietnamese-disease-names.md)
