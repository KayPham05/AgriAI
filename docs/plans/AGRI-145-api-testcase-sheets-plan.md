# AGRI-145 — Kế hoạch bổ sung API testcase lên Sheets

- **Trạng thái (2026-11-28 22:41 +07:00):** Code và finding F1–F4 đã được rà soát/sửa tiếp; **139/139** workflow tests, **3 lượt API mới × 294/294** pass, runner xuất **13** bản ghi. Còn CI PR, review/merge và publish CI trên main; chưa ghi live Sheets. Các đường dẫn phẳng bên dưới mô tả thiết kế ban đầu, cấu trúc hiện hành là `tcworkflow/`, `tests/`, `config/cases/`.
- **Phạm vi:** Thêm 10 ca API tự động có ưu tiên vào registry và Sheets, tái sử dụng `AgriVision.ApiTests`; bảo toàn Manual E2E.
- **Báo cáo:** [AGRI-145](../reports/AGRI-145/README.md). **Task log:** [AGRI-145-testcase-workflow.md](../task-logs/AGRI-145/AGRI-145-testcase-workflow.md).
- **Giới hạn lượt rà soát:** Chỉ đọc Sheets bằng scope `spreadsheets.readonly`. Không ghi Sheet, chạy workflow, chạy lại test ứng dụng, commit hoặc push.

## 1. Baseline đã đọc trực tiếp

| Nguồn | Hiện trạng được xác nhận |
|---|---|
| [API — Report bug](https://docs.google.com/spreadsheets/d/1BBHMgQMQMMFzrMlxzjRHDd73QATmPVUvqpf6gKkjsUg/edit#gid=0) | 4 ca Auto trên 2 tab: health 1, prediction 3; tổng ở dòng 7 |
| [Screen — Report](https://docs.google.com/spreadsheets/d/1p1CN5KM1PVFcYvPD_rvfziO8rxcYgljG56LUb0DSCIQ/edit#gid=0&range=A16:Q18) | 52 ca = 42 Auto + 10 Manual; 52 Passed theo bằng chứng đã lưu; 14 UI, 29 Function, 9 Validate |
| [Manual E2E](https://docs.google.com/spreadsheets/d/1p1CN5KM1PVFcYvPD_rvfziO8rxcYgljG56LUb0DSCIQ/edit#gid=145100) | 10 ID riêng biệt, không trùng ID trong registry; 10 Passed/Manual; 2 UI, 6 Function, 2 Validate |
| [Viewpoint — Overview](https://docs.google.com/spreadsheets/d/1wFM32VTHADjP-DnB3yLTZ5WjbPwDEs2HDOgnvcN0TbA/edit#gid=0) | Một dòng tổng quan `VP-API-01 Prediction Upload`; không mở rộng trong đợt này |
| Registry và snapshot ẩn trên API | 47 ID: 4 API + 42 Screen + 1 Viewpoint; snapshot có `pending=[]`; Manual không nằm trong registry/snapshot |

Đã đọc giá trị, công thức và metadata ở `A1:Q110` trên các tab hiện có của ba bảng tính. Manual có đúng 100 dòng/12 cột, nên lần đọc bao gồm toàn bộ tab. Không phát hiện `effectiveValue.errorValue` trong các vùng đã đọc. Bản đọc cục bộ: [baseline.json](../../.cache/api_sheet_plan_review_20261127/baseline.json), nằm ngoài Git. Đây là bằng chứng về dữ liệu Sheet, không phải kết quả chạy lại ứng dụng hoặc thử nhập trực tiếp.

## 2. Cấu trúc Manual phải bảo toàn

Layout mới thay thế mô tả cũ `A14:J100`:

- Header ở dòng 13–14; 10 ca hiện tại ở `A15:L24`; vùng thêm ca mới `A25:L100`.
- A: ID; B: Main Category; C: Sub Category; D: Type; E: Pre-Conditions; F: Test Descriptions; G: Steps; H: Expected Result; I: Testing result; J: Execution; K: Remarks/evidence; L: Priority.
- D có dropdown `Function/UI/Validate`; I có `Passed/Failed/Blocked/Not run`; J hiện cho phép `Auto/Manual/N/A`; L có `P1/P2/P3`.
- I25:I100 và J25:J100 có công thức mặc định `Not run`/`Manual` khi A có ID. Có cảnh báo ID trùng ở A15:A100 và màu trạng thái ở I15:I100.
- Thống kê kết quả/execution ở C4:C11; phân loại ở G8:G11. Công thức dùng các cột mở từ dòng 15, nhưng validation và các dòng mặc định chỉ được chuẩn bị tới dòng 100.
- `Report!B16` liên kết đúng gid 145100. D16:N16 tham chiếu thống kê Manual; O16/P16 tính trạng thái/tiến độ; Q16 giữ nguồn kết quả. D17:N17 cộng các dòng 6–16; I18:N18 tính tỷ lệ.
- Bằng chứng Manual thuộc ngày 17–18/11/2026, Chrome, commit `89c40dd`. Không đổi thành run ID hoặc SHA của CI mới.

Lưu ý phát hiện khi đọc, không sửa Sheet trong lượt này:

1. `C11` đếm ca có cả A (ID) và C (Sub Category), còn công thức mặc định I/J kích hoạt khi chỉ có A. Dòng nhập dở có thể khiến tổng và số Manual/Not run tạm không khớp. Hướng dẫn nhập phải yêu cầu hoàn thiện A–H và L; fixture phải mô phỏng cả trạng thái nhập dở. Không tự xóa dòng dở để làm số liệu khớp.
2. Basic filter hiện chỉ phủ `I14:J100`, không phải toàn bộ A:L. Việc sắp xếp phạm vi hẹp cần được kiểm trên bản sao trước khi coi thao tác sort là an toàn cho liên kết ID–status–evidence. Không thực hiện sort hoặc mở rộng filter trên Sheet thật trong đợt bổ sung API.
3. J cho phép chọn Auto nhưng tab này được quy định là Manual. Kiểm `execution=Manual` cho các ca Manual đang hoạt động; nếu phát hiện đổi execution thì báo lệch dữ liệu, không tự thêm ID vào nhóm chạy tự động.
4. Khi vượt dòng 100, phải sao chép/ mở rộng validation, công thức mặc định và định dạng có chủ đích. Công thức thống kê mở không tự bảo đảm các tính năng nhập liệu này.

## 3. Mười ca API cần thêm

Ưu tiên P0/P1 dưới đây là quyết định lập kế hoạch cho API; không đổi dropdown Priority của Manual.

| ID | Ưu tiên | Phạm vi và kết quả cần theo dõi | Test hiện có, namespace `AgriVision.ApiTests.Controllers` |
|---|---|---|---|
| API-AUTH-01 | P0 | Sai mật khẩu/tài khoản không tồn tại trả cùng lỗi công khai; 2 biến thể | `SecurityAuthorizationTests.Login_ShouldRejectWrongPasswordAndUnknownAccount_WithSamePublicError` |
| API-AUTH-02 | P0 | GET me 200 trước logout; logout 204; dùng lại token GET me 401 | `SecurityAuthorizationTests.SessionRevocation_AfterLogout_ShouldRejectSubsequentRequestsWithSameToken` |
| API-ADMIN-01 | P0 | Sáu route quản lý user/audit từ chối khách 401 và user thường 403; 2 biến thể | `AdminContractTests.AllAdminRoutes_RejectGuestAndOrdinaryUser` |
| API-ADMIN-02 | P1 | Admin không tự vô hiệu hóa/hạ quyền; kiểm hai PUT và GET xác nhận trạng thái/quyền | `AdminContractTests.Admin_CannotDeactivateOrDemoteSelf` |
| API-PRED-03 | P0 | Upload hợp lệ khi đăng nhập tạo và lưu prediction | `PredictionsControllerTests.CreatePrediction_ShouldReturnCreatedAndPersistPrediction_WhenImageIsValid` |
| API-PRED-04 | P0 | Request khách gặp AI không khả dụng trả 503 với thông báo `AI service is unavailable` | `PredictionsControllerTests.CreatePrediction_ShouldReturn503_WhenAiIsUnavailable` |
| API-GUEST-SAVE-01 | P0 | Yêu cầu đăng nhập; giữ snapshot gốc; gọi lưu lại không tạo trùng | `GuestPredictionsControllerTests.GuestSave_RequiresLogin_PersistsOriginalSnapshot_AndIsIdempotent` |
| API-GUEST-SAVE-02 | P1 | Token rỗng/ngắn trả 400; token đúng định dạng nhưng không tồn tại trả 404; 3 biến thể | `GuestPredictionsControllerTests.GuestSave_RejectsMalformedOrMissingTokens` |
| API-HIST-01 | P0 | Phân trang ổn định, loại dữ liệu của tài khoản khác | `HistoryPersistenceTests.HistoryPagination_ShouldUseStableOrder_AndExcludeOtherAccounts` |
| API-HIST-02 | P1 | List/detail giữ snapshot khi catalog đổi và ảnh được mô phỏng hết hạn | `HistoryPersistenceTests.HistoryListAndDetail_ShouldKeepSnapshotLabels_WhenCatalogChangesAndImageExpires` |

`API-ADMIN-01` chỉ bao gồm GET users, GET user detail, GET users/audit-logs, GET audit-logs, PUT user status và PUT user role. Không mô tả thành toàn bộ API admin. `GuestPredictionSaveTests.cs` khai báo partial class `GuestPredictionsControllerTests`; selector phải dùng tên lớp thật. PRED-04 không kiểm DB không thay đổi; HIST-02 không chứng minh tác vụ cleanup ảnh thật hoạt động.

Các ca API có thể kiểm hợp đồng backend liên quan đến hành trình Manual, nhưng không được dùng ID Manual, chuyển ca Manual thành Auto hoặc coi API pass là bằng chứng UI/live E2E pass. Ví dụ PRED-04 không thay thế Manual E2E-DIAG-08 về dừng/bật dịch vụ và thao tác thử lại trên UI.

## 4. Ánh xạ Sheets và workflow

Thêm năm tab API theo route chính; ghi các request phụ trong nội dung testcase:

| Tab mới | Ca |
|---|---|
| `API-AUTH-01 POST /api/auth/login` | AUTH-01 |
| `API-AUTH-02 GET /api/auth/me` | AUTH-02 |
| `API-ADMIN-01 PUT /api/admin/users/{id}/role` | ADMIN-01, ADMIN-02 |
| `API-GUEST-SAVE-01 POST /api/predictions/guest/save` | GUEST-SAVE-01, GUEST-SAVE-02 |
| `API-HIST-01 GET /api/predictions` | HIST-01, HIST-02 |

PRED-03/04 vào tab prediction hiện có. Kết quả: 14 ca API trên 7 tab chi tiết và 7 dòng tổng quan API. Giữ tab health, template, snapshot và các dữ liệu chỉnh tay đã có.

Thay đổi triển khai dự kiến:

1. Bổ sung 10 định nghĩa vào `tools/testcase-workflow/config/cases.json` và `api.case_ids` trong `config/test-groups.json`; tái sử dụng runner .NET, không tạo pipeline riêng từng route.
2. Chuẩn hóa selector .NET của cả 10 ca mới và hai ca hiện có `API-PRED-01/02` sang `FullyQualifiedName=AgriVision.ApiTests.Controllers.<Class>.<Method>`. Sửa parser nếu hiện chỉ xử lý selector `~`; so sánh đúng namespace, class và method. Guard metadata trong `test_workflow.py` cũng phải phân tích cả selector `=` và `~`, rồi đối chiếu FQN đủ phần, không chỉ tên method cuối.
3. `API-PRED-01` ánh xạ `[Theory]` có 3 biến thể, đặt `min_trx_matches: 3`; API-PRED-02 là `[Fact]`, ngưỡng 1. Các ngưỡng còn lại: AUTH-01/ADMIN-01/GUEST-SAVE-02 = 2/2/3; mặc định 1. Cập nhật fixture TRX hiện mock 2 dòng cho PRED-01 để chứa đủ 3. Kiểm `min_trx_matches >= 1`, giữ `Failed` nếu có dòng lỗi, nếu thiếu dòng/NotExecuted thì `Blocked`, đủ và đạt mới `Passed`. Số dòng xác nhận cardinality, không chứng minh danh tính từng biến thể.
4. Giữ `--expected-cases` của validator. Thêm assertion `set(groups.api.case_ids) == {case.id | case.runner == "dotnet"}`; dự kiến 12 ID. Hai live adapter `health` và `guest_prediction` được kiểm riêng. Không lấy group làm nguồn expected duy nhất vì sẽ che bỏ sót ID trong registry.
5. Giảm Google Sheets GET: cache metadata theo spreadsheet ID trong một lượt sync. Truyền metadata đã có cho `ensure_sheet`/archive thay vì gọi lại `sheet_metadata`; kiểm tra chi tiết dùng chung dữ liệu A:Z vừa đọc trong `tab_values_cache`, thay vì đọc header thêm lần nữa. Ước tính hiện tại: mở rộng từ 13 lên 18 detail tabs làm tăng khoảng 54 lên 69 GET/lượt; cache đưa về khoảng 34 GET/lượt, dưới quota 60 reads/phút. Đây là ước tính cần đo bằng mock/counter và xác nhận thực tế trên lượt publish; retry hiện tại chờ tổng khoảng 7 giây nên không được xem là cách xử lý quota.
6. Chốt `summary_name` rõ cho mỗi tab mới vì `Report bug` dùng tên này của ca đầu tiên để điền cột C. Dùng `Login`, `GetMe`, `AdminAuthorization`, `GuestSave`, `PredictionHistory`; PRED-03/04 dùng `CreatePrediction` đồng nhất với tab prediction hiện tại. Mỗi ca phải có đủ `test_data`, `params`, `request_body`, `expected_status`, `expected_body`; `expected_body` mô tả phản hồi, không lặp `name`.
7. Không thêm Manual vào registry tự động, runner, expected TRX hay snapshot. Tái sử dụng cơ chế bảo toàn dòng ngoài registry trong `sheets_summary.py`; không đưa Manual thành nhóm tự động chỉ để hiện trên Report.

## 5. Kiểm chứng trước publish

- Rà lại baseline ngay trước triển khai/publish vì người dùng có thể thêm ca Manual. Tìm dòng Report theo tên tab/gid, không hardcode dòng 16/17 trong logic.
- Chạy guard selector với FQN đúng/sai namespace/class/method, cả cú pháp `=` và `~`; kiểm selector mới dùng `=` và không khớp tên method trùng ở class khác. Kiểm parser có cùng selector cho run nhóm/run đơn.
- Chạy test parser: Theory cùng FQN có Passed/Failed; tên gần giống không khớp; không có kết quả; NotExecuted; thiếu dòng; vừa thiếu vừa Failed. Xác nhận min 3 của PRED-01 chỉ Passed khi TRX có đủ 3 dòng; fixture cũ hai dòng phải được cập nhật.
- Dùng fake client đếm GET theo spreadsheet/tab. Xác nhận metadata chỉ đọc một lần mỗi spreadsheet trong một sync và header validation dùng buffer A:Z có sẵn; đối chiếu tổng với mốc hiện tại và quota mà không gọi API thật thêm lượt nào.
- Kiểm schema mỗi ca mới đủ các trường nội dung; kiểm `summary_name` duy nhất đã chốt và cột C `Report bug` lấy nhãn từ ca đầu tiên của tab.
- Chạy suite API theo hướng dẫn repo với Docker/Testcontainers và loại trừ các category RealCheckpoint/RealR2 trừ khi được yêu cầu riêng; xác nhận fresh TRX và 2/2/3 biến thể. Không gọi kiểm thử sử dụng fake là bằng chứng AI/R2 thật.
- Dùng fixture có trạng thái từ layout hiện tại, có Manual A:L và dòng Report liên kết. Chạy sync hai lần với cùng SHA/artifact. Lần một chỉ thêm đúng 10 API ID/5 tab/5 dòng API summary; lần hai không tạo trùng tab, ID, dòng hoặc Deprecated. Kiểm vị trí ID, liên kết, evidence và tổng; không yêu cầu số request ghi bằng 0.
- So sánh Manual trước/sau: toàn bộ A15:L24, A25:L100, công thức thống kê, validation, conditional formatting, filter, merges và gid được giữ. Bảo toàn Report dòng Manual, Q remarks, hyperlink và các tổng/tỷ lệ liên quan. Cho phép evidence của ca Auto được cập nhật theo run mới.
- Fixture ca thứ 11: ID riêng, nhập đủ các trường, mặc định Not run/Manual; Screen phải thành 53 = 42 Auto + 11 Manual và Manual được tính một lần. Dòng nhập dở không bị ghi đè. Kiểm thêm biên dòng 100/101 trên bản sao; không thử nhập trên Sheets thật trong lượt rà soát này.
- Kiểm Manual ID không trùng registry/automated E2E và không xuất hiện trong artifact tự động. Không đánh dấu Manual Blocked/Deprecated vì thiếu TRX; không thay evidence lịch sử bằng evidence CI.
- Các kiểm tra runtime/sync nêu trên là việc triển khai còn phải làm; lần rà soát hiện tại chỉ đọc dữ liệu và mã nguồn, chưa chạy chúng.

## 6. Publish và tiêu chí hoàn tất

Sau khi thay đổi được kiểm thử, review và merge theo quy trình repo, publish một lượt qua CI trên `main`, với gate và credentials hiện có. Không chạy local `sync --sheets` đồng thời. Lượt này không cấp phép commit/push/merge hoặc ghi Sheets.

| Chỉ số sau triển khai | Kỳ vọng với baseline hiện tại |
|---|---|
| API | 14 ca = 12 .NET + 2 live adapters; 7 dòng tổng quan |
| Screen | 52 ca = 42 Auto + 10 Manual; 14 UI + 29 Function + 9 Validate |
| Manual | 10 ID và bằng chứng lịch sử giữ nguyên; không ép thành kết quả của CI mới |
| Registry/snapshot | 57 ID = 14 API + 42 Screen + 1 Viewpoint; `pending=[]` |
| Backend artifact | 13 bản ghi = 12 ca .NET + `RUN-api` |
| Artifact hợp nhất | 59 bản ghi = 56 ca có runner + `RUN-api`/`RUN-screen`/`RUN-playwright`; không gồm Manual hoặc Viewpoint |

Nếu người dùng thêm M ca Manual hợp lệ, cập nhật kỳ vọng Screen thành `42 + M`, số Manual thành M và phân loại theo dữ liệu thực. Số registry/artifact không tăng theo Manual. Không bắt buộc 52 Passed như một kết quả mới: trạng thái Auto phải theo run publish, Manual theo bằng chứng chạy tay.

Đọc lại Sheet sau publish: đủ ID, không trùng, liên kết đúng, không lỗi công thức, snapshot sạch và evidence Auto khớp SHA/run vừa publish. Sheet phản ánh lần publish thành công gần nhất; CI thất bại có thể chỉ có artifact mới và Sheet vẫn giữ evidence cũ. Ghi rõ run được publish trong báo cáo, không coi Sheet xanh là CI mới nhất xanh.

## 7. Phạm vi để sau

- Báo cáo toàn bộ 92 cặp method–route từ manifest và ánh xạ TRX là giai đoạn riêng; 14 ca được chọn không đại diện cho phủ đủ 92 route.
- Mở rộng các hành vi API chưa chọn theo rủi ro; không sao chép thủ công thêm một danh sách route cạnh manifest.
- Điều chỉnh filter Manual, khóa execution về Manual hoặc dọn rule định dạng trùng là việc riêng nếu được yêu cầu. Không trộn các thay đổi Sheet đó vào đợt thêm API.
- Cập nhật report/task log bằng bằng chứng thực sau triển khai; chưa hoàn tất triển khai chỉ vì plan đã được lưu.
