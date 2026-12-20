# AGRI-217 - Monitoring và cảnh báo (Staging)

- **Owner:** `@kats205` | **Branch:** `AGRI-217-monitoring-alerting` | **Pull request:** [#134](https://github.com/KayPham05/AgriAI/pull/134)
- **Report:** [README.md](../../reports/AGRI-217/README.md) | **Status:** Done
- **Next / Blocker:** PR #134 đã merge, 8/8 AC đạt. Còn cập nhật Jira.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-15 08:48 +07:00] Hoàn tất Giai đoạn 1 (cấu hình Compose, script restart, unit test và khung tài liệu)
- **Changed:** `docker-compose.staging-security.yml`, `.gitattributes`, `.github/scripts/check-container-restarts.sh`, `.github/scripts/test_check_container_restarts.py`, `docs/vps_deployment.md`, `docs/reports/AGRI-217/README.md` - thêm label `com.docker.compose.service` vào logging driver, tạo script theo dõi `RestartCount` và unit test, bổ sung cấu hình giám sát/cảnh báo staging và spec Uptime Check Production (placeholder `<ops-alert-email>`).
- **Verified:** `python -m unittest discover -s .github/scripts -p "test_*.py" -v` đạt `103` passed, `2` skipped trên Windows (`POSIX flock`, `POSIX process groups` ở `test_staging.BackupTests`), gồm `6/6` trong `test_check_container_restarts.py` (trong đó kiểm tra cả `docker compose config --format json` qua `Docker Compose v5.6.0` cho 5/5 service); `check-container-restarts.sh` LF (`CR count: 0`), `git diff --check` sạch. Unrun/Blocked: thao tác & nghiệm thu trực tiếp trên `tomari-staging-vm` / GCP.
- **Remaining:** Triển khai Giai đoạn 2–4 trên `tomari-staging-vm` và Google Cloud Monitoring, sau đó điền số đo thực tế và bằng chứng AC #1–#8.

### [2026-12-15 08:58 +07:00] Siết bắt lỗi Docker trong script restart và loại chuỗi giống secret trong plan/test
- **Changed:** `.github/scripts/check-container-restarts.sh`, `.github/scripts/test_check_container_restarts.py`, `docs/plans/AGRI-217-staging-monitoring-plan.md`, `docs/reports/AGRI-217/README.md` - bỏ process substitution để `set -euo pipefail` bắt lỗi `docker ps`/`inspect`, siết regex tên service `^[A-Za-z0-9][A-Za-z0-9_.-]*$`, thêm test lỗi Docker và thay chuỗi mẫu giống secret bằng placeholder.
- **Verified:** `python -m unittest discover -s .github/scripts -p "test_*.py" -v` đạt `104` passed, `2` skipped trên Windows (`POSIX flock`, `POSIX process groups`), gồm `7/7` trong `test_check_container_restarts.py`; `check-container-restarts.sh` LF (`CR count: 0`), `git diff --check` sạch. Unrun/Blocked: thao tác & nghiệm thu trực tiếp trên `tomari-staging-vm` / GCP.
- **Remaining:** Bắt đầu Giai đoạn 2 (Bước 1 kiểm tra hiện trạng chỉ đọc trên `tomari-staging-vm`).

### [2026-12-15 09:44 +07:00] Triển khai và kiểm thử monitoring/alerting trên tomari-staging-vm
- **Changed:** `docs/vps_deployment.md`, `docs/plans/AGRI-217-staging-monitoring-plan.md`, `docs/reports/AGRI-217/README.md` - cập nhật số đo thực tế trên `tomari-staging-vm` & GCP (dùng placeholder `<ops-alert-email>`, sửa 2 regex `exclude_logs` không dùng backslash), đồng thời cấu hình trên VM và `tomari-staging` (dọn image cũ, cập nhật overlay, cài Ops Agent, cấp IAM tối thiểu, cài cron restart, tạo 7 Alert Policies + Dashboard `Tomari Staging Overview`).
- **Verified:** VM/GCP xác nhận AC #1 (`CPU 29.8%`, `RAM state="used" 34.73%`, `Disk /dev/sda1 37.64%`), AC #2 (`7/7` policies `Enabled`), AC #4 (Metric Absence bật + Uptime Check Production trong doc), AC #5 (`PROBE3_CLEAN` lên với `labels.service`, `0` dòng lộ 5 mẫu nhạy cảm, đủ `5/5` service trên Cloud Logging), AC #6 (`kill -9 frontend` tăng `RestartCount 0→1`, `tomari-restart` lên Cloud Logging), AC #7 (`--force-recreate frontend` cho `0` dòng `tomari-restart` sau 65s). Không sửa code/script từ lần chạy `104/104` test lúc `08:58`. Unrun/Blocked: xác nhận hộp thư Gmail (AC #3/#6) và theo dõi 24h (AC #8).
- **Remaining:** Xác nhận email Firing/Resolved từ Gmail (AC #3/#6), theo dõi 24h (AC #8), rồi commit/mở PR (nhớ `git update-index --chmod=+x .github/scripts/check-container-restarts.sh`).

### [2026-12-15 09:50 +07:00] Xác nhận email Gmail chốt AC #3 và AC #6
- **Changed:** `docs/reports/AGRI-217/README.md` - cập nhật trạng thái đạt cho AC #3 và AC #6 kèm bằng chứng email thực tế.
- **Verified:** Gmail nhận đủ email `[TEST-AC3]` Firing + Resolved (`09:42 +07:00`), Policy #7 `tomari_staging_app_errors` Firing + Resolved (`09:44 → 09:48 +07:00`, do recreate `cloudflared` ở bước `7.3a`), và `[Staging] Container restart bat thuong (syslog)` Firing (`09:49 +07:00`). `git diff --check` sạch, không có email cá nhân trong diff. Unrun/Blocked: theo dõi 24h AC #8.
- **Remaining:** Theo dõi 24h vận hành bình thường cho AC #8; commit (nhớ `git update-index --chmod=+x .github/scripts/check-container-restarts.sh`) và mở PR khi người dùng yêu cầu.

### [2026-12-15 09:56 +07:00] Đồng bộ tài liệu, kiểm chứng lần cuối và chuẩn bị mở PR
- **Changed:** `docs/plans/AGRI-217-staging-monitoring-plan.md`, `docs/vps_deployment.md`, `docs/task-logs/AGRI-217/AGRI-217-staging-monitoring-alerting.md` - đồng bộ số lượng `7` unit test, đường dẫn cron đầy đủ, filter `tomari_staging_app_errors` / `OOM` / `/dev/sda1`, regex không backslash và trạng thái `Ready for PR`.
- **Verified:** `python -m unittest discover -s .github/scripts -p "test_*.py" -v` đạt `104` passed, `2` skipped trên Windows (`POSIX flock`, `POSIX process groups` ở `test_staging.BackupTests`), gồm `7/7` trong `test_check_container_restarts.py`; `check-container-restarts.sh` có `CR count: 0` (LF), `git diff --check` sạch, `0` email cá nhân trong diff. Unrun/Blocked: theo dõi 24h AC #8.
- **Remaining:** Commit theo 2 commit tách biệt (code/test và tài liệu), push và mở PR vào `main`.

### [2026-12-15 10:08 +07:00] Xử lý 3 điểm review trên PR #134
- **Changed:** `.github/scripts/check-container-restarts.sh`, `.github/scripts/test_check_container_restarts.py`, `docs/vps_deployment.md`, `docs/plans/AGRI-217-staging-monitoring-plan.md`, `docs/reports/AGRI-217/README.md`, `docs/task-logs/AGRI-217/AGRI-217-staging-monitoring-alerting.md` - thêm khóa `flock -n` (`.lock`) và `timeout 50` cho `docker ps`/`docker inspect`, thêm test giữ khóa POSIX (tổng `8` test), bỏ khối số đo trùng ở `docs/vps_deployment.md` bằng 1 dòng link sang `reports/AGRI-217/README.md`, ghi rõ 5 dòng thử AC #5 ứng với 4 regex và cập nhật link PR #134 ở khối đầu task log.
- **Verified:** `python -m unittest discover -s .github/scripts -p "test_*.py" -v` chạy `107` test: `104` passed, `3` skipped trên Windows (`POSIX flock`, `POSIX process groups` ở `test_staging.BackupTests` và `POSIX flock` ở `test_check_container_restarts.py`), gồm `7/7` test chạy (`8` tổng) trong `test_check_container_restarts.py`; `check-container-restarts.sh` có `CR count: 0` (LF), `git ls-files -s` mode `100755`, `git diff --check` sạch. Unrun/Blocked: chưa chạy `test_held_lock_exits_zero_without_calling_docker_or_logger` trên Linux local (sẽ chạy trên CI), chưa deploy script mới lên `tomari-staging-vm`, còn theo dõi 24h AC #8.
- **Remaining:** Commit/push lên PR #134 khi được yêu cầu; sau khi merge phải copy lại `.github/scripts/check-container-restarts.sh` vào `~/scripts/check-container-restarts.sh` trên VM.

### [2026-12-15 10:11 +07:00] Cập nhật và kiểm chứng script flock + timeout 50 trên tomari-staging-vm
- **Changed:** Cập nhật `~/scripts/check-container-restarts.sh` (`chmod 700`) trên `tomari-staging-vm` khớp bản đã sửa review trong repo; cập nhật trạng thái trong `docs/plans/AGRI-217-staging-monitoring-plan.md`.
- **Verified:** Chạy thực tế trên Ubuntu 24.04 (`tomari-staging-vm`): `NORMAL_EXIT=0` (tạo `.lock` `0600` và cập nhật 5/5 file state), kiểm thử giữ khóa `flock -x` trả `LOCK_CONTENTION_EXIT=0` không gọi `docker`; `git diff --check` sạch. Unrun/Blocked: theo dõi 24h AC #8.
- **Remaining:** Commit và push bản sửa review lên PR #134 khi người dùng yêu cầu.

### [2026-12-16 09:51 +07:00] Chốt AC #8 sau 24 giờ trên GCP
- **Changed:** Cập nhật [báo cáo](../../reports/AGRI-217/README.md) lên 8/8 AC đạt.
- **Verified:** Đối chiếu Cloud Logging, metric và lịch sử incident từ 09:49 ngày 15/12 đến 09:49 ngày 16/12 (+07:00). Cả 4 dòng `context canceled` bị loại, 0 cảnh báo do chúng. Incident duy nhất của policy #7 có 6 lỗi `connection refused`.
- **Remaining:** Cập nhật Jira. Kiểm tra riêng cảnh báo đĩa `0.og8wlnbcow6y` trước AGRI-221 (`/dev/sda1` dùng 80,16% lúc 09:51).
