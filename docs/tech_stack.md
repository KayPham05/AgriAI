# Tech stack AgriVision AI

Tài liệu này phân biệt công nghệ đã có trong mã nguồn với thành phần dự kiến. Phiên bản ghi theo cấu hình repository; đây không phải danh sách dịch vụ đã triển khai lên staging.

## Đang dùng

| Phần | Công nghệ | Vai trò / trạng thái |
|---|---|---|
| Web | Next.js 16.3.6, React 19.2.0, TypeScript, Tailwind CSS 4, pnpm 10.34.5 | Giao diện và proxy API; cấu hình trong `frontend/package.json`. |
| Mobile | Expo 58, React Native 0.88.1, React 19.3.0, TypeScript, Expo Router, Uniwind, pnpm 10.34.5 | Ứng dụng di động Guest/User (chụp/chọn ảnh, chẩn đoán, lịch sử, hồ sơ, danh mục, đồng bộ realtime SignalR LongPolling); chạy cục bộ qua `reactNative/pnpm.ps1`. |
| Backend | ASP.NET Core Web API trên .NET 9, Entity Framework Core 9, Npgsql | API nghiệp vụ, truy cập PostgreSQL; cấu hình trong `backend/src/` và `backend/Dockerfile`. |
| Cơ sở dữ liệu | PostgreSQL 16 | Lưu dữ liệu ứng dụng; dùng trực tiếp `postgres:16-alpine` trong Compose. |
| AI ngoại tuyến | Python, PyTorch, torchvision, timm; kiến trúc ConvNeXt-Tiny | Mã huấn luyện, đánh giá và CLI inference trong `ai/`; cấu hình dataset v1.4, 59 lớp, chỉ dùng cho thí nghiệm và rollback, tách khỏi catalog dataset trong DB (chỉ còn 10 cặp cà chua từ AGRI-200). Báo cáo AGRI-21 ghi kết quả nội bộ, chưa xác nhận inference qua web. |
| Container | Docker Compose | Compose gốc chạy PostgreSQL, backend, frontend và FastAPI CPU; có thể chỉ khởi động service `postgres` từ root. |
| AI service | FastAPI phục vụ DINOv2-Base KD mặc định chỉ cho cà chua (rollback GSMOCNN v8) | `ai-service` trong Compose gốc và CI, checkpoint mặc định từ `ai/models/checkpoints/dino_base_kd` (`AGRIVISION_MODEL_VERSION=dinov2-base-kd`, rollback `gsmocnn-v8`) mount read-only; ảnh ngoài phạm vi trả `422 UNSUPPORTED_SPECIES`. CI tải model, kiểm checksum, assert `modelVersion` và gọi inference thật. |
| Kiểm thử và CI | xUnit/Testcontainers, Vitest, unittest/coverage.py, GitHub Actions | Kiểm tra backend, frontend, Python và Compose smoke. Coverage có ngưỡng tạm thời riêng cho từng phần. |

## Dự kiến hoặc chưa vận hành

| Phần | Công nghệ | Trạng thái |
|---|---|---|
| Staging | Dự kiến Docker Compose trên VPS | Chưa cấu hình CD hoặc Compose staging vì chưa dùng đến; bổ sung khi có nhu cầu triển khai. |

Nguồn cấu hình chính: [`frontend/package.json`](../frontend/package.json), [`reactNative/package.json`](../reactNative/package.json), [`backend/Directory.Build.props`](../backend/Directory.Build.props), [`backend/Dockerfile`](../backend/Dockerfile), [`ai/requirements.txt`](../ai/requirements.txt), [`docker-compose.yml`](../docker-compose.yml), [CI workflow](../.github/workflows/ci.yml).
