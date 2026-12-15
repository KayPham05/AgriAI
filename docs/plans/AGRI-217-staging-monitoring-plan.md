# AGRI-217 · Kế hoạch triển khai Monitoring và cảnh báo (Staging)

- **Jira:** `AGRI-217` — `[Deployment] Monitoring và cảnh báo`
- **Branch:** `AGRI-217-monitoring-alerting`
- **Phạm vi:** `tomari-staging` (`tomari-staging-vm`, Ubuntu 24.04, `e2-medium`, 2 vCPU dùng chung, 3908 MiB RAM). Production (`tomari-prod-vm`, Uptime Check `tomari.id.vn`) nằm ngoài phạm vi triển khai live, chỉ ghi sẵn cấu hình vào tài liệu.
- **Nguyên tắc (`/ponytail full`):** Giải pháp nhỏ nhất đáp ứng đủ yêu cầu và 8 tiêu chí nghiệm thu, không over-engineering.

---

## 1. Mục tiêu & Giới hạn phạm vi

Thiết lập giám sát hạ tầng, log Docker (đã che/loại token) và cảnh báo tự động qua Email trên Google Cloud Monitoring + Ops Agent cho `tomari-staging-vm`.

| Làm trong AGRI-217 (Staging) | Bỏ qua / để sau (Chống over-engineering) |
|---|---|
| Cài Google Cloud Ops Agent trên `tomari-staging-vm` (metric RAM, Disk, syslog, Docker `json-file`). | Không tạo tài nguyên live cho Production (`tomari-prod-vm`, Uptime Check live); chỉ ghi sẵn spec Uptime Check vào `docs/vps_deployment.md`. |
| Sửa `docker-compose.staging-security.yml` thêm `labels: com.docker.compose.service` cho 5 container. | Không dựng Terraform / Ansible hay bộ stack Prometheus + Grafana + cAdvisor (trùng chức năng, tốn thêm RAM trên VM 3908 MiB). |
| Script cron `.github/scripts/check-container-restarts.sh` đọc `RestartCount` mỗi phút và ghi `syslog` tag `tomari-restart`. | Không chạy daemon `docker events` nền liên tục; kernel `syslog` đã bắt OOM, khi cần xem tên container thì dùng `docker inspect`. |
| 1 Notification Channel Email, 7 Alert Policies (dùng 1 Log-based Counter Metric cho 5xx / lỗi ứng dụng) và 1 Dashboard cơ bản. | Không tự động chạy `docker system prune` (phải giữ image rollback theo `previous.json` và `active.json`). |

```mermaid
flowchart LR
    subgraph VM["tomari-staging-vm (Ubuntu 24.04 · e2-medium)"]
        C["5 Container (json-file + label com.docker.compose.service)"] --> OA["Google Cloud Ops Agent"]
        SYS["syslog (kernel OOM)"] --> OA
        CRON["Cron 1 phút: check-container-restarts.sh"] -->|"logger -t tomari-restart"| SYS
    end

    OA -->|"exclude_logs 4 mẫu token (trước parse_json)<br/>modify_fields → labels.service"| CL["Cloud Logging"]
    OA -->|"CPU / RAM (state=used) / Disk / Absence"| CM["Cloud Monitoring"]
    CL -->|"Log-based Alerts (OOM, Restart)<br/>Counter Metric (tomari_staging_app_errors)"| CM
    CM -->|"7 Alert Policies + Dashboard"| EMAIL["Email Notification Channel"]
```

---

## 2. 5 Quyết định kỹ thuật đã chốt

1. **Gắn tên service bằng 1 dòng trong Compose overlay:** Trong [docker-compose.staging-security.yml](../../docker-compose.staging-security.yml), cả 5 service (`postgres`, `ai-service`, `backend`, `frontend`, `cloudflared`) đều dùng chung anchor `x-service-security`. Chỉ cần thêm `labels: com.docker.compose.service` vào `logging.options`. Trên VM, file chạy thực tế là `~/agrivision/docker-compose.security.local.yml` nên sau khi merge PR phải đồng bộ sang file này và recreate 5 container trong cửa sổ bảo trì.
2. **Loại dòng chứa token bằng `exclude_logs` (kèm Lưu ý #2):** Ops Agent `modify_fields` chỉ hỗ trợ `map_values` khớp chính xác, không thay thế chuỗi con theo regex. Dùng `exclude_logs` đặt **trước `parse_json`** để lọc trực tiếp trên `jsonPayload.message` thô trước khi rời VM với đủ 4 mẫu:
   - `access_token=`
   - `eyJ[A-Za-z0-9_-]{8,}[.]`
   - `CF_Authorization=`
   - `(?i)Authorization:[[:space:]]*Bearer` *(bổ sung theo lưu ý triển khai để chặn trường hợp header lọt vào debug log; tránh `\\.`/`\\s` trong chuỗi YAML nháy đơn của Ops Agent)*
   - **Cổng an toàn cho `cloudflared`:** Chặn thu log `cloudflared` cho tới khi kiểm chứng xong AC #5 (log thử chứa 4 mẫu giả trả `0` dòng lộ trên Cloud Logging).
3. **Phân tách cơ chế Alert theo đúng hành vi của GCP:**
   - **Metric Threshold:** CPU (`> 85%` / 5m), RAM (`state="used"` `> 85%` / 5m), Disk (`state="used"` `> 80%` / 5m).
   - **Metric Absence:** VM ngừng gửi metric (`agent.googleapis.com/memory/percent_used` lọc `state="used"` absent `> 5m`) — thay Uptime Check cho staging vì nằm sau Cloudflare Access.
   - **Log-based Alert (`≥ 1` sự kiện):** Container OOM (kernel `syslog`) và Container restart (`tomari-restart` trong `syslog`).
   - **Log-based Counter Metric + Metric Threshold Alert:** Log-based Alert gốc chỉ báo theo từng dòng khớp, không đếm ngưỡng `≥ 5` trong cửa sổ 5 phút. Dùng 1 counter metric `tomari_staging_app_errors` kết hợp Alert `ALIGN_SUM` (`5m`) `> 4` cho 5xx / lỗi ứng dụng.
4. **Kiểm tra `RestartPolicy` trước khi test AC #6 (Lưu ý #1):** Trước khi chạy `kill -9` lên PID của `agrivision-frontend-1`, bắt buộc kiểm tra `docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' agrivision-frontend-1` phải là `unless-stopped`, `always` hoặc `on-failure` (không phải `no`, nếu là `no` thì container sẽ dừng hẳn thay vì tự restart để tăng `RestartCount`).
5. **Script restart chuẩn hóa trong repo & CI:** Đặt `.github/scripts/check-container-restarts.sh` với `eol=lf` trong `.gitattributes`, kèm unit test `.github/scripts/test_check_container_restarts.py` để CI tự động chạy qua `python -m unittest discover -s .github/scripts -p 'test_*.py'`.

---

## 3. Kế hoạch triển khai 4 Giai đoạn

### Giai đoạn 1 — Thay đổi trong Git Repo (nhánh `AGRI-217-monitoring-alerting` → PR vào `main`)

| File | Thao tác | Mục đích |
|---|---|---|
| `docker-compose.staging-security.yml` | Sửa | Thêm `labels: com.docker.compose.service` trong `x-service-security.logging.options`. |
| `.github/scripts/check-container-restarts.sh` | Tạo | Script cron 1 phút so sánh `RestartCount` theo service, ghi `logger -t tomari-restart "<service> restarts=N"`. |
| `.gitattributes` | Sửa | Khai báo `/.github/scripts/check-container-restarts.sh text eol=lf`. |
| `.github/scripts/test_check_container_restarts.py` | Tạo | 8 unit test (7 ca cho script restart mock `docker`/`logger`, gồm 1 ca giữ khóa `flock` POSIX skip trên Windows + 1 ca kiểm tra Compose overlay 5 service). |
| `docs/vps_deployment.md` | Sửa | Bổ sung mục Monitoring, Alerting, cấu hình Ops Agent, script restart và spec Uptime Check Production. |
| `docs/reports/AGRI-217/README.md` | Tạo | Báo cáo ngắn ghi kết quả, số đo VM và bằng chứng AC #1–#8. |
| `docs/task-logs/AGRI-217/AGRI-217-staging-monitoring-alerting.md` | Tạo | Task log append-only theo quy tắc repo. |

**Checklist Giai đoạn 1:**
- [x] **1.1** Sửa [docker-compose.staging-security.yml](../../docker-compose.staging-security.yml) thêm `labels: com.docker.compose.service` dưới `logging.options`.
- [x] **1.2** Viết `.github/scripts/check-container-restarts.sh` theo quy tắc trạng thái tại `~/.local/state/tomari-staging/restarts/<service>` (`<container_id> <restart_count>`):
  - Mở khóa không chặn `exec 9>"$STATE_DIR/.lock"; flock -n 9 || exit 0` để tránh cron chạy chồng nhau, đồng thời bọc cả `docker ps` và `docker inspect` bằng `timeout 50` (giữ `set -euo pipefail` để thoát khác `0` khi hết giờ).
  - Chạy `timeout 50 docker ps -a -q --filter label=com.docker.compose.project=agrivision --filter label=com.docker.compose.oneoff=False` truyền qua `timeout 50 docker inspect --format '{{index .Config.Labels "com.docker.compose.service"}} {{.Id}} {{.RestartCount}}'` (lọc `oneoff=False` để tránh container chạy 1 lần của `expire-images-staging.sh` trùng `service=backend` và ghi đè state của `backend` chính).
  - Chưa có file state → lưu baseline, không ghi syslog.
  - Cùng `container_id` và `count > prev` → gọi `logger -t tomari-restart "$service restarts=$count"`, cập nhật state.
  - Đổi `container_id` (deploy/recreate) và `count == 0` → chỉ cập nhật state mới, không báo nhầm (AC #7).
  - Đổi `container_id` nhưng `count > 0` → vừa recreate đã crash sớm trong phút đầu → ghi `logger -t tomari-restart` ngay.
- [x] **1.3** Viết `.github/scripts/test_check_container_restarts.py` gồm 8 unit test (7 ca cho script restart: baseline, tăng `RestartCount`, recreate `RestartCount=0`, recreate `RestartCount>0`, container tạm biến mất, lỗi `docker` trả exit != 0, và giữ sẵn khóa `flock` POSIX thoát `0` không gọi `docker`/`logger`; cộng 1 ca kiểm tra Compose overlay 5 service).
- [x] **1.4** Khởi tạo khung `docs/reports/AGRI-217/README.md`, `docs/task-logs/AGRI-217/AGRI-217-staging-monitoring-alerting.md` và phần tài liệu dự kiến trong `docs/vps_deployment.md` (số đo live điền ở Giai đoạn 4).
- [x] **1.5** Xác minh local trước khi mở PR:
  - `python -m unittest discover -s .github/scripts -p 'test_*.py'`
  - Vì `docker-compose.staging-security.yml` không khai báo `cloudflared.image` (nằm trong `docker-compose.prod.yml` trên VM), tạo override giả lập tạm + biến môi trường giả lập để chạy `docker compose ... config --format json` và assert cả 5 service đều có `logging.options.labels == "com.docker.compose.service"`.

---

### Giai đoạn 2 — Triển khai trên VM `tomari-staging-vm` (cửa sổ bảo trì ngắn)

- [x] **2.1 Kiểm tra hiện trạng trước khi cài & chốt ngưỡng:**
  - Xác nhận máy ảo (`e2-medium`, 2 vCPU dùng chung, 3908 MiB RAM) và quyền IAM của VM Service Account có `roles/monitoring.metricWriter` và `roles/logging.logWriter`.
  - Chạy `free -m`, `df -h /` (ghi nhận chính xác tên thiết bị ổ gốc, ví dụ `/dev/sda1`), và `docker system df` (kiểm tra dung lượng image cũ; **không** prune tự động để giữ ảnh rollback).
  - Kiểm tra `RestartPolicy` của cả 5 container (đặc biệt `agrivision-frontend-1` cho AC #6):
    ```bash
    docker inspect -f '{{.Name}} -> {{.HostConfig.RestartPolicy.Name}}' \
      agrivision-postgres-1 agrivision-ai-service-1 agrivision-backend-1 agrivision-frontend-1 agrivision-cloudflared-1
    ```
- [x] **2.2 Áp dụng log label cho 5 container:**
  - Tạm dừng cron deploy 5 phút (`staging.py`), đảm bảo lock rảnh.
  - Copy `docker-compose.staging-security.yml` mới vào `~/agrivision/docker-compose.security.local.yml`.
  - Chạy `docker compose ... config --quiet`, sau đó recreate 5 container để Docker `json-file` nhận `labels: com.docker.compose.service`.
  - Kiểm tra 1 dòng log mẫu trong `/var/lib/docker/containers/*/*-json.log` có `"attrs":{"com.docker.compose.service":"..."}`, kiểm tra `/api/health` + `/api/health/deps`, rồi bật lại cron.
- [x] **2.3 Cài Google Cloud Ops Agent & đo RAM phát sinh:**
  - Cài `google-cloud-ops-agent` theo hướng dẫn chính thức của Google Cloud cho Ubuntu 24.04 (`curl -fsSO https://dl.google.com/cloudagents/add-google-cloud-ops-agent-repo.sh && sudo bash add-google-cloud-ops-agent-repo.sh --also-install`).
  - Đo `free -m` trước/sau và RSS của các tiến trình `google-cloud-ops-agent` (thực tế: `used` tăng `1523 → 1721 MiB`, `+198 MiB`; tổng RSS `297.8 MiB`, còn `2186 MiB` available).
- [x] **2.4 Cấu hình `/etc/google-cloud-ops-agent/config.yaml` (2 bước an toàn cho `cloudflared`):**

  **Bước A — Bật thu log 4 container + syslog, TẠM CHẶN `cloudflared` để kiểm chứng che/loại token:**
  ```yaml
  logging:
    receivers:
      docker_containers:
        type: files
        include_paths:
          - /var/lib/docker/containers/*/*-json.log
    processors:
      exclude_sensitive:
        type: exclude_logs
        match_any:
          - 'jsonPayload.message =~ "access_token="'
          - 'jsonPayload.message =~ "eyJ[A-Za-z0-9_-]{8,}[.]"'
          - 'jsonPayload.message =~ "CF_Authorization="'
          - 'jsonPayload.message =~ "(?i)Authorization:[[:space:]]*Bearer"'
      parse_docker_json:
        type: parse_json
        field: message
        time_key: time
        time_format: "%Y-%m-%dT%H:%M:%S.%L%Z"
      extract_service_label:
        type: modify_fields
        fields:
          labels.service:
            copy_from: jsonPayload.attrs."com.docker.compose.service"
      # Tạm loại cloudflared cho tới khi AC #5 đạt 0 dòng lộ token:
      exclude_cloudflared:
        type: exclude_logs
        match_any:
          - 'labels.service = "cloudflared"'
    service:
      pipelines:
        docker_pipeline:
          receivers: [docker_containers]
          processors: [exclude_sensitive, parse_docker_json, extract_service_label, exclude_cloudflared]
  ```
  *(Khai báo `docker_pipeline` không ghi đè `default_pipeline` mặc định của Ops Agent, nên vẫn giữ nguyên luồng thu `syslog` cho kernel OOM và `tomari-restart`.)*

  **Bước B — Kiểm chứng AC #5 rồi mới mở `cloudflared`:**
  - Ghi **4 dòng log thử riêng lẻ** (mỗi dòng chỉ chứa đúng 1 mẫu: `access_token=<gia>`, chuỗi JWT giả dạng `eyJ` + tối thiểu 8 ký tự + `.`, `CF_Authorization=<gia>`, `Authorization: Bearer <gia>`) kèm 1 dòng sạch đối chứng, để xác minh độc lập từng regex trong `exclude_sensitive`.
  - Xác nhận trên Cloud Logging: thấy dòng sạch với `labels.service`, **0 dòng** lộ token/JWT/cookie/Bearer.
  - Gỡ `exclude_cloudflared` khỏi danh sách `processors` của `docker_pipeline` (và xóa block processor tạm này), chạy `sudo systemctl restart google-cloud-ops-agent`, xác nhận đủ log 5 service trên Cloud Logging.
- [x] **2.5 Cài script theo dõi restart trên VM:**
  - Copy `.github/scripts/check-container-restarts.sh` sang `~/scripts/check-container-restarts.sh` (`chmod 700`). Script sử dụng khóa `flock -n` trên `$STATE_DIR/.lock` và `timeout 50` cho `docker ps`/`docker inspect`; bản cập nhật sau review PR #134 đã được cài và kiểm chứng trực tiếp trên `tomari-staging-vm` lúc `2026-12-15 10:10 +07:00`.
  - Chạy tay 1 lần để tạo file baseline, sau đó thêm cron `* * * * * PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin "$HOME/scripts/check-container-restarts.sh"`.

---

### Giai đoạn 3 — Cấu hình Google Cloud Monitoring (`tomari-staging`)

- [x] **3.1 Notification Channel:** Tạo 1 Email Notification Channel trên GCP cho nhóm vận hành và gửi test xác nhận nhận được email.
- [x] **3.2 Tạo Log-based Counter Metric `tomari_staging_app_errors` (cho lỗi 5xx / ứng dụng):**
  - Filter trên Cloud Logging (dùng `jsonPayload.log` sau `parse_docker_json`, thu gom cả 3 nguồn vì VM không có GCP Load Balancer và backend đặt `Microsoft.AspNetCore.Hosting: Warning`):
    ```text
    resource.type="gce_instance" AND logName="projects/tomari-staging/logs/docker_containers" AND (
      (labels.service="cloudflared" AND jsonPayload.log=~"\bERR\b" AND NOT jsonPayload.log:"context canceled")
      OR (labels.service="backend" AND (jsonPayload.log=~"(^|\n)(fail|crit):" OR jsonPayload.log:"An unhandled exception occurred"))
      OR (labels.service="ai-service" AND jsonPayload.log=~"\" 500\b")
    )
    ```
    *(Đã kiểm chứng khớp thực tế trên Cloud Logging khi recreate `cloudflared` lúc `02:40:39 UTC`.)*

- [x] **3.3 Tạo 7 Alerting Policies (gắn Email Notification Channel):**

| # | Alert Policy | Loại / Metric hoặc Filter | Điều kiện & Cửa sổ | Ghi chú vận hành |
|---|---|---|---|---|
| 1 | **CPU VM cao** | Metric `compute.googleapis.com/instance/cpu/utilization` | `> 0.85` liên tục `5 phút` | `e2-medium` CPU chia sẻ; snooze khi chạy perf test. |
| 2 | **RAM VM cao** | Metric `agent.googleapis.com/memory/percent_used` (`metric.label.state="used"`) | `> 85%` liên tục `5 phút` | Không tính `cached`/`buffered`. OOM của `ai-service` (1536m) do alert #5 bắt. |
| 3 | **Ổ đĩa sắp đầy** | Metric `agent.googleapis.com/disk/percent_used` (`state="used"`, `device="/dev/sda1"`) | `> 80%` liên tục `5 phút` | Loại trừ snap `/dev/loop*`; chốt từ `df -h /` (đã dọn từ `84%` xuống `37%`). |
| 4 | **VM ngừng gửi metric** | Metric Absence trên `agent.googleapis.com/memory/percent_used` (`state="used"`) | Mất dữ liệu `> 5 phút` | Thay Uptime Check cho staging; snooze khi chủ động stop VM. |
| 5 | **Container OOM** | Log-based Alert trên `syslog` | `≥ 1` dòng khớp `"Memory cgroup out of memory" OR "oom-kill" OR "Out of memory: Killed process"` | Khi nổ alert, chạy `docker inspect` / `dmesg` để xem container nào bị kill. |
| 6 | **Container restart bất thường** | Log-based Alert trên `syslog` | `≥ 1` dòng khớp `tomari-restart` | Không nổ khi deploy hay `docker compose --force-recreate`. |
| 7 | **Lỗi 5xx / ứng dụng** | Counter Metric `logging.googleapis.com/user/tomari_staging_app_errors` | `ALIGN_SUM` (`5 phút`) `> 4` (`≥ 5` lỗi / 5m) | Không bị kích hoạt bởi `context canceled` (SignalR long polling). |

- [x] **3.4 Tạo Dashboard cơ bản (`Tomari Staging Overview`):** 6 biểu đồ gọn cho CPU %, RAM % (`state="used"`), Disk % (`state="used"`, `/dev/sda1`), Network Bytes Sent/Received, App Errors (`tomari_staging_app_errors`) và Ops Agent Uptime.
- [x] **3.5 Tài liệu Production Uptime Check (chỉ ghi doc, chưa tạo trên GCP):** Ghi sẵn thông số cấu hình cho `tomari-prod-vm` vào `docs/vps_deployment.md`: HTTPS `GET https://tomari.id.vn/api/health` (DB) và `GET https://tomari.id.vn/api/health/deps` (gồm AI service), cảnh báo khi lỗi liên tiếp (HTTP ≠ 200).

---

### Giai đoạn 4 — Kiểm thử nghiệm thu (AC #1–#8) & Hoàn thiện tài liệu

| AC | Kịch bản kiểm chứng | Kết quả đạt yêu cầu |
|---|---|---|
| **AC #1** | Kiểm tra Metrics Explorer & Dashboard `Tomari Staging Overview`. | Hiển thị đủ CPU, RAM (`state="used"`), Disk của `tomari-staging-vm`. |
| **AC #2** | Kiểm tra danh sách Alerting Policies trên GCP. | Đủ 7 policy staging đang `Enabled` và gắn đúng Email channel. |
| **AC #3** | Test notification + giả lập 1 cảnh báo vượt ngưỡng rồi khôi phục. | Nhận đủ cả email **Alert Firing** và email **Resolved**. |
| **AC #4** | Kiểm tra Policy #4 (Metric Absence `> 5m`) và mục Uptime Check Production trong doc. | Policy staging bật; cấu hình `/api/health` & `/api/health/deps` đã ghi trong `docs/vps_deployment.md`. |
| **AC #5** | Ghi **4 dòng log thử riêng lẻ** (mỗi dòng 1 mẫu: `access_token=`, JWT giả `eyJ...`, `CF_Authorization=`, `Authorization: Bearer`) + 1 dòng sạch đối chứng. | Cloud Logging có đủ log 5 service với `labels.service`; chỉ hiện dòng sạch, **0 dòng** lộ 4 mẫu nhạy cảm. |
| **AC #6** | Kiểm tra `RestartPolicy` ≠ `no` trước, rồi chạy `sudo kill -9 $(docker inspect -f '{{.State.Pid}}' agrivision-frontend-1)`. | `RestartCount` tăng, `syslog` có `tomari-restart frontend restarts=...`, nhận email alert. *(Không dùng `docker restart`/`docker kill`/`docker exec kill 1`; không kill `postgres` hay `ai-service`.)* |
| **AC #7** | Chạy `docker compose ... up -d --force-recreate --no-deps frontend` (hoặc deploy thực tế). | Container mới có `RestartCount=0`, không ghi `tomari-restart`, không nổ alert. |
| **AC #8** | Theo dõi vận hành bình thường 24 giờ sau triển khai. | Policy #7 không bị kích hoạt bởi `context canceled` của `cloudflared`. |

- [x] **4.1** Cập nhật số đo thực tế (RAM Ops Agent, `df -h /`, `docker system df`), cấu hình `config.yaml`, script restart, bảng ngưỡng, danh sách email (dùng placeholder `<ops-alert-email>`) và runbook xử lý sự cố vào `docs/vps_deployment.md`.
- [x] **4.2** Cập nhật bằng chứng kiểm thử vào `docs/reports/AGRI-217/README.md` và `docs/task-logs/AGRI-217/AGRI-217-staging-monitoring-alerting.md` (AC #3 và AC #6 đã xác nhận email Gmail; chỉ còn theo dõi 24h cho AC #8).

---

## 4. Trạng thái hoàn tất & Ghi chú bàn giao

- **Đã xác nhận:** 7/8 tiêu chí nghiệm thu (`AC #1`–`AC #7`) đạt trên `tomari-staging-vm` và GCP; tài liệu Git dùng placeholder `<ops-alert-email>`.
- **Còn theo dõi:** `AC #8` (`cloudflared` `context canceled` không kích hoạt alert trong 24 giờ vận hành bình thường, tính từ `2026-12-15 09:49 +07:00`).
- **Lưu ý vận hành:** Giữ nguyên 8 image trên VM (`active.json`, `previous.json`, `postgres`, `cloudflared`), không chạy `docker system prune -a` tự động.
