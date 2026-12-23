# AgriVision Mobile

Thư mục ứng dụng: `reactNative/` trong checkout hiện tại của dự án.

React Native trong `reactNative/`, khởi tạo cho **AGRI-199 — Initial Mobile App** từ main tại `b3b5d312d49beb3800c803fecfaeb137f000f2d9`.

## APK Android staging 1.1.0

Trong checkout dành cho staging, dùng `.env.staging.example` làm mẫu cho `.env` và điền Web OAuth client ID công khai của staging. Chạy `.\pnpm.ps1 exec expo prebuild --platform android --no-install` để đồng bộ cấu hình native, rồi `.\pnpm.ps1 exec .\android\gradlew.bat -p android :app:assembleRelease`.

**Nếu build trên Windows gặp lỗi như bản 1.1.0**, dùng lại thư mục `android/` đã tạo sau khi kiểm tra nhãn và phiên bản native. Bản này xuất riêng bundle Android bằng Expo, biên dịch bằng `hermesc` thành `index.android.bundle` và đổi đuôi ảnh welcome có nội dung JPEG thành `.jpg` trong tài nguyên tạm. Khi chạy lại `assembleRelease`, bỏ qua bước tạo bundle tự động bằng `-x :app:createBundleReleaseJsAndAssets` chỉ khi đã đặt bundle và tài nguyên vào đúng thư mục đầu ra của bước đó. Giữ nguyên ảnh nguồn.

**Kiểm tra APK** từ thư mục `reactNative/`. Python không tự đọc `.env`. Trong PowerShell, đặt biến bên dưới bằng đúng Web client ID đã dùng khi build và thay đường dẫn đến `aapt.exe`.

```powershell
$env:EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = '<Web client ID của staging>'
python tests/integration/verify_staging_apk.py android/app/build/outputs/apk/release/app-release.apk --aapt '<đường-dẫn-aapt.exe>'
```

Bản **AgriVision Staging** gọi `https://staging.tomari.id.vn`. Thiết bị cần quyền Cloudflare Access cho staging. Không nhúng cookie hoặc token vào APK. Dùng thiết bị QA riêng nếu đã cài cùng tên gói với chữ ký khác.

## Đăng nhập Google trên Android và iOS

Tạo bản dựng native theo [hướng dẫn Expo](https://docs.expo.dev/guides/google-authentication/). Expo Go và bản chưa cấu hình sẽ ẩn nút Google. Đăng nhập bằng mật khẩu vẫn hoạt động.

1. Trong `reactNative/.env`, đặt `EXPO_PUBLIC_API_URL` trỏ đến API và `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` bằng Web OAuth Client ID mà backend dùng trong `Google__ClientId`. Chỉ dùng ID công khai, không thêm client secret.
2. Dùng cùng dự án Google Cloud. Với Android, đặt `ANDROID_PACKAGE` theo tên gói đã đăng ký và đăng ký SHA-1 của chứng chỉ ký tương ứng cho từng bản dựng.
3. Với iOS, đặt `IOS_BUNDLE_IDENTIFIER` và `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` theo OAuth client iOS. `app.config.js` tự tạo URL scheme từ ID này.
4. Sau khi thêm SDK hoặc đổi cấu hình native, dựng lại bằng `.\pnpm.ps1 run:android` trên Windows hoặc `pnpm run:ios` trên macOS. Nếu đã tạo thư mục native, đồng bộ bằng Expo prebuild trước khi dựng lại.

Kiểm tra trên thiết bị Android và iOS với backend đã có AGRI-212:

- Dùng Gmail hoặc Google Workspace đã xác minh, trùng email của tài khoản User đang hoạt động. Kiểm tra backend liên kết Google với đúng tài khoản cũ và không tạo bản ghi trùng. Nếu email trước đó đã được AgriAI xác minh, mật khẩu cũ vẫn dùng được. Nếu chưa được xác minh, backend xóa mật khẩu cũ khi liên kết.
- Thử hủy chọn tài khoản, đăng nhập có và không có OTP, gửi lại mã và kiểm tra tùy chọn lưu phiên khi mở lại app.
- Sau khi đăng xuất khỏi tài khoản A, chọn tài khoản B và kiểm tra đúng hồ sơ B. Lặp lại việc chọn B sau khi A bị từ chối. Đảm bảo không có phiên A còn hoạt động trên ứng dụng.
- Khi API trả HTTP 400, kiểm tra thông báo cho phép thử lại hoặc chọn tài khoản khác, không suy đoán email đã có mật khẩu.

## Bắt đầu

Node **24.22.3** và pnpm **10.34.5** được chuẩn bị riêng trong `reactNative/.tools/` bằng launcher Windows. Không cần đổi Node mặc định, chạy nvm use, cài global pnpm hoặc corepack enable. Chạy trong reactNative:

```powershell
.\pnpm.ps1 install --frozen-lockfile
.\pnpm.ps1 start
```

Lần đầu cần mạng để tải bản Node portable chính thức (kiểm SHA256) và pnpm local; các lần sau dùng lại runtime. `.tools/` được Git bỏ qua. Launcher chỉ thay PATH/cache cho lệnh con rồi khôi phục khi thoát, kể cả khi lệnh lỗi. Lệnh `node` gõ trực tiếp vẫn dùng Node mặc định của máy; dùng launcher cho mọi lệnh mobile.

Expo Go cần tương thích SDK58. `.\pnpm.ps1 android` mở emulator/device; `.\pnpm.ps1 ios` cần macOS/iOS simulator. Thiết bị phải truy cập được Metro; localhost trên điện thoại không phải PC.

```powershell
.\pnpm.ps1 typecheck
.\pnpm.ps1 lint
.\pnpm.ps1 test
.\pnpm.ps1 test:coverage
.\pnpm.ps1 test:integration:local
.\pnpm.ps1 test:e2e:maestro:validate
.\pnpm.ps1 exec expo install --check
.\pnpm.ps1 dlx expo-doctor
.\pnpm.ps1 export:android
.\pnpm.ps1 export:ios
```

Export chỉ bundle JS, không tạo APK/IPA hoặc chứng minh native chạy được. `.\pnpm.ps1 run:android`/`.\pnpm.ps1 run:ios` sinh native project và build local; cần Android SDK/JDK hoặc macOS/Xcode. Generated android/ios được ignore. Chưa cấu hình EAS/signing/store ID giả.

## Cấu trúc

```text
reactNative/
  src/app/                  Expo Router: startup, tabs (home/catalog/diagnosis/history/account), detail & settings routes
  src/features/             onboarding, auth, home, catalog, diagnosis, history, profiles, notifications, account, support, realtime, gallery
  src/components/           UI primitives (ActionButton, TomatoPillButton, TextField, FilterSheet, ConfirmDialog...) & interactive swipe navigation
  src/lib/                  SecureStore session token & zero-dependency SignalR LongPolling client
  src/config/ hooks/ types/
  src/theme/                Tomato Glass & Botanical Vine tokens (`tokens.ts`, `tomatoGlass.ts`)
  assets/                   Brand mark, adaptive icons, bundled fonts & catalog reference images
  scripts/                  Portable Android Emulator, Maestro E2E runner & visual gallery scripts
  tests/                    Unit, component, integration & Maestro E2E (`MOB-E2E-01`..`15`)
  docs/                     architecture, development & operations
  pnpm.ps1                  Launcher Node 24 / pnpm riêng cho mobile
  .tools/                   Runtime & Android SDK/Emulator local, không đưa vào Git
  app.json                  Expo config
  package.json              Scripts & dependencies mobile riêng
  pnpm-lock.yaml            Mobile lockfile
```

Ứng dụng đã hoàn thiện các luồng Guest & User theo hệ thống thiết kế Tomato Glass / Botanical Vine (khởi động & khôi phục phiên, đăng nhập/đăng ký/OTP/quên mật khẩu, Trang chủ kèm thời tiết vườn & chẩn đoán gần đây, Tra cứu danh mục + Đã lưu hỗ trợ cả mục cục bộ và live UUID, Chẩn đoán lá cà chua bằng AI DINOv2-Base KD, Lịch sử kèm bộ lọc hồ sơ & hoàn tác xóa 6 giây, Hồ sơ nông nghiệp CRUD, Thông báo + đồng bộ SignalR realtime, Tài khoản/Cài đặt/Bảo mật 2FA/Xóa tài khoản).

Kiểm thử tự động hiện gồm **92 Jest suites / 554 tests** (`> 90%` coverage trên cả 4 chỉ số), **5 nhóm Node unit suites (`77` tests)**, **16 file integration**, và **15 Maestro E2E flows** (`MOB-E2E-01`..`15`). Xem chi tiết tại [Hướng dẫn kiểm thử](tests/README.md) và [Maestro E2E](tests/e2e/maestro/README.md).

## Nhánh mobile

Từ checkout sạch, thay Jira key thật:

```powershell
git switch -c AGRI-XXX-mobile-description AGRI-199-initial-mobile-app
```

Dùng nhánh này làm gốc/target tích hợp mobile, hạn chế tiếp xúc main. Không tự merge/push. [Quy tắc](AGENTS.md).

## API và dữ liệu

Khi có token, app gọi `GET /api/auth/me` của ASP.NET. Đặt origin thiết bị truy cập được qua `EXPO_PUBLIC_API_URL` theo `.env.example`. Release yêu cầu HTTPS. Chỉ đặt cấu hình công khai trong `EXPO_PUBLIC_*`.

Đặt địa chỉ email hỗ trợ công khai của dự án trong `EXPO_PUBLIC_SUPPORT_EMAIL` để nút **Soạn phản hồi** mở bản nháp gửi tới nhóm hỗ trợ. Khi để trống, người dùng chọn nơi chia sẻ mẫu phản hồi bằng trình chia sẻ của thiết bị.

### Android qua USB: nối cả Metro và backend

Nếu chạy preview AGRI-183 tại cổng 8096 và backend tại 5080, sau mỗi lần rút/cắm lại cáp hoặc khởi động lại ADB, chạy lại:

```powershell
$adbTool = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adbTool -d reverse tcp:8096 tcp:8096
& $adbTool -d reverse tcp:5080 tcp:5080
& $adbTool -d reverse --list
```

Đổi các cổng cho khớp tiến trình đang chạy. `EXPO_PUBLIC_API_URL=http://127.0.0.1:5080` trên điện thoại chỉ đến được backend máy tính khi mapping 5080 tồn tại. Việc Expo còn mở hoặc ảnh minh họa vẫn hiện không chứng minh API còn kết nối. Khi mất mapping, nối lại rồi bấm **Thử lại** trên màn lỗi.

Guest/User, một ảnh/lượt, không admin. Xác minh email đăng ký/self-delete phụ thuộc contract/backend, không làm giả trong scaffold. Xem [architecture](docs/architecture.md), [development](docs/development.md) và [tài liệu vận hành](docs/operations.md).

## Kiểm tra cách ly runtime

Chạy `.\tests\tooling\LocalRuntime.Tests.ps1` bằng PowerShell: kiểm Node24/npm local, exit code của lệnh lỗi, khôi phục PATH/cache/thư mục và giữ nguyên Node/npm mặc định cùng User/Machine PATH. Đây là test tooling thực thi tiến trình, chưa phải test nghiệp vụ hay native-device acceptance.

## Kiểm thử danh mục có dữ liệu QA

Helper `tests/integration/catalog_qa_environment.py start` tạo backend/DB PostgreSQL dùng tạm, xuất đường dẫn `state.json` vào `dist/catalog-qa/`. Chạy qua `pnpm.ps1 exec python`; cần Docker và image backend project đã có. Không seed DB project. Đặt `AGRI_CATALOG_QA_STATE` bằng đường dẫn đã xuất rồi chạy hai suite `catalogPublicApi.test.mjs` và `catalogPopulatedApi.test.mjs` bằng Node test runner, với `AGRI_CATALOG_API_URL` bằng origin QA đã xuất.

Luôn kết thúc bằng `pnpm.ps1 exec python tests/integration/catalog_qa_environment.py stop --state <state.json>` để dọn đúng container/network của lượt đó. Native helper `tests/e2e/catalog_native_qa.py` chỉ dùng sau khi người dùng dành riêng điện thoại; yêu cầu `--allow-physical-device`, preview riêng cổng 8097 và reverse cổng API QA. Helper khôi phục cỡ chữ và trả về preview project cổng 8096. [Phạm vi và bằng chứng kiểm thử](../docs/reports/AGRI-183/populated-native-qa.md).
