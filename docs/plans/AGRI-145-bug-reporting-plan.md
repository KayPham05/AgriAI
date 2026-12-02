# AGRI-145 — Kế hoạch ghi nhận bug trong kiểm thử

## Kết quả cần bàn giao

Lưu bug trong **Bug Log của tab testcase** khi đã có tab đích. Khi tab chưa có hoặc lỗi phát sinh ở cấp job hay lượt chạy, ghi nhận ngay vào ticket hoặc báo cáo lượt chạy và liên kết về Bug Log khi xác định được tab. Tab tổng quan hiện danh sách bug, trạng thái của hồ sơ gốc trong cùng workbook và link mở hồ sơ gốc cho bug theo dõi ở workbook kia. Người đọc truy được lần fail và retest, kể cả khi testcase đã `Passed`.

## Các quyết định sau phản biện

| Cách làm được cân nhắc | Quyết định cho lượt triển khai |
|---|---|
| Lưu và hiển thị bug | Đặt Bug Log bên phải bảng testcase trong cùng tab, áp dụng cho API, Screen và Manual E2E. `Report bug` (API) và `Report` (Screen) có khu vực tổng quan bug riêng bên cạnh bảng testcase. [Cấu hình Sheets](../../tools/testcase-workflow/config/sheets.json) |
| Một bug xuất hiện trên nhiều tab | Một hồ sơ gốc giữ trạng thái và người phụ trách. Mỗi tab bị ảnh hưởng có một dòng cùng mã, giữ bằng chứng và retest của tab đó. Nếu hồ sơ gốc ở workbook khác, tổng quan hiện link tới hồ sơ đó với trạng thái `Theo dõi ở workbook khác`. |
| Mở artifact mới nhất để minh họa cả fail lẫn retest | Lưu tóm tắt trước sửa và retest riêng, có revision và nguồn tương ứng. Các bước upload chạy khi job fail nhưng có thể thiếu file. Khi đó dùng log job hoặc nguồn lịch sử được lưu trong repo và nêu phần bằng chứng còn thiếu. [Testcase workflow](../../.github/workflows/testcase-workflow.yml) |
| Phát hiện bug trên PR | Ghi PR nơi phát hiện và SHA thực sự chạy. Chỉ điền PR hoặc commit gây lỗi khi đã xác minh. Gắn label `bug` cho PR sửa lỗi hoặc PR đã xác nhận gây lỗi. PR phát hiện lỗi có sẵn chỉ cần link hồ sơ. Giữ trạng thái `Chưa xác minh` cho hồ sơ lịch sử thiếu nguồn. |

Phạm vi triển khai gồm tài liệu, guard sao chép tab mẫu, vùng Bug Log, tổng quan và thông tin publish testcase. Tổng quan bug lấy dữ liệu từ Bug Log khi triage, kể cả khi `testcase-gate` chặn publish. [Testcase workflow](../../.github/workflows/testcase-workflow.yml)

Hai required check trên `main` là `ci-gate` và `testcase-gate`. Các job CI có thể chạy song song trên PR và `main`. `compose-smoke` và `live-contract` kiểm Docker Compose trong CI. `sheets-sync` xuất bản kết quả testcase sau `testcase-gate` khi revision `main` và điều kiện ghi hợp lệ. Deploy ứng dụng, smoke sau deploy và nightly nằm ngoài đợt bug reporting.

### Đích và thứ tự triển khai

1. **Đích thật của lượt này** là cặp workbook đã được `sheets-sync` trên `main` ghi ở SHA `91616bc`. API có ID đuôi `gKkjsUg`, Screen có ID đuôi `b0DSCIQ`. Workbook Screen đuôi `ZrBwiYk` thuộc thay đổi cấu hình local, nằm ngoài đợt ghi thật này. Lấy ID đầy đủ từ cấu hình revision đã publish. Trước lúc ghi, đối chiếu lại cấu hình của `main`. Nếu đích đã đổi, dừng bước ghi Screen để xử lý việc chuyển đích. [Cấu hình ở SHA đã publish](https://github.com/KayPham05/AgriAI/blob/91616bc35b40850a23f3724561caf9b9140c7610/tools/testcase-workflow/config/sheets.json) · [Job publish](https://github.com/KayPham05/AgriAI/actions/runs/46800364485/job/143186885935)
2. **Nghiệm thu trước trên hai workbook thử riêng** đã được phép ghi và xác nhận nằm ngoài đích của CI. Chạy guard với fixture, rồi dùng Google Sheets thật trên cặp workbook thử để kiểm công thức, chèn dòng, link và đọc lại. Khi chuẩn bị PR, giữ phần đổi đích workbook Screen trong lượt chuyển đích riêng.
3. **Ghi thật sau khi guard và luồng publish mới có trên revision `main` mà CI sẽ chạy.** Xác nhận quyền ghi rõ ràng, quyền Editor của tài khoản được dùng, vùng còn trống, `gid` của hai tổng quan, hai tab mẫu và `Manual E2E`. Chọn thời gian không trùng lượt CI ghi. QA nhập hồ sơ lịch sử vào `AA:AS` của `Manual E2E` theo luồng thao tác tay và đối chiếu bảng testcase trước/sau. Sync tự động tiếp tục bảo vệ tab này. [Quy tắc testcase workflow](../../.agents/rules/testcase_workflow_rules.md)

## 1. Đặt vùng Bug Log trong từng tab

Đề xuất dành `AA:AS` ở từng tab (19 cột). Trước khi khai báo vùng, xác nhận đúng workbook và `gid`, kiểm tra vùng hiện có trống hoặc thuộc Bug Log, rồi bổ sung số cột nếu cần. Nếu vùng đang có dữ liệu khác, dừng triển khai trên tab đó để thống nhất chỗ đặt. Dùng link có `gid` và A1 range để mở trực tiếp dòng bug.

Sync đọc bảng chi tiết trong `A:Z`. Khi tạo tab mới, `ensure_sheet` gọi `duplicateSheet` sao chép toàn bộ tab nguồn rồi `updateCells` hiện chỉ xóa giá trị trong 26 cột đầu (`0..min(grid["columnCount"], 26)`, tức `A:Z`) từ `clear_from_row` trở xuống. Screen dùng tab testcase thật `WEB-DIAG-01 Diagnosis` làm mẫu, nên Bug Log của tab mẫu sẽ bị sao chép nếu chưa có guard. Guard trên PR triển khai chạy trong cùng `batch_requests` của `ensure_sheet` để xóa `userEnteredValue` trong **vùng Bug Log `AA:AS` của tab đích vừa sao chép**. Dùng `startColumnIndex: 26`, `endColumnIndex: min(grid["columnCount"], 45)`, từ dòng 1 đến `grid["rowCount"]` khi `grid["columnCount"] > 26`. Tab nguồn và các tab đã tồn tại giữ dữ liệu Bug Log. [Sao chép & xóa tab](../../tools/testcase-workflow/tcworkflow/sheets/client.py#L274-L292) · [Cấu hình tab mẫu](../../tools/testcase-workflow/config/sheets.json#L25)

Dùng mã ổn định dạng `bug-<thanh-phan>-<trieu-chung>` và tra theo Jira key, thành phần, triệu chứng trước khi thêm dòng. Ghi lịch sử phát hiện và retest theo thứ tự thời gian. Nếu testcase chuyển tab, giữ hồ sơ phát hiện ở tab cũ và thêm dòng cùng mã vào tab mới khi lỗi được quan sát tại đó.

| Cột | Dữ liệu cần ghi |
|---|---|
| `AA:AE` | Mã bug, trạng thái, loại, các testcase ID của tab và tiêu đề. |
| `AF:AJ` | **Mô tả bug** (triệu chứng, bối cảnh, phạm vi ảnh hưởng), expected, actual, tiền điều kiện và bước tái hiện, ngày phát hiện cùng môi trường. |
| `AK` | **Nơi phát hiện** gồm PR nếu có và SHA của bản thực sự được kiểm thử. |
| `AL` | **PR hoặc commit gây lỗi** kèm nguồn xác minh. Dùng `Chưa xác minh` khi chưa xác định được nguyên nhân. |
| `AM:AO` | Bằng chứng fail (job/artifact, run ID và attempt nếu có) và căn cứ triage, Jira và PR/commit sửa lỗi, lịch sử retest (ngày, SHA bản sửa, môi trường, testcase, kết quả và nguồn, kèm link test hồi quy nếu có). |
| `AP:AQ` | Người phụ trách, link về hồ sơ gốc trên các dòng liên quan. |
| `AR` | **Severity** — mức ảnh hưởng kỹ thuật hoặc nghiệp vụ, do QA đánh giá. |
| `AS` | **Priority** — mức cần sửa sớm, do người có quyền quyết định ưu tiên của nhóm chốt. |

Chọn một dòng Bug Log làm hồ sơ gốc cho mỗi mã bug. Khi chưa có tab, ticket hoặc mục trong báo cáo lượt chạy giữ vai trò hồ sơ gốc cho đến khi có dòng Bug Log. Người phụ trách cập nhật trạng thái tại hồ sơ gốc dựa trên bằng chứng từ mọi phạm vi cần retest. Các dòng liên quan giữ bằng chứng và kết quả riêng, dẫn tới hồ sơ gốc theo quy tắc ở phần tổng quan.

- `Open` khi có căn cứ lỗi còn mở. `Fixed — chờ retest` khi đã có bản sửa và còn thiếu retest đạt cho triệu chứng gốc. Hai trạng thái này tính vào **Còn mở**.
- `Closed` khi có bản sửa và bằng chứng retest đạt đúng triệu chứng, có nguồn cho phạm vi xác nhận. Nếu có ticket, ghi trạng thái Jira theo nguồn theo dõi được. Lỗi tái xuất hiện thêm evidence và chuyển lại `Open`. `Closed` tính vào **Đã sửa có retest**.
- `Chưa xác minh` khi có bằng chứng báo lỗi nhưng thiếu căn cứ xác nhận trạng thái hiện tại. Ghi lý do cạnh trường còn thiếu và theo dõi riêng tới khi xác minh. Ghi chú triage, mục `Chưa xác minh` và ví dụ mô phỏng nằm ngoài số bug đã xác nhận.
- `Duplicate` khi hồ sơ trùng bug đã ghi, dẫn về mã gốc. `Not a bug` khi đối chiếu đặc tả xác nhận hành vi đúng, dẫn nguồn kỳ vọng. Giữ hai kết luận và bằng chứng trong nhật ký triage để tra cứu.
- `Won't fix` khi bug đã xác nhận và nhóm quyết định chấp nhận giữ hành vi hiện tại. Ghi lý do và nguồn quyết định. Tính mã này vào tổng bug đã xác nhận và hiển thị ở nhóm riêng `Won't fix`.

## 2. Hiển thị bug trên các tab tổng quan

| Workbook | Tab tổng quan | Nguồn |
|---|---|---|
| API | `Report bug` | Bug Log của các tab chi tiết API |
| Screen | `Report` | Bug Log của các tab Screen và `Manual E2E` |

Hiển thị mã bug, tiêu đề, loại, trạng thái, tab, testcase và link mở Bug Log. Với một bug trên nhiều tab, hiển thị từng tab cùng mã bug và link riêng. Lọc ghi chú triage, `Duplicate` và `Not a bug` khỏi danh sách và số tổng bug đã xác nhận. Lọc theo kết luận trên dòng trước khi tra trạng thái hồ sơ gốc để dòng `Duplicate` vẫn nằm trong nhật ký triage.

Hiện hồ sơ `Chưa xác minh` trên tổng quan và đếm ở chỉ số riêng. Tổng bug đã xác nhận không bao gồm chỉ số này.

Trong workbook có hồ sơ gốc, dashboard tra trạng thái của các dòng cùng mã từ hồ sơ gốc và tính mã đó một lần vào nhóm trạng thái tương ứng. Nếu bug đã xác nhận cũng ảnh hưởng workbook kia, dòng bên kia dùng `Theo dõi ở workbook khác` ở cột `AB` và link hồ sơ gốc ở `AQ`. Dashboard bên kia gắn link hồ sơ gốc vào ô trạng thái `AD`, giữ link tới bằng chứng của tab ở `AG` và tính mã một lần vào nhóm **Theo dõi ở workbook khác**. Nhóm này nằm trong tổng bug ảnh hưởng workbook, ngoài các nhóm `Còn mở`, `Đã sửa có retest` và `Won't fix`. Hai tổng tính theo phạm vi riêng từng workbook, có số bug sản phẩm riêng. Chỉ xem và cập nhật trạng thái xử lý tại hồ sơ gốc, kể cả khi bug chuyển sang `Closed` hoặc mở lại.

Đề xuất dùng `AA:AG` cho danh sách tổng hợp và `AI:AJ` cho bảng nguồn gồm tên tab và `gid`. Xác nhận các vùng còn trống trước khi thiết lập. Đăng ký tab khi mở Bug Log lần đầu và kiểm tra dòng đầu tiên xuất hiện trên tổng quan. Từ đó công thức tự cập nhật khi thêm bug hoặc sửa trạng thái ở tab chi tiết. Nếu tab đổi tên hoặc vùng nguồn lỗi, hiển thị lỗi nguồn để người phụ trách sửa bảng nguồn.

Mẫu thử dùng vùng phụ `AN4:AU` trên hai tab tổng quan. Công thức tại `AD4` và `AG4` tạo link trực tiếp từ vùng phụ. Kiểm vùng phụ còn trống và đủ cột trước khi bật. [Công thức và bằng chứng nghiệm thu](../reports/AGRI-145/bug_reporting_acceptance.md)

Đặt khối tiêu đề, ô đếm tổng hợp và công thức mảng động (`FILTER`/`QUERY`/`VSTACK` với range mở trên `AI:AJ`) ở **phần đầu tab** (phía trên `data_start_row` / `total_row`, không dùng công thức tĩnh kéo từng dòng vượt qua `total_row`). Lý do: khi dashboard API hoặc Screen thêm tab testcase mới mà hết chỗ trống trên dòng `Total`, `update_summary_dashboard` gọi `client.insert_row` (`insertDimension` với `dimension="ROWS"`), chèn **một dòng trắng toàn chiều ngang xuyên qua cả `AA:AG` lẫn `AI:AJ`**. Công thức mảng động neo ở đầu tab sẽ tự tính lại liền mạch, trong khi bảng nguồn `AI:AJ` dùng range mở có lọc dòng trống sẽ không bị đứt nếu bị chèn dòng ngang qua. Nghiệm thu bắt buộc kịch bản `insert_row` xảy ra khi danh sách bug ở `AA:AG` (và bảng nguồn `AI:AJ`) dài hơn bảng testcase `A:Q` để xác nhận số đếm, công thức mảng và link `gid` vẫn đúng hoàn toàn. [Luồng cập nhật dashboard](../../tools/testcase-workflow/tcworkflow/sheets/summary.py#L145-L167) · [Chèn dòng toàn hàng](../../tools/testcase-workflow/tcworkflow/sheets/client.py#L308-L310)

### Mốc publish testcase và lượt ghi dở

Dành `AL1:AM2` trên mỗi tab tổng quan, ngoài vùng công thức bug. Cột `AL` chứa nhãn, cột `AM` chứa giá trị. Dòng 1 là **Lần publish hoàn tất**, lưu ngày giờ, SHA, run/attempt và link khi nguồn là CI. Dòng 2 là **Lượt ghi chưa xác nhận**, lưu thông tin lượt đang ghi hoặc đã dừng giữa chừng. Với sync thủ công đã được phép, ghi rõ nguồn thủ công, thời gian và nguồn kết quả nếu có. Chỉ gắn SHA khi xác minh được nguồn kết quả. Khởi tạo cùng hai nhãn trên cả hai workbook trong một khung giờ ngừng ghi, với giá trị lần đầu là `Chưa có mốc` nếu chưa có lần publish được xác minh.

1. `sync --sheets` chỉ bật mốc publish khi cả hai workbook đã có khối nhãn. Nếu mới có trên một workbook, dừng trước bước ghi testcase. Khi đã bật, ghi dấu **Lượt ghi chưa xác nhận** trên cả hai trước khi thay đổi dữ liệu testcase. Nếu không đặt được dấu trên một workbook, dừng trước bước ghi testcase.
2. Ghi dữ liệu chi tiết và tổng quan testcase. Đọc lại ID và trạng thái trên cả hai workbook rồi đối chiếu với kết quả đã import của lượt chạy. Sau đó lưu và đọc lại snapshot để xác nhận tập ID và `pending=[]`. Chỉ sau khi các bước trên đạt, từng workbook chốt mốc mới và xóa dấu chưa xác nhận trong cùng một batch của workbook đó.
3. Nếu dừng giữa chừng, workbook chưa chốt giữ mốc hoàn tất cũ và dấu chưa xác nhận. Khi dấu còn hiện, dữ liệu testcase có thể thuộc lượt ghi dở. Nếu chỉ bước chốt mốc của Screen lỗi, API có thể đã chốt chính xác vì dữ liệu hai workbook và snapshot đã ghi xong. Lượt chạy lại mở dấu cho lượt mới và dùng cơ chế retry của sync. Đọc lại mốc, tập testcase và kết quả trên hai workbook, rồi đối chiếu snapshot có đúng tập ID với `pending=[]`. [Thứ tự ghi hiện tại](../../tools/testcase-workflow/tcworkflow/sheets/sync.py#L345-L357) · [Batch update theo workbook](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate)

## 3. Điền hồ sơ lịch sử

| Hồ sơ | Cách ghi trong lượt này |
|---|---|
| `bug-history-thumbnail-429` | **Sản phẩm**, ghi trên tab `Manual E2E` của workbook Screen. Lưu quan sát thumbnail trả `429` khi mở `/history` có nhiều bản ghi, từ lần chạy tay ngày 17–18/11 trên `89c40dd`. Ghi follow-up Jira ngoài phạm vi AGRI-145 và để `Chưa xác minh` nếu thiếu nguồn về trạng thái hiện tại. Chỉ gắn testcase ID nếu nguồn xác nhận mối liên hệ. Giữ các kết quả checklist gốc. [Kết luận chạy Manual E2E](../reports/AGRI-145/manual_e2e_test_cases.md#4-kết-luận-chạy-tay) |
| `bug-trx-existing-run-directory` | **Công cụ kiểm thử**. Lỗi `FileExistsError` khi thư mục run đã tồn tại có bằng chứng từ regression công cụ, chưa xác định được tab testcase liên quan. Giữ nguồn trong báo cáo AGRI-145 và ghi rõ chưa có tab đích. [Báo cáo trước/sau](../reports/AGRI-145/README.md) · [Commit sửa](https://github.com/KayPham05/AgriAI/commit/0dbc876b2c82daebdf6f04949a044173973ffc16) · [Test hồi quy](../../tools/testcase-workflow/tests/test_api_trx_artifacts.py) |

Trong README, dẫn tới phần tổng quan bug và vùng chi tiết đã ghi và đọc lại. Số liệu tổng hợp phải ghi rõ phạm vi workbook và thời điểm kiểm. Lỗi công cụ chưa có tab đích được liệt kê riêng trong phần bằng chứng.

## 4. Gắn quy trình vào công việc hằng ngày

Thêm hướng dẫn ngắn vào [TESTING.md §13](../../TESTING.md#13-review-nghiệm-thu-và-bằng-chứng) và dẫn từ [rule testcase workflow](../../.agents/rules/testcase_workflow_rules.md). Dùng quy trình sau cho lần phát hiện mới.

1. **Giữ bằng chứng lúc phát hiện.** Ghi mô tả, expected/actual, ngày, môi trường, PR nơi phát hiện nếu có, SHA thực sự chạy và link job/artifact kèm run ID, attempt nếu có. Với GitHub Actions trên PR, ghi SHA checkout của chính lượt chạy, có thể là merge SHA. Nếu artifact hết hạn, thiếu hoặc bị giới hạn quyền xem, ghi lý do và dùng tóm tắt đã lưu hoặc log đã lược dữ liệu nhạy cảm. [GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#how-the-merge-branch-affects-your-workflow)
2. **Ghi nhận theo phạm vi có bằng chứng.** Tra testcase ID ở revision đang kiểm và ghi vào Bug Log nếu tab đã tồn tại. Khi testcase mới chưa có tab, job dừng trước khi sinh kết quả, hoặc lỗi chỉ xuất hiện trong hành trình `LIVE-*`, ghi ngay vào ticket đang theo dõi hoặc báo cáo lượt chạy. Nếu một lỗi setup làm cả suite `Blocked`, ghi một mục cấp job với danh sách ID hoặc nhóm bị ảnh hưởng. Khi có tab phù hợp, liên kết hai chiều và giữ mã bug cùng bằng chứng gốc. Nếu vẫn chưa có tab, giữ hồ sơ tại nguồn này. [Đặc tả LIVE E2E](../reports/AGRI-145/frontend_e2e_test_specification.md#chạy-và-đọc-báo-cáo)
3. **Triage và giao xử lý.** Tra hồ sơ trước khi thêm mục. Phân loại sai lệch đã xác nhận theo đặc tả là lỗi sản phẩm, lỗi test hoặc fixture đã xác minh là lỗi công cụ kiểm thử. Ghi chú triage cho ca `Blocked` do môi trường, bất thường cần xác minh hoặc thiếu kết quả. Ca kiểm input sai nhận đúng HTTP `400` theo contract là `Passed`. Với bug đã xác nhận, ghi **Severity** và **Priority** độc lập. Chốt người phụ trách và phạm vi cần retest cho bug sẽ sửa. Khi kết luận `Duplicate`, `Not a bug` hoặc `Won't fix`, lưu lý do và link căn cứ. Liên kết ticket hiện có hoặc tạo ticket theo quy trình nhóm khi được giao.
4. **Liên kết PR và đối chiếu lượt chạy.** Ghi PR hoặc commit gây lỗi khi có căn cứ và gắn **label `bug`** cho PR đó hoặc PR sửa lỗi. PR tình cờ phát hiện lỗi có sẵn chỉ cần link mã bug và bằng chứng lượt chạy. `Blocked` do hạ tầng, mạng hoặc triage tạm không dùng label `bug`. Đối chiếu mỗi ca `Failed`, `Blocked` hoặc thiếu kết quả với hồ sơ bug, ghi chú triage hoặc mục cấp job. Với lỗi đã có tab và đã xác nhận, kiểm dòng tương ứng trên tổng quan kể cả khi CI không publish.
5. **Retest đúng lỗi.** Dùng testcase hoặc điều kiện đã tái hiện triệu chứng gốc trên SHA bản sửa, ở môi trường phù hợp. Ghi kết quả ở từng phạm vi được kiểm lại và chạy hồi quy theo phần bị ảnh hưởng. Thêm hoặc cập nhật test tự động tái hiện lỗi khi phù hợp, ghi link test và bằng chứng trên bản sửa. Nếu kiểm tay phù hợp hơn, ghi lý do và bằng chứng kiểm tay. Người phụ trách chỉ chuyển hồ sơ gốc sang `Closed` khi có retest đạt cho toàn bộ phạm vi cần xác nhận. Khi một phạm vi xác nhận lỗi vẫn xảy ra trên bản sửa, chuyển hồ sơ gốc về `Open`. Giữ bằng chứng fail lần đầu và ghi rõ phần còn chờ.

## 5. Nghiệm thu và bàn giao trong cùng lượt

| Kiểm tra | Điều kiện đạt |
|---|---|
| Đích và thứ tự triển khai | Dùng hai workbook thử đã được phép ghi và nằm ngoài đích CI. Trước lần ghi thật, đối chiếu cặp workbook với cấu hình `main`, xác nhận quyền, `gid`, vùng ghi và guard trên revision đang publish. Ghi rồi đọc lại `AA:AS` của `Manual E2E` theo luồng thao tác tay, đối chiếu toàn bộ bảng testcase gốc trước/sau. |
| Vùng dữ liệu và guard sao chép | Dùng workbook thử hoặc fixture có bug trong `AA:AS` của tab mẫu `WEB-DIAG-01 Diagnosis`. Tạo tab testcase mới qua `ensure_sheet`, xác nhận `AA:AS` của tab đích trống sau batch sao chép và tab mẫu nguồn giữ nguyên bug. Sync testcase trên tab đã tồn tại, gồm thêm ca và đổi kết quả sang `Passed`. Đọc lại `AA:AS` để xác nhận bằng chứng fail, thông tin PR và lịch sử retest được giữ nguyên. |
| Lỗi chưa có tab đích | Mô phỏng testcase mới fail trên PR, job setup làm cả nhóm `Blocked` trước khi sinh kết quả và lỗi chỉ thấy trong `LIVE-*`. Từng tình huống có hồ sơ ban đầu mở được ngay, lỗi setup có một mục cấp job tham chiếu nhóm ca. Khi có tab phù hợp, kiểm liên kết hai chiều và giữ cùng mã bug, bằng chứng, ngày và SHA phát hiện. |
| PR phát hiện và PR gây lỗi | Mô phỏng PR mới phát hiện lỗi đã tồn tại. Ghi đúng PR đang kiểm và merge SHA của lượt chạy, để PR/commit gây lỗi là `Chưa xác minh` và gắn link hồ sơ trên PR phát hiện. Khi có bằng chứng xác minh nguyên nhân hoặc có PR sửa, kiểm label `bug` nằm trên PR tương ứng. |
| Severity và Priority | Mô phỏng hai bug cùng Severity và khác Priority. Ghi cả hai trường ở cột riêng và xác nhận có thể cập nhật thứ tự ưu tiên độc lập với mức ảnh hưởng. |
| Kết luận triage và retest | Kiểm `Duplicate` có link bug gốc và `Not a bug` có nguồn đặc tả. Hai mục giữ được bằng chứng trong nhật ký triage. `Won't fix` có lý do và nguồn quyết định, được đếm riêng. Với bug đã sửa, chỉ tính vào `Closed` sau khi retest đạt và có link test hồi quy phù hợp hoặc lý do chọn kiểm tay kèm bằng chứng. |
| Nhiều tab cùng có lỗi | Mô phỏng ba tab trong một workbook. Hai tab chung nguyên nhân dùng cùng mã và có hồ sơ gốc với người phụ trách. Tab thứ ba có mã riêng. Tổng quan hiện ba dòng, ba link và hai bug duy nhất. Retest đạt một tab, tab còn lại chờ thì mã chung vẫn được đếm một lần ở `Fixed — chờ retest`. Khi đủ retest, mã chuyển sang `Closed`. |
| Bug có ở cả API và Screen | Đặt hồ sơ gốc ở API, dòng bằng chứng ở Screen. Chuyển hồ sơ gốc lần lượt từ `Fixed — chờ retest` sang `Closed`, rồi mở lại trên API. Screen vẫn tính một mã ở nhóm **Theo dõi ở workbook khác**. Link mở đúng trạng thái gốc mới nhất, và chỉ workbook có hồ sơ gốc tính mã vào các nhóm trạng thái xử lý. |
| Mốc publish testcase | Khi CI fail trước bước ghi, mốc hoàn tất giữ nguyên còn tổng quan bug vẫn hiện hồ sơ mới. Kiểm lỗi đặt dấu ở một workbook dừng trước khi đổi dữ liệu testcase. Mô phỏng tiếp lỗi sau khi API đã ghi và trước khi Screen ghi xong. Hai workbook giữ mốc cũ và dấu chưa xác nhận. Kiểm lỗi chốt mốc Screen sau khi dữ liệu và snapshot đã ghi xong. Chạy lại và đọc lại hai workbook, xác nhận mốc khớp lượt mới, dấu chưa xác nhận được xóa, kết quả đúng và không trùng dòng. |
| Tổng quan cập nhật theo nguồn | Trên các workbook thử tương ứng, thêm rồi cập nhật bug ở tab chi tiết. Xác nhận tổng quan cập nhật ngay cả khi chưa có publish CI. Kiểm nguồn trống báo 0, nguồn lỗi báo rõ, link mở đúng `gid`; kiểm riêng kịch bản `update_summary_dashboard` gọi `insert_row` (`insertDimension` toàn hàng trước `Total`) khi danh sách bug ở `AA:AG` và/hoặc bảng nguồn `AI:AJ` dài hơn bảng testcase `A:Q`, xác nhận công thức mảng ở đầu tab không bị đứt, bảng nguồn lọc qua dòng trắng mới chèn, và cả công thức testcase lẫn Bug Log + link `gid` đều còn đúng. |
| Bàn giao Sheets | Ghi hồ sơ `/history` sau khi xác nhận workbook Screen và `gid` của tab `Manual E2E`. Đọc lại hồ sơ trên tab chi tiết và dòng hiển thị trên `Report`. Đọc lại khu vực tổng quan của cả hai workbook và mở link từ README đến đúng nguồn. Kiểm tra nguồn lưu lỗi TRX trong báo cáo AGRI-145. |
| Guard hiện hành | Chạy regression TRX và kiểm tra cấu hình gate bằng các lệnh dưới đây. Trong thư mục tạm, ghi `results.json` theo mẫu bên dưới rồi chạy validator. Kỳ vọng exit `0` với `Passed`, exit `1` với `Failed` hoặc `Blocked`, exit `2` kèm `missing testcase results` khi thay `DEMO-01` trong JSON bằng `DEMO-02`. Đây là bằng chứng validator cục bộ và cấu hình gate, với phạm vi CI live ghi `Unrun` khi chưa chạy. |
| Diễn tập GitHub Actions | Trên Draft PR thử, tạo một ca fail có chủ đích, mở được artifact hoặc log, ghi SHA và run/attempt, xác nhận `testcase-gate` fails và `sheets-sync` skipped. Sửa ca trên cùng PR rồi kiểm đúng testcase đạt ở revision mới và liên kết với bằng chứng fail. |
| Readback lệch sau ghi | Mô phỏng hai workbook nhận lệnh ghi nhưng readback có ID hoặc trạng thái lệch artifact. Cả hai giữ mốc hoàn tất trước đó và dấu chưa xác nhận. Chạy lại, đọc lại kết quả cùng snapshot, rồi xác nhận hai mốc mới được chốt. |

```json
{"cases": [{"id": "DEMO-01", "status": "Passed", "execution": "Auto"}]}
```

```powershell
python -B -m unittest discover -s tools/testcase-workflow -p 'test_api_trx_artifacts.py' -k test_preserves_trx_when_run_directory_already_exists -v
python -B -m unittest discover -s tools/testcase-workflow -p 'test_config_contracts.py' -k test_sheets_publish_requires_main_and_the_testcase_gate -v
python -B -S tools/testcase-workflow/validate_results.py "<thư-mục-tạm>" --expected-id DEMO-01
git diff --check
```

Trước bàn giao thay đổi dưới `tools/testcase-workflow/`, chạy checklist đầy đủ gồm `compileall`, toàn bộ unittest, `sync --dry-run` và kiểm diff/trạng thái Git. [Checklist testcase workflow](../../.agents/rules/testcase_workflow_rules.md#5-mandatory-verification-checklist)

Nếu thiếu quyền ghi hoặc chưa xác nhận vùng trên workbook thật, ghi `Blocked` cho bước ghi và readback tương ứng. Khép lượt bằng cập nhật khối trạng thái và mục theo thời gian gồm `Changed`, `Verified`, `Remaining` trong báo cáo và task log. Ghi riêng kiểm tra trên fixture, CI và readback Sheets thật. [Quy tắc bàn giao](../../.agents/rules/project_rules.md#4-ongoing-task-log--completion-report)
