# AGRI-145 — Testcase workflow

- **Trạng thái** — Chưa hoàn tất yêu cầu bug reporting. B1 đã merge ([#103](https://github.com/KayPham05/AgriAI/pull/103), `607b2e7`). B7 đã merge ([#104](https://github.com/KayPham05/AgriAI/pull/104), `a984648`). B2, B4, B5, B6 và bản sửa test Kestrel đã merge qua [PR #95](https://github.com/KayPham05/AgriAI/pull/95) (`aab6c7d`). B3 xong (Jira bug mẫu AGRI-205). B8 **hoàn tất** (2026-12-09): hai workbook chính có header `Bug ID`, tab `Bug List` và `Run History`; `AGRIVISION_WRITE_RUN_HISTORY=true`; mỗi workbook có dòng `Run History` từ lượt chạy thật `48263920418`. B9 khảo sát xong (chỉ bước 1; #65 chưa quyết, bảng ở cuối file), B10 hoàn tất với AGRI-206 ([#108](https://github.com/KayPham05/AgriAI/pull/108), [#109](https://github.com/KayPham05/AgriAI/pull/109)). Đặc tả §2.5 đã sửa hai điểm `d7627b0`, `0dbc876` (nhánh `AGRI-145-fix-spec-2-5`). Còn: dòng `Run History` mang định dạng header (chỉ hiển thị) và B11. [Đặc tả](bug_reporting_spec.md) · [Kế hoạch B0–B11](../../plans/AGRI-145-bug-reporting-plan.md).
- **Nghiệm thu Sheets** — Lượt publish gần nhất: [CI run 47820138661](https://github.com/KayPham05/AgriAI/actions/runs/47820138661), SHA `0dfcff1`. Lần đọc chỉ đọc ngày 2026-12-07 ([đặc tả](bug_reporting_spec.md) §2.4) cho `Report bug` **86/86** `Passed` trên **19** tab chi tiết. Mốc cũ: publish `529e61f`, **52/52** ID trên 15 tab ([job](https://github.com/KayPham05/AgriAI/actions/runs/46661445237/job/142694670141)).
- **Đích Screen** — Giữ workbook đuôi `b0DSCIQ` và tab `Report`. [Hướng dẫn vận hành](../../notes/production_test_automation_guide.md).
- **Bằng chứng** — [Ma trận endpoint, status và từng biến thể](api_contract_acceptance.md) · [Kế hoạch đợt PR #90](../../plans/AGRI-145-api-contract-acceptance-plan.md) · [Kế hoạch tách 44→52 ID](../../plans/AGRI-145-api-testcase-split-plan.md) · [Kế hoạch mở rộng 52→86 ID](../../plans/AGRI-145-api-coverage-follow-up-plan.md) · [API runs trước đó](api_expansion_review.md#local-acceptance).
- **Task log:** [AGRI-145-testcase-workflow.md](../../task-logs/AGRI-145/AGRI-145-testcase-workflow.md).
- **B7** — [PR #104](https://github.com/KayPham05/AgriAI/pull/104) đã kiểm chứng local hai bản sửa về khối thu gọn và danh sách rỗng với **43/43** unittest và actionlint.

## Phạm vi

Workflow quản lý registry testcase cho `api`, `screen` (Viewpoint ngừng sync từ B2, workbook cũ giữ làm lịch sử); thực thi nhóm API/.NET, Vitest và Playwright; nhập artifact kết quả rồi đồng bộ Google Sheets. Mapping group → testcase dùng `case_ids`, không fan-out ngầm.

## Thay đổi chính

- Validator artifact kiểm tra schema, duplicate, status và trả exit `1` cho `Failed`/`Blocked`.
- Runner ghi `results.json`, giữ exit code, import artifact trước Sheets sync.
- Sync bảo vệ cột manual/business, đánh dấu testcase cũ `Deprecated`, retry lỗi mạng/429/5xx và batch value writes.
- CI có 7 job, gồm live-contract cho health/guest adapters, artifact aggregation, readiness, concurrency cho Sheets sync và quyền tối thiểu `contents: read`.

## Bằng chứng hiện tại

> Các mục dưới là bằng chứng của các đợt trước B1, theo bố cục test cũ. Lệnh unittest hiện tại: `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py'`. Bằng chứng mới nhất nằm ở các mục log cuối file.

- `python -m unittest tools.testcase-workflow.test_workflow tools.testcase-workflow.test_sheets_client -v`: **53/53 pass** (bao gồm `SheetsClient` helpers/retry/hyperlink reset, bảo vệ kết quả manual và `state["cases"]` khi chạy local/dry-run, công thức live `=IF(...)` cho `Status Testing`, đặt cột theo index, khớp ID chính xác trên `viewpoint_table`, parse số `vi_VN` kể cả `0`, dynamic bounds & optional cols trên `update_summary_list`, xử lý `Skipped`/`Deprecated`, guard `screen` CF, cache `append` nhất quán, schema guards `cases.json` và tách biệt `overlap = 0` với manual E2E).
- YAML parse & standalone probe (`.github/workflows/testcase-workflow.yml` + `frontend/tests/browser/e2e/support.py`): **7 jobs**, `playwright-contract` chạy server Next.js standalone (`HOSTNAME=127.0.0.1 PORT=3000 node .next/standalone/server.js`) kèm `E2E_BASE_URL: http://127.0.0.1:3000`; xác minh local `ensure_next_server('http://127.0.0.1:3199', auto_start=True)` phục vụ `GET /diagnose` đạt **HTTP 200**.
- Docker Compose (lần xác minh tích hợp đầy đủ trước đó): postgres, AI, backend, frontend **healthy**; `/diagnose` và `/api/health`: **HTTP 200**.
- Backend / API baseline: `dotnet test backend/tests/AgriVision.ApiTests/AgriVision.ApiTests.csproj --no-restore --verbosity minimal` trên Docker local vừa chạy lại đạt **294/294 pass** (`1m2s`); chạy riêng `workflow.py run-case API-PRED-01` (`GuestPredictionsControllerTests.InvalidGuestUpload_ShouldFailBeforeInferenceOrStorage`) đạt **3/3 pass** (`10.27s`), đồng bộ lên Sheet thành `Passed` (`Test Done`, `100%`). Nhánh hiện tại cũng đã xác nhận `228/228` `AgriVision.UnitTests` pass.
- Explicit API adapters: `API-HEALTH-01` và `API-PRED-GUEST-01` pass locally và trong live-contract CI.
- Screen group (`Vitest`): `corepack pnpm --dir frontend test` vừa chạy lại đạt **81 files / 575 passed** (`56.97s`).
- Playwright browser UI (`run_suite.py --with-server --json-report .cache/e2e-full.json`): vừa chạy lại đạt **40/40 `E2E-*` cases pass** trong `95.212s`; khi chạy qua `workflow.py run playwright` xuất `results.json` gồm 40 kết quả từng ca + `RUN-playwright` (`41` records, `valid: true`, `failed_cases: []`).
- Live System E2E (`run_live_suite.py` trên Docker stack thật, trước đợt chuẩn hóa Sheets): 8 script hoàn tất trong `70.691s`; runner cũ suy ra 40 ID từ exit code. Manual E2E Chrome thật: **10/10 pass**.
- Sheets sync local với service account: **47/47 cases** đồng bộ live thành công lên 3 Google Sheets (`Test viewpoint`, `Testcase API`, `Testcase Screen`); kiểm chứng trực tiếp qua Google Sheets API sau lượt chạy local (`Report`: `708` total / `619` pass / `25` failed / `64` blocked / `0` not run, `87,43%`; `Report bug`: `262` total / `163` pass / `31` failed / `5` blocked / `63` not run, `62%`, `API-PRED-01` = `Test Done 100%`). Remote protected sync cũng pass ở lịch sử run `43570450037`. Lưu ý: `.cache/test-results/` chỉ được CI tạo qua `AGRIVISION_RESULT_DIR`; cục bộ hiện có `.cache/e2e-*.json` và `tools/testcase-workflow/config/state.json` (gitignored).
- Security audit: key service account không bị Git track, path được `.gitignore` bỏ qua, không phát hiện secret pattern thật trong workflow/config.

## Giới hạn còn lại

- GitHub Actions run `43570450037` **pass toàn bộ** tại thời điểm chạy trước đó; cần push/chạy lại CI sau khi commit vòng sửa `AGRI-145` cuối để xác nhận trên runner Ubuntu.
- Vấn đề `/history` có thể trả `429 Too Many Requests` khi hiển thị nhiều ảnh (do `PrivateImage.tsx` gọi eager `useEffect` fetch kết hợp `StorageTrafficLimits.cs` `PermitLimit=8`) là lỗi ứng dụng hiện hữu đã được tách thành **follow-up Jira ngoài phạm vi `AGRI-145`** (không sửa app code trong nhánh này).
- Viewpoint đã ngừng sync ở B2; workbook cũ giữ làm lịch sử.
- Key service account chỉ dùng protected secret; không đưa vào Git.

## PR CI fix (2026-11-14)

- `secret-scan` bắt dummy JWT test-only trong lịch sử; thêm `.gitleaks.toml` allowlist đúng chuỗi placeholder.
- `frontend` fail vì assertion `getByRole` gặp hai preview ảnh; đổi sang `findAllByRole` và kiểm tra preview đầu tiên.
- Commit `f348ac1`; PR checks sau push: `secret-scan`, `frontend`, `ci-gate` và các job liên quan đều pass.

## Automated Browser UI Tests & System E2E (2026-11-16)

### Phạm vi đã triển khai

- Triển khai **40 automated browser UI tests** bằng Python Playwright tại `frontend/tests/browser/e2e/` (`support.py`, `run_suite.py`, `test_auth.py`, `test_diagnosis.py`, `test_history.py`, `test_profile.py`, `test_catalog.py`, `test_admin.py`, `test_home_system.py`).
- Các ca dùng `ApiStub` chặn `**/api/**` (và `AdminOverview` dùng `AdminMockProvider` có sẵn); được phân loại chính xác là **UI/browser test**, không phải system E2E qua backend/PostgreSQL/AI thật.
- Tích hợp 40 mã `E2E-*` vào `tools/testcase-workflow/config/cases.json`, `groups.playwright.case_ids` trong `tools/testcase-workflow/config/test-groups.json`, thêm `runner == "playwright"` trong `workflow.py run-case` và guard kiểm tra selector trong `test_workflow.py`.

### Bằng chứng thực thi local (2026-11-16)

- Build frontend: `node node_modules/next/dist/bin/next build --webpack` trong `frontend/` **pass** (Turbopack gặp lỗi spawn worker PostCSS trên môi trường Windows hiện tại; webpack build tạo đủ 17 route trong `frontend/.next`).
- Smoke P0 (`python frontend/tests/browser/e2e/run_suite.py --priority P0 --with-server --json-report .cache/e2e-p0.json`): **13/13 Passed** trong `32.166s` (`E2E-AUTH-01..03`, `E2E-PROF-01`, `E2E-DIAG-01..03`, `E2E-HIST-01,02`, `E2E-PROF-AGRI-01`, `E2E-CAT-01`, `E2E-ADM-01,02`).
- Full browser UI suite (`python frontend/tests/browser/e2e/run_suite.py --with-server --json-report .cache/e2e-full.json`): **40/40 Passed** trong `82.891s` (0 fail, 0 skip).
- Vitest (`corepack pnpm --dir frontend test`): **81 test files / 575 passed** (`58.97s`).
- Workflow unit tests (`python -m unittest tools.testcase-workflow.test_workflow tools.testcase-workflow.test_sheets_client -v`): **27/27 Passed** (bao gồm `test_automated_e2e_and_manual_cases_are_strictly_separated`, `test_upsert_multiple_new_cases_in_same_tab_assigns_distinct_rows`, `test_update_summary_dashboard_assigns_distinct_rows_and_sums_updated_counts`, `test_run_all_executes_api_screen_and_playwright_groups`); `workflow.py sync --dry-run`: **47 cases** hợp lệ.
- `py_compile` và kiểm tra anti-pattern (`wait_for_timeout`/`page.pause`) trong `frontend/tests/browser/e2e/*.py`: **0 vi phạm**. `git diff --check`: **clean**.

### Đặc tả browser tự động (40 ca) và Manual E2E (10 ca)

- **Browser UI tự động (40 ca)** — đặc tả riêng tại [frontend_e2e_test_specification.md](frontend_e2e_test_specification.md), khai báo trong `tools/testcase-workflow/config/cases.json` + `test-groups.json` và thực thi qua `frontend/tests/browser/e2e/` (`run_suite.py`: **40/40**).
- **Manual E2E (10 ca):** tách riêng hoàn toàn từ tài liệu đến code tại [manual_e2e_test_cases.md](manual_e2e_test_cases.md) (`E2E-DIAG-04`, `E2E-DIAG-06`, `E2E-DIAG-08`, `E2E-HIST-04`, `E2E-HIST-05`, `E2E-PROF-AGRI-04`, `E2E-PROF-AGRI-05`, `E2E-CAT-05`, `E2E-CAT-06`, `E2E-ADM-05`), không nằm trong `frontend/tests/browser/e2e/` hay `tools/testcase-workflow/config/`. Đã chạy tay tương tác trên Chrome thật (`2026-11-17` – `2026-11-18`, commit `89c40dd`): **10/10 Pass** (`0 Fail`, `0 Blocked`).

### Kết quả chạy tay Manual E2E (2026-11-17 – 2026-11-18)

- Thực thi trực tiếp trên trình duyệt Chrome (qua `browser` subagent, không mock API, không thay bằng script Playwright) đối với Docker stack 5 service (`postgres`, `ai-service` đã rebuild/recreate healthy, `backend`, `frontend`, `mailpit`) tại `http://localhost:3000` và ảnh mẫu từ `E:\Dataset\dataset_v2\full_images_test`.
- **Tổng kết:** **10/10 Pass**, `0 Fail`, `0 Blocked` (`E2E-DIAG-04,06,08`, `E2E-HIST-04,05`, `E2E-PROF-AGRI-04,05`, `E2E-CAT-05,06`, `E2E-ADM-05`). Chi tiết bằng chứng từng ca xem tại [manual_e2e_test_cases.md](manual_e2e_test_cases.md).
- **Ghi chú kỹ thuật ghi nhận trong quá trình chạy:**
  - `E2E-DIAG-06`: lệnh `--expire-images` chỉ dọn `prediction_images` trong DB của user đã đăng nhập, còn ảnh guest lưu trong RAM (`GuestPredictionStore`, TTL 60 phút hoặc xóa khi `restart backend`).
  - `E2E-HIST-05`: `User B` gọi `GET` trả `404 Not Found` và `DELETE` trả `401 Unauthorized` (bị chặn đúng mục tiêu cô lập dữ liệu; bản ghi `User A` còn nguyên trong PostgreSQL).
  - `E2E-CAT-06`: đã kiểm tra cả empty state, `Slow 3G` loading indicator, `Offline` retry và dừng thật container `backend` (proxy trả `500 Internal Server Error` → `Thử lại` khôi phục `200 OK`).
  - Sau lượt chạy đã tắt server tĩnh tạm thời (`127.0.0.1:18765`), xóa `.cache/manual-e2e-images/` và xóa tài khoản test `manual_user_b_20261118@example.test` khỏi PostgreSQL.

### Chuẩn hóa cấu hình & đồng bộ Google Sheets (`2026-11-18`)

- Chuẩn hóa `tools/testcase-workflow/` (`sheets.json`, `cases.json`, `sheets_client.py`, `workflow.py`, `test_workflow.py`) cho cả 3 bảng tính (`Test viewpoint`, `Testcase API`, `Testcase Screen`):
  - **Tab tổng quan (`Overview`, `Report bug`, `Report`)**: tự động đánh STT `No.`, gán `Screen` / `API name`, gắn hyperlink `#gid=...` vào cột `Sheet name`, copy format + dropdown `Status`/`Status Testing` từ dòng chuẩn đầu bảng (`PASTE_FORMAT` + `PASTE_DATA_VALIDATION`), bổ sung đếm `Type` (`UI`, `Function`, `Validate`) và dùng công thức `Progress` (`=E{row}/D{row}`) đúng quy ước `Passed / Total`.
  - **Tab chi tiết (`API-*`, `WEB-*`, `VP-*`)**: sửa `screen.template_tab` sang `WEB-DIAG-01 Diagnosis` (có đủ cột `Type`), luôn chèn dòng mới ngay dưới testcase cuối cùng (`append below latest`), copy format + validation từ dòng đầu xuống tới `max_row`, chuẩn hóa `Automation` → `Auto` và font đen chuẩn `Times New Roman 12`.
- **Kiểm chứng**:
  - `python -m unittest tools.testcase-workflow.test_workflow tools.testcase-workflow.test_sheets_client`: **29/29 Pass** (`0.415s`).
  - `python frontend/tests/browser/e2e/run_suite.py --with-server --json-report .cache/e2e-full.json`: **40/40 Pass** (`103.396s`), import vào `state.json`.
  - `workflow.py sync --sheets`: **47/47 cases** đồng bộ live thành công lên 3 Google Sheets; chạy lại lần hai **47/47 `unchanged`** và kiểm tra trực tiếp qua Sheets API xác nhận đủ STT, dropdown validation, `Type`, `Progress`, hyperlink `#gid=...` và border/font chuẩn trên mọi dòng.
- **Hoàn thiện công thức live cross-tab, dọn 3 Google Spreadsheets & sửa triệt để vòng cuối (`2026-11-18`)**:
  - **Workflow & SheetsClient (`A1`)**: chỉ cập nhật `state["cases"]` khi `sync --sheets` ghi thành công (tránh mất `prior_auto_row` sau local/`--dry-run`); `upsert_row()` không ghi đè `"Not run"` lên dòng sẵn có khi `latest_results` chưa có ca đó và đặt cột theo `indexes[column]`; chuyển `Status Testing` trên `Report` (cột `O`) & `Report bug` (cột `L`) sang công thức live `=IF(D{r}=0;"To do";IF(E{r}+F{r}+G{r}=0;"To do";IF(H{r}=0;"Test Done";"Testing")))`; sửa khớp ID `viewpoint_table` theo exact boundary; hỗ trợ phân cách nghìn `vi_VN` (`.` và `,`); tính bounds `update_summary_list()` động theo mapping; `run_case()` Vitest dùng `"pnpm.cmd" if os.name == "nt" else "pnpm"`; xử lý nhất quán `Skipped`/`Deprecated`; bỏ workaround `"Blocked"` sang nhãn cũ; và `set_hyperlink_request(..., uri=None)` reset cả `underline` và màu chữ đen chuẩn.
  - **Làm sạch 3 Google Spreadsheets (`A2`)**: `Testcase Screen` đưa `Report` về `index=0`, xóa tab legacy `'Template\xa0'`, xóa 2 dòng mồ côi `R18`/`R19` (`WEB-PRED-01/02`) và CF lạc `I8` trên `SR_001` (`C7=0`, `C11=115`), chuẩn hóa header `A1=''` / `C7` / `G9` / `G10` / `C11` và 4 rule CF theo trạng thái (`#b7e1cd`, `#f4c7c3`, `#fce8b2`, `#efefef`) + dropdown `I`/`J` trên toàn bộ 10 tab `WEB-*`; `Test viewpoint` xóa dòng mồ côi `R5` trên `VP-API-01 Prediction Upload` và giữ `Overview` sạch `A:E` kèm `#gid=...`; `Testcase API` đưa `Report bug` về `index=0`, chuẩn hóa `Template` (`C5:C11` đồng bộ `K1000`/`L1000`), `API-HEALTH-01`, `API-PRED-01` (`A7='BLOCKED'`, `C7`/`C10`/`C11`, dropdown `K`/`L` với `'Blocked'` & `'N/A'`, 4 rule CF, xóa divider mồ côi vùng `44..67`).
  - **Đồng bộ tài liệu & CI (`A3`, `A4`)**: chuẩn hóa `cases.json` + schema guards; cập nhật tài liệu `manual_e2e_test_cases.md` (gồm sửa tiền điều kiện `E2E-DIAG-06` khớp RAM `GuestPredictionStore`), `manual_e2e_execution_guide.md`, `agri_test_viewpoints.md` khớp code (`404`/`401`, `GuestPredictionStore` RAM TTL); thêm `E2E_BASE_URL: http://127.0.0.1:3000` cho standalone Next.js trong `.github/workflows/testcase-workflow.yml`; gỡ bản chạy `API-PRED-01` cũ (`2026-11-13`) + `RUN-api` cũ (`2026-11-14`) khỏi `latest_results` trong `state.json` trước khi chạy lại thật trên Docker.
  - **Kiểm chứng vòng cuối & chạy full local**: `unittest` **53/53 Pass**, `py_compile` & `run_suite.py --list` (`40` cases) pass; standalone `127.0.0.1:3199/diagnose` **HTTP 200**; full Vitest **81 files / 575 passed** (`56.97s`); `AgriVision.ApiTests` trên Docker **294/294 Pass** (`1m2s`) + `run-case API-PRED-01` **3/3 Pass** (`GuestPredictionsControllerTests.InvalidGuestUpload_ShouldFailBeforeInferenceOrStorage`); full Playwright UI **40/40 Pass** (`95.212s`); `sync --sheets` đồng bộ `API-PRED-01` lên `Passed` và read-back Sheets API xác nhận `Report` (`708` total / `619` pass / `25` failed / `64` blocked / `0` not run, `87,43%`), `Report bug` (`262` total / `163` pass / `31` failed / `5` blocked / `63` not run, `62%`, `API-PRED-01` = `Test Done 100%`, `Template!C5:C11` = `1000`), `0` stray `I8` CFs trên `SR_001` & 10 tab `WEB-*`, đủ `#gid=...` và công thức `=IF(...)`.

### System E2E smoke (2026-11-16)

- Docker Compose đã build/start thành công với `postgres`, `ai-service`, `backend` và `frontend`.
- Backend `/api/health` trả `200` với database `Healthy`; AI `/health` trả `200`.
- `frontend/tests/browser/e2e/live_smoke.py` chạy không intercept API và đã xác minh các route public `/plants`, `/diseases`, `/medicines`, `/knowledge`, `/about` cùng guest diagnosis đi qua API proxy và AI thật.
- Lệnh xác minh: `$env:PLAYWRIGHT_BROWSERS_PATH='C:\Users\Admin\AppData\Local\ms-playwright'; python frontend/tests/browser/e2e/live_smoke.py` — exit `0`.
- `frontend/tests/browser/e2e/live_account.py` đã kiểm tra chặn sai CAPTCHA + lỗi `401` sai mật khẩu từ backend thật, đăng ký user test thật, cập nhật họ tên qua API thật, reload `/profile`, upload avatar, kiểm tra empty state `/history` và đăng xuất — exit `0`.
- `frontend/tests/browser/e2e/live_admin.py` đã kiểm tra chặn Guest & User thường truy cập `/admin`, đăng nhập bằng demo Admin thật, lọc ngày trên Overview `AdminCalendar`, điều hướng responsive mobile/desktop qua các view, tìm kiếm Users qua `/api/admin/users` và tra cứu Sessions qua `/api/admin/sessions` — exit `0`.
- `frontend/tests/browser/e2e/live_diagnosis.py` đã đăng nhập bằng demo User thật, gửi ảnh qua `/diagnose`, nhận kết quả AI (confidence + Top-3), mở modal chi tiết snapshot trên `/history` và xóa bản ghi có xác nhận — exit `0`.
- `frontend/tests/browser/e2e/live_agricultural_profile.py` đã tạo hồ sơ nông nghiệp qua API thật, reload trang, chỉnh sửa tên/mô tả hồ sơ, xác minh dữ liệu sau reload và dọn sạch hồ sơ test khỏi database trong khối `finally` — exit `0`.
- `frontend/tests/browser/e2e/live_catalog_admin.py` đã tạo bản ghi plant qua Admin UI, reload danh sách, mở lại bản ghi từ API thật và xóa vĩnh viễn bản ghi test khỏi database (kèm dọn dẹp dự phòng trong `finally`) — exit `0`.
- `frontend/tests/browser/e2e/live_prediction_profile.py` đã tạo profile thật, chạy diagnosis thật, chọn profile trong dialog, xác minh prediction được liên kết và dọn sạch cả prediction lẫn profile test khỏi database trong `finally` — exit `0`.
- Chạy lại toàn bộ 8 live runner (`live_smoke`, `live_account`, `live_diagnosis`, `live_prediction_profile`, `live_agricultural_profile`, `live_admin`, `live_catalog_admin`, `live_email_auth`) trong một lượt đều exit `0`; dữ liệu synthetic được dọn sạch sau lượt chạy.
- Consolidated live runner `python frontend/tests/browser/e2e/run_live_suite.py --json-report .cache/e2e-live.json` đã gán 40 trạng thái từ 8 exit code trong `70.691s`; report có đầy đủ metadata môi trường, testcase ID, runner và status.
- `live_smoke.py` bao phủ điều hướng danh mục công khai (danh sách + trang chi tiết `/[id]`), trang giới thiệu `/`, responsive 1280/768/375, menu mobile, reduced-motion, `/about`, 404/noindex, guest diagnosis và client file validation bằng assertion live.
- `frontend/tests/browser/e2e/live_email_auth.py` đã chạy reset password qua UI, đọc OTP từ Mailpit, đăng nhập bằng mật khẩu mới, bật Email 2FA, đọc mã xác minh từ Mailpit và xác nhận trạng thái 2FA được giữ nguyên sau `reload` — exit `0`.
- Cùng runner đã đổi mật khẩu tài khoản qua UI, đọc mã `PasswordChange` từ Mailpit và xác nhận phiên bị đăng xuất sau khi đổi thành công — exit `0`.
- `live_account.py` đã upload avatar qua UI và xác nhận trạng thái lưu vào tài khoản với storage thật — exit `0`.
- `docker-compose.e2e.yml` cung cấp Mailpit nội bộ; backend production mặc định vẫn dùng STARTTLS, chỉ E2E override dùng SMTP test không mã hóa trên network cô lập.
- Runner cũ gắn cùng ID cho các luồng khác hành vi. Từ bản sửa PR #64, browser và live có danh sách kết quả thực thi riêng.

### [2026-11-18 19:05 +07:00] Per-case TRX/Vitest parsing & Git-backed CI state

- **Changed (`tools/testcase-workflow/workflow.py`, `.github/workflows/testcase-workflow.yml`, `tools/testcase-workflow/test_workflow.py`):**
  - Thêm `parse_trx_case_results()` (dotnet `.trx`) và `parse_vitest_case_results()` (Vitest `--reporter=json`) vào `run_group("api")` / `run_group("screen")` để emit kết quả `per_case` theo từng `selector` (`API-PRED-01`, `API-PRED-02`, `WEB-PRED-01`, `WEB-PRED-02`) thay vì chỉ gán chung `RUN-api`/`RUN-screen`; `run_all()` tránh chạy lặp các case đã nằm trong group; `test-result-summary` kiểm tra đủ 9 `--expected-id`.
  - Thêm `load_previous_cases_from_git()` (`HEAD` khi working tree bẩn hoặc `HEAD^1` khi sạch) làm nguồn fallback khi `state.json` chưa có `cases` trên CI (`fetch-depth: 0`), và `_mark_deprecated_sheet_rows()` để giữ dòng lịch sử và cập nhật `execution="N/A"` + `evidence` `[Deprecated]` trên tab sẵn có mà không chạm cột status dropdown.
- **Verified (sau sửa cuối):**
  - `python -m py_compile tools/testcase-workflow/workflow.py tools/testcase-workflow/sheets_client.py tools/testcase-workflow/validate_results.py`: pass.
  - `python -m unittest tools.testcase-workflow.test_workflow tools.testcase-workflow.test_sheets_client -v`: **59/59 pass** (`1.210s`).
  - `yaml.safe_load` trên `.github/workflows/testcase-workflow.yml`: **7 jobs** hợp lệ.
  - Thực thi thật `workflow.py run screen` + `validate_results.py` (`AGRIVISION_RESULT_DIR=.cache/verify-screen`): **pass** (`WEB-PRED-01`, `WEB-PRED-02`, `RUN-screen` `9/9` tests trong `4.822s`, `valid: true`, `failed_cases: []`).
- **Remaining:** `run_group("api")` live với `.trx` trên Docker thật chưa chạy lại trong lượt này (Docker Desktop đang tắt; nhánh `.trx` đã kiểm bằng fixture XML). Đồng bộ GitHub Actions thật chờ push lên CI.

### [2026-11-18 19:13 +07:00] Config-driven Sheet layout & locale-aware formulas

- **Changed (`tools/testcase-workflow/config/sheets.json`, `tools/testcase-workflow/sheets_client.py`, `tools/testcase-workflow/workflow.py`, `tools/testcase-workflow/test_workflow.py`, `tools/testcase-workflow/test_sheets_client.py`):**
  - Bổ sung `detail_header`, `detail_count_field`, `detail_formula_metrics` vào `sheets.json` và chuyển toàn bộ tọa độ/công thức tab chi tiết sang `build_detail_summary_updates()` dùng dải mở `<col><start_row>:<col>` (bỏ giới hạn cứng `1000`/`1108` và bỏ hardcode `C7:C7`, `C10:C11`, `G9:G10`, `C5:C11`, `B1:B3`, `A7:A7`, `A1:A2`).
  - Thêm `SheetsClient.spreadsheet_locale()` và `formula_separator_for_locale()` để chọn dấu `,` hoặc `;` theo locale thực tế của từng Google Spreadsheet.
  - Rút gọn `parse_trx_case_results()` và `parse_vitest_case_results()` qua helper chung `_build_parsed_case_result()`.
- **Verified (sau sửa cuối):** `py_compile` pass; `python -m unittest tools.testcase-workflow.test_workflow tools.testcase-workflow.test_sheets_client -q` **61/61 pass**; `workflow.py sync --dry-run` pass (`47` cases); `git diff --check` pass.
- **Remaining:** Ghi thử thực tế lên Google Sheet (`sync --sheets`) khi có phiên Sheets hoặc sau push CI.

## 2026-11-21 Kiểm chứng vòng sửa 3 finding

| Bước | Thay đổi | Kết quả review |
| --- | --- | --- |
| 1. Kết quả riêng từng testcase | Bỏ lấy `RUN-*` làm kết quả testcase khi sync. Playwright đối chiếu đúng tập ID và đếm `Passed` từ từng bản ghi. CI yêu cầu hợp của các ID có runner trong registry và các ID nhóm, hiện là 46 + 3. | Trước sửa, report Playwright 1/40 vẫn pass, một dòng mới được điền `Passed` từ kết quả nhóm và validator bỏ qua ID nhóm khi dùng cả hai tham số. Sau sửa, suite **63/63** pass. Chạy CLI với artifact giả lập đủ **49** ID pass, bỏ lần lượt `E2E-AUTH-01` hoặc `RUN-playwright` đều bị từ chối. |
| 2. Report bắt buộc | API, Vitest và Playwright phát kết quả `Blocked` và trả lỗi nếu subprocess exit 0 mà thiếu report. Playwright đọc đường dẫn `--json-report` tường minh và yêu cầu file được tạo hoặc cập nhật trong lượt chạy. | Trước sửa, ba nhóm và trường hợp Playwright dùng report cũ đều báo thành công. Sau sửa, suite **65/65** pass. `run screen` thật pass **9/9** và validator chấp nhận đúng **3** bản ghi gồm `WEB-PRED-01`, `WEB-PRED-02` và `RUN-screen`. |
| 3. Mốc trước push | Khi runner chưa có snapshot, CI truyền `github.event.before` qua `AGRIVISION_CASES_BEFORE_SHA`. Push tạo ref mới dùng snapshot rỗng. SHA không có trong checkout làm sync dừng trước khi tạo Sheets client. Chạy local và dispatch vẫn dùng mốc Git mặc định khi thiếu SHA. | Repo fixture có commit đầu thay `API-V1`, commit cuối sửa ghi chú. Trước sửa testcase cũ bị bỏ sót. Sau sửa nhận diện đúng `API-V1`, xử lý cả SHA toàn số 0 lẫn SHA không khả dụng. Suite **65/65** pass. |

- **Nguồn:** [workflow.py](../../../tools/testcase-workflow/workflow.py), [validate_results.py](../../../tools/testcase-workflow/validate_results.py), [test_workflow.py](../../../tools/testcase-workflow/test_workflow.py), [testcase-workflow.yml](../../../.github/workflows/testcase-workflow.yml).
- **Kiểm tra cục bộ:** Python compile, YAML parse **7 jobs**, `git diff --check` và `sync --dry-run` với **47 case** đều pass. Unit tests chạy với thư mục tạm trong workspace và bỏ cấu hình Git được chèn từ host trong tiến trình test.
- **Playwright UI thật:** Lượt đầu không tìm thấy Chromium ở đường dẫn sandbox mặc định. Runner ghi **40 Blocked** và `RUN-playwright Failed`; validator từ chối. Chạy lại với `PLAYWRIGHT_BROWSERS_PATH` trỏ tới Chromium đã cài và frontend Next.js standalone có sẵn trên loopback: **40/40 pass** trong **106.118 giây**, validator chấp nhận **41** bản ghi. Review cuối bổ sung fixture đổi thời gian truy cập của report cũ và giữ nguyên thời gian sửa đổi; suite cuối **65/65** pass.
- **Artifact local:** [Unit test log](../../../.cache/agri145-findings-final-tests.log), [Vitest results](../../../.cache/agri145-findings-screen-67b226b9745f412cbb76bf8236317098/results.json), [Playwright results](../../../.cache/agri145-findings-playwright-063fbac8c1354ce29bd0c5afaaad71d2/results.json).
- **Còn lại:** GitHub Actions chưa xác minh được vì GitHub CLI trả HTTP 401. Docker từ chối kết nối, nên chưa chạy API suite và Live System E2E. Chưa ghi Google Sheets. Refactor hướng 1 là diff tiếp theo.

## 2026-11-21 Kết quả vòng sửa sau review PR

| Finding | Thay đổi và kết quả review |
| --- | --- |
| P1 · Gitleaks thiếu bộ quy tắc mặc định | `.gitleaks.toml` bật `extend.useDefault` và giữ allowlist cho JWT giả dùng trong CI. Gitleaks local phát hiện fixture token giả (exit 1), cho qua JWT giả (exit 0), và không báo phát hiện khi quét diff so với `origin/main` hoặc lịch sử 33 commit của nhánh. |
| P1 · `run-case` có thể ghi `Passed` khi không chạy test | Đọc TRX, Vitest JSON hoặc Playwright JSON theo đúng ID/selector và dùng exit code để xác nhận runner hoàn tất. Fixture có exit 0 nhưng report thiếu kết quả đã thực thi bị chặn ở cả ba adapter. Vitest chạy thật ghi `Passed` khi khớp 1 test và `Blocked` khi khớp 0 test. |
| P2 · Ảnh riêng tư bị vỡ sau khi lưu chẩn đoán khách | Card kết quả dùng `PrivateImage` ở cả nhánh thành công và cảnh báo. Test tích hợp tái hiện thiếu request ảnh có Bearer trước sửa và xác nhận lưu thành công, fetch đúng header, hiển thị ảnh blob sau sửa. |
| P2 · Chuyển tab để lại hai dòng active | Sau khi ghi đích, sync đánh dấu ID dòng nguồn `[Moved]`, giữ nguyên cột và evidence lịch sử. Dashboard API và Screen bỏ qua dòng này trong các mục đếm. Fixture xác nhận chuyển đi, chạy lại và chuyển về cùng ID mà không tạo thêm dòng active. |

- **Bằng chứng workflow:** [67 unit tests](../../../.cache/agri145-review-fixes-unit.log), artifact Vitest `run-case` [khớp selector](../../../.cache/agri145-case-configured-yk09int1/results.json) và [không khớp selector](../../../.cache/agri145-case-unmatched-igbl2hw_/results.json). `sync --dry-run` đọc 47 testcase, 47 `unchanged`.
- **Frontend:** [Vitest đầy đủ](../../../.cache/agri145-review-fixes-vitest.log) **81 file / 576 test pass**. `run screen` pass **9/9**, validator chấp nhận [3 bản ghi](../../../.cache/agri145-review-fixes-screen-e1e2704bc2d44835a0f9ba1a14952bf5/results.json). TypeScript và Biome trên hai file TSX thay đổi đều pass. Chromium chạy kịch bản lưu kết quả với API stub, request ảnh có Bearer trả HTTP 200 và ảnh giải mã được ở chiều rộng 224 px.
- **Playwright UI:** **40/40 pass** trong **102.523 giây** trên output Next.js đã compile. Validator chấp nhận [41 bản ghi](../../../.cache/agri145-review-fixes-browser-edfb7ee4b35547768d3257b28294472b/results.json). Gitleaks local quét thêm `--all` (**279 commit**) và không báo phát hiện.
- **Build local:** [Turbopack build](../../../.cache/agri145-review-fixes-build-retry.log) compile và kiểm tra TypeScript thành công rồi dừng vì `EPERM` khi tạo thư mục/symlink để đóng gói `.next/standalone` trên Windows. Kiểm tra Chromium dùng `next start` với output đã compile.
- **Còn lại:** Chưa chạy API .NET và Live System E2E với Docker do daemon từ chối kết nối. Công thức và thao tác chuyển tab mới được kiểm bằng fixture, chưa ghi lên Google Sheets. Cần CI trên commit chứa bản sửa và approval của reviewer trước khi merge.

## 2026-11-21 Snapshot Sheets và số liệu active

- **Mốc đồng bộ:** `sync --sheets` đọc snapshot từ tab ẩn `_AgriVision Sync State` trong spreadsheet API. Lần đầu khởi tạo dùng state cục bộ hoặc mốc Git. Các lần sau ưu tiên snapshot đã lưu. `sync --dry-run` vẫn đọc local/Git và không mở Sheets client.
- **Thử lại sau lỗi:** Trước khi ghi dòng đích, lưu những vị trí Sheet có thể được tạo trong lượt hiện tại. Chỉ xác nhận registry mới sau khi ghi chi tiết và dashboard xong. Nếu lượt lỗi giữa chừng, snapshot xác nhận vẫn giữ registry cũ và lượt tiếp theo có thể xử lý cả tab đích đã bị bỏ lại. Snapshot dạng JSON chia đoạn, cập nhật tab ẩn bằng một batch cấu trúc. [Sheets API batchUpdate](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate)
- **Số liệu:** Công thức dashboard API/Screen loại cả dòng `[Moved]` và dòng có evidence `[Deprecated]`, kể cả tab nguồn không còn testcase trong registry. Trạng thái cũ vẫn nằm trên dòng lịch sử. Nếu thêm lại ID, sync phục hồi Execution từ cấu hình hoặc kết quả mới và bỏ nhãn Deprecated cũ.
- **Kiểm chứng:** [69/69 workflow unit tests](../../../.cache/agri145-sync-checkpoint-tests.log), gồm fixture so với snapshot đã xuất bản, ngắt sau khi ghi dòng, phục hồi khi registry quay về, và công thức ở tab chỉ còn dòng lịch sử. `run screen` pass **9/9**, validator nhận [3 bản ghi](../../../.cache/agri145-sync-checkpoint-screen-817950a70b0948eea5643dbc85fa1571/results.json). Dry-run **47/47**, Python syntax và YAML **7 jobs** pass.
- **Còn lại:** Chưa tạo checkpoint hoặc ghi thử live. Mốc bootstrap cần khớp lần ghi cuối trước khi bật bản mới trên Sheet chính. API và Live System E2E chưa chạy vì Docker từ chối kết nối. Bản sửa chưa có CI từ xa.

### Review plan Level 2

- Tách theo trách nhiệm sau khi chốt baseline mới. Đặt module production là `case_runners.py` hoặc `runners.py`, để unittest discovery chỉ thu test files. Chiều import là `workflow.py` → `runners` → `sheets_sync` → `registry_state`. Hai module trung gian có thể đọc registry qua module gốc.
- Tách cơ học từng module, chuyển patch tới tên mà hàm tra cứu lúc chạy, rồi đo parity qua CLI và artifact. Giữ re-export tường minh các entrypoint thật sự dùng. Chụp baseline sau bản sửa snapshot, gồm khôi phục sau ghi một phần và bộ lọc `[Deprecated]`.
- Giữ fallback dashboard, migration conditional format và các key mô tả trong đợt tách. Fixture dashboard hiện có đường chạy thiếu `summary_cell_refs`. Việc biến key này thành bắt buộc là thay đổi hành vi. Dọn fallback, helper thực sự không còn caller và fixture boilerplate trong diff nhỏ sau khi có parity.

### Chuẩn bị tách module Level 2 (2026-11-21)

- [Plan đã chỉnh](../../plans/AGRI-145-testcase-workflow-refactor-plan.md) dùng `case_runners.py`, tách cơ học từng nhóm trước cleanup và bổ sung kiểm tra tương đương theo CLI, artifact và lệnh ghi Sheets trên fixture.
- Dọn nhẹ `sync()` bằng cách dùng lại bảng tra vị trí hiện tại/đang ghi dở khi dựng journal. So trước/sau cho kết quả giống hệt ở **39 chữ ký**, JSON dry-run **47 case** và **11 bản ghi trace** gồm ghi dòng, cập nhật dashboard và snapshot trong fixture sync bị ngắt rồi thử lại.
- **69/69** unit tests pass. Hai lượt `run screen` từ repo root và `frontend/` đều pass **9/9**, validator nhận **3** bản ghi mỗi lượt. Hai artifact có nội dung khớp sau khi chuẩn hóa thời lượng, timestamp và run ID. [Baseline và checksum](../../../.cache/agri145-level2-baseline/comparison.json)
- Chưa thực hiện giai đoạn dời module. Ghi–đọc lại Sheets, API .NET và Live System E2E nằm ngoài lượt baseline cục bộ này.

## 2026-11-21 Kết quả thực thi Level 2

- Tách `registry_state.py`, `sheets_sync.py` và `case_runners.py`. `workflow.py` còn **153 dòng** và giữ vai trò CLI cùng re-export tường minh. Dời **25 test Sheets** và **11 test runner** về đúng module và cập nhật namespace của mock.
- Sau từng bước dời, suite pass **69/69**. Sau khi đạt parity, bỏ hai helper đọc cột Sheets đã xác nhận thừa. CI `workflow-smoke` compile **6 module production** và dùng discovery lấy đủ **4 suite**.
- [Artefact đối chiếu](../../../.cache/agri145-level2-baseline/split-comparison.json) xác nhận **39 chữ ký**, tên của **69 test**, JSON dry-run **47 testcase** và thứ tự/payload của **11 thao tác fixture Sheets** khớp baseline. `run screen` từ repo root và `frontend/` đều pass **9/9**, validator nhận **3** bản ghi mỗi lượt. Hai artifact khớp baseline sau chuẩn hóa.
- `run playwright` với output Next.js đã compile pass **40/40** trong **98.657 giây**. Validator chấp nhận [41 bản ghi](../../../.cache/agri145-level2-baseline/split-playwright/results.json), đủ mọi ID Playwright trong cấu hình và `RUN-playwright`. Gitleaks không báo phát hiện trên diff và các file mới. `git diff --check` pass.
- API integration và Live System E2E còn bị chặn vì Docker từ chối kết nối. Chưa ghi Google Sheets thật hoặc xác minh CI trên commit chứa bản tách.

## Kiểm tra trước commit

**2026-11-21, branch `AGRI-145-testcase-design-demo`, working tree trên `d9a9afc`.** Tách riêng dòng testcase, công thức, summary, Sheets API và điều phối sync. Runner, parser report và HTTP contract có module riêng. File production lớn nhất còn **429 dòng**. File test lớn nhất còn **521 dòng**. [Plan cập nhật](../../plans/AGRI-145-testcase-workflow-refactor-plan.md)

| Phát hiện | Bản sửa và bằng chứng |
| --- | --- |
| Rerun cũ có thể ghi đè Sheets mới | CI đối chiếu SHA với đầu `main` trước bước giải mã khóa, đồng thời yêu cầu bốn job tạo artifact và job tổng hợp thành công. Fixture Git remote cục bộ trả **0** cho SHA hiện tại, **1** cho rerun cũ hoặc remote thiếu `main`. [Log](../../../.cache/agri145-sheets-revision-check.log) |
| Report lỗi làm mất artifact | TRX, Vitest và Playwright lỗi đọc hoặc sai cấu trúc đều ghi kết quả từng case và `RUN-*`, kèm lý do và exit khác 0. Runner cũng báo lỗi với ID đã cấu hình nhưng thiếu trong registry. Hai lệnh kiểm HTTP trả lỗi đúng exit code và xác minh payload thực tế. |
| Gián đoạn khi nhân bản tab và trạng thái cũ khi thêm lại testcase | Nhân bản và xóa giá trị testcase mẫu trong cùng batch. Fixture retry giữ tab đã tạo và không để lại dòng mẫu. Testcase được thêm lại dùng trạng thái hiện tại, mặc định `Not run` nếu chưa có kết quả mới. Tên tab có dấu nháy đơn được escape chung ở đọc, ghi và công thức. |
| Next.js 16.4.1 làm build dừng ở bước kiểm tra bảo mật | Cập nhật lên **16.4.5** và chỉ thay các mục lockfile cần cho bản vá. Frozen install, build standalone và Playwright trên bản mới đều pass. [Bản phát hành Next.js](https://github.com/vercel/next.js/releases/tag/v16.4.5) |

| Kiểm tra cục bộ | Kết quả |
| --- | --- |
| Workflow Python, compile, YAML và secret scan | **82/82** unit test ở **3** process mới. `compileall`, `actionlint`, Gitleaks và `git diff --check` pass. [Unit log](../../../.cache/agri145-final/workflow-3.log) |
| CLI và Sheets fixture | **39** chữ ký, dry-run **47** testcase và thứ tự **11** thao tác giữ nguyên. Payload chỉ thay ở ô của testcase được thêm lại, từ `Passed` cũ sang `Not run`. |
| API với Testcontainers và Docker local | **294/294** API tests pass. Health và Guest contract thật pass **2/2** sau khi Docker Desktop hoạt động lại. [TRX](../../../.cache/agri145-final/api-verified/api-results.trx) · [Contract log](../../../.cache/agri145-final-live-contract-verified.log) |
| Frontend và Playwright UI | Vitest **576/576** ở **81** file với 2 workers. `run screen` **9/9** từ repo root và `frontend/`. Chromium trên Next.js 16.4.5 standalone với API stub pass **40/40**. [Vitest](../../../.cache/agri145-final-frontend-verified.log) · [Playwright](../../../.cache/agri145-final-browser-patched.log) |
| Artifact và Google Sheets chỉ đọc | Validator tổng hợp chấp nhận **49** bản ghi, gồm **46** testcase tự động và **3** bản ghi nhóm. Đối chiếu trực tiếp thấy **47/47** ID xuất hiện đúng một lần ở tab dự kiến trong **13** tab quản lý. Cột execution khớp cấu hình ở **46** dòng API/Screen có cột này. Viewpoint có một ID và chưa có runner. [API](https://docs.google.com/spreadsheets/d/1BBHMgQMQMMFzrMlxzjRHDd73QATmPVUvqpf6gKkjsUg/edit) · [Screen](https://docs.google.com/spreadsheets/d/1p1CN5KM1PVFcYvPD_rvfziO8rxcYgljG56LUb0DSCIQ/edit) · [Viewpoint](https://docs.google.com/spreadsheets/d/1wFM32VTHADjP-DnB3yLTZ5WjbPwDEs2HDOgnvcN0TbA/edit) |

Lượt đầu Vitest có ba timeout và nhóm API đạt 293/294. Lượt API kế tiếp bị lỗi kết nối Docker. Các số trong bảng lấy từ lượt nghiệm thu mới. [Ảnh bằng chứng](../../../.cache/agri145-final/precommit-evidence.png)

**Còn lại trước merge:** duyệt report, sau đó chạy CI đúng commit mới và nhận review theo quy trình PR. Lượt này giữ index rỗng và chỉ đọc Google Sheets thật. Luồng ghi được kiểm bằng fixture. Full Live System E2E riêng chưa chạy lại. Guard SHA áp dụng từ bản workflow này trở đi.

## Kiểm tra Playwright sau push

- Trên cùng SHA `f088a15`, lượt push chạy **39/40** Playwright. `E2E-CAT-03` fail và validator ghi đúng hai bản ghi lỗi `E2E-CAT-03` và `RUN-playwright` trong **49** bản ghi. Lượt pull request riêng của cùng SHA pass. [Lượt push](https://github.com/KayPham05/AgriAI/actions/runs/44896167556) · [Lượt pull request](https://github.com/KayPham05/AgriAI/actions/runs/44896170058)
- Artifact cũ chỉ giữ dòng cuối `- alert`, nên chưa xác định được assertion gốc từ lượt đỏ. Ca cũ chạy riêng **8/8** lần pass cục bộ. Đã xác nhận bằng fixture rằng parser cũ làm mất tiêu đề assertion và locator, rồi sửa để giữ hai thông tin đó trong mô tả lỗi có giới hạn.
- `E2E-CAT-03` giờ chờ URL sau đổi trang và lọc cây, kiểm tra request kết hợp ID cây với từ khóa, rồi bấm liên kết trong đúng thẻ thuốc. Các assertion phân trang, kết quả tìm kiếm và chi tiết thuốc vẫn được kiểm.
- **Kết quả cục bộ sau sửa:** Catalog pass **4/4** ở cả **3** process mới. Workflow Playwright pass **40/40** trong **89,093 giây** với Chromium headless, Next.js 16.4.5 standalone và ApiStub. Validator chấp nhận **41** bản ghi. Python pass **83/83**, `actionlint`, Gitleaks và `git diff --check` pass. [Ảnh bằng chứng](../../../.cache/agri145-cat03-fixed/evidence.png) · [Artifact Playwright](../../../.cache/agri145-cat03-fixed/group/results.json)

## Tài liệu liên quan

- Workflow: `.github/workflows/testcase-workflow.yml`
- Runner: `tools/testcase-workflow/`
- Kế hoạch tách module: [AGRI-145-testcase-workflow-refactor-plan.md](../../plans/AGRI-145-testcase-workflow-refactor-plan.md)
- Hướng dẫn chuyển đổi: `docs/notes/production_test_automation_guide.md`
- Đặc tả ma trận E2E Frontend: [frontend_e2e_test_specification.md](frontend_e2e_test_specification.md)
- Checklist chạy tay cho các luồng cần hệ thống thật: [manual_e2e_test_cases.md](manual_e2e_test_cases.md)
- Hướng dẫn thao tác từng bước (Runbook) cho 10 ca Manual E2E: [manual_e2e_execution_guide.md](manual_e2e_execution_guide.md)

## Manual E2E trên Google Sheets

### [2026-11-27 10:26 +07:00] Bổ sung checklist Manual E2E

- **Changed** — Thêm tab `Manual E2E` trong Testcase Screen với 10 ca từ [checklist](manual_e2e_test_cases.md#3-ma-trận--checklist-10-ca-manual-e2e). Tab này được quản lý độc lập với registry đồng bộ của CI. [Tab Manual E2E](https://docs.google.com/spreadsheets/d/1p1CN5KM1PVFcYvPD_rvfziO8rxcYgljG56LUb0DSCIQ/edit#gid=145100)
- **Verified** — Đọc lại qua Google Sheets API, đối chiếu đủ **10/10 ID**, **100/100 ô dữ liệu** và **10/10 bằng chứng**. Trạng thái `Passed` lấy từ lượt chạy tay ngày 17–18/11/2026 trên commit `89c40dd`. Job `sheets-sync` của lượt chạy trên `main` hoàn tất thành công trước lần ghi tab Manual. [Lượt chạy CI](https://github.com/KayPham05/AgriAI/actions/runs/45933645589/job/140293040351)
- **Remaining** — Đã hoàn tất việc bổ sung 10 ca lên Sheet.

### [2026-11-27 10:35 +07:00] Chuẩn bị vùng nhập ca Manual E2E mới

- **Changed** — Chuẩn bị vùng `A14:J100` với bộ lọc, dropdown ưu tiên và trạng thái. Nhập ID sẽ tự điền `Not run` và `Manual`. ID trùng được tô màu. [Vùng nhập ca](https://docs.google.com/spreadsheets/d/1p1CN5KM1PVFcYvPD_rvfziO8rxcYgljG56LUb0DSCIQ/edit#gid=145100&range=A14)
- **Verified** — Đọc lại đủ **87/87 dòng** đã chuẩn bị và đối chiếu **10/10 ca** hiện có. Kiểm tra trực tiếp hai dòng tạm, xác nhận giá trị mặc định, cảnh báo ID trùng và cập nhật trạng thái. Đã xóa dữ liệu thử và khôi phục công thức mặc định.
- **Remaining** — Vùng nhập đã chuẩn bị đến dòng 100.

## Dữ liệu mẫu bán hàng

### [2026-11-27 14:25 +07:00] Gỡ tab mẫu khỏi ba bảng tính

- **Changed** — Sau khi người dùng xác nhận đã sao lưu, gỡ ba tab Voucher, KhachHang, UpdateSanPham khỏi API và năm tab `SR_001`–`SR_005` khỏi mỗi bảng tính Screen và Viewpoint. Cập nhật số thứ tự và công thức tổng theo các dòng còn lại.
- **Verified** — Đọc lại qua Google Sheets API. Dữ liệu và công thức trên mọi tab chi tiết giữ lại khớp bản đọc trước khi gỡ. Ba tab tổng quan không có lỗi công thức, đủ 13 liên kết và lần lượt có 4 ca API, 42 ca Screen và 1 mục Viewpoint. Tab Manual E2E vẫn chứa đủ 10 ca.
- **Remaining** — Đã hoàn tất phạm vi gỡ dữ liệu mẫu.

### [2026-11-27 15:18 +07:00] Chuẩn hóa Manual E2E và tổng hợp vào Report

- **Changed** — Tab `Manual E2E` dùng bố cục của `WEB-E2E-SYSTEM`: thống kê kết quả/execution/type, bảng chi tiết từ dòng 15, dropdown và màu trạng thái; giữ ưu tiên tại cột L, cảnh báo ID trùng và mặc định cho dòng 25–100. Report thêm dòng liên kết Manual E2E và cập nhật tổng/tỷ lệ. [Report trực tiếp](https://docs.google.com/spreadsheets/d/1p1CN5KM1PVFcYvPD_rvfziO8rxcYgljG56LUb0DSCIQ/edit#gid=0&range=A16:Q18)
- **Verified** — Google Sheets API đọc lại đủ **10/10 ca**, giữ nguyên ID, nội dung kịch bản, ưu tiên, trạng thái và bằng chứng; tab mẫu không đổi, không có lỗi công thức trong vùng kiểm tra. Report có **52 total / 52 Passed / 42 Auto / 10 Manual**, loại **14 UI / 29 Function / 9 Validate**; phân loại Manual được bổ sung theo nội dung ca. Kiểm tra thêm ca tạm: mặc định `Not run`/`Manual`, tổng tăng lên 53, Manual lên 11, trạng thái chuyển `Testing`; đã xóa ca tạm và xác nhận tổng trở lại 52. Đã xem bố cục Manual và dòng tổng Report trên Edge. [Snapshot và yêu cầu API cục bộ](../../../.cache/manual_sheet_20261127/after.json)
- **Remaining** — Hoàn tất phạm vi định dạng/tổng hợp Sheet. Không chạy lại ứng dụng hoặc 10 ca Manual; kết quả Manual vẫn thuộc ngày 17–18/11/2026, commit `89c40dd`. Registry tự động không thay đổi; dòng Manual được giữ theo cơ chế bảo toàn dòng ngoài registry của `tools/testcase-workflow/sheets_summary.py`.

### [2026-11-27 15:24 +07:00] Đọc lại Sheets và cập nhật kế hoạch mở rộng API

- **Changed** — Lưu [kế hoạch API](../../plans/AGRI-145-api-testcase-sheets-plan.md) sau phản biện, bổ sung baseline Manual A:L từ dòng 15, vùng nhập 25–100, bảo toàn Report và bằng chứng lịch sử. Ghi nhận filter hiện chỉ phủ I14:J100 và điều kiện đếm ca cần cả ID/Sub Category để kiểm trên fixture.
- **Verified** — Chỉ dùng scope `spreadsheets.readonly` và GET để đọc ba bảng tính lúc 15:21 +07:00; xác nhận API 4, Screen 52 = 42 Auto + 10 Manual, Manual 10 ID duy nhất/overlap registry 0, snapshot 47 ID/pending 0, không lỗi công thức trong A1:Q110 đã đọc. [Baseline cục bộ](../../../.cache/api_sheet_plan_review_20261127/baseline.json). Kiểm mã nguồn `sheets_summary.py`/`sheets_sync.py` về bảo toàn dòng ngoài registry; không thực thi sync.
- **Remaining** — Chưa triển khai 10 ca API, min_trx_matches hoặc fixture; chưa chạy lại suite hay publish. Không sửa dữ liệu/cấu trúc Google Sheets, không kiểm thao tác sort hoặc nhập thử trên Sheets thật.

### [2026-11-27 16:13 +07:00] Bổ sung bốn điểm kỹ thuật cho kế hoạch API

- **Changed** — Cập nhật [kế hoạch API](../../plans/AGRI-145-api-testcase-sheets-plan.md): tối ưu GET bằng cache metadata/A:Z, guard selector so khớp FQN, đặt min TRX cho PRED-01 Theory, chốt `summary_name` và trường nội dung đủ cho 10 ca.
- **Verified** — Đối chiếu `sheets_sync.py`, `sheets_rows.py`, `test_workflow.py`, fixture `test_case_runners.py` và `cases.json`; xác nhận hiện có selector `~`, guard chỉ đối chiếu method cuối, schema đọc header riêng và fixture PRED-01 có hai dòng TRX.
- **Remaining** — Chưa sửa workflow/parser/fixture hay đo GET bằng fake client; mốc 54/69/34 GET và quota 60 reads/phút là ước tính trong yêu cầu, cần xác nhận khi triển khai. Sheets vẫn không bị ghi.

### [2026-11-27 17:04 +07:00] Triển khai mở rộng 10 ca API và tối ưu GET Sheets

- **Changed** — Bổ sung 10 ca API ưu tiên (`API-PRED-03/04`, `API-AUTH-01/02`, `API-ADMIN-01/02`, `API-GUEST-SAVE-01/02`, `API-HIST-01/02`) vào `tools/testcase-workflow/config/cases.json` (tổng 57 ID = 14 API + 42 Screen + 1 Viewpoint) và `groups.api.case_ids` trong `test-groups.json` (12 ID `.NET`); chuẩn hóa toàn bộ 12 selector `.NET` sang `FullyQualifiedName=AgriVision.ApiTests.Controllers.<Class>.<Method>`, chốt `summary_name` (`Login`, `GetMe`, `AdminAuthorization`, `GuestSave`, `PredictionHistory`, `CreatePrediction`) và đặt `min_trx_matches` (`API-PRED-01`: 3, `API-AUTH-01`: 2, `API-ADMIN-01`: 2, `API-GUEST-SAVE-02`: 3). Cập nhật `registry_state.py`, `runner_reports.py` (ưu tiên `Failed` > `Blocked` > `Passed` cho cả `run_group` và `run_case`), `sheets_client.py` (cache `sheet_metadata`/`spreadsheet_locale` theo spreadsheet ID và cập nhật/invalidate an toàn khi tạo tab hoặc lỗi ghi), `sheets_rows.py`/`sheets_sync.py` (dùng chung buffer `A:Z` cho `validate_detail_schema`), cùng bộ test/fixture tại `test_workflow.py`, `test_case_runners.py`, `test_sheets_client.py`, `test_sheets_rows.py`, `test_sheets_sync.py`.
- **Verified** — `python -m compileall -q tools/testcase-workflow` pass; `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -q` pass **114/114 tests** (`3.650s`), bao gồm guard FQN đầy đủ (`=`/`~`), `set(groups.api.case_ids) == 12` ID `.NET`, parser Theory/`min_trx_matches` (`Failed`/`Blocked`/`Passed`/`NotExecuted`/thiếu dòng/vừa thiếu vừa lỗi), fixture 57 ca xác nhận **1 metadata GET mỗi spreadsheet** và `0` header GET dư (tổng `<= 34 GET/lượt`, dưới quota 60/phút), chạy sync 2 lần idempotent không trùng tab/ID/Deprecated, và bảo toàn nguyên vẹn tab `Manual E2E` (`A15:L24`, `A25:L100`, ca thứ 11 thành `53 = 42 Auto + 11 Manual`, dòng nháp nhập dở không bị ghi đè, biên dòng 100). `workflow.py sync --dry-run` xuất **57** ca (`10` `add`, `0` `deprecated`); đối chiếu parser trên TRX cũ trong cache `.cache/agri145-final/api-verified/api-results.trx` (294/294) khớp đủ **12/12** ID `.NET` với `trx_matches` = `3/1/1/1/2/1/2/1/1/3/1/1`. `git check-ignore -v angelic-tracer-477405-b6-4e7d814654bf.json` và `git diff --check` pass.
- **Remaining** — `AgriVision.ApiTests` chạy mới trên Docker/Testcontainers **Blocked** cục bộ do Docker Desktop daemon chưa chạy (`npipe:////./pipe/dockerDesktopLinuxEngine` không sẵn sàng); cần chạy lại suite API với Docker hoặc trên CI PR, review, merge vào `main` rồi publish một lượt qua CI `sheets-sync` và đọc lại Sheets sau publish. Không ghi live Google Sheets, commit hay push trong lượt này.

### [2026-11-28 13:56 +07:00] Tạo báo cáo review triển khai mở rộng 10 ca API

- **Changed** — Tạo báo cáo review chi tiết tại [api_expansion_review.md](api_expansion_review.md), đối chiếu toàn bộ diff working tree với [plan API](../../plans/AGRI-145-api-testcase-sheets-plan.md).
- **Verified** — Rà soát tĩnh từng module (`runner_reports.py`, `sheets_client.py`, `sheets_sync.py`, `test_workflow.py`, `test_sheets_sync.py`, `.github/workflows/testcase-workflow.yml`) và trạng thái Docker/Git; ghi nhận **0 lỗi P0/P1**, **3 finding P2** (`FullyQualifiedName=` còn khớp `test_name`, guard FQN chưa giới hạn trong thân `public class`, `batch_requests` chưa invalidate `_metadata_cache` trên `deleteSheet`/`updateSheetProperties` + `viewpoint` gọi thừa 1 `GET` locale), **1 finding P3** (fixture Manual thiếu kiểm lệch `execution`, tra động dòng Report và biên dòng 100/101) cùng lưu ý tách file `test_sheets_sync.py` (`988` dòng) và tách nhánh mới từ `main`. Không chạy lại test hay ghi Sheets trong lượt tạo báo cáo.
- **Remaining** — Quyết định và xử lý các finding F1–F4, tách `test_api_expansion_sync.py`, chạy fresh `AgriVision.ApiTests` trên Docker/CI và mở PR từ `main` để publish.

### [2026-11-28 14:25 +07:00] Xử lý finding F1–F4, tách file test & kiểm chứng kết hợp

- **Changed** — Khắc phục **4/4 finding (F1–F4)** và cập nhật [api_expansion_review.md](api_expansion_review.md): **F1** (`runner_reports.py`, `test_case_runners.py` — nhánh `FullyQualifiedName=` chỉ so `full_method_name == target`, giữ fallback khi thiếu `<TestDefinitions>`); **F2** (`test_workflow.py` — `_validate_dotnet_selector_in_source` bỏ comment/chuỗi C#, trích phạm vi namespace và thân `public [sealed|partial] class` cân bằng, bắt buộc method `public` có `[Fact]`/`[Theory]`); **F3** (`sheets_client.py`, `sheets_sync.py`, `test_sheets_client.py` — invalidate `_metadata_cache` trong `batch_requests` cho 7 lệnh cấu trúc, giữ cập nhật tại chỗ cho `ensure_sheet`/`save_sync_snapshot`, bỏ gọi `_resolve_formula_separator` thừa trên `viewpoint`); **F4 & tách file** (`test_sheets_sync.py` `988` → `577` dòng, tách fixture API + `Manual E2E` sang `test_api_expansion_sync.py` `800` dòng kèm kiểm drift `execution != Manual`, tra động dòng `Report`/`Total` khi dịch hàng, đánh giá công thức mặc định `I25`/`J25` cho ca thứ 11 và biên dòng `100`/`101`).
- **Verified** — **Passed:** `compileall` (exit `0`), `unittest discover` **121/121** (`2.056s`), `sync --dry-run` (**57** ca: `10` `add`, `47` `unchanged`, `0` `deprecated`), fixture 57 ca **28 GET/lượt** giống nhau ở `run1`/`run2` (`api` `11`, `viewpoint` `3` với **`0` locale GET**, `screen` `14`; **`0`** header GET dư), `git diff --check` và `git check-ignore` (`.gitignore:147`). **Cached:** parse TRX `.cache/agri145-final/api-verified/api-results.trx` (`294/294`) khớp **12/12** ID `.NET` Passed (`trx_matches` = `3/1/1/1/2/1/2/1/1/3/1/1`; không thay thế fresh run). **Blocked:** fresh Docker/Testcontainers `workflow.py run api` (Docker Desktop daemon tắt). **Unrun:** GitHub Actions CI & publish live Google Sheets. Chi tiết tại [api_expansion_review.md](api_expansion_review.md).
- **Remaining** — Tách nhánh mới từ `origin/main` (working tree hiện ở nhánh đã merge `AGRI-145-testcase-design-demo`), chạy fresh `AgriVision.ApiTests` trên Docker/CI, mở PR kiểm đủ `59` bản ghi rồi merge và publish qua `sheets-sync`. Ghi chú nhỏ không chặn merge: `SheetsClient.batch_requests` chưa invalidate `_locale_cache` cho `updateSpreadsheetProperties` (luồng sync không dùng).

### [2026-11-28 14:46 +07:00] Lập báo cáo đánh giá cấu trúc `tools/` và lộ trình chống phình file

- **Changed** — Tạo báo cáo [tools_structure_assessment.md](tools_structure_assessment.md) khảo sát toàn bộ `tools/testcase-workflow/` (12 file runtime `3,141` dòng, 10 file test `4,543` dòng, 6 file trong `config/`), phân tích 4 nguyên nhân gốc gây phình file (cấu trúc phẳng chưa có `tests/`+`helpers/`, lặp 4 bộ giả lập Sheets với `20` class fake, `test_workflow.py` `908` dòng gộp 4 trục trách nhiệm, `cases.json` `1,260` dòng và `state.json` nằm chung `config/`), đề xuất cấu trúc đích, lộ trình 4 giai đoạn và bộ quy tắc chống phình file kèm guardrail tự động.
- **Verified** — Số liệu đo trực tiếp bằng phân tích Python AST và thống kê file trên `tools/testcase-workflow/*.py` + `config/*`, đối chiếu với `.agents/rules/directory_structure.md` và `.github/workflows/testcase-workflow.yml`. Không thay đổi code/test, không chạy lại suite hay ghi Google Sheets.
- **Remaining** — Triển khai theo lộ trình 4 giai đoạn (ưu tiên GĐ 1: tách `tests/` + `tests/helpers/` + chia `test_workflow.py` & `test_case_runners.py`) trong nhánh/PR refactor độc lập sau khi hoàn tất merge phần mở rộng API của `AGRI-145`.

## Nghiệm thu refactor cấu trúc tools (2026-11-28)

Đã thực hiện tuần tự GĐ 1 (tests/helpers), GĐ 2 (`tcworkflow/registry`, `sheets`, `runners`), GĐ 3 (`config/cases/`, state trong `.cache/`) và GĐ 4 (quy tắc/guardrail). Nhật ký được thêm sau từng giai đoạn. Chi tiết lệnh, giới hạn và toàn bộ thống kê dòng: [tools_structure_verification.md](tools_structure_verification.md).

| Kết quả | Baseline | GĐ 1 | GĐ 2 | GĐ 3 | GĐ 4 |
|---|---:|---:|---:|---:|---:|
| File Python | 22 | 33 | 39 | 40 | 40 |
| Python dài nhất (dòng) | 908 | 438 | 438 | 438 | 438 |
| Unittest pass | 120/121¹ | 121/121 | 121/121 | 128/128 | 131/131 |
| Dry-run nguyên văn | Baseline | Khớp | Khớp | Khớp | Khớp |

¹ Fixture Git ban đầu lỗi môi trường Windows, đã cô lập và kiểm chứng lại; không giảm/skip test. Baseline thật có 10 API case chưa publish; đã kiểm riêng snapshot tạm để xác nhận thay đổi cấu trúc không tạo add/update/deprecated. Các bằng chứng Docker/CI/live Sheets ở những mục trước thuộc các lần chạy lịch sử.

### [2026-11-29 00:17 +07:00] Push nhánh và mở PR #83

- **Changed:** Push ba commit `e5d492b`, `fd04355`, `35a5e55` lên `AGRI-145-api-expansion-verified`; mở [PR #83](https://github.com/KayPham05/AgriAI/pull/83), base `main`, với mô tả đầy đủ registry/refactor/validation/Manual preservation và nợ bảo trì. Cập nhật report/tasklog bằng follow-up chỉ gồm tài liệu.
- **Verified:** SHA remote khớp `35a5e55ccf9809cba4c57a5e87b90d95a4b2224c`; [run push 46168748043](https://github.com/KayPham05/AgriAI/actions/runs/46168748043) có workflow-smoke, backend-tests, frontend-tests, playwright-contract, live-contract, test-result-summary **success**; sheets-sync **skipped** đúng điều kiện nhánh. Local Gitleaks quét đủ **3** commit không có secret. Đây là CI của SHA trước follow-up tài liệu; không tuyên bố CI head mới đã pass.
- **Remaining:** CI event PR cho head cuối và domain reviewer chưa chấp thuận; chưa merge hoặc publish/readback Sheets. Không chạy lại suite local cho cập nhật tài liệu; source Python/JSON giữ nguyên bản **149/149** đã nghiệm thu.

### [2026-11-30 10:54 +07:00] Rà soát kế hoạch nghiệm thu API P0/P1

- **Changed** — Chốt [ma trận 30 ca và điều kiện nghiệm thu](../../plans/AGRI-145-api-contract-acceptance-plan.md), xử lý trùng ID, mapping route và bằng chứng TRX.
- **Verified** — Đối chiếu tĩnh 30 ID mới, 29 method hiện có và 1 method cần viết. PR #83 đã merge và [job publish](https://github.com/KayPham05/AgriAI/actions/runs/46239301686/job/141273087782) thành công.
- **Remaining** — Đọc lại baseline, triển khai, chạy suite và nghiệm thu CI/Sheets cho đợt 30 ca.

### [2026-11-30 17:10 +07:00] Nghiệm thu local 30 ca contract API

- **Changed** — Thêm 30 ID, cập nhật assertion và manifest, lưu TRX theo run ID, kiểm tập ID chính xác và bổ sung fixture 4→44/14→44 giữ Manual. [Ma trận và lý do điều chỉnh](api_contract_acceptance.md).
- **Verified** — 296/296 API xUnit và 57/57 biến thể thuộc 30 ca mới. 154/154 workflow, 9/9 Vitest, 40/40 Playwright, 2/2 live adapter, đúng 89 artifact Passed. Dry run theo snapshot live có 57 giữ nguyên, 30 thêm, 0 deprecated.
- **Remaining** — Chờ review local trước khi commit/push và mở PR. Chưa có CI cho revision mới, lượt publish main hoặc readback 44 ca trên Sheets.

### [2026-11-30 17:40 +07:00] Kiểm chứng trước commit và bàn giao preview PR

- **Changed** — Chốt một commit cho nhóm contract API và workflow theo yêu cầu commit/push của người dùng.
- **Verified** — Chạy mới **296/296 API xUnit**, **57/57** biến thể của 30 ID mới, **154/154 workflow**, 0 fail/skip. Tập artifact nghiệm thu local có đúng 89 ID Passed. [Bằng chứng trước commit](api_contract_acceptance.md#kiểm-chứng-trước-commit).
- **Remaining** — Người dùng tự mở PR vào `main`. CI theo SHA của PR, domain review, merge và publish/readback Sheets chờ sau bước đó.

### [2026-12-01 00:29 +07:00] Giới hạn push của Testcase workflow ở main

- **Changed** — Thêm `push.branches: [main]` và cập nhật kiểm tra cấu hình. PR tiếp tục chạy khi chỉ đổi mã nguồn. Lượt chạy thủ công và điều kiện ghi Sheets giữ theo cấu hình hiện hành. [Workflow](../../../.github/workflows/testcase-workflow.yml) · [Kiểm tra cấu hình](../../../tools/testcase-workflow/tests/test_config_contracts.py).
- **Verified** — Lượt [push nhánh làm việc](https://github.com/KayPham05/AgriAI/actions/runs/46402387422) và [PR](https://github.com/KayPham05/AgriAI/actions/runs/46460706039) trước thay đổi đều chạy cùng 6 job, bỏ qua `sheets-sync`. Kiểm tra cấu hình mới từ chối YAML cũ, `actionlint` và **154/154** unittest pass. Dry-run local đọc **87** ca, **0** deprecated.
- **Remaining** — Đối chiếu sự kiện Actions trên head mới sau push. Domain review, merge và publish/readback Sheets vẫn chờ trên PR #90.

### [2026-12-01 00:55 +07:00] Bổ sung gate, giới hạn ghi Sheets và dùng lại TRX

- **Changed** — `testcase-gate` kiểm sáu job gồm xác thực artifact. Ghi Sheets yêu cầu gate xanh và checkout `main` hiện hành. Lượt cũ chỉ bị hủy trong cùng PR. Testcase workflow dùng lại TRX của CI khi khớp sự kiện, checkout SHA, run/attempt và SHA-256. Khi thiếu báo cáo, runner chạy API trực tiếp sau live contract. [Cấu hình testcase](../../../.github/workflows/testcase-workflow.yml) · [Producer CI](../../../.github/workflows/ci.yml).
- **Verified** — `actionlint`, `compileall`, **160/160** unittest, dry-run **87** ca và **20/20** tình huống gate local đạt. Bộ đánh giá biểu thức GitHub Actions chạy **72/72** tổ hợp ghi Sheets và xác nhận nhóm hủy lượt chạy theo PR. Dùng lại TRX gốc **296/296** từ [CI lịch sử](https://github.com/KayPham05/AgriAI/actions/runs/46474198359) trong fixture local tạo **43/43** kết quả API và giữ bytes gốc. Bộ artifact kết hợp fixture qua bộ xác thực **89/89** ID. Có kiểm tra âm cho SHA, event, attempt, checksum và API outcome.
- **Remaining** — Quyền `write` hiện tại chưa sửa được ruleset và environment, xác nhận qua API và GitHub Settings. Cần quản trị viên áp required checks `ci-gate` và `testcase-gate`, giới hạn environment `testcase-sheets` ở `main`, rồi đọc lại cấu hình. Kiểm chứng GitHub Actions trên revision mới và nghiệm thu Sheets sau merge còn chờ.

### [2026-12-01 01:00 +07:00] Kiểm tra chính xác ref trước khi nạp khóa Sheets

- **Changed** — Bước kiểm tra phiên bản yêu cầu `GITHUB_REF` khớp chính xác `refs/heads/main` trước khi đối chiếu SHA và nạp khóa. Phép so sánh chuỗi trong biểu thức GitHub Actions bỏ qua chữ hoa, chữ thường. [Guard](../../../tools/testcase-workflow/verify_publish_revision.py) · [GitHub Docs](https://docs.github.com/en/actions/reference/workflows-and-actions/expressions#operators).
- **Verified** — Test mới tái hiện việc ref khác `main` được chấp nhận khi trùng SHA, sau sửa chặn `MAIN`, nhánh khác, tag và ref rỗng trước khi gọi Git. **5/5** test kiểm tra publish, **161/161** unittest toàn bộ, `actionlint` và `git diff --check` đạt.
- **Remaining** — Quyền quản trị GitHub và kiểm chứng sau push vẫn chờ. PR #90 còn mở, commit remote vẫn là `38166cb`.

### [2026-12-01 08:49 +07:00] Xác nhận cấu hình GitHub và ổn định kiểm tra report Playwright

- **Changed** — Người dùng lưu required checks và chính sách nhánh của environment. Runner Playwright so sánh dấu vết của file và SHA-256 để nhận diện nội dung mới khi timestamp trùng. [Runner](../../../tools/testcase-workflow/tcworkflow/runners/executors.py) · [Regression test](../../../tools/testcase-workflow/tests/test_case_runners.py).
- **Verified** — API GitHub xác nhận `main_protection` Active với `ci-gate` và `testcase-gate` từ GitHub Actions, đồng thời `testcase-sheets` chỉ cho phép `main`. Regression test ép cùng timestamp và kích thước thất bại trước sửa, đạt **100/100** lần sau sửa. **161/161** unittest, `actionlint`, `compileall`, `git diff --check` và dry-run **87** ca đạt. [Ruleset](https://api.github.com/repos/KayPham05/AgriAI/rulesets/24791960) · [Chính sách environment](https://api.github.com/repos/KayPham05/AgriAI/environments/testcase-sheets/deployment-branch-policies).
- **Remaining** — Xác nhận cả hai gate trên head sau push, đối chiếu việc dùng lại TRX trong Actions. Publish và readback Sheets chờ sau domain review và merge.

### [2026-12-01 08:56 +07:00] Tải TRX lên trước nhóm integration

- **Changed** — CI chạy và tải TRX API lên trước nhóm PostgreSQL/adapter integration. Hai suite tiếp tục có cùng điều kiện chạy và coverage riêng; CI vẫn tổng hợp khi cả ba suite backend thành công. Bổ sung regression test thứ tự upload.
- **Verified** — Trên `f17668a`, bước tìm TRX hoàn tất lúc `08:55:07 +07:00` và CI tải artifact lên lúc `08:55:28 +07:00`. Đường chạy API dự phòng và `ci-gate` thành công. Regression thứ tự thất bại trước sửa; fresh **162/162** unittest, `actionlint` và `git diff --check` đạt sau sửa. [CI lượt đầu](https://github.com/KayPham05/AgriAI/actions/runs/46556571263) · [Testcase lượt đầu](https://github.com/KayPham05/AgriAI/actions/runs/46556571280).
- **Remaining** — Kiểm chứng đường tái sử dụng TRX và hai gate trên GitHub ở commit follow-up. Publish và readback Sheets chờ merge.

### [2026-12-01 10:29 +07:00] Xử lý các điểm nhỏ sau review PR #90

- **Changed** — Cho phép lưu TRX khi thư mục run đã tồn tại và chỉ chuẩn bị tab chi tiết API khi có cấu hình cùng testcase API. Workbook API vẫn lưu journal/snapshot của cả lượt sync. `API-RESET-03` tiếp tục kiểm chứng 401, cấu trúc mã công khai và DB reason `password_reset`. Follow-up backend cần sửa ánh xạ mã HTTP từ `admin_logout` thành `password_reset` cho phiên bị thu hồi do reset, giữ `admin_logout` cho thao tác của quản trị viên, rồi siết assertion thành `code == "password_reset"`.
- **Verified** — Fresh **163/163** unittest. Regression lưu TRX tái hiện `FileExistsError` trước sửa và pass sau sửa. TRX import sai định dạng vẫn giữ nguồn CI và đường dẫn TRX trên **2/2** bản ghi. Dry-run có **87** ca, gồm **44** API trên **15** tab. Hai gate trên `d319302` pass ở attempt **1**. Job backend tìm và dùng lại TRX thành công, bỏ qua lượt chạy API dự phòng. [CI](https://github.com/KayPham05/AgriAI/actions/runs/46559129761) · [Job dùng lại TRX](https://github.com/KayPham05/AgriAI/actions/runs/46559129775/job/142343374243).
- **Remaining** — Chờ review và merge. `sheets-sync` skip trên event PR. Sau merge, xác nhận job `sheets-sync` của SHA trên `main`, đọc lại đúng tập ID và trạng thái của **44 dòng active / 15 tab**, đối chiếu overview cùng `results.json`, TRX và metadata run/attempt. [Job Sheets của PR](https://github.com/KayPham05/AgriAI/actions/runs/46559129775/job/142343629643) · [Tiêu chí nghiệm thu](../../plans/AGRI-145-api-contract-acceptance-plan.md).

### [2026-12-01 10:32 +07:00] Kiểm chứng lại trước khi push thay đổi sau review

- **Changed** — Fast-forward nhánh local lên `d319302` trước khi đóng gói thay đổi sau review theo yêu cầu push. Hai revision trước và sau fast-forward có cùng cây Git.
- **Verified** — Chạy lại **163/163** unittest, gồm regression thư mục TRX và fixture Sheets với hai baseline **4→44** và **14→44**. Dry-run có **87** ca, **44** ID API phân biệt trên **15** tab và **0** deprecated. `compileall` đạt. Test hook end-to-end bị sandbox Windows chặn ở lần đầu, sau đó **9/9** Git hook test đạt khi chạy lại ngoài sandbox.
- **Remaining** — Đối chiếu hai gate của commit mới trên PR #90. Nghiệm thu Sheets chờ commit đã merge vào `main`.

### [2026-12-01 11:07 +07:00] Khôi phục publish và nghiệm thu API trên main

- **Changed** — Attempt 1 dừng khi đọc snapshot vì tab nội bộ `_AgriVision Sync State` đang hiện. Kiểm chứng payload hợp lệ với **57** ca, **14** API và **0** pending. Khôi phục thuộc tính ẩn và so sánh toàn bộ ô snapshot trước/sau để xác nhận dữ liệu được giữ nguyên. Chạy lại riêng `sheets-sync` trên merge SHA `059e7fb8fa0f6a8d35f1f803b0562daf4995a257`. [Job lỗi](https://github.com/KayPham05/AgriAI/actions/runs/46571929315/job/142386500381) · [Job publish attempt 2](https://github.com/KayPham05/AgriAI/actions/runs/46571929315/job/142388829466).
- **Verified** — Attempt **2** của run `46571929315` pass kiểm tra tip `main` và publish. API đọc lại **44/44** ID duy nhất trên **15** tab, khớp H/I/J/K/L/M với registry và artifact. `Report bug` xác nhận **44 total**, **44 passed**, **0 failed/blocked/not run**. Snapshot mới có **87** ca, **0** pending. Bốn artifact có **89/89** bản ghi đạt. **42** ca .NET khớp `run_id` và TRX có SHA-256 trùng bản gốc từ CI `46571929354`, attempt **1**, xUnit **296/296** pass. **2** ca live khớp artifact của job `live-contract` attempt **1**. [Artifact backend](https://github.com/KayPham05/AgriAI/actions/runs/46571929315/artifacts/15451037695) · [TRX gốc](https://github.com/KayPham05/AgriAI/actions/runs/46571929354/artifacts/15449704138) · [Job live-contract](https://github.com/KayPham05/AgriAI/actions/runs/46571929315/job/142385052988).
- **Remaining** — Follow-up backend của `API-RESET-03` đã ghi nhận riêng. Nghiệm thu publish và readback của PR #90 đã hoàn tất.

### [2026-12-01 17:32 +07:00] Rà kế hoạch mở rộng API đợt follow-up

- **Changed** — Chỉnh assertion theo contract hiện tại cho lọc thuốc, journal ảnh catalog, giới hạn ảnh theo tài khoản và dữ liệu đối chứng. Làm rõ đối chiếu biến thể TRX, publish trên `main` và readback. [Kế hoạch](../../plans/AGRI-145-api-coverage-follow-up-plan.md).
- **Verified** — Đối chiếu registry baseline **44 ID API/15 tab** với ma trận đích **74 ID/19 tab**, **30 ID mới** duy nhất, **8** ánh xạ theory và **28** liên kết nội bộ hợp lệ. Workflow unittest đạt **163/163**. GitHub xác nhận PR #90 đã merge, hai gate và job publish thành công tại `059e7fb`. [CI baseline](https://github.com/KayPham05/AgriAI/actions/runs/46571929354) · [Testcase workflow baseline](https://github.com/KayPham05/AgriAI/actions/runs/46571929315).
- **Remaining** — Triển khai các ca theo kế hoạch, chạy API suite và fixture 44→74, rồi nghiệm thu CI và Sheets của đợt follow-up.

### [2026-12-01 17:34 +07:00] Thêm điểm dừng review trước commit

- **Changed** — Yêu cầu bàn giao diff và kết quả local để người dùng review trước khi stage hoặc commit. [Bước 7 của kế hoạch](../../plans/AGRI-145-api-coverage-follow-up-plan.md#trình-tự-triển-khai-và-nghiệm-thu).
- **Verified** — Kiểm tra thứ tự 10 bước và tham chiếu đối chiếu TRX ở bước 10.
- **Remaining** — Triển khai và kiểm thử local, sau đó chờ người dùng review.

### [2026-12-01 18:12 +07:00] Cập nhật kế hoạch mở rộng sau đợt tách

- **Changed** — Đặt readback 52 ID sau đợt tách làm điều kiện đầu vào. Cập nhật phạm vi mở rộng lên 34 ID mới và đích 86 ID trên 19 tab. [Kế hoạch](../../plans/AGRI-145-api-coverage-follow-up-plan.md).
- **Verified** — Kiểm tra tĩnh 34 ID duy nhất, phân bố 19 tab, năm ngưỡng theory, các mốc 52→57→76→86 và điểm dừng review trước commit.
- **Remaining** — Triển khai và nghiệm thu đợt tách 44→52 trước khi thực hiện đợt mở rộng.

### [2026-12-01 18:17 +07:00] Lưu kế hoạch tách testcase cho goal triển khai

- **Changed** — Lưu ma trận tách 44→52 ID, tiêu chí kiểm thử và lệnh `/goal` có điểm dừng review. [Kế hoạch tách](../../plans/AGRI-145-api-testcase-split-plan.md).
- **Verified** — Đối chiếu tĩnh bảy ID nguồn, 16 biến thể hiện có, tám ID mới và mốc bàn giao 52 ID khớp kế hoạch mở rộng.
- **Remaining** — Triển khai đợt tách và kiểm thử local trước khi bàn giao review.

### [2026-12-01 18:19 +07:00] Tách lệnh goal khỏi tài liệu kế hoạch

- **Changed** — Xóa lệnh `/goal` khỏi kế hoạch tách. Prompt thực hiện tuần tự hai đợt được cung cấp trong chat. [Kế hoạch tách](../../plans/AGRI-145-api-testcase-split-plan.md).
- **Verified** — Kiểm tra nội dung file, điểm dừng trước commit và điều kiện bàn giao baseline 52 ID.
- **Remaining** — Triển khai và nghiệm thu lần lượt đợt tách và đợt mở rộng.

### [2026-12-01 18:34 +07:00] Kiểm thử local đợt tách 44→52 ID API

- **Changed** — Tách bảy testcase bằng các assertion hiện có. Bổ sung `API-HEALTH-05`, `API-HEALTH-06`, `API-PROFILE-05`, `API-ADMIN-06`, `API-ADMIN-07`, `API-GUEST-SAVE-05`, `API-PRED-12` và `API-PRED-13`. Đồng bộ registry, nhóm chạy, selector và manifest. [Ma trận đợt tách](../../plans/AGRI-145-api-testcase-split-plan.md#ma-trận-tách-testcase).
- **Verified** — `workflow.py run api` trên PostgreSQL dùng một lần có **51/51 Passed** gồm **50** ID .NET và `RUN-api`. TRX gốc có **296/296** test xUnit Passed, gồm **14 fact** và **2 biến thể theory** của `API-GUEST-SAVE-02`. Run local `075ff86e454d43b8abe1830003af0f7d`, TRX SHA-256 `d94c35fdc22d315c55f5e51209f57b89553e13d1e3b0150a8974089220fdca91`. Workflow unittest **166/166** và `compileall` đạt. Dry-run từ `059e7fb8fa0f6a8d35f1f803b0562daf4995a257` có **95** ID, thêm đúng **8**, di chuyển **0**, ngừng dùng **0**. Hai lượt fixture với state sạch xác nhận **52 ID trên 15 tab**, H–M, công thức, liên kết dashboard và snapshot ẩn **95 ID, 0 pending**. Manual giữ nguyên, overlap **0**. Fixture thiếu TRX cho `API-PROFILE-05` xác nhận hai dòng tách đóng góp **1 Passed** và **1 Blocked**. Đọc live thấy baseline **44/44 Passed** và không phát hiện ô tùy chỉnh cần duyệt lại trong bảy dòng gốc. [Fixture](../../../tools/testcase-workflow/tests/test_api_expansion_sync.py) · [Dashboard API](https://docs.google.com/spreadsheets/d/1BBHMgQMQMMFzrMlxzjRHDd73QATmPVUvqpf6gKkjsUg/edit#gid=0).
- **Remaining** — Review diff trước commit. Sau khi có yêu cầu cho các bước Git tương ứng, xác nhận `ci-gate` và `testcase-gate` trên cùng SHA, đối chiếu **97** bản ghi CI, xác nhận publish `main` và readback đủ **52/52 Passed** trước khi mở rộng.

### [2026-12-01 18:53 +07:00] Kiểm chứng lại đợt tách sau review

- **Changed** — Cố định 44 ca API từ baseline publish. Kiểm ánh xạ ID, FQN và trait của 15 ca tách bằng kỳ vọng độc lập. Kiểm nội dung ô thiết kế và đếm Passed/Failed/Blocked theo công thức `Report bug` trên workbook giả.
- **Verified** — Fresh **166/166** workflow unittest, **9/9** Git hook test, `compileall` và `git diff --check` đạt. Phép thử trong bộ nhớ bắt selector trùng/đảo, trạng thái bị gộp, dữ liệu ô ghi sai, dòng Blocked bị loại và công thức đếm Failed bị thay. Fixture lịch sử giữ giá trị đã publish khi registry hiện tại đổi. Dry-run có **95** ID, thêm **8**, di chuyển **0**, ngừng dùng **0**. Đối chiếu lại TRX và `results.json` đã lưu vẫn khớp **296/296** xUnit và **51/51** bản ghi local.
- **Remaining** — Xác nhận hai gate và **97** bản ghi CI, sau đó publish trên `main` và readback **52/52 Passed** trên 15 tab.

### [2026-12-01 19:02 +07:00] Kiểm tra commit đã push trước khi mở PR

- **Changed** — Chuẩn bị PR đợt tách vào `main` từ commit `1dfdb597273e70a8c7037b064d21b94ce99921da`.
- **Verified** — SHA trên remote khớp local. Chạy lại **166/166** workflow unittest, `compileall`, `git diff --check` và dry-run từ `059e7fb` với **95** ID, thêm đúng **8**, di chuyển **0** và ngừng dùng **0**.
- **Remaining** — Review PR, xác nhận hai gate và **97** bản ghi CI, rồi kiểm tra publish và readback trên `main`.

### [2026-12-01 22:52 +07:00] Nghiệm thu Sheets đợt tách và chốt baseline 52 ID

- **Changed** — PR #91 head `1dfdb59` đã merge. SHA merge, publish và baseline đợt 2 đều là `529e61f2763255d0dcfda0620dd8114eff0bf2a6`. [PR #91](https://github.com/KayPham05/AgriAI/pull/91).
- **Verified** — Hai gate trên PR và trên `main` thành công, attempt **1**, mỗi bộ 4 artifact có **97/97 Passed**. Job publish attempt **1** thành công. Readback khớp chính xác **52/52** API `Passed` trên **15** tab và các cột H–M, dashboard có **52 total, 52 Passed, 0 Failed/Blocked/Not run**, snapshot ẩn **95 ID, 0 pending**. Artifact backend có **50** ID .NET, TRX **296/296** trùng byte với CI nguồn, SHA-256 `ee3effda354259ba4992eb544e72505af35acbb9536f1492a9b75e32384bf72b`. Hai API live khớp artifact của `live-contract`. [CI PR](https://github.com/KayPham05/AgriAI/actions/runs/46642380683) · [Testcase PR](https://github.com/KayPham05/AgriAI/actions/runs/46642381570) · [ci-gate main](https://github.com/KayPham05/AgriAI/actions/runs/46661446444/job/142694940180) · [testcase-gate main](https://github.com/KayPham05/AgriAI/actions/runs/46661445237/job/142694601563) · [Publish main](https://github.com/KayPham05/AgriAI/actions/runs/46661445237/job/142694670141) · [Artifact backend](https://github.com/KayPham05/AgriAI/actions/runs/46661445237/artifacts/15495285854) · [TRX CI](https://github.com/KayPham05/AgriAI/actions/runs/46661446444/artifacts/15495155836) · [Artifact live](https://github.com/KayPham05/AgriAI/actions/runs/46661445237/artifacts/15495316085).
- **Remaining** — Triển khai 34 ca và kiểm thử local trước điểm review đợt mở rộng.

### [2026-12-01 23:09 +07:00] Hoàn tất kiểm thử local đợt mở rộng 52→86 ID

- **Changed** — Thêm **34** ID API trên nhánh từ SHA publish `529e61f2763255d0dcfda0620dd8114eff0bf2a6`. Kiểm hai mốc nội bộ **57/15** và **76/19** trước khi đạt **86 ID trên 19 tab**, gồm bốn tab mới ChangePassword, AdminLogoutAll, UserProfile và PublicMedicines. Giữ các fixture cũ ở baseline 44 và 52 ID. [Kế hoạch](../../plans/AGRI-145-api-coverage-follow-up-plan.md) · [Registry](../../../tools/testcase-workflow/config/cases/api_follow_up.json).
- **Verified** — `workflow.py run api` với PostgreSQL dùng một lần đạt **318/318 xUnit** và đúng **85/85** bản ghi `Passed` gồm 84 ID .NET và `RUN-api`. Đối chiếu TRX gốc cho 29 fact và đủ biến thể của 5 theory mới ánh xạ. Run `833728e8f45c4265abd52a72ec0b9401`, TRX SHA-256 `e3df7fba6568df896ef137364162a7e79526f02232c2b3f0a017180368673574`. Hai lượt bổ sung trên process và DB mới đều **6/6 Passed** cho hai race đổi mật khẩu, giới hạn ảnh/upload và hai ca lưu dự đoán khách. Các lượt đầu ghi nhận Docker chưa chạy, kiểu fixture storage quá hẹp và assertion `Location` phân biệt hoa/thường, đã xử lý trước lượt đạt. **168/168** workflow unittest, `compileall` và dry-run đạt, thêm đúng **34**, di chuyển **0**, ngừng dùng **0**, tổng registry **129**. Hai lượt fixture Sheets xác nhận **86 Passed trên 19 tab**, snapshot ẩn **129 ID, 0 pending**, Manual overlap **0** và **22 GET/lượt**. [Fixture](../../../tools/testcase-workflow/tests/test_api_follow_up_sync.py).
- **Remaining** — Chờ review trước commit. Nghiệm thu đợt mở rộng cần hai gate, đúng **131/131** bản ghi CI `Passed`, publish trên `main` và readback **86/86 Passed** trên 19 tab cùng bằng chứng SHA/run/attempt/artifact.

### [2026-12-01 23:24 +07:00] Xác minh bản sửa sau review đợt mở rộng

- **Changed** — Kiểm công thức và số đếm `Total`/`Not run` trên workbook giả. Hai lượt sync nhập cùng artifact vào hai state mới, kiểm journal ở lượt đầu và xác nhận lượt hai sử dụng snapshot đã publish. Thêm đối chứng lưu bài sau khi gỡ liên kết, đếm probe AI theo request, ghép route cấp mã đổi mật khẩu với năm trait, cố định thứ tự đối chứng phân trang và kiểm DTO hồ sơ trên cả PUT lẫn GET. [Fixture](../../../tools/testcase-workflow/tests/test_api_follow_up_sync.py) · [Manifest](../../../backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json).
- **Verified** — Chạy lại **318/318 xUnit** trên PostgreSQL dùng một lần và đối chiếu **85/85** bản ghi `Passed`, đủ 29 fact và 5 theory mới. Run `b850724aca544eaf9c49956bcb7a53d0`, TRX SHA-256 `f44f25199513e1517e1dc02a4dff73a861f1162beaf50afbaf04f53e5fbeeea7`. **168/168** workflow unittest, **9/9** Git hook test, kiểm cú pháp Python và `git diff --check` đạt. Dry-run khớp **129 ID, 34 thêm, 0 di chuyển, 0 ngừng dùng**. Workbook giả đạt **86 Total/Passed, 0 Failed/Blocked/Not run**, **22 GET mỗi lượt**, snapshot **129 ID, 0 pending** và Manual overlap **0**. Phép thử trong bộ nhớ bắt lỗi sửa công thức, bỏ snapshot và thiếu artifact.
- **Remaining** — Hai gate trên cùng SHA, **131/131** bản ghi CI `Passed`, publish trên `main` và readback **86/86 Passed** trên 19 tab.

### [2026-12-01 23:36 +07:00] Chuẩn bị PR cho đợt mở rộng API

- **Changed** — Chuẩn bị PR `AGRI-145-api-coverage-follow-up` vào `main`, với phạm vi 34 ID mới và các điều kiện nghiệm thu trong kế hoạch.
- **Verified** — SHA remote khớp `a584468a0c5d4c78f701602027b9a591fe899e19`, merge base khớp SHA đã publish `529e61f` và `git diff --check` đạt. Lượt kiểm trước push ghi nhận **318/318** xUnit, **85/85** bản ghi `Passed`, **168/168** workflow unittest, **9/9** Git hook test và Gitleaks không phát hiện secret. TRX run `a9f7281143254f25837b4e88ca2e1024`, SHA-256 `e45cbbfcc8e0668f55d7e708bfb5124ed89ab9aaf0c17a2ccc243ba187863d29`.
- **Remaining** — Reviewer backend, hai gate và **131/131** bản ghi CI trên PR. Sau merge, xác nhận publish trên `main` và readback **86/86 Passed** trên 19 tab.

### [2026-12-02 07:29 +07:00] Củng cố bằng chứng contract sau review PR #92

- **Changed** — Hai ca xóa ảnh catalog kiểm journal và việc xóa bản ghi từ một DB scope riêng ngay lúc adapter nhận lệnh xóa. Ca `API-AUTH-08` yêu cầu đăng ký trả đúng HTTP 200 trước khi kiểm `/me`.
- **Verified** — **318/318** xUnit và đúng **85/85** bản ghi API local đều đạt. Đối chiếu TRX của `API-CATALOG-03/04` và `API-AUTH-08`, mỗi ID khớp một ca Passed. Run `50156d874c074601acc49c2ba15b0c1c`, SHA-256 TRX `a4f1fdd2b9d4751cbbbc5bb58638259fdb972c8a0b1d3e4a2e30ee300de7a21c`. Ba ca chủ đích đều fail trên bản sao mô phỏng journal trễ và register trả 201. Workflow **168/168**, Git hook **9/9**, kiểm cú pháp Python và dry-run **129 ID, 34 thêm, 0 di chuyển/ngừng dùng** đạt.
- **Remaining** — Hai gate trên commit sửa review, phê duyệt backend, rồi publish và readback **86/86** sau merge trên `main`.

### [2026-12-02 10:25 +07:00] Sửa guard Bước 1 sau review

- **Changed** — Chặn sync trước khi mở Sheets client nếu cấu hình tab dành riêng thiếu hoặc sai. Kiểm Vitest theo `working_directory`, đường dẫn thực và fixture âm độc lập. Allowlist xét file Git theo dõi hoặc file mới chưa bị ignore, kể cả JSON lồng trong `tests/helpers`. [Runtime sync](../../../tools/testcase-workflow/tcworkflow/sheets/sync.py) · [Kiểm tra cấu hình](../../../tools/testcase-workflow/tests/test_config_contracts.py) · [Kiểm tra sync](../../../tools/testcase-workflow/tests/test_sheets_sync.py).
- **Verified** — Các ca hồi quy bắt lỗi trước sửa. Full workflow unittest **174/174**, `compileall` và `git diff --check` đạt trên working tree của `b9d9d51`. Đã tái hiện và xử lý lỗi truyền giá trị Git env rỗng trên Windows khi chạy chung suite. Dry-run hiện tại đọc state local và báo **129 ID, 82 thêm, 0 di chuyển, 0 ngừng dùng**. Với state tạm sạch và baseline `b9d9d51`, cả **129 ID giữ nguyên**. Các ca Sheets dùng client giả.
- **Remaining** — Bước 2, GitHub Actions và nghiệm thu Sheets live chưa chạy cho thay đổi này.

### [2026-12-02 10:40 +07:00] Gom API shard và dọn fixture Bước 2

- **Changed** — Chuyển 34 ca vào `api_health.json` (1), `api_identity.json` (19), `api_prediction.json` (6) và `api_catalog_content.json` (8). Gỡ shard theo đợt, suite follow-up và hai JSON baseline. Fixture độc lập có 6 ca registry kiểm công thức, journal và snapshot, idempotency, tối đa 14 GET mỗi lượt và bảo toàn Manual E2E. Kiểm tra registry dựa trên group membership, selector, số dòng `InlineData`, thống nhất tên summary và ánh xạ Playwright giữa registry, nhóm, đặc tả và mã nguồn. [Rule](../../../.agents/rules/testcase_workflow_rules.md) · [Fixture sync](../../../tools/testcase-workflow/tests/test_api_expansion_sync.py) · [Kiểm tra registry](../../../tools/testcase-workflow/tests/test_config_contracts.py).
- **Verified** — Đối chiếu raw JSON và registry đã chuẩn hóa theo ID với `b9d9d51ed2022cfc57e2acd80b2f5c42fc339592`. Cả **129/129** ca khớp mọi trường. Dry-run với state sạch xác nhận **0 thêm, 0 di chuyển, 0 ngừng dùng**. Thứ tự nạp cho workbook mới đổi **8/19** vị trí tab và thứ tự dòng trong **5** tab (`GuestSave`, `PrivateImage`, `DeletePrediction`, `DependencyHealth`, `ResetPassword`). Tệp lớn nhất trong bốn shard đã gom là `api_identity.json` với **700 dòng**, dưới trần 1.000. Full workflow unittest **169/169**, `compileall` và `git diff --check` đạt. `ApiManifestMappingTests` **5/5** trên assembly có sẵn với `--no-build --no-restore`, sau khi lượt build mới trả exit 1 mà MSBuild không in lỗi cụ thể. Dry-run với state local cũ báo 82 ca thêm và không dùng làm bằng chứng chuyển shard.
- **Remaining** — Chạy CI và đọc lại Sheets theo quy trình publish khi có bản trên `main`. Việc nghiệm thu chuyển shard hiện dựa trên dry-run và workbook giả.

### [2026-12-02 10:53 +07:00] Lập kế hoạch ghi nhận bug trong kiểm thử

- **Changed** — Soạn kế hoạch lưu bằng chứng lần fail, liên kết ticket và PR có label `bug`, rồi bổ sung kết quả retest vào cùng hồ sơ. [Kế hoạch ghi nhận bug](../../plans/AGRI-145-bug-reporting-plan.md).
- **Verified** — Đối chiếu điều kiện lưu artifact, xác thực kết quả và publish Sheets trong cấu hình workflow hiện tại.
- **Remaining** — Triển khai bug log và bổ sung các lỗi lịch sử có bằng chứng sau khi chốt kế hoạch.

### [2026-12-02 13:03 +07:00] Kiểm chứng phạm vi commit workflow v4

- **Changed** — Chuẩn bị commit gom shard và fixture Bước 2 cùng các guard Bước 1 mà bộ thay đổi này sử dụng.
- **Verified** — Chạy trên bản sao đúng nội dung code đã stage với cấu hình workbook trên `b9d9d51`. **169/169** workflow unittest, `compileall` và `git diff --cached --check` đạt. Đối chiếu JSON theo ID xác nhận **129/129** ca khớp mọi trường. Dry-run state sạch có **0 thêm, 0 di chuyển, 0 ngừng dùng**.
- **Remaining** — Kiểm tra hai gate của revision được push và nghiệm thu Sheets theo quy trình publish trên `main`.

### [2026-12-02 13:07 +07:00] Chốt kế hoạch ghi nhận bug cho một lượt triển khai

- **Changed** — Chốt nhật ký trong repo, quy tắc gộp và đếm bug, chuỗi bằng chứng trước/sau, cách xử lý thiếu dữ liệu Jira và tiêu chí nghiệm thu. [Kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md).
- **Verified** — Kiểm **11/11** link nội bộ của kế hoạch. Test regression TRX và contract gate/publish đạt **2/2**. Validator cục bộ trả đúng mã thoát ở **4/4** mẫu `Passed`, `Failed`, `Blocked` và thiếu ID bắt buộc.
- **Remaining** — Triển khai nhật ký và hai hồ sơ lịch sử theo kế hoạch. Trạng thái Jira của lỗi `/history`, CI và Sheets live chưa được kiểm trong lượt rà kế hoạch.

### [2026-12-02 15:46 +07:00] Đổi nơi ghi bug sang từng tab Google Sheets

- **Changed** — Cập nhật plan lưu lỗi ngay trên tab phát hiện, dùng chung mã bug qua nhiều tab và đối chiếu tất cả ca thất bại hoặc thiếu kết quả theo lượt chạy. [Kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md).
- **Verified** — Kiểm 11/11 đích link nội bộ của plan. Đối chiếu vùng đọc `A:Z` và cách tạo tab Screen từ `WEB-DIAG-01 Diagnosis`, xác định cần bảo vệ vùng Bug Log khi nhân bản tab.
- **Remaining** — Triển khai guard, xác nhận vùng và quyền ghi trên workbook đích, nhập và đọc lại hồ sơ lịch sử `/history`.

### [2026-12-02 15:49 +07:00] Bổ sung danh sách bug trên các tab tổng quan

- **Changed** — Thêm thiết kế hiển thị bug trên `Report bug`, `Report` và `Overview`, có link về tab chi tiết và tổng đếm theo mã duy nhất. [Kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md).
- **Verified** — Đối chiếu đúng 3/3 tên tab với cấu hình và kiểm 12/12 đích link nội bộ. Đọc luồng chèn dòng trước `Total` để bổ sung ca nghiệm thu.
- **Remaining** — Thiết lập công thức và xác minh cập nhật, link và bảo toàn vùng tổng quan trên các workbook thử trước khi ghi thật.

### [2026-12-02 16:00 +07:00] Ngừng đồng bộ Viewpoint

- **Changed** — Loại `VP-API-01`, metadata Viewpoint và workbook khỏi registry, sync, rule và kế hoạch bug reporting. Workflow đọc dữ liệu Viewpoint cũ để đánh dấu nghỉ dùng và dọn snapshot khi publish. [Rule testcase workflow](../../../.agents/rules/testcase_workflow_rules.md).
- **Verified** — `compileall` đạt và **160/160** unittest pass, gồm kiểm snapshot và journal. Dry-run state mới theo SHA `83ef92f` có **128 giữ nguyên, 0 thêm, 0 chuyển tab, 1 ngừng dùng**. Dry-run mặc định dùng state local cũ và báo **82 API thêm so với state đó**. Bộ ID runner giữ nguyên, validator `-S` chấp nhận **131 bản ghi mô phỏng**.
- **Remaining** — CI và publish Sheets thật chưa chạy cho thay đổi này. Workbook Viewpoint cũ giữ làm lịch sử.

### [2026-12-02 17:12 +07:00] Bổ sung các tình huống triage vào kế hoạch ghi nhận bug

- **Changed** — Thêm đường ghi nhận khi chưa có tab, tách PR phát hiện khỏi PR gây lỗi, dùng một hồ sơ gốc cho mỗi mã bug và đưa mốc publish gần nhất lên tổng quan testcase. [Kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md).
- **Verified** — Rà **14/14** liên kết nội bộ, **4/4** mục có tiêu chí nghiệm thu và chỉ số cột của vùng `AA:AQ`.
- **Remaining** — Triển khai guard, tổng quan và mốc publish theo plan. Kiểm thử workbook và readback Sheets thật chưa chạy cho thay đổi này.

### [2026-12-02 17:25 +07:00] Bổ sung Severity, Priority và kết luận triage

- **Changed** — Tách Severity và Priority, quy định cách ghi và đếm `Duplicate`, `Not a bug`, `Won't fix`, và bổ sung bằng chứng retest cùng link test hồi quy khi phù hợp. [Kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md).
- **Verified** — Rà **2/2** điểm có quy tắc và tiêu chí nghiệm thu, **14/14** liên kết nội bộ và phạm vi **19 cột** `AA:AS` của Bug Log.
- **Remaining** — Triển khai guard và tổng quan theo phạm vi mới, sau đó nghiệm thu trên workbook thử và đọc lại trên Sheets thật. Lượt này kiểm tài liệu.

### [2026-12-02 17:33 +07:00] Chốt đích và điều kiện thực thi plan ghi bug

- **Changed** — Chọn cặp workbook CI đang publish trên `main`, dùng dấu chưa xác nhận khi sync dở và giữ trạng thái xử lý tại một hồ sơ gốc cho bug liên workbook. [Kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md).
- **Verified** — Đối chiếu `main` và job `sheets-sync` ở SHA `91616bc`. Rà **3/3** quyết định có ca nghiệm thu và **17/17** liên kết nội bộ hợp lệ.
- **Remaining** — Triển khai và nghiệm thu trên workbook thử. Xác nhận quyền, vùng ghi, revision có guard và đích CI trước lần ghi thật.

### [2026-12-02 19:24 +07:00] Nghiệm thu bug reporting trên hai workbook thử

- **Changed** — Thêm guard xóa giá trị Bug Log trong batch sao chép tab. Đặt và chốt mốc publish theo readback hai workbook và snapshot. Bổ sung tổng quan bug, trạng thái riêng cho hồ sơ chưa xác minh và link tới hồ sơ gốc trên hai workbook thử.
- **Verified** — 163/163 unittest, compileall, diff check, dry-run 128 testcase và readback 7 ca mô phỏng trên hai Google Sheets thử. Kiểm sao chép, chèn dòng, trạng thái và link. Readback lệch giữ mốc cũ và dấu chưa xác nhận, lần chạy lại khôi phục đúng kết quả với pending rỗng.
- **Remaining** — Diễn tập GitHub Actions fail → sửa → retest trên Draft PR thử sau khi có quyền commit, push và mở PR. Ghi workbook thật chờ các điều kiện rollout.
- [Công thức và bằng chứng nghiệm thu](bug_reporting_acceptance.md)

### [2026-12-02 19:28 +07:00] Kiểm lỗi giữa lượt publish và diễn tập Vitest

- **Changed** — Thêm fixture lỗi đặt dấu trước ghi và lỗi sau khi dashboard API đã được cập nhật. Chuẩn bị testcase dùng cho Draft PR thử.
- **Verified** — 165/165 unittest. Vitest chạy WEB-PRED-01 fail rồi pass trên nguồn chuẩn. Parser giữ đúng ID, validator và script testcase-gate chạy cục bộ trả lần lượt 1 và 0. Bằng chứng chi tiết nằm trong báo cáo nghiệm thu.
- **Remaining** — Chờ quyền thực hiện Draft PR thử để lấy run và SHA từ GitHub Actions. Workbook thật chưa tới bước ghi.

### [2026-12-02 19:50 +07:00] Hoàn tất diễn tập CI bug reporting

- **Changed** — Mở Draft PR #94, chạy assertion fail có kiểm soát rồi bỏ assertion trong commit retest. Gắn artifact fail, log assertion và bằng chứng retest vào cùng dòng ở Screen thử.
- **Verified** — Lượt fail run 46882275872 chặn testcase-gate và bỏ qua sheets-sync. Retest trên checkout 4687a2266bd554a2c648739756d067d3ed10e996: WEB-PRED-01 Passed ở attempt 1, cả hai gate xanh với 131/131 kết quả hợp lệ ở attempt 2 sau khi chạy lại backend trên cùng SHA. Đọc lại 7 testcase mô phỏng với pending rỗng. 165/165 unittest và dry-run 128 testcase đạt.
- **Remaining** — Bản triển khai guard và publish còn ở working tree. Draft PR #94 giữ bằng chứng thử. Workbook thật chờ bản triển khai trên main và xác nhận quyền ghi.

### [2026-12-02 20:22 +07:00] Chuẩn bị PR triển khai bug reporting

- **Changed** — Chuyển guard sao chép Bug Log và mốc publish API/Screen sang nhánh riêng từ `main` tại `91616bc`. Thêm công thức đã nghiệm thu và hướng dẫn triage vào tài liệu.
- **Verified** — 173/173 unittest workflow, compileall, Git hook tests và dry-run 129 testcase. Bằng chứng Sheets thử và diễn tập Draft PR #94 nằm trong báo cáo nghiệm thu.
- **Remaining** — Chờ CI và review trên PR triển khai. Đối chiếu workbook, `gid`, vùng ghi và quyền trước khi ghi thật sau merge.

### [2026-12-02 20:41 +07:00] Hợp nhất gom registry và ngừng đồng bộ Viewpoint

- **Changed** — Hợp nhất `83ef92f` và `216605a` vào nhánh bug reporting, giữ nguyên SHA gốc. Giữ kế hoạch nghiệm thu hiện hành và chuyển kiểm thử publish sang fixture API/Screen đã gom.
- **Verified** — 165/165 workflow unittest. Dry-run trên state sạch từ `91616bc` giữ 128 testcase (86 API, 42 Screen) và đánh dấu `VP-API-01` ngừng dùng. `compileall` và kiểm diff đạt.
- **Remaining** — CI và review của revision hợp nhất. Ghi workbook thật chờ merge và xác nhận đích cùng quyền ghi.

### [2026-12-02 20:52 +07:00] Đồng bộ tài liệu từ checkout API coverage

- **Changed** — Gộp mô tả runtime, hướng dẫn Sheets và lịch sử nghiệm thu vào nhánh Bug Log. Hướng dẫn Screen trỏ workbook đuôi `b0DSCIQ`.
- **Verified** — Kiểm 43 liên kết nội bộ đã cập nhật, 165/165 unittest workflow đạt, đối chiếu đường dẫn runtime và đọc tên tab, `gid` cùng vị trí dòng `Total` qua Sheets API. `git diff --check` đạt.
- **Remaining** — Tài liệu đang ở working tree. Ghi workbook thật chờ PR triển khai được merge và có quyền ghi.

### [2026-12-07 22:20 +07:00] Đưa gom registry lên `main` mới (B1)

- **Changed** — Nhánh `AGRI-145-testcase-registry-consolidation` từ `main` `0dfcff1`, áp `83ef92f`. Conflict duy nhất ở `AGENTS.md`: giữ dòng của `main` và thêm link [rule testcase workflow](../../../.agents/rules/testcase_workflow_rules.md). Theo quyết định D3 (gác guard), `client.py` giữ nguyên như `main`; Viewpoint chưa ngừng trong PR này.
- **Verified** — `compileall` exit 0, workflow unittest **169/169**, `git diff --check` sạch, `ApiManifestMappingTests` **5/5**. Dry-run với state rỗng cô lập và `AGRIVISION_CASES_BEFORE_SHA=0dfcff11a6a4a83ab74b6a84da109aa82c6c8c94`: **129 unchanged, 0 thêm, 0 di chuyển, 0 ngừng dùng**. So JSON theo ID với `0dfcff1`: **129/129** khớp mọi trường, 34 ca đổi shard, **8/19** vị trí tab API đổi thứ tự nạp. Codex review chỉ đọc: không có vấn đề chặn.
- **Remaining** — Chưa chạy `dotnet test` đầy đủ (cần Docker), Vitest, Playwright và CI. Commit, push, mở PR chờ người dùng cho phép.

### [2026-12-07 23:18 +07:00] Template PR và check PR sửa bug (B7)

- **Changed** — Thêm template PR có mục `## Loại thay đổi` và `## Bug`, check [`check_bug_pr.py`](../../../.github/scripts/check_bug_pr.py) và workflow [`bug-fix-pr.yml`](../../../.github/workflows/bug-fix-pr.yml). PR sửa bug phải có label `bug`, key Jira và đủ mục Bug.
- **Verified** — **32/32** test `.github/scripts`, Codex review không còn vấn đề chặn. Chưa chạy `actionlint` và workflow trên GitHub. Chi tiết: [task log B7](../../task-logs/AGRI-145/AGRI-145-bug-fix-pr-check.md).
- **Remaining** — CI trên PR; sau merge thêm check vào required checks của ruleset `main`.

### [2026-12-08 02:20 +07:00] Dựng lại PR #95 trên `main` sau B1 (B2)

- **Changed** — Nhánh local `AGRI-145-bug-reporting-rebuild` từ `607b2e7`: cherry-pick `216605a` (ngừng Viewpoint) và `6bda94a` (tài liệu); không đưa code của `fc948ac` (`publication.py`, hook mốc publish trong `sync.py`, test publication, guard `AA:AS` theo chỉ số 26/45). Giữ [nghiệm thu](bug_reporting_acceptance.md) và hai ảnh, ghi đã gác (D17). Ghép các mục log cũ của #95 với mục B1 của `main` theo thời gian, nội dung từng mục giữ nguyên; đây là ngoại lệ hợp nhất lịch sử so với quy tắc chỉ thêm cuối. Link tới code đã gác ghim về `fc948ac`.
- **Verified** — `compileall` exit 0; workflow unittest **160/160** (`main` có 169, `216605a` bỏ test Viewpoint). Dry-run state cô lập, `AGRIVISION_CASES_BEFORE_SHA=607b2e79189e042e4f66afc597ef8be8fb75492a`: **128 unchanged, 0 add, 0 move**, chỉ `VP-API-01` deprecated. So JSON theo ID với `607b2e7`: 110 ca giữ nguyên, 18 ca (16 API, 2 Screen) chỉ mất trường `viewpoint`. Không còn file publication; `git grep` 15 tên của `fc948ac` rỗng; `client.py`, `fake_sheets.py` giống `main`, `sync.py`, `test_sheets_client.py` giống `216605a`. `git diff --check` sạch; 19 file `.md` đổi không có link gãy mới (link gãy có sẵn trên `main` giữ nguyên: `api_follow_up.json`, hai link `test_api_follow_up_sync.py`, `test_workflow.py` và các file `.cache/`). Codex review kế hoạch chỉ đọc (3 vòng) đã xử lý. Unrun: `dotnet test`, Vitest, Playwright, CI.
- **Remaining** — Force-push lên `AGRI-145-bug-reporting` và sửa mô tả #95 chờ cho phép riêng; sau đó kiểm CI trên head mới. B4–B6 tiếp theo.

### [2026-12-08 02:45 +07:00] Sửa kiểm tra Markdown cho PR #104

- **Changed** — Check giữ đúng ranh giới của code block và danh sách, báo lỗi khi evidence chỉ có dấu fence, đồng thời nhận diện tiền tố fix khi sau dấu hai chấm không có khoảng trắng.
- **Verified** — **38/38** unittest, test commitlint **1/1** và actionlint cho workflow B7 đạt. [Task log](../../task-logs/AGRI-145/AGRI-145-bug-fix-pr-check.md).
- **Remaining** — Kiểm tra CI trên head mới và phê duyệt PR trước merge.

### [2026-12-08 03:06 +07:00] Sửa khối thu gọn và evidence rỗng của PR #104

- **Changed** — Tách heading trong khối thu gọn khỏi cấu trúc template. Dấu đầu dòng rỗng không còn được tính là nội dung evidence.
- **Verified** — **43/43** unittest và actionlint workflow B7 đạt. Đối chiếu **8/8** tổ hợp phân loại và **7/7** ca evidence bổ sung. [Task log](../../task-logs/AGRI-145/AGRI-145-bug-fix-pr-check.md).
- **Remaining** — Kiểm tra CI trên head mới, review lần cuối và chờ phê duyệt trước merge.

### [2026-12-08 04:11 +07:00] Khôi phục mục log B2 sau khi merge `main` trên PR #95

- **Changed** — Force-push B2 (`6bda94a...8096cfa`, lease `6bda94a`) lúc 02:49, đổi tiêu đề [PR #95](https://github.com/KayPham05/AgriAI/pull/95) lúc 03:35 và sửa mô tả; mục log local ghi hai việc này chưa lên remote. Khanh merge `main` (`a984648`, B7) trên GitHub thành `fa15fa4` và làm mất mục 02:20 (B2) của báo cáo này. Chèn lại nguyên văn mục đó từ `8096cfa`, đúng vị trí theo thời gian (ngoại lệ khôi phục, theo yêu cầu người dùng). `0948ada` local bị thay thế, không push.
- **Verified** — Đạt trên `8096cfa`: [CI 47904895157](https://github.com/KayPham05/AgriAI/actions/runs/47904895157), [Testcase 47904895135](https://github.com/KayPham05/AgriAI/actions/runs/47904895135). Đạt trên `fa15fa4`: [Bug fix PR 47914712086](https://github.com/KayPham05/AgriAI/actions/runs/47914712086), [CI 47914712122](https://github.com/KayPham05/AgriAI/actions/runs/47914712122), [Testcase 47914712225](https://github.com/KayPham05/AgriAI/actions/runs/47914712225), `sheets-sync` skipped. Ruleset `main_protection` đã yêu cầu `bug-fix-pr` và 1 approval; #94 không còn label `bug`. Commit này: `git diff --check` sạch, mục 02:20 khớp `8096cfa`, 0 link gãy mới. Unrun: unittest local (chỉ đổi docs).
- **Remaining** — CI trên head mới và 1 approval cho #95; sau đó B4–B6.

### [2026-12-08 04:36 +07:00] Bảo vệ tab `Bug List` và `Run History` (B4, S7)

- **Changed** — Thêm `Bug List`, `Run History` vào `reserved_tabs` ([naming-rules.json](../../../tools/testcase-workflow/config/naming-rules.json)). [Test reserved tab](../../../tools/testcase-workflow/tests/test_sheets_sync.py) chạy cho `Manual E2E`, `Bug List`, `Run History` trên ba nguồn: registry, snapshot/state, pending. Test mới: workbook đã có dữ liệu ở hai tab; sync sạch không ghi giá trị hay request cấu trúc nào vào đó, còn testcase trỏ vào hai tab bị từ chối trước lần ghi đầu tiên. [Rule](../../../.agents/rules/testcase_workflow_rules.md) §3 và bảng §4 thêm hai tab.
- **Verified** — RED khi trả config về bản cũ (2 failure, 7 error, đúng các ca `Bug List`/`Run History`), GREEN 3/3; mutation chèn `repeatCell` vào `Bug List` làm test fail. `compileall` exit 0; workflow unittest **161/161**; `.github/scripts` **43/43**; dry-run cô lập: baseline `300f96f` **128 unchanged**, 0 deprecated; baseline `607b2e7` **128 unchanged**, chỉ `VP-API-01`. `git diff --check` sạch. Head trước khi push B4 (`300f96f`): [CI 47921757837](https://github.com/KayPham05/AgriAI/actions/runs/47921757837), [Testcase 47921757698](https://github.com/KayPham05/AgriAI/actions/runs/47921757698), [Bug fix PR 47921757708](https://github.com/KayPham05/AgriAI/actions/runs/47921757708) đạt. Codex review 2 vòng, không còn High/Medium. Unrun: `dotnet test`, Vitest, Playwright (không đổi runner).
- **Remaining** — CI trên head mới và 1 approval cho #95; B5, B6. Fake client chưa xử lý `values.append` (Low), bổ sung ở B6 cho writer `Run History`.

### [2026-12-08 05:06 +07:00] Sửa test Kestrel chập chờn làm CI fail trên `f06c16b`

- **Changed** — [KestrelFactory.cs](../../../backend/tests/AgriVision.ApiTests/Helpers/KestrelFactory.cs) chờ `ApplicationStarted` của từng host (giới hạn 60 s) trước khi dùng. Nguyên nhân: trong .NET 9, `DeferredHostBuilder` dùng chung một tín hiệu khởi động cho mọi lần `Build()`, nên `testHost.Start()` có thể trả về ngay khi host Kestrel xong, trước khi TestServer sẵn sàng (lỗi `The server has not been started`). Nếu khởi động lỗi, factory thử dừng và giải phóng `testHost`, bỏ qua lỗi dọn dẹp, rồi ném lại lỗi gốc. Không đổi code sản phẩm.
- **Verified** — Lỗi trên `f06c16b`: [CI 47926468847](https://github.com/KayPham05/AgriAI/actions/runs/47926468847) `backend-tests` **330/331**, chỉ fail `Kestrel_Timeout_CancelsInferenceAndReleasesConcurrencyPermit`; [Testcase 47926468830](https://github.com/KayPham05/AgriAI/actions/runs/47926468830) fail theo (`API-PRED-09`); [Bug fix PR 47926468759](https://github.com/KayPham05/AgriAI/actions/runs/47926468759) đạt. Test này đạt trên `300f96f`, `fa15fa4`, `8096cfa`. Xác nhận nguyên nhân bằng reflection `DeferredHostBuilder` và repro ngoài repo (TestServer khởi động chậm 2 s): không chờ **0/3**, có chờ **3/3**. `dotnet build` ApiTests Release 0 warning, 0 error; `git diff --check` sạch. Codex review 3 vòng, vòng cuối không còn finding. Unrun: `dotnet test` ApiTests local (Docker không chạy); chờ CI trên head mới.
- **Remaining** — CI trên head mới và 1 approval cho #95; B5, B6. `_realHost.Start()` vẫn không có timeout (có từ trước, ngoài phạm vi).

### [2026-12-08 10:15 +07:00] Ghi tab `Run History` sau mỗi lượt Testcase workflow (B6, S4)

- **Changed** — Writer [run_history.py](../../../tools/testcase-workflow/tcworkflow/sheets/run_history.py) chạy bằng [testcase-run-history.yml](../../../.github/workflows/testcase-run-history.yml) (`workflow_run`, code nhánh mặc định, environment `testcase-sheets`, chỉ `actions: read`, `contents: read`). Workflow tải tối đa 5 artifact mới nhất cho mỗi tên trong 5 tên cho phép, mỗi zip ≤ 50 MiB, không giải nén. Nếu tải vẫn lỗi sau tối đa 3 lần thử lại, workflow dừng trước khi ghi. Mỗi workbook nhận một dòng RAW theo khóa `(Run ID, Attempt)`. Writer chỉ tính kết quả và summary cùng attempt. `Missing IDs` là các ID trong `expected` của summary chưa có kết quả hợp lệ cùng attempt. `Failed IDs` gồm kết quả `Failed`/`Blocked` và ID trong `expected` có trạng thái khác `Passed`. Mỗi ô chữ đi qua `redact_sensitive()` trước khi cắt, `Notes` ≤ 400 ký tự. `validate_results.py --summary-out` cố ghi summary cả khi validation lỗi; lỗi ghi file chỉ cảnh báo, bước upload không chặn gate. Mã thoát giữ nguyên, trừ JSON lồng quá sâu nay thoát 2 như artifact hỏng khác thay vì traceback. `redact_sensitive()` thêm JWT và mật khẩu trong URL hoặc connection string. Writer chỉ ghi Sheets khi biến repo `AGRIVISION_WRITE_RUN_HISTORY=true`. Chốt D12, D13, D18, D19 ([đặc tả](bug_reporting_spec.md) §4.1 dòng 14).
- **Verified** — `compileall` exit 0; workflow unittest **187/187**; `.github/scripts` **43/43**. Dry-run cô lập với baseline `8512cdd` và `607b2e7` cho **128 unchanged**, output giống bản trước khi sửa redaction. Dry-run writer trên artifact thật của [Testcase 47931182583](https://github.com/KayPham05/AgriAI/actions/runs/47931182583) cho API **87**, Screen **44**. `Missing IDs` là `Unknown: no result summary` vì run đó chưa có summary. Mô phỏng bước tải bằng `gh`/`curl` giả: lấy 5 id mới nhất theo số và thoát 1 khi tải lỗi. Mỗi mutation sau đều làm test fail: bỏ RAW, bỏ kiểm khóa, bỏ lọc attempt, bỏ redaction, bỏ giữ trạng thái xấu hơn, cắt trước khi che. `git diff --check` sạch. Codex review 8 vòng; vòng 8 không còn finding. Unrun: `actionlint` (không có local; YAML kiểm bằng PyYAML và `bash -n`), `workflow_run` thật (chỉ chạy sau merge `main`, D18), ghi Sheets thật, `dotnet test`, Vitest và Playwright local.
- **Remaining** — CI trên head mới. Sau merge: tạo tay tab `Run History` với header trên hai workbook rồi bật biến repo. Tiếp theo là B5 và sửa mô tả #95.

### [2026-12-08 10:43 +07:00] Cột `Bug ID` và tab `Bug List` (B5, S3)

- **Changed** — `Bug ID` nhập tay ở cột trống đầu tiên ngoài vùng map: `N` trên tab chi tiết API, `L` trên tab chi tiết Screen, header dòng 13; không đổi `sheets.json` hay code sync. [TESTING.md](../../../TESTING.md) §13.1 mô tả luồng Jira → `Bug List` → PR `bug` → retest. `Bug List` gồm 11 cột `A:K`, header dòng 5, `COUNTIFS` ở dòng 2–3, công thức dùng `;` theo locale `vi_VN`. Thêm mục tương ứng vào [README của tool](../../../tools/testcase-workflow/README.md#bug-id-and-bug-list) và [hướng dẫn vận hành](../../notes/production_test_automation_guide.md). Test mới trong [test_sheets_rows.py](../../../tools/testcase-workflow/tests/test_sheets_rows.py) và [test_sheets_client.py](../../../tools/testcase-workflow/tests/test_sheets_client.py). Chốt D8–D11 ([đặc tả](bug_reporting_spec.md) §4.1 dòng 15); tiêu chí 1 dùng tên trạng thái đóng đúng như Jira.
- **Verified** — `compileall` exit 0; workflow unittest **187/187** (lần chạy đầu lỗi 1 test khóa tiến trình có sẵn, `PermissionError` do khóa file trên Windows; chạy riêng 5/5, chạy lại toàn bộ đạt); `.github/scripts` **43/43**. Dry-run cô lập với baseline `58c6bf4` và `607b2e7` cho **128 unchanged**, giống hệt sau B6. Hai mutation đều làm test fail: xóa tab mẫu trễ một dòng, và ghi dòng rộng thêm một cột. CI trên `58c6bf4` (B6) đạt: [CI 47978628856](https://github.com/KayPham05/AgriAI/actions/runs/47978628856), [Testcase 47978629011](https://github.com/KayPham05/AgriAI/actions/runs/47978629011), [Bug fix PR 47978629008](https://github.com/KayPham05/AgriAI/actions/runs/47978629008), `sheets-sync` skipped. Dry-run writer `Run History` trên artifact thật của Testcase 47978629011 cho summary hợp lệ với **131** ID kỳ vọng, dòng API **87**, Screen **44**, không có Missing IDs. `git diff --check` sạch, 0 link gãy mới. Codex review 3 vòng, vòng 3 không còn finding. Unrun: tạo tab và header trên workbook thật (B8), ghi Sheets thật, `dotnet test`, Vitest, Playwright local.
- **Remaining** — CI trên head mới; sửa mô tả #95; Codex review toàn PR; 1 approval. B8 (rollout live) cần cho phép riêng.

### [2026-12-08 12:37 +07:00] Sửa sau Codex review toàn PR #95

- **Changed** — `test-result-summary` và `sheets-sync` chỉ tải 4 artifact `testcase-*-results`; artifact summary tùy chọn không còn chặn gate hay publish. Summary có thêm `exact_ids`; khi `true`, writer `Run History` không đếm ID ngoài `expected`, giống validator, và ghi ID đó vào `Notes`. Workflow writer bỏ artifact tạo trước khi attempt bắt đầu và lấy 5 artifact cũ nhất mỗi tên. Mục Changed của B6 (10:15) ghi "5 artifact mới nhất"; quy tắc trên thay cho câu đó. `redact_sensitive()` quét tuyến tính: JWT dò từng chuỗi base64url một lần, mật khẩu URL bắt đầu từ `://` và nhận username rỗng. Nó che thêm khóa token hoặc `password` có dấu ngoặc (JSON, Python repr, YAML), kể cả YAML block scalar, và chạy lại lần hai vẫn ra cùng kết quả. `_test_groups()` lỗi không còn đổi exit code của validator. Bước 4 của B8 trong kế hoạch theo D18: lượt thật đầu tiên chạy với biến ghi tắt, đối chiếu dòng in ra rồi mới bật `AGRIVISION_WRITE_RUN_HISTORY`. Thứ tự này thay cho mục Remaining của B6 (10:15). Đã sửa đặc tả S2 (ruleset hiện tại), README gốc (`bug-fix-pr`, 1 approval) và hướng dẫn vận hành (8 job, điều kiện `sheets-sync`, ngoại lệ `Run History`, summary chỉ ghi được khi có thể). Báo cáo đã sửa phần Phạm vi, Bằng chứng, Giới hạn và dòng nghiệm thu Sheets.
- **Verified** — `compileall` exit 0; workflow unittest **191/191**; `.github/scripts` **43/43**. Dry-run cô lập với baseline `607b2e7` giống từng byte với kết quả sau B6 (**128** ca). `git diff --check` sạch, 0 link gãy mới. Fuzz 900.000 chuỗi: bộ dò JWT mới cho kết quả giống regex cũ. Fuzz 600.000 chuỗi: redact lần hai không đổi kết quả. Codex review toàn PR 11 vòng, vòng 11 không còn finding. Chấp nhận giữ fail-closed khi chạy lại writer cho attempt cũ mà artifact attempt mới tải lỗi; giới hạn này ghi trong README của tool. Unrun: jq của bước tải (máy local không có jq), actionlint, `workflow_run` thật, ghi Sheets thật, GitHub Actions trên head mới.
- **Remaining** — CI trên head mới; sửa mô tả #95; 1 approval; B8 cần cho phép riêng.

### [2026-12-08 12:44 +07:00] CI đạt trên head `e7a6887`, tick kết quả vào mô tả #95

- **Changed** — Chỉ tài liệu: tick hai ô CI trong mô tả [PR #95](https://github.com/KayPham05/AgriAI/pull/95) và làm mới dòng trạng thái. Không đổi code.
- **Verified** — Head `e7a6887`, attempt 1: [CI 47995937646](https://github.com/KayPham05/AgriAI/actions/runs/47995937646) đạt 7/7 job (`backend-tests`, `commitlint`, `compose-smoke`, `frontend`, `secret-scan`, `python-tests`, `ci-gate`); [Testcase 47995937697](https://github.com/KayPham05/AgriAI/actions/runs/47995937697) đạt 7 job (`workflow-smoke`, `frontend-tests`, `playwright-contract`, `live-contract`, `backend-tests`, `test-result-summary`, `testcase-gate`), `sheets-sync` skipped vì là sự kiện PR. `git ls-remote` khớp `e7a6887`. Unrun: jq local, actionlint, `workflow_run` thật, ghi Sheets thật, `dotnet test`, Vitest và Playwright local (dựa vào CI).
- **Remaining** — 1 approval cho #95; B8 cần cho phép riêng. Yêu cầu chạy CI Ubuntu trong mục Giới hạn còn lại (run `43570450037`) đã cũ: hai run trên thay cho yêu cầu đó ở head `e7a6887`.

### [2026-12-08 13:21 +07:00] Sửa sau Codex review: Run History khi chạy lại một phần

- **Changed** — Sau lượt chạy lại một phần (ví dụ **Re-run failed jobs**), gate tính kết quả của job không chạy lại từ attempt cũ, còn writer từng ghi các ID đó vào `Missing IDs`. [testcase-run-history.yml](../../../.github/workflows/testcase-run-history.yml) lấy danh sách job của attempt và artifact (có `created_at`) từ API, lọc tên theo allowlist. Với job được giữ, workflow chỉ tải artifact mới nhất tạo trong lúc job chạy. Danh sách artifact sắp theo thời gian tạo, vì ID không tăng theo thời gian. [run_history.py](../../../tools/testcase-workflow/tcworkflow/sheets/run_history.py) chỉ tính artifact đó khi job bắt đầu trước attempt và artifact nằm trong khoảng chạy, rồi ghi `counted from attempt N (job not re-run)`. Summary có workbook ngoài `api`, `screen`, `""` bị bỏ qua; ID thiếu không rõ workbook hiện ở cả hai ô `Missing IDs`. Task log có thêm `Owner`. README của tool và hướng dẫn vận hành đã cập nhật.
- **Verified** — Dữ liệu thật của [run 46883140829](https://github.com/KayPham05/AgriAI/actions/runs/46883140829) attempt 2: job giữ lại có `started_at` trước attempt, artifact của nó nằm trong khoảng chạy, gate đạt 131/131. RED trước khi sửa: 3 test writer và test hợp đồng trên workflow cũ fail. Sau khi sửa: `compileall` exit 0; unittest **193/193**; `.github/scripts` **43/43**; dry-run cô lập (baseline `607b2e7`) giống từng byte (128 ca); 7/7 mutation bị bắt. Bước tải chạy bằng bash với `gh` thật và curl giả trên run `46883140829`, `46571929315`, `47995937697` chọn đúng artifact; 5 ca tổng hợp offline đạt, và bản trước đó fail đúng 3 ca Codex nêu. Codex 2 vòng: vòng 1 xác nhận 3 finding đã sửa và nêu 3 vấn đề ở bước tải; vòng 2 NO NEW FINDINGS. Unrun: actionlint, `workflow_run` thật, writer trên artifact thật, ghi Sheets thật, GitHub Actions trên bản sửa.
- **Remaining** — CI trên head mới; 1 approval cho #95; B8 cần cho phép riêng.

### [2026-12-08 13:30 +07:00] CI đạt trên head `ffc58c0`, cập nhật mô tả #95

- **Changed** — Chỉ tài liệu: mô tả [PR #95](https://github.com/KayPham05/AgriAI/pull/95) bổ sung bản sửa `6525d0c`, commit tài liệu `ffc58c0` và kết quả CI trên `ffc58c0`; làm mới dòng trạng thái. Không đổi code.
- **Verified** — Head `ffc58c0`, attempt 1: [CI 48001802202](https://github.com/KayPham05/AgriAI/actions/runs/48001802202) đạt 7/7 job (`secret-scan`, `frontend`, `backend-tests`, `commitlint`, `compose-smoke`, `python-tests`, `ci-gate`); [Testcase 48001802057](https://github.com/KayPham05/AgriAI/actions/runs/48001802057) đạt 7 job (`workflow-smoke`, `live-contract`, `frontend-tests`, `playwright-contract`, `backend-tests`, `test-result-summary`, `testcase-gate`), `sheets-sync` skipped vì là sự kiện PR; [Bug fix PR 48001802148](https://github.com/KayPham05/AgriAI/actions/runs/48001802148) đạt. `git ls-remote` khớp `ffc58c0`. Unrun: actionlint, `workflow_run` thật, chạy bản sửa writer trên artifact thật của một lượt chạy lại một phần, kiểm tra link ở lượt này, ghi Sheets thật, `dotnet test`, Vitest và Playwright local (dựa vào CI).
- **Remaining** — 1 approval cho #95; B8 cần cho phép riêng.

### [2026-12-08 17:45 +07:00] Sửa 2 finding review của #95 (writer Run History)

- **Changed** — [run_history.py](../../../tools/testcase-workflow/tcworkflow/sheets/run_history.py) chỉ ghi lượt `success`, `failure`, `timed_out`; lượt `action_required` (PR fork chờ duyệt, giữ run ID và attempt sau khi duyệt), `skipped`, `stale`, `startup_failure`, `neutral` bị bỏ qua như `cancelled`, và [testcase-run-history.yml](../../../.github/workflows/testcase-run-history.yml) không tải artifact hay giải mã key cho các lượt đó. [results.py](../../../tools/testcase-workflow/tcworkflow/registry/results.py) `describe_results` tính kết quả của attempt sớm hơn cùng run như gate, chỉ loại run khác, attempt mới hơn hoặc attempt không hợp lệ (`0`, quá 10 chữ số, chữ số ngoài ASCII), nên lượt chạy lại một phần không còn note `validation: ... left out` sai. Cập nhật README của tool, [đặc tả](bug_reporting_spec.md), hướng dẫn vận hành, `TESTING.md`.
- **Verified** — RED trước khi sửa: 5 conclusion, ca attempt 1 cùng run, 3 ca attempt không hợp lệ và test hợp đồng workflow fail. Sau khi sửa: `compileall` exit 0; unittest **193/193**; `sync --dry-run` 128 ca `unchanged`; `git diff --check` sạch. Mô phỏng validator → writer cho lượt chạy lại một phần: trên `ffc58c0` summary `valid False` và cả hai dòng có note `validation: ... left out`; sau khi sửa `valid True`, `errors []`. Codex 2 vòng: vòng 1 nêu 1 Medium (attempt quá dài làm `int()` raise) và 3 Low, đã sửa; vòng 2 NO NEW FINDINGS. Unrun: actionlint (không có trên máy), `workflow_run` thật (kể cả `action_required`), ghi Sheets thật, GitHub Actions trên bản sửa.
- **Remaining** — CI trên head mới; 1 approval cho #95; B8 cần cho phép riêng.

### [2026-12-08 21:40 +07:00] CI đạt trên head `2c856ea`

- **Changed** — Chỉ tài liệu: ghi kết quả CI trên `2c856ea` và làm mới dòng trạng thái. Không đổi code.
- **Verified** — Head `2c856ea`, attempt 1: [CI 48042817229](https://github.com/KayPham05/AgriAI/actions/runs/48042817229) đạt 7/7 job (`frontend`, `secret-scan`, `compose-smoke`, `python-tests`, `commitlint`, `backend-tests`, `ci-gate`); [Testcase 48042817253](https://github.com/KayPham05/AgriAI/actions/runs/48042817253) đạt 7 job (`workflow-smoke`, `frontend-tests`, `live-contract`, `playwright-contract`, `backend-tests`, `test-result-summary`, `testcase-gate`), `sheets-sync` skipped vì là sự kiện PR; [Bug fix PR 48042817295](https://github.com/KayPham05/AgriAI/actions/runs/48042817295) đạt. PR ở trạng thái `BLOCKED` chỉ vì `REVIEW_REQUIRED`. Unrun: actionlint, `workflow_run` thật (kể cả `action_required` và lượt chạy lại một phần), ghi Sheets thật.
- **Remaining** — 1 approval cho #95 (chưa request reviewer); B8 cần cho phép riêng.

### [2026-12-09 15:01 +07:00] B3 xong; B8 tạo `Bug ID`, `Bug List`, `Run History` (chưa hoàn tất)

- **Changed** — Chỉ tài liệu, không đổi code. **B3:** Jira bug mẫu AGRI-205 (Bug, Severity Major, Priority Medium, leader đã duyệt, chưa có testcase phủ luồng); workflow Bug có 5 trạng thái `To Do`, `Blocked`, `In Progress`, `Review / Test` (mở) và `Done` (đóng). **B8** trên `main` `aab6c7d`, người dùng cho phép ghi từng workbook: thêm header `Bug ID`, tạo tab `Bug List` và `Run History` trên workbook API (ghi 2026-12-08/09) và Screen (ghi 2026-12-09 14:40, exit 0). `Bug List`: tiêu đề `A1`; tổng bug và workbook `A2:D2`; thiếu severity `A3:B3`; 5 trạng thái `F2:J2`, đếm `F3:J3` `=COUNTIFS($F$6:$F;F$2)`; Mở `K2/L2` `=SUM(F3:I3)`; Đóng `K3/L3` `=J3`; header `A5:K5`; lưới 12 cột. Không ghi lên `Report`/`Report bug`.
- **Verified** — Đọc lại chỉ GET lúc 14:40–14:41:

  | Workbook | Giá trị và công thức | Ô đếm `B2`, `B3`, `F3:J3`, `L2`, `L3` | Merge | Ô định dạng | Kích thước hàng/cột |
  |---|---|---|---|---|---|
  | API | 26/26 | 0 | `N13:N14` 20/20 | 23.826 khớp | 2.043 khớp |
  | Screen | 16/16 | 0 | `L13:L14` 10/10 | 25.167 khớp | 2.033 khớp |

  Lần ghi API dừng ở bước đọc lại ô con merge `N14` (Sheets xoá định dạng riêng của ô con), dữ liệu vẫn đủ; bản đọc lại sau đó chỉ so ô góc và merge. Script B8 (dry-run mặc định, `--preflight`, `--write`, `--verify`) test 28/28. Script và bằng chứng lưu ngoài repo tại `E:\AgriAI-evidence\AGRI-145\` trên máy owner (`b8_main`, `b8_main_manifest.sha256`, `b8_run_032212285769`), SHA-256 khớp bản gốc. Unrun: D18 (đối chiếu dòng writer in trong job summary), kiểm `Bug List`/`Run History`/`Bug ID` không đổi sau `sheets-sync` kế tiếp, dòng `Run History` từ lượt chạy thật.
- **Remaining** — B8 chưa đạt điều kiện Hoàn tất: D18, verify sau `sheets-sync`, bật `AGRIVISION_WRITE_RUN_HISTORY` (cần người dùng cho phép), ít nhất một dòng `Run History` thật mỗi workbook. Sau đó B10 với AGRI-205.

### [2026-12-09 15:57 +07:00] B8 hoàn tất: dòng `Run History` thật trên hai workbook

- **Changed** — Chỉ tài liệu. [PR #106](https://github.com/KayPham05/AgriAI/pull/106) đã merge (`8b43edf`). Người dùng bật `AGRIVISION_WRITE_RUN_HISTORY=true` lúc 2026-12-09 15:29 +07:00; writer ghi dòng `Run History` thật đầu tiên trên cả hai workbook. Không ghi lên `Report`/`Report bug`, không thêm dòng vào `Bug List`.
- **Verified** —
  - D18 khớp hai lần khi biến ghi còn tắt, mỗi lượt 2 dòng khớp run_id, attempt, conclusion, SHA, 87 + 44 = 131 ca:
    - PR: [Testcase 48257984122](https://github.com/KayPham05/AgriAI/actions/runs/48257984122) (`658d67d`) → [run history 48258672637](https://github.com/KayPham05/AgriAI/actions/runs/48258672637).
    - Push `main`: [Testcase 48259255023](https://github.com/KayPham05/AgriAI/actions/runs/48259255023) (`8b43edf`) → [run history 48259945658](https://github.com/KayPham05/AgriAI/actions/runs/48259945658).
  - Sau `sheets-sync` của `48259255023` (128 ca `unchanged`), đọc lại GET: sau sync, hàng 1 `Bug List` đổi 21 → 44/51 px, mọi giá trị, công thức và `Bug ID` khớp; nguyên nhân chưa xác định, không do code sync. Người dùng chấp nhận mức lệch này; mốc chiều cao hàng 1 từ đây là 44/51 px.
  - Lượt ghi thật: [Testcase 48263920418](https://github.com/KayPham05/AgriAI/actions/runs/48263920418) (`workflow_dispatch`, `main`, attempt 1, `success`, `8b43edf`) → [run history 48264958898](https://github.com/KayPham05/AgriAI/actions/runs/48264958898) báo `appended` cho hai workbook. Đọc lại GET 15:53:

    | Workbook | Dòng `Run History` | Passed / Failed / Blocked | `Bug List` | Hàng 1 `Bug List` |
    |---|---|---|---|---|
    | API | 1, khớp run_id, attempt, conclusion, SHA | 87 / 0 / 0 | 0 dòng bug | 44 px |
    | Screen | 1, khớp run_id, attempt, conclusion, SHA | 44 / 0 / 0 | 0 dòng bug | 51 px |

    Không có dòng mô phỏng. Bỏ hàng 1 `Bug List` và vùng dữ liệu `Run History`, phần còn lại khớp: giá trị và công thức 26/26 và 16/16 (gồm `Bug ID`), ô đếm 9/9 bằng 0, định dạng 11.838 và 13.179 ô, merge 20 và 10.
  - Bằng chứng ngoài repo tại `E:\AgriAI-evidence\AGRI-145\` trên máy owner (`d18_pr106`, `verify_after_sync_8b43edf`, `m4_48263920418`).
- **Remaining** — Dòng `Run History` ghi bằng `append` với `insertDataOption=INSERT_ROWS` ([client.py](../../../tools/testcase-workflow/tcworkflow/sheets/client.py)) mang định dạng của header (đậm, nền, căn giữa); chỉ ảnh hưởng hiển thị, cần sửa riêng. B9, B10 (AGRI-205), B11.

### [2026-12-10 11:00 +07:00] B9 khảo sát xong; B10 hoàn tất với AGRI-206

- **Changed** — Chỉ tài liệu. **B10 hoàn tất với AGRI-206** (không phải AGRI-205): [PR #108](https://github.com/KayPham05/AgriAI/pull/108) (`d59d68c`, 2026-12-09T16:43Z) sửa lỗi `429` của `/history`; [PR #109](https://github.com/KayPham05/AgriAI/pull/109) (`e3aad20`, 2026-12-10T02:17Z) ghi tài liệu. Retest trên `main`: [CI 48352632390](https://github.com/KayPham05/AgriAI/actions/runs/48352632390) và [Testcase workflow 48352632451](https://github.com/KayPham05/AgriAI/actions/runs/48352632451), cùng SHA `d59d68c`, đều `success`. Jira AGRI-206 `Done`; `Bug List` Screen `A6:K6` ghi 2026-12-10 08:59 +07:00; workbook API 0 dòng bug. **B9** chỉ làm bước 1 (khảo sát, chỉ đọc); đã bỏ bước 2–5. Bảng kết quả và lý do không ghi bù ở [README](../../reports/AGRI-145/README.md), mục "B9 — bảng kết quả".
- **Cải chính** — Các mục trước ghi "B10 (AGRI-205)" là nhầm: AGRI-205 là Jira bug mẫu của B3, bug của B10 là AGRI-206. Câu "`Bug List` chờ duyệt ghi" trong tài liệu của PR #109 (`docs/reports/AGRI-206/README.md`, `docs/task-logs/AGRI-206/AGRI-206-history-image-429.md`) **đã lỗi thời** vì dòng này đã ghi lúc 08:59. Các mục cũ giữ nguyên, không sửa.
- **Verified** — Lượt đọc mới bằng `gh pr/run view` và `git log/show/merge-base/ls-tree` ngày 2026-12-10 (không chạy test, Docker, Sheets, Jira): `d7627b0` và `0dbc876` không lọt `main`; #65 có lỗi trên `main` `e3aad20`; nhánh `AGRI-199-initial-mobile-app` không phải tổ tiên của `origin/main`; run `46402387422` `success`; run `48352632390` và `48352632451` `success` ở `d59d68c`. Không đọc lại Google Sheets. Khảo sát chi tiết lưu ngoài repo tại `E:\AgriAI-evidence\AGRI-145\B9\survey.md` trên máy owner.
- **Remaining** — Quyết định cho #65 (ghi bù hoặc chờ merge; chưa có Jira). Điều chỉnh [đặc tả](../../reports/AGRI-145/bug_reporting_spec.md) §2.5 (hai điểm `d7627b0`, TRX sai theo git; dữ kiện về `b0f10da` không khớp git). D7. Chạy lại checklist B11 đầy đủ (tiêu chí 1–9) với lệnh và kết quả mới. Sửa định dạng dòng `Run History` (`INSERT_ROWS`). Bug bản in lệch (`.report-dialog`) cần Jira riêng.

#### B9 — bảng kết quả (khảo sát chỉ đọc, 2026-12-10)

Tiêu chí: chỉ ghi bù bug **đã lọt lên `main`** ([đặc tả](bug_reporting_spec.md) §4.1 quyết định 5). Chưa ghi Jira, `Bug List` hay label cho mục nào dưới đây.

| Mục | Mảng | Lọt lên `main`? | Kết quả | Lý do không ghi bù / chưa làm |
|---|---|---|---|---|
| `d7627b0` ([#64](https://github.com/KayPham05/AgriAI/pull/64)) ảnh preview khi đã đăng nhập | Screen | Không (theo git) | Không ghi bù | `c3a5543` thêm lỗi, `d7627b0` sửa, cùng PR #64. `main` trước #64 (`b3b5d31`) hiển thị ảnh đã lưu bằng `PrivateImage`. Không tìm thấy mã lỗi trên `main`; `b0f10da` thêm `PrivateImage`, không phải mầm lỗi |
| `0dbc876` ([#90](https://github.com/KayPham05/AgriAI/pull/90)) TRX `FileExistsError` | Công cụ | Không | Không ghi bù | `aecf93f` thêm `_preserve_api_trx`, `0dbc876` sửa, cùng PR #90; hàm chưa từng có trên `main` (`8180d8f`). Không có workbook nhận bug công cụ |
| [#65](https://github.com/KayPham05/AgriAI/pull/65) (AGRI-57) admin đăng nhập từ trang công khai | Screen | **Có** | **Chưa làm** | Lỗi có trên `main` `e3aad20` (`AppProvider.tsx:168`), vào từ [#60](https://github.com/KayPham05/AgriAI/pull/60) (2026-11-07); PR còn mở, `MERGEABLE`, bản sửa chưa merge. Chưa tái hiện triệu chứng thật, chưa có Jira, chưa quyết ghi ngay hay chờ merge |
| [#86](https://github.com/KayPham05/AgriAI/pull/86), [#87](https://github.com/KayPham05/AgriAI/pull/87), [#89](https://github.com/KayPham05/AgriAI/pull/89) mobile | Mobile | Không | Không ghi bù | Base là `AGRI-199-initial-mobile-app`, nhánh này chưa vào `main` (không phải tổ tiên của `origin/main`, không có PR nào từ nhánh này, `reactNative/` không có trên `main`). Không thuộc workbook API/Screen |
| 503 của `API-PRED-GUEST-01` (2026-11-30) | API | Không | Không ghi bù | Lượt local cổng 15080; CI chạy lại cùng mã 39 phút sau đạt ([run 46402387422](https://github.com/KayPham05/AgriAI/actions/runs/46402387422)); không có log nên không chứng minh được lỗi mã nguồn. Ghi chú môi trường |

#### Tiêu chí 2 theo D6

- **Screen:** `Bug List` có bug thật AGRI-206 (ghi 2026-12-10 08:59 +07:00); retest trên `main` đạt ([CI 48352632390](https://github.com/KayPham05/AgriAI/actions/runs/48352632390), [Testcase 48352632451](https://github.com/KayPham05/AgriAI/actions/runs/48352632451), cùng `d59d68c`). Lượt `Failed` trên PR và `Passed` của cùng PR trong `Run History`: **chưa đọc lại trong B11**, dựa trên ghi chép B10.
- **API: không đạt, vì không có bug thật** trong các mục đã khảo sát (TRX là công cụ và chưa lên `main`; 503 là lỗi môi trường chưa chứng minh được; ba PR mobile không ở `main`). `Bug List` API giữ 0 dòng; theo D6 không tạo bug cho đủ số.
- **D7 còn mở:** chưa có trả lời liệu `Run History` `Failed` phải có ở cả hai workbook hay chỉ một.

### [2026-12-10 11:02 +07:00] B11: chạy lại checklist nghiệm thu bug reporting

- **Changed** — Chỉ tài liệu (nhánh `AGRI-145-b11-close-log`, không đổi `tools/`). Ghi kết quả checklist [kế hoạch §5](../../plans/AGRI-145-bug-reporting-plan.md) bên dưới; bằng chứng lưu ngoài repo tại `E:\AgriAI-evidence\AGRI-145\B11\` trên máy owner.
- **Verified** — Lượt chạy mới ngày 2026-12-10, `origin/main` `e3aad20`: `compileall` exit 0; workflow unittest **193/193**; `.github/scripts` **43/43**; hook test **9/9**; `git diff --check` sạch; dry-run state rỗng cô lập với `AGRIVISION_CASES_BEFORE_SHA=e3aad20f3febf9cd9d2a4357484f2aa4ec533412` cho **131 `unchanged`, 0 thêm, 0 chuyển, 0 deprecated**. Đọc lại hai workbook bằng GET (không ghi): `Run History` mỗi workbook 13 dòng, không trùng `run_id`+`attempt`; `Bug List` API 0 dòng, Screen 1 dòng (AGRI-206, `Done`, `Đóng` = 1); hàng 1 `Bug List` 44/51 px đúng mốc.
  - Đạt: **1** (AGRI-206: `Failed` 43/4 tại run `48276809209` trên PR #108 → `Passed` 47/0/0 trên cùng PR tại `48330052779`, `48341405134` và trên `main` `48352632451`; PR #108 có label `bug`, check `bug-fix-pr` pass; `Bug List` đóng). **3**, **6**, **7**, **8** (theo unittest và đọc lại; chưa đối chiếu từng `run_id` với GitHub ngoài các run trên). **4**, **5** (43/43 test; ruleset `main_protection` yêu cầu `ci-gate`, `testcase-gate`, `bug-fix-pr`). **9** (các lệnh trên).
  - **2: đạt cho Screen, không đạt cho API.** API không có bug thật nên `Bug List` API giữ 0 dòng (D6). `Run History` API có lượt PR #108 `conclusion=failure` nhưng `Failed`=0 (87 `Passed`), do lỗi nằm ở Screen. D7 còn mở.
  - **Chưa chạy:** `dotnet test`, Vitest, Playwright, live HTTP, actionlint, CI cho nhánh này (không đổi code). Chưa đối chiếu từng `run_id` của `Run History` với GitHub.
- **Remaining** — Quyết định #65 (ghi bù hoặc chờ merge). D7. Sửa [đặc tả](../../reports/AGRI-145/bug_reporting_spec.md) §2.5. Sửa định dạng dòng `Run History` (`INSERT_ROWS`). Bug bản in lệch (`.report-dialog`). Commit, PR và reviewer chưa làm.

### [2026-12-10 12:24 +07:00] Sửa đặc tả §2.5: `d7627b0` và `0dbc876` không lọt `main`

- **Changed** — [bug_reporting_spec.md](bug_reporting_spec.md) §2.5: chuyển hai mục khỏi "Ghi bù" sang "Không ghi bù", dẫn SHA và PR làm bằng chứng (`c3a5543` thêm và `d7627b0` sửa cùng PR #64; `aecf93f` thêm và `0dbc876` sửa cùng PR #90), bỏ dòng "xác minh lại triệu chứng" của hai mục này. Không đổi tiêu chí §4.1 #5 và các mục khác. Các bảng §2.5 và #86, #87, #89 trong "Ghi bù" giữ nguyên.
- **Verified** — `git merge-base --is-ancestor`: `c3a5543` không phải tổ tiên của `b3b5d31`, `aecf93f` không phải tổ tiên của `8180d8f`; `git grep _preserve_api_trx 8180d8f` không có kết quả; `gh pr view` xác nhận hai cặp commit cùng nằm trong #64 và #90; `DiagnosePage.tsx` ở `b3b5d31` dùng `PrivateImage`. `git diff --check` sạch. Chưa chạy test (chỉ tài liệu).
- **Remaining** — Quyết định #65 và D7. Các PR #86, #87, #89 trong "Ghi bù" của §2.5 cũng không lọt `main` theo khảo sát B9; chưa sửa vì ngoài yêu cầu. Commit, PR và reviewer chưa làm.
