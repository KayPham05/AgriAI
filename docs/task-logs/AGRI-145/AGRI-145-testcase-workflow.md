# AGRI-145 — Task log

- **Owner:** kats205 | **Branch:** `AGRI-145-spec-2-5-correction` | **Pull request:** pending (trước đó [PR #106](https://github.com/KayPham05/AgriAI/pull/106), đã merge `8b43edf`) | **Diễn tập:** [Draft PR #94](https://github.com/KayPham05/AgriAI/pull/94).
- **Report:** [README.md](../../reports/AGRI-145/README.md) · [Nghiệm thu bug reporting](../../reports/AGRI-145/bug_reporting_acceptance.md) | **Status:** In Progress.
- **Next / Blocker** — B3 và B8 xong: hai workbook chính có `Bug ID`, `Bug List`, `Run History` và dòng `Run History` thật từ lượt `48263920418`. B9 khảo sát xong (chỉ bước 1) và B10 hoàn tất với AGRI-206. Tiếp theo: sửa định dạng dòng `Run History` (`INSERT_ROWS` mang định dạng header), quyết định #65, B11 theo [kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md).

## Log

- Hoàn tất result validator, exit-code propagation, artifact aggregation và mapping `case_ids`.
- Hoàn tất retry Sheets, batch writes, bảo vệ cột manual và deprecation scan.
- CI YAML đã có 7 job, gồm live-contract, readiness, artifact gate và Sheets concurrency.
- Verify local: 23 Python tests pass; API 294 pass; health/guest adapters pass; Vitest 9 pass; Playwright pass; Docker health 200.
- Verify Sheets: local sync protected pass, lần chạy thứ hai 7/7 `unchanged`; GitHub protected sync pass ở run `43570450037`.
- Security: service-account key ignored và không tracked.

- PR CI fix `f348ac1`: Gitleaks allowlist cho dummy JWT test-only và sửa preview assertion; `secret-scan`, `frontend`, `ci-gate` pass.
- Tách riêng từ tài liệu đến code giữa **40 ca Automated E2E** tại [frontend_e2e_test_specification.md](../../reports/AGRI-145/frontend_e2e_test_specification.md) (`run_live_suite.py` & `run_suite.py`, `cases.json`, `test-groups.json`) và **10 ca Manual E2E** tại [manual_e2e_test_cases.md](../../reports/AGRI-145/manual_e2e_test_cases.md) (`E2E-DIAG-04,06,08`, `E2E-HIST-04,05`, `E2E-PROF-AGRI-04,05`, `E2E-CAT-05,06`, `E2E-ADM-05`).
- Triển khai 40 automated browser UI tests (`run_suite.py` + `test_*.py`) và 8 live system E2E runners (`run_live_suite.py` + `live_*.py`) tại `frontend/tests/browser/e2e/`, tích hợp vào `tools/testcase-workflow/config/cases.json` (47 cases) và `groups.playwright.case_ids` (40 IDs); bổ sung cache tab chống ghi đè dòng khi `batch_update` và thêm group `screen` vào `run_all()` trong `workflow.py`.
- Verify local (2026-11-17): Live System E2E `run_live_suite.py` **40/40 pass** (`70.691s`, có dọn sạch dữ liệu test khỏi DB); P0 Playwright UI **13/13 pass** (`32.166s`); Full Playwright UI suite **40/40 pass** (`82.891s`, `next build --webpack`); Vitest **81 files / 575 tests pass**; Python workflow unit tests **27/27 pass** (có guard cấm trộn E2E automation và Manual test, đồng bộ priority và cấm `wait_for_timeout`); Backend `dotnet build` **0 errors/0 warnings**, `AgriVision.UnitTests` **228/228 pass** (`AgriVision.ApiTests` **Blocked** cục bộ do Docker daemon chưa bật, cần chạy trên CI PR).
- Manual E2E trên Chrome thật (2026-11-17 – 2026-11-18, commit `89c40dd`): Chạy tương tác qua `browser` subagent trên Docker stack 5 service (`postgres`, `ai-service` đã rebuild/recreate healthy, `backend`, `frontend`, `mailpit`) với ảnh mẫu từ `E:\Dataset\dataset_v2\full_images_test` → **10/10 Pass** (`0 Fail`, `0 Blocked`); xem chi tiết tại [manual_e2e_test_cases.md](../../reports/AGRI-145/manual_e2e_test_cases.md) và [README.md](../../reports/AGRI-145/README.md). Đã dọn sạch dữ liệu/user test và server tạm.
- Chuẩn hóa Google Sheets sync (`2026-11-18`): cập nhật `cases.json`, `sheets.json`, `sheets_client.py`, `workflow.py`, `test_workflow.py` để đánh STT `No.`, `Screen`, `Type` (`UI/Function/Validate`), `Status Testing` dropdown + style/border chuẩn, công thức `Progress` (`=E/D`), hyperlink `#gid=...`, và chèn testcase mới ngay dưới dòng mới nhất; kiểm chứng **29/29** workflow unit tests OK, **40/40** Playwright UI tests (`103.396s`) import xong, và live `sync --sheets` **47/47 `unchanged`** khi chạy lại.
- Rà soát & hoàn thiện vòng cuối (`2026-11-18`):
  - **Code & CI**: sửa `workflow.py` + `sheets_client.py` (chốt `state["cases"]` khi `--sheets`, giữ kết quả sẵn có nếu thiếu `latest_results`, công thức `=IF(...)` cho `Status Testing`, đặt cột theo index, khớp ID `viewpoint_table` exact boundary, parse số `vi_VN`, bounds `Overview` động, POSIX `pnpm`, xử lý `Skipped`/`Deprecated`, dùng `"Blocked"` trực tiếp, sửa `WEB-*` `A1/C7/G9/G10/C11`, reset format khi xóa hyperlink); thêm `E2E_BASE_URL: http://127.0.0.1:3000` trong `.github/workflows/testcase-workflow.yml`.
  - **3 Google Sheets & tài liệu**: dọn `SR_001` (`WEB-PRED-01/02`, `I8`), xóa `'Template\xa0'`, đưa `Report`/`Report bug` về `index=0`, chuẩn hóa 10 tab `WEB-*` (4 CF theo trạng thái, dropdown `I/J`), xóa `R5` trên `VP-API-01`, chuẩn hóa `Testcase API` (`Template`, `API-HEALTH-01`, `API-PRED-01` bỏ divider `44..67` & đổi sang `Blocked`), reset `API-PRED-01` (`K16='Not run'`, gỡ `RUN-api` cũ trong `state.json`), và đồng bộ tài liệu [README.md](../../reports/AGRI-145/README.md), [manual_e2e_test_cases.md](../../reports/AGRI-145/manual_e2e_test_cases.md), [manual_e2e_execution_guide.md](../../reports/AGRI-145/manual_e2e_execution_guide.md), [agri_test_viewpoints.md](../../notes/agri_test_viewpoints.md).
  - **Verify**: `unittest` **53/53 Pass**, `py_compile` & `run_suite.py --list` (`40` cases) OK, standalone Next.js `127.0.0.1:3199/diagnose` **HTTP 200**, full Vitest **81 files / 575 passed** (`56.97s`), `AgriVision.ApiTests` trên Docker **294/294 Pass** (`1m2s`) + `run-case API-PRED-01` (`GuestPredictionsControllerTests.InvalidGuestUpload_ShouldFailBeforeInferenceOrStorage`) **3/3 Pass**, full Playwright UI **40/40 Pass** (`95.212s`), và `sync --sheets` đồng bộ `API-PRED-01` lên `Passed` (`Report`: `708` total / `619` pass, `87,43%`; `Report bug`: `262` total / `163` pass, `62%`, `API-PRED-01` = `Test Done 100%`). Chi tiết tại [README.md](../../reports/AGRI-145/README.md).

### [2026-11-18 19:05 +07:00] Per-case TRX/Vitest parsing & Git-backed CI state

- **Changed:** `workflow.py` thêm `parse_trx_case_results()`, `parse_vitest_case_results()`, `load_previous_cases_from_git()`, `_mark_deprecated_sheet_rows()` và bỏ chạy lặp trong `run_all()`; `.github/workflows/testcase-workflow.yml` bật `fetch-depth: 0` (`workflow-smoke`, `live-contract`, `sheets-sync`) và bổ sung `--expected-id` cho `API-PRED-01/02`, `WEB-PRED-01/02`; `test_workflow.py` thêm 6 test mới.
- **Verified:** `py_compile` pass; `unittest` **59/59 pass** (`1.210s`); PyYAML parse **7 jobs**; `workflow.py run screen` + `validate_results.py` thật ra **3/3** kết quả (`WEB-PRED-01`, `WEB-PRED-02`, `RUN-screen`, `9/9` Vitest pass trong `4.822s`).
- **Remaining:** `run_group("api")` thật với Docker chưa chạy lại lượt này (Docker Desktop đang tắt); chạy trên GitHub Actions sau khi push.

### [2026-11-18 19:13 +07:00] Config-driven Sheet layout & locale-aware formulas

- **Changed:** Chuyển tọa độ/header/công thức tab chi tiết sang cấu hình `sheets.json` qua `build_detail_summary_updates()` dùng dải mở `<col><start_row>:<col>` (bỏ cứng `1000`/`1108` và tọa độ trong Python), thêm `spreadsheet_locale()` + `formula_separator_for_locale()` chọn `,`/`;` theo locale Sheet, gom `_build_parsed_case_result()`, và bổ sung test tại `test_workflow.py` + `test_sheets_client.py`.
- **Verified:** `py_compile` pass; `unittest` **61/61 pass**; `sync --dry-run` (`47` cases) & `git diff --check` pass.
- **Remaining:** Xác nhận ghi live lên Google Sheets sau khi push CI hoặc chạy local với Service Account key.

### [2026-11-21 12:24 +07:00] Require testcase-level evidence

- **Changed:** Bỏ dùng kết quả nhóm để điền kết quả testcase và yêu cầu đủ ID bắt buộc từ registry trong CI.
- **Verified:** Ba kiểm tra hồi quy bắt được lỗi trước khi sửa. Review lại luồng runner → validator → sync, **63/63** unit tests pass.
- **Remaining:** Kiểm tra exit code khi runner thiếu report.

### [2026-11-21 12:25 +07:00] Fail when a runner report is missing

- **Changed:** Chặn exit 0 khi thiếu report và từ chối report Playwright tường minh còn sót từ lượt trước.
- **Verified:** Review lại các nhánh API, Vitest, Playwright. **65/65** unit tests pass, Vitest thật **9/9** và validator nhận **3/3** ID.
- **Remaining:** Kiểm tra mốc so sánh khi push nhiều commit.

### [2026-11-21 12:26 +07:00] Use the push baseline for deprecation

- **Changed:** CI truyền mốc trước push cho Sheets sync khi chưa có snapshot cục bộ.
- **Verified:** Review lại fixture repo nhiều commit, SHA toàn số 0 và SHA không khả dụng. **65/65** unit tests pass, `sync --dry-run` đọc **47** case. Xem [bằng chứng vòng sửa](../../reports/AGRI-145/README.md#2026-11-21-kiểm-chứng-vòng-sửa-3-finding).
- **Remaining:** Xác minh GitHub Actions và ghi–đọc lại Sheets. Refactor hướng 1 trong diff riêng.

### [2026-11-21 12:30 +07:00] Verify browser artifacts and report freshness

- **Changed:** So sánh thời gian sửa đổi để loại report cũ ngay cả khi thời gian truy cập đã đổi.
- **Verified:** Review fixture report cũ, **65/65** unit tests pass. Playwright retry **40/40** pass; validator nhận **41** bản ghi. Xem [kết quả và artifact](../../reports/AGRI-145/README.md#2026-11-21-kiểm-chứng-vòng-sửa-3-finding).
- **Remaining:** GitHub Actions, API và Live System E2E trên Docker, ghi–đọc lại Sheets, refactor hướng 1.

### [2026-11-21 13:46 +07:00] Fix findings from the pre-merge review

- **Changed:** Khôi phục quy tắc mặc định của Gitleaks, yêu cầu report cho `run-case`, tải ảnh kết quả qua `PrivateImage` và loại dòng nguồn `[Moved]` khỏi tổng active.
- **Verified:** Review lại bốn luồng. **67/67** workflow unit tests pass, Vitest `run-case` thật phân biệt khớp/không khớp selector, Gitleaks fixture và protected preview test đều pass. Xem [bằng chứng vòng sửa](../../reports/AGRI-145/README.md#2026-11-21-kết-quả-vòng-sửa-sau-review-pr).
- **Remaining:** CI trên bản sửa, API và Live System E2E với Docker, ghi–đọc lại Sheets.

### [2026-11-21 13:50 +07:00] Verify frontend and Gitleaks end to end

- **Changed:** Bổ sung kết quả vào [technical report](../../reports/AGRI-145/README.md#2026-11-21-kết-quả-vòng-sửa-sau-review-pr).
- **Verified:** **576/576** Vitest, **40/40** Playwright UI và **41** bản ghi hợp lệ. Chromium xác nhận ảnh riêng tư trả HTTP 200. Gitleaks quét **279 commit** không báo phát hiện.
- **Remaining:** Đóng gói standalone bị chặn bởi `EPERM` trên Windows. Chờ CI, Docker API/Live System E2E, ghi–đọc lại Sheets và reviewer approval.

### [2026-11-21 14:02 +07:00] Persist the published Sheets registry and exclude deprecated rows

- **Changed:** Tab ẩn giữ snapshot đã xác nhận và các vị trí Sheet đang ghi dở. Loại dòng Deprecated khỏi các số liệu active và review plan Level 2.
- **Verified:** **69/69** workflow unit tests, **9/9** Vitest và **3/3** bản ghi hợp lệ, dry-run **47/47**. Xem [bằng chứng và review plan](../../reports/AGRI-145/README.md#2026-11-21-snapshot-sheets-và-số-liệu-active).
- **Remaining:** Ghi–đọc lại snapshot trên Sheets, CI trên bản sửa, API và Live System E2E với Docker.

### [2026-11-21 14:08 +07:00] Update the Level 2 plan and capture the refactor baseline

- **Changed:** Thêm plan Level 2 đã chỉnh và dùng lại bảng tra vị trí khi tạo journal trong `sync()`.
- **Verified:** Khớp **39** chữ ký, dry-run **47** case và **11** bản ghi trace trước/sau. **69/69** unit tests và Vitest **9/9** từ cả hai thư mục. Xem [bằng chứng](../../reports/AGRI-145/README.md#chuẩn-bị-tách-module-level-2-2026-11-21).
- **Remaining:** Giai đoạn dời module, CI trên bản sửa, API và Live System E2E với Docker, ghi–đọc lại Sheets.

### [2026-11-21 14:17 +07:00] Extract Level 2 workflow modules and verify parity

- **Changed:** Tách registry/state, Sheets và runner, dời test về module sở hữu, cập nhật CI discovery và bỏ hai helper đọc cột không còn caller.
- **Verified:** **69/69** unit tests sau từng bước, **9/9** Vitest từ cả hai thư mục và **40/40** Playwright UI. Khớp baseline ở **39** chữ ký, dry-run **47** case và **11** bản ghi trace Sheets. Xem [kết quả Level 2](../../reports/AGRI-145/README.md#2026-11-21-kết-quả-thực-thi-level-2).
- **Remaining:** CI trên commit mới, API và Live System E2E với Docker, ghi–đọc lại Sheets và approval.

### [2026-11-21 17:43 +07:00] Complete testcase workflow pre-commit review

- **Changed:** Tách module Sheets và parser, chặn rerun cũ, xử lý report lỗi, sửa an toàn tab mẫu và phục hồi testcase. Cập nhật Next.js lên 16.4.5 để qua build.
- **Verified:** **82/82** unit tests × **3**, **294/294** API, **2/2** live contracts, **576/576** Vitest, **40/40** Playwright, **49** bản ghi qua validator và **47/47** ID Sheets đúng tab. [Report và ảnh bằng chứng](../../reports/AGRI-145/README.md#kiểm-tra-trước-commit)
- **Remaining:** Chờ duyệt report trước commit. CI trên commit mới, full Live System E2E và ghi–đọc lại Sheets thật còn chờ nghiệm thu.

### [2026-11-21 18:02 +07:00] Stabilize medicine catalog browser test

- **Changed:** Đồng bộ bước lọc và tìm thuốc với URL, xác minh request giữ bộ lọc cây và giữ thông báo assertion trong artifact Playwright.
- **Verified:** GitHub push `f088a15` fail ở `E2E-CAT-03`. Sau sửa, Catalog **4/4** × **3**, Playwright **40/40**, validator **41** bản ghi và Python **83/83** pass cục bộ. [Report và ảnh](../../reports/AGRI-145/README.md#kiểm-tra-playwright-sau-push)
- **Remaining:** Chạy GitHub Actions trên bản sửa sau commit và push.

### [2026-11-22 18:58 +07:00] Sửa và kiểm tra lại 7 finding PR #64

- **Changed:** Giới hạn quyền ghi Sheets, merge Viewpoint theo baseline, sửa per-case live report và cleanup, mở trigger CI và xử lý rerun result.
- **Verified:** Workflow **95/95**, browser **40/40**. Các lượt Docker và đối chiếu parser/cleanup được ghi trong [bằng chứng R1–R7](../../reports/AGRI-145/pr64_fixes.md). Số 40/40 live trong mục lịch sử là kết quả mapping từ exit code của runner cũ.
- **Remaining:** GitHub Actions và ghi–đọc Sheets trên bản sửa.

### [2026-11-22 19:15 +07:00] Sửa 5 lỗi tái hiện khi kiểm tra lại PR #64

- **Changed:** Kiểm tra vị trí header dashboard, đọc qua dòng 60, bảo toàn kiểu dữ liệu Viewpoint, dọn đúng UUID khi action lỗi và chuyển sang khóa file của hệ điều hành.
- **Verified:** Workflow **102/102**, dry-run **47 ca**, khóa Windows/Linux và probe Chromium sau POST. [Bằng chứng kiểm tra lại](../../reports/AGRI-145/pr64_fixes.md#sửa-các-lỗi-tái-hiện-trong-vòng-kiểm-tra-lại)
- **Remaining:** GitHub Actions trên bản sửa và ghi–đọc Google Sheets thật.

### [2026-11-22 19:26 +07:00] Review lại đường lỗi Sheets và artifact PR #64

- **Changed:** Chặn ghi lệch cột và đè dòng nháp, bỏ phát lại thao tác cấu trúc chưa rõ kết quả, giữ kết quả đến đồng thời với sync và chặn gate khi thiếu kết quả Passed.
- **Verified:** Workflow **109/109**, browser **40/40**, live **13/13**, schema **15 tab** Sheets bằng quyền chỉ đọc. [Bằng chứng](../../reports/AGRI-145/pr64_fixes.md#review-lại-các-đường-lỗi-sau-vòng-sửa-tiếp-theo)
- **Remaining:** GitHub Actions và ghi–đọc Google Sheets thật trên bản sửa.

### [2026-11-22 19:38 +07:00] Xác minh trước commit PR #64

- **Changed:** Giữ bằng chứng khi đánh dấu Deprecated và phục hồi lại khi testcase được kích hoạt mà chưa có bằng chứng mới.
- **Verified:** Workflow **109/109**, Vitest **25/25**, hook **9/9**, dry-run **47 ca**, actionlint và diff check. [Báo cáo](../../reports/AGRI-145/pr64_fixes.md#kiểm-tra-trước-commit-và-push)
- **Remaining:** Xác minh CI và ghi–đọc Sheets sau khi cập nhật nhánh PR.

### [2026-11-27 10:26 +07:00] Bổ sung 10 ca Manual E2E vào Testcase Screen

- **Changed:** Thêm tab `Manual E2E` với checklist, trạng thái và bằng chứng chạy tay đã ghi nhận.
- **Verified:** Đọc Google Sheets API, khớp **10/10 ca**, **100/100 ô dữ liệu** và **10/10 bằng chứng**. [Báo cáo](../../reports/AGRI-145/README.md#manual-e2e-trên-google-sheets)
- **Remaining:** Đã hoàn tất phạm vi bổ sung Manual E2E.

### [2026-11-27 10:35 +07:00] Tối ưu tab Manual E2E để thêm ca mới

- **Changed:** Thêm hướng dẫn nhập, bộ lọc, dropdown, giá trị mặc định và cảnh báo ID trùng cho vùng nhập ca.
- **Verified:** Kiểm tra trực tiếp **87/87 dòng** đã chuẩn bị và đối chiếu **10/10 ca** hiện có. Kịch bản nhập ID, kiểm tra trùng và đổi trạng thái đã được thực hiện trên hai dòng tạm rồi dọn sạch. [Báo cáo](../../reports/AGRI-145/README.md#manual-e2e-trên-google-sheets)
- **Remaining:** Vùng nhập đã chuẩn bị đến dòng 100.

### [2026-11-27 14:25 +07:00] Gỡ dữ liệu mẫu bán hàng

- **Changed:** Gỡ 13 tab mẫu và các dòng tương ứng khỏi ba tab tổng quan sau khi người dùng xác nhận đã sao lưu.
- **Verified:** Đọc lại đủ **47/47 ca đã cấu hình**, **10/10 ca Manual E2E** và **13/13 liên kết**. Công thức tổng trên cả ba bảng tính đã được kiểm tra. [Báo cáo](../../reports/AGRI-145/README.md#dữ-liệu-mẫu-bán-hàng)
- **Remaining:** Đã hoàn tất phạm vi gỡ dữ liệu mẫu.

### [2026-11-27 15:18 +07:00] Chuẩn hóa Manual E2E và bổ sung Report

- **Changed:** Chuẩn hóa tab Manual theo mẫu Screen, giữ 10 ca và bằng chứng; thêm dòng Manual E2E, tổng và tỷ lệ tự cập nhật trên Report.
- **Verified:** Đọc API xác nhận **10/10 ca** bảo toàn, Report **52 total / 52 Passed / 42 Auto / 10 Manual**, không lỗi công thức trong vùng kiểm tra; ca tạm xác nhận mặc định và tổng tự cập nhật rồi được dọn sạch. Đã xem hai tab trên Edge. [Báo cáo](../../reports/AGRI-145/README.md#manual-e2e-trên-google-sheets)
- **Remaining:** Hoàn tất phạm vi Sheet; không chạy lại ca ứng dụng, giữ nguyên nguồn kết quả Manual ngày 17–18/11/2026.

### [2026-11-27 15:24 +07:00] Cập nhật plan API theo baseline Manual mới

- **Changed:** Lưu [plan API](../../plans/AGRI-145-api-testcase-sheets-plan.md), bổ sung layout A:L, vùng nhập 25–100, kiểm bảo toàn Manual/Report và các trường hợp nhập dở/mở rộng dòng.
- **Verified:** Đọc Google Sheets bằng quyền readonly: API 4, Screen 52 = 42 Auto + 10 Manual, 10 ID Manual không trùng registry, snapshot 47/pending 0; không lỗi công thức trong vùng đã đọc. [Báo cáo](../../reports/AGRI-145/README.md).
- **Remaining:** Chưa triển khai code, chạy suite hoặc publish. Không ghi Sheets; mọi kiểm sync/sort/thêm ca mới trong plan vẫn là việc cần làm trên fixture/bản sao.

### [2026-11-27 16:13 +07:00] Bổ sung điểm kỹ thuật vào plan API

- **Changed:** Plan ghi cache GET, guard FQN đầy đủ, ngưỡng TRX 3 cho API-PRED-01 và nhãn summary/schema cho ca mới.
- **Verified:** Đối chiếu mã nguồn; guard hiện chỉ tìm method cuối, validate schema đọc riêng, fixture Theory có 2 kết quả.
- **Remaining:** Chưa code hoặc đo quota; ước tính GET cần xác nhận bằng fake client. Không ghi Sheets.

### [2026-11-27 17:04 +07:00] Triển khai 10 ca API, min_trx_matches và cache GET Sheets

- **Changed:** `tools/testcase-workflow/` (`cases.json`, `test-groups.json`, `registry_state.py`, `runner_reports.py`, `sheets_client.py`, `sheets_rows.py`, `sheets_sync.py` và 5 file `test_*.py`) — thêm 10 ca API (tổng 57 ID, 12 `.NET`), chuẩn hóa `FullyQualifiedName=`, thêm `min_trx_matches` (`3/2/2/3`), cache `sheet_metadata`/`spreadsheet_locale` và dùng buffer `A:Z` cho schema check.
- **Verified:** `compileall`, `unittest` **114/114** pass (gồm guard FQN, parser Theory, đếm GET `<= 34`/1 metadata GET mỗi spreadsheet, sync 2 lần idempotent và bảo toàn `Manual E2E` gồm ca thứ 11 & dòng nháp), `sync --dry-run` **57** ca (`10` add), parse TRX cache khớp **12/12** ID `.NET`, `git diff --check` pass. Blocked: `AgriVision.ApiTests` mới trên Docker (daemon chưa bật). [Báo cáo](../../reports/AGRI-145/README.md)
- **Remaining:** Chạy fresh `AgriVision.ApiTests` khi Docker/CI sẵn sàng, review/merge vào `main` và publish qua CI `sheets-sync` (không ghi live Sheets hay commit/push trong lượt này).

### [2026-11-28 13:56 +07:00] Tạo báo cáo review triển khai 10 ca API

- **Changed:** Tạo [api_expansion_review.md](../../reports/AGRI-145/api_expansion_review.md) và cập nhật liên kết trong [README.md](../../reports/AGRI-145/README.md).
- **Verified:** Đối chiếu tĩnh toàn bộ diff với plan: **0 P0/P1**, **3 P2** (F1–F3), **1 P3** (F4), lưu ý tách `test_sheets_sync.py` (`988` dòng) và tách nhánh từ `main`. Unrun/Blocked: không chạy lại test; Docker Desktop vẫn tắt.
- **Remaining:** Xử lý F1–F4, chạy lại suite Python & fresh `AgriVision.ApiTests` rồi mở PR mới từ `main`.

### [2026-11-28 14:25 +07:00] Xử lý finding F1–F4, tách file test & kiểm chứng kết hợp

- **Changed:** `runner_reports.py`, `test_case_runners.py`, `test_workflow.py`, `sheets_client.py`, `sheets_sync.py`, `test_sheets_client.py`, `test_sheets_sync.py` (`577` dòng), `test_api_expansion_sync.py` (`800` dòng) cùng [api_expansion_review.md](../../reports/AGRI-145/api_expansion_review.md) và [README.md](../../reports/AGRI-145/README.md) — xử lý trọn bộ F1–F4 (exact FQN TRX, guard thân `public class` + `[Fact]`/`[Theory]`, invalidate `_metadata_cache` & bỏ `GET` locale `viewpoint`, tách fixture API/Manual kiểm drift `execution`, tra động dòng `Report`/`Total`, công thức `I25`/`J25` và biên dòng `100`/`101`).
- **Verified:** **Passed:** `compileall` (exit `0`), `unittest` **121/121** (`2.056s`), `sync --dry-run` (**57** ca: `10` add / `47` unchanged / `0` deprecated), fixture 57 ca **28 GET/lượt** (`0` viewpoint locale GET, `0` header GET dư), `git diff --check` & `git check-ignore` (`.gitignore:147`). **Cached:** TRX `.cache/agri145-final/api-verified/api-results.trx` khớp **12/12** ID `.NET` Passed (`trx_matches` `3/1/1/1/2/1/2/1/1/3/1/1`, không thay thế fresh run). **Blocked:** fresh Docker `workflow.py run api` (daemon tắt). **Unrun:** GitHub Actions CI & live Google Sheets publish. [Báo cáo](../../reports/AGRI-145/api_expansion_review.md)
- **Remaining:** Tách nhánh mới từ `origin/main` (đang ở nhánh đã merge `AGRI-145-testcase-design-demo`), chạy fresh `AgriVision.ApiTests` trên Docker/CI, mở PR kiểm đủ `59` bản ghi rồi merge & publish qua `sheets-sync` (ghi chú không chặn: `_locale_cache` chưa invalidate cho `updateSpreadsheetProperties` không dùng).

### [2026-11-28 14:46 +07:00] Báo cáo đánh giá cấu trúc `tools/` và lộ trình chống phình file

- **Changed:** Tạo [tools_structure_assessment.md](../../reports/AGRI-145/tools_structure_assessment.md) và cập nhật liên kết tại [README.md](../../reports/AGRI-145/README.md) — tổng hợp số liệu AST hiện trạng `tools/testcase-workflow/`, 4 nguyên nhân gốc gây phình file, cấu trúc đích (`tcworkflow/` + `tests/helpers/` + `config/cases/`), lộ trình 4 giai đoạn và quy tắc kích thước/guardrail đề xuất bổ sung vào `directory_structure.md`.
- **Verified:** Đo trực tiếp bằng Python AST trên `22` file `.py` (`3,141` dòng runtime / `4,543` dòng test) và `6` file `config/*`; đối chiếu `.github/workflows/testcase-workflow.yml` và `.agents/rules/directory_structure.md`; kiểm tra `git diff --check`. Không sửa code/test và không chạy lại suite trong lượt lập báo cáo.
- **Remaining:** Xem xét triển khai GĐ 1 (`tests/` + `tests/helpers/` + tách `test_workflow.py` & `test_case_runners.py`) ở nhánh/PR riêng sau khi merge phần mở rộng 10 ca API của `AGRI-145`.

### [2026-11-28 20:17 +07:00] GĐ 1 — Centralize workflow tests and fixtures

- **Changed:** Moved all 10 root test files into `tests/`, split CLI/config/C# selector and runner/report suites, extracted Sheets engine and scenario fixtures under `tests/helpers/`; isolated Git fixture environment after reproducing `GIT_CONFIG_VALUE_0` contamination on Windows. Runtime logic unchanged.
- **Verified:** `python -m compileall -q tools/testcase-workflow`, `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v` (**121/121**, no skips), `python tools/testcase-workflow/workflow.py sync --dry-run` and `git diff --check` pass. Python measurements: **33** Python files; max Python **438** lines (runtime), max test **437**, max helper **382**, `fake_sheets.py` **220**; no root test files; newly split suites max **333**. Raw evidence: ignored `.cache/tools_refactor/phase1_*`.
- **Remaining:** GĐ 2–4. Original dry-run preserved byte-for-byte: **57** cases, **47 unchanged / 10 add / 0 deprecated**; zero-change acceptance will additionally use an isolated current-registry snapshot, preserving real unpublished state.

### [2026-11-28 20:22 +07:00] GĐ 2 — Package registry, Sheets and runners

- **Changed:** Created `tcworkflow/{registry,runners,sheets}`; separated loader/state and stdlib result validation, updated imports and mock namespaces, reduced root `workflow.py` to **68** lines, kept all three CLI paths unchanged.
- **Verified:** `compileall`, full `unittest discover -v` **121/121** after registry, Sheets, runners and CLI cleanup; dry-run byte-identical to baseline; `git diff --check` clean. AST plus actual `python -S` registry import/validator pass; publish-revision CLI **4/4** controlled Git scenarios pass. Real `workflow.py run screen` from root and `frontend/`: **9/9 Vitest** each, both mapped cases and `RUN-screen` Passed. **39** Python files, max **438** lines, all runtime <=450 and CLI <=200. Evidence: `.cache/tools_refactor/phase2_*`.
- **Remaining:** GĐ 3–4; real remote-main publish approval and GitHub CI are outside this local refactor, no live writes performed.

### [2026-11-28 20:25 +07:00] GĐ 3 — Split case registry and relocate generated state

- **Changed:** Split all 57 cases into `config/cases/{api,screen,viewpoint}.json`, reused file/directory loader in validator, supported legacy/split/staged/untracked Git baselines, resolved `runtime.json.state_file` under repo root, created parent directories before atomic writes/locks, moved ignored state to `.cache/testcase-workflow/` byte-for-byte.
- **Verified:** `compileall`, `unittest discover -v` **128/128** (7 new tests observed red then green), dry-run byte-identical to original baseline, and `git diff --check` pass. **40** Python files / **7** source JSON; max Python **438**, max JSON **854** lines. All 57 normalized case records equal original; isolated snapshot gives **57 unchanged / 0 add/update/deprecated** with no state write; `python -S .../validate_results.py ... --expected-cases tools/testcase-workflow/config/cases` validates **56** runner results. Automated **40** vs Manual **10** IDs: **overlap 0** across docs, registry, group and browser sources. `git check-ignore` confirms both state paths ignored. Evidence: `.cache/tools_refactor/phase3_*`.
- **Remaining:** GĐ 4 guardrails/docs and final acceptance. Real dry-run intentionally retains original **47 unchanged / 10 add / 0 deprecated** (unpublished API cases); cannot also show 57 unchanged without replacing publication history.

### [2026-11-28 20:32 +07:00] GĐ 4 — Enforce tools layout and complete local acceptance

- **Changed:** Added tools rules/tree/budgets as Section 5 and moved checklist to Section 6; added 2 layout/size guards plus temporary negative/exact-boundary verification, separated generic Sheets transport from Manual E2E fixture hooks, updated tool README and [acceptance evidence](../../reports/AGRI-145/tools_structure_verification.md) with all Python/JSON line measurements and before/after tables.
- **Verified:** Fresh `compileall`, `unittest discover -v` **131/131**, original dry-run stdout equality, strict AST + `python -S` validator with forbidden-import guard (**56** runner results), all **47** Python/JSON measurements, `git diff --check`, new-file whitespace and `git status -sb` pass; reverse-order suite **131/131**, no fail/error/skip. **40** Python / **7** JSON files; max runtime **438**, test **436**, helper **382**, shared Sheets engine **212**, CLI **68**, JSON **854** lines. All 121 original methods retained; original state bytes preserved. Guard fixtures reject 201/451/551/451/351 lines and accept exact budgets; automated/manual overlap **0**.
- **Remaining:** No local refactor work. Recorded baseline exception: real state remains **47 unchanged / 10 add / 0 deprecated**, while isolated pre-split-registry state gives **57 unchanged / 0 add/update/deprecated**. GitHub CI, Docker/full application suites and live Sheets were not rerun; no staging, commits or pushes.

### [2026-11-28 22:41 +07:00] Rà soát sâu F1–F4 và chạy mới API/Testcontainers

- **Changed:** Sửa fallback DisplayName khi TRX có metadata thiếu (F1), invalidate locale cache theo field mask/exception (F3), siết observer Manual/Report sheetId 0 và nested properties (F4); giữ F2 sau đối chiếu source; tạo nhánh mới từ main và cập nhật link/report theo package mới.
- **Verified:** Full workflow **139/139**; **3 lượt API độc lập × 294/294**, 0 skipped, runner tạo **13/13** bản ghi Passed; fresh TRX khớp **12/12** selector và cardinality 3/1/1/1/2/1/2/1/1/3/1/1. Readonly Sheets baseline: snapshot **47**, pending **0**, API **4** trên **2** tab, Manual **10**, gid **145100**, Report row **16**, formula errors **0** trong vùng đã đọc; fixture **28 GET/lượt**. [Bằng chứng chi tiết](../../reports/AGRI-145/api_expansion_review.md#deep-finding-recheck).
- **Remaining:** Commit/PR CI cho thay đổi đã kiểm chứng, review độc lập, merge/publish CI main và đọc lại Sheets; chưa có Sheet write.

### [2026-11-28 22:49 +07:00] Nghiệm thu local Linux/Windows và giữ commit theo yêu cầu

- **Changed:** Chặn catalogue rỗng (file/thư mục) và bắt lỗi I/O tại validator; thêm regression + subprocess `-S` guard toàn bộ registry; cập nhật report/plan trạng thái local-only sau khi người dùng chọn “Giữ commit ở local”. Không sửa file review độc lập phát sinh từ công việc khác.
- **Verified:** Windows **141/141** (**7.819s**) và Linux/Python 3.12 **141/141** (**0.998s**), 0 fail/error/skip; Linux dry-run **57** ca, 0 deprecated, stdlib/credential-ignore pass; Windows stdout nguyên baseline **47 unchanged / 10 add / 0 deprecated**. **44** Python / **7** JSON, max **438/854** dòng. Ba lượt API mới **294/294** mỗi lượt, artifact runner **13/13**; commit `e5d492b` đã qua Gitleaks/commitlint, remote branch chưa tồn tại. [Bằng chứng](../../reports/AGRI-145/api_expansion_review.md#local-acceptance).
- **Remaining:** GitHub CI, review/merge và publish/readback Sheets theo Plan §6 vẫn chưa làm do quyết định local-only; không push/PR/dispatch/Sheet write, không thay bằng local sync để vượt quy trình.

### [2026-11-28 23:03 +07:00] Xử lý nốt P2/P3 cấu trúc và guard JSON

- **Changed:** Tách sync của run-all lên CLI; runners trả bool và không import Sheets; cập nhật caller/tests để giữ sync sau chạy và exit 1 khi fail. Dọn sys.path thừa; thêm guard JSON 1000 dòng và negative/exact-boundary proof; cập nhật quy tắc, README và [review](../../reports/AGRI-145/tools_structure_review.md#p2-p3-resolution), ghi rõ compatibility/release hold.
- **Verified:** Compile exit 0; Windows **146/146** (**8.663s**), Linux/Python 3.12 **146/146** (**1.101s**), 0 fail/error/skip; subprocess runners cấm Sheets import pass, CLI success/fail × sheets flag và aggregation đủ nhóm/case pass; guard JSON 1000 pass/1001 fail, vô hiệu hóa guard khiến test âm fail. Đủ **141** method cũ; 57 case và stdout giữ nguyên **47 unchanged / 10 add / 0 deprecated**, overlap **0**; **45** Python/**7** JSON, max **438/854** dòng, CLI **71**. Registry stdlib guard gồm loader/results/state pass; source Linux khớp **52** Python/JSON files.
- **Remaining:** Không còn hạng mục P2/P3 code cần sửa trong review này; compatibility deprecation giữ nguyên. Bản sửa mới chỉ ở working tree local, không stage/commit/push/Sheet write; CI GitHub/review/merge/publish vẫn giữ lại theo lựa chọn người dùng.

### [2026-11-28 23:12 +07:00] Đóng checklist F1–F3 và nghiệm thu lại đúng vị trí test

- **Changed:** Ghi rõ OSError/JSONDecodeError/ValueError tại CLI; đưa nguyên test catalogue lỗi và stdlib về `tests/test_registry_loader.py`, thêm test loader không có JSON và literal `import tcworkflow.registry.state` trong subprocess `-S`. Xác nhận F2 sync ở CLI, F3 dọn sys.path và guard JSON đã đúng; cập nhật [đóng F1–F3](../../reports/AGRI-145/tools_structure_review.md#f1-f3-closure).
- **Verified:** Fresh `compileall` exit **0**; discovery nguyên lệnh `-v` **147/147** (**7.188s**), 0 fail/error/skip, giữ đủ **146** method cũ; dry-run khớp toàn bộ baseline **57** ca (**47 unchanged / 10 add / 0 deprecated**); `python -S` loader/results/state pass; `git diff --check` exit **0**. **44** Python/**7** JSON, max **438/854** dòng; registry suite **188**. Owning file DEPRECATED_CASE_NOTICE, byte state local và HEAD giữ nguyên.
- **Remaining:** Không còn hạng mục F1–F3 code/test trong checklist; chỉ working tree local, không ghi Sheets, không stage/commit/push. CI/review/merge/publish vẫn giữ lại theo quyết định người dùng, không thuộc nghiệm thu lượt này.

### [2026-11-28 23:50 +07:00] Chặn catalogue sai cấu trúc và nghiệm thu lại trước commit

- **Changed:** Loader kiểm object gốc/cases list/entry object/ID chuỗi không rỗng, bổ sung file và vị trí case vào lỗi; dùng chung duplicate check, thêm hai regression và cập nhật README/[report](../../reports/AGRI-145/tools_structure_review.md#catalogue-shape-validation). Không đổi testcase hay metadata đã chốt.
- **Verified:** Red trước sửa **52 failures/1 error**; sau sửa registry **12/12**, full Windows **149/149** (**15.227s**), Linux/Python 3.12 **149/149** (**2.816s**), 0 fail/error/skip. Compile/stdlib pass; Linux khớp hash **51** Python/JSON files; Windows dry-run khớp baseline **57** ca (**47 unchanged/10 add/0 deprecated**); đủ **147** test cũ, budgets và diff check pass. Chi tiết/raw logs tại report.
- **Remaining:** Các điểm bảo trì (hàm Sheets dài, globals, state nhiều trách nhiệm) được ghi rõ; không có lỗi đang tái hiện còn mở trong phạm vi sửa này. Chưa stage/commit/push/Sheet write; CI/review/merge/publish giữ lại theo quyết định local-only.

### [2026-11-29 00:00 +07:00] Nghiệm thu và chuẩn bị commit local theo yêu cầu

- **Changed:** Chuẩn bị commit `fix(testcase): AGRI-145 close workflow review gaps` cho các finding cấu trúc/validation, regression và docs liên quan; cập nhật status và [bằng chứng trước commit](../../reports/AGRI-145/tools_structure_review.md#local-commit-verification). Người dùng chỉ yêu cầu commit local.
- **Verified:** Fresh Windows **149/149** (**15.213s**), 0 fail/error/skip; compile và dry-run pass, stdout nguyên baseline **57** ca (**47 unchanged/10 add/0 deprecated**); hash **51** Python/JSON files khớp bản Linux **149/149** ngày 28/11. Không rerun backend hay trình bày kết quả Linux trước đó như lượt mới.
- **Remaining:** Giữ bật hooks khi commit; push/PR/CI/review/merge/publish chưa được yêu cầu, không ghi Sheets. Nợ bảo trì đã được ghi rõ trong report, không đổi source trong bước chuẩn bị commit.

### [2026-11-29 00:17 +07:00] Push remote và mở PR #83 theo yêu cầu

- **Changed:** Push ba commit local, mở [PR #83](https://github.com/KayPham05/AgriAI/pull/83) từ nhánh hiện tại vào main với nội dung preview đã cập nhật CI; bổ sung liên kết PR và trạng thái trong [report](../../reports/AGRI-145/README.md). Follow-up commit chỉ cập nhật hai tài liệu này.
- **Verified:** Remote SHA khớp `35a5e55`; [run push 46168748043](https://github.com/KayPham05/AgriAI/actions/runs/46168748043): **6 jobs success**, `sheets-sync` skipped. Gitleaks quét **3** commit không có secret; local **149/149** trước đó giữ nguyên phạm vi, không rerun hay coi CI của SHA cũ là CI của head tài liệu mới.
- **Remaining:** Chờ PR CI cho head cuối và reviewer domain; không tự approve, merge hoặc publish/readback Sheets. Các quyết định local-only ở mục lịch sử đã được thay bằng yêu cầu push/tạo PR hiện tại, không cấp phép release.

### [2026-11-30 10:54 +07:00] Rà soát kế hoạch nghiệm thu API P0/P1

- **Changed** — Chốt [ma trận 30 ca và điều kiện nghiệm thu](../../plans/AGRI-145-api-contract-acceptance-plan.md), xử lý trùng ID, mapping route và bằng chứng TRX.
- **Verified** — Đối chiếu tĩnh 30 ID mới, 29 method hiện có và 1 method cần viết. PR #83 đã merge và [job publish](https://github.com/KayPham05/AgriAI/actions/runs/46239301686/job/141273087782) thành công.
- **Remaining** — Đọc lại baseline, triển khai, chạy suite và nghiệm thu CI/Sheets cho đợt 30 ca.

### [2026-11-30 17:10 +07:00] Nghiệm thu local 30 ca contract API

- **Changed** — Hoàn tất 30 ID mới, assertion/manifest backend, TRX theo run ID và fixture Sheets hai lượt cho cả hai baseline. [Ma trận nghiệm thu](../../reports/AGRI-145/api_contract_acceptance.md).
- **Verified** — 296/296 API xUnit, 57/57 biến thể của 30 ca mới, 154/154 workflow, 9/9 Vitest, 40/40 Playwright, 2/2 live adapter và 89/89 artifact Passed. Snapshot trước publish có 14 API active, không có xung đột ở 14 ô thiết kế sẽ cập nhật.
- **Remaining** — Chờ người dùng review working tree và cho phép commit/push. PR CI, domain review, merge và publish/readback Sheets cho đợt này chưa chạy.

### [2026-11-30 17:40 +07:00] Kiểm chứng trước commit và bàn giao preview PR

- **Changed** — Chốt commit cho thay đổi contract API và workflow đã nghiệm thu, theo yêu cầu commit/push.
- **Verified** — Fresh **296/296** API xUnit, **57/57** biến thể của 30 ID mới và **154/154** workflow, 0 fail/skip. [Run ID và TRX](../../reports/AGRI-145/api_contract_acceptance.md#kiểm-chứng-trước-commit).
- **Remaining** — Người dùng mở PR vào `main`. Chờ CI, domain review, merge và publish/readback 44 ca API.

### [2026-12-01 00:29 +07:00] Bỏ lượt push trùng trên nhánh làm việc

- **Changed** — Giới hạn trigger `push` của Testcase workflow ở `main` và cập nhật kiểm tra cấu hình để phát hiện nếu `push` bị mở lại cho mọi nhánh.
- **Verified** — Kiểm tra cấu hình từ chối YAML cũ và chấp nhận YAML mới. `actionlint`, **154/154** unittest và dry-run **87** ca pass. [Bằng chứng và các lượt Actions trước thay đổi](../../reports/AGRI-145/README.md#2026-12-01-0029-0700-giới-hạn-push-của-testcase-workflow-ở-main).
- **Remaining** — Đối chiếu lượt PR trên head mới sau push. Publish và readback Sheets chờ lần chạy trên `main` sau merge.

### [2026-12-01 00:55 +07:00] Thêm testcase gate và kiểm thử tái sử dụng TRX

- **Changed** — Thêm `testcase-gate`, giới hạn publish ở `main`, hủy lượt cũ trong cùng PR và tái sử dụng TRX CI có nguồn gốc khớp checkout. Giữ API runner khi thiếu artifact.
- **Verified** — `actionlint`, **160/160** unittest, **20/20** tình huống gate, **72/72** tổ hợp ghi Sheets và dry-run **87** ca đạt. TRX từ CI lịch sử qua fixture local tạo **43/43** kết quả API với bytes nguyên vẹn và cùng bộ fixture đạt **89/89** ID qua validator. [Báo cáo](../../reports/AGRI-145/README.md#2026-12-01-0055-0700-bổ-sung-gate-giới-hạn-ghi-sheets-và-dùng-lại-trx).
- **Remaining** — Cài đặt GitHub cần quyền admin. Chờ kiểm chứng Actions của revision mới, review domain và đọc lại Sheets sau merge.

### [2026-12-01 01:00 +07:00] Chặn ref trùng SHA ngoài main

- **Changed** — Kiểm tra `GITHUB_REF` khớp chính xác `refs/heads/main` trước khi gọi Git và nạp khóa Sheets.
- **Verified** — **5/5** test publish và **161/161** unittest toàn bộ đạt. Các trường hợp `MAIN`, nhánh khác, tag và ref rỗng đều bị chặn kể cả khi dùng fixture trùng SHA. [Báo cáo](../../reports/AGRI-145/README.md#2026-12-01-0100-0700-kiểm-tra-chính-xác-ref-trước-khi-nạp-khóa-sheets).
- **Remaining** — Chờ quyền quản trị GitHub và xác nhận Actions của revision sau push.

### [2026-12-01 08:49 +07:00] Kiểm chứng trước commit và push bản tăng cường workflow

- **Changed** — Sửa kiểm tra report Playwright khi Windows trả cùng timestamp. Người dùng đã lưu các cài đặt GitHub.
- **Verified** — Đọc lại via GitHub API xác nhận hai required checks và environment chỉ cho `main`. Fresh **161/161** unittest, **100/100** lần test regression, `actionlint`, `compileall`, dry-run **87** ca và `git diff --check` đạt. [Báo cáo](../../reports/AGRI-145/README.md#2026-12-01-0849-0700-xác-nhận-cấu-hình-github-và-ổn-định-kiểm-tra-report-playwright).
- **Remaining** — Kiểm chứng Actions trên commit mới, domain review, merge và lượt publish/readback Sheets.

### [2026-12-01 08:56 +07:00] Đưa bước upload TRX lên trước integration

- **Changed** — Đưa test và upload TRX API lên trước PostgreSQL/adapter integration sau khi xác nhận race giữa hai workflow trên PR #90.
- **Verified** — Lượt trước tìm TRX sớm hơn upload **21 giây** và API dự phòng qua. Fresh **162/162** unittest sau sửa, `actionlint` và `git diff --check` đạt. [Chi tiết](../../reports/AGRI-145/README.md#2026-12-01-0856-0700-tải-trx-lên-trước-nhóm-integration).
- **Remaining** — Kiểm chứng reuse và hai gate trên commit follow-up. Domain review và publish/readback Sheets chờ sau merge.

### [2026-12-01 10:29 +07:00] Xử lý các điểm nhỏ sau review PR #90

- **Changed** — Cho phép thư mục TRX tồn tại sẵn, thêm guard chuẩn bị tab API và ghi nhận follow-up backend để sửa mã HTTP của `API-RESET-03` rồi siết assertion.
- **Verified** — Fresh **163/163** unittest, nguồn CI của TRX import lỗi giữ trên **2/2** bản ghi, dry-run **87** ca. `d319302` qua hai gate và dùng lại TRX. [Chi tiết](../../reports/AGRI-145/README.md#2026-12-01-1029-0700-xử-lý-các-điểm-nhỏ-sau-review-pr-90).
- **Remaining** — Chờ review và merge. Xác nhận `sheets-sync` trên SHA đã merge vào `main` và đọc lại **44** dòng API active trên **15** tab trước khi chốt báo cáo.

### [2026-12-01 10:32 +07:00] Kiểm chứng lại trước khi push thay đổi sau review

- **Changed** — Fast-forward local tới head PR `d319302` và rà soát phạm vi commit sau review.
- **Verified** — Fresh **163/163** unittest, **9/9** Git hook test, `compileall` và dry-run **87** ca đạt. [Bằng chứng](../../reports/AGRI-145/README.md#2026-12-01-1032-0700-kiểm-chứng-lại-trước-khi-push-thay-đổi-sau-review).
- **Remaining** — Xác nhận hai gate trên commit mới. Sau merge, kiểm tra lượt Sheets sync và readback **44** dòng API active trên **15** tab.

### [2026-12-01 11:07 +07:00] Khôi phục publish và nghiệm thu API trên main

- **Changed** — Khôi phục thuộc tính ẩn của tab nội bộ chứa snapshot sau khi attempt 1 dừng lúc đọc metadata. So sánh các ô trước/sau và chạy lại riêng job `sheets-sync`.
- **Verified** — `059e7fb`, run `46571929315` attempt **2** pass. Readback **44/44** API Passed trên **15** tab, dashboard khớp, **42** ca .NET đối chiếu TRX gốc và **2** ca live đối chiếu artifact. Snapshot **87** ca, **0** pending. [Chi tiết](../../reports/AGRI-145/README.md#2026-12-01-1107-0700-khôi-phục-publish-và-nghiệm-thu-api-trên-main).
- **Remaining** — Follow-up backend `API-RESET-03` đã ghi nhận. Nghiệm thu Sheets hoàn tất.

### [2026-12-01 17:32 +07:00] Rà kế hoạch mở rộng API đợt follow-up

- **Changed** — Sửa kế hoạch 30 ID mới, làm rõ assertion, fixture Sheets, nguồn bằng chứng TRX và cách publish khi `main` đã tiến thêm.
- **Verified** — Workflow unittest **163/163**. Tập ID, phân bố 19 tab, ánh xạ theory và liên kết của kế hoạch khớp các kiểm tra tĩnh. [Chi tiết](../../reports/AGRI-145/README.md#2026-12-01-1732-0700-rà-kế-hoạch-mở-rộng-api-đợt-follow-up).
- **Remaining** — Triển khai 30 ID mới, chạy API suite, fixture 44→74 và nghiệm thu trên `main`.

### [2026-12-01 17:34 +07:00] Thêm điểm dừng review trước commit

- **Changed** — Giữ thay đổi trong working tree sau khi hoàn tất code và kiểm thử local để người dùng review.
- **Verified** — Thứ tự các bước và tham chiếu TRX khớp bản cập nhật. [Chi tiết](../../reports/AGRI-145/README.md#2026-12-01-1734-0700-thêm-điểm-dừng-review-trước-commit).
- **Remaining** — Triển khai, kiểm thử local và bàn giao review trước commit.

### [2026-12-01 18:12 +07:00] Cập nhật kế hoạch mở rộng sau đợt tách

- **Changed** — Chuyển kế hoạch mở rộng sang baseline 52 ID và cập nhật bốn dòng testcase tách riêng.
- **Verified** — Ma trận 34 ID mới, mốc 86 ID trên 19 tab và điểm dừng review đã qua kiểm tra tĩnh. [Chi tiết](../../reports/AGRI-145/README.md#2026-12-01-1812-0700-cập-nhật-kế-hoạch-mở-rộng-sau-đợt-tách).
- **Remaining** — Nghiệm thu đợt tách 44→52, sau đó triển khai đợt mở rộng.

### [2026-12-01 18:17 +07:00] Lưu kế hoạch tách testcase cho goal triển khai

- **Changed** — Tạo file kế hoạch riêng cho đợt tách, kèm lệnh `/goal` dừng trước commit.
- **Verified** — Kiểm tra tĩnh ma trận tám ID mới và mốc bàn giao 52 ID. [Chi tiết](../../reports/AGRI-145/README.md#2026-12-01-1817-0700-lưu-kế-hoạch-tách-testcase-cho-goal-triển-khai).
- **Remaining** — Triển khai đợt tách, kiểm thử local và bàn giao review.

### [2026-12-01 18:19 +07:00] Tách lệnh goal khỏi tài liệu kế hoạch

- **Changed** — Xóa lệnh `/goal` khỏi file kế hoạch tách testcase.
- **Verified** — Kiểm tra điểm dừng trước commit và điều kiện chuyển đợt tại baseline 52 ID. [Chi tiết](../../reports/AGRI-145/README.md#2026-12-01-1819-0700-tách-lệnh-goal-khỏi-tài-liệu-kế-hoạch).
- **Remaining** — Thực hiện hai đợt tuần tự theo kế hoạch.

### [2026-12-01 18:34 +07:00] Kiểm thử local đợt tách 44→52 ID API

- **Changed** — Tách bảy nhóm xUnit thành 15 selector và cập nhật registry, nhóm chạy, manifest cùng fixture Sheets.
- **Verified** — **296/296** xUnit, **51/51** bản ghi API local, **166/166** workflow unittest và `compileall` đạt. Dry-run thêm **8**, di chuyển **0**, ngừng dùng **0**. Hai lượt fixture đạt **52 ID/15 tab**, snapshot **95 ID, 0 pending**, Manual overlap **0**. [Bằng chứng](../../reports/AGRI-145/README.md#2026-12-01-1834-0700-kiểm-thử-local-đợt-tách-4452-id-api).
- **Remaining** — Chờ review trước commit, hai gate, **97** bản ghi CI, publish trên `main` và readback **52/52 Passed**.

### [2026-12-01 18:53 +07:00] Kiểm chứng lại đợt tách sau review

- **Changed** — Sửa bốn finding về mapping, công thức dashboard, nội dung ô và baseline lịch sử của fixture API.
- **Verified** — Fresh **166/166** workflow unittest, **9/9** Git hook test, `compileall` và dry-run đạt. Các phép thử lỗi trong bộ nhớ cho kết quả mong đợi. [Bằng chứng](../../reports/AGRI-145/README.md#2026-12-01-1853-0700-kiểm-chứng-lại-đợt-tách-sau-review).
- **Remaining** — Hai gate, **97** bản ghi CI, publish trên `main` và readback **52/52 Passed**.

### [2026-12-01 19:02 +07:00] Kiểm tra commit đã push trước khi mở PR

- **Changed** — Chuẩn bị PR đợt tách dựa trên commit `1dfdb59` đã push.
- **Verified** — **166/166** workflow unittest, `compileall`, `git diff --check` và dry-run **95 ID** đạt. [Bằng chứng](../../reports/AGRI-145/README.md#2026-12-01-1902-0700-kiểm-tra-commit-đã-push-trước-khi-mở-pr).
- **Remaining** — Review PR, xác nhận hai gate và kiểm tra publish/readback.

### [2026-12-01 22:52 +07:00] Nghiệm thu Sheets đợt tách và chốt baseline 52 ID

- **Changed** — Chốt SHA merge/publish `529e61f` của PR #91 làm baseline cho nhánh đợt mở rộng.
- **Verified** — Hai gate và **97/97** bản ghi PR/main đạt. Publish attempt **1**, Sheet **52/52 Passed** trên 15 tab, snapshot **95 ID, 0 pending**. [Bằng chứng](../../reports/AGRI-145/README.md#2026-12-01-2252-0700-nghiệm-thu-sheets-đợt-tách-và-chốt-baseline-52-id).
- **Remaining** — Triển khai đợt mở rộng và chờ review trước commit.

### [2026-12-01 23:09 +07:00] Hoàn tất kiểm thử local đợt mở rộng 52→86 ID

- **Changed** — Thêm 34 ID API, cập nhật selector, manifest, nhóm chạy và fixture 52→86 trên 19 tab.
- **Verified** — **318/318** xUnit, **85/85** bản ghi local, **6/6** trong mỗi lượt kiểm ổn định bổ sung, **168/168** workflow unittest và `compileall` đạt. Dry-run **34 thêm, 0 di chuyển, 0 ngừng dùng**. Fixture **86 Passed**, snapshot **129 ID, 0 pending**, overlap **0**, **22 GET/lượt**. [Bằng chứng](../../reports/AGRI-145/README.md#2026-12-01-2309-0700-hoàn-tất-kiểm-thử-local-đợt-mở-rộng-5286-id).
- **Remaining** — Chờ review trước commit, hai gate, **131** bản ghi CI, publish trên `main` và readback **86/86 Passed**.

### [2026-12-01 23:24 +07:00] Xác minh bản sửa sau review đợt mở rộng

- **Changed** — Gia cố fixture 52→86 và các assertion API. Đồng bộ route cấp mã đổi mật khẩu giữa registry và manifest.
- **Verified** — Chạy lại **318/318** xUnit, đối chiếu **85/85** bản ghi local, **168/168** workflow unittest và **9/9** Git hook test. Dry-run và kiểm workbook giả đạt, fixture bắt được lỗi công thức, bỏ snapshot và thiếu artifact. [Bằng chứng](../../reports/AGRI-145/README.md#2026-12-01-2324-0700-xác-minh-bản-sửa-sau-review-đợt-mở-rộng).
- **Remaining** — Nghiệm thu **131/131** bản ghi CI, hai gate trên cùng SHA, publish trên `main` và readback **86/86 Passed**.

### [2026-12-01 23:36 +07:00] Chuẩn bị PR cho đợt mở rộng API

- **Changed** — Chuẩn bị PR từ commit đã push `a584468` vào `main`.
- **Verified** — SHA remote khớp local, merge base `529e61f`, `git diff --check` đạt. [Bằng chứng kiểm trước push](../../reports/AGRI-145/README.md#2026-12-01-2336-0700-chuẩn-bị-pr-cho-đợt-mở-rộng-api).
- **Remaining** — Review backend, hai gate, **131/131** bản ghi CI, publish và readback **86/86 Passed**.

### [2026-12-02 07:29 +07:00] Củng cố bằng chứng contract sau review PR #92

- **Changed** — Siết bằng chứng commit journal và kiểm mã HTTP của ca GetMe sau đăng ký.
- **Verified** — **318/318** xUnit, **85/85** bản ghi API, **168/168** workflow unittest và **9/9** Git hook đạt. Ba ca mục tiêu bắt được đúng hai sai lệch mô phỏng. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Chờ hai gate, phê duyệt backend, publish và readback sau merge.

### [2026-12-02 10:25 +07:00] Sửa guard Bước 1 sau review

- **Changed** — Sửa validation cấu hình tab dành riêng, đường dẫn Vitest, ca âm Vitest và allowlist theo đường dẫn Git đầy đủ.
- **Verified** — **174/174** workflow unittest, `compileall`, `git diff --check` và dry-run state sạch với **129 ID giữ nguyên**. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Bước 2, GitHub Actions và nghiệm thu Sheets live.

### [2026-12-02 10:40 +07:00] Gom API shard và dọn fixture Bước 2

- **Changed** — Gom 34 ca vào bốn shard chuẩn, gỡ bốn file legacy và cập nhật rule. Giữ kiểm tra publish bằng fixture 6 ca registry và thay các số đếm theo đợt bằng kiểm tra cấu trúc.
- **Verified** — Đối chiếu 129 ID với `b9d9d51` khớp từng trường, dry-run state sạch **0 thêm, 0 di chuyển, 0 ngừng dùng**, **169/169** unittest đạt. Workbook mới đổi 8 vị trí tab và thứ tự dòng trong 5 tab. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Xác minh CI và Sheets theo quy trình publish trên `main`.

### [2026-12-02 10:53 +07:00] Lập kế hoạch ghi nhận bug trong kiểm thử

- **Changed** — Đề xuất nơi theo dõi bug, liên kết PR/Jira và lưu kết quả trước sửa cùng lần retest. [Kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md).
- **Verified** — Đối chiếu các bước giữ artifact và điều kiện publish trong workflow hiện tại.
- **Remaining** — Chốt kế hoạch rồi triển khai bug log và rà bằng chứng lịch sử.

### [2026-12-02 13:03 +07:00] Kiểm chứng phạm vi commit workflow v4

- **Changed** — Chuẩn bị commit Bước 2 cùng các guard Bước 1 và bằng chứng liên quan.
- **Verified** — **169/169** workflow unittest và `compileall` đạt trên bản sao code đã stage. Registry khớp đủ 129 ca và dry-run state sạch có **0 thêm, 0 di chuyển, 0 ngừng dùng**. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Xác minh CI và nghiệm thu Sheets sau publish trên `main`.

### [2026-12-02 13:07 +07:00] Chốt kế hoạch ghi nhận bug cho một lượt triển khai

- **Changed** — Chốt phạm vi tài liệu, hai hồ sơ lịch sử có nguồn và checklist nghiệm thu. [Kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md).
- **Verified** — **11/11** link nội bộ, **2/2** test đích và **4/4** đầu vào validator cục bộ đạt. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Tạo nhật ký và áp dụng quy trình theo kế hoạch.

### [2026-12-02 15:46 +07:00] Đổi nơi ghi bug sang từng tab Google Sheets

- **Changed** — Cập nhật phạm vi và nghiệm thu cho Bug Log theo từng tab. [Kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md).
- **Verified** — Kiểm 11/11 đích link nội bộ và đối chiếu luồng đọc, ghi, sao chép tab với vùng đề xuất. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Triển khai guard sao chép tab, xác nhận vùng trên workbook đích và ghi hồ sơ mẫu.

### [2026-12-02 15:49 +07:00] Bổ sung danh sách bug trên các tab tổng quan

- **Changed** — Bổ sung ba tab tổng quan, link về nơi ghi bug và tiêu chí kiểm công thức sau khi sync. [Kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md).
- **Verified** — Khớp 3/3 tên tab tổng quan và 12/12 đích link nội bộ. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Triển khai và đọc lại trên workbook thử, sau đó nghiệm thu vùng tổng quan trên workbook đích.

### [2026-12-02 16:00 +07:00] Ngừng đồng bộ Viewpoint

- **Changed** — Gỡ ca Viewpoint, đích Sheets và logic đồng bộ tương ứng. Cập nhật rule và các hướng dẫn đang dùng.
- **Verified** — **160/160** Python unittest và `compileall` pass. Dry-run chính xác theo SHA `83ef92f` giữ **128** ca và đánh dấu `VP-API-01` ngừng dùng. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Chạy CI và xác nhận snapshot trên API sau publish. Workbook Viewpoint cũ giữ làm lịch sử.

### [2026-12-02 17:12 +07:00] Bổ sung các tình huống triage vào kế hoạch ghi nhận bug

- **Changed** — Cập nhật quy trình cho lỗi chưa có tab, nguồn PR, hồ sơ bug chung và mốc publish trên dashboard.
- **Verified** — **14/14** liên kết nội bộ và **4/4** tiêu chí nghiệm thu có trong plan. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Triển khai theo plan và nghiệm thu trên workbook thử trước khi ghi Sheets thật.

### [2026-12-02 17:25 +07:00] Bổ sung Severity, Priority và kết luận triage

- **Changed** — Cập nhật các trường triage, cách tính bug và yêu cầu lưu bằng chứng retest trong plan.
- **Verified** — **2/2** điểm có tiêu chí nghiệm thu, **14/14** liên kết nội bộ hợp lệ. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Triển khai và nghiệm thu trên workbook thử trước khi ghi Sheets thật.

### [2026-12-02 17:33 +07:00] Chốt đích và điều kiện thực thi plan ghi bug

- **Changed** — Chốt cặp đích trên `main`, tình huống publish dở, retry và quy tắc theo dõi bug liên workbook.
- **Verified** — Xác nhận job publish `91616bc` thành công, **3/3** quyết định có ca nghiệm thu và **17/17** liên kết nội bộ hợp lệ. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Triển khai trên workbook thử trước khi bật trên đích thật đã xác minh.

### [2026-12-02 19:24 +07:00] Nghiệm thu bug reporting trên hai workbook thử

- **Changed** — Thêm guard xóa giá trị Bug Log trong batch sao chép tab. Đặt và chốt mốc publish theo readback hai workbook và snapshot. Bổ sung tổng quan bug, trạng thái riêng cho hồ sơ chưa xác minh và link tới hồ sơ gốc trên hai workbook thử.
- **Verified** — 163/163 unittest, compileall, diff check, dry-run 128 testcase và readback 7 ca mô phỏng trên hai Google Sheets thử. Kiểm sao chép, chèn dòng, trạng thái và link. Readback lệch giữ mốc cũ và dấu chưa xác nhận, lần chạy lại khôi phục đúng kết quả với pending rỗng.
- **Remaining** — Diễn tập GitHub Actions fail → sửa → retest trên Draft PR thử sau khi có quyền commit, push và mở PR. Ghi workbook thật chờ các điều kiện rollout.
- [Công thức và bằng chứng nghiệm thu](../../reports/AGRI-145/bug_reporting_acceptance.md)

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

### [2026-12-07 20:43 +07:00] Hiệu đính đặc tả bug reporting

- **Changed** — Sửa kết luận về publish CI/Jira, mô tả đúng readback và UTC; bổ sung nhận diện PR sửa bug, sự kiện chạy check, ghi Run History khi gate fail/thiếu artifact và chống trùng. [Đặc tả](../../reports/AGRI-145/bug_reporting_spec.md).
- **Verified** — Đối chiếu source workflow/publication và các kết luận liên quan; kiểm whitespace đạt, liên kết mới hợp lệ; phát hiện 3 đường dẫn cũ không còn đích (4 liên kết) trong README, giữ nguyên ngoài phạm vi hiệu đính. Các kết quả test ở mục 2.2 là bằng chứng từ phiên review trước lần hiệu đính này, không phải chạy lại sau sửa.
- **Remaining** — Chưa triển khai code/CI hoặc ghi Sheets; chưa xác minh Jira, tái hiện live HTTP hay kiểm lại toàn bộ CI lịch sử.

### [2026-12-07 21:15 +07:00] Lập kế hoạch triển khai bug reporting

- **Changed** — Viết lại [kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md) theo S1–S7: 12 bước B0–B11 theo thứ tự phụ thuộc, ánh xạ 9 tiêu chí nghiệm thu và 22 điểm cần quyết định. Link tới kế hoạch cũ trong `TESTING.md` và trong đặc tả giờ trỏ về bản tại `6bda94a`.
- **Verified** — Đối chiếu source trên `feb8e78` được 12 phát hiện, gồm: thứ tự commit của PR #95, `reserved_tabs` trên `main`, vùng ghi dòng của sync, metadata của artifact và hai giới hạn có thể gây lỗi 429. Đã kiểm link nội bộ và anchor của các file đã sửa. Không chạy test hay CI vì lượt này chỉ sửa tài liệu.
- **Remaining** — Chờ trả lời các điểm chặn; D1–D4 phải có trước B1 và B2. Chưa triển khai code, chưa thao tác Jira, Sheets, PR hay Git.

### [2026-12-07 21:27 +07:00] Review kế hoạch bug reporting và chốt D2

- **Changed** — Sửa [kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md) theo 6 finding của Codex: validator ghi tóm tắt JSON cho `Run History`, writer `append` với `raw=True`, bỏ vòng chặn D6, cập nhật tài liệu trước mỗi PR, cite test ảnh private sẵn có, D1 không chặn. Ghi D2 (PR gom registry merge trước) thành quyết định 8 trong [đặc tả](../../reports/AGRI-145/bug_reporting_spec.md).
- **Verified** — Đối chiếu từng finding với source (`client.py:129`, `validate_results.py`, `PrivateHistoryImage.test.tsx`). Codex review lần hai (chỉ đọc) báo không còn vấn đề chặn. 49 link và anchor hợp lệ, `git diff --check` đạt. Không chạy test vì chỉ sửa tài liệu.
- **Remaining** — Bắt đầu B1 (PR gom registry) khi người dùng cho phép thao tác Git. Các điểm D3–D22 trả lời trước bước tương ứng.

### [2026-12-07 22:20 +07:00] Đưa gom registry lên `main` mới (B1)

- **Changed** — Áp `83ef92f` lên `main` `0dfcff1` trên nhánh mới, giải conflict `AGENTS.md`; không kèm guard `AA:AS` (D3).
- **Verified** — `compileall`, workflow unittest **169/169**, `ApiManifestMappingTests` **5/5**, `git diff --check`; dry-run state cô lập với baseline `0dfcff1` **129 unchanged, 0 thêm/di chuyển/ngừng dùng**; Codex review không chặn. Unrun: `dotnet test` đầy đủ, Vitest, Playwright, CI. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Commit, push, mở PR khi được phép; CI và phê duyệt.

### [2026-12-08 02:20 +07:00] Dựng lại PR #95 trên `main` sau B1 (B2)

- **Changed** — Từ `607b2e7`: cherry-pick `216605a` và `6bda94a`, không đưa code của `fc948ac`; giữ nghiệm thu đã gác (D17); ghép log cũ của #95 với mục B1 theo thời gian (ngoại lệ hợp nhất lịch sử). [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — `compileall`, workflow unittest **160/160**; dry-run cô lập baseline `607b2e7` **128 unchanged, 0 add/move**, chỉ `VP-API-01` deprecated; registry 110 giữ nguyên, 18 chỉ mất `viewpoint`; không còn code publication/guard; `git diff --check`, 0 link gãy mới. Unrun: `dotnet test`, Vitest, Playwright, CI.
- **Remaining** — Force-push và sửa mô tả #95 chờ cho phép riêng; kiểm CI trên head mới.

### [2026-12-08 04:11 +07:00] Khôi phục mục log B2 trong báo cáo sau merge `main`

- **Changed** — Force-push B2 (`6bda94a...8096cfa`, lease `6bda94a`) lúc 02:49, đổi tiêu đề #95 lúc 03:35 và sửa mô tả. Khanh merge `main` `a984648` (B7) trên GitHub thành `fa15fa4`, làm mất mục 02:20 (B2) của [báo cáo AGRI-145](../../reports/AGRI-145/README.md); chèn lại nguyên văn, ghi rõ ngoại lệ khôi phục. `0948ada` local bị thay thế, không push.
- **Verified** — CI `47904895157`, Testcase `47904895135` đạt trên `8096cfa`; Bug fix PR `47914712086`, CI `47914712122`, Testcase `47914712225` đạt trên `fa15fa4`. Ruleset đã yêu cầu `bug-fix-pr`; #94 không còn label `bug`. `git diff --check`, 0 link gãy mới. Unrun: unittest local (chỉ đổi docs).
- **Remaining** — CI trên head mới, 1 approval cho #95; B4–B6.

### [2026-12-08 04:36 +07:00] Bảo vệ tab `Bug List` và `Run History` (B4, S7)

- **Changed** — `reserved_tabs` thêm `Bug List`, `Run History` ([naming-rules.json](../../../tools/testcase-workflow/config/naming-rules.json)); test reserved tab chạy cho ba tab trên ba nguồn; test mới xác nhận sync không gửi lệnh ghi giá trị hay cấu trúc vào hai tab đã có dữ liệu (fake chưa theo dõi `values.append`); rule §3, §4. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — RED/GREEN và mutation `repeatCell`; `compileall`, unittest **161/161**, `.github/scripts` **43/43**; dry-run cô lập 128 unchanged (baseline `300f96f`, `607b2e7`); `git diff --check`. CI đạt trên head trước khi push B4 `300f96f` (`47921757837`, `47921757698`, `47921757708`). Unrun: `dotnet test`, Vitest, Playwright.
- **Remaining** — CI trên head mới, 1 approval cho #95; B5, B6 (fake `values.append` ở B6).

### [2026-12-08 05:06 +07:00] Sửa test Kestrel chập chờn (CI `f06c16b`)

- **Changed** — `KestrelFactory` chờ `ApplicationStarted` của từng host vì `DeferredHostBuilder` (.NET 9) dùng chung tín hiệu khởi động giữa hai lần `Build()`; thử dọn `testHost` khi khởi động lỗi, vẫn báo lỗi gốc. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — CI `47926468847` `backend-tests` 330/331 (chỉ `Kestrel_Timeout_CancelsInferenceAndReleasesConcurrencyPermit`), Testcase `47926468830` fail theo (`API-PRED-09`), Bug fix PR `47926468759` đạt. Repro ngoài repo: không chờ 0/3, có chờ 3/3; `dotnet build` ApiTests 0 warning; `git diff --check` sạch; Codex review vòng cuối không còn finding. Unrun: `dotnet test` local (Docker không chạy).
- **Remaining** — CI trên head mới, 1 approval cho #95; B5, B6.

### [2026-12-08 10:15 +07:00] Writer `Run History` (B6, S4)

- **Changed** — `workflow.py run-history` và workflow `testcase-run-history.yml` (`workflow_run`, code nhánh mặc định, `testcase-sheets`, chỉ quyền đọc). Workflow tải zip giới hạn, không giải nén; tải lỗi thì dừng trước khi ghi. Mỗi workbook nhận một dòng RAW cho mỗi `(Run ID, Attempt)`, chỉ tính kết quả cùng attempt. Missing IDs là ID `expected` của summary chưa có kết quả cùng attempt; Failed IDs gồm `Failed`/`Blocked` và ID `expected` khác `Passed`. Ô chữ được che dữ liệu nhạy cảm, `Notes` ≤ 400 ký tự. `validate_results.py --summary-out` (ghi summary theo kiểu best effort); `redact_sensitive()` thêm JWT và mật khẩu. Ghi Sheets chỉ khi `AGRIVISION_WRITE_RUN_HISTORY=true`. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — `compileall`, unittest **187/187**, `.github/scripts` **43/43**; dry-run cô lập 128 unchanged (baseline `8512cdd`, `607b2e7`); dry-run writer trên artifact run `47931182583` cho API 87, Screen 44; mô phỏng bước tải; mutation; `git diff --check`; Codex review 8 vòng, vòng cuối không còn finding. Unrun: `actionlint`, `workflow_run` thật (sau merge), ghi Sheets thật, `dotnet test`, Vitest, Playwright.
- **Remaining** — CI trên head mới. Sau merge: tạo tab `Run History` với header và bật biến repo. B5, sửa mô tả #95.

### [2026-12-08 10:43 +07:00] Cột `Bug ID` và tab `Bug List` (B5, S3)

- **Changed** — `Bug ID` nhập tay ở `N` (API) và `L` (Screen), header dòng 13. `TESTING.md` §13.1 mô tả luồng Jira → `Bug List` → PR `bug` → retest. `Bug List` có 11 cột `A:K`, `COUNTIFS` ở dòng 2–3. Tài liệu đã cập nhật ở README của tool và hướng dẫn vận hành. Thêm hai test giữ `Bug ID`. Chốt D8–D11. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — `compileall`, unittest **187/187** (một lần lỗi chập chờn ở test khóa tiến trình có sẵn, chạy lại đạt), `.github/scripts` **43/43**; dry-run cô lập 128 unchanged; mutation; CI `58c6bf4` đạt (`47978628856`, `47978629011`, `47978629008`); dry-run writer trên run `47978629011` cho 131 ID kỳ vọng, API 87, Screen 44, không thiếu ID; Codex review 3 vòng. Unrun: B8, ghi Sheets thật, `dotnet test`, Vitest, Playwright.
- **Remaining** — CI trên head mới, sửa mô tả #95, Codex review toàn PR, 1 approval; B8 cần cho phép riêng.

### [2026-12-08 12:37 +07:00] Sửa sau Codex review toàn PR #95

- **Changed** — Gate và publish chỉ tải `testcase-*-results`. Summary có `exact_ids`. Writer chỉ tải artifact từ lúc attempt bắt đầu, lấy 5 cái cũ nhất mỗi tên; câu "5 artifact mới nhất" trong mục B6 không còn đúng. Redact quét tuyến tính, che thêm khóa có dấu ngoặc và YAML block, chạy hai lần vẫn ra cùng kết quả. B8 bước 4 theo D18: lượt đầu chỉ in, đối chiếu xong mới bật ghi; thứ tự này thay cho mục Remaining của B6. Sửa đặc tả S2, README gốc, hướng dẫn vận hành và các mục cũ của báo cáo. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — `compileall`, unittest **191/191**, `.github/scripts` **43/43**, dry-run cô lập không đổi (128 ca), `git diff --check`, 0 link gãy mới, fuzz JWT và fuzz chạy hai lần không lệch. Codex review toàn PR 11 vòng, vòng 11 không còn finding. Unrun: jq local, actionlint, CI trên head mới, `workflow_run` thật, ghi Sheets thật.
- **Remaining** — CI trên head mới, sửa mô tả #95, 1 approval; B8 cần cho phép riêng.

### [2026-12-08 12:44 +07:00] CI đạt trên head `e7a6887`

- **Changed** — Chỉ tài liệu: tick hai ô CI trong mô tả #95, làm mới dòng trạng thái. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — CI `47995937646` đạt 7/7 job, Testcase `47995937697` đạt 7 job (`sheets-sync` skipped), cùng attempt 1 trên `e7a6887`. Unrun: jq local, actionlint, `workflow_run` thật, ghi Sheets thật, `dotnet test`, Vitest và Playwright local (dựa vào CI).
- **Remaining** — 1 approval cho #95; B8 cần cho phép riêng. Yêu cầu chạy CI Ubuntu trong mục Còn lại (run `43570450037`) đã cũ: hai run trên thay cho yêu cầu đó ở head `e7a6887`.

### [2026-12-08 13:21 +07:00] Sửa sau Codex review: Run History khi chạy lại một phần

- **Changed** — Writer tính kết quả của job mà lượt chạy lại một phần giữ từ attempt cũ (gate cũng tính), dựa trên danh sách job và artifact từ API; chỉ tính artifact tạo trong khoảng chạy của job đó. Workflow sắp artifact theo thời gian tạo. Summary có workbook lạ bị bỏ qua; ID thiếu không rõ workbook hiện ở cả hai dòng. Thêm `Owner`. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — RED rồi GREEN; `compileall`, unittest **193/193**, `.github/scripts` **43/43**, dry-run cô lập giống từng byte, 7/7 mutation; mô phỏng bước tải trên 3 run thật và 5 ca offline; Codex 2 vòng, vòng 2 NO NEW FINDINGS. Unrun: actionlint, `workflow_run` thật, writer trên artifact thật, ghi Sheets thật, CI trên bản sửa.
- **Remaining** — CI trên head mới; 1 approval cho #95; B8 cần cho phép riêng.

### [2026-12-08 13:30 +07:00] CI đạt trên head `ffc58c0`

- **Changed** — Chỉ tài liệu: mô tả #95 bổ sung bản sửa `6525d0c`, commit tài liệu `ffc58c0` và kết quả CI trên `ffc58c0`; làm mới dòng trạng thái. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — CI `48001802202` đạt 7/7 job, Testcase `48001802057` đạt 7 job (`sheets-sync` skipped), Bug fix PR `48001802148` đạt, cùng attempt 1 trên `ffc58c0`. Unrun: actionlint, `workflow_run` thật, chạy bản sửa writer trên artifact thật của một lượt chạy lại một phần, kiểm tra link ở lượt này, ghi Sheets thật, `dotnet test`, Vitest và Playwright local (dựa vào CI).
- **Remaining** — 1 approval cho #95; B8 cần cho phép riêng.

### [2026-12-08 17:45 +07:00] Sửa 2 finding review của #95

- **Changed** — `run_history.py` và `testcase-run-history.yml` chỉ xử lý lượt `success`/`failure`/`timed_out` (bỏ qua `action_required` và lượt chưa chạy xong); `results.py` tính kết quả attempt sớm hơn cùng run trong summary như gate và loại attempt không hợp lệ. Tài liệu liên quan đã cập nhật. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — RED rồi GREEN; `compileall` exit 0, unittest **193/193**, dry-run 128 ca `unchanged`, `git diff --check` sạch; mô phỏng lượt chạy lại một phần không còn note `validation` sai; Codex 2 vòng, vòng 2 NO NEW FINDINGS. Unrun: actionlint, `workflow_run` thật, ghi Sheets thật, CI trên bản sửa.
- **Remaining** — CI trên head mới; 1 approval cho #95; B8 cần cho phép riêng.

### [2026-12-08 21:40 +07:00] CI đạt trên head `2c856ea`

- **Changed** — Chỉ tài liệu: ghi kết quả CI trên `2c856ea`, làm mới dòng trạng thái. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — CI `48042817229` đạt 7/7 job, Testcase `48042817253` đạt 7 job (`sheets-sync` skipped), Bug fix PR `48042817295` đạt, cùng attempt 1 trên `2c856ea`; merge chỉ còn chờ `REVIEW_REQUIRED`. Unrun: actionlint, `workflow_run` thật, ghi Sheets thật.
- **Remaining** — 1 approval cho #95 (chưa request reviewer); B8 cần cho phép riêng.

### [2026-12-09 15:01 +07:00] B3 xong; B8 tạo `Bug ID`, `Bug List`, `Run History` (chưa hoàn tất)

- **Changed** — Chỉ tài liệu. B3: Jira bug mẫu AGRI-205 (Bug, Severity Major, Priority Medium, leader đã duyệt); workflow Bug có 5 trạng thái `To Do`, `Blocked`, `In Progress`, `Review / Test` (mở), `Done` (đóng). B8 trên `main` `aab6c7d`, người dùng cho phép ghi: header `Bug ID`, tab `Bug List` và `Run History` trên workbook API (ghi 2026-12-08/09) và Screen (ghi 2026-12-09 14:40). Không ghi lên `Report`/`Report bug`. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — Đọc lại chỉ GET 14:40–14:41: API 26/26, Screen 16/16 vùng giá trị và công thức; ô đếm bằng 0; merge 20/20 và 10/10; định dạng 23.826 và 25.167 ô, kích thước hàng/cột 2.043 và 2.033 khớp. Script B8 test 28/28. Bằng chứng ngoài repo tại `E:\AgriAI-evidence\AGRI-145\` (máy local của owner), SHA-256 khớp bản gốc. Unrun: D18, kiểm sau `sheets-sync`, dòng `Run History` thật.
- **Remaining** — D18 trên lượt Testcase workflow kế tiếp; verify sau `sheets-sync` trên `main`; bật `AGRIVISION_WRITE_RUN_HISTORY` khi được cho phép; xác nhận dòng `Run History` thật; B10 với AGRI-205.

### [2026-12-09 15:57 +07:00] B8 hoàn tất: dòng `Run History` thật trên hai workbook

- **Changed** — Chỉ tài liệu. PR #106 đã merge (`8b43edf`). Người dùng bật `AGRIVISION_WRITE_RUN_HISTORY=true` lúc 15:29; writer ghi dòng `Run History` thật đầu tiên trên hai workbook. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Verified** — D18 khớp hai lần khi biến ghi còn tắt: PR (Testcase `48257984122` → run history `48258672637`) và push `main` (Testcase `48259255023` → run history `48259945658`), mỗi lượt 2 dòng khớp run_id, attempt, conclusion, SHA. Sau `sheets-sync` của `48259255023`: sau sync, hàng 1 `Bug List` đổi 21 → 44/51 px, mọi giá trị, công thức và `Bug ID` khớp; nguyên nhân chưa xác định, không do code sync (người dùng chấp nhận, mốc mới 44/51 px). Lượt ghi thật Testcase `48263920418` (`workflow_dispatch`, attempt 1, success, `8b43edf`) → run history `48264958898`: GET 15:53 thấy mỗi workbook 1 dòng khớp (87/0/0 và 44/0/0), không dòng mô phỏng, `Bug List` 0 dòng bug, `Bug ID` và công thức không đổi. Bằng chứng tại `E:\AgriAI-evidence\AGRI-145\` trên máy owner.
- **Remaining** — Dòng `Run History` ghi bằng `INSERT_ROWS` mang định dạng header (chỉ hiển thị), cần sửa riêng; B9, B10 (AGRI-205), B11.

### [2026-12-10 11:00 +07:00] B9 khảo sát xong; B10 hoàn tất với AGRI-206

- **Changed** — Chỉ tài liệu. **B10 hoàn tất với AGRI-206** (không phải AGRI-205): [PR #108](https://github.com/KayPham05/AgriAI/pull/108) (`d59d68c`, 2026-12-09T16:43Z) sửa lỗi `429` của `/history`; [PR #109](https://github.com/KayPham05/AgriAI/pull/109) (`e3aad20`, 2026-12-10T02:17Z) ghi tài liệu. Retest trên `main`: [CI 48352632390](https://github.com/KayPham05/AgriAI/actions/runs/48352632390) và [Testcase workflow 48352632451](https://github.com/KayPham05/AgriAI/actions/runs/48352632451), cùng SHA `d59d68c`, đều `success`. Jira AGRI-206 `Done`; `Bug List` Screen `A6:K6` ghi 2026-12-10 08:59 +07:00; workbook API 0 dòng bug. **B9** chỉ làm bước 1 (khảo sát, chỉ đọc); đã bỏ bước 2–5. Bảng kết quả và lý do không ghi bù ở [README](../../reports/AGRI-145/README.md), mục "B9 — bảng kết quả".
- **Cải chính** — Các mục trước ghi "B10 (AGRI-205)" là nhầm: AGRI-205 là Jira bug mẫu của B3, bug của B10 là AGRI-206. Câu "`Bug List` chờ duyệt ghi" trong tài liệu của PR #109 (`docs/reports/AGRI-206/README.md`, `docs/task-logs/AGRI-206/AGRI-206-history-image-429.md`) **đã lỗi thời** vì dòng này đã ghi lúc 08:59. Các mục cũ giữ nguyên, không sửa.
- **Verified** — Lượt đọc mới bằng `gh pr/run view` và `git log/show/merge-base/ls-tree` ngày 2026-12-10 (không chạy test, Docker, Sheets, Jira): `d7627b0` và `0dbc876` không lọt `main`; #65 có lỗi trên `main` `e3aad20`; nhánh `AGRI-199-initial-mobile-app` không phải tổ tiên của `origin/main`; run `46402387422` `success`; run `48352632390` và `48352632451` `success` ở `d59d68c`. Không đọc lại Google Sheets. Khảo sát chi tiết lưu ngoài repo tại `E:\AgriAI-evidence\AGRI-145\B9\survey.md` trên máy owner.
- **Remaining** — Quyết định cho #65 (ghi bù hoặc chờ merge; chưa có Jira). Điều chỉnh [đặc tả](../../reports/AGRI-145/bug_reporting_spec.md) §2.5 (hai điểm `d7627b0`, TRX sai theo git; dữ kiện về `b0f10da` không khớp git). D7. Chạy lại checklist B11 đầy đủ (tiêu chí 1–9) với lệnh và kết quả mới. Sửa định dạng dòng `Run History` (`INSERT_ROWS`). Bug bản in lệch (`.report-dialog`) cần Jira riêng.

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
- **Remaining** — Đã xử lý trong cùng ngày: #86, #87, #89 chuyển sang "Không ghi bù" (base `AGRI-199-initial-mobile-app` chưa vào `main`); #65 ghi bù thành AGRI-209 (Jira To Do, `Bug List` Screen `A7:K7`, ghi 2026-12-10 12:36 +07:00, chưa tái hiện trên trình duyệt thật); D7 không phải bug (dòng Failed duy nhất là run `48276809209` của PR #108, đúng thực tế); AGRI-207 ([PR #111](https://github.com/KayPham05/AgriAI/pull/111)) và AGRI-208 ([PR #112](https://github.com/KayPham05/AgriAI/pull/112)) đã merge, Jira Done. Còn: ca Screen cho AGRI-209 trong PR sửa lỗi, retest AGRI-208 trên `Run History`.

## Còn lại

- GitHub run `43570450037` pass toàn bộ jobs trước đó; cần chạy CI Ubuntu sau khi push/PR cho vòng sửa `AGRI-145` cuối; viewpoint chưa có runner tự động.
- Vấn đề `/history` chạm rate limit `429` khi tải nhiều thumbnail (`PrivateImage.tsx` eager `useEffect` fetch + `StorageTrafficLimits.cs` `PermitLimit=8`) đã ghi nhận thành follow-up Jira ngoài phạm vi `AGRI-145`.
