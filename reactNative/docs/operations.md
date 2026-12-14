# Tài liệu vận hành AgriVision Mobile

Tài liệu này hướng dẫn vận hành ứng dụng di động **AgriVision React Native** (`reactNative/`) trong môi trường phát triển, kiểm thử thiết bị thật/emulator, kết nối backend + SignalR realtime và xử lý sự cố thường gặp.

> **Phạm vi:** Ứng dụng mobile phục vụ vai trò **Guest** và **User** (không có khu vực Admin trên mobile), chẩn đoán 1 ảnh lá cà chua mỗi lượt, không chạy suy luận AI trên thiết bị. Tài liệu này không thay thế quy trình phát hành lên Google Play / App Store (EAS/signing chưa được cấu hình).

---

## 1. Môi trường & Runtime cục bộ

- **Stack:** Expo 58, React Native 0.88.1, React 19.3.0, TypeScript strict, Expo Router, Uniwind / Gluestack UI v5.
- **Runtime Windows:** Luôn chạy lệnh qua launcher `.\reactNative\pnpm.ps1` (từ root repo) hoặc `.\pnpm.ps1` (từ thư mục `reactNative/`).
  - Launcher tự tải và sử dụng **Node 24.22.3** (kiểm SHA-256) và **pnpm 10.34.5** vào `reactNative/.tools/` (được Git ignore).
  - Không thay đổi Node/npm mặc định của hệ thống, không chạy `nvm use`, `corepack enable` hay cài đặt global.
- **Cài đặt phụ thuộc khóa phiên bản:**

```powershell
.\reactNative\pnpm.ps1 install --frozen-lockfile
```

- **Kiểm tra cách ly runtime (tùy chọn):**

```powershell
.\reactNative\tests\tooling\LocalRuntime.Tests.ps1
```

---

## 2. Cấu hình biến môi trường

Sao chép `reactNative/.env.example` sang `reactNative/.env.local` (đã được Git ignore):

```powershell
Copy-Item reactNative\.env.example reactNative\.env.local
```

| Biến | Bắt buộc | Mô tả |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | Khi gọi API thật | Origin của ASP.NET Core API mà thiết bị truy cập được, **không** kèm hậu tố `/api` (ví dụ `http://127.0.0.1:5080` qua `adb reverse`, `http://10.0.2.2:5080` trên Android Emulator, hoặc `https://<domain>` ở bản phát hành). |
| `EXPO_PUBLIC_SUPPORT_EMAIL` | Không | Email hỗ trợ công khai dùng cho nút **Soạn phản hồi**. Để trống sẽ mở trình chia sẻ mặc định của thiết bị. |

**Quy tắc bảo mật:**
- Mọi biến `EXPO_PUBLIC_*` đều được nhúng công khai vào JS bundle — **tuyệt đối không** đặt secret, JWT key, R2 key hay mật khẩu vào đây.
- Bản phát hành (release) bắt buộc dùng `https://`. Chỉ cho phép `http://` khi phát triển nội bộ.
- Sau khi sửa `.env.local`, phải khởi động lại Metro (`--clear` nếu cần) để nhận giá trị mới.

---

## 3. Khởi chạy hệ thống phụ thuộc (Backend, DB, AI)

Mobile kết nối trực tiếp tới ASP.NET Core Web API (mặc định cổng host `5080`). Khởi chạy stack từ thư mục gốc repo:

```powershell
docker compose up -d --wait --wait-timeout 120 postgres
docker compose run --rm --no-deps backend --migrate
docker compose up -d --wait --wait-timeout 180
```

Kiểm tra nhanh sức khỏe backend trước khi mở app:

```powershell
Invoke-RestMethod http://127.0.0.1:5080/api/health
```

- **Kho ảnh riêng tư (Cloudflare R2):** Ảnh chẩn đoán của tài khoản đăng nhập được tải có xác thực qua `/api/predictions/{id}/images/{imageId}` và hết hạn sau 30 ngày.
- **Mô hình AI mặc định:** FastAPI dùng `DINOv2-Base KD` cho 10 lớp lá cà chua (ảnh ngoài phạm vi trả `422 UNSUPPORTED_SPECIES`; thiếu checkpoint trả `503 MODEL_UNAVAILABLE`). Xem [hướng dẫn Docker](../../docs/notes/docker_run_guide.md) và [setup DINOv2-Base KD](../../docs/notes/dinov2_base_kd_setup_guide.md).

---

## 4. Khởi chạy ứng dụng & Kết nối thiết bị

### 4.1. Khởi động Metro bundler

```powershell
.\reactNative\pnpm.ps1 start
# Hoặc xóa cache Metro khi đổi env/asset/font:
.\reactNative\pnpm.ps1 start --clear
```

### 4.2. Android thật qua USB (khuyến nghị)

`127.0.0.1` trên điện thoại trỏ về chính điện thoại, không phải máy tính. Sau mỗi lần cắm/rút cáp hoặc khởi động lại ADB, chạy lại lệnh reverse cổng cho cả Metro và Backend:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb -d reverse tcp:8081 tcp:8081
& $adb -d reverse tcp:5080 tcp:5080
& $adb -d reverse --list
```

*(Nếu chạy Metro ở cổng khác như `8096`, thay `8081` bằng cổng đang chạy.)*

Đặt trong `reactNative/.env.local`:

```env
EXPO_PUBLIC_API_URL=http://127.0.0.1:5080
```

### 4.3. Android Emulator

Android Emulator truy cập máy host qua địa chỉ `10.0.2.2`:

```env
EXPO_PUBLIC_API_URL=http://10.0.2.2:5080
```

Khởi chạy Android Emulator portable (cài trong `reactNative/.tools/`, không tốn ổ C) hoặc mở trực tiếp app:

```powershell
.\reactNative\pnpm.ps1 emulator:setup   # Chỉ cần chạy 1 lần đầu
.\reactNative\pnpm.ps1 emulator:start
.\reactNative\pnpm.ps1 android
.\reactNative\pnpm.ps1 emulator:stop
```

### 4.4. Điện thoại thật qua mạng LAN / iOS Simulator

- **LAN:** Dùng IP LAN của máy chạy backend (`EXPO_PUBLIC_API_URL=http://<LAN-IP>:5080`), đảm bảo điện thoại và máy tính cùng mạng Wi-Fi và Windows Firewall cho phép inbound cổng `5080` và cổng Metro.
- **iOS:** Cần macOS + Xcode (`./pnpm.ps1 ios`).

---

## 5. Vận hành đồng bộ Realtime (SignalR) & Phiên đăng nhập

- **Endpoint:** Backend phát sự kiện qua SignalR hub `/api/session-events` (`SessionEventsHub.cs`) và EF Core `DataChangeInterceptor.cs` (không cần migration DB mới).
- **Client mobile:** `src/lib/realtime/signalrLongPolling.ts` + `src/features/realtime/RealtimeEventsProvider.tsx` sử dụng **LongPolling** (zero native dependency), tự kết nối khi người dùng đăng nhập và tự đồng bộ lại khi app quay về foreground.
- **Các nhóm sự kiện (`DataChanged`):**
  - `user:{userId}`: làm mới dữ liệu theo người dùng trên các màn Home, History, Profiles, Notifications và Account.
  - `catalog`: làm mới dữ liệu danh mục khi quản trị viên cập nhật cây/bệnh/thuốc.
  - `SessionRevoked`: tự động thu hồi phiên trên mobile ngay lập tức, xóa token trong SecureStore và điều hướng về màn đăng nhập.

---

## 6. Kiểm tra định kỳ & Trước khi bàn giao

Chạy tuần tự từ thư mục gốc repo:

```powershell
.\reactNative\pnpm.ps1 run typecheck
.\reactNative\pnpm.ps1 run lint
.\reactNative\pnpm.ps1 test:coverage
.\reactNative\pnpm.ps1 test:integration:local
.\reactNative\pnpm.ps1 test:e2e:maestro:validate
.\reactNative\pnpm.ps1 exec expo install --check
.\reactNative\pnpm.ps1 dlx expo-doctor
.\reactNative\pnpm.ps1 run export:android
.\reactNative\pnpm.ps1 run export:ios
```

- **Chi tiết toàn bộ bộ test (Unit/Component/Integration/Maestro E2E):** Xem [reactNative/tests/README.md](../tests/README.md) và [reactNative/tests/e2e/maestro/README.md](../tests/e2e/maestro/README.md).

- **Lưu ý về bundle export:** `export:android` và `export:ios` chỉ kiểm tra việc đóng gói JS/Hermes bundle, không tạo APK/IPA và không thay thế kiểm thử trên thiết bị thật.
- **Kiểm thử danh mục có dữ liệu QA cô lập:**
  - Khởi tạo môi trường QA tạm (không chạm DB chính): `.\reactNative\pnpm.ps1 exec python tests/integration/catalog_qa_environment.py start`
  - Luôn dọn sau khi kiểm thử: `.\reactNative\pnpm.ps1 exec python tests/integration/catalog_qa_environment.py stop --state <path-to-state.json>`
- **Native build cục bộ (khi có Android SDK/JDK hoặc macOS/Xcode):** `.\reactNative\pnpm.ps1 run:android` hoặc `.\reactNative\pnpm.ps1 run:ios`. Thư mục `android/` và `ios/` sinh ra nằm trong `.gitignore`.

---

## 7. Xử lý sự cố thường gặp (Troubleshooting)

| Triệu chứng | Nguyên nhân phổ biến | Cách khắc phục |
|---|---|---|
| `Network request failed` khi đăng nhập / tải dữ liệu | Thiết bị không tới được `EXPO_PUBLIC_API_URL` hoặc mất `adb reverse` sau khi rút cáp | Kiểm tra backend (`http://127.0.0.1:5080/api/health`), chạy lại `adb -d reverse tcp:5080 tcp:5080`, rồi bấm **Thử lại** trên app. |
| Màn hình vẫn giữ cấu hình `.env.local` cũ | Metro cache chưa nạp lại biến môi trường | Dừng Metro và chạy `.\reactNative\pnpm.ps1 start --clear`. |
| Ảnh chẩn đoán không hiển thị (hiện placeholder) | Ảnh đã quá hạn 30 ngày trên R2, thiếu cấu hình R2 ở backend, hoặc token phiên hết hạn | Kiểm tra biến `R2_*` của backend và trạng thái đăng nhập; nếu ảnh đã hết hạn thì lịch sử vẫn giữ nhưng ảnh không còn. |
| Chẩn đoán trả `422 UNSUPPORTED_SPECIES` | Ảnh không thuộc phạm vi 10 lớp lá cà chua của DINOv2-Base KD | Chụp rõ lá cà chua ở điều kiện đủ sáng, đúng chủ thể. |
| Chẩn đoán trả `503 MODEL_UNAVAILABLE` | Chưa tải checkpoint AI trên máy chạy backend/AI service | Chạy script `.github/scripts/download_dinov2_base_kd.sh` và khởi động lại `ai-service`. |
| Tự động đăng xuất (`401` / `SessionRevoked`) | Phiên hết hạn hoặc bị thu hồi từ web/admin | Đăng nhập lại; token cũ đã tự động được xóa khỏi SecureStore. |
| Không mở được camera hoặc thư viện ảnh | Chưa cấp quyền Camera / Media Library trên Android/iOS | Cấp quyền trong phần Cài đặt ứng dụng của thiết bị rồi mở lại tab Quét. |
| Realtime không tự làm mới sau khi thay đổi ở web | Backend chưa build bản mới có `DataChangeInterceptor` hoặc bị chặn kết nối tới `/api/session-events` | Rebuild container backend (`docker compose up -d --build --no-deps backend`) và kiểm tra log backend. |

---

## 8. Tài liệu liên quan

- [Tổng quan Mobile (`reactNative/README.md`)](../README.md)
- [Kiến trúc Mobile (`architecture.md`)](architecture.md)
- [Hướng dẫn phát triển (`development.md`)](development.md)
- [Hướng dẫn lệnh nhanh (`.agents/commands/mobile.md`)](../../.agents/commands/mobile.md)
- [Báo cáo kỹ thuật AGRI-199](../../docs/reports/AGRI-199/README.md)
