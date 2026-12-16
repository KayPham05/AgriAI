# Tech stack AgriVision AI

> Cập nhật: 2026-12-14.

## Luồng xử lý chẩn đoán

```mermaid
sequenceDiagram
    participant U as Trình duyệt
    participant F as Next.js
    participant B as API .NET
    participant A as FastAPI
    participant R as R2
    participant P as PostgreSQL
    U->>F: POST /api/predictions
    F->>B: Chuyển tiếp yêu cầu
    B->>A: POST /predict
    A-->>B: Kết quả phân loại
    alt Ảnh ngoài phạm vi
        B-->>F: 422 UNSUPPORTED_SPECIES
    else Chẩn đoán của tài khoản
        B->>R: Ghi ảnh riêng tư
        B->>P: Lưu lịch sử và snapshot
        B-->>F: Kết quả chẩn đoán
    else Chẩn đoán của khách
        B->>B: Giữ ảnh trong bộ nhớ tối đa 1 giờ
        B-->>F: Kết quả tạm thời
    end
    F-->>U: Trả kết quả
```

Khi xem lại ảnh, API kiểm tra chủ sở hữu và thời hạn trước khi đọc R2. Xem [kiến trúc triển khai](vps_deployment.md) và [cách kiểm tra từng service](notes/docker_pipeline.md).

## Ứng dụng

| Phần | Công nghệ | Vai trò / trạng thái |
|---|---|---|
| Web | Next.js 16.4.5, React 19.2.0, TypeScript, Tailwind CSS 4, pnpm 10.34.5 | Giao diện Tomari và proxy `/api/*` (`output: 'standalone'`). |
| Mobile | Expo 58, React Native 0.88.1, React 19.3.0, TypeScript, Expo Router, Uniwind, pnpm 10.34.5 | Ứng dụng di động Guest/User (chụp/chọn ảnh, chẩn đoán, lịch sử, hồ sơ, danh mục, đồng bộ realtime SignalR LongPolling); chạy cục bộ qua `reactNative/pnpm.ps1`. |
| Backend | ASP.NET Core Web API trên .NET 10, Entity Framework Core 10, Npgsql | API nghiệp vụ, xác thực, hồ sơ nông nghiệp, danh mục, lịch sử, R2 storage; cấu hình trong `backend/src/` và `backend/Dockerfile`. |
| Cơ sở dữ liệu | PostgreSQL 16 | Lưu dữ liệu ứng dụng, 10 lớp cà chua và snapshot chẩn đoán; dùng `postgres:16-alpine` trong Compose, migration riêng qua `--migrate`. |
| Lưu trữ ảnh | Cloudflare R2 (private) | Lưu ảnh chẩn đoán của người dùng đăng nhập (hết hạn sau 30 ngày, dọn bằng `--expire-images`); ảnh khách lưu tạm trong bộ nhớ 1 giờ. |
| AI service | FastAPI, PyTorch CPU, DINOv2-Base KD (rollback GSMOCNN v8) | `ai-service` trong Compose gốc và CI, checkpoint mặc định từ `ai/models/checkpoints/dino_base_kd` (`AGRIVISION_MODEL_VERSION=dinov2-base-kd`, rollback `gsmocnn-v8`) mount read-only; ảnh ngoài phạm vi trả `422 UNSUPPORTED_SPECIES`. |
| AI ngoại tuyến | Python, PyTorch, torchvision, timm; kiến trúc ConvNeXt-Tiny | Mã huấn luyện, đánh giá và CLI inference trong `ai/`; cấu hình dataset v1.4, 59 lớp, giữ cho thí nghiệm, tách khỏi catalog DB cà chua. |
| Container | Docker Engine + Docker Compose | Chạy PostgreSQL, backend, frontend, FastAPI CPU (và `cloudflared` ở môi trường triển khai). |
| Kiểm thử và CI | xUnit/Testcontainers, Vitest, Playwright, unittest/coverage.py, GitHub Actions | `ci-gate` (sàn branch: backend 70%, frontend 65%, Python 40%; target 80%; `compose-smoke` inference thật) và `testcase-gate`. |

## Hạ tầng triển khai

| Phần | Công nghệ | Trạng thái |
|---|---|---|
| Domain & Edge | Mắt Bão (`tomari.id.vn`), Cloudflare Free (DNS, Universal SSL, WAF, Bot Fight Mode, Redirect `www` → root) | Staging đã bật bypass cache `/api/*`. Quy tắc giới hạn `/api/predictions` áp dụng toàn zone. Cần kiểm tra redirect và cache trên production. |
| Kết nối & bảo mật staging | Cloudflare Tunnel (`cloudflared`), Cloudflare Zero Trust Access (OTP email, policy `team-members`) | [Staging](notes/tomari_staging_deployment.md) dùng tunnel trỏ `http://frontend:3000`. Production chưa triển khai ứng dụng. |
| Máy chủ & quản trị | Google Cloud Compute Engine (`asia-southeast1-a`, Ubuntu 24.04 LTS, `e2-standard-2` 8 GB cho prod, `e2-medium` 4 GB cho staging), Google Cloud IAP + OS Login, GCP Snapshot hằng ngày | Đã dựng 2 GCP project độc lập (`tomari-prod`, `tomari-staging`), firewall chỉ mở SSH qua IAP (không mở port 80/443). |
| Phát hành | GitHub Actions, OIDC và Google Workload Identity Federation | Kiểm tra hai gate trên cùng SHA. `tomari-publisher` ghi image bằng quyền Writer. |
| Kho image | Google Artifact Registry, Docker, vùng `asia-southeast1` | Kho `tomari` lưu backend, ai-service và frontend theo tag SHA bất biến. VM dùng quyền Reader qua helper `gcloud`. [Sơ đồ](notes/tomari_deployment_guide.md#35-phát-hành-và-triển-khai-image). |
| Triển khai | Python stdlib, flock, Docker Compose | [Controller](../.github/scripts/staging.py) lưu trạng thái release và biên nhận backup. Đã diễn tập rollback hai chiều về `cde40a2b`. Cron kiểm tra đầu main mỗi 5 phút và đã tự triển khai `39236ddd`. |
| Backup và khôi phục | PostgreSQL 16, age, rclone, Cloudflare R2 | [Script backup](../.github/scripts/backup-postgres.sh) kiểm tra archive và đọc lại bản mã từ R2. Đã restore thử trên Windows. Khôi phục qua IAP trên VM đạt 12/12 kiểm tra. |

Nguồn cấu hình chính: [`frontend/package.json`](../frontend/package.json), [`reactNative/package.json`](../reactNative/package.json), [`backend/Directory.Build.props`](../backend/Directory.Build.props), [`backend/Dockerfile`](../backend/Dockerfile), [`ai/requirements.txt`](../ai/requirements.txt), [`docker-compose.yml`](../docker-compose.yml), [CI workflow](../.github/workflows/ci.yml), [Hướng dẫn triển khai `tomari.id.vn`](notes/tomari_deployment_guide.md).
