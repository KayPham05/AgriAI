# AGRI-214 · Staging Database Migration Automation

**Phạm vi ngày 14/12/2026 · Một VM staging.** Đợt 1 là phạm vi nghiệm thu AGRI-214. Giữ nguyên kết quả SEC-09A bước 2, mục 8 và HTTP 503. Checklist Đợt 1 đã được duyệt ngày 14/12/2026. Các mốc cũ trong nhật ký là lịch sử.

## 1. Đợt 1 · Làm trong AGRI-214

| Hạng mục | Tiêu chí và kết quả |
|---|---|
| 1. Chốt mục 8 và HTTP 503 | Giữ `pending_image_deletions`, `--process-image-deletions`, ba giao dịch xóa ảnh và middleware. Chạy lại trọn bộ unit, API và integration backend trên cùng bản với bộ lọc `Category!=RealCheckpoint&Category!=RealR2`. Ghi kết quả theo bộ. |
| 2. Hoàn thiện SEC-09A | Chốt quyền cho `tomari_runtime`, `tomari_backup` và `tomari_cleanup`. Chỉ dùng thêm `tomari_owner` nếu cần tách quyền sở hữu khỏi superuser. |
| 3. Thử phục hồi age từ R2 | Tải bản mã có biên nhận, đối chiếu SHA-256, giải mã ở nơi giữ khóa được phép và restore vào DB riêng. Kiểm tra theo mục 4. |
| 4. Bổ sung CI kiểm tra migration | Báo cáo SQL, phân loại và kết quả chạy backend cũ trên schema sau nâng cấp ngay trên PR theo mục 2. |
| 5. Hoàn thiện runbook thủ công | Dùng mục 5 cho từng lần bảo trì được phép. Áp dụng migration hàng đợi trước, sau đó xử lý #126 từ baseline mới. Cron giữ nguyên guard AGRI-213. |

## 2. CI chỉ đọc đối với staging

Workflow dự kiến dùng quyền đọc source, không có khóa staging hay quyền ghi vào VM, DB staging hoặc R2. Chỉ tạo và thay đổi dữ liệu giả trong PostgreSQL 16 tạm của job. Trình bày kết quả bằng job summary và artifact của check gắn với PR, không cần bot ghi bình luận.

1. Dựng schema bằng đúng bản trước, lưu danh sách ID EF. Từ source PR sinh SQL cho khoảng từ ID cuối nguồn tới đích. Báo rõ base SHA, head SHA, ID mới, SQL và tài nguyên nhúng ảnh hưởng dữ liệu.
2. Phân loại cả migration theo thao tác rủi ro nhất. **AUTO** chỉ mô tả thêm cột nullable đơn giản. **REVIEW** gồm thay đổi dữ liệu, SQL tùy chỉnh, quyền hoặc nguy cơ mất dữ liệu. **BLOCK** ghi nhận trường hợp chưa xác định được thay đổi hoặc diễn tập lỗi. Tất cả migration trên staging đều làm thủ công, kể cả AUTO.
3. Chạy SQL trên bản sao tạm, đối chiếu schema, lịch sử EF và dữ liệu mẫu. Khởi động backend bản trước với schema đã nâng cấp, kiểm tra health, đọc và ghi liên quan trên dữ liệu giả. Báo rõ giới hạn rollback nếu hành vi cũ có thể làm sai dữ liệu. Với #126, thử cả tên khớp, không khớp và trùng sau chuẩn hóa.

```mermaid
flowchart LR
    Base[Bản trước] --> DB[(PostgreSQL 16 tạm)]
    PR[Source PR] --> SQL[Sinh SQL và phân loại]
    SQL --> DB
    DB --> Old[Thử backend cũ trên schema mới]
    Old --> Report[Báo cáo check trên PR]
    SQL --> Report
```

**Triển khai và kiểm chứng (14/12/2026).** Đã thêm [workflow chỉ đọc](../../.github/workflows/migration-check.yml) (`permissions: contents: read`), [script phân loại và probe](../../.github/scripts/check_migrations.py) (chỉ dùng Python stdlib, đọc UTF-8 BOM và `[Migration(...)]` cả trong `.Designer.cs`) cùng [unit test](../../.github/scripts/test_check_migrations.py).
- **Unit test:** `test_check_migrations.py` đạt 6/6 (AUTO, REVIEW, BLOCK, tài nguyên nhúng, chuẩn hóa tên thuốc `#126` khớp/không khớp/trùng, probe giả lập và tóm tắt Markdown).
- **Diễn tập Docker local (`agri214-migcheck-bc0d5233e7`):** Dựng schema `1b4e31d6` (20 ID EF), sinh SQL tới working tree (`20261213120000_PendingImageDeletions`, 21 ID), áp dụng qua `psql -v ON_ERROR_STOP=1 --single-transaction`, chạy backend `1b4e31d6` (`--no-launch-profile`) qua 8/8 probe (`health`, `read_plants`, `read_medicines`, `auth_register`, `auth_login`, `write_profile`, `read_profile`, `delete_profile`) và phân loại `REVIEW`. Đã dọn container và worktree tạm.

## 3. Đợt 2 · Backlog riêng

Hoãn toàn bộ các việc dưới đây. Không triển khai trong AGRI-214, không dùng làm điều kiện merge hoặc phát hành #126.

- Cron chạy AUTO migration trên VM.
- Phê duyệt IAP hiệu lực 30 phút và runner tự động cho REVIEW.
- SEC-09B tách quyền vận hành cron và Docker cho runner tự động.
- Hạ tầng cảnh báo hoặc dashboard mới. Đợt 1 dùng log và exit code hiện có.

Worker xóa ảnh chỉ xử lý yêu cầu đã commit. Worker không chạy migration và vẫn thuộc Đợt 1.

## 4. Phục hồi bản mã từ R2

Dùng một bản backup thực đã được phép đọc. Đọc object theo biên nhận, so SHA-256 bản mã rồi mới giải mã bằng age ngoài VM tại nơi giữ khóa. Không in khóa, nội dung dump hay dữ liệu người dùng. Kiểm tra danh mục dump và dùng pg_restore vào DB PostgreSQL 16 riêng, trống, có role phù hợp. Không khởi động ứng dụng hoặc worker trên DB phục hồi. Đối chiếu ID EF, schema, quyền, số dòng và liên kết theo thời điểm backup. Ghi mã bản sao, kết quả kiểm tra và exit code, dọn dữ liệu tạm theo quy định.

Kết quả đọc lại 5/5 bản mã và restore dump local 20/20 bảng ở mục 8.7 là hai bằng chứng riêng. Chưa diễn tập trọn đường R2 → age → DB riêng. Không cần dựng lại cả cluster hay chạy thử ghi ảnh lên R2 để nghiệm thu việc này.

**Checklist và lệnh chuẩn bị cho lượt phục hồi có kiểm soát (chờ xác nhận trước khi chạy bản thật):**
1. **Đọc biên nhận và tải từ R2 (ngoài DB chính):**
   - `rclone --config <rclone.conf> copyto "r2-staging:agrivision-backups-staging/<object>" "./<file>.dump.age"`
   - `sha256sum "./<file>.dump.age"` — đối chiếu từng ký tự với `sha256` trong biên nhận; dừng ngay nếu lệch.
2. **Giải mã ngoài VM tại nơi giữ khóa được phép (`umask 077`, không in khóa hoặc dữ liệu):**
   - `umask 077 && age -d -i <identity.key> -o "./<file>.dump" "./<file>.dump.age"`
   - Kiểm tra danh mục: `pg_restore --list "./<file>.dump" >/dev/null`
3. **Dựng DB PostgreSQL 16 trống và restore cô lập (không bật app hay worker):**
   - Tạo DB mới từ `template0`, `REVOKE ALL ON DATABASE <restore_db> FROM PUBLIC`, dựng 4 role SEC-09A (`tomari_owner`, `tomari_runtime`, `tomari_backup`, `tomari_cleanup`) và `REVOKE CREATE ON SCHEMA public FROM PUBLIC`.
   - `pg_restore --single-transaction -h 127.0.0.1 -U <admin_user> -d <restore_db> "./<file>.dump"`
4. **Đối chiếu và dọn tạm:** Kiểm tra danh sách ID EF, 20 bảng, 8 hàm, owner `tomari_owner`, ACL và số dòng khớp thời điểm backup; giữ worker `--process-image-deletions` và `--expire-images` tắt trên DB phục hồi; xóa bản giải mã tạm ngay sau nghiệm thu.

> **Điểm dừng xác nhận:** Trước khi thực thi trên bản backup thật, cần người vận hành xác nhận: (1) tên object/biên nhận được phép đọc trên R2, (2) máy/nơi giữ khóa giải mã `age`, và (3) DB PostgreSQL 16 đích riêng. Không gửi khóa vào chat.

**Kết quả diễn tập phục hồi từ R2 (14/12/2026 12:17 +07:00).** Lượt `agri214-r2-restore-b234d37b79` trên Docker PostgreSQL **16.15** cô lập (`--network none`, `tmpfs`, không mở cổng host, app và worker tắt):
- **Bản mã & giải mã:** Object `pre-deploy/1b4e31d6560166af94850b3818d8011c8bded1f4-20261213T182606Z-hWT8ShHE.dump.age` (`111.499` byte), SHA-256 bản mã `c2e32ad00c8c33329c3d0d092a46899126657d6891096eb9d6adf6a2e249eeff` (cần đối chiếu chéo với biên nhận gốc trong `history.jsonl` trên VM nếu muốn xác nhận từ phía VM). Giải mã bằng `age -d` tại `<local-backup-key-dir>/staging` trả exit code `0` (`109.824` byte, header `PGDMP`).
- **Kiểm tra & phục hồi:** `pg_restore --list` trả exit code `0` (`128` mục TOC). Dựng DB trống từ `template0` và 4 role SEC-09A (`REVOKE ALL` từ `PUBLIC`), chạy `pg_restore --single-transaction` trả exit code `0`.
- **Đối chiếu sau phục hồi:** Khớp **20/20 ID EF** (chốt `20261213073000_CatalogReferenceImages`), **19/19 bảng `public`** (`agrivision_user|19`), **0 sequence**, **8/8 hàm**, **12 cột** bảng `medicines`, **0 constraint** chưa xác thực (`NOT convalidated = 0`). Tổng số dòng hợp lệ theo thời điểm backup (`plants: 1`, `diseases: 10`, `plant_diseases: 10`, `medicines: 23`, `medicine_uses: 23`, `knowledge_documents: 10`, `knowledge_document_plant_diseases: 10`, `predictions: 8`, `prediction_details: 24`, `prediction_images: 8`, `users: 2`, `user_sessions: 14`, `user_action_tokens: 8`, `agricultural_profiles: 2`, `user_identities: 1`; các bảng còn lại `0`), không in dữ liệu người dùng. `PUBLIC` không có `TEMP`/`CREATE` (`f|f`), `3/3` ca kiểm tra quyền từ chối (`tomari_runtime`, `tomari_backup`) trả `42501`.
- **Dọn dẹp:** Đã xóa file `.dump` giải mã tạm khỏi `<local-backup-key-dir>/staging` và xóa container `agri214-r2-restore-b234d37b79`.

## 5. Runbook migration thủ công trên staging

Chỉ thực hiện trong lượt bảo trì đã được người vận hành duyệt. Mỗi lần áp dụng một migration đã rà. [Controller AGRI-213](../../.github/scripts/staging.py) vẫn chặn thay đổi migration khi cron chạy tự động.

1. **Chuẩn bị.** Đối chiếu bản đang chạy, SHA đích trên main, SQL và báo cáo CI với checkout VM, schema và EF thực tế. Tạm dừng cron deploy trong cửa sổ bảo trì, đợi lượt đang chạy kết thúc và tạm dừng nguồn ghi liên quan. Dừng worker và dọn hết hạn nếu ảnh hưởng hàng đợi. Ghi nhận phiên bản có thể quay lại.
2. **Backup.** Dùng [backup-postgres.sh](../../.github/scripts/backup-postgres.sh) với loại `pre-migration` và SHA đích. Kiểm tra exit 0, biên nhận và SHA-256 đọc lại từ R2. Nếu lỗi hoặc sai bản thì dừng trước DDL. Lượt backup này độc lập với `pre-deploy`.
3. **Áp dụng.** Đọc lại trạng thái nguồn và tập dòng chịu tác động. Nếu đổi, dừng để rà lại. Người vận hành mở phiên quản trị hoặc owner riêng, kiểm tra đúng DB rồi chạy thủ công đúng SQL đã kiểm tra, gồm ghi lịch sử EF trong cùng giao dịch. Dừng khi gặp lỗi. Không dùng lệnh kéo thêm migration khác hoặc seed ngoài phạm vi. Kiểm tra quyền trên đối tượng mới và đóng phiên. Không lưu thông tin đăng nhập quản trị hoặc owner trong ứng dụng, cron hay cấu hình dùng chung.
4. **Đối chiếu.** Kiểm tra ID EF, schema, dữ liệu và quyền theo migration. Khi khớp, đồng bộ checkout VM tới đúng SHA đã rà, giữ cấu hình riêng trên VM. Kiểm tra main vẫn đúng SHA trước khi dùng đường cập nhật thủ công AGRI-213. Guard so sánh cả file trên checkout, việc cập nhật DB không tự mở guard. `--no-rollback` chỉ bỏ fallback tự động khi bản cũ không an toàn, vẫn kiểm tra đích. Tránh chạy song song với cron. Xác minh image, health và nghiệp vụ rồi mở lại ghi, worker và cron. Lưu biên nhận, log và kết quả vào [báo cáo](../reports/AGRI-214/README.md).
5. **Khi lỗi.** Rollback nếu giao dịch còn mở. Nếu mất kết nối lúc commit, đọc lại qua phiên mới trước khi quyết định, không chạy lặp theo phỏng đoán. Sau commit chỉ quay image nếu tương thích và bảo vệ được đường ghi. Nếu không, giữ bảo trì để sửa tiến hoặc phục hồi sang DB riêng. Không chạy Down, ghi đè volume hoặc xóa hàng đợi.

**Lệnh thao tác chuẩn trên VM (không lưu thông tin quản trị trong app, cron hay cấu hình dùng chung):**
```bash
# 1) Chuẩn bị & dừng cron / nguồn ghi (trong cửa sổ bảo trì được duyệt)
git fetch origin main
git diff --name-only HEAD origin/main
# Tạm dừng cron deploy và dịch vụ ghi (backend/worker), giữ postgres chạy:
docker compose -p agrivision -f docker-compose.yml -f docker-compose.prod.yml stop backend

# 2) Backup pre-migration độc lập và kiểm tra SHA-256 R2
TARGET_SHA="<40-hex-main-sha>"
~/scripts/backup-postgres.sh pre-migration "$TARGET_SHA"

# 3) Dự báo trước DDL/DML bằng phiên quản trị hoặc owner riêng (không mật khẩu trên CLI)
#    Nếu tự sinh từ dotnet-ef để chạy với psql --single-transaction, luôn thêm --no-transactions.
#    Áp dụng đúng file SQL đã rà trong 1 transaction, dừng ngay khi có lỗi:
docker compose -p agrivision -f docker-compose.yml -f docker-compose.prod.yml exec postgres \
  psql -X -h 127.0.0.1 -U <admin_or_owner_role> -d agrivision_db -v ON_ERROR_STOP=1 --single-transaction -f /path/to/reviewed_migration.sql

# 4) Đối chiếu EF, schema, dữ liệu và đồng bộ checkout + cập nhật thủ công giữ guard AGRI-213
docker compose -p agrivision -f docker-compose.yml -f docker-compose.prod.yml exec -T postgres \
  psql -X -w -h 127.0.0.1 -U tomari_runtime -d agrivision_db -qAt -c 'SELECT "MigrationId" FROM "__EFMigrationsHistory" ORDER BY "MigrationId"'
git merge --ff-only "$TARGET_SHA"   # giữ nguyên cấu hình riêng trên VM
python3 ~/.local/bin/staging.py update --no-rollback   # chỉ dùng --no-rollback sau khi đã rà tính tương thích ngược; guard AGRI-213 vẫn kiểm tra đích
```

```mermaid
flowchart TD
    Cron[Cron AGRI-213] --> Guard{Có thay đổi được bảo vệ?}
    Guard -->|Không| Normal[Deploy như hiện tại]
    Guard -->|Có| Hold[Dừng deploy tự động]
    Hold --> Manual[Người vận hành rà SQL và tạm dừng ghi]
    Manual --> Backup{Backup pre-migration khớp R2?}
    Backup -->|Không| Stop[Dừng trước khi ghi]
    Backup -->|Có| Apply[Phiên quản trị hoặc owner riêng áp dụng SQL]
    Apply --> Verify{EF, schema và dữ liệu khớp?}
    Verify -->|Không hoặc chưa rõ| Investigate[Giữ bảo trì và đối soát]
    Verify -->|Có| Release[Đồng bộ checkout và cập nhật ứng dụng]
    Release --> Health{Health và nghiệp vụ đạt?}
    Health -->|Có| Resume[Mở lại ghi và cron]
    Health -->|Không| Investigate
```

## 6. Thứ tự áp dụng cho PR #126

Áp dụng riêng `20261213120000_PendingImageDeletions` và xác nhận worker xử lý được yêu cầu qua log, exit code. Sau đó cập nhật baseline cho #126. Với đúng chuỗi đã khảo sát, 20 ID cũ → 21 sau mục 8 → 22 sau #126. Luôn đối chiếu danh sách ID thực tế, không dựa riêng vào số lượng.

**[PR #126 · AGRI-201](https://github.com/KayPham05/AgriAI/pull/126) thuộc REVIEW cho toàn bộ migration.** Tại [head ddd2a0f1](https://github.com/KayPham05/AgriAI/commit/ddd2a0f1ef686930709cbc0f282b084320c562cd), so với main `1b4e31d6`, PR thay đổi 62 file. Trong các đường dẫn được [controller hiện tại](https://github.com/KayPham05/AgriAI/blob/1b4e31d6560166af94850b3818d8011c8bded1f4/.github/scripts/staging.py) bảo vệ, chỉ có một migration mới và bản cập nhật `AppDbContextModelSnapshot.cs`. Snapshot không phải migration thứ hai. Guard vẫn so với checkout trên VM nên cần kiểm tra lại toàn bộ chênh lệch tại thời điểm triển khai.

| Phần của [20261213152000_MedicineCatalogImages](https://github.com/KayPham05/AgriAI/blob/ddd2a0f1ef686930709cbc0f282b084320c562cd/backend/src/AgriVision.Infrastructure/Persistence/Migrations/20261213152000_MedicineCatalogImages.cs) | Đánh giá |
|---|---|
| Up thêm `image_key` varchar(200), `reference_image_url` và `reference_image_source_url` kiểu text vào `medicines` | Cả ba nullable, riêng phần DDL có thể xét AUTO. Không tách chạy trước. |
| Up dùng SQL UPDATE từ [JSON nhúng phiên bản 1](https://github.com/KayPham05/AgriAI/blob/ddd2a0f1ef686930709cbc0f282b084320c562cd/backend/src/AgriVision.Infrastructure/Assets/MedicinePackagingReferences.v1.json) | Ghi hai URL theo tên thuốc chuẩn hóa khi `image_key` và `reference_image_url` đều NULL. Có rủi ro gán nhầm ảnh nếu tên trùng sau chuẩn hóa. Up không xóa thuốc. |
| Down khóa bảng, từ chối khi còn `image_key` khác NULL rồi bỏ ba cột nếu qua kiểm tra | Có thể mất URL. Không chạy Down tự động hoặc xóa ảnh để ép rollback. |

Theo mục 5, giữ nguyên toàn bộ MedicineCatalogImages trong một lượt REVIEW thủ công. Tại thời điểm khảo sát có 19/23 thuốc khớp, 4 không khớp, 0 trùng. Trước khi ghi, dự báo lại từ JSON nhúng và tên theo `regexp_replace(lower(product_name COLLATE "C"), '[^a-z0-9]', '', 'g')`. Dừng nếu khóa trùng, thiếu URL hoặc tập đích không rõ. Sau áp dụng kiểm tra ba cột, hai URL đúng từng ID, dòng ngoài tập khớp giữ nguyên, `image_key` chưa gán, ID thuốc và liên kết sử dụng không đổi. Thử trang chi tiết có và không có ảnh.

```sql
-- Dự báo trùng khóa sau chuẩn hóa trước khi áp dụng #126 (dừng nếu count > 1)
SELECT regexp_replace(lower(product_name COLLATE "C"), '[^a-z0-9]', '', 'g') AS norm_key,
       count(*) AS cnt, array_agg(id) AS ids, array_agg(product_name) AS names
FROM medicines
GROUP BY 1
HAVING count(*) > 1;
```

**Điều kiện mở ghi.** [Backend cũ](https://github.com/KayPham05/AgriAI/blob/1b4e31d6560166af94850b3818d8011c8bded1f4/backend/src/AgriVision.Application/Services/Implementations/MedicineService.cs#L126) cho phép đổi tên hoặc hoạt chất mà vẫn giữ URL của thuốc cũ. [Bản #126](https://github.com/KayPham05/AgriAI/blob/ddd2a0f1ef686930709cbc0f282b084320c562cd/backend/src/AgriVision.Application/Services/Implementations/MedicineService.cs) xóa URL tham chiếu khi đổi các trường đó. Duy trì chặn ghi qua restart và rollback. Chỉ mở cho ca thử có kiểm soát sau khi xác minh backend mới, rồi mở cho người dùng khi kiểm tra nghiệp vụ đạt. Nếu cần quay image sau khi mở ghi, chặn lại và kiểm tra dữ liệu phát sinh trước khi quay. Không bảo đảm được thì giữ bảo trì.

### Checklist Phase 0

- [x] Chốt thiết kế, kiểm tra GitHub main `1b4e31d6`, #126 `ddd2a0f1` và 20 ID migration trong source. [Catalog JSON](../../database/content/tomato_catalog_content.json) có 23 thuốc, 19 khớp và 4 không khớp khi đối chiếu tĩnh.
- [x] VM checkout `2aa17884`, hai script khớp main, 5/5 container chạy, 0 restart, 16 GiB trống. Không thấy `paused` hoặc `local-incompatible`. Cả ba image active khớp digest của [publish #49146144031 tại 1b4e31d6](https://github.com/KayPham05/AgriAI/actions/runs/49146144031/job/151182227516). Previous `39236ddd` có đủ ba image cache, chưa thử rollback.
- [x] Cron active/enabled, một job mỗi 5 phút. FETCH_HEAD trỏ tới main vừa được cập nhật 65 giây trước lần kiểm tra. Không đủ quyền đọc journal để xác minh mọi lượt.
- [x] PostgreSQL 16.16, `agrivision_db`, 19 bảng public, 20/20 ID EF khớp. Bảng medicines có 12 cột, chưa có ba cột ảnh. Có 23 thuốc và 23 liên kết sử dụng. Chưa đối chiếu toàn bộ constraint, index, trigger và quyền.
- [x] Đọc lại R2 khớp SHA-256 cho 5/5 biên nhận pre-deploy. Bản gần nhất lúc 01:26:06 ngày 14/12 (+07:00). Chưa thấy lịch PostgreSQL định kỳ trong cron/timer quan sát được. Chưa có bằng chứng pre-migration trong năm biên nhận.
- [x] SEC-09 đang chặn ghi. Backend cấu hình `agrivision_user`, role duy nhất ngoài nhóm pg_* quan sát được, có superuser, tạo DB/role, replication, bypass RLS và sở hữu DB cùng 19 bảng. Lúc đo có 0 phiên TCP nên chưa xác nhận role phiên backend.
- [x] Xác minh user cron có quyền ghi Docker socket và script triển khai. Đã kiểm kê quyền PostgreSQL và các thành phần phụ thuộc ở mục 7.
- [x] Hoàn thiện phân quyền PostgreSQL cô lập và diễn tập giải mã `age`, phục hồi từ R2 theo mục 1 Đợt 1 (`agri214-sec09a-final-b6ad20c23d`, `agri214-r2-restore-b234d37b79`). Chưa áp dụng thay đổi lên VM hay DB staging.

Nguồn là kết quả kiểm tra chỉ đọc 0.1–0.9.3 do người vận hành cung cấp ngày 14/12/2026, tổng hợp tại [báo cáo](../reports/AGRI-214/README.md). Các số liệu chỉ phản ánh thời điểm khảo sát.

## 7. Phương án SEC-09

**Đợt 1 chỉ làm SEC-09A.** Các role đã thử trong DB cô lập. SEC-09B thuộc backlog Đợt 2. Phạm vi này chưa cấp phép thay đổi staging.

### Bước 1 · Kết quả kiểm kê staging

Nguồn là output 1.1–1.5 do người vận hành cung cấp ngày 14/12/2026.

- **PostgreSQL.** `agrivision_user` sở hữu cả `postgres`, `agrivision_db` và 19 bảng. Không thấy membership cấp cho role ứng dụng. Schema public do `pg_database_owner` sở hữu, PUBLIC chỉ có USAGE trên schema. ACL database mặc định, chưa tùy chỉnh quyền mặc định cho đối tượng mới. Không thấy sequence, view, RLS trên bảng thường hoặc hàm SECURITY DEFINER trong public. Có 8 hàm chạy theo quyền người gọi. Chỉ chuyển đối tượng ứng dụng đã duyệt, không chuyển hàng loạt ownership của tài khoản quản trị.
- **Phụ thuộc.** Backend cấu hình tài khoản khởi tạo. Probe PostgreSQL dùng psql với POSTGRES_USER, POSTGRES_PASSWORD và POSTGRES_DB. Backup dùng POSTGRES_USER và POSTGRES_DB. Bốn khóa kết nối được tìm thấy trong Compose gốc, không thấy trong override được kiểm tra. Chưa quan sát được phiên backend khi lấy mẫu.
- **SEC-09B · Quyền vận hành.** Cùng user có 1 cron deploy, ghi được controller, script backup, thư mục trạng thái và .env. Socket root:docker có mode 660, user thuộc docker và đọc/ghi được. Không thuộc nhóm sudo, adm hoặc systemd-journal. Chưa xác minh sudoers. [Quyền Docker](https://docs.docker.com/engine/install/linux-postinstall/) khiến việc tách file cùng VM chưa đủ bảo vệ phê duyệt. Ghi nhận rủi ro cho Đợt 2. Đợt 1 không cài runner tự động hoặc lưu thông tin đăng nhập quản trị cho cron.

### SEC-09A · Phân quyền PostgreSQL

Đợt 1 dùng ba role dịch vụ. Migration theo mục 5 bỏ tầng `tomari_migrator`, không bật LOGIN tạm hay dùng SET LOCAL ROLE. Không tạo hoặc diễn tập thêm role này.

| Danh tính | Quyền dự kiến trong agrivision_db |
|---|---|
| `tomari_runtime` | LOGIN, CONNECT, USAGE schema, DML theo từng bảng và USAGE sequence cần thiết. Chỉ SELECT lịch sử EF. Không sở hữu đối tượng, không CREATE trên DB/schema, không thể chuyển sang owner. |
| `tomari_backup` | LOGIN riêng cho pg_dump. Chỉ đọc đủ bảng, sequence và đối tượng cần sao lưu. Không DML, DDL hay quyền quản trị. Nếu RLS làm thiếu dữ liệu thì dừng và rà lại chính sách. |
| `tomari_cleanup` | Nhận và xác nhận yêu cầu, đọc tham chiếu, gỡ ảnh hết hạn và dọn journal theo mục 8.6. Không sở hữu schema. |
| `tomari_owner` (tùy chọn) | Chỉ dùng khi cần tách quyền sở hữu đối tượng ứng dụng và lịch sử EF khỏi superuser. Không cấp quyền owner cho ba role dịch vụ. |

```mermaid
flowchart LR
    Probe[Healthcheck] -->|SELECT 1| Runtime[tomari_runtime]
    Web[Backend HTTP] --> Runtime[tomari_runtime]
    Runtime --> Data[Dữ liệu ứng dụng]
    Runtime -->|Chỉ đọc| EF[Lịch sử EF]
    Backup[pg_dump] --> Reader[tomari_backup]
    Reader -->|Đọc| Data
    Reader -->|Đọc| EF
    Operator[Người vận hành] --> Session[Phiên quản trị hoặc owner riêng]
    Session -->|SQL đã rà| Data
    Session -->|Ghi migration| EF
    Worker[CLI dọn ảnh] --> Cleanup[tomari_cleanup]
    Cleanup --> Queue[Hàng đợi và tham chiếu ảnh]
```

### SEC-09A · Ma trận quyền tối thiểu chính thức (14/12/2026)

Kiểm kê trên schema đầy đủ 21 migration (`ef_21.sql`, SHA-256 `7AC67297C8FE5A7351D85306A3757B7DA2E2B2976EF08FC196CD5020D25B5D3E`): **20 bảng `public`** (18 bảng EF + `__EFMigrationsHistory` + `pending_image_deletions`), **0 sequence** hiện hữu, **8 hàm trigger `SECURITY INVOKER`** (`agri127_*`). Thu hồi `ALL ON DATABASE agrivision_db FROM PUBLIC` và `CREATE ON SCHEMA public FROM PUBLIC`. Không tạo hay diễn tập `tomari_migrator`, `LOGIN` tạm, `SET LOCAL ROLE` cho app, hay role `health` riêng.

| Role | Phạm vi bảng và quyền trong `public` | Ghi chú |
|---|---|---|
| `tomari_owner` (`NOLOGIN`, tùy chọn) | Sở hữu 20 bảng và 8 hàm `agri127_*`. `ALTER DEFAULT PRIVILEGES FOR ROLE tomari_owner IN SCHEMA public GRANT SELECT ON TABLES, SEQUENCES TO tomari_backup`. | Không cấp membership cho 3 role dịch vụ; chỉ dùng khi tách ownership khỏi superuser. |
| `tomari_runtime` (`LOGIN`, HTTP + probe `SELECT 1`) | `CONNECT`, `USAGE` schema. `SELECT` trên `__EFMigrationsHistory`. `INSERT(target, object_key, owner_id, prediction_id, image_id, reason)` + `SELECT(target, object_key, owner_id, prediction_id, image_id)` trên `pending_image_deletions`. `SELECT, INSERT` trên `admin_audit_logs`, `user_identities`. `SELECT, INSERT, UPDATE` trên `users`, `user_sessions`, `user_notifications`, `knowledge_documents`. `SELECT, INSERT, DELETE` trên `pending_image_uploads`, `prediction_details`, `knowledge_document_plant_diseases`. `SELECT, INSERT, UPDATE, DELETE` trên `user_action_tokens`, `agricultural_profiles`, `plants`, `diseases`, `plant_diseases`, `medicines`, `medicine_uses`, `predictions`, `prediction_images`. | Không `CREATE`/`TEMP`, không ghi `__EFMigrationsHistory`, không `UPDATE`/`DELETE` `pending_image_deletions` hay `admin_audit_logs`, không `DELETE` `users`/`user_sessions`/`knowledge_documents`. |
| `tomari_backup` (`LOGIN`, `pg_dump`) | `CONNECT`, `USAGE` schema. `SELECT` toàn bộ bảng và sequence hiện có trong `public` + quyền mặc định cho đối tượng mới do `tomari_owner` tạo. | Không DML, không DDL, không `TEMP`. |
| `tomari_cleanup` (`LOGIN`, `--process-image-deletions` & `--expire-images`) | `CONNECT`, `USAGE` schema. `SELECT, DELETE, UPDATE(status, attempts, next_attempt, lease_token, lease_until, last_error), INSERT(target, object_key, owner_id, prediction_id, image_id, reason)` trên `pending_image_deletions`. `SELECT, UPDATE(image_path, image_public_id)` trên `predictions`. `SELECT, UPDATE(deleted_at, image_path, image_public_id)` trên `prediction_images`. `SELECT, DELETE` trên `pending_image_uploads`. `SELECT` trên `users`, `plants`, `diseases`. | Không đọc `user_sessions`/`admin_audit_logs`/`medicines`, không `DELETE` `predictions`, không sửa `object_key`. |

**Bằng chứng diễn tập cô lập (`agri214-sec09a-final-b6ad20c23d`).** PostgreSQL **16.15** (`postgres:16-alpine`), `--network none`, `tmpfs`, không mở cổng host, đã dọn container.
- **Ca cho phép:** `tomari_runtime` qua `SELECT 1`, đọc 21 ID EF, toàn bộ DML theo ma trận (gồm 8 trigger); `tomari_cleanup` qua cả hai luồng dọn ảnh và cập nhật lease; `tomari_backup` xuất `pg_dump -Fc` (`PGDMP`, `pg_restore --list` đạt).
- **Ca từ chối (`SQLSTATE 42501`):** **26/26 ca** trước restore (12 `tomari_runtime`, 4 `tomari_backup`, 8 `tomari_cleanup`, 2 ca chặn đọc bảng mới) đều trả `42501`.
- **ACL đối tượng mới & `pg_restore`:** Tạo bảng + sequence mới dưới `tomari_owner` -> `tomari_backup` tự có `SELECT` (`0`, `1`), `runtime`/`cleanup` bị `42501`. Restore dump từ `tomari_backup` bằng `pg_restore --single-transaction` vào DB mới từ `template0` (`REVOKE ALL FROM PUBLIC`, `CONNECT` cho 3 role) khớp **20/20 bảng**, **21/21 ID EF**, **8/8 hàm**, **20/20 bảng thuộc `tomari_owner`**, `PUBLIC` không có `TEMP`/`CREATE` (`f|f`), và **4/4 ca** `42501` sau restore giữ nguyên.

### Bước 2 · Diễn tập SQL local ngày 14/12/2026

**Bằng chứng lịch sử.** Giữ kết quả thử migrator, health và import bên dưới để tra cứu. Đợt 1 không yêu cầu tạo lại các role này hoặc lặp lại các phép thử đó.

Lượt đạt `agri214-sec09-95d23aeda0` trên Docker Desktop, PostgreSQL **16.15** (staging 16.16), image ID `sha256:721873c34ceb9f8d8fc265984940dc982404c105f19ad51be9fdc5970a6080ea`. Network none, 0 cổng host, PGDATA trên tmpfs 384 MiB. Đăng nhập role thử qua TCP loopback trong container. Không dùng dữ liệu, khóa hay kết nối staging. Container tạm đã dọn.

| Phép thử | Bằng chứng và giới hạn |
|---|---|
| Dựng nguồn | Build backend từ `1b4e31d6`, xuất SQL EF 9.0.2 từ 0 đến CatalogReferenceImages. SHA-256 file SQL `94e52f7f85abd66c23ee219e9e4f4f5623efbf1f54bc0881ab61c156e64dd9f8`. Đúng 20 ID EF, 19 bảng và 8 hàm. Thêm 23 thuốc giả, 23 liên kết và tài khoản thử. Không chạy #126. |
| Phân quyền | Cả 5 role không có cờ quản trị. Owner NOLOGIN nhận 19 bảng và 8 hàm. Runtime đọc bảng và EF, chỉ thử cấp INSERT/UPDATE trên users, user_sessions, user_notifications, medicines, medicine_uses. Đây là tập thử, chưa phải ma trận GRANT cho staging. |
| Runtime và probe | Tạo user, phiên và thông báo bằng SQL. Vô hiệu hóa user thu hồi 1 phiên. Đổi tên thuốc làm mất phê duyệt đúng 1 liên kết. Kết nối runtime mới đọc lại thông báo. Probe SELECT 1 đạt, đọc public.medicines bị từ chối. |
| Từ chối quyền | 15/15 ca SQLSTATE 42501 trước restore gồm 9 runtime, 3 backup, 2 health và 1 migrator. Runtime không sửa bảng hoặc lịch sử EF, không tạo bảng tạm, không đọc bảng mới khi chưa cấp quyền và không lấy được khóa import cả catalog. Giữ đường bảo trì riêng cho import và thử lại khi có ma trận quyền đầy đủ. |
| Migrator | Đăng nhập bị chặn trước và sau lượt. Trong lượt, không tạo bảng trực tiếp, SET LOCAL ROLE owner trong transaction cho phép thử thêm cột và ghi ID EF giả. Rollback loại cả hai, giữ 20 ID. Bảng và sequence thử mới cho backup đọc theo quyền mặc định. Sau thu hồi không còn role đăng nhập thử nào có thể SET ROLE owner. |
| Phục hồi | Backup tạo pg_dump -Fc 68.841 byte trong RAM. Quản trị dùng pg_restore sang DB riêng cùng cluster, tái sử dụng role có sẵn. So khớp dữ liệu, owner và ACL của 19/19 bảng, ACL schema, hàm, quyền mặc định và 20 ID EF. Runtime UPDATE lịch sử EF bị chặn sau restore. |

**Điều chỉnh phục hồi.** Ở lượt đầu restore thành công `agri214-sec09-bf2e7fba37`, role health vẫn có TEMP trên DB đích đã tạo riêng. Lượt cuối thu hồi quyền mặc định của PUBLIC trên DB mới, cấp lại CONNECT theo danh sách trước khi restore rồi kiểm tra health có CONNECT, không có TEMP. Bước 3 cần dựng role và ACL database độc lập khi phục hồi trên cluster khác, thử giải mã bản backup được phép và kiểm tra lại quyền trước khi chuyển kết nối. Chưa chứng minh phục hồi age/R2.

**Thu hồi giữa giao dịch.** Lượt riêng `agri214-sec09-fafb819c86` dùng hai phiên. REVOKE membership và NOLOGIN chặn kết nối mới nhưng phiên đang giữ SET LOCAL ROLE vẫn là tomari_owner đến khi rollback. Sau rollback, current_user trở về tomari_migrator và sau khi đóng kết nối còn 0 phiên.

### SEC-09A · Kiểm thử HTTP local

**14/12/2026 · Đạt 5/5 nhóm yêu cầu trên lượt `agri214-sec09-ea11e8fe90`.** Backend Kestrel .NET 9 publish Release từ `1b4e31d6`, môi trường Production với cấu hình giả. SHA-256 của AgriVision.API.dll là `46e8a46d2eb211e310eb84ae6b0b9e07e7b52b08e4421cf6b6d2a6dbc2ce29f9`. Docker dùng mạng internal, không publish cổng. PostgreSQL 16.15 dựng lại bằng 20 migration với dữ liệu giả. FastAPI chạy [DINOv2-Base KD](../../ai/service/dinov2_base_kd.py) với checkpoint local khớp SHA-256 trong source. [R2ImageStorage](../../backend/src/AgriVision.Infrastructure/Services/R2ImageStorage.cs) gọi S3 giả lập HTTPS trong mạng thử. Kho này giữ byte trong RAM, không kiểm chứng xác thực hay chính sách R2 thật.

Trước và sau restart riêng container API, truy vấn pg_stat_activity cho kết nối TCP có application_name = sec09-http đều trả về duy nhất `tomari_runtime`, không superuser, không có quyền SET ROLE owner. API khởi động qua kiểm tra pending, health DB và AI đều đạt. Dùng phiên quản trị DB thử để gán vai trò Admin cho một tài khoản giả như [fixture API](../../backend/tests/AgriVision.ApiTests/Helpers/ApiTestClient.cs). Các yêu cầu HTTP kể cả của Admin dùng chung role DB runtime.

| Luồng | Bằng chứng HTTP và dữ liệu |
|---|---|
| Đăng nhập | Đăng ký 3 tài khoản 200, sai mật khẩu 401. Đăng nhập chủ sở hữu trước restart và cả 3 tài khoản sau restart đều 200. |
| Dự đoán | Hai lần gửi [ảnh mẫu CI](../../frontend/src/assets/diagnosis/ca_chua_chay_la_som.jpg) đều 201. Lần đầu đúng Ca_chua___Chay_la_som. DB lưu 1 dự đoán, 3 chi tiết, 1 ảnh và 0 upload chờ. |
| Lịch sử | Phiên mới sau restart đọc lại snapshot và 3 chi tiết. Người khác có danh sách rỗng và đọc chi tiết nhận 404. Admin xóa riêng ảnh vẫn giữ lịch sử. Chủ sở hữu xóa lịch sử cả khi ảnh đã xóa và khi còn ảnh đều 204. |
| Thông báo | Người thường gửi cảnh báo bị 403, admin gửi được 204. Chủ sở hữu đọc đúng nội dung, đánh dấu đã đọc và ẩn thành công. Người khác không thấy thông báo, sửa hoặc ẩn đều 404. DB còn 1 dòng có cả thời điểm đọc và ẩn. |
| Ảnh | Đọc lại ảnh dự đoán và avatar khớp từng byte, có no-store. Ảnh dự đoán trả 401 khi ẩn danh, 404 khi sai chủ. Thay avatar làm URL cũ trả 404. Xóa lịch sử kèm ảnh loại object, chỉ còn avatar hiện hành. |

**Quyền đã thử, chưa phải tập tối thiểu cho toàn ứng dụng.** Kế thừa phần SQL gồm SELECT trên 19 bảng, INSERT/UPDATE trên users, user_sessions, user_notifications, medicines và medicine_uses. Bổ sung theo bảng dưới. Các quyền ngoài 5 luồng cần rà riêng trước khi áp dụng. Không cấp CREATE trên schema, quyền ghi lịch sử EF hoặc DELETE trên admin_audit_logs và medicines.

| Bảng | Quyền bổ sung ngoài SELECT |
|---|---|
| pending_image_uploads | INSERT, DELETE |
| predictions | INSERT, UPDATE, DELETE |
| prediction_details | INSERT, DELETE |
| prediction_images | INSERT, UPDATE, DELETE |
| admin_audit_logs | INSERT |

**Điều kiện trước chuyển role.** [PredictionRepository](https://github.com/KayPham05/AgriAI/blob/1b4e31d6560166af94850b3818d8011c8bded1f4/backend/src/AgriVision.Infrastructure/Persistence/Repositories/PredictionRepository.cs#L17) tải cả chi tiết và ảnh. EF phát DELETE trên cả hai bảng con trước bảng cha. Lượt `agri214-sec09-8ac1ac9c3c` thiếu DELETE trên prediction_details, lượt `agri214-sec09-265ab0fda1` chỉ bổ sung quyền đó rồi gặp lỗi trên prediction_images. Cả hai trả HTTP 500, SQLSTATE 42501. Sau khi cấp đủ hai quyền trên DB thử, cả hai ca xóa đạt, còn 0 dòng ở predictions, prediction_details, prediction_images và pending_image_uploads. 20 ID EF giữ nguyên.

Hai lượt lỗi ban đầu xảy ra sau khi admin đã xóa ảnh. Phần dưới kiểm tra riêng trường hợp object vẫn tồn tại khi bắt đầu xóa.

### SEC-09A · Import catalog

Ngày 14/12/2026, lượt `agri214-sec09-aefad0bd36` dùng [CLI import](../../backend/src/AgriVision.Infrastructure/Persistence/CatalogContentImport.cs) tại `1b4e31d6`, PostgreSQL 16.15 dựng từ 20 migration, ban đầu chưa có thuốc. Mount [catalog trong repo](../../database/content/tomato_catalog_content.json) chỉ đọc, SHA-256 `6f8743ce8010df206e4c4b7ce9e54b16bd660423fd54a899bda70ed8a00e5973`. So sánh số dòng và hash dữ liệu từng bảng trong 19 bảng public.

| Ca thử | Kết quả |
|---|---|
| Runtime chạy dry-run | Exit 1, SQLSTATE 42501 tại plants khi khóa catalog. Không thay đổi dữ liệu. |
| Role thử tomari_catalog chạy dry-run | Exit 0, 66 approved, 0 pending, 194 thay đổi dự kiến. Rollback, 19/19 bảng giữ nguyên. |
| Thu hồi INSERT trên medicine_uses và chạy import | Exit 1, SQLSTATE 42501. Rollback, 19/19 bảng giữ nguyên. |
| Trả quyền và import | Exit 0, 194 thay đổi, 23 thuốc công khai đã duyệt, 23 liên kết đã xác minh và duyệt, 10 tài liệu công khai đã duyệt và 10 liên kết tài liệu. |
| Import lại | Exit 0, 0 thay đổi, 19/19 bảng giữ nguyên. 20 ID EF khớp. |

**Bằng chứng thử import ngoài phạm vi phân quyền Đợt 1.** Role thử `tomari_catalog` được CONNECT, USAGE schema, SELECT và UPDATE trên bảy bảng trong LockSql. Thêm INSERT trên medicines, medicine_uses, knowledge_documents, knowledge_document_plant_diseases và DELETE trên bảng liên kết tài liệu. Role bị từ chối đọc users, chuyển sang owner và xóa lịch sử EF. Đây là bộ quyền thử cho catalog này, chưa chứng minh tối thiểu. Cần duyệt riêng trước khi áp dụng. Không cấp thêm quyền cho runtime để chạy import.

### SEC-09A · Xóa ảnh và dọn ảnh hết hạn

**Đã tái hiện mất object khi ghi DB thất bại.** Lượt `agri214-sec09-8d465fc277` ngày 14/12/2026 dùng cùng bản Release `1b4e31d6`, PostgreSQL 16.15, Kestrel, FastAPI DINOv2 và S3 giả lập HTTPS trong mạng Docker internal. Không mở cổng host. Phiên DB của backend là tomari_runtime. Chỉ thu hồi từng quyền trong DB tạm rồi cấp lại để kiểm tra phục hồi. Lượt đầu `agri214-sec09-1c7526d46d` dừng khi đăng nhập lặp lại gặp 429. Lượt hoàn chỉnh dùng lại phiên, giữ nguyên giới hạn API.

| Ca lỗi chủ động | Sau khi kho xác nhận xóa, DB trả 42501 | Sau khi trả quyền và thử lại |
|---|---|---|
| [Chủ tài khoản xóa lịch sử](https://github.com/KayPham05/AgriAI/blob/1b4e31d6560166af94850b3818d8011c8bded1f4/backend/src/AgriVision.Application/Services/Implementations/PredictionService.cs#L383), thiếu DELETE prediction_details | HTTP 500, kho từ 1 object còn 0. Lịch sử vẫn trả đường dẫn, đọc ảnh 404. Chạy expire-images trả 0 nhưng không sửa ảnh chưa hết hạn. | Xóa lại trả 204, lịch sử trống. |
| [Admin xóa ảnh](https://github.com/KayPham05/AgriAI/blob/1b4e31d6560166af94850b3818d8011c8bded1f4/backend/src/AgriVision.Infrastructure/Services/AdminImageService.cs#L28), thiếu INSERT admin_audit_logs | HTTP 500, kho từ 1 còn 0, đường dẫn cũ trả 404. Không ghi được audit. | Gửi lại hai lần đều 204, đúng 1 dòng audit, giữ dự đoán và bỏ đường dẫn. |
| [Dọn ảnh hết hạn](https://github.com/KayPham05/AgriAI/blob/1b4e31d6560166af94850b3818d8011c8bded1f4/backend/src/AgriVision.Infrastructure/Persistence/ImageExpiryCleanup.cs#L25), thiếu UPDATE prediction_images | CLI exit 1, kho từ 2 còn 1, DB vẫn giữ khóa ảnh hết hạn và deleted_at trống. | CLI exit 0, xóa tham chiếu trên cả hai bảng, đặt deleted_at. Chạy lần nữa exit 0, không xóa thêm object hoặc đổi dữ liệu. |

Trong cả ba ca, so sánh trước và ngay sau lỗi cho thấy số dòng và hash của predictions, prediction_details, prediction_images, pending_image_uploads và admin_audit_logs giữ nguyên. S3 giả ghi nhận DELETE đầu có object, lượt thử lại không còn object nhưng vẫn trả 204. Việc thử lại hoàn tất yêu cầu xóa, không phục hồi nội dung ảnh. Sau dọn, 3/3 snapshot giữ nguyên hash và đọc được qua API, mỗi dự đoán còn 3 chi tiết. Ảnh đối chứng còn hạn đọc đúng từng byte.

**Upload chờ.** Với 2 bản ghi đã chờ 2 giờ và 1 bản ghi mới 30 phút, `--expire-images` xóa object mồ côi cũ, giữ object đang được tham chiếu, dọn cả hai dòng cũ. Dòng mới và object mới giữ nguyên. Lịch sử EF vẫn khớp 20/20 ID.

**Điều kiện an toàn trước chuyển role.** Kiểm tra quyền DELETE ba bảng dự đoán, UPDATE predictions và prediction_images, INSERT admin_audit_logs và DELETE pending_image_uploads trước khi mở ghi. Khi phát hiện lỗi sau DELETE, dừng luồng bị ảnh hưởng, đối chiếu ID với kho, DB và yêu cầu xóa gốc. Chỉ hoàn tất lại yêu cầu xóa đã xác minh. Nếu cần giữ ảnh, phải có bản sao object riêng. Restore PostgreSQL không khôi phục byte ảnh.

**Kết quả trên thuộc bản cũ.** [Mục 8](#8-bảo-vệ-ảnh-khi-ghi-db-thất-bại) đã được duyệt và đã diễn tập trên Docker local ở mục 8.7.

**Còn lại của SEC-09A.** Chốt quyền tối thiểu và thử restore bản mã từ R2 theo mục 4. Kết quả xử lý mất ảnh, ngắt kết nối và crash ở mục 8.7 được giữ nguyên.

### Thứ tự chuyển quyền

1. **Kiểm kê chỉ đọc.** Khi backend có kết nối, đối chiếu địa chỉ container với phiên PostgreSQL, chỉ ghi nhận role. Kiểm tra owner, quyền trực tiếp, PUBLIC, membership, quyền mặc định, sequence, hàm đặc quyền và RLS.
2. **Chốt quyền trên PostgreSQL 16 cô lập.** Kế thừa kết quả bước 2. Xác minh quyền còn thiếu cho HTTP, pg_dump và dọn ảnh trên đối tượng hiện có và mới. Không cấp quyền quản trị cho ứng dụng hay cron.
3. **Chuẩn bị cửa sổ staging sau phê duyệt riêng.** Xác minh restore, quyền truy cập quản trị và kế hoạch hoàn tác từng quyền. Lưu cấu hình cùng danh sách owner, grant, membership ở nơi bảo vệ. Điều phối với cron để không có deploy đồng thời. Tạo backup mới trước thay đổi và xác minh R2. Tạo role song song, cấp quyền tối thiểu và kiểm thử trước khi đổi kết nối.
4. **Tách phụ thuộc theo thứ tự.** [Compose](../../docker-compose.yml) dùng tài khoản khởi tạo cho healthcheck PostgreSQL và backend. [Script backup](../../.github/scripts/backup-postgres.sh) dùng POSTGRES_USER. Chuyển backup sang role riêng và thử restore. Dùng kết nối runtime cho probe SELECT 1, không thêm role health hay cấp thêm quyền. Đổi riêng backend sang runtime, tạo lại pool và xác minh phiên thật. Kiểm tra cấu hình Compose hiệu lực trên VM, giữ nguyên volume và tên project. Đổi biến môi trường không đủ để chuyển quyền trong DB hiện hữu.
5. **Hoàn tất phân quyền.** Nếu dùng `tomari_owner`, chỉ chuyển các đối tượng ứng dụng đã duyệt. Đối chiếu quyền mặc định của role thực sự tạo đối tượng, kiểm tra lại ACL và bảo vệ lịch sử EF. Loại credential cũ khỏi đường chạy thường, đổi bí mật quản trị qua kênh riêng và xử lý phiên đặc quyền còn tồn tại. Xác minh lại health, backup và deployment thường trước khi trả lịch vận hành.

### Nghiệm thu và phục hồi

- **Ca thành công.** Phiên backend thực tế dùng runtime, khởi động lại được, đọc pending EF, đăng nhập, dự đoán, lịch sử, thông báo và ảnh hoạt động. Backup mới giải mã và restore đầy đủ vào DB riêng sau khi dựng đúng role. Đối chiếu schema, owner, quyền, lịch sử EF, dữ liệu và liên kết. Kiểm tra cả image trước với credential mới.
- **Ca bị từ chối trên DB cô lập.** Runtime không thể sửa lịch sử EF, tạo hoặc đổi bảng ứng dụng hay nhận quyền owner. Backup không ghi được. Cleanup chỉ xử lý hàng đợi và dữ liệu ảnh theo mục 8.6. Kiểm tra quyền trên đối tượng mới và sau khi đóng phiên bảo trì. Trên staging chỉ xác minh quyền bằng metadata và thao tác nghiệp vụ được phép.
- **Nếu lỗi.** Dừng tại bước lỗi, giữ chặn migration. Rollback giao dịch chưa commit. Sau commit, dùng đường quản trị riêng để khôi phục đúng owner và grant đã ghi nhận hoặc sửa quyền thiếu đã xác minh. Giữ backend trong bảo trì nếu chưa có cấu hình runtime an toàn. Không tự trả superuser cho HTTP, chạy Down hay ghi đè volume. Restore sang DB khác cần duyệt riêng.

Tham chiếu PostgreSQL 16 về [ownership](https://www.postgresql.org/docs/16/ddl-priv.html), [membership](https://www.postgresql.org/docs/16/role-membership.html), [quyền mặc định](https://www.postgresql.org/docs/16/sql-alterdefaultprivileges.html) và [pg_dump](https://www.postgresql.org/docs/16/app-pgdump.html).

## 8. Bảo vệ ảnh khi ghi DB thất bại

**Đã duyệt ngày 14/12/2026, gồm HTTP 204 và migration riêng trước #126.** Phạm vi gồm xóa lịch sử có ảnh, admin xóa ảnh dự đoán và dọn ảnh hết hạn. Giữ nguyên cách xử lý avatar, ảnh danh mục, ảnh khách và upload mồ côi. Chỉ triển khai local. Chưa bật lịch hay thay đổi staging.

**Điều kiện an toàn** — Chỉ tác vụ đọc được yêu cầu xóa đã commit mới được gọi DELETE tới kho. Không gọi kho trong transaction nghiệp vụ. Nếu ghi DB thất bại trước commit, ảnh phải còn nguyên. Nếu kho lỗi sau commit, ảnh đã bị ẩn và yêu cầu xóa vẫn còn để thử lại. Không hứa khôi phục byte đã mất trong các sự cố cũ.

### 8.1. Hành vi đã duyệt

| Luồng | Ghi nguyên tử trong PostgreSQL | Phản hồi sau commit |
|---|---|---|
| Chủ tài khoản xóa lịch sử | Xác thực quyền, kiểm tra toàn bộ ảnh, gom từng key duy nhất kể cả ảnh chính, ghi yêu cầu rồi xóa dự đoán cùng chi tiết và metadata. Không có ảnh thì không tạo yêu cầu. | HTTP 204, lịch sử và URL ảnh không còn truy cập được. Lặp lại khi bản ghi đã mất trả 404 như hiện tại. |
| Admin xóa ảnh | Chỉ ghi yêu cầu cho ảnh đích, đánh dấu deleted_at, gỡ đường dẫn và key trên ảnh, gỡ tham chiếu chính nếu trùng. Ghi đúng một audit xóa logic trong cùng transaction. | HTTP 204 kể cả khi ảnh đã được đánh dấu xóa. Giữ dự đoán, snapshot và các ảnh khác. Không ghi audit lần hai. |
| [Dọn ảnh hết hạn](../../backend/src/AgriVision.Infrastructure/Persistence/ImageExpiryCleanup.cs) | Mỗi ảnh một transaction. Khóa và kiểm tra lại hạn UTC, trạng thái và chủ sở hữu. Ghi yêu cầu và gỡ tham chiếu như admin, giữ lịch sử và snapshot. | CLI báo riêng số ảnh đã ẩn, object đã xóa, đang chờ và bị chặn. Exit 1 nếu có lỗi DB, lỗi xử lý trong lượt hoặc mục bị chặn. Exit 0 không chứng minh hàng đợi đã rỗng. |

**Thay đổi hợp đồng.** HTTP 204 xác nhận thao tác đã hoàn tất trong ứng dụng. Object có thể vẫn tồn tại trong kho riêng tư. Giao diện không thông báo đã xóa vật lý. Khi DB rollback, trả lỗi và không báo thành công. Nếu mất kết nối lúc commit, trả lỗi tạm thời nếu còn kênh phản hồi, đọc lại trạng thái qua kết nối mới. Không gửi DELETE trực tiếp hay tạo lại audit theo phỏng đoán.

Điều chỉnh kỳ vọng lỗi kho trong [PredictionContractTests](../../backend/tests/AgriVision.ApiTests/Controllers/PredictionContractTests.cs#L383), [AdminWorkspaceTests](../../backend/tests/AgriVision.ApiTests/Controllers/AdminWorkspaceTests.cs#L149) và [ImageExpiryIntegrationTests](../../backend/tests/AgriVision.IntegrationTests/Persistence/ImageExpiryIntegrationTests.cs#L45). Giữ kiểm tra quyền truy cập, trạng thái khi DB lỗi và bổ sung kiểm tra object thực tế. Rà thông báo UI và các bên gọi API trước phát hành.

### 8.2. Giao dịch và xử lý nền

```mermaid
flowchart TD
    A[Xóa lịch sử, admin hoặc hết hạn] --> B[Kiểm tra quyền và khóa dự đoán rồi ảnh theo ID]
    B --> C{Đúng chủ, key và điều kiện xóa?}
    C -->|Không| Stop[Dừng, không gọi kho]
    C -->|Có| D[Ghi yêu cầu, thay đổi nghiệp vụ và audit nếu cần]
    D --> E{Kết quả commit}
    E -->|Rollback| Stop
    E -->|Chưa rõ| Check[Đọc lại DB, không gửi DELETE từ request]
    E -->|Đạt| Ack[Trả 204 hoặc ghi nhận kết quả CLI]
    E -->|Đạt| Queue[(Yêu cầu đã commit)]
    Check -->|Có yêu cầu đã commit| Queue
    Check -->|Không xác định| Stop
    Queue --> Claim[Worker nhận từng việc trong 2 phút và kiểm tra lại tham chiếu]
    Claim --> Safe{An toàn để xóa?}
    Safe -->|Không| Hold[Giữ yêu cầu và ghi log]
    Safe -->|Có| Delete[DELETE object ngoài transaction]
    Delete -->|Đã xóa hoặc xác minh đã vắng| Done[Ghi hoàn tất theo mã nhận việc]
    Delete -->|Lỗi tạm thời| Retry{Còn lượt?}
    Retry -->|Có| Later[Thử lại sau 1, 5, 15, 60 hoặc 240 phút]
    Later --> Queue
    Retry -->|Không| Hold
    Done -->|Ghi DB lỗi hoặc tiến trình chết| Lease[Hết hạn nhận việc]
    Lease --> Queue
```

**Thiết kế đã duyệt.** Dùng một bảng PostgreSQL riêng `pending_image_deletions` theo mẫu transactional outbox và một chế độ CLI xử lý, không thêm dịch vụ hàng đợi. [CatalogDeletionService](../../backend/src/AgriVision.Infrastructure/Services/CatalogDeletionService.cs) có tiền lệ ghi nhận trước khi xóa. [ImageUploadJournal](../../backend/src/AgriVision.Infrastructure/Persistence/ImageUploadJournal.cs) tính dòng chờ vào quota upload và [bảng hiện tại](../../backend/src/AgriVision.Infrastructure/Persistence/Configurations/PendingImageUploadConfiguration.cs) không có trạng thái retry. Không trộn yêu cầu xóa vào bảng upload.

- Lưu ID yêu cầu, đích lưu trữ ổn định, object key, ID chủ/dự đoán/ảnh, lý do, thời gian UTC, trạng thái, số lần nhận việc, lần thử kế, mã nhận việc, hạn giữ việc và mã lỗi đã lọc. Duy nhất theo đích và key. Không có FK cascade khiến xóa dự đoán kéo theo mất yêu cầu. Không đưa URL ký, key thô, credential hoặc dữ liệu ảnh vào log.
- Cả ba luồng khóa theo cùng thứ tự, đọc lại trạng thái sau khóa, bỏ qua ảnh đã xử lý. Trùng key cùng định danh thì dùng yêu cầu cũ, khác định danh thì dừng để kiểm tra. Khi xóa nhiều ảnh, một key sai phải hủy cả giao dịch. Chỉ nhận key bất biến khớp đúng chủ, dự đoán và ảnh. Key legacy không xác minh được phải xử lý riêng. Cấm tái sử dụng key và gắn lại khi đã chờ xóa.
- Trước DELETE, đối chiếu đúng môi trường, bucket, quy tắc key và mọi tham chiếu đang dùng, kể cả ảnh chính và upload đang xử lý. Nếu còn tham chiếu, trạng thái mâu thuẫn hoặc không đọc được DB thì không xóa. Kiểm tra URL hiển thị từ snapshot, danh sách, chi tiết và trang admin. Không phục vụ key đã gỡ qua dữ liệu cũ.
- Runtime chỉ thêm yêu cầu và đọc tối thiểu để đối chiếu. Chỉ tiến trình dọn được nhận việc, sửa trạng thái và kết thúc yêu cầu. Không cấp owner, DDL hay quyền sửa EF. Kiểm tra quyền này cùng quyền ba luồng ở mục 7. Không cho HTTP nhận key tùy ý từ client. Chặn phát hành nếu chưa xác minh được DB và kho thuộc cùng môi trường.

### 8.3. Retry và phục hồi

1. CLI `--process-image-deletions` xử lý từng lượt độc lập. `--expire-images` dùng chung bộ xử lý. Theo dõi qua log và exit code sẵn có. Đề xuất chu kỳ một phút khi vận hành được phép, tách khỏi cron deploy.
2. Mỗi lượt tối đa 50 mục, nhận từng mục đến hạn trong transaction ngắn bằng khóa dòng và SKIP LOCKED. Ghi mã nhận việc và hạn 2 phút, tăng bộ đếm rồi commit. Chỉ bên giữ mã hiện tại được xác nhận kết quả. Giới hạn 10 giây cho một lần gọi kho, tính cả thời gian thử lại của SDK. Tiến trình chết ở bất kỳ điểm nào sau khi nhận việc thì mục hết hạn được xét lại.
3. Timeout, mất mạng, 429 và 5xx thử lại sau **1, 5, 15, 60, 240 phút** tính từ lần lỗi, tối đa 6 lượt kể cả lần đầu. Tôn trọng Retry-After nếu dài hơn. Lỗi quyền, sai đích, key không hợp lệ, còn tham chiếu hoặc hết lượt thì chuyển sang trạng thái chặn và ghi log. Giữ bản ghi, chỉ cho vận hành mở lại sau khi kiểm tra nguyên nhân. Không tự đặt lại bộ đếm khi restart.
4. Chỉ kết thúc khi kho xác nhận DELETE hoặc xác minh đúng object đã vắng tại đúng bucket. Không coi mọi HTTP 404 là thành công. Nếu kho đã xóa nhưng mất phản hồi hoặc DB không ghi được kết quả, thử lại cùng key sau khi hết hạn. Có thể gửi DELETE nhiều lần nhưng chỉ có một hiệu ứng nghiệp vụ và một audit admin. Nếu hết lượt mà kết quả chưa rõ, đối soát trước khi xử lý tiếp.
5. Đợt 1 xem số chờ, số bị chặn, tuổi mục cũ nhất và kết quả lượt chạy qua log và exit code. Cảnh báo tự động thuộc Đợt 2. Trước khi restore DB, dừng bên xử lý, đối chiếu yêu cầu được phục hồi với object và tham chiếu hiện tại, không phát lại hàng đợi cũ tự động.

### 8.4. Tiêu chí nghiệm thu trên Docker cô lập

| Mã | Tình huống bắt buộc | Điều kiện đạt |
|---|---|---|
| A | Lặp lại ba lỗi 42501 ở mục 7, thêm lỗi ghi yêu cầu và lỗi commit | 0 DELETE tới kho khi rollback, 0 yêu cầu mới, 0 audit mới, dữ liệu không đổi và byte ảnh còn nguyên. Ảnh hết hạn vẫn bị chặn đọc qua API. |
| B | Ba luồng thành công, nhiều ảnh, ảnh chính trùng key, ảnh đã xóa và ảnh còn hạn | Đúng hành vi mục 8.1, một yêu cầu mỗi key hợp lệ, không ảnh hưởng ảnh khác, không tạo link hỏng sau restart. |
| C | Mất kết nối lúc commit, chết sau commit trước nhận việc, sau nhận việc và sau DELETE trước ghi kết quả | Chỉ xử lý bản ghi đã commit. Hết hạn nhận việc thì phục hồi, không bỏ sót key, không lặp audit. Không hoàn tất nhầm bằng mã nhận việc cũ. |
| D | Kho lỗi 429, 5xx, timeout, 403, sai bucket và object đã vắng | Dùng đồng hồ thử để kiểm tra đủ lịch, giới hạn 6 lượt, chặn lỗi vĩnh viễn, ghi log và mở lại có kiểm soát. Không để mất yêu cầu khi kho lỗi. |
| E | Hai tiến trình cùng chạy, admin và người dùng xóa đồng thời với dọn hết hạn | Không xóa nhầm hoặc ghi trùng. Thử key sai chủ, legacy, còn tham chiếu và gắn lại key. 0 DELETE với key không an toàn. |
| F | Hồi quy với tomari_runtime, role dọn riêng và DB phục hồi | 20 ID EF nguồn giữ nguyên thứ tự, chỉ thêm migration đã duyệt. Kiểm tra quota, upload chờ, avatar, catalog, snapshot, audit, quyền và pause khi restore. |

Lưu bằng chứng từng ca gồm mã lượt, SHA, HTTP hoặc exit code, số DELETE ở kho giả, hash byte trước/sau, trạng thái DB và số audit. Sau khi đạt local, cần phê duyệt riêng trước khi kiểm tra tương thích R2 trên bucket thử hoặc thay đổi staging.

### 8.5. Chốt mục 8 trong Đợt 1

Giữ code và kết quả A–F đã có, gồm HTTP 204, HTTP 503 và cơ chế retry. Chạy bộ backend theo mục 1. Áp dụng migration hàng đợi trước #126 theo mục 5–6. Trong lúc chuyển phiên bản giữ các đường xóa cũ và lịch dọn cũ tạm dừng. Khi có sự cố bảo toàn hàng đợi, audit và object. Chỉ quay image cũ khi đã vô hiệu hóa các đường xóa không an toàn.

### 8.6. Bản triển khai local ngày 14/12/2026

**Trạng thái** · Đã triển khai trên nhánh AGRI-214 từ `1b4e31d6`. Chỉ dùng PostgreSQL 16 Testcontainers, dữ liệu giả và kho trong bộ nhớ. Chưa triển khai lịch hay cấp quyền trên staging.

- [Migration REVIEW](../../backend/src/AgriVision.Infrastructure/Persistence/Migrations/20261213120000_PendingImageDeletions.cs) dùng ID sắp thứ tự `20261213120000` giữa CatalogReferenceImages và `20261213152000_MedicineCatalogImages` của #126 tại head đã rà. Bảng do SQL quản lý ngoài EF model, không sửa snapshot hay 20 migration cũ. Down bị chặn. Khi cập nhật #126 phải đối chiếu lại ID, snapshot, SQL và các tham chiếu ảnh mới.
- [Giao dịch chung](../../backend/src/AgriVision.Infrastructure/Persistence/PredictionImageDeletion.cs) khóa dự đoán rồi ảnh theo ID. Xóa lịch sử vẫn yêu cầu DELETE trên hai bảng con. Admin gỡ key, đường dẫn và ghi audit. [Dọn hết hạn](../../backend/src/AgriVision.Infrastructure/Persistence/ImageExpiryCleanup.cs) xử lý riêng từng ảnh trước khi chạy worker. [Đăng ký upload](../../backend/src/AgriVision.Infrastructure/Persistence/ImageUploadJournal.cs) từ chối ID ảnh đang tồn tại và key đang chờ xóa.
- [Worker](../../backend/src/AgriVision.Infrastructure/Persistence/ImageDeletionWorker.cs) chạy một lượt qua `--process-image-deletions`. Đích là host HTTPS và bucket, không chứa credential. Dùng tối đa 50 lần nhận việc, 2 phút mỗi lease, 10 giây mỗi lần gọi. Xác nhận theo token còn hạn. Chỉ coi lỗi 404 kèm NoSuchKey là đã vắng. 404 khác bị chặn. Exit 1 nếu có lỗi hoặc còn mục bị chặn. Khi hết lượt giữ nguyên bản ghi để đối soát.
- [Thông báo admin](../../frontend/src/features/admin/AdminImages.tsx) xác nhận ảnh đã ẩn, tệp được xử lý sau. Sau lỗi kết nối lúc commit, đọc lại lịch sử, trạng thái ảnh và audit trong phiên mới trước khi quyết định thao tác tiếp. Chỉ worker nhận yêu cầu đã commit. Không phát lại yêu cầu từ dữ liệu trong bộ nhớ.

**Quyền và điều kiện phát hành**

Migration chỉ gán quyền trên bảng mới nếu role có sẵn. Với `tomari_runtime` chỉ INSERT sáu cột nghiệp vụ và SELECT năm cột nhận dạng. Với `tomari_cleanup` cho phép thêm yêu cầu hết hạn, đọc, cập nhật cột xử lý và DELETE trên bảng chờ. Không tạo login, không cấp quyền toàn schema. Nếu tạo role sau migration phải cấp lại quyền riêng có duyệt. Kiểm tra cả quyền kế thừa và PUBLIC.

Worker cần đọc các tham chiếu ở predictions, prediction_images, pending_image_uploads, users, plants và diseases. Chế độ hết hạn còn cần quyền khóa và gỡ tham chiếu ở hai bảng dự đoán và dọn journal upload. Trước phát hành, kiểm tra đúng DB và bucket, log và exit code mục 8.3, chặn đường xóa cũ và diễn tập phục hồi. Không dùng role HTTP cho worker. Không khởi động worker trên DB restore trước khi đối soát đích, object và tham chiếu. Không tự mở lại mục blocked.

**Bằng chứng local**

| Ca | Phạm vi kiểm chứng |
|---|---|
| A | [DeleteRollback](../../backend/tests/AgriVision.ApiTests/Controllers/PredictionContractTests.cs) dùng trigger 42501 hoãn đến commit. Trước sửa cả 3 ca gọi DELETE. Sau sửa thêm ca từ chối INSERT yêu cầu. HTTP 500 hoặc CLI 1, 0 DELETE, 0 yêu cầu cho ảnh, 0 audit xóa, byte so sánh trực tiếp, ảnh hết hạn trả 404. |
| B | [Nhiều ảnh](../../backend/tests/AgriVision.ApiTests/Controllers/PredictionsControllerTests.cs) từ chối key legacy rồi kiểm tra 2 yêu cầu sau sửa key trong fixture. [Admin](../../backend/tests/AgriVision.ApiTests/Controllers/AdminWorkspaceTests.cs) lặp xóa vẫn chỉ 1 audit. [Hết hạn](../../backend/tests/AgriVision.IntegrationTests/Persistence/ImageExpiryIntegrationTests.cs) giữ lịch sử khi kho lỗi. |
| C–E | [Test worker](../../backend/tests/AgriVision.ApiTests/ImageDeletionWorkerTests.cs) dùng đồng hồ thử, mô phỏng tiến trình khác nhận việc, object đã mất và token cũ. Kiểm tra lịch retry, chặn key sai, sai bucket, upload đang chờ và lease cuối hết hạn. |
| F | Cùng file test nâng DB từ 20 ID lên 21, chạy xóa lịch sử dưới SET ROLE tomari_runtime và nhận việc với tomari_cleanup. Tách biệt với bằng chứng Kestrel bản cũ ở mục 7. |

### 8.7. Diễn tập SEC-09A trên Docker local ngày 14/12/2026

**Môi trường.** Lượt `agri214-sec09-4c0292df44`, nhánh local từ `1b4e31d6` kèm thay đổi chưa commit. SHA-256 bản Release của API bắt đầu bằng `C145B39699A6C084`, Infrastructure `F9F5AF75296B054A`. PostgreSQL 16.15 trên tmpfs, mạng Docker internal, không publish cổng. Kestrel dùng tomari_runtime, CLI dùng tomari_cleanup, pg_dump dùng tomari_backup. DINOv2 chạy với ảnh mẫu SHA-256 bắt đầu bằng `F84289E08749A6FF`. Kho S3 HTTPS giả chỉ giữ byte trong RAM. Không sử dụng dữ liệu, credential hay bucket staging.

**Mất kết nối khi commit.** Proxy trong mạng thử cắt phiên PostgreSQL ở hai ranh giới. Trước sửa, lượt `agri214-sec09-4ad61e49fd` trả HTTP 400 cả hai lần vì EF bọc lỗi kết nối trong InvalidOperationException. Hai [unit test](../../backend/tests/AgriVision.UnitTests/Services/GlobalExceptionMiddlewareTests.cs) cho lỗi trực tiếp và lỗi bọc đều thất bại trước sửa. [Middleware dùng chung](../../backend/src/AgriVision.API/Middleware/GlobalExceptionMiddleware.cs) hiện ánh xạ lỗi Npgsql tạm thời trực tiếp hoặc được bọc trong InvalidOperationException sang HTTP 503 với thông báo kiểm tra lại trạng thái. Quy tắc này áp dụng toàn API. Không tự phát lại thao tác ghi.

| Điểm ngắt | HTTP | Đối chiếu qua phiên khác |
|---|---|---|
| Chủ xóa lịch sử, ngắt trước khi chuyển COMMIT đến PostgreSQL | 503 | Hash dữ liệu 5 bảng nghiệp vụ giữ nguyên, 0 yêu cầu xóa, 0 audit xóa, 0 DELETE. Đọc lịch sử và byte ảnh gốc đều 200. |
| Admin xóa ảnh, chặn phản hồi COMMIT đến khi PostgreSQL đã kết thúc giao dịch rồi đóng phiên | 503 | 1 yêu cầu, 1 audit, 0 DELETE từ HTTP. Ảnh trả 404. Gửi lại cùng yêu cầu trả 204, vẫn 1 audit. |

**Phục hồi.** Trong lúc hai lease còn hiệu lực, tạo dump định dạng custom 80.190 byte, SHA-256 `5870d364102e36087f19393097e14bb3e2dc4846f38bbaa97f1058983311a3b2`. Dùng pg_restore trong một transaction vào DB mới từ template0 cùng cluster thử. So sánh SHA-256 trên toàn bộ dòng đã sắp thứ tự của 20/20 bảng, bao gồm audit, snapshot và hàng đợi. Khớp đủ 21 ID EF. Runtime không có quyền UPDATE hàng đợi, cleanup có DELETE. Đối chiếu với kho thấy một object còn nguyên và một object đã mất. Không chạy worker trên DB phục hồi.

Đây là restore logic có sẵn role cấp cluster. Chưa thử khôi phục cả cluster, bản mã hóa age từ R2, phục hồi object bị mất hoặc phát lại hàng đợi sau restore. Bản sao DB không chứa byte ảnh. Khi vận hành phải dừng cả worker riêng và `--expire-images`, xác minh đích lưu trữ và đối chiếu từng yêu cầu trước khi cho phép chạy lại.

**Dừng tiến trình thật.** Gửi SIGKILL tới hai container CLI sau khi nhận việc. Với yêu cầu admin, kho giữ kết nối trước khi xóa. Với yêu cầu chủ tài khoản, kho đã xóa nhưng chưa trả phản hồi. Hai dòng leased đều còn attempts = 1. Lượt CLI ngay sau đó exit 0 và không nhận lại sớm. Chờ hết lease 120 giây theo thời gian thực, không sửa đồng hồ hay hàng đợi. Lượt mới exit 0, hàng đợi nguồn về 0. Kho ghi nhận ba lần xử lý DELETE cho hai object, trong đó một lần object đã vắng. Giữ đúng một audit admin, ảnh đối chứng trả 200 và byte không đổi. DB phục hồi vẫn khớp hash ban đầu sau khi lease hết hạn.

**Ba luồng cùng xóa một ảnh.** Mỗi lượt tạo một dự đoán mới rồi đặt ảnh hết hạn trong DB thử. Phiên điều phối giữ khóa dòng dự đoán, xác nhận đủ ba phiên đang chờ khóa trong pg_stat_activity rồi rollback phiên điều phối. CLI hết hạn và lượt xử lý bổ sung đều exit 0.

| Thứ tự vào hàng chờ khóa | Chủ xóa lịch sử | Admin xóa ảnh | Audit admin mới | DELETE tới kho |
|---|---|---|---|---|
| Chủ → admin → hết hạn | 204 | 404 | 0 | 1 |
| Admin → hết hạn → chủ | 204 | 204 | 1 | 1 |
| Hết hạn → admin → chủ | 204 | 204 | 0 | 1 |

Cả ba lượt không còn dự đoán đích, metadata ảnh đích hoặc yêu cầu chờ. Ảnh đối chứng vẫn trả 200 và đúng byte sau từng lượt. Tổng cộng 2 audit xóa trong toàn bộ lượt thử, gồm một audit của ca mất phản hồi và một của ca admin lấy khóa trước. Đã dọn container và mạng riêng sau diễn tập.

**Phạm vi kiểm chứng.** 294/294 unit và 50/50 API thuộc PredictionContractTests, AdminWorkspaceTests và ImageDeletionWorkerTests đạt sau sửa middleware. Chưa chạy lại toàn bộ API và integration sau thay đổi này. Đây là kết quả tại thời điểm diễn tập. Lượt `agri214-sec09-202171f9d5` dừng ở HTTP 400 ngoài dự kiến. Lượt `agri214-sec09-96af8fc3c2` đạt hai ca 503 rồi dừng do biến role trong script thử. Đã sửa script và chạy lại từ đầu trên môi trường mới.

**Sau diễn tập.** Giữ nguyên bằng chứng trên. Checklist mục 1 là phạm vi còn lại. Chưa áp dụng quyền, bật lịch hoặc thay đổi staging.

**Hoàn tất mục 1 (14/12/2026 11:50 +07:00).** Đã build (`0` cảnh báo, `0` lỗi) và chạy tuần tự trọn bộ ba suite backend trên cùng working tree (`1b4e31d6` kèm thay đổi local chưa commit) trên Docker local cô lập với `-m:1`, `DOTNET_PROCESSOR_COUNT=4`, bộ lọc `Category!=RealCheckpoint&Category!=RealR2`: `AgriVision.UnitTests` đạt 294/294 (0 failed, 0 skipped, 7 s), `AgriVision.ApiTests` đạt 350/350 (0 failed, 0 skipped, 2 m 16 s), `AgriVision.IntegrationTests` đạt 108/108 (0 failed, 0 skipped, 3 m 39 s). Các ca `RealCheckpoint` và `RealR2` không chạy trong lượt này.
