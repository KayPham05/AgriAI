# AGRI-224 - Hoàn thiện hạ tầng Production (tomari-prod)

- **Owner:** `@kats205` | **Branch:** `AGRI-224-prod-infrastructure` | **Pull request:** [#138](https://github.com/KayPham05/AgriAI/pull/138)
- **Report:** [README.md](../../reports/AGRI-224/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Chờ domain reviewer duyệt PR #138; go-live công khai ở ticket release riêng.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-15 15:50 +07:00] Hoàn tất Giai đoạn 0 (backup-postgres.sh cho Prod, unit test và khung tài liệu)
- **Changed:** `.github/scripts/backup-postgres.sh`, `.github/scripts/test_staging.py`, `docs/plans/AGRI-224-prod-infrastructure-plan.md`, `docs/reports/AGRI-224/README.md` - chuyển check hostname/state/remote trong `backup-postgres.sh` sang `case "$(hostname -s)"` hỗ trợ `tomari-staging-vm` và `tomari-prod-vm` (lạ thoát `2`), thêm subtest `prod` và `unknown-host` trong `BackupTests`, tạo khung report và task log AGRI-224.
- **Verified:** `python -m unittest discover -s .github/scripts -p "test_*.py" -v` đạt `104` passed (`107` tổng, `3` skipped trên Windows: `POSIX flock`, `POSIX process groups`); `backup-postgres.sh` LF (`CR_COUNT=0`), `git diff --check` sạch. Unrun/Blocked: Giai đoạn 1–5 live trên `tomari-prod-vm` & GCP `tomari-prod`.
- **Remaining:** Thực hiện Giai đoạn 1 (bật VM `tomari-prod-vm`, kiểm tra OS/swap/gói/IAM, gỡ `whoami`).

### [2026-12-15 16:30 +07:00] Kiểm chứng lại Giai đoạn 0, sửa harness test cleanup
- **Changed:** `.github/scripts/test_staging.py` - trả `hostname()` trong harness `test_cleanup_requires_private_passfile_and_deploy_lock` về nguyên bản. Bản trước đọc `$mode` mà test này không gán; `expire-images-staging.sh` chạy `set -u` nên `hostname` lỗi `unbound variable` và script thoát `2` (đã tái hiện bằng Git Bash). Test này chỉ chạy trên Linux nên lỗi chỉ lộ trên CI.
- **Verified:** PowerShell `python -m unittest discover -s .github/scripts -p "test_*.py"`: `107` test, OK, `3` skipped (Linux-only). Subtest `prod` (đích `r2-prod:agrivision-backups-prod/pre-deploy/<SHA>`) và `unknown-host` (thoát `2`) đạt. `git diff --check` sạch. Chạy từ Git Bash cho 13 lỗi `FileNotFoundError` do test suy `bash.exe` từ `git` trong `mingw64/bin` (môi trường, không phải code). Unrun: 3 test Linux-only (máy không có Docker/WSL Linux), sẽ chạy trên CI.
- **Remaining:** Kiểm chứng Giai đoạn 1 trên `tomari-prod-vm` và IAM (plan đã đánh dấu xong nhưng chưa có bằng chứng). Image staging dùng cho Giai đoạn 2: `fff4fdd180fe2cd09c83fe97299ab84361ddcbab`.

### [2026-12-15 17:00 +07:00] Kiểm chứng Giai đoạn 1 trên tomari-prod-vm và GCP
- **Changed:** Người vận hành xóa `~/tunnel-test` trên VM (`compose.yml` + `.env` `0600`, một file có một dòng token, không in giá trị). Report cập nhật dòng Giai đoạn 1.
- **Verified:** Lệnh chỉ đọc do người vận hành chạy, đối chiếu qua ảnh chụp: RAM 7.7Gi, swap 4.0Gi có trong `/etc/fstab`, `/` dùng 22%, Docker Compose v5.8.1, `age`/`rclone`/`unattended-upgrades` `install ok installed`, `unattended-upgrades` `enabled`, 0 container `whoami`, credential helper `gcloud` cho `asia-southeast1-docker.pkg.dev`, `docker manifest inspect .../tomari-staging/tomari/frontend:fff4fdd1...` OK. Cloud Shell: VM dùng SA compute mặc định, scope có `devstorage.read_only`, `logging.write`, `monitoring.write`; IAM `tomari-prod` chỉ có `roles/logging.logWriter`, `roles/monitoring.metricWriter`; repo `tomari-staging/tomari` cấp `roles/artifactregistry.reader`. `~/tunnel-test` sau xóa: `No such file or directory`.
- **Remaining:** Giai đoạn 2–5. Chưa commit.

### [2026-12-15 17:05 +07:00] Hoàn tất Giai đoạn 2–5 trên tomari-prod-vm và GCP tomari-prod
- **Changed:** `docs/plans/AGRI-224-prod-infrastructure-plan.md`, `docs/reports/AGRI-224/README.md`, `docs/vps_deployment.md`, `docs/notes/tomari_deployment_guide.md` - ghi nhận kết quả triển khai live trên `tomari-prod-vm` & `tomari-prod` với 3 image SHA `71979aa514f7eea8faeede9012411440dad51a23` (khớp `active.json` trên `tomari-staging-vm`), `dino_base_kd` SHA-256, migrate 25/25 + import 79 catalog, SEC-09A 3 role, bật 4 container nội bộ không `cloudflared`, backup `age` X25519 lên `agrivision-backups-prod` + cron `daily` 20:00 UTC, cài Ops Agent + `check-container-restarts.sh` + 7 Alert Policies `[Prod]` + Dashboard `Tomari Prod Overview`, sau đó tắt Policy #4 và dừng tạm VM.
- **Verified:** Kiểm tra nội bộ đạt (`/` + `/api/health` + `/api/health/deps` = `200`, Swagger `404`, `0` host port, `pg_stat_activity` = `tomari_runtime`, dự đoán cà chua `200` `confidence=0.9759` / lá lúa `422` `UNSUPPORTED_SPECIES`); backup readback SHA-256 khớp (`2f2bf1f0...8d2`) và restore cô lập trên Windows (`postgres:16-alpine`, `--network none`) `exit 0` khớp `25` migration + đủ catalog (`1/10/26/33/10`); Ops Agent lọc 4 mẫu token `0` dòng lọt (`RAM_USED=18.29%`, `DISK_SDA1=31.31%`); Policy #4 `enabled=false` và `tomari-prod-vm` đang dừng (`TERMINATED`). Unrun/Blocked: mở public `https://tomari.id.vn`, OAuth origin, Cloudflare cache rule và 2 Uptime Checks thuộc ticket release.
- **Remaining:** None (sẵn sàng commit/mở PR khi được yêu cầu).

### [2026-12-15 17:10 +07:00] Review tài liệu trước khi commit
- **Changed:** `docs/reports/AGRI-224/README.md` - cập nhật số test cục bộ theo lượt chạy mới và ghi rõ channel email chưa gửi test email. Image dùng thực tế là `71979aa514f7eea8faeede9012411440dad51a23` (mục 17:05), thay cho `fff4fdd1` dự kiến ở mục 16:30.
- **Verified:** PowerShell `python -m unittest discover -s .github/scripts -p "test_*.py"`: `107` test OK, `3` skipped (Linux-only); `git diff --check` sạch; `backup-postgres.sh` `eol=lf`; link tương đối trong plan, report, task log, `vps_deployment.md`, `tomari_deployment_guide.md` đều tồn tại; quét token/khóa/mật khẩu/email: 0 kết quả. Unrun: 3 test Linux-only (chạy trên CI).
- **Remaining:** Commit/PR khi được yêu cầu (loại `HANDOFF.md`); test email channel prod nếu cần.

### [2026-12-15 17:18 +07:00] Review PR #138 và đính chính mốc giờ
- **Changed:** `docs/reports/AGRI-224/README.md`, `docs/notes/tomari_deployment_guide.md` - thêm cron cleanup `--expire-images` vào việc còn lại cho ticket release (khớp plan), thay số project trong email SA bằng `<project-number>`. Đính chính: Giai đoạn 2–5 chạy song song với các mục 16:30 và 17:00 (receipt backup lúc `10:00:27Z` = 17:00:27 +07:00); mốc 17:00 và 17:05 là giờ ghi log, không phải giờ thực hiện, và dòng "Remaining: Giai đoạn 2–5" ở mục 17:00 không còn đúng.
- **Verified:** Review tĩnh PR #138 (head `00def200`): 0 lỗi chặn; `backup-postgres.sh` giữ nguyên hành vi staging, host lạ thoát `2` trước mọi tác động; 2 commit đạt commitlint; không có secret; `HANDOFF.md` không nằm trong PR. `gh pr checks 138`: tất cả pass, `sheets-sync` skip theo thiết kế. Unrun: kiểm lại trạng thái live Giai đoạn 2–5 trên GCP/VM.
- **Remaining:** Commit/push các sửa tài liệu này; domain reviewer duyệt PR #138.

### [2026-12-15 17:29 +07:00] Kiểm lại trạng thái live Giai đoạn 2–5
- **Changed:** Không đổi cấu hình. Người vận hành bật `tomari-prod-vm` tạm để kiểm tra chỉ đọc rồi dừng lại.
- **Verified:** Cloud Shell: VM `TERMINATED` trước và sau lượt kiểm; 7 policy `[Prod]`, chỉ Policy #4 `enabled=False`; channel `Tomari Prod Ops Email`, metric `tomari_prod_app_errors`, dashboard `Tomari Prod Overview` tồn tại. Trên VM sau khi khởi động: 4 container tự lên `healthy`, không publish cổng host, không có `cloudflared`/`agri224-probe`; SHA-256 `backup-postgres.sh` và `check-container-restarts.sh` khớp bản trong PR #138; `.env`, `pgpass`, `public-key.txt`, `rclone.conf` `600`, thư mục `700`; crontab có backup `0 20 * * *` `daily` và restart check mỗi phút với state `tomari-prod`; Ops Agent `active`, `exclude_sensitive` có, `exclude_cloudflared` không; 3 role `tomari_*` không super/createdb/createrole/TEMP, backend kết nối bằng `tomari_runtime`.
- **Remaining:** Commit/push các sửa tài liệu; domain reviewer duyệt PR #138.
