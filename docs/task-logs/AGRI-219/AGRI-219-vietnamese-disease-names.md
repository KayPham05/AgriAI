# AGRI-219 - Chuẩn hóa tên bệnh tiếng Việt có dấu trên giao diện

- **Owner:** KayPham05 | **Branch:** `AGRI-223-catalog-medicine-images` | **Pull request:** [#135](https://github.com/KayPham05/AgriAI/pull/135)
- **Report:** [README.md](../../reports/AGRI-219/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Hoàn tất review PR #135; sau khi merge chạy `--migrate` và `--import-catalog-content` trên staging.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-15 09:24 +07:00] Chuẩn hóa tên bệnh cà chua tiếng Việt có dấu (DB migration + frontend fallback)
- **Changed:** `backend/src/AgriVision.Infrastructure/Persistence/Migrations/20261215091500_TomatoVietnameseDiseaseNames.cs`, `frontend/src/lib/diseaseNames.ts`, `frontend/src/services/knowledgeApi.ts`, `frontend/src/services/predictionApi.ts`, `frontend/tests/unit/diseaseNames.test.ts` - tạo migration cập nhật `diseases.vietnamese_name` cho 9 lớp bệnh cà chua chưa có dấu và thêm fallback hiển thị tiếng Việt có dấu cho cả snapshot cũ.
- **Verified:** Frontend `pnpm typecheck`, `pnpm lint` (0 lỗi/310 tệp), `pnpm test` (`693/693`, gồm `22/22` `diseaseNames.test.ts`), Backend `dotnet build` và `AgriVision.UnitTests` (`304/304`); Unrun/Blocked: `IntegrationTests`/`ApiTests` (Docker daemon chưa chạy), Playwright E2E, và `--migrate` trên DB.
- **Remaining:** Mở PR, kiểm tra CI và áp dụng migration lên staging/local DB.

### [2026-12-15 11:05 +07:00] Bổ sung integration test migration tên bệnh theo review PR #135
- **Changed:** `backend/tests/AgriVision.IntegrationTests/Persistence/TomatoOnlyCatalogMigrationTests.cs`, `docs/reports/AGRI-219/README.md` - thêm test PostgreSQL verify `20261215091500_TomatoVietnameseDiseaseNames` (chuẩn hóa 9 bệnh có dấu, giữ tên admin tùy chỉnh, và kiểm tra `Down()`), cập nhật liên kết nhánh `AGRI-223-catalog-medicine-images` / PR #135.
- **Verified:** `TomatoOnlyCatalogMigrationTests` (`17/17` pass trên Docker PostgreSQL); Unrun/Blocked: Playwright E2E và `--migrate` trên staging.
- **Remaining:** Đẩy bản sửa review lên PR #135 và chạy `--migrate` trên staging sau khi merge.
