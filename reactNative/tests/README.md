# Mobile tests

Account/settings on the user-approved combined AGRI-177 branch: `pnpm.ps1 test:account`, `test:account-settings`, `test:account:integration`, and `test:account-settings:integration`. The integration commands use disposable API/PostgreSQL/SMTP resources on loopback port 15066; do not point them at project/production data. Run one fixture process at a time, with dependency installation finished. `AccountSettings.test.tsx` covers partial name/avatar outcomes, server-owned 2FA, cancellation, cleanup failures and unavailable deletion. `AccountSettingsSession.test.tsx` exercises the real session provider and native picker/File boundaries with controlled network responses. `AccountNavigation.test.tsx` uses the actual protected router. These are distinct from physical-device/iOS acceptance; current evidence is under root reports AGRI-177–182.

Jest Expo 58 + Jest 30 + React Native Testing Library 14 chạy component native bằng Test Renderer, không dùng DOM. Tests nằm trong `tests/{unit,component,integration,e2e}`; các thư mục chưa có case không được tính là coverage nghiệp vụ.

Từ `reactNative/`:

```powershell
.\pnpm.ps1 test
.\pnpm.ps1 test:coverage
.\pnpm.ps1 test:session
.\pnpm.ps1 typecheck
```

`WelcomeScreen.test.tsx` kiểm các intent Guest diagnosis/login/catalog, trạng thái chưa có navigation owner, lỗi ảnh và không gọi API. `ActionButton.test.tsx` kiểm hai variant khi handler được thêm rồi gỡ: nút chỉ tương tác khi có handler. Safe-area metrics dùng mock của thư viện; các component và Pressable giữ thật. Setup nạp sớm các lazy export React Native để thời gian biên dịch Jest/Babel không nằm trong timeout của ca đầu. Không tăng timeout hoặc nới assertion. Đây là component tests, không chứng minh navigation tới S03/S11/S26 hoặc layout trên thiết bị. Kết quả/giới hạn theo Jira xem [AGRI-159](../../docs/reports/AGRI-159/README.md).

Jest dùng chế độ CI, không tự cập nhật snapshot và không cho zero-test pass. TypeScript kiểm cả source và test; coverage lấy toàn bộ 167 file production `src/`, output ở ignored `dist/coverage`. Job `mobile` trong `.github/workflows/ci.yml` (`ci-gate`) chạy `typecheck`, `lint` và `test`.

Khi thêm feature: unit cho validation/transform, component cho native interactions, integration cho API/session, e2e cho device flows; theo root TESTING.md. Không test hằng số/cấu trúc file để giả coverage. API/model/storage thật cần evidence riêng.

## Session startup (AGRI-158)

`test:session` chạy bộ Node 24 với storage và HTTP có kiểm soát. `StartupStatus.test.tsx` kiểm nhãn và trạng thái khóa nút thử lại khi chờ. Để kiểm tra hợp đồng với ASP.NET và PostgreSQL, dùng một backend test chuyên dụng trỏ tới DB dùng một lần:

```powershell
$env:AGRI158_QA_API_URL = 'http://127.0.0.1:5048'
.\pnpm.ps1 test:session:integration
```

Ca integration tạo một User QA, dùng token do server cấp, thu hồi phiên qua endpoint logout rồi kiểm tra client xóa token. Dùng `e2e/startup_guest_smoke.py` với Metro cổng 8083 và emulator riêng để kiểm cold launch không có token. [Bằng chứng tích hợp AGRI-158](../../docs/reports/AGRI-158/README.md).

## Login (AGRI-160)

Chạy `./pnpm.ps1 test:login` để kiểm validation, phân loại phản hồi và lưu phiên của cả hai form. Jest chạy các test tương tác trong `component/LoginScreen.test.tsx`.

Để kiểm API thật, khởi động backend và PostgreSQL QA riêng theo hướng dẫn repo, chạy migration, rồi đặt `AGRI160_QA_API_URL` tới API localhost (ví dụ `http://127.0.0.1:15060`). Chạy `./pnpm.ps1 test:login:integration`. Test chạy adapter đăng ký để tạo tài khoản tổng hợp trong database QA, kiểm đăng nhập 401 và 200, xác minh token đăng ký và đăng nhập bằng `/api/auth/me`, rồi thu hồi các phiên test. [Kết quả AGRI-161](../../docs/reports/AGRI-161/README.md).

`./pnpm.ps1 test:session` kiểm khôi phục phiên và nhánh 401, timeout, lỗi mạng. Ca integration của Login còn kiểm token đã thu hồi được xóa khi app kiểm tra lại.

Để kiểm Home và khôi phục phiên trên Android, dùng emulator QA sạch với Expo Go SDK58. Chạy Metro tại cổng 8085 với `EXPO_PUBLIC_API_URL=http://127.0.0.1:15060`, dùng ADB reverse cho cả 8085 và 15060, mở Expo Go và đóng màn giới thiệu. Chạy:

```powershell
python -X utf8 tests/e2e/auth_session_smoke.py --adb $adbPath --serial emulator-5586 --output dist/agri160-session-smoke
```

Script kiểm Guest mở thẳng Home, đăng nhập thật, mở lại app và chặn đường dẫn Login khi đã có phiên. Dùng tài khoản tổng hợp và database QA riêng.

## Login OTP (AGRI-163)

`./pnpm.ps1 test:login` chạy unit cho xác minh và gửi lại OTP. Jest kiểm form nhập mã, thay challenge và hủy xác minh khi quay lại.

Test tích hợp dùng backend và PostgreSQL QA riêng, có SMTP STARTTLS nhận email thử. Fixture [login_otp_smtp.py](integration/fixtures/login_otp_smtp.py) chạy trong container Python cùng mạng với backend. Mount thư mục QA vào `/qa` với `cert.pem`, `key.pem` và thư mục `inbox` có quyền ghi. Dùng chứng chỉ trùng DNS container SMTP, đặt `Smtp__Host`, `Smtp__Port=2525`, `Smtp__Sender`, `Smtp__Password` và cho backend tin chứng chỉ QA. Chỉ publish API trên loopback. Không đưa chứng chỉ, khóa và inbox vào Git.

```powershell
$env:AGRI163_QA_API_URL = 'http://127.0.0.1:15063'
$env:AGRI163_QA_INBOX = (Resolve-Path dist/agri163-mail/inbox).Path
.\pnpm.ps1 test:otp:integration
```

Test tạo tài khoản tổng hợp, bật 2FA, đọc mã email từ hộp thư QA, kiểm mã cũ sau resend, xác minh mã mới, rồi thu hồi phiên. [Báo cáo AGRI-163](../../docs/reports/AGRI-163/README.md).

## Android native layout smoke

`e2e/welcome_layout_smoke.py` là kiểm tra riêng trên Android emulator với Expo Go tương thích SDK58, không nằm trong lệnh Jest hoặc CI. Dùng emulator dành riêng cho test, không có override kích thước/density trước khi chạy. Script từ chối serial điện thoại thật, dùng Python standard library và ADB đã cài; không gọi backend.

Chạy Metro qua launcher trong một terminal, rồi kết nối emulator và chạy smoke trong terminal khác:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\pnpm.ps1 start --go --localhost --port 8082
```

```powershell
$adbPath = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adbPath -s emulator-5586 reverse tcp:8082 tcp:8082
& $adbPath -s emulator-5586 shell am start -a android.intent.action.VIEW -d exp://127.0.0.1:8082 host.exp.exponent
# Đóng phần giới thiệu/developer menu của Expo Go trước khi chạy.
python -X utf8 tests/e2e/welcome_layout_smoke.py --adb $adbPath --serial emulator-5586 --output dist/agri159-native-final
```

Thay serial bằng emulator riêng thực tế. Sáu scenario dùng chiều rộng 320/390dp và font 100/150/200%. Script xác minh foreground Welcome bằng accessibility tree mới và framebuffer, kiểm các CTA có tên/trạng thái đúng, chiều cao tối thiểu theo font và cuộn tới được; lưu PNG/XML/JSON dưới output ignored rồi khôi phục display/font. Ảnh vẫn cần xem trực quan để kết luận không cắt chữ. Đây là layout smoke, không phải kiểm navigation end-to-end, TalkBack hoặc iOS. Kết quả thật theo [report AGRI-159](../../docs/reports/AGRI-159/README.md).


Tooling Windows: chạy `./tooling/LocalRuntime.Tests.ps1` từ thư mục tests (hoặc `./tests/tooling/LocalRuntime.Tests.ps1` từ reactNative). Script kiểm runtime thật và cách ly môi trường, không cần Pester/JS runner. Chưa có coverage nghiệp vụ.

Login lockout regression: adapter tests preserve the server-provided wait duration and retain generic throttling for malformed lock responses; component tests verify the minute message and editing another account. Backend persistent escalation, concurrency, migration and live-local evidence are recorded in [AGRI-163 lockout report](../../docs/reports/AGRI-163/login_lockout.md).

## AGRI-164 recovery request

`pnpm.ps1 test:password-reset` runs the email-only request contract, neutral 202, validation, throttling, origin restrictions and cancellation regressions. Component tests cover retry, duplicate-submit locking, Back and actual Guest route wiring without session creation. `pnpm.ps1 test:password-reset:integration` explicitly targets the loopback project API with a random unknown address; it verifies HTTP/database availability, not real email delivery. See the [AGRI-164 report](../../docs/reports/AGRI-164/README.md).
# Password recovery continuation (AGRI-165/166)

`pnpm.ps1 test:password-reset` covers request/verify/reset contracts, exact payloads, local validation, cancellation and errors. `pnpm.ps1 test:coverage` covers code entry, resend, pending controls, expiry during password entry, confirmation and the complete route wiring without session creation.

`pnpm.ps1 test:password-recovery:integration` runs the source-matching real API image with disposable PostgreSQL and a captured STARTTLS inbox. It checks password replacement, single-use code consumption, old-session revocation and explicit login with the new password. See [setup and isolation limits](../docs/agri164-forgot-password.md). Generated credentials, certificates, inbox and reports remain ignored.

## Account/profile/security QA (AGRI-177–181)

`python -X utf8 tests/integration/run_password_recovery.py settings` runs real account settings against fresh disposable PostgreSQL and captured SMTP. `account` covers profile/session boundaries. Opt-in `avatar-storage` additionally requires `AGRI_REAL_AVATAR_STORAGE=1`; it is restricted to the private development bucket and removes only owned synthetic objects through the QA database journal. Cleanup failure preserves that fixture for reconciliation.

For the authorized USB phone, keep the main preview at 8094, then run `python -X utf8 tests/e2e/prepare_account_qa.py`. Start the returned project with the existing launcher: `pnpm.ps1 exec expo start <returned-path> --go --localhost --port 8095`, with process-only `EXPO_OFFLINE=1` and `EXPO_PUBLIC_API_URL=http://127.0.0.1:15066`. The generated slug gives QA its own SecureStore scope; the native test checks both manifests before any input and restores the main preview afterward.

`python -X utf8 tests/e2e/build_android_tree.py` optionally builds a uniquely named, test-only Accessibility snapshot APK with the installed JDK/Android SDK, without downloads. Explicitly install its `tree.apk` on the authorized device using ADB `install -t`, and set `AGRI_NATIVE_TREE_PACKAGE` to its generated package name. This avoids stock UiAutomator's failing global idle precondition; it only reads UI, omits password text, and neither replaces app code nor bypasses authentication. Remove that exact generated package after testing.

Set `AGRI_NATIVE_SERIAL=11046644BW001504` and run `python -X utf8 tests/integration/run_password_recovery.py native-settings`. The phone must remain idle, with floating video windows hidden. Uses only generated QA accounts and captured OTP email; all mutations target the disposable API. `AGRI_NATIVE_CHECK_PICKER=1` opts into picker open/cancel only; it never selects personal media. Changing a real account's password/2FA is not part of this suite. [Dated results and limitations](../../docs/reports/AGRI-177/account-functional-verification.md).

For AGRI-182, build the matching backend image first and select it with process-only `AGRI_RECOVERY_IMAGE`. `deletion-storage` uses the same explicit `AGRI_REAL_AVATAR_STORAGE=1` dev-bucket restriction and owned-object cleanup as `avatar-storage`; it tests real deletion, revocation and anonymous receipt status using a generated account/PNG only. Never point these fixtures at the project database.

`native-deletion` enables deletion only in the disposable API. With the same authorized-phone/isolated-experience guards, `AGRI_NATIVE_CHECK_DELETION=1` adds deletion after the account flow; `AGRI_NATIVE_DELETION_ONLY=1` checks login/deletion only. Both restore the main experience afterward. Do not use a stale Metro file map after a disconnected drive; verify/restart the QA server before testing. See [deletion contract, commands and dated results](../../docs/reports/AGRI-182/account-deletion-implementation.md).

## Unit, Component, Integration & Coverage Tests (AGRI-199)

- **Jest Unit + Component (`.\pnpm.ps1 test` / `.\pnpm.ps1 test:coverage`):**
  - Toàn bộ **90 suites / 539 tests** phủ toàn bộ 167 file trong `src/` (**Lines 96.96%**, **Statements 94.87%**, **Functions 94.03%**, **Branches 90.12%**).
  - Các unit suite chính: `authApi.test.ts`, `accountApis.test.ts`, `diagnosisApi.test.ts`, `diagnosisMedia.test.ts`, `historyApi.test.ts`, `profilesApi.test.ts`, `fetchRecentPredictions.test.ts`, `returnTarget.test.ts`, `hooksAndProviders.test.tsx`, `signalrLongPolling.test.ts`, `apiBranchEdges.test.ts`, `branchPrecision.test.ts`.
  - Các component/route/navigation suite phủ đủ các màn hình, trạng thái lỗi/thử lại, điều hướng cử chỉ (`NavigationPhysics`, `CatalogAndSwipeEdges`), luồng camera/chẩn đoán (`DiagnosisRoutes`, `CameraAndDiagnosisEdges`, `DiagnosisAndDetailEdges`), lịch sử/hồ sơ (`HomeAndHistoryTabRoutes`, `HomeHistoryProfilesEdges`, `PredictionAndProfileRoutes`), thông báo (`NotificationsCoverage`, `NotificationsAndPopoverEdges`), tài khoản/xác thực (`AuthAndAccountEdges`, `ProvidersAndPreviewEdges`, `ScreenBranchPrecision`, `FinalBranchPush`, `RemainingBranches`), và hỗ trợ/bản đồ (`IntroductionMap`, `SupportGalleryAndCatalogEdges`).
- **Node 24 Unit Suites (5 nhóm adapter độc lập):**
  - `.\pnpm.ps1 test:login`, `.\pnpm.ps1 test:session`, `.\pnpm.ps1 test:password-reset`, `.\pnpm.ps1 test:account`, `.\pnpm.ps1 test:account-settings`.
- **Integration tests (chạy thật trên loopback TCP hoặc backend loopback + AI DINOv2-Base KD):**
  - **Không cần Docker (tự mở loopback HTTP server cục bộ):**
    - `.\pnpm.ps1 test:integration:local` (`tests/integration/signalrAndHttpContracts.test.mjs`, 8 tests) — kiểm tra SignalR long-polling (`DataChanged`, `SessionRevoked`, tự dừng sau 3 lần `401` liên tiếp), tải ảnh nhị phân `fetchAuthorizedPredictionImage`, query phân trang `fetchHistoryList` / `fetchRecentPredictions`, CRUD hồ sơ + chi tiết/gắn/gỡ/xóa chẩn đoán kèm kiểm tra exact JSON body & header `Authorization`, lưu chẩn đoán khách (`POST /api/predictions/guest/save` với `201`/`410`/`401`), và timeout thật của `submitPrediction`.
  - **Chỉ đọc / Guest in-memory trên backend loopback thật (`http://127.0.0.1:5080`, không ghi DB):**
    - `AGRI_INTEGRATION_API_URL=http://127.0.0.1:5080` → `.\pnpm.ps1 test:security:integration` (`tests/integration/securityAuthBoundaryApi.test.mjs`, 10 tests) — kiểm tra `/api/health`, từ chối token giả mạo/thiếu token trên toàn bộ endpoint được bảo vệ (`restoreSession`, `history`, `recent`, `detail/delete`, `profiles`, `notifications`, `prediction image`), từ chối đăng nhập sai, và biên lai xóa tài khoản không tồn tại.
    - `AGRI_CATALOG_API_URL=http://127.0.0.1:5080` → `.\pnpm.ps1 test:catalog:integration` (`tests/integration/catalogPublicApi.test.mjs`, 3 tests) — chỉ đọc danh mục công khai.
    - `AGRI_CATALOG_API_URL=http://127.0.0.1:5080` → `.\pnpm.ps1 test:catalog-relations:integration` (`tests/integration/catalogImagesAndRelationsApi.test.mjs`, 6 tests) — kiểm tra danh mục chỉ còn cà chua `v1.4`, danh sách bệnh đang hoạt động, quan hệ `plantId` hợp lệ (kèm `plantName`/`diseaseName`) / UUID không tồn tại, trang vượt biên `page=999`, kiểm tra ảnh trả `200` + `image/*` + body không rỗng và trả `404` sạch cho UUID không tồn tại.
    - `AGRI_DIAGNOSIS_API_URL=http://127.0.0.1:5080` → `.\pnpm.ps1 test:diagnosis:integration` (`tests/integration/diagnosisPredictionApi.test.mjs`, 3 tests) — chẩn đoán khách in-memory với ảnh lá cà chua `200 OK`, ảnh ngoài phạm vi `422 UNSUPPORTED_SPECIES`, và bảo vệ Bearer cho `saveGuestPrediction`.
    - `AGRI_DIAGNOSIS_API_URL=http://127.0.0.1:5080` → `.\pnpm.ps1 test:diagnosis-edge:integration` (`tests/integration/diagnosisErrorAndEdgeApi.test.mjs`, 5 tests) — tệp rỗng 0 byte (`400`), tệp text giả `.jpg` (`400`/`422`), 2 lượt chẩn đoán khách liên tiếp độc lập, từ chối Bearer giả mạo (`401`), và hủy trước yêu cầu qua `AbortSignal`.
  - **Dùng API/PostgreSQL QA dùng một lần (ghi dữ liệu tổng hợp rồi dọn sạch):**
    - `AGRI_PROFILES_QA_API_URL=http://127.0.0.1:<disposable-port>` → `.\pnpm.ps1 test:profiles-history:integration` (`tests/integration/profilesAndHistoryApi.test.mjs`, 6 subtests) — đăng ký tài khoản QA tổng hợp, CRUD hồ sơ nông nghiệp (xác minh lưu `name` & `description` qua re-fetch), lưu chẩn đoán khách vào tài khoản, xem chi tiết, gắn/gỡ hồ sơ (xác minh bộ lọc rỗng & `agriculturalProfileId === null` sau gỡ), xóa chẩn đoán (xác minh `not-found`), xóa hồ sơ, thu hồi phiên và kiểm tra `restoreSession` sau đăng xuất.

## Chạy riêng 1 test case để kiểm chứng nhanh

```powershell
# 1 test case trong Jest (Unit / Component)
.\pnpm.ps1 exec jest --ci --runInBand tests/unit/returnTarget.test.ts -t "rejects open redirects"

# 1 test case trong Node integration / unit
.\pnpm.ps1 exec node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test --test-name-pattern="saveGuestPrediction classifies" tests/integration/signalrAndHttpContracts.test.mjs

# 1 flow E2E trong Maestro
.\pnpm.ps1 test:e2e:maestro -- --flow tests/e2e/maestro/flows/01_startup_welcome_guest.yaml --warm-start
```

## Standard Mobile E2E (Maestro)

The standard cross-platform mobile E2E suite lives in `tests/e2e/maestro/` (15 flows `MOB-E2E-01`..`MOB-E2E-15` with reusable subflows, `config.yaml`, `scripts/run-maestro.mjs`, `scripts/build-maestro-gallery.mjs`, and `scripts/android-emulator.mjs`). Run `.\pnpm.ps1 test:e2e:maestro:validate` to verify flow contracts and `testID` parity without a device, or `.\pnpm.ps1 test:e2e:maestro:emu:smoke` / `test:e2e:maestro:usb:smoke` / `test:e2e:maestro:guest` / `test:e2e:maestro:auth` on an Android/iOS emulator or device. See [Maestro E2E guide](e2e/maestro/README.md).
