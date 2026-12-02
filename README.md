<div align="center">
  <h1>AgriVision AI</h1>
  <p><strong>Hệ thống Nhận diện Bệnh Lá Cây & Quản lý Nông nghiệp Thông minh</strong></p>
  <p>Nhận diện cây và tình trạng bệnh qua ảnh lá bằng ConvNeXt-Tiny, lưu lịch sử theo khu vực canh tác và tra cứu thông tin xử lý.</p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-16-black?style=flat-square&amp;logo=nextdotjs" alt="Next.js 16">
    <img src="https://img.shields.io/badge/ASP.NET_Core-9.0-512BD4?style=flat-square&amp;logo=dotnet" alt="ASP.NET Core 9">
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

- Bộ dữ liệu `v1.4` gồm 88.000 ảnh lá, 10 loại cây và 59 lớp kết hợp cây với tình trạng khỏe hoặc bệnh. [Báo cáo dữ liệu và mô hình](docs/reports/AGRI-21/README.md)
- ConvNeXt-Tiny dự đoán loại cây ở bước đầu, sau đó xếp hạng tình trạng khỏe hoặc bệnh tương ứng.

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
      └── FastAPI (cổng 8000) → ConvNeXt-Tiny (PyTorch)
```

| Thành phần | Công nghệ | Nhiệm vụ chính |
|---|---|---|
| **Frontend** | Next.js 16.4.5, React 19, Tailwind CSS 4 | App Router, proxy `/api/*` và bản dựng `standalone` cho Docker. |
| **Backend** | ASP.NET Core 9, C#, EF Core | Xác thực, hồ sơ nông nghiệp, danh mục, lịch sử và tích hợp dịch vụ AI. |
| **Dữ liệu và ảnh** | PostgreSQL 16, Cloudflare R2 | PostgreSQL lưu dữ liệu nghiệp vụ và snapshot. R2 lưu các tệp ảnh. |
| **AI** | FastAPI, PyTorch, ConvNeXt-Tiny | Suy luận hai bước trên CPU trong cấu hình Compose mặc định. |

---

## Khởi động nhanh với Docker

Chạy các lệnh dưới đây từ thư mục gốc bằng PowerShell. Docker Desktop cần ở chế độ Linux containers và có Docker Compose v2.

### 1. Chuẩn bị cấu hình và checkpoint

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

- Điền `POSTGRES_PASSWORD` và `JWT_SECRET` trong `.env`. `JWT_SECRET` cần ít nhất 32 byte UTF-8.
- Đặt checkpoint `v1.4` của từng bước tại `ai/models/checkpoints/plant/best_convnext_tiny.pth` và `ai/models/checkpoints/disease/best_convnext_tiny.pth`. Compose gắn thư mục checkpoint ở chế độ chỉ đọc. [Hướng dẫn Docker](docs/notes/docker_run_guide.md)
- Để lưu hoặc đọc ảnh qua R2, điền `R2_SERVICE_URL`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID` và `R2_SECRET_ACCESS_KEY`. Giữ `.env`, khóa truy cập và checkpoint ngoài Git. [Cấu hình R2](docs/reports/AGRI-129/r2_storage.md)
- Cấu hình `GOOGLE_CLIENT_ID` nếu cần đăng nhập Google. Các chức năng gửi email cần SMTP.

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
- GitHub Actions có hai gate là `ci-gate` và `testcase-gate`. Workflow testcase tổng hợp kết quả API và Screen. Đồng bộ Google Sheets chỉ chạy cho revision hiện tại của `main` sau khi gate đạt và đã bật ghi. Workbook Viewpoint được giữ để tra cứu lịch sử. [Cấu hình CI](.github/workflows/ci.yml) · [Workflow testcase](tools/testcase-workflow/README.md)

---

## Cấu trúc dự án

```text
AgriAI/
├── frontend/                  # Giao diện Next.js
├── backend/                   # ASP.NET Core API (.NET 9)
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
