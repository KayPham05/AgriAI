# Docker và kiểm tra CI

[Chạy Docker local](docker_run_guide.md) · [Lệnh kiểm thử](../../TESTING.md) · [Phát hành lên staging](../plans/ci_cd_plan.md#cd-staging)

## Dịch vụ trong Compose

[Compose gốc](../../docker-compose.yml) chạy bốn dịch vụ. [Compose CI](../../docker-compose.ci.yml) bổ sung migration. Trên staging, file override của VM bổ sung `cloudflared` và bỏ các cổng publish.

| Dịch vụ | Cách kiểm tra |
|---|---|
| [Frontend](../../frontend/Dockerfile) | Next.js standalone chuyển `/api/*` đến `http://backend:8080`. |
| [Backend](../../backend/Dockerfile) | `/api/health` kiểm tra DB. `/api/health/deps` trả 503 khi AI không sẵn sàng. |
| [AI](../../ai/Dockerfile) | FastAPI chạy PyTorch CPU. Checkpoint DINOv2-Base KD được mount chỉ đọc. |
| PostgreSQL 16 | Volume `postgres_data` giữ dữ liệu. Chạy `--migrate` riêng trước khi mở HTTP. |

Ảnh của tài khoản đăng nhập nằm trong bucket R2 riêng tư. Ảnh khách được giữ trong bộ nhớ tối đa một giờ.

## Sơ đồ Docker local và CI

```mermaid
flowchart LR
    U[Trình duyệt] -->|localhost:3000| F[Next.js]
    F -->|/api/*| B[ASP.NET Core · 8080]
    B -->|SQL| P[(PostgreSQL · 5432)]
    P --> V[(postgres_data)]
    B -->|POST /predict| A[FastAPI · 8000]
    M[Checkpoint chỉ đọc] -.-> A
    B -->|Ảnh tài khoản| R[(R2 private)]
    B -->|Ảnh khách| G[Bộ nhớ · 1 giờ]
```

Frontend build bản standalone với `API_PROXY_TARGET=http://backend:8080`. Trong mạng Compose, dùng tên service để kết nối. `localhost` trong container chỉ trỏ về chính container đó. Đổi đích rewrite cần build lại frontend.

Backend chạy trên image runtime .NET. PostgreSQL giữ metadata và lịch sử chẩn đoán. Backend kiểm tra quyền sở hữu trước khi đọc ảnh từ R2. Sau 30 ngày, chạy riêng `--expire-images` để dọn object hết hạn và giữ lịch sử. Xem [vòng đời ảnh](../reports/AGRI-129/r2_storage.md).

### Khởi động và migration

```mermaid
flowchart TD
    P[PostgreSQL healthy] --> L[Local · kiểm tra backup rồi chạy --migrate]
    P --> C[CI · job migrations trên DB mới]
    L --> M{Migration thành công?}
    C --> M
    M -- Không --> X[Dừng và kiểm tra schema]
    M -- Có --> B[Khởi động backend]
    A[AI healthy với checkpoint] --> B
    B --> H{Backend healthy?}
    H -- Có --> F[Khởi động frontend]
    H -- Không --> D[Xem log và kết nối DB]
```

**Local.** Chuẩn bị `.env` và checkpoint theo [hướng dẫn Docker](docker_run_guide.md). Kiểm tra cấu hình trước, sau đó khởi động PostgreSQL.

```bash
docker compose config --quiet &&
  docker compose up -d --wait postgres
```

Với dữ liệu có sẵn, [sao lưu và kiểm tra bản dump](../docker_database_guide.md) trước khi tiếp tục. API từ chối khởi động khi schema còn migration chưa áp dụng.

```bash
docker compose build backend &&
  docker compose run --rm --no-deps backend --migrate &&
  docker compose up -d --build --wait &&
  docker compose ps
```

**CI.** Compose bổ sung service `migrations` chạy một lần sau khi PostgreSQL healthy. Backend đợi `service_completed_successfully`. Workflow dọn volume của môi trường CI tạm sau lượt chạy. Trên máy có dữ liệu cần giữ, dùng `docker compose stop` để dừng dịch vụ.

## Pipeline GitHub Actions

[CI](../../.github/workflows/ci.yml) chạy cho PR, push lên `main` và lượt chạy thủ công. `ci-gate` yêu cầu các job sau thành công.

| Job | Nội dung |
|---|---|
| `commitlint`, `secret-scan` | Kiểm tra commit và quét bí mật trong lịch sử Git. |
| `compose-smoke` | [Tải checkpoint và đối chiếu SHA-256](../../.github/scripts/download_dinov2_base_kd.sh), chạy inference thật và kiểm tra proxy Next.js. |
| `ai-checkpoint-tests` | Kiểm tra mô hình với checkpoint thật. |
| `backend-tests`, `frontend`, `python-tests` | Ngưỡng branch coverage lần lượt là 70%, 65% và 40%. Mục tiêu mỗi thành phần là 80%. |

[Testcase workflow](../../.github/workflows/testcase-workflow.yml) có `testcase-gate` riêng. [Workflow staging](../../.github/workflows/staging.yml) kiểm tra kết quả cùng SHA trên `main` trước khi phát hành. Lỗi riêng của `sheets-sync` không chặn bước này.

## Sơ đồ pipeline GitHub Actions

```mermaid
flowchart TB
    E[PR · push main · chạy thủ công] --> C[commitlint]
    E --> S[secret-scan]
    E --> D[compose-smoke]
    E --> A[ai-checkpoint-tests]
    E --> B[backend-tests]
    E --> F[frontend]
    E --> P[python-tests]
    C & S & D & A & B & F & P --> G{ci-gate}
    G -- Đạt --> R[Kiểm tra điều kiện phát hành cho main]
    G -- Lỗi --> X[Đọc log job lỗi]
    T[testcase-gate cùng SHA] --> R
    R -->|Đủ điều kiện| BLD[Build và kiểm tra lại SHA]
    BLD --> AUTH[OIDC qua Google WIF]
    AUTH --> GAR[(Artifact Registry · tomari)]
    Cron[Cron mỗi 5 phút] --> Update[staging.py update]
    GAR -->|VM pull theo SHA| Update
    Update -->|Backup rồi triển khai| VM[Docker Compose staging]
```

[Kiến trúc phát hành staging](tomari_deployment_guide.md#35-phát-hành-và-triển-khai-image) dùng hai bước độc lập. GitHub Actions đẩy backend → ai-service → frontend. VM chạy `staging.py update` để kéo image, kiểm tra backup và thay AI → backend → frontend. Khi rollback, thứ tự thay container đảo ngược.

### Phạm vi kiểm tra

1. **Khởi động.** `compose-smoke` kiểm tra cấu hình Compose, tải checkpoint đúng revision và khởi động stack. Kiểm tra `pg_isready` cùng kết quả API trực tiếp và qua Next.js.
2. **Inference.** Gửi ảnh cà chua tới `/predict`, `/v1/predictions` và proxy `/api/predictions`. Đối chiếu lớp dự đoán và `modelVersion=dinov2-base-kd`. Ảnh ngoài phạm vi phải trả 422 ở cả AI và proxy.
3. **Lưu trữ.** Luồng khách trong CI dùng cấu hình R2 giả. Kiểm tra ghi, đọc và xóa object thật cần chạy riêng với bucket được phép.
4. **Test ứng dụng.** Suite tích hợp backend thông thường loại `Category!=RealCheckpoint&Category!=RealR2`. Playwright dùng API stub. Chạy hành trình hệ thống `LIVE-*` riêng theo [TESTING.md](../../TESTING.md).
5. **Đọc kết quả.** Ghi run ID, commit SHA và job lỗi khi báo cáo. Một lần kiểm tra local chỉ xác nhận cấu hình và dữ liệu của máy đó.

### Khoanh vùng lỗi trên máy local

```bash
docker compose ps -a
docker compose logs --tail 50 postgres ai-service backend frontend
curl -fsS http://localhost:5080/api/health
curl -fsS http://localhost:5080/api/health/deps
curl -fsS http://localhost:3000/api/health
```

| Hiện tượng | Kiểm tra tiếp |
|---|---|
| Backend thoát khi startup | Kiểm tra DB healthy, chuỗi kết nối, log migration và phiên bản schema. |
| Health đạt nhưng deps trả 503 | Kiểm tra log AI, tên mô hình, quyền đọc mount, SHA-256 checkpoint và RAM khả dụng. |
| API trực tiếp đạt nhưng proxy lỗi | Đối chiếu đích rewrite lúc build và tên service trong mạng Docker. |
| CI lỗi riêng ở inference | So sánh đầu ra FastAPI và proxy cho cùng ảnh, mã HTTP, nhãn và phiên bản model. |

Che dữ liệu nhạy cảm trước khi chia sẻ log. Trên VM staging, dùng [lệnh kiểm tra có nạp override](tomari_deployment_guide.md#kiểm-tra-staging) vì cổng dịch vụ đã đóng.
