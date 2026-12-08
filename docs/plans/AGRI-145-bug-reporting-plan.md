# AGRI-145 — Kế hoạch triển khai bug reporting

- **Lập lúc:** 2026-12-07 21:10 +07:00 · **Nhánh:** `AGRI-145-bug-reporting` tại `feb8e78` (local, chưa push) · **PR:** [#95](https://github.com/KayPham05/AgriAI/pull/95) tại `6bda94a`
- **Nguồn:** [Đặc tả hiện trạng và phạm vi sửa](../reports/AGRI-145/bug_reporting_spec.md). Plan bám S1–S7 ([mục 4](../reports/AGRI-145/bug_reporting_spec.md#4-phạm-vi-sửa-đã-chốt)), quyết định ở [mục 4.1](../reports/AGRI-145/bug_reporting_spec.md#41-quyết-định-đã-chốt-2026-12-07) và nghiệm thu ở [mục 5](../reports/AGRI-145/bug_reporting_spec.md#5-tiêu-chí-nghiệm-thu-đích).
- **Trạng thái (2026-12-08):** B1, B2, B4, B7 xong; B5, B6 xong trên nhánh của #95; tiếp theo B8. Các mục bên dưới giữ nội dung lúc lập, trừ cột Chặn của các quyết định đã chốt. B6 khác kế hoạch ở ba điểm: `run-history` chỉ nhận metadata sự kiện qua biến môi trường `AGRIVISION_RUN_*`; workflow tải zip qua API thay cho `download-artifact` và không giải nén; test ghi xen kẽ chạy tuần tự, còn trùng dòng khi ghi đồng thời được chấp nhận theo D19. Plan này thay kế hoạch Bug Log `AA:AS` cũ ([bản tại `6bda94a`](https://github.com/KayPham05/AgriAI/blob/6bda94a/docs/plans/AGRI-145-bug-reporting-plan.md)), phần đã gác theo S6.
- **Chặn:** Một bước chỉ được bắt đầu khi các điểm ở [mục 6](#6-mâu-thuẫn-thiếu-bằng-chứng-và-điểm-cần-quyết-định) có ghi bước đó trong cột "Chặn" đã được trả lời.

## 1. Nguyên tắc chung

- Không bịa key Jira, testcase ID, run ID, SHA hay số liệu. Testcase ID mới chỉ chốt lúc triển khai, theo `config/naming-rules.json`.
- Commit, push, tách nhánh, force-push, sửa PR/label/ruleset, tạo Jira và ghi Sheets thật đều chỉ làm khi người dùng yêu cầu rõ cho đúng thao tác đó.
- Ghi Sheets thật cần thêm ba điều kiện:
  - Dùng `sync --sheets` hoặc writer mới.
  - Đặt `AGRIVISION_WRITE_SHEETS=true`.
  - Không chạy cùng lúc với `sheets-sync` của CI.
- Đổi ruleset `main` cần quyền admin repo, nên người dùng tự làm.
- Thay đổi dưới `tools/testcase-workflow/` phải chạy [checklist §5](../../.agents/rules/testcase_workflow_rules.md#5-mandatory-verification-checklist). Dry-run dùng state cô lập và `AGRIVISION_CASES_BEFORE_SHA` đủ 40 ký tự, như [đặc tả mục 2.2](../reports/AGRI-145/bug_reporting_spec.md#22-registry-và-kiểm-tra-cục-bộ-chạy-lại-trên-feb8e78).
- Trước khi mở hoặc cập nhật mỗi PR và trước khi chuyển Jira sang `Done`, cập nhật khối trạng thái README và thêm mục task log của đúng key Jira đó, theo [project_rules §4](../../.agents/rules/project_rules.md#4-ongoing-task-log--completion-report). Điều kiện này áp dụng cho B1, B2, B7 và B10, không chờ tới B11.
- Giữ nguyên các quyết định ở đặc tả mục 4.1. Quyết định mới thêm thành dòng mới có ngày, không sửa dòng cũ.

## 2. Đối chiếu source (2026-12-07, trên `feb8e78`)

| # | Phát hiện | Nguồn | Ảnh hưởng |
|---|---|---|---|
| F1 | Commit ngừng Viewpoint `216605a` có cha là `83ef92f` (gom registry). `fc948ac` (guard `AA:AS`, mốc publish) tách từ `91616bc`. | `git log --graph` | Không thể vừa giữ Viewpoint trong #95 vừa tách registry thành PR độc lập. PR registry phải merge trước ([D2](#6-mâu-thuẫn-thiếu-bằng-chứng-và-điểm-cần-quyết-định)). |
| F2 | `reserved_tabs` trên `main` (`0dfcff1`) có 5 tab. `Manual E2E`, `_AgriVision Sync State` và file `testcase_workflow_rules.md` đều do `83ef92f` thêm vào. | `git show 0dfcff1:tools/testcase-workflow/config/naming-rules.json` | S7 phụ thuộc PR registry (B1). |
| F3 | Guard xóa `AA:AS` nằm trong `client.py` của `fc948ac`, không thuộc `83ef92f`. `client.py` đã dài 435 dòng, giới hạn cứng là 450. | [client.py:281-307 tại `fc948ac`](https://github.com/KayPham05/AgriAI/blob/fc948ac/tools/testcase-workflow/tcworkflow/sheets/client.py#L281-L307) | Chuyển guard sang PR registry tức là tách một phần commit (D3). Writer mới không được thêm vào `client.py`. |
| F4 | Mốc publish gồm `publication.py` và hai điểm gọi trong `sync.py`. Công thức `REDUCE`/`INDIRECT` không có trong code, chỉ có trên workbook thử. | [sync.py:199-205 tại `fc948ac`](https://github.com/KayPham05/AgriAI/blob/fc948ac/tools/testcase-workflow/tcworkflow/sheets/sync.py#L199-L205), [sync.py:360-369 tại `fc948ac`](https://github.com/KayPham05/AgriAI/blob/fc948ac/tools/testcase-workflow/tcworkflow/sheets/sync.py#L360-L369) | Gác mốc publish là gỡ module, hook và test. Gác công thức chỉ đổi tài liệu, không đụng workbook thử. |
| F5 | Sync ghi mỗi dòng testcase từ cột `A` tới cột cuối của `detail_mapping` (API `A:M`, Screen `A:K`) và giữ nguyên ô không map. Header `A13:M14`/`A13:K14` được kiểm drift. | [rows.py:151-262](../../tools/testcase-workflow/tcworkflow/sheets/rows.py#L151-L262), [rows.py:271-299](../../tools/testcase-workflow/tcworkflow/sheets/rows.py#L271-L299), [sheets.json](../../tools/testcase-workflow/config/sheets.json) | Đặt `Bug ID` ngoài vùng map thì sync không ghi đè và không phải đổi `sheets.json`. Tab thật rộng 15 cột (API) và 18 cột (Screen), nên phải đọc header trước khi chọn cột (D10). |
| F6 | `SheetsClient.append` đã gọi `values.append` với `INSERT_ROWS`. Fake client cũng có `append`. | [client.py:129-132](../../tools/testcase-workflow/tcworkflow/sheets/client.py#L129-L132), [fake_sheets.py:218](../../tools/testcase-workflow/tests/helpers/fake_sheets.py#L218) | Writer `Run History` dùng lại hàm này. |
| F7 | `results.json` chứa `run_id`, `run_attempt`, `commit_sha` (là `GITHUB_SHA`, trên PR là merge SHA) và `job`. Có 4 artifact: `testcase-backend-results`, `testcase-live-contract-results`, `testcase-frontend-results`, `testcase-playwright-results`. `test-result-summary` không upload kết quả kiểm. | [state.py:174-181](../../tools/testcase-workflow/tcworkflow/registry/state.py#L174-L181), [testcase-workflow.yml:218-240](../../.github/workflows/testcase-workflow.yml#L218-L240) | Writer đối chiếu `run_id`/`run_attempt` với sự kiện và tách workbook theo tên artifact. Danh sách ID thiếu cần lấy từ chính lượt chạy (D13). |
| F8 | Lượt PR mới huỷ lượt cũ (`cancel-in-progress` cho `pull_request`). | [testcase-workflow.yml:18-20](../../.github/workflows/testcase-workflow.yml#L18-L20) | Khớp quy tắc bỏ qua lượt `cancelled` ở [đặc tả 4.2](../reports/AGRI-145/bug_reporting_spec.md#42-cách-ghi-run-history). |
| F9 | `.github/` chưa có `pull_request_template.md`. Script CI nằm ở `.github/scripts/`; job `python-tests` của `ci.yml` chạy các test `test_*.py` ở đó. | [ci.yml:172](../../.github/workflows/ci.yml#L172) | Script check PR sửa bug đặt ở `.github/scripts/` để test chạy trong `ci-gate`. Template phải khớp [project_rules §3.2](../../.agents/rules/project_rules.md#32-required-pull-request-template) (D16). |
| F10 | `/api/predictions*` có hai giới hạn: tối đa 8 request đồng thời (`QueueLimit=0`), và policy `image` 60 request/phút cho endpoint ảnh. Repo đã có test 429 cho cả hai giới hạn. Ảnh private đã có test component `PrivateHistoryImage.test.tsx` (fetch kèm JWT, thu hồi blob, thiếu session, ảnh không khả dụng) nhưng chưa có test hồi quy cho 429. | [StorageTrafficLimits.cs:20](../../backend/src/AgriVision.API/Middleware/StorageTrafficLimits.cs#L20), [StorageTrafficLimits.cs:23](../../backend/src/AgriVision.API/Middleware/StorageTrafficLimits.cs#L23), [PredictionsController.cs:55](../../backend/src/AgriVision.API/Controllers/PredictionsController.cs#L55), `StorageSecurityTests.cs`, [PrivateHistoryImage.test.tsx](../../frontend/tests/component/views/PrivateHistoryImage.test.tsx) | Đặc tả 2.5 chỉ nêu giới hạn đồng thời. Phải tái hiện để biết giới hạn nào gây 429 rồi mới chọn cách sửa (D5). |
| F11 | `TESTING.md` §13 (thêm ở `fc948ac`) mô tả Bug Log `AA:AS` và dẫn tới mục 4 của kế hoạch cũ. | [TESTING.md:216 tại `fc948ac`](https://github.com/KayPham05/AgriAI/blob/fc948ac/TESTING.md#L216) | B2 dựng lại nhánh từ `main` và không đưa đoạn này vào, nên `TESTING.md` §13 hiện không nói về Bug Log. B5 viết hướng dẫn mới cho §13. |
| F12 | `AGENTS.md` ghi rằng CI chỉ publish cho `main` sau `testcase-gate`. | [AGENTS.md](../../AGENTS.md) | Writer `Run History` ghi cả lượt PR, nên phải sửa câu này và rule (B6). |

## 3. Thứ tự phụ thuộc

```text
B0 Chốt điểm chặn
 ├─> B1 PR gom registry ─> B2 Dọn PR #95 ─┬─> B4 S7 ─> B6 S4 writer ─┐
 │                                        └─> B5 S3 code + tài liệu ─┤
 ├─> B3 S1 Jira (song song) ─────────────────────────────────────────┤
 └─> B7 S2 template + check (song song, PR riêng) ───────────────────┤
                                                                     v
                              B8 Rollout live ─┬─> B9 Ghi bù (S5) ───────┐
                                               └─> B10 Chu trình 429 (S5) ┴─> B11 Đóng đợt
```

Chia PR theo D2 (registry trước) và D4 (B4–B6 trên #95) đã chốt:

| PR | Gồm bước | Jira |
|---|---|---|
| PR mới cho registry | B1 | `AGRI-145` |
| #95 | B2, B4, B5, B6 | `AGRI-145` |
| PR mới cho quy trình PR | B7 | `AGRI-145`, hoặc key khác nếu nhóm tạo |
| PR sửa 429 | B10 | Key Jira Bug của lỗi 429, tạo ở B10 |

## 4. Các bước

### B0. Chốt điểm chặn

- **Việc:** Lấy câu trả lời cho các điểm ở mục 6 có ghi bước trong cột "Chặn". Ghi mỗi câu trả lời thành dòng quyết định mới (từ số 8) có ngày ở đặc tả mục 4.1.
- **File:** `docs/reports/AGRI-145/bug_reporting_spec.md`.
- **Kiểm chứng:** Mỗi điểm chặn có quyết định và người chốt. Link trong đặc tả hợp lệ.
- **Hoàn tất:** Mỗi bước có đủ quyết định mà bước đó cần.

### B1. S6, phần 1: PR gom registry từ `main`

- **Việc:**
  - Tạo nhánh mới từ `main` mới nhất, đưa `83ef92f` vào (giữ thông điệp commit) và giải conflict.
  - Theo D3, có hoặc không kèm guard `AA:AS` lấy từ `fc948ac` cùng test của guard.
  - Viết mô tả PR đúng phạm vi.
- **File:**
  - Code và cấu hình: `tools/testcase-workflow/config/cases/*.json`, `config/naming-rules.json`, `tcworkflow/sheets/sync.py`, cùng test và helper thuộc `83ef92f`.
  - Tài liệu và rule: `.agents/rules/testcase_workflow_rules.md`, `.agents/rules/directory_structure.md`, `AGENTS.md`, `tools/testcase-workflow/README.md`.
  - Chỉ khi D3 giữ guard: `tcworkflow/sheets/client.py`, `tests/test_sheets_client.py`.
- **Kiểm chứng:**
  - Chạy checklist §5.
  - Chạy dry-run với state cô lập và `AGRIVISION_CASES_BEFORE_SHA` là SHA của `main` ngay trước thay đổi. Kỳ vọng 0 ca thêm, 0 ca chuyển, 0 ca deprecated, đúng quy tắc chuyển shard.
  - `ci-gate` và `testcase-gate` đều xanh trên PR.
- **Hoàn tất:** Reviewer duyệt (không tự duyệt), PR merge vào `main`, CI xanh trên SHA merge.

### B2. S6, phần 2: Dọn PR #95

- **Việc:**
  - Đưa nhánh `AGRI-145-bug-reporting` lên `main` sau B1. Nếu cách làm đổi lịch sử thì cần người dùng đồng ý force-push.
  - Giữ `216605a` (ngừng Viewpoint).
  - Gác phần của `fc948ac`:
    - Gỡ `publication.py` và hook mốc publish trong `sync.py`.
    - Gỡ `tests/test_sheets_publication.py` cùng phần đi kèm trong `fake_sheets.py` và `test_sheets_client.py`.
    - Gỡ guard `AA:AS` nếu D3 chọn gác.
  - Đánh dấu [nghiệm thu bug reporting](../reports/AGRI-145/bug_reporting_acceptance.md) là bản thử đã gác (D17).
  - Sửa mô tả PR: phạm vi thật, số test lấy từ lượt chạy mới, và ghi rõ giảng viên cho bỏ Viewpoint.
- **File:** Các file nêu ở trên, `docs/reports/AGRI-145/bug_reporting_acceptance.md`, mô tả PR #95.
- **Kiểm chứng:**
  - Chạy checklist §5.
  - Chạy dry-run cô lập với `AGRIVISION_CASES_BEFORE_SHA=607b2e79189e042e4f66afc597ef8be8fb75492a` (SHA `main` sau B1, đủ 40 ký tự; thiếu biến này thì baseline là `HEAD^1`, đã bỏ `VP-API-01`). Kỳ vọng 128 `unchanged`, 0 `add`, 0 `move`, chỉ `VP-API-01` bị deprecated.
  - So registry theo ID với `main`: chỉ bỏ `VP-API-01`; 110 ca giữ nguyên mọi trường; đúng 18 ca (16 API, 2 Screen) chỉ mất trường `viewpoint`.
  - `publication.py` và `test_sheets_publication.py` không tồn tại. `git grep` các tên `PUBLICATION_KINDS`, `marker_targets`, `publication_mark`, `publication_origin`, `verify_testcase_readback`, `PUBLISH_LABEL`, `PENDING_LABEL`, `SheetsPublicationTests`, `readback mismatch`, `AM1`, `AM2`, `AL1`, `sheets.publication`, `clears_case_and_bug`, `_prepare_publication` dưới `tools/testcase-workflow` không trả về gì. Không tìm chữ `publication` trơn vì `main` có nhiều tham chiếu hợp lệ.
  - Guard `AA:AS` dùng chỉ số cột 26/45 nên không tìm theo chuỗi: `client.py` và `fake_sheets.py` phải giống `main`; `sync.py` và `test_sheets_client.py` phải giống `216605a`.
  - PR hết trạng thái `CONFLICTING` và CI xanh.
- **Hoàn tất:** #95 merge được, mô tả khớp diff và số test vừa chạy.

### B3. S1: Chuẩn bị Jira Bug

- **Việc:** Nhóm cung cấp ba thông tin: issue type Bug trong project `AGRI` đã có đủ trường S1 hay chưa, URL site Jira, và tên các trạng thái trong workflow Bug (D8). Issue Bug được tạo ở B9 và B10 khi đã đủ bằng chứng. Repo chỉ ghi key sau khi issue đã tồn tại.
- **File:** Không có file trong repo. Hướng dẫn điền trường Jira sẽ ghi vào `TESTING.md` §13 ở B5.
- **Kiểm chứng:** Mở được một issue Bug có đủ trường bắt buộc. Người duyệt xác nhận.
- **Hoàn tất:** Có URL Jira, danh sách trường và tên trạng thái để dùng ở B5 và B8.

### B4. S7: Bảo vệ tab `Bug List` và `Run History`

- **Việc:**
  - Thêm hai tên tab vào `reserved_tabs`.
  - Mở rộng test reserved tab cho cả ba nguồn: registry, snapshot/state và pending.
  - Thêm test: sync không ghi vào hai tab này dù workbook đã có dữ liệu ở đó.
  - Cập nhật rule.
- **File:** `config/naming-rules.json`; `tests/test_config_contracts.py` (assert ở [dòng 245-246](../../tools/testcase-workflow/tests/test_config_contracts.py#L245-L246)); `tests/test_sheets_sync.py` (mở rộng test ở [dòng 406](../../tools/testcase-workflow/tests/test_sheets_sync.py#L406)); `.agents/rules/testcase_workflow_rules.md` (§3 Common Invariants, bảng §4).
- **Kiểm chứng:** Chạy checklist §5. Test mới fail khi chưa thêm tên vào `reserved_tabs` và pass sau khi thêm.
- **Hoàn tất:** Testcase trỏ vào hai tab bị từ chối trước lần ghi Sheets đầu tiên. Fake client không nhận lệnh ghi nào vào hai tab.

### B5. S3: Cột `Bug ID` và tab `Bug List` (code và tài liệu)

- **Việc:**
  - Theo D10, đặt cột `Bug ID` ngoài vùng `detail_mapping` để người dùng nhập tay.
  - Thêm hai test:
    - Cập nhật dòng testcase vẫn giữ ô `Bug ID`.
    - Tab mới nhân bản từ tab mẫu không mang theo `Bug ID` của tab mẫu.
  - Chốt bốn điểm: schema `Bug List` (D9), cách ánh xạ trạng thái Jira (D8), chỗ đặt công thức `COUNTIFS` (D11), định dạng link Jira.
  - Viết lại `TESTING.md` §13 theo luồng Jira → `Bug List` → PR `bug` → retest.
- **File:** `tests/test_sheets_rows.py`, `tests/test_sheets_client.py` (ca nhân bản tab), `TESTING.md`, `tools/testcase-workflow/README.md`, `docs/notes/production_test_automation_guide.md`. Không đổi `sheets.json` nếu `Bug ID` nằm ngoài vùng map.
- **Kiểm chứng:** Chạy checklist §5. Kết quả dry-run cô lập không đổi so với sau B2.
- **Hoàn tất:** Test pass. Tài liệu mô tả đủ cột và cách nhập tay. Việc tạo tab trên workbook thật nằm ở B8.

### B6. S4: Writer `Run History`

- **Việc:**
  1. Thêm module `tcworkflow/sheets/run_history.py` với hai phần.
     - **Đọc artifact:**
       - Đọc `results.json` từ các artifact đã tải.
       - Giới hạn kích thước file và kiểm kiểu dữ liệu. File sai cấu trúc bị bỏ qua và ghi lý do.
       - Đối chiếu `run_id`/`run_attempt` trong artifact với thông tin của sự kiện.
       - Chia workbook theo tên artifact: backend và live-contract thuộc API, frontend và playwright thuộc Screen.
       - Đếm Passed/Failed/Blocked, liệt kê ID fail và ID thiếu (D13), rồi tạo một dòng cho mỗi workbook.
     - **Ghi:** đọc cột khóa `(run_id, attempt)`. Đã có khóa thì bỏ qua. Chưa có thì gọi `append(..., raw=True)`, sau đó đọc lại để xác nhận. Bắt buộc `raw=True` vì `append` mặc định là `USER_ENTERED`, khi đó một chuỗi từ artifact bắt đầu bằng `=` sẽ thành công thức.
  2. Thêm lệnh con `workflow.py run-history`. Lệnh nhận thông tin sự kiện qua tham số hoặc biến môi trường, và có chế độ chỉ in dòng sẽ ghi.
  3. Thêm workflow `.github/workflows/testcase-run-history.yml`:
     - Kích hoạt bằng `on: workflow_run` với `workflows: ["Testcase workflow"]` và `types: [completed]`.
     - Quyền chỉ gồm `actions: read` và `contents: read`.
     - Dùng `environment: testcase-sheets` và không đặt `concurrency`.
     - Tải artifact bằng `run-id` vào `$RUNNER_TEMP`, giải mã key giống `sheets-sync`.
     - Bỏ qua lượt `cancelled` và ghi vào job summary.
     - Chỉ ghi khi biến repo cho phép (D18).
  4. Theo D13, thêm chế độ ghi file JSON cho `validate_results.py` (ví dụ `--summary-out <file>`). File luôn được ghi, kể cả khi thiếu ID hoặc artifact hỏng, và gồm: tập ID kỳ vọng kèm workbook (lấy từ registry của chính lượt chạy), ID thiếu, ID fail và lỗi validation. Exit code giữ nguyên. Bước kiểm trong `test-result-summary` ghi file này vào artifact `testcase-result-summary` với `if: always()`. Nếu lượt chạy không có artifact này (job bị huỷ hoặc chưa chạy), writer ghi `Thiếu tóm tắt` cùng các artifact thiếu, không suy ra ID thiếu và không suy ra `Passed`.
  5. Sửa tài liệu: câu về publish trong `AGENTS.md`, rule §3, README của tool và hướng dẫn vận hành.
- **File:**
  - Code mới: `tcworkflow/sheets/run_history.py` (tối đa khoảng 350 dòng), `.github/workflows/testcase-run-history.yml`, `tests/test_sheets_run_history.py`.
  - Code sửa: `workflow.py`; `validate_results.py` và `tests/test_registry_loader.py` (chế độ ghi tóm tắt, phải chạy được với `python -S`); `.github/workflows/testcase-workflow.yml` (theo D13); `tcworkflow/registry/results.py` (nếu cần hàm đọc không ném lỗi, chỉ dùng stdlib); `tests/test_config_contracts.py`; `tests/helpers/fake_sheets.py` (nếu cần).
  - Tài liệu: `AGENTS.md`, `.agents/rules/testcase_workflow_rules.md`, `tools/testcase-workflow/README.md`, `docs/notes/production_test_automation_guide.md`.
- **Kiểm chứng:**
  - **Test fixture:**
    - Lượt pass, và lượt fail khi gate fail.
    - Thiếu artifact, JSON hỏng, file quá lớn, `run_id` lệch.
    - Có và không có artifact `testcase-result-summary`; tóm tắt liệt kê ID thiếu khi validator trả lỗi.
    - Chạy lại cùng khóa không thêm dòng, còn attempt mới thì thêm dòng.
    - Hai khóa khác nhau ghi xen kẽ vẫn còn đủ dòng.
    - Lượt `cancelled` bị bỏ qua.
    - Chuỗi giống công thức (ví dụ `=HYPERLINK(...)`) được ghi nguyên văn.
  - **Test cấu hình:**
    - Workflow mới có `workflow_run` và environment, quyền tối thiểu, không có `concurrency` hay `pull_request_target`.
    - `secrets.GCP_SA_KEY_BASE64` chỉ xuất hiện trong job có `environment: testcase-sheets`.
    - Test hiện có cho `sheets-sync` vẫn pass.
  - Chạy `actionlint` cho YAML và checklist §5.
- **Hoàn tất:** Test pass trên PR. Lượt chạy thật chỉ kiểm được sau khi merge (D18) và thuộc B8.

### B7. S2: Template PR và check PR sửa bug

- **Việc:**
  1. **Template:** Thêm `.github/pull_request_template.md`, dựa trên template bắt buộc ở project_rules §3.2 và thêm hai mục:
     - `## Loại thay đổi`.
     - `## Bug`: Jira Bug, root cause, cách sửa, ID test hồi quy, evidence trước và sau khi sửa.

     Sửa project_rules §3.2 cho cùng nội dung (D16).
  2. **Script check:** Thêm `.github/scripts/check_bug_pr.py`, chỉ dùng stdlib.
     - Đọc `PR_TITLE`, `PR_BODY` và `PR_LABELS` từ biến môi trường.
     - PR được coi là sửa bug khi khai báo `Bug fix`, hoặc tiêu đề có dạng `fix:`/`fix(scope):`.
     - PR sửa bug phải có label `bug`, key khớp `AGRI-\d+` trong mục Bug và đủ các mục con.
     - PR có label `bug` mà không khai báo `Bug fix` được xử lý theo D14.
  3. **Test:** Thêm `.github/scripts/test_check_bug_pr.py`.
  4. **Workflow:** Thêm `.github/workflows/bug-fix-pr.yml` (tên tạm).
     - Chạy trên `pull_request` với `types: [opened, edited, reopened, synchronize, labeled, unlabeled]`.
     - Quyền `contents: read`, không lọc theo path.
     - Truyền tiêu đề, body và label qua `env`.
  5. **Sau merge (người dùng làm):** Thêm job vào required checks của ruleset `main` và gỡ label `bug` khỏi #94.
- **File:** `.github/pull_request_template.md`, `.github/scripts/check_bug_pr.py`, `.github/scripts/test_check_bug_pr.py`, `.github/workflows/bug-fix-pr.yml`, `.agents/rules/project_rules.md`.
- **Kiểm chứng:**
  - Chạy `python -m unittest discover -s .github/scripts -p 'test_*.py'` và `actionlint`.
  - **Ca test:**
    - PR tính năng có commit `fix` nhưng khai báo loại khác `Bug fix` thì pass.
    - Tiêu đề `fix(api): AGRI-1 …` không có label thì fail.
    - Khai báo `Bug fix` đủ label, key và mục con thì pass.
    - Thiếu key hoặc thiếu mục con thì fail.
    - Body chứa chuỗi giống lệnh shell không bị thực thi.
  - **Trên PR thật sau merge:** sửa body hoặc label tạo ra lượt check mới.
- **Hoàn tất:** Check chạy trên mọi PR và nằm trong required checks. #94 không còn label `bug`.

### B8. Rollout live

- **Điều kiện:**
  - B4–B7 đã lên `main`.
  - Người dùng cho phép ghi từng workbook chính.
  - Không trùng lượt `sheets-sync`.
- **Việc:**
  1. Đọc header các tab chi tiết và các cột còn trống (chỉ đọc).
  2. Thêm header `Bug ID` vào tab mẫu (`Template`, `WEB-DIAG-01 Diagnosis`) và các tab đã có.
  3. Theo D11 và D12, tạo trên mỗi workbook tab `Bug List` (header, `COUNTIFS`) và tab `Run History` (header).
  4. Theo D18, để biến ghi tắt cho lượt chạy thật đầu tiên, đối chiếu các dòng writer in trong job summary, rồi mới bật `AGRIVISION_WRITE_RUN_HISTORY` và chờ lượt kế tiếp.
- **File:** Không có file trong repo. Kết quả đọc lại ghi vào README AGRI-145.
- **Kiểm chứng:**
  - Đọc lại qua Sheets API: hai tab tồn tại và header đúng.
  - Dòng `Run History` khớp `run_id`, attempt, conclusion và SHA của lượt chạy thật.
  - Lượt `sheets-sync` kế tiếp trên `main` không làm đổi `Bug List`, `Run History` và cột `Bug ID` (so dữ liệu trước và sau).
  - Không có dòng dữ liệu mô phỏng.
- **Hoàn tất:** Mỗi workbook chính có hai tab mới và ít nhất một dòng `Run History` từ lượt chạy thật.

### B9. S5: Ghi bù bug lịch sử

- **Việc:**
  - **Khảo sát (không bị D6 chặn):** xác định mảng (API, Screen hay công cụ) của từng mục. Kết quả trả lời D6.
  - Với từng mục "Ghi bù" ở [đặc tả 2.5](../reports/AGRI-145/bug_reporting_spec.md#25-bug-và-lỗi-thực-tế-đang-nằm-ở-đâu), đọc lại PR và commit liên quan. Riêng `d7627b0` và `0dbc876`, xác minh lại triệu chứng trên revision cũ.
  - Nếu đủ căn cứ: nhóm tạo Jira Bug rồi thêm dòng vào `Bug List`. Dòng ghi ngày theo commit/PR, không có run ID, và không thêm dòng `Run History`.
  - Nếu không đủ căn cứ: ghi lý do vào README và không tạo issue.
  - Triage lỗi 503 của `API-PRED-GUEST-01` bằng cách đối chiếu lịch sử `live-contract` quanh ngày 2026-11-30. Nếu là lỗi môi trường thì chỉ ghi chú.
  - Gắn label `bug` cho PR lịch sử theo D15.
- **File:** Bảng kết quả trong README AGRI-145. Không có code.
- **Kiểm chứng:** Mỗi dòng `Bug List` có key mở được và link PR/commit đúng. `COUNTIFS` khớp số dòng khi đọc lại.
- **Hoàn tất:** Mỗi mục "Ghi bù" hoặc đã có trong `Bug List` kèm key, hoặc có ghi lý do không ghi bù.

### B10. S5: Chạy trọn chu trình với lỗi 429

- **Điều kiện:** B8 đã xong, tức writer, check PR và `Bug List` đều đang chạy thật.
- **Việc:**
  1. **Tái hiện:** Chạy trên `main` bằng Docker stack với tài khoản có nhiều bản ghi `/history`. Ghi lại giới hạn nào trả 429 (F10), SHA và môi trường.
  2. **Jira:** Nhóm tạo Jira Bug.
  3. **Nhánh:** Tạo `AGRI-<key>-<mô tả>` từ `main`.
  4. **Commit 1:** Thêm test hồi quy tái hiện lỗi, cùng testcase mới trong registry (ID chốt lúc làm) và group runner tương ứng.
  5. **PR:** Mở PR theo template `Bug fix`, gắn label `bug`. CI fail và `Run History` có dòng `Failed`.
  6. **Commit 2:** Sửa theo nguyên nhân đã xác định. CI pass và `Run History` có dòng `Passed` của cùng PR.
  7. **Merge:** Reviewer đúng mảng duyệt rồi merge.
  8. **Retest:** Chạy lại trên `main`. Đóng Jira và chuyển `Bug List` sang trạng thái đóng.
- **File (dự kiến, chốt sau khi tái hiện):**
  - Frontend: `frontend/src/components/common/PrivateImage.tsx`, `frontend/src/views/HistoryPage.tsx`; test hồi quy mở rộng `frontend/tests/component/views/PrivateHistoryImage.test.tsx`.
  - Registry: `tools/testcase-workflow/config/cases/screen.json`, `tools/testcase-workflow/config/test-groups.json`.
  - Chỉ khi sửa phía backend: `backend/src/AgriVision.API/Middleware/StorageTrafficLimits.cs` và test API.
  - Tài liệu theo key Bug: `docs/reports/<key Bug>/README.md`, `docs/task-logs/<key Bug>/<key Bug>-<chủ đề>.md`.
- **Kiểm chứng:**
  - Chạy Vitest đầy đủ, `workflow.py run screen` và kiểm coverage frontend.
  - CI đủ hai lượt (fail rồi pass), và tái hiện lại trên bản đã sửa.
  - Nếu sửa backend: chạy `dotnet test` cho API với filter thông thường.
- **Hoàn tất:** Tiêu chí 1 và phần Screen của tiêu chí 2 đạt, có link Jira, run và PR.

### B11. Đóng đợt

- **Việc:** Chạy lại checklist đầy đủ và đánh dấu từng tiêu chí ở mục 5 kèm bằng chứng. Thêm mục task log tổng kết; các mục của từng PR đã được ghi ở bước tương ứng.
- **File:** `docs/reports/AGRI-145/README.md`, `docs/task-logs/AGRI-145/AGRI-145-testcase-workflow.md`.
- **Kiểm chứng:** Lệnh và kết quả là của lượt chạy mới. Ghi rõ phạm vi chưa chạy hoặc bị chặn.
- **Hoàn tất:** Cả 9 tiêu chí đều có bằng chứng, hoặc ghi lý do chưa đạt.

## 5. Ánh xạ tiêu chí nghiệm thu (đặc tả mục 5)

| # | Tiêu chí | Bước | Bằng chứng cần có |
|---|---|---|---|
| 1 | Bug thật đi đủ chu trình Jira → `Failed` trên `Run History` → PR `bug` → retest `Passed` → `Bug List` đóng | B3, B6–B8, B10 | Key Jira; run fail và run retest; PR có label và mục Bug; dòng `Bug List` đóng |
| 2 | Mỗi workbook có `Bug List` với bug thật; `Run History` có lượt `Failed` trên PR và retest `Passed` của cùng PR | B8, B9, B10 | Đọc lại hai workbook (xem D6, D7) |
| 3 | Sync không ghi đè `Bug List`, `Run History` chỉ được thêm dòng, có test tương ứng | B4, B6, B8 | Test trong `test_sheets_sync.py`, `test_config_contracts.py`, `test_sheets_run_history.py`; đọc lại trước và sau `sheets-sync` |
| 4 | PR sửa bug sau rollout khai báo đủ; check nhận diện tiêu đề `fix` và chạy lại khi sửa PR | B7, B8 | Test script; lượt check trên PR thật |
| 5 | Check nằm trong required checks; PR tính năng có commit `fix` vẫn qua | B7 | Ruleset do người dùng xác nhận; ca test tương ứng |
| 6 | `Run History` ghi qua `workflow_run` với environment; job PR không đọc được secret | B6, B8 | Test cấu hình YAML; log lượt writer thật |
| 7 | Ghi cả khi gate fail; thiếu artifact được ghi rõ; chạy lại không trùng; có test đồng thời | B6, B10 | Test fixture; dòng `Failed` thật |
| 8 | Workbook chính không có dữ liệu giả | B8–B10 | Đọc lại; không dùng fixture trên workbook chính |
| 9 | Chạy lại `compileall`, unittest, dry-run cô lập và các runner bị ảnh hưởng | Mọi bước có code, B11 | Lệnh và kết quả của lượt mới |

## 6. Mâu thuẫn, thiếu bằng chứng và điểm cần quyết định

Cột "Đề xuất" là gợi ý, chưa phải quyết định.

| # | Nội dung | Chặn | Đề xuất |
|---|---|---|---|
| D1 | Yêu cầu lập plan nói 6 quyết định, nhưng đặc tả 4.1 có 7. Quyết định 7 (mỗi workbook một tab `Run History`, ghi qua `workflow_run`) đã được chốt nên là đầu vào của S4 và mục 4.2. | Không chặn | Dùng cả 7 quyết định. |
| D2 | S6 muốn giữ Viewpoint ở #95 và tách registry thành PR riêng, nhưng `216605a` nằm trên `83ef92f` (F1). | **Đã chốt 2026-12-07:** merge PR registry trước (B1), rồi đưa #95 lên `main` (B2). | Cần người dùng đồng ý riêng nếu B2 phải đổi lịch sử (force-push). |
| D3 | S6 chuyển guard `AA:AS` sang PR riêng trong khi gác Bug Log `AA:AS`. Workbook chính không có dữ liệu ở `AA:AS` ([đặc tả 2.4](../reports/AGRI-145/bug_reporting_spec.md#24-google-sheets-chỉ-đọc-ngày-2026-12-07)). | **Đã chốt 2026-12-07:** gác guard cùng Bug Log. B1 không kèm guard; B2 gỡ guard và test của guard. | Gác guard cùng Bug Log, trừ khi nhóm còn dùng `AA:AS` trên tab mẫu. |
| D4 | Đặc tả chưa nói code của S3, S4 và S7 nằm ở PR nào (S2 thuộc B7, #104). | **Đã chốt 2026-12-07:** B4–B6 trên #95 sau B2; B7 là PR riêng (#104). | Theo bảng chia PR ở mục 3. |
| D5 | Lỗi 429 có hai nguồn khả dĩ (F10). README AGRI-145 lại ghi lỗi này nằm ngoài phạm vi AGRI-145. | B10 | Tái hiện trước. Sửa trên nhánh và PR mang key Bug riêng, reviewer theo mảng được sửa. |
| D6 | Tiêu chí 2 cần bug thật trên cả hai workbook. Các mục ghi bù đã biết thiên về UI và công cụ: lỗi 429 và ảnh preview thuộc Screen, TRX là lỗi công cụ. Chưa xác minh #65, #86, #87, #89 thuộc mảng nào. | Nghiệm thu tiêu chí 2 (không chặn B9) | Trả lời bằng phần khảo sát đầu B9. Nếu workbook API không có bug thật thì ghi rõ, không tạo bug cho đủ số. |
| D7 | Tiêu chí 2 không nói lượt `Failed` trên PR phải có ở mỗi workbook hay chỉ cần ở một. Nếu test hồi quy 429 chạy bằng Vitest thì chỉ Screen có dòng `Failed`. | B10 | Hỏi lại người đặt tiêu chí. |
| D8 | Chưa có URL Jira và tên trạng thái Bug. Tiêu chí 1 dùng `Closed`, trong khi workflow Jira có thể đặt tên khác. | **Đã chốt 2026-12-08:** `Status` ghi đúng tên trạng thái của Jira; link `https://phamtan.atlassian.net/browse/AGRI-XXX`. | Lấy thông tin ở B3. `Bug List` ghi đúng tên trạng thái của Jira. |
| D9 | S3 nói `Bug List` có khoảng 11 cột nhưng chỉ kể tên 10 cột. | **Đã chốt 2026-12-08:** 11 cột `A:K` (danh sách ở `TESTING.md` §13.1). | Chốt danh sách cột. |
| D10 | Chưa biết vị trí cột `Bug ID`: tab thật rộng hơn vùng map (F5), và chưa rõ cột `N:O` (API), `L:R` (Screen) đang chứa gì. | **Đã chốt 2026-12-08:** đọc header chỉ đọc, `N` (API) và `L` (Screen) đang trống; `Bug ID` đặt ở hai cột này, header dòng 13. | Đọc header (chỉ đọc), rồi đặt `Bug ID` ở cột trống đầu tiên ngoài vùng map. |
| D11 | Chưa rõ đặt `COUNTIFS` ở tab tổng quan hay ở đầu tab `Bug List`. Tab tổng quan do `summary.py` quản lý và có thể bị chèn dòng. | **Đã chốt 2026-12-08:** theo đề xuất, `COUNTIFS` ở dòng 2–3 của `Bug List`. | Đặt ở đầu tab `Bug List`, không đổi `summary.py`. |
| D12 | Chưa rõ ai tạo tab `Bug List`, `Run History` và header của chúng. | **Đã chốt 2026-12-08:** theo đề xuất. | Tạo tay một lần ở B8. Writer báo lỗi rõ khi thiếu tab hoặc header, không tự tạo. |
| D13 | Chưa rõ "ID thiếu" so với tập nào. Writer chạy code của `main`, có thể khác registry của PR. | **Đã chốt 2026-12-08:** theo đề xuất; thiếu tóm tắt thì `Missing IDs` ghi chưa xác định. | Cho `test-result-summary` upload kết quả validator với `if: always()` để writer đọc. Nếu thiếu tập này thì ghi theo artifact hoặc job. |
| D14 | Chưa rõ check báo lỗi hay chỉ cảnh báo khi PR có label `bug` mà không khai báo `Bug fix` (trường hợp #94). | **Đã chốt 2026-12-07:** báo lỗi. | Báo lỗi, để label và khai báo luôn khớp nhau. |
| D15 | Chưa rõ có gắn label `bug` cho PR sửa lỗi cũ (#86, #87, #89, #90) không. #64 là PR trộn với tính năng. | B9 | Chỉ gắn cho PR chỉ sửa lỗi. Với #64, link từ Jira và không gắn label. |
| D16 | Template PR mới phải khớp template bắt buộc ở project_rules §3.2. | **Đã chốt 2026-12-07:** sửa cả hai trong cùng PR. | Sửa cả hai trong cùng PR. |
| D17 | Chưa quyết giữ hay gỡ tài liệu và ảnh nghiệm thu Bug Log trên workbook thử. | **Đã chốt 2026-12-08:** giữ tài liệu và hai ảnh, ghi rõ đã gác và đó là dữ liệu mô phỏng. | Giữ, ghi rõ đã gác và đó là dữ liệu mô phỏng. |
| D18 | `workflow_run` chỉ chạy theo file workflow trên nhánh mặc định, và environment chỉ cho `main`. Vì vậy writer chỉ kiểm thật được sau merge, và ghi thẳng vào workbook chính. | **Đã chốt 2026-12-08:** biến repo `AGRIVISION_WRITE_RUN_HISTORY`. | Thêm biến repo riêng để bật ghi. Lượt đầu chỉ in dòng sẽ ghi; đối chiếu xong mới bật. |
| D19 | Đọc rồi mới `append` là hai thao tác tách rời. Nếu chạy lại writer khi lượt trước chưa xong, hai lượt cùng khóa có thể tạo dòng trùng. Khóa khác nhau không bị ảnh hưởng. | **Đã chốt 2026-12-08:** theo đề xuất. | Chấp nhận và ghi rõ giới hạn. Khi đọc lại thấy trùng thì báo trong job summary. |
| D20 | Check PR chạy code của chính PR, nên PR có thể sửa script để qua. Đây là giới hạn chung của mọi check CI. | B7 | Reviewer kiểm kỹ thay đổi trong `.github/`, và ghi giới hạn này vào tài liệu. |
| D21 | Bằng chứng lỗi 503 chỉ có trong state local, vốn bị Git ignore. | B9 | Triage theo B9. |
| D22 | Repo chưa có biến môi trường đổi đường dẫn state, nên dry-run cô lập phải dùng script ngoài repo. | Không chặn | Giữ cách hiện tại. |

## 7. Ngoài phạm vi

- Bug Log `AA:AS`, công thức `REDUCE`/`LAMBDA`/`INDIRECT` và mốc publish `AL1:AM2`: đã gác theo S6. Workbook thử giữ nguyên.
- Workbook Viewpoint: chỉ ngừng sync. Không xóa nếu người dùng chưa xác nhận riêng.
- Deploy ứng dụng, smoke sau deploy và nightly.
