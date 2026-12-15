# AGRI-223 — Danh mục thuốc, tên bệnh và ảnh bao bì

- **Owner:** phamtan606 | **Branch:** `AGRI-223-staging-triforce-deploy` | **Pull request:** [#135](https://github.com/KayPham05/AgriAI/pull/135), [#136](https://github.com/KayPham05/AgriAI/pull/136) đã merge
- **Report:** [README.md](../../reports/AGRI-223/README.md) | **Status:** In Progress
- **Next / Blocker:** Staging đã chạy `fff4fdd1` với 24/26 ảnh thuốc. Perolis 170SC và Regalia 12SL chưa có ảnh bao bì.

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

### [2026-12-15 12:03 +07:00] Đồng bộ ảnh staging và thêm ảnh Triforce 500WG

- **Changed:** Chép 5 ảnh bao bì đợt v2 từ R2 dev sang staging. Thêm ảnh Triforce 500WG (nguồn thuocbenh.com) vào R2 dev, `medicine_reference_objects.json`, `MedicinePackagingReferences.v3.json` và migration `20261215140000_TriforcePackagingImage`. Thêm test cho Triforce.
- **Verified:** Staging 5/5 `DA UPLOAD` (HEAD 200 sau upload). R2 dev Triforce khớp SHA-256. Backend unit 307/307. Test mới fail khi bỏ dòng manifest. Gitleaks 8.30.1 không phát hiện trên 3 tệp. Unrun/Blocked: `TomatoOnlyCatalogMigrationTests` (Docker tắt, 17/17 lỗi kết nối) và upload Triforce lên R2 staging (script đã gửi, chưa có xác nhận).
- **Remaining:** Chạy integration test trên Docker, upload Triforce lên staging, rồi mở PR. Perolis 170SC và Regalia 12SL chưa tìm được ảnh bao bì Việt Nam.

### [2026-12-15 12:08 +07:00] Chạy integration test migration Triforce trên Docker

- **Changed:** Không đổi code; cập nhật Next / Blocker ở đầu nhật ký.
- **Verified:** `TomatoOnlyCatalogMigrationTests` 17/17 và bộ integration thường (`Category!=RealCheckpoint&Category!=RealR2`) 111/111 trên Docker 29.8.2. Unrun/Blocked: RealCheckpoint, RealR2, ApiTests, frontend và Playwright (không có thay đổi frontend); upload Triforce lên R2 staging chưa có xác nhận.
- **Remaining:** Xác nhận ảnh Triforce trên R2 staging, commit và mở PR.

### [2026-12-15 12:14 +07:00] Xác nhận đủ ảnh tham chiếu trên R2 dev và staging

- **Changed:** Mở PR #136. Upload ảnh Triforce 500WG lên R2 staging bằng script chạy trên VM.
- **Verified:** R2 dev 36/36 khóa tham chiếu (25 thuốc, 11 cà chua), 25/25 ảnh thuốc khớp SHA-256. R2 staging 35/36 trước khi upload (chỉ thiếu Triforce), sau đó `DA UPLOAD triforce500wg` với HEAD 200. Unrun/Blocked: chưa so SHA-256 từng ảnh trên staging (chỉ kiểm HEAD).
- **Remaining:** Review và merge PR #136, rồi chạy `--migrate` trên staging.

### [2026-12-15 12:23 +07:00] Đồng bộ cách viết với PR #135

- **Changed:** Đổi tên migration `20261215140000_TriforcePackagingImage` (ghi ở mục 12:03) thành `20261215140000_AdditionalMedicinePackagingImagesV3`. `MedicinePackagingReferences.cs` đọc v3 bằng `.Concat` giống cách PR #135 thêm v2. Nội dung SQL và dữ liệu v3 giữ nguyên.
- **Verified:** Backend unit 307/307. Bộ integration thường (`Category!=RealCheckpoint&Category!=RealR2`) 111/111 trên Docker. Unrun/Blocked: RealCheckpoint, RealR2, ApiTests, frontend và Playwright (không có thay đổi API hay frontend).
- **Remaining:** Review và merge PR #136, rồi chạy `--migrate` trên staging.

### [2026-12-15 12:28 +07:00] Cập nhật hướng dẫn Docker cho ảnh Triforce

- **Changed:** `docs/docker_database_guide.md` mục 5: 24 mục thuốc có ảnh, 25 khóa ảnh thuốc, 36 đối tượng R2, migration `AdditionalMedicinePackagingImagesV3` gắn ảnh Triforce. Chỉ còn Perolis 170SC và Regalia 12SL chưa có ảnh.
- **Verified:** `git diff --check` sạch. Chỉ sửa tài liệu, không chạy lại test.
- **Remaining:** Review và merge PR #136, rồi chạy `--migrate` trên staging.

### [2026-12-15 12:54 +07:00] Triển khai migration V3 và ảnh Triforce lên staging

- **Changed:** Staging chuyển từ `871e5920` sang `fff4fdd1` (merge PR #136). Tạm dừng cron AGRI-213, backup `pre-migration/fff4fdd1…-20261215T054204Z-…dump.age` (SHA-256 `0aabaf53…8789c`; R2 lỗi 501 ở lần thử 1, lần 2 thành công). Dùng SQL do `dotnet ef migrations script --no-transactions` sinh cho V3, thêm khối kiểm tra; chạy bằng `agrivision_user`, `--single-transaction` (SHA-256 file `8a1ea508…5f9a6`). Sau đó `git merge --ff-only`, `staging.py update --no-rollback` (backup `pre-deploy/fff4fdd1…-20261215T055052Z-…dump.age`, SHA-256 `bfd9841b…f408`), rồi bật lại cron.
- **Verified:** SQL trả `UPDATE 1`, `INSERT 0 1`, `DO`, exit 0. EF có 25 ID, mới nhất `20261215140000_AdditionalMedicinePackagingImagesV3`; `medicines` 26, có ảnh 24; Triforce `t`. Controller trả `healthy`/`success`, `active.json` là `fff4fdd1`, ai-service, backend, frontend healthy, không có `paused`. `/api/medicines` trả `total 26`, `with_image 24`; ảnh Triforce qua API có SHA-256 `f4a58d1f…1132a`. Lượt `staging.py update` sau khi bật cron thoát 0, không deploy. Chưa kiểm tra giao diện web trên trình duyệt.
- **Remaining:** Perolis 170SC và Regalia 12SL chưa có ảnh bao bì.
