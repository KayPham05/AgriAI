# AGRI-220 — Bổ sung ảnh thu nhỏ của thuốc và hỗ trợ thu phóng trong kết quả phân tích

- **Trạng thái:** Ready for PR
- **Nhánh:** `AGRI-219-220-ui-polish` (base `origin/main` `7b8f6730`)
- **Kiểm tra mới (2026-12-15 09:24 +07:00):** Frontend `tsc --noEmit` & `biome lint` pass (0 lỗi, 310 tệp), Vitest **693/693 pass** (gồm 3/3 test `RecommendedMedicines.test.tsx`); Backend `dotnet build` pass (0 warning, 0 error), `AgriVision.UnitTests` **304/304 pass**.
- **Chưa chạy / Bị chặn:** Backend `IntegrationTests`/`ApiTests` (Docker daemon chưa chạy trên máy local) và Playwright E2E.

## Nguồn thay đổi

| Phạm vi | Tệp | Nội dung |
| --- | --- | --- |
| Backend DTO & Service | `backend/src/AgriVision.Application/DTOs/Medicine/MedicineDtos.cs`, `backend/src/AgriVision.Application/Services/Implementations/MedicineService.cs` | Bổ sung `ImageUrl` vào `RecommendedMedicineDto` và map từ `Medicine.ImageKey` / ảnh tham chiếu trong `RecommendAsync` |
| Backend Unit Test | `backend/tests/AgriVision.UnitTests/Services/KnowledgeMedicineServiceTests.cs` | Kiểm chứng `RecommendAsync` trả về `ImageUrl` đúng định dạng catalog API khi có ảnh và `null` khi không có |
| Frontend API & Types | `frontend/src/types/index.ts`, `frontend/src/services/predictionApi.ts` | Thêm `imageUrl?: string \| null` vào `RecommendedMedicine` và ánh xạ an toàn (giữ tương thích snapshot cũ) |
| Frontend UI | `frontend/src/components/diagnosis/RecommendedMedicines.tsx` | Hiển thị thumbnail bo góc bên phải thẻ thuốc, ẩn sạch khi lỗi/thiếu ảnh, và hộp thoại Radix `Dialog` thu phóng `100%–300%` + đặt lại |
| Component Tests | `frontend/tests/component/diagnosis/RecommendedMedicines.test.tsx` | 3 test case kiểm tra thumbnail, hộp thoại thu phóng, fallback snapshot cũ và ẩn khi lỗi ảnh |

[Nhật ký công việc](../../task-logs/AGRI-220/AGRI-220-medicine-thumbnail-zoom.md)
