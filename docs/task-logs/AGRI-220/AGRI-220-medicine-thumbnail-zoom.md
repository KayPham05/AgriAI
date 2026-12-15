# AGRI-220 - Bổ sung ảnh thu nhỏ của thuốc và hỗ trợ thu phóng trong kết quả phân tích

- **Owner:** KayPham05 | **Branch:** `AGRI-219-220-ui-polish` | **Pull request:** pending
- **Report:** [README.md](../../reports/AGRI-220/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Kiểm chứng thêm trên CI (`ApiTests`, `IntegrationTests`, Playwright E2E) sau khi đẩy nhánh.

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
