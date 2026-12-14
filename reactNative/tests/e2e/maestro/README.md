# AgriVision Mobile E2E Suite (Maestro)

Bộ kiểm thử E2E tự động chuẩn cho ứng dụng React Native / Expo (`reactNative/`) sử dụng **[Maestro](https://maestro.mobile.dev/)** — thư viện E2E chính thức được Expo khuyến nghị (không cần patch native build, hỗ trợ Android/iOS, Expo Go và standalone dev/preview build).

## Cấu trúc thư mục

```text
tests/e2e/maestro/
├── config.yaml                         # Thứ tự chạy & phạm vi workspace Maestro
├── fixtures/                           # Ảnh JPEG mẫu cho luồng chẩn đoán AI thật (11, 15)
│   ├── tomato_leaf_sample.jpg
│   └── non_tomato_sample.jpg
├── subflows/                           # Subflow dùng lại (launch, welcome, login, tab nav, gallery picker)
│   ├── launch_guest_session.yaml
│   ├── launch_authenticated_session.yaml
│   ├── assert_welcome_screen.yaml
│   ├── open_login_screen.yaml
│   ├── navigate_tab.yaml
│   └── pick_latest_gallery_photo.yaml
└── flows/                              # 15 luồng E2E (MOB-E2E-01 .. MOB-E2E-15)
    ├── 01_startup_welcome_guest.yaml
    ├── 02_guest_diagnosis_trial.yaml
    ├── 03_auth_login_validation.yaml
    ├── 04_auth_forgot_password.yaml
    ├── 05_auth_guest_catalog_gate.yaml
    ├── 06_authenticated_home_tabs.yaml
    ├── 07_history_and_detail.yaml
    ├── 08_agricultural_profiles.yaml
    ├── 09_catalog_browse_search.yaml
    ├── 10_account_notifications.yaml
    ├── 11_diagnosis_real_ai.yaml
    ├── 12_history_detail_and_delete.yaml
    ├── 13_catalog_detail_and_bookmarks.yaml
    ├── 14_account_help_profile_edit_notifications.yaml
    └── 15_diagnosis_error_and_logout.yaml
```

## Phạm vi luồng kiểm thử

| ID | File | Tags | Yêu cầu phiên | Nội dung kiểm thử |
|---|---|---|---|---|
| `MOB-E2E-01` | `01_startup_welcome_guest.yaml` | `smoke`, `guest`, `p0` | Guest (cold start) | Khởi động khách → màn Chào mừng → Cài đặt thiết bị → quay lại |
| `MOB-E2E-02` | `02_guest_diagnosis_trial.yaml` | `smoke`, `guest`, `diagnosis`, `p0` | Guest (cold start) | Chào mừng → Dùng thử quét AI (`Quét lá AI`) → kiểm khung chụp / quyền camera → quay lại |
| `MOB-E2E-03` | `03_auth_login_validation.yaml` | `smoke`, `auth`, `guest`, `p0` | Guest (cold start) | Đăng nhập / Đăng ký: kiểm tương tác mật khẩu, đổi mã CAPTCHA, báo lỗi CAPTCHA rỗng, lỗi mật khẩu không khớp & điều khoản |
| `MOB-E2E-04` | `04_auth_forgot_password.yaml` | `auth`, `guest`, `p1` | Guest (cold start + API) | Quên mật khẩu: validate rỗng/sai định dạng → gửi email QA tổng hợp → màn `Kiểm tra email` → đổi email → quay lại đăng nhập |
| `MOB-E2E-05` | `05_auth_guest_catalog_gate.yaml` | `smoke`, `auth`, `guest`, `p1` | Guest (cold start) | Khách bấm `Tra cứu bệnh lá` bị điều hướng sang màn Đăng nhập trước khi vào danh mục |
| `MOB-E2E-06` | `06_authenticated_home_tabs.yaml` | `authenticated`, `navigation`, `p0` | User đã đăng nhập | Trang chủ + điều hướng qua đủ 5 tab (`Trang chủ`, `Tra cứu`, `Chẩn đoán`, `Lịch sử`, `Tài khoản`) |
| `MOB-E2E-07` | `07_history_and_detail.yaml` | `authenticated`, `history`, `p1` | User đã đăng nhập | Tab Lịch sử → mở/đóng `FilterSheet` → kiểm trạng thái rỗng/danh sách |
| `MOB-E2E-08` | `08_agricultural_profiles.yaml` | `authenticated`, `profiles`, `p1` | User đã đăng nhập + API | Hồ sơ nông nghiệp CRUD đầy đủ: validate tên rỗng, cảnh báo `Bỏ thay đổi?`, tạo mới, sửa, và dọn dẹp xóa hồ sơ tổng hợp |
| `MOB-E2E-09` | `09_catalog_browse_search.yaml` | `authenticated`, `catalog`, `p1` | User đã đăng nhập | Tra cứu: tìm kiếm (`Cà chua`), tìm không có kết quả, mở danh mục Bệnh / Tài liệu / Thuốc / Đã lưu |
| `MOB-E2E-10` | `10_account_notifications.yaml` | `authenticated`, `account`, `notifications`, `p1` | User đã đăng nhập | Tài khoản → Thông tin cá nhân / Bảo mật → Hộp thư Thông báo (kèm chế độ chọn nhiều nếu có mục) → nút Đăng xuất |
| `MOB-E2E-11` | `11_diagnosis_real_ai.yaml` | `authenticated`, `diagnosis`, `ai`, `p1` | User đã đăng nhập + AI API | Đẩy ảnh lá cà chua mẫu (`addMedia`) → chọn thư viện → Xem trước & xác nhận khung → chạy AI DINOv2 thật → kiểm tra kết quả |
| `MOB-E2E-12` | `12_history_detail_and_delete.yaml` | `authenticated`, `history`, `p1` | User đã đăng nhập + lịch sử từ bài 11 | Mở kết quả chẩn đoán mới nhất trong Lịch sử → xem chi tiết → xóa kết quả → xác nhận hoàn tác |
| `MOB-E2E-13` | `13_catalog_detail_and_bookmarks.yaml` | `authenticated`, `catalog`, `bookmarks`, `p1` | User đã đăng nhập | Mở chi tiết Cây trồng (`Cà chua`) → bấm Lưu → kiểm tra trong `Đã lưu` → mở lại & bấm Bỏ lưu |
| `MOB-E2E-14` | `14_account_help_profile_edit_notifications.yaml` | `authenticated`, `account`, `support`, `notifications`, `p1` | User đã đăng nhập + API | Mở Trợ giúp (FAQ + Điều khoản) → sửa & khôi phục tên hiển thị → kiểm tra & đánh dấu đã đọc Thông báo |
| `MOB-E2E-15` | `15_diagnosis_error_and_logout.yaml` | `authenticated`, `diagnosis`, `error-recovery`, `logout`, `p1` | User đã đăng nhập + AI API | Gửi ảnh không phải cà chua kiểm tra lỗi API & giữ nguyên ảnh khi quay lại → Đăng xuất sạch về màn Chào mừng |

## Ranh giới bảo mật & dữ liệu thử nghiệm

- **Không bypass CAPTCHA / Auth:** Theo quy chuẩn `TESTING.md` §9, ứng dụng và suite E2E **không** thêm cờ tắt CAPTCHA và không tự giải CAPTCHA.
  - Nhóm `guest` (`MOB-E2E-01`..`05`) chạy tự động hoàn toàn từ trạng thái sạch (`clearState: true`).
  - Nhóm `authenticated` (`MOB-E2E-06`..`15`) giữ nguyên phiên SecureStore đã đăng nhập sẵn bằng tài khoản QA trên thiết bị/emulator (`clearState: false`), và xác nhận `shell-tab-bar` + `home-screen` ngay đầu flow. Lưu ý `MOB-E2E-12` xóa bản ghi lịch sử mới nhất (nên chạy sau `MOB-E2E-11`), còn `MOB-E2E-15` mang tag `logout` và đăng xuất ở cuối flow.
  - Các bước nhập mã OTP / khôi phục mật khẩu từ hộp thư thật chạy qua suite tích hợp có SMTP giả (`pnpm.ps1 test:password-recovery:integration`) hoặc kiểm thử tương tác có người dùng.
- **Dữ liệu tổng hợp & ảnh mẫu:** `MOB-E2E-08` tạo hồ sơ có tiền tố `E2E Vuon Ca Chua` và tự xóa ở cuối flow; `MOB-E2E-11` / `MOB-E2E-15` dùng 2 ảnh mẫu trong `fixtures/` (`tomato_leaf_sample.jpg`, `non_tomato_sample.jpg`); `MOB-E2E-14` đổi tên hiển thị rồi khôi phục lại qua biến tùy chọn `QA_TEMP_NAME` / `QA_RESTORE_NAME` (mặc định trung tính `AgriVision QA` / `AgriVision User`). Chỉ chạy trên API/DB phát triển hoặc QA dùng một lần, không chạy trên tài khoản thật.

## Cài đặt môi trường chạy thật

1. **Cài Java 17+** (yêu cầu bởi Maestro CLI).
2. **Cài Android SDK Platform-Tools (`adb`)** và mở Android Emulator hoặc cắm điện thoại Android bật USB Debugging (hoặc iOS Simulator trên macOS).
3. **Cài Maestro CLI:**
   - macOS / Linux / WSL:
     ```bash
     curl -Ls "https://get.maestro.mobile.dev" | bash
     ```
   - Windows (PowerShell / Scoop / WSL): tải bản phát hành chính thức từ [maestro.mobile.dev](https://maestro.mobile.dev) và thêm `maestro` vào `PATH`.
4. **Kiểm tra sẵn sàng** từ thư mục `reactNative/`:
   ```powershell
   .\pnpm.ps1 test:e2e:maestro:check
   ```

## Cách chạy

Từ thư mục `reactNative/` (dùng `.\pnpm.ps1` trên Windows):

### 1. Kiểm tra hợp đồng suite (không cần thiết bị / chạy được trên CI)

```powershell
.\pnpm.ps1 test:e2e:maestro:validate
```

Lệnh này kiểm tra cấu trúc YAML của toàn bộ flows/subflows, xác nhận mọi `id:` trong Maestro đều tồn tại tương ứng dưới dạng `testID` trong `src/`, không có thông tin đăng nhập cứng hay bypass CAPTCHA, và kiểm tra runner `--dry-run`.

### 2. Chạy trên thiết bị / Emulator

Nếu dùng **Expo Go** qua USB Android:

```powershell
adb reverse tcp:8081 tcp:8081
adb reverse tcp:5080 tcp:5080
$env:MAESTRO_APP_ID = 'host.exp.exponent'
$env:MAESTRO_EXPO_URL = 'exp://127.0.0.1:8081'
```

Nếu dùng **standalone dev/preview build**:

```powershell
$env:MAESTRO_APP_ID = '<android-application-id-or-ios-bundle-id>'
$env:MAESTRO_EXPO_URL = ''
```

Chạy các bộ kiểm thử (báo cáo JUnit mặc định xuất ra `dist/maestro-report/`, đã nằm trong `.gitignore`):

```powershell
# Bộ smoke nhanh (guest P0/P1)
.\pnpm.ps1 test:e2e:maestro:smoke

# Bộ smoke + tự động quay video MP4 qua scrcpy (chạy được cả trên máy không có /system/bin/screenrecord)
.\pnpm.ps1 test:e2e:maestro:smoke:record -- --device <ip:port> --expo-url "exp://<pc-ip>:8081?__expo_disable_fab=1&__expo_disable_auto_launch=1&__expo_disable_onboarding=1"

# Chiếu live màn hình điện thoại lên PC + tự quay video MP4 trong khi chạy Maestro Studio
.\pnpm.ps1 test:e2e:maestro:mirror -- --device <ip:port>

# Toàn bộ luồng Guest (cold start hoặc warm-start nhanh)
.\pnpm.ps1 test:e2e:maestro:guest
.\pnpm.ps1 test:e2e:maestro:guest:fast

# Toàn bộ luồng Authenticated (cần đăng nhập tài khoản QA trước trên thiết bị; bản :fast giữ app mở & bỏ tag logout)
.\pnpm.ps1 test:e2e:maestro:auth
.\pnpm.ps1 test:e2e:maestro:auth:fast

# Chạy siêu nhanh qua cáp USB (tự chọn máy USB + tự chạy adb reverse 8081/5080 + warm-start)
.\pnpm.ps1 test:e2e:maestro:usb:smoke
.\pnpm.ps1 test:e2e:maestro:usb:guest
.\pnpm.ps1 test:e2e:maestro:usb:auth

# Cài & chạy Android Emulator x86_64 portable trên ổ D: (nằm trong .tools/ được gitignore, không tốn ổ C:)
.\pnpm.ps1 emulator:setup
.\pnpm.ps1 emulator:start
.\pnpm.ps1 test:e2e:maestro:emu:smoke
.\pnpm.ps1 test:e2e:maestro:emu:guest
.\pnpm.ps1 test:e2e:maestro:emu:auth
.\pnpm.ps1 emulator:stop

# Chạy song song trên nhiều thiết bị cùng lúc (ví dụ Emulator + điện thoại USB)
.\pnpm.ps1 test:e2e:maestro -- --suite guest --warm-start --shards 2

# Chạy 1 flow cụ thể hoặc xuất HTML report
.\pnpm.ps1 test:e2e:maestro -- --flow tests/e2e/maestro/flows/01_startup_welcome_guest.yaml --format html

# Mở Maestro Studio Desktop (UI mode trực quan — tự truyền ANDROID_HOME/adb từ .tools/)
.\pnpm.ps1 test:e2e:maestro:ui

# Tạo và mở trang HTML Storyboard / Slideshow từ toàn bộ ảnh takeScreenshot gần nhất
.\pnpm.ps1 test:e2e:maestro:gallery

# Kiểm tra trạng thái Maestro CLI, ADB và thiết bị đang kết nối
.\pnpm.ps1 test:e2e:maestro:check

# Xem trước lệnh Maestro mà không thực thi
.\pnpm.ps1 test:e2e:maestro -- --suite smoke --dry-run
```

### 3. Lưu ý khi dùng Maestro Studio Desktop (UI mode & Recording)

- **Tránh lỗi `Streaming failed (Failed to run adb at adb.exe)`:** Khi mở **Maestro Studio Desktop** trực tiếp từ biểu tượng Windows, cần đặt `ANDROID_HOME=D:\AgriAI\reactNative\.tools\android-sdk` và thêm `D:\AgriAI\reactNative\.tools\platform-tools` vào User `PATH` của Windows (sau đó khởi động lại Maestro Studio).
- **Tránh lỗi `Recording unavailable`:** Khung quay video tích hợp của Maestro Studio cần lệnh `/system/bin/screenrecord` trên thiết bị Android. Hãy chạy trên **Android Emulator** (`.\pnpm.ps1 emulator:start` → chọn `emulator-5554`) hoặc máy Android hỗ trợ `screenrecord`; một số máy OEM (ví dụ OPPO A17k) đã gỡ `screenrecord` khỏi ROM (trên các máy đó dùng `.\pnpm.ps1 test:e2e:maestro:smoke:record` hoặc `test:e2e:maestro:mirror` qua `scrcpy`).
- **Giới hạn thời lượng video:** `adb screenrecord` mặc định giới hạn tối đa **180 giây/video**, nên khi quay trên Studio hãy chạy từng flow hoặc nhóm nhỏ (như `smoke`) rồi chờ bài test kết thúc hoàn toàn để tải file `.mp4`.
