# AGRI-220 - Bổ sung ảnh thu nhỏ của thuốc và hỗ trợ thu phóng trong kết quả phân tích

- **Owner:** KayPham05 | **Branch:** `AGRI-223-catalog-medicine-images` | **Pull request:** [#135](https://github.com/KayPham05/AgriAI/pull/135)
- **Report:** [README.md](../../reports/AGRI-220/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Hoàn tất review PR #135 và kiểm tra CI sau khi đẩy bản sửa.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-15 09:24 +07:00] Thêm ảnh thu nhỏ thuốc khuyến nghị và hộp thoại thu phóng trong kết quả phân tích
- **Changed:** `backend/src/AgriVision.Application/DTOs/Medicine/MedicineDtos.cs`, `backend/src/AgriVision.Application/Services/Implementations/MedicineService.cs`, `backend/tests/AgriVision.UnitTests/Services/KnowledgeMedicineServiceTests.cs`, `frontend/src/types/index.ts`, `frontend/src/services/predictionApi.ts`, `frontend/src/components/diagnosis/RecommendedMedicines.tsx`, `frontend/tests/component/diagnosis/RecommendedMedicines.test.tsx` - trả về `ImageUrl` trong `RecommendedMedicineDto`, hiển thị ảnh thu nhỏ bên phải thẻ thuốc và bổ sung hộp thoại thu phóng `100%–300%`.
- **Verified:** Frontend `pnpm typecheck`, `pnpm lint` (0 lỗi/310 tệp), `pnpm test` (`693/693`, gồm `3/3` `RecommendedMedicines.test.tsx`), Backend `dotnet build` và `AgriVision.UnitTests` (`304/304`); Unrun/Blocked: `IntegrationTests`/`ApiTests` (Docker daemon chưa chạy), Playwright E2E.
- **Remaining:** Mở PR và kiểm tra CI.

### [2026-12-15 09:58 +07:00] Sửa hiển thị ảnh thu nhỏ thuốc cho bản ghi lịch sử cũ có `imageUrl: null`
- **Changed:** `frontend/src/components/diagnosis/RecommendedMedicines.tsx`, `frontend/tests/component/diagnosis/RecommendedMedicines.test.tsx` - fallback sang `/api/catalog/medicines/{medicineId}/image` ngay cả khi snapshot lịch sử cũ được backend trả về `"imageUrl": null`, đồng thời ẩn sạch nếu tải ảnh lỗi (`onError`).
- **Verified:** Frontend `pnpm typecheck`, `pnpm lint` (0 lỗi/310 tệp), `pnpm vitest run tests/component/diagnosis/RecommendedMedicines.test.tsx` (`3/3` pass); Unrun/Blocked: full suite Vitest và Docker-backed backend tests (chưa chạy lại cho bản vá 2 dòng này).
- **Remaining:** Commit & push bản sửa lên nhánh `AGRI-219-220-ui-polish` và kiểm tra lại trực quan trên modal *Chi tiết kết quả phân loại*.

### [2026-12-15 11:05 +07:00] Sửa khung zoom, backfill `ImageUrl` ở backend và bỏ fallback 404 theo review PR #135
- **Changed:** `frontend/src/components/diagnosis/RecommendedMedicines.tsx`, `frontend/src/services/predictionApi.ts`, `frontend/tests/component/diagnosis/RecommendedMedicines.test.tsx`, `backend/src/AgriVision.Application/Services/Implementations/PredictionService.cs`, `backend/src/AgriVision.Application/Services/Implementations/MedicineService.cs`, `backend/src/AgriVision.Infrastructure/Persistence/Repositories/MedicineRepository.cs`, `backend/tests/AgriVision.UnitTests/Services/PredictionServiceTests.cs`, `backend/tests/AgriVision.UnitTests/Services/KnowledgeMedicineServiceTests.cs` - bỏ `justify-center` khi phóng to >100% + dùng `m-auto` và đổi cursor `zoom-in`/`zoom-out`; backfill `ImageUrl` cho snapshot cũ ở `PredictionService.ReadStoredResultAsync` để frontend tin `imageUrl: null` (không bắn 404 cho 3 thuốc chưa có ảnh) và bỏ `hasImageUrlField` thừa.
- **Verified:** Frontend `pnpm typecheck`, `pnpm lint` (310 tệp), Vitest (`692/693` ở lượt chạy song song Docker, chạy lại 3 file liên quan + `AdminCrmPage.integration.test.tsx` đạt `49/49`), Backend `AgriVision.UnitTests` (`306/306`); Unrun/Blocked: `ApiTests`, Playwright E2E.
- **Remaining:** Đẩy bản sửa lên PR #135 và xác nhận CI.

### [2026-12-15 11:12 +07:00] Thêm `shrink-0` và chuyển wrapper sang `block` khi phóng to >100% theo review PR #135
- **Changed:** `frontend/src/components/diagnosis/RecommendedMedicines.tsx`, `frontend/tests/component/diagnosis/RecommendedMedicines.test.tsx` - thêm `shrink-0` cho nút ảnh và đổi wrapper sang `block min-h-64` khi `zoomPercent > MIN_ZOOM` để trình duyệt không co ảnh về 100% theo flex-shrink.
- **Verified:** Frontend `pnpm typecheck`, `pnpm lint` (310 tệp, 0 lỗi), `RecommendedMedicines.test.tsx` (`3/3` pass); Unrun/Blocked: full suite Vitest và Playwright E2E (chạy tiếp trên CI PR #135).
- **Remaining:** Theo dõi CI và review tiếp theo trên PR #135.
