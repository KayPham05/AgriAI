# AGRI-145 — Tách testcase API để báo kết quả riêng trên Google Sheets

## Mục tiêu và baseline

Tách các tình huống cần theo dõi độc lập trong 7 ID API đang gộp biến thể. Đợt này thêm **8 ID** để tăng từ **44 lên 52 ID API trên 15 tab**. Hai biến thể của cùng một testcase có thể cho kết quả khác nhau. Sau khi tách thành hai ID, chúng được đếm riêng trong tổng quan khi bộ kết quả được đồng bộ.

Baseline là kết quả đã đọc lại sau PR #90 tại `059e7fb8fa0f6a8d35f1f803b0562daf4995a257` với 44/44 dòng API `Passed`, 15 tab và snapshot có 87 ID, 0 pending. Trước khi sửa, xác nhận revision baseline có trong Git local, đối chiếu registry với `main` và kiểm các ID dự kiến trong registry và lịch sử. Đợt này dùng các tình huống và assertion hiện có, tập trung vào cách từng ca được báo cáo. [Báo cáo baseline](../reports/AGRI-145/README.md#2026-12-01-1107-0700-khôi-phục-publish-và-nghiệm-thu-api-trên-main) · [Dashboard](https://docs.google.com/spreadsheets/d/1BBHMgQMQMMFzrMlxzjRHDd73QATmPVUvqpf6gKkjsUg/edit#gid=0)

## Ma trận tách testcase

| API name | ID hiện tại và phạm vi sau khi tách | ID bổ sung và phạm vi | Số dòng trước → sau |
|---|---|---|---:|
| DependencyHealth | `API-HEALTH-03` kiểm AI khỏe, API trả `200` | `API-HEALTH-05` kiểm AI trả HTTP `503`. `API-HEALTH-06` kiểm lỗi kết nối tới AI. Cả hai trả `503` cho client. | 1 → 3 |
| ProfileAccess | `API-PROFILE-03` kiểm user khác chủ | `API-PROFILE-05` kiểm admin khác chủ. Mỗi ca kiểm list rỗng, đọc/sửa/xóa nhận `404` và chủ vẫn đọc được dữ liệu gốc. | 2 → 3 |
| AdminAuthorization | `API-ADMIN-01` kiểm khách nhận `401` trên các route hiện có. `API-ADMIN-03` kiểm vô hiệu hóa tài khoản và thu hồi phiên. | `API-ADMIN-06` kiểm user thường nhận `403` trên cùng các route. `API-ADMIN-07` kiểm đổi role và thu hồi phiên cũ. | 5 → 7 |
| GuestSave | `API-GUEST-SAVE-02` kiểm token rỗng hoặc quá ngắn nhận `400` | `API-GUEST-SAVE-05` kiểm token đúng định dạng nhưng không tồn tại nhận `404`. | 3 → 4 |
| CreatePrediction | `API-PRED-08` kiểm lỗi AI không khả dụng trả `503` cho dự đoán khách. `API-PRED-10` kiểm lỗi AI và bảo toàn lịch sử của tài khoản. | `API-PRED-12` kiểm phản hồi AI lỗi trả `502` cho dự đoán khách. `API-PRED-13` kiểm lỗi lưu ảnh trả `503` và bảo toàn lịch sử của tài khoản. | 11 → 13 |

Mười API name còn lại giữ phân bố hiện tại. `API-PROFILE-02` và `API-HIST-04` tiếp tục gộp các route kiểm quyền của khách theo cùng một tình huống. Các request nối tiếp trong một vòng đời giữ chung một ID. `API-HEALTH-04` dành cho ca AI khỏe khi DB lỗi trong đợt mở rộng.

## Triển khai

1. Tổ chức lại **16 biến thể xUnit hiện có** thành **14 `[Fact]` và một theory hai biến thể**. Dùng lại fixture, helper và toàn bộ assertion của từng nhánh. Ví dụ ở `DependencyHealth`, cả ba ca tiếp tục kiểm database khỏe. Ở `AdminAuthorization`, giữ kiểm phiên cũ và cả hai alias audit cho từng ca vô hiệu hóa hoặc đổi role.
2. Cập nhật cùng tập ID trong registry API, `test-groups.json` và API manifest. Mỗi ID .NET có một `source_test` và một selector `FullyQualifiedName=` duy nhất. Mỗi `[Fact]` đã tách phải có đúng một kết quả TRX. Giữ `min_trx_matches=2` cho hai biến thể còn lại của `API-GUEST-SAVE-02`. Mỗi method xUnit có trait `ApiCase` duy nhất và ánh xạ các route thực sự được assert.
3. Giữ ID và tab của bảy dòng hiện có. Cập nhật tên, dữ liệu kiểm thử và kết quả kỳ vọng theo phạm vi mới. Sync sẽ cập nhật ô còn khớp snapshot trước đó. Nếu một ô do người dùng sửa vẫn mô tả ca gộp, ghi tab, địa chỉ ô và nội dung đề xuất vào phần bàn giao để người dùng duyệt. [Quy tắc cập nhật dòng](../../tools/testcase-workflow/tcworkflow/sheets/rows.py#L229)
4. Cập nhật các kiểm tra registry để xác nhận phân bố mới và 15 selector thuộc các nhóm tách. Giữ các fixture lịch sử 4→44 và 14→44 ở mốc cũ, dùng dữ liệu baseline cố định cho kỳ vọng lịch sử. Thêm fixture 44→52 cho tập ID mới. [Kiểm tra registry](../../tools/testcase-workflow/tests/test_config_contracts.py) · [Fixture Sheets](../../tools/testcase-workflow/tests/test_api_expansion_sync.py)

## Kiểm thử local và điểm dừng trước commit

| Mốc | API / tab | ID .NET | ID registry | Bản ghi CI, gồm `RUN-*` |
|---|---:|---:|---:|---:|
| Baseline đã nghiệm thu | 44 / 15 | 42 | 87 | 89 |
| Sau đợt tách | 52 / 15 | 50 | 95 | 97 |

- Chạy `workflow.py run api` trên PostgreSQL disposable với thư mục `AGRIVISION_RESULT_DIR` mới. Kiểm đúng **51 bản ghi `Passed`** gồm 50 ID .NET và `RUN-api`. Đối chiếu TRX gốc để xác nhận tất cả 16 biến thể ban đầu vẫn được chạy, gồm 14 fact và hai biến thể theory tách theo bảng.
- Chạy workflow unittest, `compileall` và `workflow.py sync --dry-run` với state sạch. Dùng `AGRIVISION_CASES_BEFORE_SHA` trỏ SHA baseline đầy đủ. Dry-run phải báo đúng tập **8 ID thêm**, **0 di chuyển**, **0 ngừng dùng** và tổng 95 ID trong registry. Hai ID live vẫn là `API-HEALTH-01` và `API-PRED-GUEST-01`. [Hướng dẫn workflow](../../tools/testcase-workflow/README.md) · [Quy chuẩn kiểm thử](../../TESTING.md)
- Chạy fixture Sheets 44→52 hai lần với cùng workbook giả và hai state local sạch. Kiểm đúng tập 52 ID, 15 tab, mô tả mới của các dòng tách, cột H–M, công thức và liên kết `Report bug`. Kiểm lần hai giữ ID và tab ổn định, snapshot ẩn có 95 ID và 0 pending, dữ liệu Manual được bảo toàn và `overlap = 0`.
- Kiểm riêng tình huống `API-PROFILE-03` có kết quả TRX `Passed` và `API-PROFILE-05` thiếu kết quả TRX nên thành `Blocked`. Mô phỏng đầu vào này trong fixture đồng bộ để chứng minh hai dòng giữ trạng thái riêng và phần tổng quan cộng 1 Passed, 1 Blocked từ hai dòng đó. Lượt CI thực tế có Blocked xem kết quả mới trong artifact vì `sheets-sync` chỉ publish sau khi `testcase-gate` thành công. [Điều kiện publish](../../.github/workflows/testcase-workflow.yml#L273)
- **Khi code và kiểm thử local hoàn tất, bàn giao diff, kết quả test và các mục còn vướng để người dùng review.** Giữ thay đổi trong working tree. Chỉ stage hoặc commit sau khi người dùng đã review và yêu cầu rõ ràng. Push và mở PR theo yêu cầu của người dùng.

## Nghiệm thu sau khi người dùng review

Sau khi được yêu cầu tiếp tục, xác nhận `ci-gate` và `testcase-gate` cùng revision. Kiểm **97 bản ghi CI duy nhất đều Passed** trên bộ artifact, gồm 50 ID .NET, 2 API live, 42 Screen và 3 bản ghi `RUN-*`. Sau merge, xác nhận publish trên `main` và đọc lại đúng **52/52 dòng API active Passed trên 15 tab**, đủ tám ID mới, snapshot 95 ID và 0 pending. Ghi SHA merge, SHA publish, run, attempt và link artifact vào báo cáo và task log.

Sau readback, dùng SHA đã publish của đợt tách làm baseline cho đợt mở rộng. [Kế hoạch mở rộng 52→86](AGRI-145-api-coverage-follow-up-plan.md)
