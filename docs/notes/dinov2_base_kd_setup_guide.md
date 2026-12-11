# Hướng dẫn Setup & Sử dụng Model `dinov2-base-kd` (`AGRI-222`)

Tài liệu này hướng dẫn thành viên nhóm pull nhánh `AGRI-222-model-version` về, chuẩn bị checkpoint `dinov2_base_kd.pth`, build & khởi chạy Docker Compose và kiểm tra hệ thống.

---

## 1. Thông tin mô hình

| Thuộc tính | Giá trị |
|---|---|
| `AGRIVISION_MODEL_VERSION` (mặc định) | `dinov2-base-kd` |
| Kiến trúc | `Dinov2BaseKdNet` (`ViTFoundationV9_1`, backbone `vit_base_patch14_reg4_dinov2.lvd142m`, `use_cosine=True`) |
| Kích thước ảnh đầu vào | `392×392` (`AspectPadResize`, nền đệm `(124, 116, 104)`) |
| Tham số suy luận | 2× horizontal flip TTA, `PLANT_GATE_WEIGHT = 1.6`, `tau_plant = 0.7` |
| Phạm vi đầu ra | 10 lớp bệnh/khỏe Cà chua (`Ca_chua`) + từ chối ngoài phạm vi (`422 UNSUPPORTED_SPECIES`) |
| Thư mục checkpoint | `ai/models/checkpoints/dino_base_kd/dinov2_base_kd.pth` (~332.8 MB) |
| Nguồn HuggingFace (ghim revision) | `FOEHT/dinov2_base_kd` @ `11a3a387dabad379d7d336c68ac846ec7a0f3252` |
| SHA-256 bắt buộc | `255c75d9e26e932580259f45903e03abf3703f59fd6019fbc9445239b7b7e5b4` |
| Rollback về `gsmocnn-v8` | Đặt `AGRIVISION_MODEL_VERSION=gsmocnn-v8` trong `.env` (không cần sửa code hay rebuild image) |

---

## 2. Yêu cầu trước khi bắt đầu

- Đã cài **Docker Desktop** (Linux containers) và **Git**.
- Đã có file `.env` ở thư mục gốc (nếu chưa có: `Copy-Item .env.example .env` và điền `POSTGRES_PASSWORD`, `JWT_SECRET`, cấu hình R2/SMTP). Không commit `.env`.

---

## 3. Các bước Setup từ đầu (PowerShell — thư mục gốc repo)

### Bước 1: Pull nhánh mới nhất

```powershell
git fetch origin
git checkout AGRI-222-model-version
git pull --ff-only
```

### Bước 2: Tải hoặc đặt file checkpoint `dinov2_base_kd.pth` & xác thực SHA-256

> File `.pth` (~333 MB) không lưu trong Git (`ai/models/` bị ignore). `ai-service` kiểm tra đúng SHA-256 khi khởi động; sai hoặc thiếu file sẽ khiến `/health` trả `503 MODEL_UNAVAILABLE`.

**Cách A — Tải tự động qua script (khuyến nghị, tự động tải từ HuggingFace `FOEHT/dinov2_base_kd` và kiểm tra SHA-256):**

```powershell
# Trên Windows PowerShell (dùng Git Bash để tránh trỏ nhầm WSL):
& "$(Split-Path (Split-Path (Get-Command git).Source))\bin\bash.exe" .github/scripts/download_dinov2_base_kd.sh
```

```bash
# Trên Linux / macOS / Git Bash:
bash .github/scripts/download_dinov2_base_kd.sh
```

**Cách B — Đặt file thủ công:**
1. Tạo thư mục `ai/models/checkpoints/dino_base_kd/` nếu chưa có.
2. Copy file `dinov2_base_kd.pth` vào `ai/models/checkpoints/dino_base_kd/dinov2_base_kd.pth`.
3. Kiểm tra SHA-256:

```powershell
(Get-FileHash ai/models/checkpoints/dino_base_kd/dinov2_base_kd.pth -Algorithm SHA256).Hash.ToLower()
# Kết quả bắt buộc:
# 255c75d9e26e932580259f45903e03abf3703f59fd6019fbc9445239b7b7e5b4
```

### Bước 3: Kiểm tra cấu hình `.env`

Mặc định `docker-compose.yml` đã đặt `AGRIVISION_MODEL_VERSION=${AGRIVISION_MODEL_VERSION:-dinov2-base-kd}`.
Nếu `.env` cục bộ của bạn đang có dòng `AGRIVISION_MODEL_VERSION=` cũ (ví dụ `convnext-tiny-v1.4` hoặc `pmjdm-gsmocnn-v2`), hãy cập nhật lại thành:

```env
AGRIVISION_MODEL_VERSION=dinov2-base-kd
```

### Bước 4: Build lại image & áp dụng migration (nếu DB chưa lên `TomatoOnlyCatalog`)

```powershell
docker compose build backend frontend ai-service
docker compose up -d --wait --wait-timeout 120 postgres
docker compose run --rm --no-deps backend --migrate
```

*(Nếu máy bạn vừa mới pull từ nhánh cũ trước `AGRI-200`, hãy backup DB trước khi chạy `--migrate` và nạp nội dung danh mục cà chua theo `.agents/commands/database.md`.)*

### Bước 5: Khởi động toàn bộ hệ thống

```powershell
docker compose up -d --wait --wait-timeout 180
docker compose ps --all
```

Cả 4 container (`postgres`, `ai-service`, `backend`, `frontend`) phải ở trạng thái `healthy`.

---

## 4. Kiểm tra sau khi khởi động

```powershell
# 1. Kiểm tra health các dịch vụ
Invoke-RestMethod http://localhost:8000/health -TimeoutSec 20
Invoke-RestMethod http://localhost:5080/api/health -TimeoutSec 20
Invoke-RestMethod http://localhost:5080/api/health/deps -TimeoutSec 20
Invoke-RestMethod http://localhost:3000/api/health -TimeoutSec 20

# 2. Kiểm tra suy luận thật trên ảnh lá cà chua (trả 200, modelVersion = "dinov2-base-kd")
curl.exe -s -F "image=@frontend/src/assets/diagnosis/ca_chua_chay_la_som.jpg;type=image/jpeg" http://localhost:8000/v1/predictions

# 3. Kiểm tra ảnh ngoài phạm vi (lá lúa -> trả HTTP 422 UNSUPPORTED_SPECIES)
curl.exe -s -w "`nHTTP:%{http_code}`n" -F "file=@frontend/src/assets/banner-leaves/rice-leaf-cutout.png;type=image/png" http://localhost:8000/predict
```

Mở giao diện web tại `http://localhost:3000` và thử tải ảnh lá cà chua để xác nhận toàn bộ luồng Frontend → Backend → AI Service.

---

## 5. Rollback nhanh về `gsmocnn-v8` (khi cần)

1. Đảm bảo đã có 3 file `gsmo.pth`, `pmjdm_inspired.pth`, `ensemble.json` trong `ai/models/checkpoints/gsmocnn-v8/` (có thể tải bằng `.github/scripts/download_gsmocnn_v8.sh`).
2. Đổi trong `.env`:
   ```env
   AGRIVISION_MODEL_VERSION=gsmocnn-v8
   ```
3. Khởi động lại `ai-service`:
   ```powershell
   docker compose up -d --wait ai-service
   ```

---

## 6. Chạy kiểm thử tự động (Python)

```powershell
$env:PYTHONPATH="."
# Unit & HTTP integration tests (không cần checkpoint thật)
python -m unittest ai.tests.unit.inference.test_dinov2_base_kd ai.tests.integration.test_inference_service -v

# Real-checkpoint acceptance tests (cần file dinov2_base_kd.pth thật)
python -m unittest ai.tests.checkpoint.test_dinov2_base_kd_checkpoint -v
```
