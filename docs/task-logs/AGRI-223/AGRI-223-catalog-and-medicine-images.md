# AGRI-223 — Danh mục thuốc, tên bệnh và ảnh bao bì

- **Owner:** phamtan606 | **Branch:** `AGRI-223-catalog-medicine-images` | **Pull request:** [#135](https://github.com/KayPham05/AgriAI/pull/135)
- **Report:** [README.md](../../reports/AGRI-223/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Review trước khi nhập vào `main`. Ba thuốc cần ảnh xác minh.

## Log

### [2026-12-15 10:19 +07:00] Xác minh ảnh R2 và catalog Docker

- **Changed:** Gắn ảnh thật cho bốn mục thuốc qua catalog R2 và migration. Lưu riêng ảnh bao bì Penncozeb 80WP nhãn Việt Nam.
- **Verified:** 5/5 đối tượng R2 khớp SHA-256. Cả hai cổng API và web Docker trả đúng 23/23 ảnh. DB Docker mới nhập 79 mục đã duyệt và có 23/26 mục thuốc gắn ảnh. Backend unit tests 304/304.
- **Remaining:** Tìm ảnh bao bì cho Perolis 170SC, Regalia 12SL và Triforce 500WG.

### [2026-12-15 10:36 +07:00] Gộp thay đổi vào AGRI-223

- **Changed:** Gộp nội dung catalog đã duyệt, chuẩn hóa tên bệnh, ảnh thu nhỏ trong kết quả chẩn đoán và tham chiếu R2. Bổ sung hướng dẫn Docker cho thành viên pull từ `main`.
- **Verified:** Backend unit 304/304, hai bộ test frontend 25/25, TypeScript và kiểm tra whitespace của patch đều đạt.
- **Remaining:** Review và merge vào `main`. Ba mục thuốc vẫn cần ảnh bao bì xác minh.

### [2026-12-15 10:46 +07:00] Đối chiếu hồ sơ và sửa kiểm tra CI của PR #135

- **Changed:** Ghi ngoại lệ đúng hai fingerprint Gitleaks của mã thuốc công khai. Test PostgreSQL kiểm tra 19 ảnh ở mốc cũ và 23 ảnh sau migration bổ sung. Mô tả PR ghi rõ các mục #67–#79 theo hồ sơ DOCX và AGRI-223.
- **Verified:** Gitleaks 8.24.2 quét lại commit bị báo và không còn phát hiện. Test migration PostgreSQL 1/1 đạt. Đối chiếu 13/13 mã băm DOCX, kiểm tra 23/23 ảnh qua API Docker khớp khóa R2.
- **Remaining:** Theo dõi CI của bản push mới. PR vẫn ở trạng thái Draft.

### [2026-12-15 10:47 +07:00] Giữ ngoại lệ đúng hai mã khi SHA thay đổi

- **Changed:** Thêm quy tắc khớp đúng hai dòng mã thuốc trong riêng tệp catalog v2 để áp dụng cả khi squash.
- **Verified:** Gitleaks 8.24.2 quét đúng commit bị báo mà không dùng fingerprint ngoại lệ và không phát hiện cảnh báo.
- **Remaining:** Kiểm tra lần chạy mới trên PR #135.

### [2026-12-15 11:05 +07:00] Sửa theo review PR #135 (zoom, backfill `ImageUrl`, test migration, `.gitleaksignore`, docs)

- **Changed:** Sửa khung zoom `RecommendedMedicines.tsx` (bỏ `justify-center` khi >100%, dùng `m-auto` và cursor `zoom-in`/`zoom-out`); backfill `ImageUrl` cho snapshot cũ trong `PredictionService.ReadStoredResultAsync` qua `IMedicineService.ResolveImageUrlsAsync` để frontend tin `imageUrl: null` (không bắn 404) và bỏ `hasImageUrlField` thừa ở `predictionApi.ts`; thêm integration test cho `20261215091500_TomatoVietnameseDiseaseNames` trong `TomatoOnlyCatalogMigrationTests.cs`; gỡ 2 dòng gắn SHA thừa trong `.gitleaksignore`; cập nhật header nhánh/PR #135 ở reports/task-logs `AGRI-219`, `AGRI-220` và đính chính PR #135 đang ở trạng thái `OPEN` (không phải `Draft` như ghi chú ở entry `10:46`).
- **Verified:** Frontend `pnpm typecheck` & `pnpm lint` (310 tệp, 0 lỗi), Vitest (`692/693` ở lượt chạy song song Docker, chạy lại `AdminCrmPage.integration.test.tsx`, `RecommendedMedicines.test.tsx` 3/3 và `predictionApi.test.ts` 42/42 đạt `49/49`); Backend `AgriVision.UnitTests` (`306/306`), `TomatoOnlyCatalogMigrationTests` (`17/17` trên Docker PostgreSQL); Unrun/Blocked: `ApiTests` đầy đủ và Playwright E2E.
- **Remaining:** Giữ nguyên `targetUse` của 3 thuốc mới đợt này để khớp SHA-256 hồ sơ DOCX (mở follow-up chỉnh văn bản và ký lại sau). Sau khi merge PR #135, chạy `--migrate` và `--import-catalog-content` trên staging (và đảm bảo bucket R2 có đủ 35 đối tượng).

### [2026-12-15 11:12 +07:00] Sửa `shrink-0` và `block` wrapper khi zoom >100% theo review vòng 2 PR #135

- **Changed:** `frontend/src/components/diagnosis/RecommendedMedicines.tsx`, `frontend/tests/component/diagnosis/RecommendedMedicines.test.tsx`, `docs/task-logs/AGRI-220/AGRI-220-medicine-thumbnail-zoom.md` - thêm `shrink-0` trên nút ảnh và đổi wrapper sang `block min-h-64` khi phóng to >100% để tránh flex-shrink co ảnh về 100%.
- **Verified:** Frontend `pnpm typecheck`, `pnpm lint` (310 tệp, 0 lỗi), `RecommendedMedicines.test.tsx` (`3/3` pass); Unrun/Blocked: full CI suite sẽ chạy lại sau khi push.
- **Remaining:** Theo dõi CI và review tiếp theo trên PR #135; giữ nguyên kế hoạch follow-up `targetUse` và lệnh `--migrate` / `--import-catalog-content` trên staging sau khi merge.
