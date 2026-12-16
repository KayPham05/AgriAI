# AGRI-217 · Monitoring và cảnh báo (Staging)

- **Trạng thái:** Done (8/8 AC đạt trên Staging). Đã kiểm tra AC #8 trên GCP lúc `2026-12-16 09:51 +07:00`.
- **Kế hoạch triển khai:** [AGRI-217-staging-monitoring-plan.md](../../plans/AGRI-217-staging-monitoring-plan.md) · **Task log:** [AGRI-217-staging-monitoring-alerting.md](../../task-logs/AGRI-217/AGRI-217-staging-monitoring-alerting.md).
- **Tài nguyên liên quan:** [docker-compose.staging-security.yml](../../../docker-compose.staging-security.yml), [.github/scripts/check-container-restarts.sh](../../../.github/scripts/check-container-restarts.sh), [.github/scripts/test_check_container_restarts.py](../../../.github/scripts/test_check_container_restarts.py), [.gitattributes](../../../.gitattributes), [docs/vps_deployment.md](../../vps_deployment.md).

## Thông số thực tế trên `tomari-staging-vm` & GCP (2026-12-15)

- **VM & IAM:** `e2-medium` (3908 MiB RAM); Service Account VM cấp tối thiểu `roles/logging.logWriter` và `roles/monitoring.metricWriter`.
- **Ổ đĩa `/` (`/dev/sda1`):** Từ `84%` (`32G/38G`, 28 images `20.42 GB` + build cache `5.95 GB`) xuống **`37%`** (`14G/38G`, `24G` trống) sau khi xóa 20 image cũ + build cache (giữ nguyên 8 image gồm `active.json`, `previous.json`, `postgres`, `cloudflared`).
- **RAM Ops Agent:** `used` tăng `1523 → 1721 MiB` (**`+198 MiB`**, tổng RSS `297.8 MiB`, còn `2186 MiB` available).
- **GCP Monitoring:** Notification Channel `15908019660895904903` (`Tomari Staging Ops Email`), Counter Metric `tomari_staging_app_errors`, **7/7 Alert Policies** `Enabled`, Dashboard `Tomari Staging Overview` (6 biểu đồ).

## Kiểm chứng Local (Giai đoạn 1)

- `.github/scripts` unit tests (`python -m unittest discover -s .github/scripts -p "test_*.py" -v`): đạt `104/104` test chạy (`107` tổng, `3` skip trên Windows: `2` ở `test_staging.BackupTests` và `1` `POSIX flock` ở `test_check_container_restarts.py`), gồm `7/7` test chạy (`8` tổng) trong [test_check_container_restarts.py](../../../.github/scripts/test_check_container_restarts.py).
- Compose overlay (`docker compose config --format json` trên `Docker Compose v5.6.0` với `docker-compose.yml` + override `cloudflared` giả lập + `docker-compose.staging-security.yml`): đạt `5/5` service (`postgres`, `ai-service`, `backend`, `frontend`, `cloudflared`) dùng `driver=json-file` và `labels=com.docker.compose.service`.
- Kết thúc dòng & Git: `check-container-restarts.sh` có `0` ký tự `\r` (LF); `git diff --check` sạch.

## Bảng theo dõi nghiệm thu (AC #1–#8)

| AC | Hạng mục | Trạng thái | Bằng chứng |
|---|---|---|---|
| AC #1 | Metric CPU, RAM (`state="used"`), Disk từ Ops Agent | Đạt | Cloud Monitoring `timeSeries`: CPU `29.8%`, RAM `state="used"` `34.73%`, Disk `/dev/sda1` `37.64%`. |
| AC #2 | 7 Alert Policies staging gắn Email channel `<ops-alert-email>` | Đạt | 7/7 `[Staging] ...` policy `Enabled` gắn channel `15908019660895904903`; đã xóa `[TEST-AC3]`. |
| AC #3 | Email cảnh báo (Firing) và hồi phục (Resolved) | Đạt | Gmail nhận đủ Alert Firing và Alert Recovered/Resolved cho cả `[TEST-AC3]` (`09:42 +07:00`) và Policy #7 `tomari_staging_app_errors` (`09:44 → 09:48 +07:00`, duration `4m03s`). |
| AC #4 | Metric Absence `> 5m` staging + Uptime Check Production trong doc | Đạt | Policy `[Staging] VM ngung gui metric (>5m)` đang bật; spec `/api/health` & `/api/health/deps` ghi trong `docs/vps_deployment.md`. |
| AC #5 | Log 5 service trên Cloud Logging + `0` dòng lộ 4 mẫu token | Đạt | `PROBE3_CLEAN` lên đúng với `labels.service: agri217-probe`; 5 dòng thử (`PROBE3_DROP_1..5`) ứng với 4 regex (`access_token=`, `eyJ[A-Za-z0-9_-]{8,}[.]`, `CF_Authorization=`, và 2 biến thể hoa/thường `Authorization: Bearer` / `authorization: bearer` cho `(?i)Authorization:[[:space:]]*Bearer`) bị loại (`0` dòng lọt); đủ `5/5` container (`postgres: 1`, `ai-service: 5`, `backend: 5`, `frontend: 5`, `cloudflared: 5`). |
| AC #6 | Kill `agrivision-frontend-1` tăng `RestartCount` & gửi email | Đạt | `RestartPolicy=always`; `sudo kill -9` trên `agrivision-frontend-1` tăng `RestartCount 0 → 1`, cron ghi `tomari-restart` lên syslog/Cloud Logging và Gmail nhận email Log alert fired `[Staging] Container restart bat thuong (syslog)` lúc `09:49 +07:00` (`02:49 UTC`). |
| AC #7 | Deploy / `--force-recreate` không nổ cảnh báo restart | Đạt | `--force-recreate frontend` tạo container mới `count=0`; sau 65s `NEW_TOMARI_RESTART_LINES = 0`. |
| AC #8 | `cloudflared` `context canceled` không kích hoạt alert trong 24h | Đạt | Từ 09:49 ngày 15/12 đến 09:49 ngày 16/12/2026 (+07:00), `tomari_staging_app_errors` loại cả 4 dòng `ERR` chứa `context canceled`. Không có cảnh báo giả do các dòng này. |

Trong 24 giờ, Cloud Logging và Cloud Monitoring cùng ghi nhận 10 lỗi được tính vào metric (4 backend, 6 `cloudflared`). [Incident duy nhất của policy #7](https://console.cloud.google.com/monitoring/alerting/incidents/0.og8d5rkfm7to?project=tomari-staging) mở lúc 13:26:17 và đóng lúc 13:30:20 ngày 15/12 (+07:00). Riêng 6 lỗi `connection refused` tới cổng 3000 lúc 13:22 đã vượt ngưỡng 5 lỗi trong 5 phút.
