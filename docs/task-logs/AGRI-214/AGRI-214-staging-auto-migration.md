# AGRI-214 · Tự động hóa migration staging

**Owner:** Chưa xác nhận | **Branch:** `AGRI-214-staging-auto-migration` | **Pull request:** [#130](https://github.com/KayPham05/AgriAI/pull/130)
**Status:** Ready for PR · Hoàn tất 5/5 mục Đợt 1 trên local/cô lập (giữ SEC-09A bước 2, mục 8 và HTTP 503) | **Report:** [AGRI-214](../../reports/AGRI-214/README.md)
**Next / Blocker:** Đã hoàn thành 5/5 mục Đợt 1 trên local/cô lập. Chờ rà soát trước khi commit/mở PR hoặc thao tác staging được duyệt; Đợt 2 hoãn.

## Log

### [2026-12-14 09:45 +07:00] Lập kế hoạch và chọn ca nghiệm thu

- **Changed:** Liên kết [kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md) với CI/CD staging, bổ sung luồng duyệt, backup và phục hồi cho PR #126.
- **Verified:** Đối chiếu 62 file trong danh sách thay đổi giữa main `1b4e31d6` và head `ddd2a0f1` của #126, đọc Up, Down và kiểm tra 19/19 khóa JSON khác nhau. Chưa chạy CI, DB hoặc VM.
- **Remaining:** Thử cả AUTO và REVIEW trên DB cô lập, kiểm tra phê duyệt hết hạn và bảo đảm cron không chạy lại migration.

### [2026-12-14 10:01 +07:00] Duyệt thiết kế và bắt đầu Phase 0

- **Changed:** Cập nhật [kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md), hai sơ đồ Mermaid và [báo cáo](../../reports/AGRI-214/README.md). Chốt Phase 0–6, triển khai AGRI-214 trước #126.
- **Verified:** GitHub main và origin/main cùng `1b4e31d6`, #126 vẫn mở tại `ddd2a0f1`. Chỉ đối chiếu source, chưa chạy CI mới, VM hoặc DB.
- **Remaining:** Hoàn tất [checklist Phase 0](../../plans/AGRI-214-staging-auto-migration-plan.md#checklist-phase-0) trước khi chuyển phase.

### [2026-12-14 10:18 +07:00] Tổng hợp khảo sát chỉ đọc và trình duyệt SEC-09

- **Changed:** Cập nhật [kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md) và [báo cáo](../../reports/AGRI-214/README.md) với thứ tự tách quyền, nghiệm thu và phục hồi.
- **Verified:** Đối chiếu output 0.1–0.9.3 của người vận hành với source. EF 20/20, thuốc khớp 19/23, checksum R2 5/5. Backend cấu hình superuser. Chưa chạy CI mới, thử quyền hoặc restore.
- **Remaining:** Chờ duyệt SEC-09, xác minh phiên backend, quyền vận hành, người duyệt IAP và diễn tập phục hồi. Chưa cho phép ghi staging.

### [2026-12-14 10:29 +07:00] Kiểm kê phụ thuộc và thử phân quyền trên Docker local

- **Changed:** Ghi kết quả 1.1–1.5 và [diễn tập SEC-09A](../../plans/AGRI-214-staging-auto-migration-plan.md#7-phương-án-sec-09). Bổ sung role health, điều kiện thu hồi quyền và kiểm tra ACL sau restore.
- **Verified:** Build backend đạt. Dựng 20 migration, thử 5 role trên dữ liệu giả, 15/15 ca từ chối trước restore và 19/19 bảng khớp sau restore. Xác nhận phiên đang mở giữ owner đến rollback. Đã dọn container thử. [Báo cáo](../../reports/AGRI-214/README.md).
- **Remaining:** Chưa chạy suite backend, HTTP, crash, restore age/R2 hoặc SEC-09B. Còn xác minh phiên backend staging, sudo và người duyệt IAP. Chưa cấp quyền ghi staging.

### [2026-12-14 10:37 +07:00] Diễn tập HTTP qua Kestrel và FastAPI local

- **Changed:** Ghi [ma trận quyền và kết quả](../../plans/AGRI-214-staging-auto-migration-plan.md#sec-09a--kiểm-thử-http-local). Chỉ điều chỉnh quyền trong DB Docker tạm sau hai lần xóa lịch sử lỗi 42501.
- **Verified:** [Báo cáo](../../reports/AGRI-214/README.md) ghi 5/5 nhóm đạt sau khi cấp đủ DELETE hai bảng con. Cả hai ca xóa trả 204, không còn upload chờ. Dùng checkpoint thật, kho S3 giả. Đã dọn container và mạng thử.
- **Remaining:** Chưa chạy toàn bộ suite, thử lỗi sau xóa object, dọn ảnh hết hạn, import, R2 thật hoặc SEC-09B. Không thay đổi staging.

### [2026-12-14 10:45 +07:00] Thử lỗi ghi sau DELETE và chạy CLI bảo trì local

- **Changed:** Bổ sung [kết quả và phương án bảo vệ ảnh](../../plans/AGRI-214-staging-auto-migration-plan.md#sec-09a--xóa-ảnh-và-dọn-ảnh-hết-hạn) cùng giới hạn quyền import trong [báo cáo](../../reports/AGRI-214/README.md).
- **Verified:** Lượt `8d465fc277` tái hiện 3 lỗi 42501, kiểm tra thử lại và dọn upload chờ. Lượt `aefad0bd36` xác nhận rollback import 19/19 bảng, áp dụng 194 thay đổi rồi 0 khi chạy lại. Đã dọn môi trường thử.
- **Remaining:** Lỗi mất object chưa sửa. Chưa thử crash, R2 thật, restore age/R2 hoặc SEC-09B. Không thay đổi staging.

### [2026-12-14 10:48 +07:00] Lập kế hoạch xóa ảnh sau commit DB

- **Changed:** Bổ sung [sơ đồ, retry và tiêu chí A–F](../../plans/AGRI-214-staging-auto-migration-plan.md#8-bảo-vệ-ảnh-khi-ghi-db-thất-bại) cho chủ tài khoản, admin và CLI dọn ảnh hết hạn.
- **Verified:** Đối chiếu source và kỳ vọng test hiện hành. Chỉ rà tài liệu và source, chưa triển khai hoặc thử thiết kế mới.
- **Remaining:** Chờ duyệt hợp đồng API, bảng chờ xóa và thứ tự phát hành. Không thay đổi staging.

### [2026-12-14 11:13 +07:00] Triển khai giao dịch xóa ảnh và worker local

- **Changed:** Viết test rollback trước, thêm migration, worker và chuyển ba luồng. Cập nhật UI admin, hai testcase API và [bằng chứng](../../plans/AGRI-214-staging-auto-migration-plan.md#86-bản-triển-khai-local-ngày-14122026).
- **Verified:** Docker PostgreSQL 16 từ nền `1b4e31d6`, lượt API `9c54b6283d8647a8b7237545477d67f3` đạt 350/350. Unit 292/292, integration 108/108 và chạy lại 7/7 ca journal, expiry sau sửa cuối. Workflow Python 195/195, sync dry-run, Vitest admin 10/10, Biome 2 file và Mermaid 4/4.
- **Remaining:** Chưa thử mất kết nối thật khi commit, dừng tiến trình, ba luồng đồng thời, restore hay R2 thật. Chưa đổi staging hoặc bật lịch.

### [2026-12-14 11:23 +07:00] Diễn tập SEC-09A trên PostgreSQL 16.15

- **Changed:** Tái hiện HTTP 400 khi mất phản hồi COMMIT. Viết hai test trước khi sửa 503, chạy lại Kestrel, CLI và [diễn tập phục hồi](../../plans/AGRI-214-staging-auto-migration-plan.md#87-diễn-tập-sec-09a-trên-docker-local-ngày-14122026).
- **Verified:** `agri214-sec09-4c0292df44` từ nền `1b4e31d6`. Sau 2 SIGKILL, worker xử lý hết khi lease hết hạn. 3/3 lượt tranh khóa chỉ xóa một lần. Khớp hash 20/20 bảng, DB restore không chạy worker. Đạt 294 unit và 50 API liên quan. Đã dọn Docker thử.
- **Remaining:** Chưa chạy lại toàn bộ API và integration sau sửa middleware. Chưa thử R2 thật, phục hồi cả cluster hoặc triển khai staging.

### [2026-12-14 11:28 +07:00] Tách hai đợt và giữ guard AGRI-213

- **Changed:** Cập nhật sơ đồ, [runbook thủ công](../../plans/AGRI-214-staging-auto-migration-plan.md#5-runbook-migration-thủ-công-trên-staging) và thứ tự mục 8 trước #126. [Đợt 2](../../plans/AGRI-214-staging-auto-migration-plan.md#3-đợt-2--backlog-riêng) hoãn cron AUTO, duyệt IAP 30 phút, runner REVIEW, SEC-09B và dashboard, cảnh báo mới.
- **Verified:** Rà guard staging.py và backup-postgres.sh. Giữ bằng chứng local 11:23, gồm 294 unit và 50 API. Lượt này chỉ cập nhật tài liệu.
- **Remaining:** Sau duyệt, chạy trọn bộ backend với `Category!=RealCheckpoint&Category!=RealR2`, chốt quyền PostgreSQL, thử restore age từ R2 vào DB riêng, bổ sung CI từ schema trước và hoàn thiện runbook. Đợt 2 không chặn #126.

### [2026-12-14 11:33 +07:00] Điều chỉnh runbook và phân quyền Đợt 1

- **Changed:** [Mục 5 và 7](../../plans/AGRI-214-staging-auto-migration-plan.md#7-phương-án-sec-09) giữ runtime, backup và cleanup. Owner tùy chọn. Người vận hành chạy migration bằng phiên riêng, không lưu thông tin đăng nhập trong app hay cron.
- **Verified:** Rà lại checklist và sơ đồ. Giữ kết quả bước 2, mục 8 và HTTP 503. Chỉ sửa tài liệu.
- **Remaining:** Chờ duyệt checklist Đợt 1. Không tạo hoặc diễn tập thêm tomari_migrator.

### [2026-12-14 11:35 +07:00] Chốt checklist Đợt 1

- **Changed:** Ghi nhận duyệt [5 mục Đợt 1](../../plans/AGRI-214-staging-auto-migration-plan.md#1-đợt-1--làm-trong-agri-214), giữ guard AGRI-213 và migration thủ công.
- **Verified:** Đối chiếu kế hoạch với kết quả mục 8.7. Chưa chạy thêm test trong lượt bàn giao.
- **Remaining:** Bắt đầu mục 1 với unit, API và integration, lọc `Category!=RealCheckpoint&Category!=RealR2`.

### [2026-12-14 11:50 +07:00] Hoàn tất mục 1 Đợt 1

- **Changed:** Ghi nhận kết quả mục 1 tại [kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md#87-diễn-tập-sec-09a-trên-docker-local-ngày-14122026) và [báo cáo](../../reports/AGRI-214/README.md). Không sửa source code.
- **Verified:** Trên `1b4e31d6` + thay đổi local, Docker local, `-m:1`, `--filter "Category!=RealCheckpoint&Category!=RealR2"`: `UnitTests` 294/294 (7 s), `ApiTests` 350/350 (2 m 16 s), `IntegrationTests` 108/108 (3 m 39 s); 0 failed, 0 skipped. Unrun: `RealCheckpoint`, `RealR2`.
- **Remaining:** Mục 2–5 Đợt 1 (SEC-09A tối thiểu, phục hồi age từ R2, CI chỉ đọc, runbook thủ công). Chờ xác nhận trước khi sang mục 2.

### [2026-12-14 11:56 +07:00] Hoàn tất mục 2 Đợt 1 (SEC-09A tối thiểu)

- **Changed:** Bổ sung [ma trận quyền SEC-09A](../../plans/AGRI-214-staging-auto-migration-plan.md#sec-09a--ma-trận-quyền-tối-thiểu-chính-thức-14122026) vào kế hoạch và [báo cáo](../../reports/AGRI-214/README.md). Không sửa source code.
- **Verified:** Lượt `agri214-sec09a-final-b6ad20c23d` (PostgreSQL 16.15 cô lập) đạt đủ ca cho phép, 26/26 ca `42501` trước restore, ACL đối tượng mới của `tomari_owner` -> `tomari_backup` và `pg_restore` vào DB trống (20/20 bảng, 21/21 EF, 8/8 hàm, 4/4 `42501`). Unrun: áp dụng staging thật.
- **Remaining:** Mục 4 (CI chỉ đọc), mục 5 (runbook thủ công), mục 3 (chuẩn bị và chờ xác nhận phục hồi R2).

### [2026-12-14 12:06 +07:00] Hoàn tất mục 4 Đợt 1 (CI chỉ đọc)

- **Changed:** Tạo [migration-check.yml](../../../.github/workflows/migration-check.yml), [check_migrations.py](../../../.github/scripts/check_migrations.py) và [test_check_migrations.py](../../../.github/scripts/test_check_migrations.py); cập nhật [mục 2 kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md#2-ci-chỉ-đọc-đối-với-staging) và [báo cáo](../../reports/AGRI-214/README.md).
- **Verified:** `test_check_migrations.py` đạt 6/6. Diễn tập Docker `agri214-migcheck-bc0d5233e7` (`1b4e31d6` -> working tree) đạt `REVIEW`, apply SQL thành công và 8/8 probe backend `1b4e31d6`. Unrun: chạy trên GitHub Actions runner.
- **Remaining:** Mục 5 (runbook thủ công) và mục 3 (chờ xác nhận R2).

### [2026-12-14 12:07 +07:00] Hoàn tất mục 5 Đợt 1 (runbook thủ công)

- **Changed:** Bổ sung lệnh thao tác từng bước tiếng Việt và truy vấn kiểm tra trùng khóa `#126` vào [mục 5 và 6 kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md#5-runbook-migration-thủ-công-trên-staging); cập nhật [báo cáo](../../reports/AGRI-214/README.md).
- **Verified:** Rà lại 4 sơ đồ Mermaid và đối chiếu với `staging.py`, `backup-postgres.sh`. Chỉ sửa tài liệu.
- **Remaining:** Mục 3 (checklist và chờ xác nhận R2).

### [2026-12-14 12:08 +07:00] Chuẩn bị mục 3 và chờ xác nhận phục hồi age từ R2

- **Changed:** Bổ sung checklist + bộ lệnh mẫu `rclone` -> `sha256sum` -> `age -d` -> `pg_restore` vào [mục 4 kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md#4-phục-hồi-bản-mã-từ-r2) và [báo cáo](../../reports/AGRI-214/README.md).
- **Verified:** Kế thừa bằng chứng `pg_restore` `template0` từ mục 2. Unrun: đọc object R2 thật và giải mã `age` thật (đang chờ xác nhận).
- **Remaining:** Chờ người vận hành xác nhận object R2 được phép đọc, nơi giải mã và DB đích. Chưa commit, push hay thay đổi staging.

### [2026-12-14 12:18 +07:00] Hoàn tất mục 3 Đợt 1 (chốt 5/5 mục Đợt 1)

- **Changed:** Cập nhật bằng chứng phục hồi `age` từ R2 vào [mục 4 kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md#4-phục-hồi-bản-mã-từ-r2) và [báo cáo](../../reports/AGRI-214/README.md).
- **Verified:** Lượt `agri214-r2-restore-b234d37b79` giải mã `.dump.age` (`c2e32ad0...249eeff`) bằng `age` (exit `0`), `pg_restore --list` (exit `0`, `128` TOC), `pg_restore --single-transaction` (exit `0`) vào PostgreSQL `16.15` (`template0`, worker tắt): `20/20` ID EF, `19/19` bảng, `8` hàm, `0` lỗi constraint, `PUBLIC` `f|f`, `3/3` ca `42501`; đã xóa file `.dump` giải mã và container. Unrun: đối chiếu biên nhận VM, chạy CI trên GitHub Actions, áp dụng staging.
- **Remaining:** Hoàn thành 5/5 mục Đợt 1 trên local/cô lập; chờ quyết định commit/PR và cửa sổ staging được duyệt.

### [2026-12-14 12:46 +07:00] Xử lý review PR #130

- **Changed:** Khắc phục đủ 3 điểm `Request Changes`, các mục nhỏ và ẩn đường dẫn cá nhân theo review trên [PR #130](https://github.com/KayPham05/AgriAI/pull/130); cập nhật [báo cáo](../../reports/AGRI-214/README.md) và [kế hoạch](../../plans/AGRI-214-staging-auto-migration-plan.md).
- **Verified:** `.github/scripts` `98` tests OK (`1` skip POSIX); `UnitTests` `299/299`, `ApiTests` `351/351`, `IntegrationTests` `108/108` (`Category!=RealCheckpoint&Category!=RealR2`).
- **Remaining:** Push lên PR #130, phản hồi review và xác nhận toàn bộ check CI xanh.
