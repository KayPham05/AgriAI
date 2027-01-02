<div align="center">
  <h1>AgriVision AI</h1>
  <p><strong>Hệ thống nhận diện bệnh lá cà chua bằng AI &amp; quản lý nông nghiệp thông minh</strong></p>
  <p>Website: <a href="https://tomari.id.vn">https://tomari.id.vn</a></p>
  <p>
    <code>Next.js 16</code> ·
    <code>Expo / React Native</code> ·
    <code>ASP.NET Core 10</code> ·
    <code>PostgreSQL 16</code> ·
    <code>FastAPI</code> ·
    <code>PyTorch</code>
  </p>
  <p>
    <a href="#tính-năng-nổi-bật">Tính năng</a> ·
    <a href="#kiến-trúc-hệ-thống">Kiến trúc</a> ·
    <a href="#cấu-trúc-dự-án">Cấu trúc</a> ·
    <a href="#hướng-dẫn-cài-đặt">Cài đặt</a> ·
    <a href="#tài-liệu-tham-khảo">Tài liệu</a>
  </p>
  <br>
  <a href="https://tomari.id.vn">
    <img src="docs/assets/agrivision-preview.png" alt="Giao diện trang chủ AgriVision AI (Tomari)" width="100%">
  </a>
</div>

---

**AgriVision AI** (tên sản phẩm **Tomari**) hỗ trợ nhà nông và kỹ sư nông nghiệp nhận diện tình trạng bệnh lá cà chua từ ảnh chụp, đối chiếu triệu chứng và lưu lịch sử theo từng khu vực canh tác trên cả Web lẫn Mobile.

## Tính năng nổi bật

- **Chẩn đoán bệnh lá bằng AI:** Phân loại 10 tình trạng lá cà chua từ ảnh chụp với mô hình **DINOv2-Base KD**, trả về độ tin cậy và gợi ý xử lý; hỗ trợ dùng thử không cần tài khoản.
- **Hồ sơ nông nghiệp & lịch sử:** Lưu và nhóm kết quả chẩn đoán theo từng vườn/khu vực canh tác để theo dõi diễn biến theo thời gian.
- **Tra cứu kiến thức nông nghiệp:** Danh mục cây trồng, triệu chứng nhận diện và thuốc bảo vệ thực vật tham khảo.
- **Đa nền tảng Web & Mobile:** Ứng dụng Web (Next.js) và Mobile (Expo / React Native) chia sẻ cùng hệ thống API và đồng bộ thông báo thời gian thực.
- **Bảo mật & quản trị:** Hỗ trợ đăng nhập Google, xác thực hai bước (2FA), khôi phục mật khẩu qua email và khu vực quản trị danh mục, người dùng.

## Kiến trúc hệ thống

```text
[ Web (Next.js) ]   [ Mobile (Expo / React Native) ]
        │                         │
        └────────────┬────────────┘
                     ▼
          ASP.NET Core Web API (.NET 10)
             ├── PostgreSQL 16 (dữ liệu & lịch sử)
             ├── Cloudflare R2 (lưu trữ ảnh)
             └── FastAPI → DINOv2-Base KD (PyTorch)
```

| Thành phần | Công nghệ | Vai trò |
|---|---|---|
| **Web Frontend** | Next.js 16, React 19, Tailwind CSS 4 | Giao diện web App Router để chẩn đoán ảnh, tra cứu danh mục, quản lý hồ sơ và lịch sử. |
| **Mobile App** | Expo 58, React Native 0.88, TypeScript | Ứng dụng di động chụp/tải ảnh lá, xem kết quả, thông báo realtime và quản lý hồ sơ. |
| **Backend API** | ASP.NET Core 10, EF Core, SignalR | Xác thực, nghiệp vụ hồ sơ nông nghiệp, danh mục, lịch sử và điều phối dịch vụ AI. |
| **Dữ liệu & Ảnh** | PostgreSQL 16, Cloudflare R2 | Lưu dữ liệu nghiệp vụ, lịch sử chẩn đoán và tệp ảnh riêng tư. |
| **AI Service** | FastAPI, PyTorch, DINOv2-Base KD | Suy luận phân loại 10 tình trạng lá cà chua và từ chối ảnh ngoài phạm vi. |

## Cấu trúc dự án

```text
AgriAI/
├── frontend/                  # Ứng dụng Web (Next.js)
├── reactNative/               # Ứng dụng di động (Expo / React Native)
├── backend/                   # ASP.NET Core Web API (.NET 10)
├── ai/                        # Huấn luyện, suy luận và dịch vụ FastAPI
├── database/                  # Tài liệu cơ sở dữ liệu và script SQL
├── docs/                      # Yêu cầu, thiết kế, hướng dẫn và báo cáo
├── tools/testcase-workflow/   # Tự động hóa kiểm thử và đồng bộ kết quả
└── docker-compose.yml         # Cấu hình chạy stack trong Docker
```

## Hướng dẫn cài đặt

Yêu cầu: **Docker Desktop** (Linux containers, Compose v2) và **Git**.

1. **Clone repo và tạo file cấu hình `.env`** (điền `POSTGRES_PASSWORD`, `JWT_SECRET` tối thiểu 32 byte và thông tin Cloudflare R2):

```bash
git clone https://github.com/KayPham05/AgriAI.git
cd AgriAI
cp .env.example .env
```

2. **Tải model checkpoint AI (`DINOv2-Base KD`, chạy bằng Git Bash / Linux / macOS):**

```bash
bash .github/scripts/download_dinov2_base_kd.sh
```

3. **Build, chạy migration và khởi động toàn bộ hệ thống:**

```bash
docker compose build
docker compose up -d --wait postgres
docker compose run --rm --no-deps backend --migrate
docker compose up -d --wait --wait-timeout 180
```

Sau khi chạy xong, truy cập Web tại `http://localhost:3000` và API tại `http://localhost:5080`.

4. **Cài Git hooks ở thư mục gốc (tùy chọn khi phát triển và commit):**

```bash
pnpm install
```

Xem chi tiết lệnh PowerShell, giải thích biến `.env`, rollback model và xử lý sự cố tại [docs/notes/docker_run_guide.md](docs/notes/docker_run_guide.md).

## Tài liệu tham khảo

| Tài liệu | Nội dung |
|---|---|
| [docs/README.md](docs/README.md) | Mục lục tài liệu toàn dự án |
| [docs/notes/docker_run_guide.md](docs/notes/docker_run_guide.md) | Cài đặt, tải checkpoint và chạy Docker local |
| [TESTING.md](TESTING.md) | Quy chuẩn và lệnh kiểm thử (Backend, Frontend, Mobile, AI) |
| [frontend/README.md](frontend/README.md) · [reactNative/README.md](reactNative/README.md) | Hướng dẫn phát triển Web & Mobile |
| [docs/notes/tomari_deployment_guide.md](docs/notes/tomari_deployment_guide.md) | Triển khai hệ thống `tomari.id.vn` |
| [docs/system_design_diagrams.md](docs/system_design_diagrams.md) · [docs/system_requirements.md](docs/system_requirements.md) | Yêu cầu & sơ đồ thiết kế hệ thống |
| [AGENTS.md](AGENTS.md) · [.agents/rules/project_rules.md](.agents/rules/project_rules.md) | Quy ước phát triển, nhánh & commit (`AGRI-XXX`) |
