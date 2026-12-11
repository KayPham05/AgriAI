# AGRI-145 — Đặc tả hiện trạng ghi nhận bug (trước khi sửa)

- **Kiểm lúc:** 2026-12-07 20:28 +07:00 · **Nhánh:** `AGRI-145-bug-reporting` tại `feb8e78` (local, chưa push) · **PR:** [#95](https://github.com/KayPham05/AgriAI/pull/95) tại `6bda94a`
- **Mục đích:** Ghi lại hiện trạng đã kiểm, so với yêu cầu của giảng viên, để chốt phạm vi sửa. Tài liệu này không phê duyệt thiết kế.
- **Kết luận:** Workflow chưa đáp ứng yêu cầu. Luồng publish CI hiện tại không đưa kết quả `Failed`/`Blocked` lên Sheets. Workbook chính chưa có Bug Log; chưa xác minh được hồ sơ Jira Bug thật có đủ liên kết fail → sửa → retest. Các PR sửa lỗi được liệt kê ở mục 2.5 chưa có label `bug`.
- **Quyết định:** Đã chốt 12 câu hỏi về phạm vi ngày 2026-12-07 và câu 13 (D17) ngày 2026-12-08 ([mục 4.1](#41-quyết-định-đã-chốt-2026-12-07)).

## 1. Yêu cầu của giảng viên

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| R1 | Code phải có bug được ghi nhận. Toàn `Passed` mà không có lịch sử bug thì không đạt. | "sao k có bug nào", "code phải có bug chớ" |
| R2 | Bug phải được report ở một nơi xác định, giống task Jira khi đi làm. | "có bug rồi report bug đó ở đâu", "đi làm thường có task jira" |
| R3 | Bug sửa trong code thì PR phải có tag `bug` và có mô tả. | "nếu bug sửa ở code thì em phải có tag ở PR là bug, có mô tả" |
| R4 | Truy lại được chuỗi fail → sửa → retest. | Suy ra từ R1–R3 và mục tiêu của PR #95 |
| R5 | Viewpoint: giảng viên cho bỏ. | "bỏ cái đó đi em" |

## 2. Hiện trạng đã kiểm

### 2.1 Git và PR

| Mục | Hiện trạng |
|---|---|
| Nhánh local | `feb8e78` = merge `origin/main` (`0dfcff1`) vào nhánh, đi trước `origin/AGRI-145-bug-reporting` 41 commit và **chưa push**. Working tree có `HANDOFF.md` và tài liệu này chưa track. |
| PR #95 | `OPEN`, `mergeable=CONFLICTING` (`DIRTY`), `REVIEW_REQUIRED`, **không có label**. Các check ở `6bda94a` đều đạt, `sheets-sync` bị skip vì đây là sự kiện PR. |
| Phạm vi diff | 57 file, +2593/−3698, gồm 5 commit trộn nhiều việc: gom registry (`api_follow_up.json` tách thành 4 shard), ngừng dùng Viewpoint, guard Bug Log, mốc publish và viết lại tài liệu. Mô tả PR ghi "Diff chỉ gồm luồng bug reporting", không đúng với diff. |
| Số test trong mô tả PR | PR ghi `173/173`. Lượt chạy hôm nay trên `feb8e78` là **165/165**, và số method test tĩnh ở `6bda94a` cũng là 165. Cần sửa lại mô tả. |
| Draft PR #94 | Diễn tập một assertion cố ý fail, nhưng lại mang label `bug`. Đây là PR duy nhất của repo có label này. |

### 2.2 Registry và kiểm tra cục bộ (chạy lại trên `feb8e78`)

| Phạm vi | Kết quả |
|---|---|
| Registry | 128 ca. API có 86 ca trên 19 tab (84 `dotnet`, 1 `health`, 1 `guest_prediction`), nằm trong 5 shard. Screen có 42 ca trên 10 tab (2 `vitest`, 40 `playwright`). Manual E2E có 10 ca, nằm ngoài registry. |
| `python -m compileall -q tools/testcase-workflow` | exit 0 |
| `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py'` | `Ran 165 tests` · `OK` |
| `python tools/testcase-workflow/workflow.py sync --dry-run` | exit 0, `case_count=128`, `deprecated_ids=["VP-API-01"]`. Dry-run báo 82 `add` / 46 `unchanged` vì state local chỉ có 47 ca cũ. Con số này **không** phản ánh thay đổi thật trên Sheets. Đối chiếu bổ sung ngày 2026-12-07 với state rỗng cô lập và `AGRIVISION_CASES_BEFORE_SHA=0dfcff11a6a4a83ab74b6a84da109aa82c6c8c94` cho kết quả 128 `unchanged`, `deprecated_ids=["VP-API-01"]`. Biến này chỉ nhận SHA đủ 40 ký tự; SHA rút gọn bị báo `Invalid previous push commit SHA`. Repo chưa có biến môi trường đổi đường dẫn state, nên lượt đối chiếu dùng script ngoài repo trỏ `registry_state.STATE` tới thư mục tạm. State thật trong `.cache/` không bị thay đổi. |
| State local (bị Git ignore) | `latest_results` có 130 `Passed` và 1 `Failed`: `API-PRED-GUEST-01` trả `HTTP 503` lúc 2026-11-30 10:02 UTC. Chưa có bằng chứng triage trong các nguồn đã kiểm; chưa xác minh được nơi ghi nhận khác. |
| **Chưa chạy** | `dotnet test`, Vitest, Playwright, live HTTP và CI trên `feb8e78` (do chưa push). |

### 2.3 CI: vì sao luồng publish hiện tại không đưa kết quả fail lên Sheets

1. `test-result-summary` chạy [`validate_results.py`](../../../tools/testcase-workflow/validate_results.py). Script trả mã lỗi khi có ca `Failed`/`Blocked`, thiếu kết quả hoặc artifact không hợp lệ; với tập ID bắt buộc, mọi kết quả khác `Passed` đều làm validation không đạt.
2. `testcase-gate` chỉ thành công khi mọi job đều `success`.
3. `sheets-sync` chạy với điều kiện `success() && ref == main && opt-in` ([testcase-workflow.yml:260-265](../../../.github/workflows/testcase-workflow.yml)).
4. **Hệ quả trong luồng CI này:** một ca fail làm gate không đạt và job `sheets-sync` không publish lượt đó. Điều này không bảo đảm các cột `Failed`/`Blocked` trên dashboard luôn bằng 0: nhập tay hoặc sync local được phép vẫn có thể ghi trạng thái khác, và `Manual E2E` được bảo vệ khỏi sync tự động. Lượt publish tiếp theo cập nhật kết quả hiện tại, không tạo lịch sử từng lượt chạy.
5. Diễn tập trên Draft PR #94 (`WEB-PRED-01` fail rồi pass) cho kết quả `sheets-sync=skipped` ở cả hai lượt. Vì cả hai đều là sự kiện PR, điều kiện `ref == main` đã đủ để skip; diễn tập này không tách riêng được tác động của gate đến publish. Bằng chứng fail/retest được dẫn từ artifact, log Actions và dòng diễn tập trên workbook thử; không được ghi vào bảng kết quả của workbook chính.

### 2.4 Google Sheets (chỉ đọc, ngày 2026-12-07)

| Workbook | Hiện trạng |
|---|---|
| API chính (đuôi `gKkjsUg`) | `Report bug` có **86/86 `Passed`**, 0 Failed/Blocked/Not run, trên 19 tab chi tiết. Lần publish gần nhất từ CI run `47820138661`, SHA `0dfcff1`. Tab rộng nhất 15 cột, **không có vùng Bug Log**. Tên tab "Report bug" nhưng không chứa bug nào. |
| Screen chính (đuôi `b0DSCIQ`) | `Report` có **52/52 `Passed`** (42 Auto + 10 Manual). `Manual E2E` 10/10 `Passed`, chạy tay ngày 17–18/11 trên `89c40dd`. Tab rộng nhất 18 cột, không có Bug Log. Locale hiển thị `100,00%`, tức dấu phẩy thập phân. |
| API thử (đuôi `AAI`) và Screen thử (đuôi `aFwsM`) | Có Bug Log `AA:AS`, dashboard và mốc `AL1:AM2` (`2026-12-02T12:23:13+00:00 \| Thủ công`). Phần nghiệm thu chủ yếu là dữ liệu mô phỏng ("Fixture 1..5", "Dữ liệu tổng hợp để nghiệm thu"), thêm một dòng diễn tập CI và ghi nhận lịch sử 429 ở trạng thái "Chưa xác minh"; dòng lịch sử chưa phải bằng chứng tái hiện trên HEAD. Công thức viết theo locale `en_US`. |
| Viewpoint | Workbook lịch sử. PR #95 ngừng sync và đánh dấu `VP-API-01` là deprecated. |

### 2.5 Bug và lỗi thực tế: đang nằm ở đâu

| Lỗi | Nguồn bằng chứng | Nơi đang ghi nhận | Jira | PR / label |
|---|---|---|---|---|
| Thumbnail `/history` trả `429` khi có nhiều bản ghi | Chạy tay ngày 17–18/11 trên `89c40dd`. Trên HEAD, cơ chế gây lỗi vẫn còn: `/api/predictions/*` bị giới hạn 8 request đồng thời với `QueueLimit=0` ([StorageTrafficLimits.cs:20](../../../backend/src/AgriVision.API/Middleware/StorageTrafficLimits.cs)), trong khi [PrivateImage.tsx:18](../../../frontend/src/components/common/PrivateImage.tsx) tải tất cả ảnh cùng lúc. Khi bị từ chối, UI báo "Ảnh không còn khả dụng" và không cho thử lại. | Một đoạn văn trong [manual_e2e_test_cases.md:50](manual_e2e_test_cases.md), cộng một dòng "Chưa xác minh" trên Screen thử. Workbook chính vẫn ghi 10/10 `Passed`. | Chưa xác minh được key Jira; tài liệu chỉ ghi "follow-up Jira" | Chưa có. **Cần tái hiện.** |
| `API-PRED-GUEST-01` trả `HTTP 503` | State local, run `2111450f…`, ngày 2026-11-30 | Có trong state local bị Git ignore | Chưa xác minh | Chưa triage (có thể do môi trường AI) |
| Lá khỏe vẫn hiện "Khuyến nghị xử lý" | Commit `e0fbf50` | Chỉ có trong commit message | Không rõ | #100, label `enhancement` |
| Response 200 ngoài phạm vi phải là 502 | Commit `d804649` | Chỉ có trong commit message | Không rõ | #98, không label |
| Không tải được ảnh preview chẩn đoán khi đã đăng nhập | Commit `d7627b0` (có test integration) | Chỉ có trong commit message | Không rõ | #64, không label |
| TRX `FileExistsError` (lỗi công cụ test) | Commit `0dbc876`, có test hồi quy | README AGRI-145 | Không rõ | #90, không label |
| Các PR sửa lỗi khác | #65 (mở), #86, #87, #89 | Tiêu đề PR | Không rõ | Không label |

- `main` có **66 commit `fix(...)`** (9/2026: 5, 10/2026: 20, 11/2026: 32, 12/2026: 9). Trong repo, chỉ #94 mang label `bug`.
- Một phần các commit `fix` là phát hiện khi review trước lúc merge, không phải bug đã lọt lên `main`. Phân loại theo tiêu chí đã chốt (chỉ ghi bù bug đã lọt lên `main`):
  - **Ghi bù:**
    - Lỗi 429: quan sát trên `89c40dd`, đã nằm trong `main`.
    - PR sửa lỗi #65 (AGRI-209): lỗi có trên `main` từ PR #60, bản sửa chưa merge.
  - **Không ghi bù:** #86, #87, #89 (base `AGRI-199-initial-mobile-app` chưa vào `main`, `reactNative/` không có trên `origin/main`), `e0fbf50` (#100) và `d804649` (#98): hai commit này được phát hiện khi review chính PR đưa tính năng đó vào, trước khi merge.
    - Lỗi ảnh preview khi đã đăng nhập (`d7627b0`, #64): `c3a5543` thêm `next/image` cho ảnh preview trong `AnalysisResultCard.tsx` và `d7627b0` sửa sang `PrivateImage`, cùng nằm trong PR #64. `main` trước #64 (`b3b5d31`) hiển thị ảnh đã lưu bằng `PrivateImage` và `c3a5543` không phải tổ tiên của `b3b5d31`, nên lỗi không lọt lên `main`.
    - Lỗi TRX (`0dbc876`, #90): `_preserve_api_trx` do `aecf93f` thêm và `0dbc876` sửa, cùng nằm trong PR #90. Hàm chưa từng có trên `main` (`8180d8f`, trước #90), nên lỗi không lọt lên `main`.
  - `API-PRED-GUEST-01` (503): triage trước. Nếu là lỗi môi trường thì chỉ ghi chú, không tạo Bug.
- Chưa kiểm được Jira từ môi trường này. Cột "Jira" ghi "Không rõ" khi repo không có key Bug riêng.

### 2.6 Đối chiếu với yêu cầu

| Yêu cầu | Hiện trạng | Khoảng trống |
|---|---|---|
| R1 Có bug được ghi nhận | Sheet chính toàn `Passed`. Bug Log chỉ có trên workbook thử, chủ yếu là dữ liệu mô phỏng. | Chưa xác minh được hồ sơ bug thật có đủ liên kết fail → sửa → retest. Luồng publish CI chặn kết quả fail trước khi tới Sheets. |
| R2 Có nơi report bug | Bug Log tự dựng ở `AA:AS` trên từng tab, tính tổng bằng `REDUCE`/`INDIRECT`. Chưa triển khai trên workbook chính. | Chưa xác minh được Jira Bug liên quan hoặc nguồn hồ sơ chính được liên kết từ Sheet/PR; các workbook thử đang giữ bản ghi riêng. |
| R3 PR sửa lỗi có label `bug` và mô tả | 0 PR sửa lỗi thật có label. Không có `.github/pull_request_template.md` và không có mục Bug trong template PR. | Chưa có cơ chế bắt buộc khai báo PR sửa bug và kiểm label `bug`, key Jira cùng bằng chứng. |
| R4 Truy được fail → sửa → retest | Diễn tập có link artifact/log Actions và một dòng trên workbook thử; chưa xác minh lại khả năng truy cập artifact lịch sử hoặc chuỗi bằng chứng của bug thật. | Sheet không lưu lịch sử từng lượt chạy, và Result bị ghi đè. |
| R5 Viewpoint | Đã ngừng sync, `VP-API-01` deprecated. | Không còn: giảng viên cho bỏ, PR #95 đã làm đúng việc này. |

## 3. Tóm tắt vấn đề của PR #95

| Mức | Vấn đề | Tham chiếu |
|---|---|---|
| Blocker | Luồng publish CI phụ thuộc gate nên không đưa kết quả Failed/Blocked của lượt không đạt lên Sheets. | `sheets-sync` cần `testcase-gate` thành công |
| Blocker | Chưa xác minh được hồ sơ bug thật có đủ liên kết fail → sửa → retest; workbook chính chưa có Bug Log. | Mục 2.4, 2.5 |
| Blocker | PR đang conflict trên GitHub, bản merge chưa push, mô tả lệch với diff và số test. | Mục 2.1 |
| Major | Bug Log 19 cột đặt bên phải từng tab, phải nhân bản dòng giữa các tab và workbook. | [Kế hoạch cũ tại `6bda94a`](https://github.com/KayPham05/AgriAI/blob/6bda94a/docs/plans/AGRI-145-bug-reporting-plan.md) mục 1–2 |
| Major | Công thức `REDUCE`/`LAMBDA`/`INDIRECT` khó bảo trì, hỏng khi đổi tên tab, và lệch locale với workbook Screen chính. | [Nghiệm thu](bug_reporting_acceptance.md) |
| Major | 9 giá trị trạng thái trộn lẫn status, resolution và vị trí lưu. | Kế hoạch cũ mục 1 |
| Giới hạn thiết kế | Mốc publish là tùy chọn: không bật khi cả hai workbook chưa có marker, báo lỗi khi cấu hình một phần. Readback kiểm ID active, mỗi ID xuất hiện đúng một lần trong tab mong đợi và status; không kiểm toàn bộ nội dung hàng. Timestamp UTC có offset không tự nó là lỗi. | [publication.py tại `fc948ac`](https://github.com/KayPham05/AgriAI/blob/fc948ac/tools/testcase-workflow/tcworkflow/sheets/publication.py) |
| Minor | Vị trí `AA:AS` hardcode bằng 26/45. Tài liệu dàn trải. | [client.py:297-304 tại `fc948ac`](https://github.com/KayPham05/AgriAI/blob/fc948ac/tools/testcase-workflow/tcworkflow/sheets/client.py#L297-L304) |

## 4. Phạm vi sửa (đã chốt)

| # | Thay đổi | Đáp ứng |
|---|---|---|
| S1 | **Jira Bug là nguồn chính.** Mỗi bug là một issue loại Bug (`AGRI-XXX`) trong project `AGRI`, gồm: Summary, bước tái hiện, Expected/Actual, môi trường + SHA, Severity, Priority, Testcase ID và link evidence. Không bịa key: Sheet và PR chỉ ghi key sau khi issue đã được tạo trên Jira. | R2 |
| S2 | **PR sửa bug:** thêm `.github/pull_request_template.md` có mục Bug (Jira, root cause, cách sửa, ID test hồi quy, evidence trước và sau). Thêm trường bắt buộc `Loại thay đổi` trong template để khai báo `Bug fix` hoặc loại thay đổi khác. Check nhận diện PR sửa bug qua trường `Bug fix` và cả tiêu đề `fix:`/`fix(scope):` nếu có; không yêu cầu tiêu đề bắt đầu bằng `fix` vì repo dùng Jira key trong tiêu đề. PR sửa bug phải có label `bug`, key Jira và mục Bug đầy đủ. Check chạy lại khi PR được mở, mở lại, cập nhật commit, sửa tiêu đề/body hoặc thêm/gỡ label. Đặt check trong một workflow nhẹ riêng thay vì `ci.yml`, để sửa label hoặc body không chạy lại toàn bộ CI. Lúc lập đặc tả, ruleset `main` chỉ bắt buộc `ci-gate` và `testcase-gate`. Từ sau #104 (2026-12-08), ruleset `main_protection` bắt buộc cả `bug-fix-pr` và 1 approval, nên check này đỏ thì chặn merge. Đọc tiêu đề và body qua biến môi trường, không chèn `${{ }}` trực tiếp vào script. Chỉ nhận diện PR sửa bug theo khai báo cấp PR, không suy ra từ kiểu commit, vì PR tính năng như #100 cũng có commit `fix`. Check chỉ kiểm định dạng key `AGRI-\d+`; việc issue có thật và đúng loại Bug do reviewer xác nhận trên Jira. Gỡ label `bug` khỏi #94. | R3 |
| S3 | **Sheet** có thêm cột `Bug ID` trên mỗi dòng testcase (link Jira). **Mỗi workbook có một tab `Bug List`**: workbook API chứa bug API, workbook Screen chứa bug UI và Manual E2E. Bug ảnh hưởng cả hai thì có mặt ở cả hai với cùng key Jira; trạng thái theo Jira. Tab khoảng 11 cột (Bug ID, tiêu đề, testcase, Severity, Priority, Status, phát hiện, PR sửa, retest, evidence). `Bug List` ghi tay, dashboard tính bằng `COUNTIFS`. | R1, R2, R4 |
| S4 | **Tab `Run History`** trên mỗi workbook, chỉ thêm dòng, không sửa, ghi **cả lượt chạy trên PR lẫn `main`**. Mỗi dòng gồm: thời gian, PR/main, SHA, run và attempt, số Passed/Failed/Blocked, danh sách ID fail, và chỉ đếm ID thuộc workbook đó. Chi tiết ghi ở mục 4.2. Bảng testcase vẫn chỉ được ghi từ `main`. Gate vẫn chặn merge. | R1, R4 |
| S5 | **Chỉ ghi bù bug đã lọt lên `main`**, không bịa (danh sách ở mục 2.5). Làm trọn chu trình với lỗi 429: tái hiện → Jira → test hồi quy fail → sửa → retest pass → PR có label `bug`. Các lỗi lịch sử ghi ngày theo commit/PR, không tạo run ID giả. | R1, R4 |
| S6 | **Dọn PR #95:** push bản merge hoặc xử lý conflict. Giữ phần ngừng dùng Viewpoint (giảng viên đã cho bỏ) và ghi rõ trong mô tả PR. Tách phần gom registry và guard xóa `AA:AS` ra PR riêng. Gác lại Bug Log `AA:AS`, công thức `REDUCE` và mốc publish. Sửa mô tả PR (số test, phạm vi). | Khả năng merge |
| S7 | **Bảo vệ tab mới:** thêm `Bug List` và `Run History` vào `reserved_tabs` trong `naming-rules.json`, để `sync.py` không bao giờ ghi vào hai tab này. Chỉ writer ở mục 4.2 được thêm dòng vào `Run History`, đặt trong một module mới dưới `tcworkflow/sheets/`, gọi qua một lệnh con của `workflow.py`. Cập nhật `test_config_contracts.py`, `test_sheets_sync.py` và rule testcase workflow. | R1, R4 |

### 4.1 Quyết định đã chốt (2026-12-07)

| # | Câu hỏi | Quyết định |
|---|---|---|
| 1 | Report bug ở đâu? | **Jira.** Nhóm tạo được issue loại Bug trong project `AGRI`. |
| 2 | `Run History` ghi những lượt nào? | **Cả lượt chạy trên PR và `main`.** |
| 3 | Đặt `Bug List` ở đâu? | **Mỗi workbook một tab** (API và Screen). |
| 4 | Viewpoint? | **Bỏ như PR #95.** Giảng viên đã đồng ý cho bỏ. Giữ việc ngừng sync và deprecated `VP-API-01`. |
| 5 | Tiêu chí ghi bù? | **Chỉ bug đã lọt lên `main`.** Phát hiện khi review trong chính PR thì không tính. |
| 6 | Sửa hạ tầng (`naming-rules.json`, `sync.py`)? | **Duyệt sửa** theo S7, kèm test và rule liên quan ([quy tắc](../../../.agents/rules/testcase_workflow_rules.md) §3). |
| 7 | Đặt `Run History` ở đâu? | **Mỗi workbook một tab**, chỉ đếm ID của workbook đó, giống `Bug List`. Ghi qua `workflow_run` theo mục 4.2. |
| 8 | Tách PR #95 thế nào (D2 trong [kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md#6-mâu-thuẫn-thiếu-bằng-chứng-và-điểm-cần-quyết-định))? | **PR gom registry merge trước**, sau đó đưa #95 (giữ ngừng Viewpoint) lên `main`. Đổi lịch sử #95 cần đồng ý riêng. Chốt ngày 2026-12-07. |
| 9 | Giữ hay gác guard xóa `AA:AS` (D3 trong [kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md#6-mâu-thuẫn-thiếu-bằng-chứng-và-điểm-cần-quyết-định))? | **Gác guard** cùng Bug Log `AA:AS`. PR registry (B1) chỉ gồm `83ef92f`, không đổi `client.py`; guard và test của guard được gỡ ở B2. Chốt ngày 2026-12-07. |
| 10 | PR có label `bug` mà không khai báo `Bug fix` (D14 trong [kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md#6-mâu-thuẫn-thiếu-bằng-chứng-và-điểm-cần-quyết-định))? | **Check báo lỗi**, để label và khai báo luôn khớp nhau. Chốt ngày 2026-12-07. |
| 11 | Template PR mới và template ở project_rules §3.2 (D16)? | **Sửa cả hai trong cùng PR** (B7), nội dung giống nhau. Chốt ngày 2026-12-07. |
| 12 | Code của S3, S4 và S7 nằm ở PR nào (D4)? | **#95**, sau khi dọn ở B2: B4 (S7), B5 (S3) và B6 (S4) làm trên #95, đúng bảng chia PR ở mục 3 của kế hoạch. Chốt ngày 2026-12-07. |
| 13 | Giữ hay gỡ tài liệu và ảnh nghiệm thu Bug Log (D17)? | **Giữ** [tài liệu nghiệm thu](bug_reporting_acceptance.md) và hai ảnh, ghi rõ đã gác và đó là dữ liệu mô phỏng. B2 dựng lại #95 từ `main`, không đưa code của `fc948ac` vào. Chốt ngày 2026-12-08. |
| 14 | Các điểm còn mở của B6 (D12, D13, D18, D19 trong [kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md#6-mâu-thuẫn-thiếu-bằng-chứng-và-điểm-cần-quyết-định))? | **Theo đề xuất của kế hoạch.** Tab `Run History` và header tạo tay một lần, writer báo lỗi khi thiếu và không tự tạo. `test-result-summary` luôn cố ghi và upload tóm tắt validator (artifact `testcase-result-summary`), lỗi ghi hoặc upload chỉ cảnh báo và không chặn gate; thiếu tóm tắt thì không suy ra ID thiếu. Biến repo `AGRIVISION_WRITE_RUN_HISTORY` bật ghi, mặc định chỉ in dòng sẽ ghi. Chấp nhận rủi ro trùng dòng khi chạy lại cùng khóa đồng thời và báo trong job summary. Chốt ngày 2026-12-08. |
| 15 | Các điểm còn mở của B5 (D8–D11 trong [kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md#6-mâu-thuẫn-thiếu-bằng-chứng-và-điểm-cần-quyết-định))? | **Theo lựa chọn của người dùng.** `Status` trong `Bug List` ghi đúng tên trạng thái trên Jira, link dạng `https://phamtan.atlassian.net/browse/AGRI-XXX` (D8). `Bug List` có 11 cột `A:K`, header dòng 5, dữ liệu từ dòng 6 (D9). `Bug ID` nằm ở cột trống đầu tiên ngoài vùng map: `N` trên tab chi tiết API, `L` trên tab chi tiết Screen, header dòng 13 (D10). `COUNTIFS` đặt ở dòng 2–3 của chính tab `Bug List`, không đổi `summary.py` (D11). Chốt ngày 2026-12-08. |

Việc còn mở: người tạo và người được giao các Jira Bug do nhóm quyết định. Repo chỉ ghi key sau khi issue đã tồn tại.

### 4.2 Cách ghi `Run History`

| Vấn đề | Cách làm |
|---|---|
| Ai ghi | Một workflow riêng chạy trên sự kiện `workflow_run` khi "Testcase workflow" kết thúc. Workflow này chạy bằng code của nhánh mặc định, nên dùng được environment `testcase-sheets`, vốn chỉ cho phép nhánh `main`. Không ghi trực tiếp từ job của PR, vì environment sẽ từ chối. Không mở environment cho mọi nhánh, vì như vậy mọi PR đều đọc được key Service Account có quyền ghi workbook chính. |
| Lấy dữ liệu | Tải artifact của lượt chạy gốc bằng `run-id` với quyền `actions: read`. Lấy số PR, `head_sha`, `run_id`, `run_attempt` và `conclusion` từ sự kiện `workflow_run`. Với PR từ fork, số PR có thể trống; khi đó ghi head SHA. |
| Dữ liệu không tin cậy | Artifact của PR được coi là dữ liệu không tin cậy: chỉ đọc JSON, kiểm cấu trúc và kích thước, không chạy code hay lệnh từ nội dung artifact. |
| Thiếu kết quả | Thiếu artifact hoặc job chưa chạy thì ghi trạng thái lượt chạy cùng các ID thiếu. Không suy ra `Passed`, không bịa số kết quả. |
| Chống ghi trùng | Khóa `(run_id, attempt)` chỉ có một dòng trên mỗi workbook. Trước khi ghi, đọc cột khóa: đã có thì bỏ qua, chưa có thì thêm bằng `values.append`. Sau khi ghi, đọc lại để xác nhận. Attempt mới tạo dòng mới. |
| Chạy đồng thời | Mỗi lượt có khóa riêng nên không cần khóa toàn cục. Không dùng `concurrency` group cho writer, vì group chỉ giữ một job chờ và huỷ job chờ cũ hơn, làm mất dòng khi nhiều PR chạy cùng lúc. |
| Lượt bị huỷ hoặc chưa chạy xong | Chỉ ghi lượt có `conclusion` là `success`, `failure` hoặc `timed_out`. Lượt khác (`cancelled` vì lượt mới hơn của cùng PR thay thế, `action_required` khi PR từ fork chờ duyệt, `skipped`, `stale`, `startup_failure`, `neutral`) bị bỏ qua và ghi vào job summary. Lượt chờ duyệt giữ nguyên run ID và attempt sau khi được duyệt, nên một dòng ghi sớm sẽ chặn dòng thật. Đổi mặc định này nếu nhóm muốn giữ cả dòng `Cancelled`. |

## 5. Tiêu chí nghiệm thu đích

- [ ] Ít nhất một bug thật đi đủ chu trình: Jira Bug → lượt chạy `Failed` có trên `Run History` → PR sửa có label `bug` kèm mục Bug → retest `Passed` → `Bug List` ở trạng thái đóng của Jira, ghi đúng tên trên Jira (D8, ví dụ `Closed` hoặc `Done`), với đủ link.
- [ ] Mỗi workbook chính có `Bug List` chứa bug thật. `Run History` có ít nhất một lượt `Failed` trên PR, kèm lượt retest `Passed` của cùng PR.
- [ ] Sync không ghi đè `Bug List`, còn `Run History` chỉ được thêm dòng. Có test trong `test_sheets_sync.py`, và `test_config_contracts.py` kiểm `reserved_tabs`.
- [ ] Mọi PR sửa bug sau rollout đều khai báo `Bug fix`, có label `bug`, key Jira và mục Bug đầy đủ. Check nhận diện cả tiêu đề `fix:`/`fix(scope):` và chạy lại khi sửa tiêu đề/body hoặc thêm/gỡ label.
- [ ] Check PR sửa bug nằm trong required checks của ruleset `main`. PR tính năng có commit `fix` nhưng không khai báo `Bug fix` vẫn qua check.
- [ ] `Run History` được ghi qua `workflow_run` với environment `testcase-sheets`; không job nào của PR đọc được secret Sheets.
- [ ] `Run History` vẫn ghi khi test/gate fail; thiếu artifact hoặc job chưa chạy được ghi rõ cùng ID thiếu. Retry bước ghi cùng `(run_id, attempt)` không thêm dòng trùng, attempt mới thêm dòng mới. Có test cho retry và cho nhiều lượt chạy ghi gần như đồng thời.
- [ ] Không có dữ liệu giả trên workbook chính. Fixture chỉ nằm trên workbook thử.
- [ ] Chạy lại `compileall`, unittest, `sync --dry-run` (với state cô lập và `AGRIVISION_CASES_BEFORE_SHA`), cùng các runner bị ảnh hưởng. Ghi rõ phạm vi chưa chạy.
