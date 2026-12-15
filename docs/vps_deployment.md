# Triển khai AgriVision AI trên Google Cloud VM (`tomari.id.vn`)

> Cập nhật: 2026-12-15.
> **Trạng thái:** [Staging](notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging) dùng Cloudflare Access và tunnel tới `http://frontend:3000`. Đã bật publish và cron 5 phút. VM đã tự động triển khai `39236ddd`. Production chưa triển khai ứng dụng.
> Hướng dẫn vận hành chi tiết (lệnh `gcloud`, cấu hình Cloudflare/Access/IAP, xử lý sự cố): [Hướng dẫn triển khai `tomari.id.vn`](notes/tomari_deployment_guide.md).
> Lịch sử thiết kế R2 và bảo mật: [báo cáo AGRI-129](reports/AGRI-129/README.md).

## 1. Kiến trúc và luồng service

VM kết nối ra Cloudflare qua `cloudflared`. Các dịch vụ chỉ giao tiếp trên mạng nội bộ của Docker.

[Sơ đồ kiến trúc staging](system_design_diagrams.md) mô tả cả luồng phát hành và backup. VM dùng Docker credential helper `gcloud` để kéo ba image từ Artifact Registry. Khi đã chạy, ứng dụng phục vụ truy vấn qua các kết nối bên dưới.

```mermaid
flowchart TB
    browser["Trình duyệt"] -->|HTTPS| edge["Cloudflare Free · DNS / SSL / WAF / Redirect www<br/>+ Cloudflare Access (chỉ staging)"]
    edge -->|"Cloudflare Tunnel<br/>(VM chủ động kết nối ra)"| cld

    subgraph vm["Google Cloud VM · Ubuntu 24.04 · Docker Compose"]
        cld["cloudflared"] -->|HTTP nội bộ| web["Next.js · frontend:3000"]
        web -->|"/api/* · rewrite"| api["ASP.NET Core · backend:8080"]
        api -->|SQL| db[("PostgreSQL 16 · postgres:5432")]
        api -->|"POST /predict"| ai["FastAPI · ai-service:8000"]
        models["Checkpoint DINOv2-Base KD · chỉ đọc"] -.-> ai
    end

    api -->|"S3 API · upload / read / delete"| r2[("Cloudflare R2 · private")]
```

- **Web/API cùng origin:** `cloudflared` chuyển request tới `frontend:3000`; Next.js rewrite `/api/*` tới `backend:8080`. Mọi cổng trong sơ đồ chỉ nằm trong mạng Docker nội bộ, không publish ra Internet.
- **Dự đoán:** API gọi AI chạy mô hình mặc định **DINOv2-Base KD** (`AGRIVISION_MODEL_VERSION=dinov2-base-kd`, hỗ trợ rollback sang ensemble GSMOCNN v8 qua `AGRIVISION_MODEL_VERSION=gsmocnn-v8`) chỉ cho 10 lớp lá cà chua (ảnh ngoài phạm vi trả `422 UNSUPPORTED_SPECIES`). Guest không lưu ảnh/history lâu dài (ảnh lưu tạm trong bộ nhớ 1 giờ); user đăng nhập lưu ảnh trên R2 (hết hạn 30 ngày) và metadata/snapshot trong PostgreSQL.
- **Xem ảnh:** Trình duyệt gọi API bằng JWT; API kiểm tra quyền sở hữu/hết hạn rồi đọc R2, trả bytes với `Cache-Control: private, no-store`. Trình duyệt không gọi R2 trực tiếp.

## 2. Hạ tầng và cấu hình đang dùng

| Hạng mục | Production | Staging |
|---|---|---|
| Domain | `https://tomari.id.vn` (cần xác minh redirect `www` về root) | `https://staging.tomari.id.vn` |
| Truy cập | Công khai | Chỉ thành viên nhóm qua **Cloudflare Access** (OTP email, policy `team-members`) |
| GCP Project / VM | `tomari-prod` / `tomari-prod-vm` | `tomari-staging` / `tomari-staging-vm` |
| Cấu hình VM | `e2-standard-2` (2 vCPU, 8 GB RAM), 40 GB `pd-balanced`, swap 4 GB | `e2-medium` (2 vCPU dùng chung, 4 GB RAM), 40 GB `pd-balanced`, swap 4 GB |
| Region / OS | `asia-southeast1-a` (Singapore), Ubuntu 24.04 LTS | `asia-southeast1-a` (Singapore), Ubuntu 24.04 LTS |
| Cloudflare Tunnel | `tomari-prod` | `tomari-staging` |
| SSH / Firewall | Không mở port 80/443; SSH chỉ qua **Google IAP** (`35.235.240.0/20`) + OS Login | Không mở port 80/443; SSH chỉ qua **Google IAP** (`35.235.240.0/20`) + OS Login |
| Backup VM | Snapshot schedule `daily-backup` (02:00 giờ VN, giữ 7 ngày) | Snapshot schedule `daily-backup` (02:00 giờ VN, giữ 7 ngày) |
| Ngân sách cảnh báo | 2.000.000 đ/tháng | 1.000.000 đ/tháng |

- **Đăng ký domain:** `tomari.id.vn` tại Mắt Bão (hết hạn **11/12/2028**), đã chuyển nameserver sang Cloudflare (gói Free, Universal SSL).
- **Docker Compose production:** Không dùng nguyên `docker-compose.yml` local vì còn publish port và bật Swagger. Dùng `docker-compose.prod.yml` cùng `docker-compose.yml` (`ports: !reset []`, thêm `cloudflared`, tắt Swagger, đặt `Cors__AllowedOrigins`). Xem mẫu cấu hình trong [hướng dẫn khởi tạo VM](notes/tomari_deployment_guide.md#khởi-tạo-môi-trường-mới).
- **Thư mục triển khai trên VM:** `~/agrivision`.
- **Backend:** `ASPNETCORE_ENVIRONMENT=Production`, `Swagger__Enabled=false`, `Cors__AllowedOrigins=https://tomari.id.vn` (hoặc `https://staging.tomari.id.vn` cho staging), DB host `postgres`, `AiService__BaseUrl=http://ai-service:8000`.
- **Frontend:** Build với `API_PROXY_TARGET=http://backend:8080`; thay đổi env lúc runtime không đổi rewrite đã build vào bản standalone.
- **Secret:** Lưu trong `~/agrivision/.env` ngoài Git/image/log, quyền `chmod 600` (gồm `POSTGRES_PASSWORD`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `R2_*`, cấu hình SMTP mail và `CLOUDFLARE_TUNNEL_TOKEN`).
- **R2:** Tắt public access (`r2.dev`/custom domain), credential chỉ cấp cho backend và giới hạn đúng bucket. Không fallback local. Xem [hướng dẫn R2](reports/AGRI-129/r2_storage.md).
- **Model mặc định DINOv2-Base KD:** Gồm `dinov2_base_kd.pth` và `dinov2_base_kd_summary.json` trong `ai/models/checkpoints/dino_base_kd/`, tải bằng `.github/scripts/download_dinov2_base_kd.sh` (khóa revision + kiểm SHA-256, [báo cáo AGRI-222](reports/AGRI-222/README.md)) hoặc copy lên VM qua `gcloud compute scp`; không cần dataset trên VM.
- **Rollback về GSMOCNN v8 (tùy chọn):** Đặt `AGRIVISION_MODEL_VERSION=gsmocnn-v8` và chuẩn bị `gsmo.pth`, `pmjdm_inspired.pth`, `ensemble.json` trong `ai/models/checkpoints/gsmocnn-v8/` bằng `.github/scripts/download_gsmocnn_v8.sh` ([plan v8](plans/AGRI-200-gsmocnn-v8-plan.md)).
- **Volume và vận hành:** Giữ volume `postgres_data` qua các release. **Không dùng `docker compose down -v`**. Đã tạo kho Artifact Registry `tomari` tại Singapore. Đã xác minh ba digest trên VM staging 4 GB. Giữ các tag local cho diễn tập rollback.

## 3. Vận hành

| Công việc | Hướng dẫn |
|---|---|
| Kiểm tra VM, tunnel và container | [Lệnh vận hành](notes/tomari_deployment_guide.md#kiểm-tra-staging) |
| Cập nhật staging | [Phát hành image và rollback](plans/ci_cd_plan.md#cd-staging). Giữ checkout làm mốc so sánh. Với migration một chiều, dùng `update --no-rollback` sau khi xử lý schema trong cửa sổ bảo trì. |
| Khởi tạo môi trường mới | [Cấu hình Compose, checkpoint và catalog](notes/tomari_deployment_guide.md#khởi-tạo-môi-trường-mới) |
| Sao lưu và phục hồi | [Kiểm tra bản mã R2 trên DB cô lập](plans/ci_cd_plan.md#diễn-tập-khôi-phục-từ-r2-qua-iap). Snapshot VM và dump DB không khôi phục được ảnh đã xóa khỏi R2. |
| Dọn ảnh hết hạn | Lệnh `--expire-images` chạy riêng. Chưa xác nhận lịch tự động. Xem [quy trình R2](reports/AGRI-129/r2_storage.md). |

### Trước khi mở lưu lượng

- **Cloudflare.** Kiểm tra Always Use HTTPS, TLS tối thiểu 1.2, Bot Fight Mode, redirect `www` và bypass cache `/api/*` theo từng hostname. Staging dùng policy `team-members`. Thử cả email được cấp quyền và email ngoài nhóm trong phiên riêng tư.
- **Đăng nhập.** Khai báo đúng Authorized JavaScript origins trên Google OAuth. Đối chiếu Client ID khi build frontend với backend và CORS của từng môi trường.
- **Bảo mật.** Theo [kết quả kiểm tra bảo mật](notes/tomari_staging_deployment.md#15-kiểm-tra-bảo-mật-backend), kiểm tra hạn mức bằng hai IP độc lập, xác minh chuỗi proxy tin cậy và xử lý JWT trong log SignalR. Che token khi chia sẻ bằng chứng.
- **Tài nguyên.** Kiểm tra swap, dung lượng đĩa, `unattended-upgrades` và cảnh báo Tunnel Down. Đo RAM và thời gian dự đoán sau khi làm nóng model CPU trước khi tăng số worker. Ghi riêng độ trễ lúc tải model lần đầu.

### Cài ứng dụng lần đầu trên VM mới

Dùng [mẫu override và lệnh chi tiết](notes/tomari_deployment_guide.md#khởi-tạo-môi-trường-mới) cho máy mới. Với staging đã chạy, xem [cập nhật và rollback](plans/ci_cd_plan.md#cập-nhật-và-rollback).

```mermaid
flowchart TD
    A[Kiểm tra commit và checkpoint] --> B[Xác thực Compose và .env]
    B --> C[Chuẩn bị image và chờ PostgreSQL]
    C --> D[Backup và xác minh dump]
    D --> E[Migration riêng]
    E --> F{Dry-run catalog}
    F -- Có lỗi hoặc chờ duyệt --> X[Dừng để đối chiếu]
    F -- Thay đổi đã duyệt --> G[Backup sau migration rồi import]
    G --> F
    F -- Đã khớp --> H[AI → backend → frontend]
    H --> I{Health và dự đoán đạt?}
    I -- Có --> J[Bật connector và kiểm tra qua domain]
    I -- Không --> X
```

1. Dùng deploy key chỉ đọc, kiểm tra commit, hash checkpoint và quyền của `.env`. Chạy `docker compose -f docker-compose.yml -f docker-compose.prod.yml config -q` để kiểm tra mà không in cấu hình chứa secret.
2. Sau khi backup đạt, chạy `--migrate` một lần. Kiểm tra catalog cà chua bằng `--import-catalog-content` với `--dry-run`. Ghi dữ liệu sau khi duyệt và chạy thử lại để xác nhận không còn thay đổi.
3. Kiểm tra `GET /api/health` và `GET /api/health/deps` từ mạng Docker, sau đó kiểm tra qua Next.js. Chỉ chuyển tunnel khi ứng dụng đã sẵn sàng. Xác minh trên Cloudflare chỉ có connector dự kiến.
4. Ghi SHA, thời gian, kết quả health, thử đăng nhập và dự đoán vào nhật ký. Đối chiếu riêng truy cập qua Access và xác thực của ứng dụng.

### Sao lưu, phục hồi và dọn ảnh

| Dữ liệu | Cách bảo vệ | Điểm cần kiểm tra |
|---|---|---|
| Đĩa VM | Snapshot `daily-backup` lúc 02:00 giờ Việt Nam, giữ 7 ngày | Xác nhận snapshot gần nhất thành công và đúng đĩa. |
| PostgreSQL | Dump mã hóa bằng age và lưu riêng trên R2 | Đối chiếu biên nhận, checksum, khóa giải mã và kết quả restore thử. |
| Ảnh chẩn đoán | Bucket R2 riêng tư | Đối chiếu object với metadata, kiểm tra quyền truy cập và hạn 30 ngày. |

Tách bản `daily` khỏi `pre-deploy`, `pre-migration` và `manual`. Trước khi bật lịch, khôi phục thử vào PostgreSQL cô lập rồi kiểm tra lịch sử migration, catalog và dữ liệu mẫu. Lưu khóa giải mã tách khỏi VM.

Khi phát hành lỗi, giữ trạng thái `paused` trong lúc đối chiếu image và schema. Nếu migration một chiều khiến bản cũ không tương thích, dừng ghi và chuẩn bị khôi phục DB cùng phiên bản ứng dụng tương ứng. Giữ volume cũ đến khi nghiệm thu.

Chạy `--expire-images` theo lịch riêng sau khi xác minh cấu hình bucket. Kiểm tra lịch sử chẩn đoán vẫn còn sau khi object hết hạn. Trạng thái lịch thực tế cần đối chiếu trên từng VM.

### Giám sát và cảnh báo (Google Cloud Monitoring)

> **Phạm vi hiện tại (AGRI-217):** Triển khai cho `tomari-staging` (`tomari-staging-vm`, Ubuntu 24.04) — xem [báo cáo AGRI-217](reports/AGRI-217/README.md). Production (`tomari-prod-vm` và Uptime Check `tomari.id.vn`) chỉ ghi sẵn cấu hình bên dưới để áp dụng khi dựng hạ tầng Production.

- **Kênh nhận cảnh báo (Notification Channel):** Email `<ops-alert-email>` trên Google Cloud Monitoring.
- **Thu thập log & metric (Ops Agent):**
  - Dùng `google-cloud-ops-agent` thu metric CPU, RAM (`state="used"`), Disk (`state="used"`), `syslog` mặc định và Docker `json-file` (`/var/lib/docker/containers/*/*-json.log`).
  - [docker-compose.staging-security.yml](../docker-compose.staging-security.yml) gắn `labels: com.docker.compose.service` cho cả 5 container để Ops Agent sao chép từ `jsonPayload.attrs."com.docker.compose.service"` sang `labels.service`.
  - **Loại bỏ dòng chứa token trước khi gửi khỏi VM (`exclude_logs` đặt trước `parse_json`):** chặn `access_token=`, `eyJ[A-Za-z0-9_-]{8,}[.]`, `CF_Authorization=` và `(?i)Authorization:[[:space:]]*Bearer` (tránh dùng `\\.`/`\\s` trong chuỗi YAML nháy đơn của Ops Agent). Chỉ gỡ processor tạm chặn `cloudflared` sau khi kiểm chứng các dòng log thử không lộ mẫu nào trên Cloud Logging.
- **Theo dõi container restart:** Script [check-container-restarts.sh](../.github/scripts/check-container-restarts.sh) cài tại `~/scripts/check-container-restarts.sh` (cron `* * * * *`), lưu `<container_id> <restart_count>` theo từng service tại `~/.local/state/tomari-staging/restarts/` và chỉ ghi `logger -t tomari-restart "<service> restarts=N"` khi container hiện tại tăng `RestartCount` (hoặc container mới vừa recreate đã có `RestartCount > 0`), tránh báo nhầm khi deploy hoặc `--force-recreate`.

| # | Alert Policy (Staging) | Nguồn / Filter | Ngưỡng & Cửa sổ | Ghi chú vận hành |
|---|---|---|---|---|
| 1 | CPU VM cao | `compute.googleapis.com/instance/cpu/utilization` | `> 0.85` trong `5 phút` | `e2-medium` dùng CPU chia sẻ; snooze khi chạy performance test. |
| 2 | RAM VM cao | `agent.googleapis.com/memory/percent_used` (`state="used"`) | `> 85%` trong `5 phút` | Không tính `cached`/`buffered`. OOM của `ai-service` (1536m) do alert #5 bắt. |
| 3 | Ổ đĩa sắp đầy | `agent.googleapis.com/disk/percent_used` (`state="used"`, `device="/dev/sda1"`) | `> 80%` trong `5 phút` | Loại trừ snap `/dev/loop*`; không tự động `docker system prune` để giữ ảnh rollback. |
| 4 | VM ngừng gửi metric | Metric Absence trên `agent.googleapis.com/memory/percent_used` (`state="used"`) | Mất dữ liệu `> 5 phút` | Thay Uptime Check cho staging (sau Cloudflare Access); snooze khi chủ động stop VM. |
| 5 | Container OOM | Log-based Alert trên `syslog` | `≥ 1` dòng `"Memory cgroup out of memory" OR "oom-kill" OR "Out of memory: Killed process"` | Khi nổ alert, chạy `docker inspect` / `dmesg` xác định container bị kill. |
| 6 | Container restart | Log-based Alert trên `syslog` | `≥ 1` dòng khớp `tomari-restart` | Chỉ kích hoạt khi restart bất thường ngoài cửa sổ recreate/deploy. |
| 7 | Lỗi 5xx / ứng dụng | Counter Metric `tomari_staging_app_errors` (`jsonPayload.log`: `cloudflared` `ERR` trừ `context canceled`; `backend` `fail:`/`crit:`/`An unhandled exception occurred`; `ai-service` `" 500`) | `ALIGN_SUM` (`5 phút`) `> 4` (`≥ 5` lỗi) | Gom 3 nguồn do VM không có GCP Load Balancer và backend đặt `Hosting: Warning`. |

- **Cấu hình Uptime Check Production (chưa bật trên GCP):** HTTPS `GET https://tomari.id.vn/api/health` (DB) và `GET https://tomari.id.vn/api/health/deps` (gồm AI service), cảnh báo về `<ops-alert-email>` khi lỗi liên tiếp (HTTP ≠ 200).
- **Thông số đo thực tế trên `tomari-staging-vm` (2026-12-15):**
  - VM `e2-medium` (3908 MiB RAM); Service Account VM cấp tối thiểu `roles/logging.logWriter` và `roles/monitoring.metricWriter`.
  - RAM Ops Agent: `used` tăng `1523 → 1721 MiB` (`+198 MiB`, còn `2186 MiB` available; tổng RSS 3 tiến trình `297.8 MiB`: `otelopscol 256.3`, `google_cloud_op 23.3`, `fluent-bit 18.1`; metric `state="used"` `34.73%`).
  - Ổ đĩa `/` (`/dev/sda1`): trước dọn `84%` (`32G/38G`, 28 images `20.42 GB` + build cache `5.95 GB`) → sau khi xóa 20 image cũ và build cache (giữ 8 image gồm `active.json`, `previous.json`, `postgres`, `cloudflared`): `37%` (`14G/38G`, `24G` trống; metric `/dev/sda1` `37.64%`).
  - GCP Monitoring (`tomari-staging`): 7/7 Alert Policies `Enabled` gắn kênh `<ops-alert-email>`, Counter Metric `tomari_staging_app_errors` và Dashboard `Tomari Staging Overview` (6 biểu đồ: CPU, RAM `state="used"`, Disk `/dev/sda1`, Network, App/5xx Errors, Ops Agent Uptime).
- **Xử lý sự cố cơ bản:** CPU/RAM cao → kiểm tra `docker stats` và tải inference AI; Disk cao → kiểm tra log/image cũ (giữ tag trong `active.json`/`previous.json`); OOM/Restart → chạy `docker ps -a`, `docker inspect <c>` (`State.OOMKilled`, `RestartCount`) và `docker compose ... logs --tail=100 <service>`; 5xx → lọc `labels.service` trên Cloud Logging; VM ngừng gửi metric → kiểm tra VM status trên GCP và `systemctl status google-cloud-ops-agent`.

## 4. Checklist nghiệm thu

- [x] [CI và Testcase](notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging) đạt trên `main` tại `cde40a2b`. Đã kiểm tra website và API qua domain staging.
- [ ] Đối chiếu [nhật ký kiểm tra bảo mật](notes/tomari_staging_deployment.md#15-kiểm-tra-bảo-mật-backend), đặc biệt JWT trong log SignalR và hạn mức từ hai IP độc lập.
- [ ] Đã backup và chạy `--migrate` thành công (gồm `TomatoOnlyCatalog` và `CatalogReferenceImages`); catalog đủ 10 lớp cà chua + ảnh tham chiếu.
- [ ] Tunnel `tomari-staging` / `tomari-prod` ở trạng thái **Healthy**, route trỏ `http://frontend:3000`.
- [ ] Staging (`https://staging.tomari.id.vn`): Cloudflare Access yêu cầu OTP, cho phép email trong `team-members` và chặn email ngoài danh sách.
- [ ] Production (`https://tomari.id.vn`): `www` redirect `301` về root, HTTPS/TLS ≥ 1.2 hoạt động, `/api/*` không bị cache, Swagger tắt.
- [ ] Đăng nhập email & Google OAuth, chẩn đoán ảnh cà chua thật (200) và ảnh ngoài phạm vi (422), lưu/xem ảnh R2 và phân quyền chủ sở hữu đạt.
- [ ] Kiểm tra RAM/swap (`free -h`, `docker stats`) và độ trễ inference trên VM ổn định, không OOM. Xác minh swap và cập nhật bảo mật trên từng VM.
- [x] Restore bản dump R2 trên PostgreSQL 16 cô lập tại Windows, kiểm tra lịch sử migration và số lượng bản ghi.
- [x] Đã diễn tập rollback hai chiều, trở về đúng SHA registry và kiểm tra website.
- [x] Diễn tập restore qua IAP đạt 12/12 kiểm tra.
- [x] Xác minh trạng thái staging, lưu bằng chứng và gỡ pause.
- [x] Website đạt sau khi VM tự triển khai `39236ddd`.
- [ ] Kiểm tra riêng backup định kỳ và dọn ảnh hết hạn.

Tài liệu liên quan: [Hướng dẫn triển khai `tomari.id.vn`](notes/tomari_deployment_guide.md), [Docker local](notes/docker_run_guide.md), [yêu cầu sản phẩm](system_requirements.md), [báo cáo R2](reports/AGRI-129/README.md).
