# AGRI-145 — Mở rộng và nghiệm thu 30 API testcase P0/P1

## Điểm xuất phát

[PR #83](https://github.com/KayPham05/AgriAI/pull/83) đã merge. Job [sheets-sync trên main](https://github.com/KayPham05/AgriAI/actions/runs/46239301686/job/141273087782) thành công ở `8180d8f`. Trước triển khai, lấy main mới nhất, kiểm registry và đọc Sheet ở chế độ chỉ đọc để xác nhận số dòng active, ID, tab và snapshot. Bảo toàn thay đổi tài liệu đang có ở checkout cũ. Kế hoạch lấy 14 ca API trong registry làm mốc. Trạng thái từng ô trên Sheet cần được xác minh trực tiếp.

## Ma trận và thứ tự triển khai

Ưu tiên luồng đăng nhập, thu hồi phiên, truy cập ảnh, quyền xóa và lưu kết quả. Tiếp theo hoàn tất validation, rate limit, timeout, hồ sơ, tài liệu và health phụ thuộc. Mỗi mã trong bảng thêm tiền tố `API-`. Đăng ký mỗi ID bằng một selector FullyQualifiedName chính xác. Mỗi bước ghi method, route, điều kiện và đúng một mã dự kiến cho từng biến thể. Với luồng nhiều endpoint, nhóm theo tab route chính và ghi route phụ trong dòng chi tiết.

| ID | Method xUnit | Kết quả nghiệm thu |
|---|---|---|
| HEALTH-02 | `Database_Unavailable_ReturnsDegradedWithoutExposingConnectionError` | DB lỗi → 503 Degraded, body không lộ lỗi nội bộ. |
| HEALTH-03 | `Dependencies_ReportsHttpAndTransportFailureWithoutChangingDbHealth` | GET deps 200/503 theo trạng thái AI, GET health vẫn 200 khi DB khỏe. |
| AUTH-03 | `RegisterAndLogin_ShouldSucceed_WhenValidDataProvided` | Login hợp lệ → 200, token có giá trị và email khớp tài khoản. |
| AUTH-04 | `LoginWithTwoFactor_ShouldIssueSessionAndNoticeOnlyAfterCodeVerification` | Login 202 có challengeId, chưa phát token. Verify 200 cấp token, dùng lại mã 400. |
| AUTH-05 | `Login_InvalidFields_ReturnsBadRequest` | Login sai dữ liệu → 400. |
| AUTH-06 | `AuthBudget_RejectsRepeatedLoginWithRetryAfter` | Login vượt giới hạn → 429 có Retry-After. |
| RESET-01 | `ResetPassword_ShouldConsumeCodeAndReplacePassword` | Yêu cầu 202, verify 204, reset 204, dùng lại mã 400, login mật khẩu cũ 401 và mới 200. |
| RESET-02 | `ResetPassword_ShouldRejectWrongAndExpiredCodes` | Mã sai hoặc hết hạn → 400 ở request tương ứng. |
| RESET-03 | `ResetPassword_ShouldRevokeExistingSessions` | Reset 204, gọi GET me bằng phiên cũ → 401. |
| PRED-06 | `Prediction_ShouldRejectInvalidCredentials_InsteadOfRunningAsGuest` | Bearer không hợp lệ → 401, không gọi AI/storage hoặc lưu prediction. |
| PRED-07 | `UploadBudget_IsSharedAcrossSessionsButIndependentAcrossUsers` | Cùng user vượt budget → 429 có Retry-After, tài khoản khác còn dùng được. |
| PRED-08 | `GuestAiFailure_ShouldNotReturnSuccessOrPersistData` | Guest nhận đúng 502 hoặc 503 theo lỗi đã cấu hình của predictor, không lưu dữ liệu. |
| PRED-09 | `Kestrel_Timeout_CancelsInferenceAndReleasesConcurrencyPermit` | Request hết hạn → 504. Sau hủy, cả tám suất đều dùng lại được. |
| PRED-10 | `FailedAiOrStorage_DoesNotCreateHistoryOrOrphanObject` | User nhận 503, không tạo prediction/object. PendingImageUploads bằng 1 khi upload lỗi, bằng 0 khi AI lỗi. |
| PRED-11 | `UnexpectedFailure_ReturnsServerErrorWithoutInternalMessage` | 500 với thông điệp công khai, không lộ chi tiết lỗi. |
| GUEST-SAVE-03 | `GuestSave_EnforcesImageRateLimitWithoutPersistingRejectedPrediction` | Ca mới. Lưu token thứ nhất 201, lưu token thứ hai cùng user 429 có Retry-After dương. Kiểm theo ID cả hai ảnh/kết quả. |
| HIST-03 | `InvalidHistoryFilter_ReturnsBadRequest` | GET danh sách với filter hoặc phân trang sai → 400. |
| HIST-04 | `Guest_ShouldNotAccessPersonalOrAdminEndpoints` | Khách GET danh sách → 401. Chọn và đối chiếu đúng biến thể GET /api/predictions trong sáu biến thể của method. |
| HIST-05 | `History_ShouldIsolateAccounts_AndRejectForeignOrGuestDeletion` | GET chi tiết của người khác 404. DELETE của user khác hoặc khách 401. Chủ đọc được dữ liệu rồi xóa 204. |
| IMAGE-01 | `PrivateImage_RequiresOwnerAndLiveImage_AndDisablesCaching` | Chủ 200, đúng bytes/MIME, no-store, nosniff. Khách 401, người khác 404, ảnh hết hạn 404. |
| ADMIN-03 | `StatusOrRoleChange_RevokesTargetSessionsAndBothAuditAliasesShowActorAndTarget` | Đổi role/status 200, GET me của phiên cũ 401, hai alias audit ghi đúng người thao tác và đối tượng. |
| ADMIN-04 | `MissingUser_ReturnsNotFoundForReadAndUpdates` | Admin đọc hoặc sửa ID không tồn tại → 404. |
| ADMIN-05 | `UpdateRole_RejectsUnknownRoleWithoutChangingUser` | Role sai → 400, quyền cũ giữ nguyên. |
| CATALOG-01 | `Delete_RemovesCatalogLinksButPreservesHistoryAndSharedRecords` | Xóa cây/bệnh → khách 401, user 403, admin 204. Kiểm bản ghi dùng chung và lịch sử. |
| CATALOG-02 | `DeleteMedicine_RemovesItsUsesAndPreservesThePlantDiseasePair` | Xóa thuốc 204, xóa lại 404, loại danh mục sai 400. Cặp cây–bệnh còn tồn tại. |
| PROFILE-01 | `Owner_CanCreateListReadUpdateAndDeleteProfile` | Chủ tạo 201, đọc/sửa 200, xóa 204, đọc lại 404. |
| PROFILE-02 | `Guest_CannotManageProfiles` | Khách gọi từng method được liệt kê trong theory → 401. |
| PROFILE-03 | `OtherUserOrAdmin_CannotReadChangeOrDeleteProfile` | User khác hoặc admin đọc/sửa/xóa hồ sơ riêng → 404, chủ đọc lại được hồ sơ ban đầu. |
| PROFILE-04 | `NameBoundary_Allows150CharactersAndRejects151` | Tên 150 ký tự tạo 201, 151 ký tự tạo/sửa 400. |
| KNOW-01 | `DocumentLifecycle_ShouldRequireApproval_RevokeAfterEdit_AndSoftDelete` | Bản nháp công khai GET 404, yêu cầu công khai chưa duyệt 400. Đã xuất bản GET 200, sửa 200 rồi GET công khai 404 đến khi duyệt lại. Xóa mềm 204 và kiểm bản ghi còn trong DB. |

## Thay đổi để triển khai

- Giữ lịch sử ID. [Thiết kế ban đầu](../notes/agri_api_test_cases.md) đã dùng PRED-05 cho kết quả AI hợp lệ. Sáu ca prediction mới dùng PRED-06–11. Lấy registry làm nguồn của các ID hiện hành và ghi rõ khi nghĩa của ID lịch sử đã khác.
- HEALTH-01 chỉ mô tả nhánh live 200. PRED-01 ghi cả ba biến thể, PRED-02 chỉ nhận công cho đuôi file và thông báo lỗi. Với HIST-01, gắn 404 cho GET chi tiết. Kiểm từng assertion của các ca dùng lại, bổ sung kiểm mã cụ thể khi method chỉ đọc JSON hoặc kiểm 2xx nhưng thiết kế ghi chính xác 200.
- Tận dụng 29 method hiện có. Thêm trait cho RESET-03 và ánh xạ vào các route thực sự được kiểm. Rà mapping login thường, login 2FA và HIST-04. Trait của HIST-04 hiện gắn với GET users/profile nhưng theory thực hiện sáu request khác. Sửa mapping theo sáu request thật và xác nhận GET users/profile vẫn có test đúng. Kiểm manifest và FQN riêng.
- GUEST-SAVE-03 dùng child test host với ImageRequestsPerMinute=1, tạo hai prediction khách hợp lệ rồi đăng nhập cùng một user để gửi hai POST guest/save liên tiếp. Tránh request đọc ảnh giữa hai lần lưu vì dùng chung policy. Dùng DB disposable và kiểm theo user cùng hai prediction ID để phân biệt request được lưu với request bị từ chối. Đăng ký trait mới vào manifest.
- Bổ sung 30 ca .NET vào registry và nhóm api. Chia JSON theo nghiệp vụ để tuân ngân sách kích thước của repo. Giữ tab đang có, khai báo cố định tên tab và summary_name mới theo route chính. Cập nhật guard số lượng, tên tab, selector và đủ biến thể cho từng theory.

- Giữ bảy tab hiện có. Thêm tám tab theo route chính cho health/deps, reset-password, ảnh riêng tư, DELETE prediction, DELETE admin/catalog, POST agricultural-profiles, GET agricultural-profiles/{id} và GET knowledge-documents/{id}. Dùng ID đầu nhóm làm tiền tố và tên tổng quan lần lượt là DependencyHealth, ResetPassword, PrivateImage, DeletePrediction, DeleteCatalog, CreateProfile, ProfileAccess, PublicKnowledge. PROFILE-01/04 ở tab tạo, PROFILE-02/03 ở tab truy cập. HIST-05 ở tab DELETE, HIST-03/04 ở tab lịch sử hiện tại. Kiểm 15 tab tổng quan API. Khi đọc lại, phân biệt ô thuộc registry và ô đã sửa tay qua snapshot trước publish, ghi nhận xung đột trước khi chốt.

## Bằng chứng và điều kiện nghiệm thu

1. Chạy API suite trên PostgreSQL disposable và Docker. Dùng fake AI/storage cho các ca lỗi, Kestrel thật cho timeout. Chạy hai live adapter của registry theo workflow. Ghi nhận failure, skip hoặc thiếu biến thể theo từng ID.
2. Runner hiện parse TRX trong thư mục tạm. Khi chạy nhóm API với AGRIVISION_RESULT_DIR, lưu chính TRX của lượt đó dưới thư mục artifact riêng theo run_id trước khi dọn tệp tạm, kể cả khi suite fail và đã sinh TRX. Thêm fixture kiểm pass/fail, file thiếu và chạy lặp không đọc nhầm file cũ. CI hiện đã upload thư mục kết quả backend. Đối chiếu tên và tham số từng theory với TRX gốc rồi kiểm assertion tại SHA đã chạy. Ngưỡng min_trx_matches chỉ kiểm số lượt.
3. Nghiệm thu nhóm backend với 42 ID .NET và RUN-api. Kiểm hai ID live từ job live-contract. Sau khi gộp đủ các job, so **tập ID kỳ vọng** và kiểm trùng: 44 API, 87 ID registry gồm 42 Screen và 1 Viewpoint, 89 bản ghi artifact gồm 86 ID có runner và 3 RUN. Kiểm toàn bộ trạng thái bắt buộc là Passed. Không dùng số tổng để suy ra từng ID thành công.
4. Chạy workflow unit tests và sync --dry-run. Giữ fixture lịch sử 4→14. Bổ sung hai baseline 4→44 và 14→44, mỗi baseline sync hai lượt. Kiểm đúng tab/ID/link, dòng sửa được cập nhật, không nhân đôi, snapshot hết pending và Manual giữ nguyên với overlap bằng 0. Đo số GET từng spreadsheet và tổng qua cả hai lượt. Giữ guard lịch sử, batch read nếu cần để ngân sách quota vẫn phù hợp với số tab mới.
5. Đối chiếu head PR với checkout thực sự được CI chạy, ghi cả SHA merge thử nếu có. Sau review và merge, nghiệm thu lượt publish của main ở đúng SHA, kiểm job sync, rồi đọc lại 44 dòng active và overview. Đối chiếu H/I/J/K/M của từng dòng với thiết kế, kết quả và artifact của đúng lần chạy. Với .NET, nối run_id ở cột M với results.json và TRX. Hai live adapter hiện ghi mô tả evidence cố định, cần đối chiếu thêm ID, artifact và metadata của job publish. Ghi đầy đủ SHA/run/attempt, số đạt hoặc còn thiếu vào report và task log. Ghi live qua pipeline đã cấp quyền.
