# Hướng dẫn Vận hành và Chuyển đổi Automation Test chuẩn Production

Tài liệu này mô tả cách lưu và đồng bộ testcase AgriVision lên hai workbook Google Sheets, Testcase API và Testcase Screen.

---

## 1. Hai workbook Google Sheets dùng cho testcase

Dữ liệu xác nhận trực tiếp từ hệ thống Google Sheets của dự án:

### 1.1. Sheet 1: Testcase API
- ID: 1BBHMgQMQMMFzrMlxzjRHDd73QATmPVUvqpf6gKkjsUg
- Tab tổng hợp: "Report bug" (Bảng dashboard tổng hợp trạng thái, dòng Total ở hàng 10).
- Tab mẫu: "Template"
- Các tab chi tiết hiện có: "API-HEALTH-01 GET /api/health", "API-PRED-01 POST /api/predictions" và các tab nghiệp vụ cũ ([API001] Voucher, [API002] KhachHang, [API003] SanPham).
- Cấu trúc cột dữ liệu chi tiết (từ dòng 16):
  - Cột A: ID (Mã testcase duy nhất, ví dụ: API-HEALTH-01)
  - Cột B: Item (Hạng mục chức năng, ví dụ: Prediction)
  - Cột C: Testcase Name (Tên ca kiểm thử)
  - Cột D: Precondition Test Case (Điều kiện tiên quyết)
  - Cột E: Test data (Dữ liệu kiểm thử)
  - Cột F: Request params
  - Cột G: Request body
  - Cột H: Expected Status code
  - Cột I: Expected Body
  - Cột J: Expected Database
  - Cột K: Result (Passed / Failed / Blocked / Not run)
  - Cột L: Execution (Auto / Manual / N/A)
  - Cột M: Note / Evidence (Bằng chứng thực thi, mã run_id, stderr nếu có lỗi)
  - Cột N: Bug ID (nhập tay key Jira, sync không ghi; header thêm khi rollout B8)

### 1.2. Sheet 2: Testcase Screen
- Workbook đồng bộ — [Testcase Screen](https://docs.google.com/spreadsheets/d/1p1CN5KM1PVFcYvPD_rvfziO8rxcYgljG56LUb0DSCIQ/edit#gid=0).
- Tab tổng hợp `Report` có hàng `Total` ở dòng 17 khi đối chiếu ngày 02/12/2026.
- Workflow dùng `WEB-DIAG-01 Diagnosis` làm tab mẫu. Workbook có 9 tab `WEB-E2E-*` và tab [Manual E2E](https://docs.google.com/spreadsheets/d/1p1CN5KM1PVFcYvPD_rvfziO8rxcYgljG56LUb0DSCIQ/edit#gid=145100).
- Cấu trúc cột dữ liệu chi tiết (từ dòng 15):
  - Cột A: No. (Mã kiểm thử hoặc số thứ tự, ví dụ: WEB-PRED-01)
  - Cột B: Main Category
  - Cột C: Sub Category
  - Cột D: Type (UI / Function)
  - Cột E: Pre-Conditions
  - Cột F: Test Descriptions
  - Cột G: Steps
  - Cột H: Expected Result
  - Cột I: Testing result Chrome (Passed / Failed / Blocked / Not run)
  - Cột J: Execution (Auto / Manual / N/A)
  - Cột K: Remarks (Bằng chứng, lỗi và ghi chú)
  - Cột L: Bug ID (nhập tay key Jira, sync không ghi; header thêm khi rollout B8)

Workbook Viewpoint cũ được giữ làm tài liệu lịch sử bên ngoài phạm vi sync.

Khi rollout (B8 của [kế hoạch AGRI-145](../plans/AGRI-145-bug-reporting-plan.md)), mỗi workbook có thêm hai tab được bảo vệ, sync không bao giờ ghi: `Bug List` (nhập tay từ Jira, 11 cột `A:K`, header dòng 5) và `Run History` (writer chỉ thêm dòng, xem mục 5). Luồng báo lỗi và cách nhập `Bug ID`, `Bug List` nằm ở [TESTING.md](../../TESTING.md) §13.1.

---

## 2. Giải pháp khắc phục các điểm kỹ thuật then chốt

Trạng thái trong tài liệu này được hiểu như sau:

- **Đã có:** đã được kiểm chứng trong mã nguồn hiện tại.
- **Cần triển khai:** yêu cầu mục tiêu, chưa được xem là đã có chỉ vì đã mô tả ở đây.
- **Cần xác minh:** phụ thuộc Google Sheets, GitHub Actions hoặc môi trường bên ngoài.

### Điểm 1: Khớp chính xác tên Tab Template giữa Config và Live Sheets
- Tên tab mẫu phải khớp chính xác trường `template_tab` trong [cấu hình Sheets](../../tools/testcase-workflow/config/sheets.json). Workflow kiểm tra tab mẫu trước khi nhân bản.

### Điểm 2: Tính lũy kế an toàn (Idempotency) và khóa ID ổn định
- Vấn đề: Tránh việc chạy CI nhiều lần làm nhân đôi dòng (duplicate rows) hoặc chèn đè vào dữ liệu nhập tay của QA.
- Giải pháp:
  - Cột khóa chính (Primary Key) nằm ở cột A trên cả hai workbook.
  - Hàm upsert_row quét toàn bộ giá trị của cột khóa. Nếu ID đã tồn tại: Chỉ cập nhật các cột trạng thái kết quả (Result, Execution, Note/Evidence), giữ nguyên các cột mô tả nghiệp vụ đã có.
  - Nếu ID chưa tồn tại: Tìm dòng trống đầu tiên bên dưới vùng dữ liệu mẫu để điền dòng mới, không bao giờ chèn đè lên các dòng tiêu đề header.

### Điểm 3: Bảo toàn dữ liệu lịch sử và công thức trên Tab tổng hợp
- Bảo toàn dữ liệu nghiệp vụ cũ và các công thức `Total` trên `Report bug` và `Report`.
- Giải pháp:
  - Tuyệt đối không xóa hoặc ghi đè toàn bộ bảng tổng kết.
  - Workflow tìm dòng `Total` theo nhãn trên `Report bug` và `Report`.
  - Các dòng dữ liệu mới của AgriVision chỉ được chèn vào trước dòng Total hoặc cập nhật vào dòng đã tồn tại của chính tab đó.
  - Sau khi cập nhật các dòng chi tiết, tính toán lại tổng số case của AgriVision và cập nhật giá trị vào các ô Total tương ứng, không làm lệch hàng của các dự án trước.

### Điểm 4: Tối ưu gọi Google Sheets API bằng Batch Update và Backoff
- Vấn đề: Giới hạn Quota của Google Sheets API là 60 requests/phút/user và 300 requests/phút/project. Gọi API theo từng cell hoặc từng row sẽ gây lỗi HTTP 429 khi số lượng testcase tăng lên.
- Giải pháp:
  - Gom toàn bộ các dòng cần cập nhật của một tab vào một request batchUpdate duy nhất.
  - Áp dụng cơ chế Exponential Backoff: Khi gặp mã lỗi HTTP 429 hoặc 503, tự động chờ lũy kế (2s, 4s, 8s, tối đa 3 lần thử lại) trước khi báo lỗi.
  - Trạng thái: **Đã triển khai và kiểm thử cục bộ**. `sheets_client.py` có batch value writes và retry HTTP/network; production sync đã dùng batch cho detail, summary và dashboard.

### Điểm 5: Khóa tuần tự hóa đồng thời (Concurrency Lock) trên CI
- Vấn đề: Khi 2 PR được merge liên tiếp vào nhánh main, 2 job sync chạy song song cùng đọc và ghi vào Google Sheets cùng lúc sẽ gây xung đột dữ liệu (Race Condition).
- Giải pháp: Cấu hình concurrency ở cấp độ job trong GitHub Actions:
  ```yaml
  concurrency:
    group: sheets-sync-main
    cancel-in-progress: false
  ```
  Tham số cancel-in-progress: false đảm bảo lần chạy trước hoàn tất đầy đủ trước khi lần chạy tiếp theo bắt đầu.

### Điểm 6: Chính sách xử lý testcase bị xóa hoặc đổi tên (Deprecation Policy)
- Vấn đề: Khi một testcase bị xóa trong code hoặc đổi mã ID, nếu xóa dòng trên Google Sheets sẽ làm mất bằng chứng lịch sử và vỡ các liên kết công thức của QA.
- Giải pháp:
  - Áp dụng nguyên tắc Không xóa dòng vật lý (No Physical Deletion).
  - Khi một ID có trên Sheet nhưng không còn trong cases.json: Script tự động chuyển giá trị cột Result thành "Deprecated", ghi chú ngày gỡ bỏ vào cột Note/Remarks và không tính vào tổng số ca kiểm thử đang hoạt động.

### Điểm 7: Kiểm thử tính nhất quán giữa Code và Metadata (Guard Consistency Test)
- Vấn đề: Lập trình viên đổi tên hàm test trong code nhưng quên cập nhật trường selector trong cases.json làm test bị bỏ sót.
- Giải pháp: Thêm test kiểm tra tính nhất quán trong tools/testcase-workflow/test_workflow.py:
  - Quét toàn bộ selector và source_test trong cases.json.
  - Xác thực phương thức test hoặc file test tương ứng bắt buộc phải tồn tại trong mã nguồn thật của repository.
  - Nếu phát hiện selector bị lệch (stale selector), build sẽ thất bại ngay tại bước workflow-smoke.

### Điểm 8: Hợp đồng kết quả giữa các GitHub Actions job
- Mỗi job test phải tạo một file kết quả chuẩn, ví dụ `artifacts/test-results/results.json`, gồm `run_id`, commit SHA, tên job, testcase ID, status, execution, exit code, duration và evidence reference.
- Job test phải upload file kết quả và evidence bằng `actions/upload-artifact@v4` với `if: ${{ always() }}`.
- Job tổng hợp phải download toàn bộ artifact, kiểm tra schema, phát hiện thiếu hoặc trùng testcase ID và quyết định trạng thái workflow cuối cùng.
- `sheets-sync` chỉ được chạy sau job tổng hợp và chỉ sử dụng result artifact của cùng commit/workflow run; không đọc `state.json` local của job khác.
- Lệnh `import-results artifacts` đọc đúng result artifact của workflow run hiện tại trước khi `sync --sheets`.
- Trạng thái: **Đã triển khai**. Các job upload `results.json`; `test-result-summary` validate artifact; `sheets-sync` download rồi chạy `import-results` trước `sync --sheets`. Không dùng `state.json` của job khác để suy diễn kết quả.

### Điểm 9: Policy cho Failed, Blocked, Skipped và Deprecated
- `Passed`: assertion đạt và có evidence.
- `Failed`: test đã chạy nhưng assertion hoặc expected behavior không đạt; làm workflow cuối cùng thất bại.
- `Blocked`: không thể thực thi do môi trường, dependency, service hoặc credential; không được coi là Passed và phải làm workflow thất bại nếu là required check.
- `Skipped`: chỉ dùng khi có điều kiện rõ ràng và phải ghi lý do.
- `Deprecated`: testcase không còn trong `cases.json`; không xóa dòng lịch sử và không tính vào active dashboard.
- PR không ghi vào các tab kết quả testcase trên Google Sheets production. Run trên `main` ghi kết quả sau khi policy kiểm tra hoàn tất. Riêng tab `Run History` có thể nhận dòng từ lượt PR khi bật `AGRIVISION_WRITE_RUN_HISTORY` (mục 5).
- Trạng thái: **Đã chốt trong validator và runner**. `Passed`/`Failed`/`Blocked` được ghi rõ; `Failed` và `Blocked` làm gate trả exit khác 0; `Skipped`/`Deprecated` được giữ trong schema và lịch sử.

---

## 3. Quy trình vận hành chuẩn Production (4 Bước)

### Bước 1: Lập trình viên viết mã kiểm thử trong Git
- Kiểm thử được viết trực tiếp bằng các framework tiêu chuẩn của dự án:
  - Backend API: xUnit tại backend/tests/AgriVision.ApiTests/ (sử dụng WebApplicationFactory, FluentAssertions).
  - Frontend Screens: Vitest tại frontend/tests/integration/ (kiểm tra render, xử lý lỗi API).
  - Browser E2E: Playwright Test tại frontend/tests/e2e/ (40 ca `E2E-*` có ApiStub) và Python Playwright tại frontend/tests/browser/ (hành trình `LIVE-*`) (kiểm tra luồng người dùng trên trình duyệt thật).
- Mã kiểm thử tuân thủ chặt chẽ mẫu Arrange - Act - Assert (AAA), kiểm tra sâu kết quả nghiệp vụ (deep assertion), không chỉ kiểm tra HTTP 200 hoặc phần tử DOM tồn tại.

### Bước 2: Định nghĩa Metadata trong tools/testcase-workflow/config/cases.json
- Mỗi ca kiểm thử được cấp một ID định danh duy nhất không đổi (ví dụ: API-HEALTH-01, API-PRED-01, WEB-PRED-01).
- Khai báo đầy đủ các trường thông tin phục vụ việc điền tự động lên Google Sheets:
  - id: Mã ca kiểm thử.
  - `kind` có giá trị `api` hoặc `screen`.
  - tab: Tên Tab chi tiết đích trên Google Sheets.
  - item: Hạng mục nghiệp vụ.
  - test_name: Tên chi tiết của ca kiểm thử.
  - precondition: Điều kiện tiên quyết của môi trường.
  - expected: Kết quả mong đợi chi tiết.
  - runner: Bộ thực thi tương ứng ("dotnet", "vitest", "playwright", "health").
  - selector: Bộ lọc phương thức test cụ thể để chạy độc lập.

### Bước 3: CI chạy kiểm thử trên GitHub Actions
- Khi mở Pull Request hoặc push code lên nhánh `main`, GitHub Actions kích hoạt các job kiểm thử tương ứng.
- Các job bắt buộc gồm:
  - `backend-tests`: restore dependency, chuẩn bị database/service cần thiết, chạy `dotnet test` và xuất TRX.
  - `frontend-tests`: cài Node/pnpm theo lockfile, chạy Vitest và xuất report.
  - `playwright-tests`: khởi động frontend/backend cần thiết, chờ readiness check, chạy browser test và lưu screenshot/trace/log.
- Các job có thể chạy song song để giảm thời gian. Không dừng sớm đến mức làm mất evidence của job khác.
- Mỗi job phải upload result và evidence bằng `if: ${{ always() }}`.
- `test-result-summary` download toàn bộ artifact, kiểm tra tính đầy đủ và trả exit code khác 0 nếu có `Failed`, `Blocked`, result thiếu hoặc artifact không hợp lệ.
- Workflow chỉ được coi là pass khi job tổng hợp pass.

### Bước 4: Tự động cập nhật Google Sheets (Chỉ chạy khi merge vào nhánh main)
- Sau khi code đã được review, kiểm thử pass hoàn toàn và được merge vào nhánh main (hoặc kích hoạt thủ công qua workflow_dispatch):
  - Job `sync-sheets-log` chỉ chạy sau `test-result-summary` và được tuần tự hóa bằng concurrency group.
  - Job này download result artifact của chính workflow run hiện tại; không suy diễn kết quả từ `state.json` của runner khác.
  - Kiểm tra Tab chi tiết trên Google Sheets tương ứng:
    - Nếu Tab chi tiết chưa tồn tại: Tự động gọi lệnh nhân bản từ Tab Template chuẩn, xóa vùng dữ liệu mẫu của Template và đổi tên thành tên Tab mới theo cấu hình.
    - Nếu Tab chi tiết đã tồn tại: Xác thực cấu trúc tiêu đề (Header Schema Validation).
  - Điền chính xác dữ liệu của từng ca kiểm thử vào các cột tương ứng:
    - Cột thông tin nghiệp vụ: ID, Item, Testcase Name, Precondition, Expected.
    - Cột kết quả thực thi: Result (Passed), Execution (Auto), Note (Mã run_id và bằng chứng thực thi).
  - Cập nhật tổng số testcase, số ca `Passed` và tỷ lệ hoàn thành trên `Report bug` và `Report`, đồng thời bảo toàn dữ liệu nghiệp vụ cũ.

---

## 4. Hướng dẫn quy trình cho Developer tại máy Local

Developer không cần quyền ghi vào Google Sheets và không cần file Service Account key vẫn có thể kiểm tra trước khi tạo Pull Request:

1. Chạy kiểm tra cú pháp và tính toàn vẹn của config:
   ```bash
   python -m py_compile tools/testcase-workflow/workflow.py tools/testcase-workflow/sheets_client.py tools/testcase-workflow/validate_results.py
   python -m unittest tools.testcase-workflow.test_workflow tools.testcase-workflow.test_sheets_client -v
   ```

2. Chạy thử nghiệm Dry-run:
   ```bash
   python tools/testcase-workflow/workflow.py sync --dry-run
   ```
   Lệnh này đọc cases.json, đối chiếu với state hiện tại và in ra toàn bộ thay đổi dự kiến (case mới, case di chuyển) dưới dạng JSON mà không thực hiện bất kỳ lệnh gọi mạng nào.

3. Chạy từng ca kiểm thử cục bộ:
   ```bash
   python tools/testcase-workflow/workflow.py run-case API-HEALTH-01
   python tools/testcase-workflow/workflow.py run api
   ```

---

## 5. Cấu hình GitHub Actions hiện tại

`.github/workflows/testcase-workflow.yml` là nguồn chuẩn. Workflow hiện có 8 job:

- `workflow-smoke`: compile, test Python workflow/sheets, dry-run và kiểm tra credential không bị Git track.
- `playwright-contract`: cài frontend, build/start, readiness check, chạy `workflow.py run playwright` (`frontend/tests/e2e/*.spec.ts`, Playwright Test, ánh xạ 40 mã `E2E-*` trong `test-groups.json` qua tag `@E2E-*`), upload `RUN-playwright` và evidence.
- `backend-tests`: restore .NET, chạy `workflow.py run api`, upload `RUN-api`.
- `live-contract`: khởi động PostgreSQL/AI/backend bằng Docker, chạy `API-HEALTH-01` và `API-PRED-GUEST-01`, upload result per-case.
- `frontend-tests`: cài pnpm, chạy `workflow.py run screen`, upload `RUN-screen`.
- `test-result-summary`: download artifact, validate đủ `RUN-api`, `RUN-screen`, `RUN-playwright`, `API-HEALTH-01`, `API-PRED-GUEST-01`; Failed/Blocked làm job fail. Các ID bắt buộc phải có trạng thái Passed. Bước này cố ghi tóm tắt kết quả (ID kỳ vọng theo workbook, ID thiếu, ID fail, lỗi) và upload artifact `testcase-result-summary` với `if: always()`. Ghi hoặc upload lỗi chỉ cảnh báo, không đổi kết quả gate; khi đó `Run History` ghi `Unknown: no result summary`.
- `testcase-gate`: chỉ đạt khi mọi job phía trên đều `success`; đây là check bắt buộc trên `main`.
- `sheets-sync`: chỉ chạy trên `main` sau khi `testcase-gate` đạt, khi push và bật `AGRIVISION_WRITE_SHEETS`, hoặc khi chạy tay (`workflow_dispatch`) với `force_sheets_sync=true`; có concurrency lock, import artifact hiện tại rồi mới `sync --sheets`.

Workflow riêng `.github/workflows/testcase-run-history.yml` chạy theo `workflow_run` sau mỗi lượt Testcase workflow: PR, push `main` và lượt chạy tay trên bất kỳ nhánh nào. Workflow dùng code của nhánh mặc định và environment `testcase-sheets`, chỉ có quyền `actions: read`, `contents: read`. Writer thêm một dòng vào tab `Run History` của mỗi workbook theo khóa `(Run ID, Attempt)`, chỉ cho lượt kết thúc `success`, `failure` hoặc `timed_out`; lượt `cancelled`, `action_required` (PR từ fork chờ duyệt) và các trạng thái khác bị bỏ qua. Khi chạy lại một phần (ví dụ **Re-run failed jobs**), job không chạy lại giữ kết quả của attempt cũ như gate; writer tính artifact mà job đó tạo trong lúc chạy và ghi rõ trong `Notes`. Mặc định workflow chỉ in dòng sẽ ghi vào job summary; chỉ ghi Sheets khi biến repo `AGRIVISION_WRITE_RUN_HISTORY` là `true`. Tab và header phải được tạo tay trước, theo [README của tool](../../tools/testcase-workflow/README.md#run-history). Workflow này chỉ chạy sau khi file đã có trên `main`.

Mọi test job upload result với `if: ${{ always() }}`. Hợp đồng artifact là `results.json` do wrapper tạo, gồm `run_id`, job, testcase ID, status, exit code, duration và evidence. Không dùng ví dụ raw `dotnet test` hoặc raw `vitest` làm nguồn kết quả cho Sheets.

`workflow_dispatch` hiện có trong file local; GitHub Actions chỉ xác minh được sau khi revision này được push.
## 6. Bảo mật và An toàn hệ thống

1. Quản lý Khóa xác thực:
   - File khóa JSON của Service Account (angelic-tracer-477405-b6-4e7d814654bf.json) được đưa vào .gitignore và không bao giờ được commit lên repository.
   - Trên GitHub Actions, khóa được mã hóa thành Secret GCP_SA_KEY_BASE64. Khi chạy, chỉ giải mã tạm thời vào thư mục $RUNNER_TEMP và bắt buộc xóa bỏ ở bước dọn dẹp bằng if: always().
2. Lọc bỏ dữ liệu nhạy cảm (Sanitization):
   - Trước khi bất kỳ chuỗi văn bản nào được gửi lên Google Sheets, bắt buộc phải đi qua hàm redact_sensitive() để lọc bỏ token Bearer, JWT, chuỗi kết nối cơ sở dữ liệu và khóa riêng tư.
   - Trường Note chỉ nhận tối đa 400 ký tự tóm tắt lỗi, không dump toàn bộ bộ nhớ hoặc body response lớn.
3. Giới hạn quyền tối thiểu (Least Privilege):
   - Service Account chỉ được cấp quyền thao tác trên đúng 3 file Google Sheets của dự án. Không cấp quyền quản trị GCP IAM trên Google Cloud Console.

---

## Trạng thái kiểm chứng AGRI-145

### Đợt 2026-11-14 (Khởi tạo workflow & protected sync)
- 22 test Python workflow/sheets pass; YAML parse được với 7 job.
- Docker Compose healthy; frontend/backend health HTTP 200.
- API 294 pass; Vitest 9 pass; Playwright pass với exit code 0.
- Sheets sync protected pass; lần chạy lặp lại 7/7 `unchanged`.
- GitHub Actions run `43570450037` pass toàn bộ jobs, gồm `sheets-sync`. Viewpoint chưa có runner tự động.

### Đợt 2026-11-17 (Ánh xạ 40 ca E2E, fix batch sync & `run_all`)
- `tools/testcase-workflow`: **27/27** Python unit tests pass (bao gồm guard tách biệt 40 Automated E2E / 10 Manual E2E, đồng bộ priority, batch row allocation với `tab_values_cache` và `run_all()` chạy đủ `api`, `screen`, `playwright`).
- `sync --dry-run`: **47 cases** hợp lệ (`7` hiện có + `40` `E2E-*` trong `playwright.case_ids`).
- Playwright Browser UI (`run_suite.py`, runner cũ trước AGRI-211): P0 **13/13** pass, Full **40/40** pass; Live System E2E (`run_live_suite.py`) xuất báo cáo riêng theo ID `LIVE-*`. `VP-API-01` giữ trạng thái thiết kế/evidence (`execution: "N/A"`).

### Vận hành sau review PR #64

- Report, Report bug và các tab chi tiết xác thực vị trí header trước khi ghi. Dashboard tìm Total trong toàn bộ chiều cao bảng. Khi thêm testcase, dòng nháp và công thức đã có dữ liệu được giữ nguyên.
- Khi kết nối mất sau khi gửi lệnh chèn hàng hoặc sửa cấu trúc Sheet, chạy sync lại để đọc trạng thái mới. Client chỉ tự gửi lại nếu biết yêu cầu bị từ chối do quota hoặc thao tác ghi có thể lặp an toàn.
- Mỗi lệnh local tạo execution riêng trong `AGRIVISION_RESULT_DIR`. Để cộng dồn nhiều lệnh local cùng một lượt, đặt cùng `AGRIVISION_EXECUTION_ID`. Trong Actions, run ID, attempt, job và commit xác định lượt. Khi chạy song song, dùng thư mục output riêng cho từng job. Hệ điều hành giải phóng khóa khi tiến trình kết thúc, kể cả khi bị buộc dừng.
- Push và pull request kích hoạt workflow cho cả thay đổi chỉ có production source. Điều kiện ghi Sheets vẫn nằm ở job publish.
