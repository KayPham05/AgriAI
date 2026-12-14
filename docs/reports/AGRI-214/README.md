# AGRI-214 · Staging Database Migration Automation

**Owner:** Chưa xác nhận | **Branch:** `AGRI-214-staging-auto-migration` | **Pull request:** [#130](https://github.com/KayPham05/AgriAI/pull/130)
**Status:** Ready for PR · Hoàn tất 5/5 mục Đợt 1 trên local/cô lập (giữ SEC-09A bước 2, mục 8 và HTTP 503) | **Report:** [AGRI-214](README.md) | [Task log](../../task-logs/AGRI-214/AGRI-214-staging-auto-migration.md)
**Next / Blocker:** Đã hoàn thành 5/5 mục Đợt 1 trên local/cô lập. Chờ rà soát trước khi commit/mở PR hoặc thao tác staging được duyệt; Đợt 2 hoãn.

## Log

### [2026-12-14 09:45 +07:00] Phân loại migration ảnh thuốc

- **Changed:** [Kế hoạch AGRI-214](../../plans/AGRI-214-staging-auto-migration-plan.md) đề xuất REVIEW cho toàn bộ `MedicineCatalogImages` do Up cập nhật hai URL bằng SQL.
- **Verified:** [PR #126](https://github.com/KayPham05/AgriAI/pull/126) tại `ddd2a0f1` có một migration mới, ba cột nullable và 19 khóa JSON riêng biệt. Chưa chạy migration hoặc kiểm tra VM.
- **Remaining:** Đo số thuốc khớp thực tế, thử trường hợp trùng tên và duyệt đúng kế hoạch theo SHA main sau merge.

### [2026-12-14 10:01 +07:00] Duyệt thiết kế và bắt đầu Phase 0

- **Changed:** [Kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md) ưu tiên REVIEW #126 trước AUTO cột nullable. Duyệt IAP một lần trong 30 phút, chặn ghi thuốc khi rollback, tách backup trước migration và deploy.
- **Verified:** [main](https://github.com/KayPham05/AgriAI/commit/1b4e31d6560166af94850b3818d8011c8bded1f4) có 20 ID EF. Đối chiếu [catalog](../../../database/content/tomato_catalog_content.json) với [JSON #126](https://github.com/KayPham05/AgriAI/blob/ddd2a0f1ef686930709cbc0f282b084320c562cd/backend/src/AgriVision.Infrastructure/Assets/MedicinePackagingReferences.v1.json) cho 19/23 thuốc khớp trên source.
- **Remaining:** DoD chưa đạt. Chưa kiểm tra VM, DB, restore hoặc chạy thử runner. Giữ guard AGRI-213.

### [2026-12-14 10:18 +07:00] Khảo sát staging và đề xuất tách quyền

- **Changed:** Bổ sung [kết quả Phase 0](../../plans/AGRI-214-staging-auto-migration-plan.md#checklist-phase-0) và [phương án SEC-09](../../plans/AGRI-214-staging-auto-migration-plan.md#7-phương-án-sec-09). Backend cấu hình superuser sở hữu DB và 19 bảng. Chưa quan sát được phiên TCP của backend.
- **Verified:** Theo output 0.1–0.9.3 do người vận hành cung cấp, 3/3 digest khớp [publish #49146144031 tại 1b4e31d6](https://github.com/KayPham05/AgriAI/actions/runs/49146144031/job/151182227516), EF khớp 20/20, 19/23 thuốc khớp và 0 trùng. R2 khớp SHA-256 cho 5/5 bản pre-deploy.
- **Remaining:** DoD chưa đạt. Chưa xác minh toàn bộ schema, phân quyền Docker/sudo, người duyệt IAP, lịch backup định kỳ hoặc khả năng restore. Chưa chạy migration.

### [2026-12-14 10:29 +07:00] Kiểm kê và diễn tập SEC-09A

- **Changed:** Đã duyệt [SEC-09A/B](../../plans/AGRI-214-staging-auto-migration-plan.md#7-phương-án-sec-09). Probe và backup phụ thuộc tài khoản khởi tạo. User cron ghi được Docker socket, script và .env.
- **Verified:** [Lượt thử local](../../plans/AGRI-214-staging-auto-migration-plan.md#bước-2--diễn-tập-sql-local-ngày-14122026) trên PostgreSQL 16.15, source `1b4e31d6`. Đúng 20 ID EF, 15/15 ca từ chối trước restore, dữ liệu và quyền 19/19 bảng khớp sau restore. Cần đặt lại ACL database và xác minh đóng phiên migrator.
- **Remaining:** DoD chưa đạt. Chưa thử qua HTTP, phục hồi khác cluster, giải mã R2 hoặc tách quyền vận hành. Không thay đổi staging.

### [2026-12-14 10:37 +07:00] Backend HTTP với tomari_runtime

- **Changed:** Cập nhật [quyền đã thử và bằng chứng HTTP](../../plans/AGRI-214-staging-auto-migration-plan.md#sec-09a--kiểm-thử-http-local). Hai lượt 500/42501 xác định cần DELETE trên cả prediction_details và prediction_images khi xóa lịch sử.
- **Verified:** Lượt `agri214-sec09-ea11e8fe90` tại `1b4e31d6` đạt 5/5 nhóm gồm đăng nhập, dự đoán DINOv2 thật, lịch sử, thông báo và ảnh qua S3 giả. Phiên PostgreSQL 16.15 trước/sau restart dùng runtime không đặc quyền quản trị. EF giữ 20/20 ID.
- **Remaining:** Thử lỗi liên quan kho ảnh và DB, tác vụ bảo trì, PostgreSQL 16.16 và SEC-09B. Chưa nghiệm thu R2 thật hoặc staging.

### [2026-12-14 10:45 +07:00] Lỗi sau xóa ảnh và tác vụ bảo trì local

- **Changed:** Ghi [ba ca lỗi ảnh](../../plans/AGRI-214-staging-auto-migration-plan.md#sec-09a--xóa-ảnh-và-dọn-ảnh-hết-hạn) và [import bằng role riêng](../../plans/AGRI-214-staging-auto-migration-plan.md#sec-09a--import-catalog). Hai API trả 500 và CLI trả 1 sau khi object đã mất. Thử lại không phục hồi ảnh.
- **Verified:** Docker local `1b4e31d6`, PostgreSQL 16.15, S3 giả. Sau trả quyền, dọn ảnh giữ 3/3 snapshot và ảnh còn hạn. Import 194 thay đổi, chạy lại 0. Dry-run và lỗi ghi giữ nguyên 19/19 bảng.
- **Remaining:** Chưa sửa thứ tự xóa hoặc triển khai role import. Chưa thử crash, R2 thật, PostgreSQL 16.16 hoặc staging.

### [2026-12-14 10:48 +07:00] Trình duyệt kế hoạch bảo vệ ảnh

- **Changed:** [Mục 8](../../plans/AGRI-214-staging-auto-migration-plan.md#8-bảo-vệ-ảnh-khi-ghi-db-thất-bại) đề xuất ghi yêu cầu xóa cùng giao dịch DB, xử lý nền và tối đa 6 lượt cho mỗi key.
- **Verified:** Rà tĩnh ba luồng và test lỗi kho hiện có tại `1b4e31d6`. Kết quả 10:45 là bằng chứng lỗi cũ. Chưa chạy các ca A–F của thiết kế mới.
- **Remaining:** Duyệt thay đổi phản hồi khi kho lỗi, lịch retry và thứ tự migration với #126. Chưa sửa lỗi.

### [2026-12-14 11:13 +07:00] Kiểm chứng xóa ảnh sau commit trên Docker

- **Changed:** Triển khai [mục 8.6](../../plans/AGRI-214-staging-auto-migration-plan.md#86-bản-triển-khai-local-ngày-14122026) trên nhánh local. HTTP 204 sau commit, worker xử lý riêng, migration REVIEW trước #126.
- **Verified:** 3/3 lỗi tái hiện trước sửa. Sau sửa 4/4 ca rollback giữ byte ảnh, 0 DELETE. API 350/350, unit 292/292, integration 108/108 trước chặn tái sử dụng key, 7/7 ca liên quan chạy lại sau thay đổi.
- **Remaining:** Chưa thử mất kết nối thật khi commit, dừng tiến trình, ba luồng đồng thời, restore hay R2 thật. Chưa đổi staging hoặc bật lịch.

### [2026-12-14 11:23 +07:00] Diễn tập phục hồi và xóa đồng thời

- **Changed:** [Mục 8.7](../../plans/AGRI-214-staging-auto-migration-plan.md#87-diễn-tập-sec-09a-trên-docker-local-ngày-14122026) ghi nhận 4 nhóm diễn tập. Middleware dùng chung trả 503 khi Npgsql báo lỗi tạm thời trực tiếp hoặc qua InvalidOperationException.
- **Verified:** Lượt `agri214-sec09-4c0292df44` đạt 2 điểm ngắt COMMIT, 2 SIGKILL, 3 thứ tự tranh khóa, restore 20/20 bảng và 21 ID EF. 294/294 unit, 50/50 API liên quan.
- **Remaining:** Chưa chạy lại toàn bộ API và integration sau sửa middleware. Chưa thử R2 thật, phục hồi cả cluster hoặc triển khai staging.

### [2026-12-14 11:28 +07:00] Thu gọn AGRI-214 cho một VM staging

- **Changed:** [Đợt 1](../../plans/AGRI-214-staging-auto-migration-plan.md#1-đợt-1--làm-trong-agri-214) chốt mục 8, SEC-09A, restore age từ R2, CI chỉ đọc với staging và runbook thủ công. Đợt 2 hoãn AUTO trên VM, IAP 30 phút, runner REVIEW, SEC-09B và hạ tầng cảnh báo mới.
- **Verified:** Rà guard staging.py và backup-postgres.sh. Giữ bằng chứng local 11:23, gồm 294 unit và 50 API. Lượt này chỉ cập nhật tài liệu.
- **Remaining:** Sau duyệt, chạy trọn bộ backend với `Category!=RealCheckpoint&Category!=RealR2`, chốt quyền PostgreSQL, thử restore age từ R2 vào DB riêng, bổ sung CI từ schema trước và hoàn thiện runbook. Đợt 2 không chặn #126.

### [2026-12-14 11:33 +07:00] Thu gọn SEC-09A cho một VM

- **Changed:** [Mục 5 và 7](../../plans/AGRI-214-staging-auto-migration-plan.md#7-phương-án-sec-09) giữ runtime, backup và cleanup. Owner tùy chọn. Người vận hành chạy migration bằng phiên riêng, không lưu thông tin đăng nhập trong app hay cron.
- **Verified:** Rà lại checklist và sơ đồ. Giữ kết quả bước 2, mục 8 và HTTP 503. Chỉ sửa tài liệu.
- **Remaining:** Chờ duyệt checklist Đợt 1. Không tạo hoặc diễn tập thêm tomari_migrator.

### [2026-12-14 11:35 +07:00] Chốt checklist Đợt 1

- **Changed:** Ghi nhận duyệt [5 mục Đợt 1](../../plans/AGRI-214-staging-auto-migration-plan.md#1-đợt-1--làm-trong-agri-214), giữ guard AGRI-213 và migration thủ công.
- **Verified:** Đối chiếu kế hoạch với kết quả mục 8.7. Chưa chạy thêm test trong lượt bàn giao.
- **Remaining:** Bắt đầu mục 1 với unit, API và integration, lọc `Category!=RealCheckpoint&Category!=RealR2`.

### [2026-12-14 11:50 +07:00] Hoàn tất mục 1: chạy đủ 3 bộ test backend

- **Changed:** Cập nhật [kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md#87-diễn-tập-sec-09a-trên-docker-local-ngày-14122026) và [task log](../../task-logs/AGRI-214/AGRI-214-staging-auto-migration.md) với kết quả kiểm thử mục 1 Đợt 1 trên working tree hiện tại.
- **Verified:** Build `backend/AgriVision.sln` (0 lỗi, 0 cảnh báo) và chạy tuần tự với `-m:1`, `--filter "Category!=RealCheckpoint&Category!=RealR2"` trên Docker local: `UnitTests` 294/294 (7 s), `ApiTests` 350/350 (2 m 16 s), `IntegrationTests` 108/108 (3 m 39 s); 0 failed, 0 skipped. Unrun: `RealCheckpoint`, `RealR2`.
- **Remaining:** Mục 2 Đợt 1 (chốt quyền tối thiểu `tomari_runtime`, `tomari_backup`, `tomari_cleanup` và `tomari_owner` nếu cần), mục 3–5. Chưa commit, push hay thay đổi staging.

### [2026-12-14 11:56 +07:00] Hoàn tất mục 2: chốt ma trận tối thiểu SEC-09A

- **Changed:** Chốt [ma trận quyền tối thiểu SEC-09A](../../plans/AGRI-214-staging-auto-migration-plan.md#sec-09a--ma-trận-quyền-tối-thiểu-chính-thức-14122026) cho `tomari_runtime`, `tomari_backup`, `tomari_cleanup` và `tomari_owner` (tùy chọn); không tạo `tomari_migrator`, `LOGIN` tạm hay role `health`.
- **Verified:** Lượt `agri214-sec09a-final-b6ad20c23d` trên PostgreSQL 16.15 (`--network none`, `ef_21.sql` SHA-256 `7AC67297...`) xác nhận 20 bảng, 8 hàm, 21 ID EF, ca cho phép của 3 role, 26/26 ca từ chối `42501` trước restore, mặc định `SELECT` cho `tomari_backup` trên đối tượng mới và `pg_restore` vào DB `template0` (20/20 bảng, 21/21 EF, `PUBLIC` `f|f`, 4/4 ca `42501`). Unrun: áp dụng trên staging VM.
- **Remaining:** Mục 4 (CI chỉ đọc), mục 5 (runbook thủ công) và mục 3 (chờ xác nhận đọc backup R2). Chưa commit, push hay thay đổi staging.

### [2026-12-14 12:06 +07:00] Hoàn tất mục 4: bổ sung CI chỉ đọc đối với staging

- **Changed:** Thêm [workflow kiểm tra migration](../../../.github/workflows/migration-check.yml), [script phân loại và probe](../../../.github/scripts/check_migrations.py) và [unit test](../../../.github/scripts/test_check_migrations.py) (chỉ đọc source, dùng PostgreSQL 16 tạm, xuất Job Summary và artifact).
- **Verified:** `test_check_migrations.py` đạt 6/6 (`AUTO`, `REVIEW`, `BLOCK`, asset, chuẩn hóa `#126`, probe + summary). Diễn tập Docker local `agri214-migcheck-bc0d5233e7` (`1b4e31d6` 20 ID -> working tree 21 ID `20261213120000_PendingImageDeletions`) phân loại `REVIEW`, áp dụng SQL thành công và 8/8 probe backend `1b4e31d6` đạt. Unrun: chạy workflow trên GitHub Actions.
- **Remaining:** Hoàn thiện runbook mục 5 và checklist phục hồi mục 3.

### [2026-12-14 12:07 +07:00] Hoàn tất mục 5: hoàn thiện runbook migration thủ công

- **Changed:** Bổ sung lệnh thao tác từng bước tiếng Việt trong [mục 5 và 6 kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md#5-runbook-migration-thủ-công-trên-staging) (dừng cron/ghi, `backup-postgres.sh pre-migration`, truy vấn kiểm tra trùng khóa `#126`, áp dụng SQL một transaction bằng phiên quản trị/owner riêng, giữ guard AGRI-213 và quy tắc `--no-rollback`).
- **Verified:** Rà lại 4 sơ đồ Mermaid và đối chiếu lệnh mẫu với `staging.py`, `backup-postgres.sh`. Không chứa secret hoặc thay đổi staging.
- **Remaining:** Chuẩn bị checklist mục 3 và chờ xác nhận phục hồi R2 thật.

### [2026-12-14 12:08 +07:00] Chuẩn bị mục 3 và dừng chờ xác nhận phục hồi age từ R2

- **Changed:** Bổ sung checklist và bộ lệnh mẫu (`rclone` + `sha256sum` -> `age -d` ngoài VM -> `pg_restore --list` -> `template0` + role SEC-09A -> `pg_restore --single-transaction` khi worker tắt) vào [mục 4 kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md#4-phục-hồi-bản-mã-từ-r2).
- **Verified:** Đã kiểm chứng phần `pg_restore` vào DB `template0` cô lập ở mục 2 (`agri214-sec09a-final-b6ad20c23d`). Unrun: đọc R2 thật và giải mã `age` thật vì chờ xác nhận của người vận hành.
- **Remaining:** Chờ xác nhận object R2 được phép đọc, nơi giải mã và DB đích cho mục 3. Chưa commit, push hay thay đổi staging.

### [2026-12-14 12:18 +07:00] Hoàn tất mục 3: diễn tập giải mã age và phục hồi từ R2 (chốt 5/5 mục Đợt 1)

- **Changed:** Ghi nhận kết quả diễn tập mục 3 và cập nhật checklist tại [mục 4 kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md#4-phục-hồi-bản-mã-từ-r2). Không thay đổi source code.
- **Verified:** Lượt `agri214-r2-restore-b234d37b79` trên object `pre-deploy/1b4e31d6560166af94850b3818d8011c8bded1f4-20261213T182606Z-hWT8ShHE.dump.age` (`111.499` B, SHA-256 `c2e32ad00c8c33329c3d0d092a46899126657d6891096eb9d6adf6a2e249eeff`) giải mã `age` exit `0` (`109.824` B, `PGDMP`), `pg_restore --list` exit `0` (`128` TOC), `pg_restore --single-transaction` exit `0` vào DB `template0` PostgreSQL `16.15` (worker tắt): khớp `20/20` EF ID, `19/19` bảng, `8` hàm, `0` constraint lỗi, `PUBLIC` `f|f`, `3/3` ca `42501`; đã dọn file `.dump` tạm và container. Unrun: đối chiếu trực tiếp `history.jsonl` trên VM, chạy CI trên GitHub Actions, áp dụng staging.
- **Remaining:** Đã đủ 5/5 mục Đợt 1 trên local/cô lập; chờ rà soát để commit/PR hoặc triển khai staging có duyệt.

### [2026-12-14 12:46 +07:00] Xử lý review PR #130 (Request Changes)

- **Changed:** Sửa fail-open trên `migration-check`, thu hẹp allowlist `AUTO` và nâng trùng tên thuốc thành `BLOCK` trong [check_migrations.py](../../../.github/scripts/check_migrations.py); thêm `--no-transactions` trong [migration-check.yml](../../../.github/workflows/migration-check.yml); giữ `upload_pending` và `lease_lost` ở [ImageDeletionWorker.cs](../../../backend/src/AgriVision.Infrastructure/Persistence/ImageDeletionWorker.cs) không bị block vĩnh viễn, thêm `DbUpdateException` 503 ở [GlobalExceptionMiddleware.cs](../../../backend/src/AgriVision.API/Middleware/GlobalExceptionMiddleware.cs), đồng bộ [ImageDeletionTarget.cs](../../../backend/src/AgriVision.Infrastructure/Persistence/ImageDeletionTarget.cs), sửa runbook và ẩn đường dẫn cá nhân.
- **Verified:** `.github/scripts` đạt `98` tests OK (`1` skip POSIX); build `0` lỗi/cảnh báo; `UnitTests` `299/299` (`8 s`), `ApiTests` `351/351` (`2 m 10 s`), `IntegrationTests` `108/108` (`2 m 44 s`) với `Category!=RealCheckpoint&Category!=RealR2`.
- **Remaining:** Push bản sửa lên PR #130 và xác nhận CI xanh.
