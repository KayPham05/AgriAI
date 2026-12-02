# AGRI-145 — Kế hoạch ghi nhận bug trong kiểm thử

## Kết quả cần bàn giao

Lưu bug ngay trong **tab testcase nơi phát hiện** ở Google Sheets. Mỗi tab có bug có vùng **Bug Log** của chính tab đó. Tab tổng quan của từng workbook tự hiện danh sách bug, trạng thái và link về hồ sơ. Người đọc truy được lần fail và retest, kể cả khi testcase đã `Passed`. Nhóm nhập và rà soát bug trong tab chi tiết, rồi kiểm tra trên tổng quan.

## Các quyết định sau phản biện

| Cách làm được cân nhắc | Quyết định cho lượt triển khai |
|---|---|
| Lưu và hiển thị bug | Đặt Bug Log bên phải bảng testcase trong cùng tab, áp dụng cho API, Screen và Manual E2E. `Report bug` (API) và `Report` (Screen) có khu vực tổng quan bug riêng bên cạnh bảng testcase. [Cấu hình Sheets](../../tools/testcase-workflow/config/sheets.json) |
| Một bug xuất hiện trên nhiều tab | Mỗi tab bị ảnh hưởng có một dòng mang cùng mã bug, cùng bằng chứng riêng của tab đó. Trên cùng tab, gộp các testcase cùng lỗi vào dòng đang có. Khi tổng hợp, đếm theo mã bug duy nhất. |
| Mở artifact mới nhất để minh họa cả fail lẫn retest | Lưu tóm tắt trước sửa và retest riêng, có revision và nguồn tương ứng. Các bước upload chạy khi job fail nhưng có thể thiếu file. Khi đó dùng log job hoặc nguồn lịch sử được lưu trong repo và nêu phần bằng chứng còn thiếu. [Testcase workflow](../../.github/workflows/testcase-workflow.yml) |
| Thiếu trạng thái Jira hoặc label của PR lịch sử | Dùng ticket và PR hiện có khi xác minh được. Để `Chưa xác minh` cho trạng thái chưa có nguồn. Áp quy ước label `bug` cho PR sửa lỗi mới theo quy trình nhóm. |

Phạm vi triển khai gồm tài liệu, guard sao chép tab mẫu, các vùng Bug Log và phần tổng quan bug trên workbook đã xác nhận. Ghi Sheets thật theo quyền đã được cấp và vào thời điểm CI không ghi cùng workbook. Phần tổng quan testcase phản ánh lần publish thành công gần nhất. Bug Log được ghi khi triage, còn công thức tổng quan bug đọc trực tiếp Bug Log, kể cả khi `testcase-gate` chặn publish. [Testcase workflow](../../.github/workflows/testcase-workflow.yml)

## 1. Đặt vùng Bug Log trong từng tab

Đề xuất dành `AA:AL` ở từng tab. Trước khi khai báo vùng, xác nhận đúng workbook và `gid`, kiểm tra vùng hiện có trống hoặc thuộc Bug Log, rồi bổ sung số cột nếu cần. Nếu vùng đang có dữ liệu khác, dừng triển khai trên tab đó để thống nhất chỗ đặt. Dùng link có `gid` và A1 range để mở trực tiếp vùng bug.

Sync đọc bảng chi tiết trong `A:Z`. Khi tạo tab mới, `ensure_sheet` gọi `duplicateSheet` sao chép toàn bộ tab nguồn rồi `updateCells` hiện chỉ xóa giá trị trong 26 cột đầu (`0..min(grid["columnCount"], 26)`, tức `A:Z`) từ `clear_from_row` trở xuống. Riêng Screen dùng tab testcase thật `WEB-DIAG-01 Diagnosis` làm mẫu, nên nếu tab mẫu đã có Bug Log ở `AA:AL` thì mọi tab Screen mới sẽ bị nhân bản nguyên vẹn dữ liệu bug sang. Trước khi ghi Bug Log lên workbook thật, bổ sung guard ngay trong cùng `batch_requests` của `ensure_sheet` để xóa `userEnteredValue` **chỉ trong vùng Bug Log `AA:AL` (`startColumnIndex: 26`, `endColumnIndex: min(grid["columnCount"], 38)`, từ dòng 1 đến `grid["rowCount"]` khi `grid["columnCount"] > 26`) của tab đích vừa sao chép**, đảm bảo thao tác sao chép + xóa diễn ra nguyên tử. Kiểm thử đủ 3 vế: tab nguồn giữ nguyên bug, tab mới bắt đầu trống hoàn toàn ở `AA:AL`, và sync trên tab đã tồn tại giữ nguyên vùng bug. [Sao chép & xóa tab](../../tools/testcase-workflow/tcworkflow/sheets/client.py#L274-L292) · [Cấu hình tab mẫu](../../tools/testcase-workflow/config/sheets.json#L25)

Dùng mã ổn định dạng `bug-<thanh-phan>-<trieu-chung>` và tra theo Jira key, thành phần, triệu chứng trước khi thêm dòng. Ghi lịch sử phát hiện và retest theo thứ tự thời gian. Nếu testcase chuyển tab, giữ hồ sơ phát hiện ở tab cũ và thêm dòng cùng mã vào tab mới khi lỗi được quan sát tại đó.

| Cột | Dữ liệu cần ghi |
|---|---|
| `AA:AE` | Mã bug, trạng thái, loại, các testcase ID của tab và tiêu đề. |
| `AF:AI` | Expected, actual, tiền điều kiện và bước tái hiện, ngày phát hiện cùng SHA/môi trường. |
| `AJ:AL` | Bằng chứng fail (link job/artifact và run ID/attempt nếu có), Jira/PR hoặc commit sửa, lịch sử retest (ngày, SHA, môi trường, testcase, kết quả, link nguồn). |

- `Open` khi có căn cứ lỗi còn mở. `Fixed — chờ retest` khi đã có bản sửa và còn thiếu retest đạt cho triệu chứng gốc. Hai trạng thái này tính vào **Còn mở**.
- `Closed` khi có bản sửa và bằng chứng retest đạt đúng triệu chứng, có nguồn cho phạm vi xác nhận. Nếu có ticket, ghi trạng thái Jira theo nguồn theo dõi được. Lỗi tái xuất hiện thêm evidence và chuyển lại `Open`. `Closed` tính vào **Đã sửa có retest**.
- `Chưa xác minh` khi có bằng chứng báo lỗi nhưng thiếu căn cứ xác nhận trạng thái hiện tại. Ghi lý do cạnh trường còn thiếu. Tổng hợp theo mã bug duy nhất và theo loại, với số bug sản phẩm riêng. Ghi chú triage và ví dụ mô phỏng nằm ngoài số bug đã xác nhận.

## 2. Hiển thị bug trên các tab tổng quan

| Workbook | Tab tổng quan | Nguồn |
|---|---|---|
| API | `Report bug` | Bug Log của các tab chi tiết API |
| Screen | `Report` | Bug Log của các tab Screen và `Manual E2E` |

Hiển thị mã bug, tiêu đề, loại, trạng thái, tab, testcase và link mở Bug Log. Với một bug trên nhiều tab, hiển thị từng tab cùng mã bug và link riêng. Số tổng của workbook tính theo mã bug duy nhất. Ghi chú triage nằm ngoài danh sách và số tổng bug đã xác nhận.

Đề xuất dùng `AA:AG` cho danh sách tổng hợp và `AI:AJ` cho bảng nguồn gồm tên tab và `gid`. Xác nhận các vùng còn trống trước khi thiết lập. Đăng ký tab khi mở Bug Log lần đầu và kiểm tra dòng đầu tiên xuất hiện trên tổng quan. Từ đó công thức tự cập nhật khi thêm bug hoặc sửa trạng thái ở tab chi tiết. Nếu tab đổi tên hoặc vùng nguồn lỗi, hiển thị lỗi nguồn để người phụ trách sửa bảng nguồn.

Đặt khối tiêu đề, ô đếm tổng hợp và công thức mảng động (`FILTER`/`QUERY`/`VSTACK` với range mở trên `AI:AJ`) ở **phần đầu tab** (phía trên `data_start_row` / `total_row`, không dùng công thức tĩnh kéo từng dòng vượt qua `total_row`). Lý do: khi dashboard API hoặc Screen thêm tab testcase mới mà hết chỗ trống trên dòng `Total`, `update_summary_dashboard` gọi `client.insert_row` (`insertDimension` với `dimension="ROWS"`), chèn **một dòng trắng toàn chiều ngang xuyên qua cả `AA:AG` lẫn `AI:AJ`**. Công thức mảng động neo ở đầu tab sẽ tự tính lại liền mạch, trong khi bảng nguồn `AI:AJ` dùng range mở có lọc dòng trống sẽ không bị đứt nếu bị chèn dòng ngang qua. Nghiệm thu bắt buộc kịch bản `insert_row` xảy ra khi danh sách bug ở `AA:AG` (và bảng nguồn `AI:AJ`) dài hơn bảng testcase `A:Q` để xác nhận số đếm, công thức mảng và link `gid` vẫn đúng hoàn toàn. [Luồng cập nhật dashboard](../../tools/testcase-workflow/tcworkflow/sheets/summary.py#L145-L167) · [Chèn dòng toàn hàng](../../tools/testcase-workflow/tcworkflow/sheets/client.py#L308-L310)

## 3. Điền hồ sơ lịch sử có tab đích

| Hồ sơ | Cách ghi trong lượt này |
|---|---|
| `bug-history-thumbnail-429` | **Sản phẩm**, ghi trên tab `Manual E2E` của workbook Screen. Lưu quan sát thumbnail trả `429` khi mở `/history` có nhiều bản ghi, từ lần chạy tay ngày 17–18/11 trên `89c40dd`. Ghi follow-up Jira ngoài phạm vi AGRI-145 và để `Chưa xác minh` nếu thiếu nguồn về trạng thái hiện tại. Chỉ gắn testcase ID nếu nguồn xác nhận mối liên hệ. Giữ các kết quả checklist gốc. [Kết luận chạy Manual E2E](../reports/AGRI-145/manual_e2e_test_cases.md#4-kết-luận-chạy-tay) |
| `bug-trx-existing-run-directory` | **Công cụ kiểm thử**. Lỗi `FileExistsError` khi thư mục run đã tồn tại có bằng chứng từ regression công cụ, chưa xác định được tab testcase liên quan. Giữ nguồn trong báo cáo AGRI-145 và ghi rõ chưa có tab đích. [Báo cáo trước/sau](../reports/AGRI-145/README.md) · [Commit sửa](https://github.com/KayPham05/AgriAI/commit/0dbc876b2c82daebdf6f04949a044173973ffc16) · [Test hồi quy](../../tools/testcase-workflow/tests/test_api_trx_artifacts.py) |

Trong README, dẫn tới phần tổng quan bug và vùng chi tiết đã ghi và đọc lại. Số liệu tổng hợp phải ghi rõ phạm vi workbook và thời điểm kiểm. Lỗi công cụ chưa có tab đích được liệt kê riêng trong phần bằng chứng.

## 4. Gắn quy trình vào công việc hằng ngày

Thêm hướng dẫn ngắn vào [TESTING.md §13](../../TESTING.md#13-review-nghiệm-thu-và-bằng-chứng) và dẫn từ [rule testcase workflow](../../.agents/rules/testcase_workflow_rules.md). Dùng quy trình sau cho lần phát hiện mới.

1. **Giữ bằng chứng lúc fail.** Người chạy test tra testcase ID để tìm đúng tab ở revision đang kiểm, rồi ghi expected/actual, SHA, môi trường và trích log đã lược dữ liệu nhạy cảm. Nếu artifact hết hạn, thiếu hoặc bị giới hạn quyền xem, ghi lý do và dùng tóm tắt đã lưu, log job hoặc báo cáo lịch sử còn truy cập được.
2. **Phân loại tại tab.** Sai lệch đã xác nhận so với đặc tả là bug sản phẩm. Lỗi test hoặc fixture đã xác minh thuộc công cụ kiểm thử. Dùng ghi chú triage trong vùng Bug Log cho testcase `Blocked`, kết quả cần xác minh hoặc ca dự kiến chạy mà thiếu kết quả. Ghi chú triage nằm ngoài số bug đã xác nhận. Ca kiểm input sai nhận đúng HTTP `400` theo contract là `Passed`.
3. **Gắn hồ sơ với xử lý.** Tra nhật ký trước khi tạo mục. Liên kết ticket Bug hiện có, hoặc tạo ticket theo quy trình nhóm khi được giao. PR sửa lỗi mới dùng label `bug` theo quy trình nhóm, liên kết hồ sơ hoặc ticket và nêu expected/actual cùng bằng chứng kiểm lại. Ghi rõ link hay label nào còn chờ xác nhận.
4. **Đối chiếu cả lượt chạy trước khi chốt.** Rà tất cả tab trong phạm vi. Mỗi testcase `Failed`, `Blocked` hoặc thiếu kết quả phải có mã bug, ghi chú triage hoặc lý do chưa chạy. Giữ log job khi một bước dừng trước khi sinh kết quả. Đối chiếu bug đã ghi với danh sách trên tab tổng quan, kể cả khi lượt CI không publish.
5. **Retest đúng lỗi.** Dùng testcase hoặc điều kiện đã tái hiện triệu chứng gốc trên SHA bản sửa. Ghi retest ở tất cả tab được kiểm lại. Chỉ đóng cùng mã bug khi có bằng chứng cho toàn bộ phạm vi cần xác nhận. Giữ bằng chứng fail lần đầu và ghi rõ phần còn chờ.

## 5. Nghiệm thu và bàn giao trong cùng lượt

| Kiểm tra | Điều kiện đạt |
|---|---|
| Vùng dữ liệu và guard sao chép | Dùng workbook thử hoặc fixture có bug trong `AA:AL` của tab mẫu `WEB-DIAG-01 Diagnosis`. Tạo tab testcase mới qua `ensure_sheet`, xác nhận vùng `AA:AL` của tab đích trống hoàn toàn (xóa nguyên tử trong cùng `batch_requests`) và tab mẫu nguồn giữ nguyên bug. Sync testcase trên tab đã tồn tại, gồm thêm ca và đổi kết quả sang `Passed`. Đọc lại vùng `AA:AL` để xác nhận bằng chứng fail và retest được giữ nguyên. |
| Nhiều tab cùng có lỗi | Mô phỏng ba tab trong một workbook cùng có testcase fail. Hai tab chung nguyên nhân có hai dòng cùng mã. Tab thứ ba có mã riêng. Tổng quan hiện ba dòng, ba link đúng và tổng hai bug duy nhất. Thêm một ca `Blocked` và một ca thiếu kết quả, kiểm cả hai có ghi chú triage hoặc lý do chưa chạy. |
| Tổng quan cập nhật theo nguồn | Trên các workbook thử tương ứng, thêm rồi cập nhật bug ở tab chi tiết. Xác nhận tổng quan cập nhật ngay cả khi chưa có publish CI. Kiểm nguồn trống báo 0, nguồn lỗi báo rõ, link mở đúng `gid`; kiểm riêng kịch bản `update_summary_dashboard` gọi `insert_row` (`insertDimension` toàn hàng trước `Total`) khi danh sách bug ở `AA:AG` và/hoặc bảng nguồn `AI:AJ` dài hơn bảng testcase `A:Q`, xác nhận công thức mảng ở đầu tab không bị đứt, bảng nguồn lọc qua dòng trắng mới chèn, và cả công thức testcase lẫn Bug Log + link `gid` đều còn đúng. |
| Bàn giao Sheets | Ghi hồ sơ `/history` sau khi xác nhận workbook Screen và `gid` của tab `Manual E2E`. Đọc lại hồ sơ trên tab chi tiết và dòng hiển thị trên `Report`. Đọc lại khu vực tổng quan của cả hai workbook và mở link từ README đến đúng nguồn. Kiểm tra nguồn lưu lỗi TRX trong báo cáo AGRI-145. |
| Guard hiện hành | Chạy regression TRX và kiểm tra cấu hình gate bằng các lệnh dưới đây. Trong thư mục tạm, ghi `results.json` theo mẫu bên dưới rồi chạy validator. Kỳ vọng exit `0` với `Passed`, exit `1` với `Failed` hoặc `Blocked`, exit `2` kèm `missing testcase results` khi thay `DEMO-01` trong JSON bằng `DEMO-02`. Đây là bằng chứng validator cục bộ và cấu hình gate, với phạm vi CI live ghi `Unrun` khi chưa chạy. |

```json
{"cases": [{"id": "DEMO-01", "status": "Passed", "execution": "Auto"}]}
```

```powershell
python -B -m unittest discover -s tools/testcase-workflow -p 'test_api_trx_artifacts.py' -k test_preserves_trx_when_run_directory_already_exists -v
python -B -m unittest discover -s tools/testcase-workflow -p 'test_config_contracts.py' -k test_sheets_publish_requires_main_and_the_testcase_gate -v
python -B -S tools/testcase-workflow/validate_results.py "<thư-mục-tạm>" --expected-id DEMO-01
git diff --check
```

Nếu thiếu quyền ghi hoặc chưa xác nhận vùng trên workbook thật, ghi `Blocked` cho bước ghi và readback tương ứng. Khép lượt bằng cập nhật khối trạng thái và mục theo thời gian gồm `Changed`, `Verified`, `Remaining` trong báo cáo và task log. Ghi riêng kiểm tra trên fixture, CI và readback Sheets thật. [Quy tắc bàn giao](../../.agents/rules/project_rules.md#4-ongoing-task-log--completion-report)
