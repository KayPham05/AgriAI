# AGRI-145 — Review triển khai mở rộng 10 API testcase lên Sheets

- **Ngày review:** 2026-11-28, 13:56 +07:00
- **Phạm vi đối chiếu:** Diff working tree trên nhánh `AGRI-145-testcase-design-demo` (base `3a3d7c5`, đã merge vào `main` ở `8def669`) so với [Kế hoạch bổ sung API testcase lên Sheets](../../plans/AGRI-145-api-testcase-sheets-plan.md).
- **Giới hạn lượt review:** Đọc mã nguồn, cấu hình, bộ test và đối chiếu kết quả kiểm tra cục bộ đã chạy trước đó; không sửa code, không ghi Google Sheets, không commit/push và không chạy lại `AgriVision.ApiTests` trên Docker (Docker Desktop daemon chưa bật).
- **Cập nhật xử lý (2026-11-28 22:49 +07:00):** F1–F4 đã được rà soát sâu/sửa bổ sung; **141/141** workflow tests pass trên Windows/Python 3.15 và Linux/Python 3.12; **3 lượt API độc lập × 294/294**, runner **13/13** bản ghi Passed. Commit `e5d492b` giữ local theo yêu cầu người dùng; không push/PR/CI GitHub/merge/publish Sheets.

---

## 1. Đối chiếu mức độ đáp ứng so với Plan

| Hạng mục trong Plan | Hiện trạng triển khai | Đánh giá |
|---|---|---|
| §3 · 10 ca API ưu tiên (`AUTH-01/02`, `ADMIN-01/02`, `PRED-03/04`, `GUEST-SAVE-01/02`, `HIST-01/02`) | Đã khai báo đủ tại [cases.json](../../../tools/testcase-workflow/config/cases.json) và [test-groups.json](../../../tools/testcase-workflow/config/test-groups.json); tổng **57 ID** (`14` API trên `7` tab, `42` Screen, `1` Viewpoint), `groups.api.case_ids` = **12 ID `.NET`**, 2 live adapters tách riêng. | Đạt |
| §4.2 · Chuẩn hóa selector `.NET` sang `FullyQualifiedName=` | Cả 12 ca `.NET` (10 mới + `API-PRED-01/02`) dùng `FullyQualifiedName=AgriVision.ApiTests.Controllers.<Class>.<Method>`. Có 2 điểm siết thêm ở parser và guard (F1, F2). | Đạt (F1/F2 **Resolved**) |
| §4.3 · `min_trx_matches` và thứ tự `Failed > Blocked > Passed` | Đã triển khai tại [registry_state.py](../../../tools/testcase-workflow/registry_state.py#L103-L106) và [runner_reports.py](../../../tools/testcase-workflow/runner_reports.py#L144-L242); ngưỡng `API-PRED-01=3`, `AUTH-01=2`, `ADMIN-01=2`, `GUEST-SAVE-02=3`; fixture TRX `API-PRED-01` đã nâng lên 3 dòng. | Đạt |
| §4.4 · Validator & đối chiếu group API | Giữ `--expected-cases` (`56` ca có runner + `3` `RUN-*` = `59` bản ghi); đã thêm assert `set(groups.api.case_ids) == 12` ID `.NET` tại [test_workflow.py](../../../tools/testcase-workflow/test_workflow.py#L202-L216). | Đạt |
| §4.5 · Giảm Google Sheets `GET` bằng cache metadata & buffer `A:Z` | Cache `sheet_metadata`/`spreadsheet_locale` tại [sheets_client.py](../../../tools/testcase-workflow/sheets_client.py#L115-L273) và `validate_detail_schema(..., rows=...)` tại [sheets_rows.py](../../../tools/testcase-workflow/sheets_rows.py#L325-L356) / [sheets_sync.py](../../../tools/testcase-workflow/sheets_sync.py#L211-L219). Fixture 57 ca xác nhận **1 metadata GET/spreadsheet**, `0` header GET dư, tổng `<= 34 GET/lượt`. Còn 2 điểm tối ưu/bảo vệ cache (F3). | Đạt (F3 **Resolved**) |
| §4.6 · `summary_name` & schema bắt buộc | Đã chốt `Login`, `GetMe`, `AdminAuthorization`, `GuestSave`, `PredictionHistory`, `CreatePrediction`, `GetHealth` và đủ trường bắt buộc của `test_cases_json_schema_guards`. | Đạt |
| §2 & §5 · Bảo toàn `Manual E2E`, ca thứ 11, dòng nháp và biên 100/101 | Đã có fixture kiểm tra bảo toàn `Manual E2E`, `53 = 42 Auto + 11 Manual`, dòng nháp và sync idempotent 2 lần; còn 3 chi tiết phủ chưa đủ sâu ở F4. | Đạt (F4 **Resolved**) |

---

## 2. Danh sách phát hiện (Findings)

| Mã | Mức độ | Trạng thái | Vị trí (tại lúc review) | Mô tả vấn đề (bối cảnh gốc) | Hướng khắc phục |
|---|---|---|---|---|---|
| **F1** | **P2** | **Resolved** (2026-11-28) | [runner_reports.py](../../../tools/testcase-workflow/runner_reports.py#L133-L137) | Nhánh `FullyQualifiedName=` viết `return full_method_name == target or test_name == target`. Trong TRX xUnit, `testName` là `DisplayName` còn `full_method_name` đã lấy từ `<TestMethod>` (và fallback sang `test_name` khi thiếu `<TestDefinitions>`). Giữ `or test_name == target` có thể khớp nhầm nếu test khác class/namespace đặt `DisplayName` trùng `target`. | Đổi nhánh `FullyQualifiedName=` thành chỉ so `full_method_name == target`; thêm test hồi quy cho trường hợp `DisplayName` trùng `target` nhưng `<TestMethod>` khác class. |
| **F2** | **P2** | **Resolved** (2026-11-28) | [test_workflow.py](../../../tools/testcase-workflow/test_workflow.py#L27-L58) | `_validate_dotnet_selector_in_source` tìm `\bclass <Class>\b` và `\b<Method>\s*\(` độc lập trên toàn file `.cs`. File có nhiều class hoặc helper `private` (ví dụ `PredictionsControllerTests.cs` có `FailingDeletionStorage` và `LoginAsync`) vẫn lọt qua nếu selector trỏ nhầm class phụ hoặc helper. | Chỉ chấp nhận `public ... class <ClassName>`, trích phạm vi thân `{ ... }` của class đó và kiểm khai báo method `public` có `[Fact]`/`[Theory]` bên trong thân class. |
| **F3** | **P2** | **Resolved** (2026-11-28) | [sheets_client.py](../../../tools/testcase-workflow/sheets_client.py#L279-L287) · [sheets_sync.py](../../../tools/testcase-workflow/sheets_sync.py#L222-L232) | (1) `batch_requests` chưa invalidate `_metadata_cache` khi nhận lệnh cấu trúc trực tiếp như `deleteSheet` / `updateSheetProperties`. (2) `sheets_sync.py:223` vẫn gọi `_resolve_formula_separator` cho `viewpoint` dù `sheets.json` không có `detail_header` hay `detail_formula_metrics`, tốn thừa 1 `GET` `properties.locale`. | Invalidate `_metadata_cache[spreadsheet_id]` trong `batch_requests` khi gặp `deleteSheet`/`updateSheetProperties`; chỉ gọi `_resolve_formula_separator` khi tab cần dựng công thức/header (giảm thêm 1 `GET`). |
| **F4** | **P3** | **Resolved** (2026-11-28) | [test_sheets_sync.py](../../../tools/testcase-workflow/test_sheets_sync.py#L745-L982) | Ba chi tiết trong §2.3 và §5 chưa được kiểm chặt trong fixture: (1) chưa kiểm báo lệch khi ca Manual hoạt động bị đổi cột `J` khác `Manual`; (2) test fixture còn đọc cứng `Report[15]`/`Report[16]` thay vì tra động theo tên tab/`gid` và nhãn `Total`; (3) chưa mô phỏng thêm dòng `101` trên bản sao để xác nhận thiếu công thức mặc định/validation nếu không mở rộng chủ đích, và ca thứ 11 đang gán trực tiếp `"Not run"/"Manual"` thay vì để công thức dòng 25 tự đánh giá. | Bổ sung kiểm tra lệch `execution != Manual` (không auto-enroll), tra động dòng `Manual E2E` và `Total` trên `Report`, và kiểm biên dòng 100/101 + đánh giá công thức mặc định dòng 25 trên bản sao. |

### Lưu ý cấu trúc module, CI & Git

- **Kích thước file test (Resolved — 2026-11-28):** Tại thời điểm review, [tests/test_sheets_sync.py](../../../tools/testcase-workflow/tests/test_sheets_sync.py) tăng từ `569` lên **`988` dòng** (vượt mặt bằng ~520 dòng của các file test khác trong `tools/testcase-workflow/`). Đã tách fixture mở rộng API + bảo toàn Manual E2E sang file riêng [tests/test_api_expansion_sync.py](../../../tools/testcase-workflow/tests/test_api_expansion_sync.py) (**`800` dòng**, tự động discovery bởi `test_*.py`), đưa `test_sheets_sync.py` về **`577` dòng** (`< 600`).
- **Cờ dư trong CI YAML (đã sửa):** Đã lược bỏ 4 cờ `--expected-id` lẻ (`API-PRED-01/02`, `WEB-PRED-01/02`) khỏi [testcase-workflow.yml](../../../.github/workflows/testcase-workflow.yml#L222-L228); giữ `--expected-cases tools/testcase-workflow/config/cases.json` cùng `RUN-api`/`RUN-screen`/`RUN-playwright` và 2 live adapter `API-HEALTH-01`/`API-PRED-GUEST-01` (vẫn kiểm đủ **59 bản ghi**).
- **Nhánh Git (còn mở):** Working tree hiện vẫn ở trên nhánh cũ `AGRI-145-testcase-design-demo` (đã merge ở PR #64). Cần tách nhánh mới từ `origin/main` trước khi commit và mở PR mới.

---

## 3. Trạng thái kiểm chứng (tại thời điểm review 13:56 +07:00)

| Kiểm tra | Trạng thái | Kết quả / Ghi chú |
|---|---|---|
| `python -m compileall -q tools/testcase-workflow` | **Pass** (lượt 2026-11-27 17:02) | 0 lỗi cú pháp |
| `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -q` | **Pass** (lượt 2026-11-27 17:02) | **114/114 tests** (`3.650s`) |
| `workflow.py sync --dry-run` | **Pass** (lượt 2026-11-27 17:03) | **57** ca (`10` `add`, `0` `deprecated`) |
| Đối chiếu `parse_trx_case_results` với TRX cache `.cache/agri145-final/api-verified/api-results.trx` | **Pass (cache)** | Khớp **12/12** ID `.NET`, `trx_matches` = `3/1/1/1/2/1/2/1/1/3/1/1` (không thay thế fresh run) |
| `git check-ignore -v angelic-tracer-477405-b6-4e7d814654bf.json` & `git diff --check` | **Pass** | Không lộ secret, không lỗi whitespace |
| Fresh `workflow.py run api` (`AgriVision.ApiTests` + Docker/Testcontainers) | **Blocked cục bộ** | Docker Desktop daemon chưa bật (`npipe:////./pipe/dockerDesktopLinuxEngine`, xác nhận lại ngày 2026-11-28 13:53) |
| GitHub Actions CI & publish live Google Sheets | **Unrun** | Chờ xử lý finding (nếu chọn sửa), tách nhánh từ `main`, mở PR và merge |

---

## 4. Khuyến nghị bước tiếp theo (tại thời điểm review 13:56 +07:00)

1. Xử lý 4 finding **F1–F4** và tách fixture mới sang `tools/testcase-workflow/test_api_expansion_sync.py`.
2. Chạy lại `compileall`, full `unittest discover` và (nếu bật Docker Desktop) chạy fresh `workflow.py run api` để có TRX mới nhất.
3. Tách nhánh mới từ `origin/main` theo quy ước `AGRI-145-...`, commit sạch và mở PR để CI chạy đầy đủ `backend-tests` + `test-result-summary` (**59** bản ghi) trước khi merge và publish qua `sheets-sync`.

---

## 5. Khắc phục finding & Kiểm chứng kết hợp [2026-11-28 14:25 +07:00]

### 5.1. Chi tiết khắc phục F1–F4 và tách file test

- **F1 (Resolved):**
  - [tcworkflow/runners/reports.py](../../../tools/testcase-workflow/tcworkflow/runners/reports.py): Siết nhánh `FullyQualifiedName=` trong `_match_dotnet_selector()` chỉ so `full_method_name == target` (loại bỏ `or test_name == target`); TRX tối giản không có `<TestDefinitions>` vẫn fallback qua `method_by_id.get(test_id, test_name)`.
  - [tests/test_runner_reports.py](../../../tools/testcase-workflow/tests/test_runner_reports.py): Bổ sung `test_trx_exact_fqn_rejects_spoofed_display_name_and_allows_minimal_trx_fallback` xác nhận `testName` (`DisplayName`) giả mạo trùng FQN nhưng `<TestMethod>` thuộc class/namespace khác trả `Blocked` (`trx_matches=0`), trong khi TRX tối giản không có `<TestDefinitions>` khớp đúng `testName == target` (`Passed`, `trx_matches=1`) và từ chối tên gần giống/thiếu.
- **F2 (Resolved):**
  - [tests/](../../../tools/testcase-workflow/tests/): Siết `_validate_dotnet_selector_in_source()` với loại bỏ comment/chuỗi C# (`_strip_csharp_comments_and_strings`), trích phạm vi namespace (file-scoped và block-scoped), trích thân `{ ... }` cân bằng của `public [sealed|partial] class <ClassName>` (hỗ trợ nhiều khai báo `partial` và primary constructor), và quét thành viên trực tiếp (`_iter_class_members`) yêu cầu khai báo method `public` có `[Fact]`/`[Theory]` bên trong đúng thân class đó (hỗ trợ cả cú pháp `=` và `~`, kiểm qua đủ 12 ca `.NET` thật trong `config/cases.json`).
  - [tests/](../../../tools/testcase-workflow/tests/): Mở rộng `test_dotnet_selector_guard_detects_bad_namespace_class_and_method` phủ các trường hợp loại trừ: class khác cùng file (nested `private sealed class FailingDeletionStorage`, sibling `public class OtherControllerTests`, sibling `private sealed class PrivateTopLevelHelper`), helper `private` trong đúng class (`LoginAsync`, `[Fact] private`), method `public` không phải test (không có `[Fact]`/`[Theory]`, kể cả nằm ngay sau `[Fact]` hoặc chỉ có `[Trait]`), và kiểm tra phủ định trực tiếp trên `PredictionsControllerTests.cs`.
- **F3 (Resolved):**
  - [tcworkflow/sheets/client.py](../../../tools/testcase-workflow/tcworkflow/sheets/client.py): Thêm `SheetsClient._METADATA_MUTATING_REQUESTS` (`addSheet`, `deleteSheet`, `duplicateSheet`, `updateSheetProperties`, `appendDimension`, `insertDimension`, `deleteDimension`). Giữ nguyên chữ ký công khai `batch_requests(spreadsheet_id, requests)` và `pop` `_metadata_cache[spreadsheet_id]` trong `finally:` khi có lệnh thay đổi cấu trúc (cả lúc thành công lẫn khi lỗi). Cập nhật `ensure_sheet()` và `save_sync_snapshot()` chụp `cached_metadata` trước `batch_requests(...)`, khôi phục/cập nhật `_metadata_cache` tại chỗ khi thành công (gồm tăng `rowCount` với `appendDimension`) và invalidate khi exception hoặc `ensure_sheet` trả thiếu properties — giữ đúng `1` `sheet_metadata` GET mỗi spreadsheet.
  - [tcworkflow/sheets/sync.py](../../../tools/testcase-workflow/tcworkflow/sheets/sync.py): Bảo vệ `_resolve_formula_separator(...)` và `build_detail_summary_updates(...)` bằng `bool(sheet.get("detail_formula_metrics"))` / `sheet.get("detail_header")` (fallback `";"` nếu chỉ có `detail_header`), loại bỏ hoàn toàn `GET` `properties.locale` dư trên `viewpoint`.
  - [tests/test_sheets_client.py](../../../tools/testcase-workflow/tests/test_sheets_client.py): Bổ sung 3 test hồi quy (`test_direct_structural_batch_requests_invalidate_metadata_cache`, `test_non_structural_batch_requests_keep_metadata_cache_warm`, `test_save_sync_snapshot_growth_and_ensure_sheet_keep_single_metadata_get`).
- **F4 & tách file test (Resolved):**
  - Tách fixture mở rộng API + bảo toàn `Manual E2E` từ [tests/test_sheets_sync.py](../../../tools/testcase-workflow/tests/test_sheets_sync.py) (`988` → **`577` dòng**, `< 600`) sang [tests/test_api_expansion_sync.py](../../../tools/testcase-workflow/tests/test_api_expansion_sync.py) (**`800` dòng**, tự động discovery bởi `test_*.py`) với `ApiExpansionHarness` dùng chung và guard zero-mutation trên `Manual E2E` cùng dòng `Report` tương ứng (`values:batchUpdate`, `:clear`, `updateCells`, `insertDimension`, `batchUpdate` theo `sheetId`).
  - **F4a (`test_manual_execution_drift_is_reported_and_never_enrolled_into_automation` / `detect_manual_execution_drift`):** Kiểm `execution == "Manual"` trên dòng active (không trống ID & Sub Category từ dòng 15), xác nhận đổi cột `J` sang `"Auto"` (`E2E-DIAG-04`) và `"N/A"` (`E2E-ADM-05`) báo đúng drift, loại trừ dòng nháp chưa active, và không bao giờ đưa ID lệch vào `cases.json`, `registry_state.load_cases()`, `test-groups.json`, artifact tự động (`59`), snapshot (`57`) hay `state.json`.
  - **F4b (`test_report_preserves_manual_e2e_at_shifted_row_without_hardcoded_indices` / `find_report_row_by_tab` / `find_report_total_row`):** Loại bỏ toàn bộ chỉ số cứng `Report[15]`/`Report[16]`; tra động dòng `Manual E2E` (kèm kiểm tra `#gid=145100`) và `Total`; xác nhận khi chèn thêm dòng ngoài registry đẩy `Manual E2E` xuống dòng `17` và `Total` xuống dòng `18` thì `Manual E2E` vẫn nguyên vẹn, còn `Total` (`=SUM(D6:D17)`..`N17`, `=E18/D18`) và dòng `%` `19` (`=IFERROR(I18/D18;0)`..`N18`) cập nhật chính xác.
  - **F4c (`test_manual_11th_case_default_formulas_draft_row_and_row_100_101_boundary`):** Chỉ nhập cột `A–H` & `L` cho `E2E-MAN-11` ở dòng `25`, tự đánh giá công thức mặc định `I25`/`J25` (`"Not run"`, `"Manual"`), xác nhận `Screen = 53 (42 Auto + 11 Manual)` chỉ đếm một lần; dòng nháp `E2E-MAN-DRAFT` (chỉ có cột `A`, trống cột `C`) kích hoạt `I26`/`J26` nhưng không tính vào `C11=11` (`manual=12`) và không bị sync ghi đè; dòng `100` có đủ công thức mặc định + 4 rule validation (`D/I/J/L`), trong khi dòng `101` thêm mới chưa có công thức mặc định ở `I101`/`J101` và chưa có validation (hiện thành drift `actual=""`) cho đến khi mở rộng chủ đích.

### 5.2. Kết quả kiểm chứng kết hợp sau khi xử lý

| Kiểm tra | Trạng thái | Kết quả / Ghi chú |
|---|---|---|
| `python -m compileall -q tools/testcase-workflow` | **Pass** | Exit `0` |
| `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v -b` | **Pass** | **121/121 tests OK** (`2.056s`, exit `0`) |
| `python tools/testcase-workflow/workflow.py sync --dry-run` | **Pass** | `dry_run=True`, **57** ca (**10** `add`, **47** `unchanged`, **0** `deprecated`) |
| Đo số `GET` fixture 57 ca (`run1` & `run2` giống hệt nhau) | **Pass** | **28 GET/lượt** (`<= 34`, `< 60/phút`): `api` `11` (`1` metadata, `1` locale, `0` cf, `9` values); `viewpoint` `3` (`1` metadata, **`0` locale**, `0` cf, `2` values); `screen` `14` (`1` metadata, `1` locale, `1` cf, `11` values); **`0`** header GET dư |
| Đối chiếu `parse_trx_case_results` trên TRX cache `.cache/agri145-final/api-verified/api-results.trx` (`294/294` passed) | **Pass (cache)** | **12/12** ID `.NET` Passed, `trx_matches` = **`3/1/1/1/2/1/2/1/1/3/1/1`** (chỉ xác minh parser trên TRX cũ, không thay thế fresh run) |
| Kiểm soát kích thước file test | **Pass** | `test_sheets_sync.py` = **`577`** dòng (`< 600`), `test_api_expansion_sync.py` = **`800`** dòng |
| `git diff --check` & `git check-ignore -v angelic-tracer-477405-b6-4e7d814654bf.json` | **Pass** | Exit `0`; key bị bỏ qua tại `.gitignore:147` |
| Fresh `workflow.py run api` (`AgriVision.ApiTests` trên Docker/Testcontainers) | **Blocked cục bộ** | Docker Desktop daemon chưa bật; TRX cache không thay thế cho một lượt chạy mới |
| GitHub Actions CI & publish live Google Sheets | **Unrun** | Chưa commit/push, chưa chạy CI PR và chưa ghi live Sheets |

### 5.3. Rủi ro còn lại & bước tiếp theo trước commit/PR

- **Fresh API run (Blocked cục bộ):** Chạy mới `workflow.py run api` / `AgriVision.ApiTests` khi bật Docker Desktop cục bộ hoặc trong job `backend-tests` của CI PR.
- **Nhánh Git & PR (chưa thực hiện):** Working tree hiện vẫn đang ở trên nhánh đã merge `AGRI-145-testcase-design-demo` (PR #64). Cần tách nhánh mới từ `origin/main` theo quy ước `AGRI-145-...` trước khi commit, mở PR, để CI kiểm đủ `backend-tests` + `test-result-summary` (**59** bản ghi), review và merge vào `main` rồi publish qua `sheets-sync`.
- **Ghi chú nhỏ không chặn merge:** `SheetsClient.batch_requests` hiện chưa invalidate `_locale_cache` khi nhận `updateSpreadsheetProperties` (luồng sync không sử dụng request này).

<a id="deep-finding-recheck"></a>

## 6. Rà soát sâu và nghiệm thu API mới [2026-11-28 22:41 +07:00]

Các đường dẫn liên kết đã được cập nhật theo cấu trúc `tcworkflow/`, `tests/` và `config/cases/`; số liệu tại Mục 1–5 giữ nguyên bối cảnh lịch sử. Tại lượt này chỉ các kết quả dưới đây là bằng chứng mới.

| Finding | Đối chiếu và kết quả mới |
|---|---|
| F1 | Nhánh khớp FQN chính xác đã đúng, nhưng fallback tại `method_by_id.get(...)` vẫn có thể tin DisplayName khi đã có TestDefinitions nhưng ID/metadata bị thiếu. Test mới tái hiện **5 subcase Passed sai**. Đã giới hạn fallback vào TRX thực sự không có TestDefinitions; metadata thiếu/ID lạ trả Blocked. TRX tối giản vẫn hoạt động. Source: `tcworkflow/runners/reports.py`; regression: `tests/test_trx_identity.py`. |
| F2 | Kiểm trực tiếp helper tại `tests/helpers/csharp_selector.py`, các ca âm tại `tests/test_selector_guards.py`, tất cả **12/12 selector** đối chiếu đúng public class/method test trong C# hiện hành và khớp với TRX mới. Không cần sửa thêm logic F2. |
| F3 | Invalidation metadata và bỏ GET locale viewpoint giữ đúng; fixture hai lượt vẫn **28 GET/lượt**. Ghi chú `_locale_cache` chưa invalidate là lỗi có thể tái hiện: sau yêu cầu đổi locale thành công hoặc mất response, lần đọc vẫn trả locale cũ. Đã invalidate đúng spreadsheet khi field mask chứa `locale` hoặc `*`, kể cả reset trường/mixed mask và exception; thay title hoặc spreadsheet khác vẫn giữ cache. Regression: `tests/test_sheets_locale_cache.py`. |
| F4 | Test drift, tra dòng động và biên 100/101 giữ đúng. Tuy nhiên observer chưa bắt style/validation/copy/delete trên dòng Report Manual (sheetId 0 bị mất qua phép `or`) và sheetId trong `updateSheetProperties.properties`. Đã tái hiện 5 subcase bỏ sót rồi sửa phạm vi quan sát tại `tests/helpers/fixtures.py`; regression: `tests/test_manual_preservation_observer.py` dùng payload hợp lệ. Đây là sửa fixture, không thao tác Sheet thật. |

### Bằng chứng thực thi

| Kiểm tra mới | Kết quả |
|---|---|
| Full workflow unittest | **139/139**, 0 fail/error/skip; toàn bộ 121 test trước refactor được giữ |
| API độc lập 1: `dotnet test ... --no-restore --logger trx` | **294/294**, 0 skipped; TRX mới tại `.cache/api_expansion_recheck_20261128/api_fresh_1/api-results.trx`; wall time **115.050s**, VSTest báo **1m21s** |
| API độc lập 2: `workflow.py run api` | **294/294**, 0 skipped; runner **12/12** ca Passed + `RUN-api`, artifact **13** bản ghi; group duration **62.208s** |
| API độc lập 3: `dotnet test ... --no-restore --logger trx` | **294/294**, 0 skipped; TRX mới tại `api_fresh_3/api-results.trx`; wall time **52.955s**, VSTest báo **48s** |
| Đối chiếu TRX mới với registry | **12/12** Passed, `trx_matches=3/1/1/1/2/1/2/1/1/3/1/1` cho thứ tự API group |
| Dry-run / invariants | **57** ca, **47 unchanged / 10 add / 0 deprecated**; Automated vs Manual overlap **0**; không thay nhãn/split/model hoặc cấu hình testcase |
| Sheets baseline chỉ đọc, token readonly | **47** ID snapshot, `pending=[]`; **4** API trên **2** tab hiện có; **10** Manual, gid **145100**, Report dòng **16**; không có formula error trong Manual/Report đã đọc |
| Source/layout/credentials | Compile, hard line budgets, stdlib registry/validator, diff check và ignore key/state được kiểm lại trước commit; raw artifacts nằm ngoài Git |

Docker Desktop đã được khởi động từ bản cài per-user. CLI trong sandbox không truy cập được named pipe; các lượt API chạy ngoài sandbox với PostgreSQL Testcontainers tự tạo/tự dọn, fake AI/storage theo fixture hiện có. Không dùng TRX cache cũ làm fresh evidence, không chạy RealCheckpoint/RealR2.

Nhánh mới: `AGRI-145-api-expansion-verified`, base `origin/main` tại `8def6692b4c6102366d097febc6df683a885f24d`. Các file source/config/doc liên quan từ working tree cũ được giữ. Còn phải chạy CI cho chính commit mới, review độc lập, merge và publish qua CI trên main rồi đọc lại Sheets theo Plan §6. Chưa ghi Sheets trong các bước trên.

<a id="local-acceptance"></a>

## 7. Nghiệm thu local cuối và giữ commit tại máy [2026-11-28 22:49 +07:00]

Sau rà soát bổ sung, đã chặn thêm hai trường hợp gate suy yếu: catalogue là thư mục không có JSON hoặc catalogue có `cases=[]` trả Passed giả. `load_cases()` nay báo ValueError cho cả hai. `validate_results.py` bắt OSError để file thiếu/lỗi I/O trả argparse exit **2**, không traceback; JSONDecodeError vốn là ValueError và đã được bắt. Test hồi quy mới `tests/test_validator_catalogue_errors.py` tái hiện các lỗi trước sửa rồi pass sau sửa; đồng thời chạy `-S` với import guard cho **loader/results/state** cùng lúc.

- **Windows/Python 3.15:** full discovery **141/141**, **7.819s**, không fail/error/skip; compileall pass.
- **Linux/Python 3.12:** bản tương đương workflow-smoke local **141/141**, **0.998s**; dry-run **57** ca / **0** deprecated; stdlib registry và credential-ignore pass. Docker image pin `python@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016`, dùng archive chỉ gồm file đã commit và overlay đúng ba file sửa gate; không mount credentials hoặc cache/state, không truyền token. Container elapsed **17.014s**. Đây là kiểm chứng local, **không phải GitHub Actions success**.
- **Số liệu nguồn hiện tại:** **44** Python / **7** JSON; max Python **438**, max JSON **854** dòng; CLI workflow **68**, validator **32**, loader **81**, reports **393**, Sheets client **410**, fixture **202**; tất cả trong hard budget.
- **Bất biến:** dry-run Windows vẫn khớp nguyên văn baseline **47 unchanged / 10 add / 0 deprecated**; không thay bất kỳ dữ liệu testcase trong 57 bản ghi. Kết quả 3 lượt API mới tại Mục 6 vẫn là bằng chứng API thực; không rerun backend cho thay đổi gate Python đơn thuần.

**Quyết định phát hành:** Lệnh push bị automatic approval review chặn trước khi thực thi vì repository public chưa có quyền công khai payload đủ rõ. Sau khi được hỏi về commit cụ thể `e5d492b` (56 file đã qua test/Gitleaks), người dùng chọn **“Giữ commit ở local”**. Không thử đường vòng; không push, mở PR, yêu cầu review, merge, dispatch CI hay ghi Sheets. Nhánh remote `AGRI-145-api-expansion-verified` được kiểm tra là chưa tồn tại. Các bước release của Plan §6 vẫn **chưa hoàn tất / chờ người dùng cho phép lại**, không được coi Linux smoke local là đã chạy CI/publish.

Source/tests/report và tasklog được lưu ở local. File review phát sinh từ công việc khác `docs/reports/AGRI-145/tools_structure_review.md` được giữ nguyên, không stage hoặc commit trong lượt này. Raw evidence mới ở `.cache/api_expansion_recheck_20261128/` (ignored), gồm Windows/Linux logs, fresh TRX, artifact API 13 bản ghi và baseline Sheets chỉ đọc.
