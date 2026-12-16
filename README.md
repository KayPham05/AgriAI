<div align="center">
  <h1>AgriVision AI</h1>
  <p><strong>Hệ thống Nhận diện Bệnh Lá Cây & Quản lý Nông nghiệp Thông minh</strong></p>
  <p>Nhận diện tình trạng bệnh lá cà chua qua ảnh bằng mô hình DINOv2-Base KD, lưu lịch sử theo khu vực canh tác và tra cứu thông tin xử lý.</p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-16-black?style=flat-square&amp;logo=nextdotjs" alt="Next.js 16">
    <img src="https://img.shields.io/badge/ASP.NET_Core-10.0-512BD4?style=flat-square&amp;logo=dotnet" alt="ASP.NET Core 10">
    <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&amp;logo=postgresql" alt="PostgreSQL 16">
    <img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&amp;logo=fastapi&amp;logoColor=white" alt="FastAPI">
    <img src="https://img.shields.io/badge/PyTorch-EE4C2C?style=flat-square&amp;logo=pytorch&amp;logoColor=white" alt="PyTorch">
  </p>

  <p>
    <a href="#tổng-quan">Tổng quan</a> ·
    <a href="#tính-năng-chính">Tính năng</a> ·
    <a href="#kiến-trúc-hệ-thống">Kiến trúc</a> ·
    <a href="#khởi-động-nhanh-với-docker">Khởi động nhanh</a> ·
    <a href="#phát-triển-và-kiểm-thử">Kiểm thử</a> ·
    <a href="#cấu-trúc-dự-án">Cấu trúc</a> ·
    <a href="#tài-liệu-chi-tiết">Tài liệu</a>
  </p>
</div>

---

## Tổng quan

**AgriVision AI** hỗ trợ nhà nông và kỹ sư nông nghiệp nhận diện tình trạng cây từ ảnh lá. Kết quả hiển thị độ tin cậy của mô hình cùng thông tin tham khảo từ danh mục cây, bệnh và thuốc bảo vệ thực vật.

- **Dữ liệu huấn luyện:** Chuẩn bộ dữ liệu `v1.4` (88.000 ảnh lá cây chất lượng cao). [Báo cáo dữ liệu và mô hình](docs/reports/AGRI-21/README.md)
- **Mô hình AI:** Dịch vụ chẩn đoán dùng **DINOv2-Base KD** (`AGRIVISION_MODEL_VERSION=dinov2-base-kd`, hỗ trợ rollback về ensemble GSMOCNN v8 qua `AGRIVISION_MODEL_VERSION=gsmocnn-v8`) cho **10 lớp lá cà chua** (ảnh ngoài phạm vi bị từ chối); catalog dataset trong DB chỉ còn cà chua. ConvNeXt-Tiny (**10 loại cây**, **59 lớp** dataset v1.4) được giữ cho thí nghiệm.

---

## Tính năng chính

- Khách có thể chẩn đoán qua ảnh lá và lưu kết quả sau khi đăng nhập. Kết quả kèm độ tin cậy và các dự đoán xếp hạng cao nhất.
- Người dùng có thể xem lịch sử, nhóm kết quả theo hồ sơ nông nghiệp và tra cứu danh mục cây, bệnh, thuốc bảo vệ thực vật và tài liệu kiến thức.
- Tài khoản hỗ trợ khôi phục mật khẩu và xác thực hai bước qua email. Khu vực quản trị hỗ trợ quản lý danh mục, tài khoản, phiên đăng nhập và ảnh chẩn đoán.
- Kết quả đã lưu có snapshot JSONB để giữ nội dung lịch sử khi danh mục thay đổi. Ảnh chẩn đoán đã lưu hết hạn sau 30 ngày. Lệnh quản trị `--expire-images` dọn ảnh hết hạn trên R2 và giữ lịch sử. Ảnh chẩn đoán của khách được lưu tạm trong bộ nhớ tối đa một giờ.

---

## Kiến trúc hệ thống

```text
[ Người dùng / Trình duyệt ]
            │
            ▼
   Next.js (cổng 3000)
            │
            ▼  Proxy /api/*
 ASP.NET Core Web API (cổng host 5080, cổng container 8080)
      ├── PostgreSQL 16 (dữ liệu và snapshot chẩn đoán)
      ├── Cloudflare R2 (kho ảnh riêng tư)
      └── FastAPI (cổng 8000) → DINOv2-Base KD (PyTorch)
```

| Thành phần | Công nghệ | Nhiệm vụ chính |
|---|---|---|
| **Frontend** | Next.js 16.4.5, React 19, Tailwind CSS 4 | App Router, proxy `/api/*`, bản dựng `standalone` cho Docker; giao diện tải ảnh, xem chẩn đoán, tra cứu danh mục và lịch sử. |
| **Mobile** | Expo 58, React Native 0.88, TypeScript, Expo Router | Ứng dụng di động Guest/User (chụp/chọn ảnh lá, xem kết quả, lịch sử, hồ sơ nông nghiệp, danh mục, thông báo và đồng bộ realtime SignalR). |
| **Backend** | ASP.NET Core 10, C#, EF Core | Xác thực, hồ sơ nông nghiệp, danh mục bệnh/thuốc, lịch sử và tích hợp dịch vụ AI. |
| **Dữ liệu và ảnh** | PostgreSQL 16 (Alpine), Cloudflare R2 | PostgreSQL lưu dữ liệu nghiệp vụ, 10 lớp cà chua và snapshot chẩn đoán (lịch sử các cây cũ vẫn đọc được từ snapshot). R2 lưu các tệp ảnh riêng tư. |
| **AI Service** | FastAPI, PyTorch, DINOv2-Base KD | Chẩn đoán ảnh lá cà chua (10 tình trạng, gồm khỏe mạnh) trên CPU trong cấu hình Compose mặc định (có thể rollback sang GSMOCNN v8 qua `AGRIVISION_MODEL_VERSION=gsmocnn-v8`); ảnh cây khác bị từ chối bằng `422 UNSUPPORTED_SPECIES`. |

---

## Khởi động nhanh với Docker

Chạy các lệnh dưới đây từ thư mục gốc bằng PowerShell. Docker Desktop cần ở chế độ Linux containers và có Docker Compose v2.

### 1. Chuẩn bị cấu hình và checkpoint

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```
- Điền `POSTGRES_PASSWORD` và `JWT_SECRET` trong `.env`. `JWT_SECRET` cần ít nhất 32 byte UTF-8.
- Cấu hình `R2_SERVICE_URL`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` cho kho ảnh R2 private theo [hướng dẫn R2](docs/reports/AGRI-129/r2_storage.md). Không commit credential; backend không còn Cloudinary/local fallback. Health không chứng minh kết nối storage.
- Cấu hình `GOOGLE_CLIENT_ID` nếu cần đăng nhập Google. Các chức năng gửi email cần SMTP.

Tải checkpoint mặc định **DINOv2-Base KD** (`dinov2_base_kd.pth`, `dinov2_base_kd_summary.json`, khoảng 333 MB) vào `ai/models/checkpoints/dino_base_kd/`. Script cố định revision trên Hugging Face và kiểm SHA-256 từng file. Chạy từ thư mục gốc repo bằng Git Bash. Trong PowerShell, gọi `bash.exe` đi kèm Git vì lệnh `bash` trơn thường trỏ tới WSL và lỗi `execvpe(/bin/bash) failed` khi máy chưa có distro Linux:

```powershell
& "$(Split-Path (Split-Path (Get-Command git).Source))\bin\bash.exe" .github/scripts/download_dinov2_base_kd.sh
```

Trong Git Bash, Linux hoặc macOS: `bash .github/scripts/download_dinov2_base_kd.sh`. [Hướng dẫn setup DINOv2-Base KD](docs/notes/dinov2_base_kd_setup_guide.md) · [Hướng dẫn Docker](docs/notes/docker_run_guide.md)

> **Rollback về GSMOCNN v8 (tùy chọn):** Đặt `AGRIVISION_MODEL_VERSION=gsmocnn-v8` trong `.env` và tải 3 file `gsmo.pth`, `pmjdm_inspired.pth`, `ensemble.json` vào `ai/models/checkpoints/gsmocnn-v8/` bằng `.github/scripts/download_gsmocnn_v8.sh`.
>
> `ai/models/` nằm ngoài Git, nên mỗi máy phải tự tải. Thiếu hoặc sai checkpoint của model đang chọn thì AI trả `503 MODEL_UNAVAILABLE`, không healthy và backend chưa khởi động. Checkpoint ConvNeXt cũ (`plant/`, `disease/`) không còn được stack dùng. Không cần migration DB khi chuyển model.

### 2. Áp dụng migration và khởi chạy

Nếu dùng cơ sở dữ liệu có sẵn, sao lưu trước khi áp dụng migration. Chạy từng lệnh và tiếp tục khi lệnh trước thành công. [Hướng dẫn migration](docs/docker_database_guide.md)

```powershell
docker compose config --quiet
docker compose build
docker compose up -d --wait --wait-timeout 120 postgres
docker compose run --rm --no-deps backend --migrate
docker compose up -d --wait --wait-timeout 180
```

Lệnh `--migrate` áp dụng migration và nạp dữ liệu khởi tạo. Khi khởi động HTTP, backend kiểm tra migration còn thiếu. Backend chờ PostgreSQL và AI sẵn sàng, sau đó frontend chờ backend.

Để kiểm thử email với Mailpit, thêm `-f docker-compose.yml -f docker-compose.e2e.yml` sau `docker compose` trong lệnh khởi động toàn bộ dịch vụ. [Cấu hình E2E local](docker-compose.e2e.yml)

## Phát triển và kiểm thử

- Khi chạy frontend ngoài Docker, dùng Node.js 24.15.0 và pnpm 10.34.5. Frontend dev chạy ở cổng `3000` và chuyển `/api/*` tới `http://127.0.0.1:5034` theo mặc định. Đặt `API_PROXY_TARGET` nếu dùng cổng backend khác. [Hướng dẫn frontend](frontend/README.md)
- Backend có các suite xUnit Unit, Integration và API. Integration và đối chiếu route API thực tế cần Docker cho PostgreSQL qua Testcontainers. Frontend dùng Vitest và Testing Library. AI dùng Python unittest. [Quy chuẩn và lệnh kiểm thử](TESTING.md)
- Playwright dùng API giả lập để kiểm tra giao diện. Các hành trình `LIVE-*` chạy riêng qua stack thật. Manual E2E có đặc tả và mã ca riêng. [Báo cáo AGRI-145](docs/reports/AGRI-145/README.md)
- GitHub Actions có hai gate là `ci-gate` và `testcase-gate`; ruleset `main_protection` còn bắt buộc check `bug-fix-pr` và 1 approval trước khi merge. Workflow testcase tổng hợp kết quả API và Screen. Đồng bộ Google Sheets chỉ chạy cho revision hiện tại của `main` sau khi gate đạt và đã bật ghi. Workbook Viewpoint được giữ để tra cứu lịch sử. [Cấu hình CI](.github/workflows/ci.yml) · [Workflow testcase](tools/testcase-workflow/README.md)

---

## Cấu trúc dự án

```text
AgriAI/
├── frontend/                  # Giao diện Next.js
├── reactNative/               # Ứng dụng di động Expo / React Native
├── backend/                   # ASP.NET Core API (.NET 10)
├── ai/                        # Huấn luyện, suy luận và dịch vụ FastAPI
├── database/                  # Tài liệu cơ sở dữ liệu và script SQL
├── docs/                      # Yêu cầu, thiết kế, báo cáo và nhật ký Jira
├── experiments/               # Cấu hình và mã theo từng thí nghiệm AI
├── tools/testcase-workflow/    # Registry, runner và đồng bộ kết quả testcase
├── .github/workflows/          # CI và Testcase workflow
└── docker-compose.yml          # Cấu hình chạy stack trong Docker
```

---

## Tài liệu chi tiết

| Nội dung | Tài liệu tham khảo |
|---|---|
| **Cơ sở Dữ liệu & Schema chi tiết** | [docs/notes/database_details.md](docs/notes/database_details.md) |
| **API Hồ sơ nông nghiệp (AGRI-116)** | [Contract, nghiệp vụ và kiểm thử](docs/reports/AGRI-116/agricultural_profiles.md) |
| **Hướng dẫn chạy Docker toàn diện** | [docs/notes/docker_run_guide.md](docs/notes/docker_run_guide.md) |
| **Vận hành ứng dụng Mobile** | [reactNative/docs/operations.md](reactNative/docs/operations.md) · [reactNative/README.md](reactNative/README.md) |
| **Hướng dẫn triển khai `tomari.id.vn` (GCP & Cloudflare Tunnel)** | [docs/notes/tomari_deployment_guide.md](docs/notes/tomari_deployment_guide.md) · [Checklist deploy](docs/vps_deployment.md) |
| **Quy trình migration** | [docs/docker_database_guide.md](docs/docker_database_guide.md) |
| **Báo cáo Mô hình AI & Dataset v1.4** | [docs/reports/AGRI-21/README.md](docs/reports/AGRI-21/README.md) |
| **Sơ đồ thiết kế hệ thống (Architecture)** | [docs/system_design_diagrams.md](docs/system_design_diagrams.md) |
| **Yêu cầu hệ thống (System Requirements)** | [docs/system_requirements.md](docs/system_requirements.md) |
| **Mục lục tài liệu** | [docs/README.md](docs/README.md) |

---

## Quy ước

- Tham khảo [AGENTS.md](AGENTS.md), [quy tắc dự án](.agents/rules/project_rules.md) và [lệnh phát triển](.agents/commands/README.md) trước khi gửi thay đổi.
- Quy chuẩn commit tuân theo [Conventional Commits](https://www.conventionalcommits.org/): `<type>(<scope>): AGRI-XXX <mô tả>`.
- Mỗi nhánh làm việc tương ứng với một Jira Issue: `AGRI-XXX-<short-description>`.
