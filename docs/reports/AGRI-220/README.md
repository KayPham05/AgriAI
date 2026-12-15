# AGRI-220 — Bổ sung ảnh thu nhỏ của thuốc và hỗ trợ thu phóng trong kết quả phân tích

- **Trạng thái:** Ready for PR ([PR #135](https://github.com/KayPham05/AgriAI/pull/135), gộp trong AGRI-223)
- **Nhánh:** `AGRI-223-catalog-medicine-images` (gộp từ `AGRI-219-220-ui-polish`)
- **Kiểm tra mới (2026-12-15 11:05 +07:00):** Frontend `tsc --noEmit` & `biome lint` pass (0 lỗi, 310 tệp), Vitest (`692/693` khi chạy song song Docker, chạy lại 3 file gồm `AdminCrmPage.integration.test.tsx`, `RecommendedMedicines.test.tsx` 3/3, `predictionApi.test.ts` 42/42 đạt **49/49 pass**); Backend `AgriVision.UnitTests` **306/306 pass**, `TomatoOnlyCatalogMigrationTests` **17/17 pass**.
- **Chưa chạy / Bị chặn:** Full `ApiTests` và Playwright E2E.

## Nguồn thay đổi

| Phạm vi | Tệp | Nội dung |
| --- | --- | --- |
| Backend DTO & Service | `backend/src/AgriVision.Application/DTOs/Medicine/MedicineDtos.cs`, `backend/src/AgriVision.Application/Services/Implementations/MedicineService.cs` | Bổ sung `ImageUrl` vào `RecommendedMedicineDto` và map từ `Medicine.ImageKey` / ảnh tham chiếu trong `RecommendAsync` |
| Backend Unit Test | `backend/tests/AgriVision.UnitTests/Services/KnowledgeMedicineServiceTests.cs` | Kiểm chứng `RecommendAsync` trả về `ImageUrl` đúng định dạng catalog API khi có ảnh và `null` khi không có |
| Frontend API & Types | `frontend/src/types/index.ts`, `frontend/src/services/predictionApi.ts` | Thêm `imageUrl?: string \| null` vào `RecommendedMedicine` và ánh xạ an toàn (giữ tương thích snapshot cũ) |
| Frontend UI | `frontend/src/components/diagnosis/RecommendedMedicines.tsx` | Hiển thị thumbnail bo góc bên phải thẻ thuốc, ẩn sạch khi lỗi/thiếu ảnh, và hộp thoại Radix `Dialog` thu phóng `100%–300%` + đặt lại |
| Component Tests | `frontend/tests/component/diagnosis/RecommendedMedicines.test.tsx` | 3 test case kiểm tra thumbnail, hộp thoại thu phóng, fallback snapshot cũ và ẩn khi lỗi ảnh |

[Nhật ký công việc](../../task-logs/AGRI-220/AGRI-220-medicine-thumbnail-zoom.md)
