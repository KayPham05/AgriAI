# Hướng dẫn chạy AgriVision bằng Docker

Hướng dẫn dùng PowerShell tại thư mục gốc repository. Cấu hình nguồn:
[Compose](../../docker-compose.yml), [Compose CI](../../docker-compose.ci.yml)
và [biến môi trường mẫu](../../.env.example).

## 1. Chuẩn bị

- Cài và mở Docker Desktop, sử dụng Linux containers.
- Chờ Docker Engine chạy, rồi kiểm tra:

```powershell
docker version
docker compose version
```

`docker version` cần hiển thị cả Client và Server. Compose cần hỗ trợ `--wait`.
Máy không cần cài Node.js, .NET SDK
hoặc Python; Dockerfile sẽ build frontend, backend và AI. Lần build đầu cần mạng.

Mở terminal tại thư mục chứa `docker-compose.yml`:

```powershell
Set-Location "D:\coding for Future\Project 1\AgriAI"
```

Thay đường dẫn trên nếu clone repository ở nơi khác.

## 2. Tạo cấu hình local

Chỉ tạo `.env` nếu chưa có để giữ cấu hình đang dùng:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Điền `POSTGRES_PASSWORD` và `JWT_SECRET`. JWT secret phải có ít nhất 32 byte
UTF-8; có thể tạo chuỗi ngẫu nhiên bằng PowerShell rồi dán vào `.env`:

```powershell
$jwtBytes = New-Object byte[] 32
$jwtRng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$jwtRng.GetBytes($jwtBytes)
[Convert]::ToBase64String($jwtBytes)
$jwtRng.Dispose()
```

| Biến | Cách dùng |
|---|---|
| `POSTGRES_PASSWORD` | Mật khẩu PostgreSQL local, bắt buộc điền. |
| `JWT_SECRET` | Secret ký token, bắt buộc điền. |
| `POSTGRES_HOST_PORT` | Cổng DB trên máy, mặc định `5432`. |
| `API_HOST_PORT` | Cổng API trên máy, mặc định `5080`. |
| `FRONTEND_HOST_PORT` | Cổng web trên máy, mặc định `3000`. |
| `AI_HOST_PORT` | Cổng AI trên loopback của máy, mặc định `8000`; backend luôn gọi `ai-service:8000`. |
| `AI_TIMEOUT_SECONDS` | Timeout gọi dự đoán, mặc định `15` giây. |
| `R2_SERVICE_URL`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Kho ảnh Cloudflare R2 private, theo [hướng dẫn R2](../reports/AGRI-129/r2_storage.md). Backend không còn Cloudinary hay lưu ảnh local; thiếu cấu hình R2 thì API dự đoán trả `503`, kể cả luồng khách. Không commit credential. |

Không commit `.env`. Các lệnh kiểm tra bên dưới dùng cổng mặc định; nếu đổi cổng,
thay URL tương ứng.

## 3. Khởi động web, API, PostgreSQL và AI

Tải artifact mặc định **DINOv2-Base KD** vào `ai/models/checkpoints/dino_base_kd/` trước khi chạy
stack: `dinov2_base_kd.pth`, `dinov2_base_kd_summary.json`. Script dưới đây tải đúng
revision đã khóa trên Hugging Face (`FOEHT/dinov2_base_kd`) và kiểm SHA-256. Trong PowerShell, gọi `bash.exe`
của Git; lệnh `bash` trơn thường trỏ tới WSL và lỗi `execvpe(/bin/bash) failed` nếu
chưa cài distro:

```powershell
& "$(Split-Path (Split-Path (Get-Command git).Source))\bin\bash.exe" .github/scripts/download_dinov2_base_kd.sh
```

Trong Git Bash, Linux hoặc macOS: `bash .github/scripts/download_dinov2_base_kd.sh`.

> **Rollback về GSMOCNN v8 (tùy chọn):** Đặt `AGRIVISION_MODEL_VERSION=gsmocnn-v8` trong `.env` và tải 3 artifact (`gsmo.pth`, `pmjdm_inspired.pth`, `ensemble.json`) vào `ai/models/checkpoints/gsmocnn-v8/`:
> ```powershell
> & "$(Split-Path (Split-Path (Get-Command git).Source))\bin\bash.exe" .github/scripts/download_gsmocnn_v8.sh
> ```
> Trong Git Bash, Linux hoặc macOS: `bash .github/scripts/download_gsmocnn_v8.sh`.

AI chạy CPU, checkpoint được mount read-only; mặc định service chạy `AGRIVISION_MODEL_VERSION=dinov2-base-kd` (đọc từ `AGRIVISION_DINOV2_BASE_KD_DIR`) và hỗ trợ rollback sang `gsmocnn-v8` (`AGRIVISION_GSMOCNN_V8_DIR`). Model chỉ chẩn đoán lá cà chua; ảnh cây khác trả
`422 UNSUPPORTED_SPECIES`. Checkpoint ConvNeXt cũ trong `plant/` và `disease/` không
còn được stack dùng. Nếu thiếu hoặc nạp checkpoint của model đang chọn bị lỗi,
AI không healthy và backend chưa khởi động. Giữ `ai/models/` ngoài Git và loại khỏi
build context bằng `ai/.dockerignore`. Compose dùng context `ai/` và mount
`ai/models/checkpoints/` read-only vào container.

```powershell
docker compose config --quiet
docker compose build
docker compose up -d --wait postgres
docker compose run --rm --no-deps backend --migrate
docker compose up --detach --wait --wait-timeout 180
docker compose ps
```

Chỉ chạy lệnh `up` khi kiểm tra cấu hình thành công. `--build` build image ứng
dụng; `--detach` chạy nền; `--wait` chờ dịch vụ running/healthy. Thời gian chờ
health không bao gồm toàn bộ thời gian build lần đầu.

Chỉ tiếp tục bước sau khi bước trước thành công. Migration chạy bằng lệnh riêng,
không mở HTTP server. Backend startup chỉ kiểm tra migration còn thiếu; nếu thiếu
thì thoát và hướng dẫn chạy `--migrate`. Backend chờ DB và AI healthy; frontend
chờ backend healthy.
API chạy ở `Production`; migration không seed tài khoản hoặc danh mục demo cũ.
Migration `DatasetV14Catalog` nhập danh mục 59 lớp v1.4, rồi `TomatoOnlyCatalog`
(một chiều) thu gọn còn 10 cặp cà chua khớp DINOv2-Base KD / GSMOCNN v8; không cần import SQL riêng
và không chạy lại SQL import v1.4 sau migration này. Ở `Development`, lệnh migration chỉ tạo tài khoản demo
khi có đủ cấu hình mật khẩu.
Sao lưu database đang có trước migration mới; xem [quy trình chi tiết](database_migrations.md).

| Dịch vụ | Địa chỉ mặc định |
|---|---|
| Web | <http://localhost:3000> |
| API | <http://localhost:5080> |
| AI | <http://localhost:8000/health>, chỉ mở trên loopback |
| PostgreSQL | `127.0.0.1:5432`, database `agrivision_db`, user `agrivision_user` |

Swagger UI có tại `http://localhost:5080/swagger`. Nếu `.env` đổi `FRONTEND_HOST_PORT` hoặc
`API_HOST_PORT`, dùng cổng tương ứng trong các URL trên. Compose bật Swagger riêng cho
backend chạy local mà không đổi `ASPNETCORE_ENVIRONMENT` khỏi `Production`.

Trình duyệt gọi `/api/*` qua Next.js, được proxy đến `http://backend:8080`
trong mạng Docker. PostgreSQL chỉ mở cổng trên loopback của máy.

## 4. Kiểm tra sau khi chạy

```powershell
docker compose ps
Invoke-RestMethod http://localhost:5080/api/health
(Invoke-WebRequest http://localhost:3000 -UseBasicParsing).StatusCode
Invoke-RestMethod http://localhost:5080/api/health/deps
Invoke-RestMethod http://localhost:8000/health
```

- Các container cần có trạng thái `healthy`.
- `/api/health` trả `status: Healthy` và database `Healthy` khi API kết nối DB được.
- Trang web cần trả HTTP `200`.
- `/api/health/deps` kiểm tra AI riêng; trả HTTP `503` nếu AI chưa chạy hoặc không truy cập được.

Compose gốc khởi động FastAPI qua `ai/Dockerfile`, nạp hai checkpoint một lần khi
startup và phục vụ `/health`, `/predict`. Backend gọi `http://ai-service:8000`
trong mạng Docker, không phụ thuộc AI chạy trên host. Sau khi bổ sung hoặc thay
checkpoint, chạy `docker compose restart ai-service` để nạp lại model.

Health AI thành công xác nhận model đã nạp; cần kiểm tra ảnh qua
model thật để xác nhận inference. Khi AI không khả dụng, endpoint dự đoán trả
503; response AI sai hợp đồng trả 502.

## 5. Chạy Docker smoke với AI thật

Compose CI bổ sung migration job cho database thử nghiệm; AI vẫn dùng image
CPU và checkpoint thật như Compose chính. Chuẩn bị checkpoint mặc định ở bước 3
trước khi chạy smoke local. GitHub Actions tải checkpoint DINOv2-Base KD từ Hugging
Face trong workflow (`.github/scripts/download_dinov2_base_kd.sh`), kiểm tra SHA-256 rồi mới khởi động.

Nếu stack ở bước 3 đang chạy, dừng stack đó trước để giải phóng cổng:

```powershell
docker compose down
```

Chạy smoke với project riêng để tách container và volume:

```powershell
docker compose -p agrivision-smoke -f docker-compose.yml -f docker-compose.ci.yml config --quiet
docker compose -p agrivision-smoke -f docker-compose.yml -f docker-compose.ci.yml up --build --detach --wait --wait-timeout 180
docker compose -p agrivision-smoke -f docker-compose.yml -f docker-compose.ci.yml ps
Invoke-RestMethod http://localhost:5080/api/health
Invoke-RestMethod http://localhost:5080/api/health/deps
(Invoke-WebRequest http://localhost:3000 -UseBasicParsing).StatusCode
```

Cả hai endpoint health cần trả `Healthy`, trang web trả HTTP `200`. Kiểm tra
inference thật bằng ảnh có sẵn trong repository (ảnh lá cà chua trả `200`, ảnh lá
lúa trả `422` với `UNSUPPORTED_SPECIES`):

```powershell
curl.exe --fail --max-time 60 --form 'file=@frontend/src/assets/diagnosis/ca_chua_chay_la_som.jpg;type=image/jpeg' http://localhost:8000/predict
curl.exe --max-time 60 --form 'file=@frontend/src/assets/banner-leaves/rice-leaf-cutout.png;type=image/png' http://localhost:8000/predict
```

Workflow CI kiểm tra nhãn thuộc 10 lớp cà chua (`0–9`), confidence
trong `[0,1]`, một nhóm cây `Ca_chua`, và ca ảnh lá lúa bị từ chối qua cả FastAPI
lẫn Next.js proxy. Ảnh này chỉ kiểm tra model chạy và hợp đồng HTTP;
không phải dữ liệu test để đánh giá độ chính xác hoặc nghiệm thu E2E.

Từ AGRI-222, CI tải checkpoint mặc định DINOv2-Base KD từ Hugging Face (`FOEHT/dinov2_base_kd`) theo revision đã khóa và kiểm SHA-256 (xem [hướng dẫn setup DINOv2-Base KD](dinov2_base_kd_setup_guide.md)); GSMOCNN v8 (`AGRI-200`, [plan v8](../plans/AGRI-200-gsmocnn-v8-plan.md)) được giữ để rollback qua `AGRIVISION_MODEL_VERSION=gsmocnn-v8`. Phần dưới
đây là quy trình artifact ConvNeXt-Tiny cũ, giữ cho thí nghiệm và rollback.

Nguồn artifact ConvNeXt trước đây là [gói model trên Google Drive](https://drive.usercontent.google.com/download?id=1G7xkhJE-ZXVIXHoBn11wbSZayQk1Cm6V&export=download&authuser=0&confirm=t).
Gói RAR có prefix `ai/checkpoints/`; workflow giải nén riêng checkpoint và mapping
vào `ai/models/checkpoints/`, không đưa báo cáo training vào image.

Kiểm tra artifact local ngày 2026-10-09:

| Artifact | SHA-256 |
|---|---|
| Gói RAR | `a55ee86d1f57a44c93a3a0b09f91cd6493490c4edf0c88c3d9b300d0bb171e72` |
| Plant checkpoint | `d071c13d14ef573430b38674647e5ebfce0b5d3f4bd7099d7e815549073178ea` |
| Disease checkpoint | `d21d8d6efd3c66e36ce166bfdb03bf0f017a0452ee07508df82e49ca42d429b9` |

Archive tải được và hai checkpoint giải nén khớp bản local. Mapping ConvNeXt gồm
10 cây, 44 nhãn bệnh và 59 cặp cây–bệnh v1.4 (dùng cho thí nghiệm; catalog dataset
trong DB hiện chỉ còn 10 cặp cà chua). Sau khi khởi động lại Docker Desktop,
ba image đã build thành công. Stack thử riêng đã chạy inference thật qua CLI,
FastAPI, backend và upload từ Chromium; ảnh và lịch sử được lưu/đọc/xóa trong
database thử. Thiếu checkpoint hoặc dừng AI trả 503, không fallback mock.
Đây là kiểm chứng vận hành local với một ảnh smoke, chưa đánh giá độ chính xác
trên test set. Kết quả GitHub Actions phải được xác nhận bằng run mới.

Xem log và dừng bằng đúng project cùng các file Compose đã dùng:

```powershell
docker compose -p agrivision-smoke -f docker-compose.yml -f docker-compose.ci.yml logs --tail 100
docker compose -p agrivision-smoke -f docker-compose.yml -f docker-compose.ci.yml down
```

Tên project riêng không tách cổng host. Muốn chạy hai stack cùng lúc, cần chọn
cổng host khác cho từng stack.

## 6. Các lệnh dùng hằng ngày

Các lệnh sau áp dụng cho stack Compose gốc:

```powershell
# Chạy lại, dùng image đã build
docker compose up --detach --wait --wait-timeout 180

# Build và chạy lại sau khi đổi code frontend/backend
docker compose build
docker compose run --rm --no-deps backend --migrate
docker compose up --detach --wait --wait-timeout 180

# Kiểm thử API/database thật và tự dọn dữ liệu thử
powershell -NoProfile -File .agents/commands/verify_database.ps1

# Dọn ảnh hết hạn, giữ lịch sử và snapshot; lịch chạy tự động chưa cấu hình
docker compose run --rm --no-deps backend --expire-images

# Nạp thuốc và kiến thức cà chua đã được duyệt: dry-run trước (không ghi gì), rồi bỏ --dry-run để ghi thật.
# Cần đã chạy --migrate. Hướng dẫn duyệt và mã băm: database/content/README.md
# Quy trình đầy đủ cho DB chính: docs/docker_database_guide.md mục 5
docker compose run --rm --no-deps -v ./database/content:/app/content:ro backend --import-catalog-content /app/content/tomato_catalog_content.json --dry-run

# Xem log gần nhất
docker compose logs --tail 100 backend frontend postgres

# Theo dõi log API; Ctrl+C để thoát theo dõi
docker compose logs --follow backend

# Tạm dừng rồi chạy lại các container hiện có
docker compose stop
docker compose start

# Dừng và xóa container/network, giữ dữ liệu volume
docker compose down

# Chỉ chạy PostgreSQL để phát triển backend ngoài Docker
docker compose up -d postgres
```

`postgres_data` giữ DB; ảnh nằm trên R2, không nằm trong volume của stack. Không thêm `-v` vào `down` nếu
cần giữ dữ liệu: tùy chọn đó xóa cả volume của stack. Chạy riêng PostgreSQL
vẫn cần `.env` hợp lệ vì Compose đọc cấu hình toàn stack.

## 7. Xử lý lỗi thường gặp

| Hiện tượng | Cách kiểm tra và xử lý |
|---|---|
| Không kết nối Docker Engine, lỗi named pipe | Mở Docker Desktop; kiểm tra `docker version` có Server. Nếu báo `Access is denied`, kiểm tra quyền truy cập Docker của tài khoản Windows. |
| `Set POSTGRES_PASSWORD` / `Set JWT_SECRET` | Điền giá trị trong `.env` tại root, chạy lại `docker compose config --quiet`. |
| Cổng đã được sử dụng | Dừng stack chiếm cổng hoặc đổi biến `*_HOST_PORT` trong `.env`, rồi chạy lại `up`. |
| AI unhealthy, backend chưa khởi động | Kiểm tra hai checkpoint và `docker compose logs --tail 100 ai-service`; sau khi sửa artifact, chạy `docker compose restart ai-service` rồi chạy lại `up --wait`. |
| Backend unhealthy hoặc thoát | Xem `docker compose logs --tail 100 backend postgres`; kiểm tra secret JWT, kết nối DB và migration. |
| Đổi mật khẩu `.env` nhưng DB từ chối | PostgreSQL sẽ `unhealthy` vì health check thử đăng nhập TCP bằng mật khẩu từ `.env`. Volume cũ giữ mật khẩu cũ; `POSTGRES_PASSWORD` chỉ khởi tạo DB khi volume mới. Dùng cấu hình đúng của DB hiện có hoặc đổi mật khẩu trong DB có chủ đích; không xóa volume để sửa lỗi nếu cần giữ dữ liệu. |
| `/api/health` tốt nhưng `/api/health/deps` trả 503 | Kiểm tra `docker compose logs --tail 100 ai-service`, checkpoint và `/health`; backend gọi `ai-service:8000`. |
| Smoke healthy nhưng dự đoán lỗi | Xem log `ai-service`, mapping trong checkpoint và response `/predict`; health chỉ xác nhận model đã nạp. |
| `up --wait` hết thời gian | Xem `docker compose ps` và log của dịch vụ chưa healthy trước khi tăng thời gian chờ. |

Xem thêm [Docker và pipeline CI](docker_pipeline.md) để hiểu phạm vi kiểm tra
tự động. Tài liệu này mô tả cách chạy theo cấu hình nguồn; không phải báo cáo
một lần smoke hoặc inference đã được kiểm chứng.
