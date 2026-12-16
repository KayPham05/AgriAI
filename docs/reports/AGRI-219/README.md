# AGRI-219 — Chuẩn hóa tên bệnh tiếng Việt có dấu trên giao diện

- **Trạng thái:** Ready for PR ([PR #135](https://github.com/KayPham05/AgriAI/pull/135), gộp trong AGRI-223)
- **Nhánh:** `AGRI-223-catalog-medicine-images` (gộp từ `AGRI-219-220-ui-polish`)
- **Kiểm tra mới (2026-12-15 11:05 +07:00):** `TomatoOnlyCatalogMigrationTests` **17/17 pass** trên Docker PostgreSQL (bao gồm `VietnameseDiseaseNamesMigration_NormalizesLegacyNames_PreservesCustomNames_AndRevertsCleanly`); Backend `AgriVision.UnitTests` **306/306 pass**; Frontend `tsc --noEmit`, `biome lint` (310 tệp) pass và Vitest pass (`692/693` ở lần chạy song song với Docker + `49/49` khi chạy lại `AdminCrmPage.integration.test.tsx`, `RecommendedMedicines.test.tsx`, `predictionApi.test.ts`).
- **Chưa chạy / Bị chặn:** Full `ApiTests`, Playwright E2E, và chạy `--migrate` lên staging sau khi merge.

## Nguồn thay đổi

| Phạm vi | Tệp | Nội dung |
| --- | --- | --- |
| Migration | `backend/src/AgriVision.Infrastructure/Persistence/Migrations/20261215091500_TomatoVietnameseDiseaseNames.cs` | Cập nhật `diseases.vietnamese_name` cho 9 lớp bệnh cà chua chưa có dấu, giữ nguyên bản ghi admin đã sửa tùy chỉnh |
| Frontend helper | `frontend/src/lib/diseaseNames.ts` | Chuẩn hóa nhãn không dấu từ dataset/snapshot cũ sang tiếng Việt có dấu chuẩn |
| Frontend API | `frontend/src/services/knowledgeApi.ts`, `frontend/src/services/predictionApi.ts` | Áp dụng `formatDiseaseDisplayName` cho `recordName`, `loadAllPairs`, kết quả chẩn đoán và lịch sử |
| Unit tests | `frontend/tests/unit/diseaseNames.test.ts` | 22 test case kiểm tra toàn bộ 10 lớp cà chua và bảo toàn tên tùy chỉnh |

[Nhật ký công việc](../../task-logs/AGRI-219/AGRI-219-vietnamese-disease-names.md)
