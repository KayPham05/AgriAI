# Kế hoạch mở rộng độ phủ API trên Google Sheets

> Bảng mốc bên dưới ghi số liệu khi đợt mở rộng được thiết kế. Registry hiện có 128 ID sau khi loại Viewpoint. Số bản ghi artifact đầy đủ vẫn là 131.

## Phạm vi và mục tiêu

Readback sau PR #90 trên `main` tại `059e7fb8fa0f6a8d35f1f803b0562daf4995a257` xác nhận **44 ID API trên 15 tab**. Đợt tách thêm 8 ID trên các tab hiện có. Readback sau PR #91 xác nhận **52/52 ID API `Passed` trên 15 tab** tại `529e61f2763255d0dcfda0620dd8114eff0bf2a6`, baseline của đợt mở rộng. Kế hoạch này thêm **34 ID**, gồm 5 ca ban đầu, 19 ca trên 4 tab mới và 10 ca trên các tab hiện có. Mục tiêu cuối là **86 ID API trên 19 tab**. [Job publish PR #90](https://github.com/KayPham05/AgriAI/actions/runs/46571929315/job/142388829466) · [Job publish PR #91](https://github.com/KayPham05/AgriAI/actions/runs/46661445237/job/142694670141).

Tám ID của đợt tách cần có trong baseline là `API-HEALTH-05`, `API-HEALTH-06`, `API-PROFILE-05`, `API-ADMIN-06`, `API-ADMIN-07`, `API-GUEST-SAVE-05`, `API-PRED-12` và `API-PRED-13`.

| Mốc kiểm tra | API / tab | ID .NET | ID registry | Bản ghi khi gom đủ artifact CI |
|---|---:|---:|---:|---:|
| Baseline sau PR #90 | 44 / 15 | 42 | 87 | 89 |
| Baseline đầu vào sau đợt tách | 52 / 15 | 50 | 95 | 97 |
| Mốc nội bộ sau phần 1 | 57 / 15 | 55 | 100 | 102 |
| Mốc nội bộ sau phần 2 | 76 / 19 | 74 | 119 | 121 |
| Sau cả ba phần | **86 / 19** | **84** | **129** | **131** |

Mốc cuối gồm 84 ID .NET, 2 ID API live, 42 ID Screen có runner và 3 bản ghi `RUN-*`. Registry còn có 1 ID Viewpoint. Mỗi ID ánh xạ đến một kết quả tổng hợp trong artifact. Dùng xUnit theory cho các biến thể cùng hành vi và kiểm đủ từng biến thể trong TRX. Sheets tự cập nhật sau khi `testcase-gate` thành công. Lượt có `Failed` hoặc `Blocked` xem kết quả mới trong artifact. Việc siết mã thu hồi phiên `API-RESET-03` vẫn theo [follow-up backend đã ghi nhận](../reports/AGRI-145/README.md#2026-12-01-1029-0700-xử-lý-các-điểm-nhỏ-sau-review-pr-90).

## Số testcase theo từng API name

| # | API name | Sau đợt tách | Bổ sung | Sau mở rộng |
|---:|---|---:|---:|---:|
| 1 | CreatePrediction | 13 | 0 | 13 |
| 2 | GetHealth | 2 | 0 | 2 |
| 3 | Login | 5 | 0 | 5 |
| 4 | GetMe | 1 | 3 | 4 |
| 5 | AdminAuthorization | 7 | 0 | 7 |
| 6 | GuestSave | 4 | 1 | 5 |
| 7 | PredictionHistory | 4 | 0 | 4 |
| 8 | DeleteCatalog | 2 | 2 | 4 |
| 9 | CreateProfile | 2 | 0 | 2 |
| 10 | ProfileAccess | 3 | 0 | 3 |
| 11 | PublicKnowledge | 1 | 2 | 3 |
| 12 | DependencyHealth | 3 | 1 | 4 |
| 13 | ResetPassword | 3 | 1 | 4 |
| 14 | DeletePrediction | 1 | 2 | 3 |
| 15 | PrivateImage | 1 | 3 | 4 |
| 16 | **ChangePassword** | 0 | 5 | **5** |
| 17 | **AdminLogoutAll** | 0 | 6 | **6** |
| 18 | **PublicMedicines** | 0 | 4 | **4** |
| 19 | **UserProfile** | 0 | 4 | **4** |
| | **Tổng** | **52** | **34** | **86** |

## Phần 1 — Mở rộng 4 tab hiện có

| ID dự kiến | Tab | Hành vi và kết quả kỳ vọng | Nguồn xUnit hiện có |
|---|---|---|---|
| `API-IMAGE-02` | `PrivateImage` | Xác nhận chủ tài khoản đọc được ảnh trước khi mô phỏng mất object. GET ảnh sau đó → `404`, GET chi tiết dự đoán → `200` với đúng ID. | `MissingStorageObject_ReturnsNotFoundAndKeepsHistory` |
| `API-IMAGE-03` | `PrivateImage` | Xác nhận chủ tài khoản đọc được ảnh trước khi đánh dấu metadata đã xóa. GET ảnh sau đó → `404`, GET lịch sử → `200` và vẫn chứa đúng ID dự đoán. | `DeletedImageMetadata_ReturnsNotFoundWithoutDeletingHistory` |
| `API-HIST-06` | `DeletePrediction` | Admin gọi GET `/api/predictions/{id}` và GET `/api/predictions/{id}/images/{imageId}` của tài khoản khác → `404`. DELETE `/api/predictions/{id}` → `204`. Sau xóa, chủ gọi hai route GET trên → `404` và object được dọn. | `Admin_CanDeleteForeignPredictionButCannotReadItsPrivateResult` |
| `API-AUTH-07` | `GetMe` | Cùng tài khoản có phiên A và B. Logout A → `204`, `/me` bằng A → `401`, bằng B → `200`. DB ghi nhận chỉ A bị thu hồi. | `Scenario1_MultiDeviceLogout_ShouldRevokeOnlyCurrentSession_AndKeepOtherSessionActive` |
| `API-KNOW-02` | `PublicKnowledge` | Public GET ban đầu → `200`. Gỡ liên kết cây–bệnh duy nhất → `200`, giữ tiêu đề, nội dung và URL nguồn, trả cờ phê duyệt/công khai về `false`. Public GET sau sửa → `404`, admin GET → `200` với đúng bài đã gỡ liên kết. | `DocumentLinkEdit_ShouldReturnRevokedPublication_WithoutChangingArticleText` |

Sau phần này, `PrivateImage` có 3 ca và ba tab còn lại có 2 ca mỗi tab. [Nguồn dự đoán](../../backend/tests/AgriVision.ApiTests/Controllers/PredictionContractTests.cs#L171) · [Nguồn xác thực](../../backend/tests/AgriVision.ApiTests/Controllers/AuthImprovementTests.cs#L141) · [Nguồn tài liệu](../../backend/tests/AgriVision.ApiTests/Controllers/KnowledgeMedicineTests.cs#L529) · [Ma trận hiện tại](../reports/AGRI-145/api_contract_acceptance.md).

## Phần 2 — Thêm 19 testcase trên 4 tab mới

Tên tab dùng ID đầu nhóm và route chính. Mọi dòng trong nhóm dùng cùng `summary_name` để dashboard hiển thị đúng tên API. Ghi method, route, biến thể và status ở phần request và expected status của từng dòng. Các mức P0/P1 sau đây là ưu tiên triển khai.

| API name | Tên tab |
|---|---|
| `ChangePassword` | `API-CHANGE-PASSWORD-01 POST /api/users/change-password` |
| `AdminLogoutAll` | `API-ADMIN-LOGOUT-01 POST /api/admin/users/{id}/logout-all` |
| `PublicMedicines` | `API-MEDICINE-01 GET /api/medicines` |
| `UserProfile` | `API-USER-PROFILE-01 GET /api/users/profile` |

### ChangePassword — POST `/api/users/change-password`

| ID dự kiến | Ưu tiên | Ca kiểm và kết quả kỳ vọng | Cách triển khai |
|---|---|---|---|
| `API-CHANGE-PASSWORD-01` | P0 | Đổi mật khẩu với mã hợp lệ → `204` rỗng. Hai token cũ nhận `401`, mật khẩu cũ đăng nhập `401`, mật khẩu mới đăng nhập `200` với token dùng được cho đúng tài khoản. | Dùng `Scenario4_ChangePassword_ShouldRevokeAllExistingSessions_AndRequireNewPassword`, bổ sung kiểm body `204` và `/me` bằng token mới. |
| `API-CHANGE-PASSWORD-02` | P0 | Thiếu challenge ID hoặc thiếu mã → `400` với thông báo thiếu trường xác minh. Mật khẩu cũ và phiên hiện tại vẫn dùng được. Challenge chưa bị dùng và `FailedAttempts` giữ nguyên. | Thêm theory HTTP hai biến thể, mỗi biến thể dùng tài khoản riêng và challenge đã cấp qua `IssuePasswordChangeCodeAsync` với inbox giả. Bỏ đúng một trường, giữ mật khẩu đầu vào hợp lệ. |
| `API-CHANGE-PASSWORD-03` | P0 | Đổi mật khẩu lấy khóa DB trước lượt login bằng mật khẩu cũ. Đổi trả `204`, login trả `401`. DB chỉ còn phiên gốc đã thu hồi. | Dùng `Scenario5_Race_PasswordChangeBeforeLogin_ShouldRejectLoginWithOldPassword`. |
| `API-CHANGE-PASSWORD-04` | P0 | Login lấy khóa DB trước và trả `200`. Đổi mật khẩu kế tiếp trả `204`. Token vừa cấp nhận `401` và cả hai phiên đã bị thu hồi. | Dùng `Scenario6_Race_LoginBeforePasswordChange_ShouldRevokeNewlyIssuedToken`. |
| `API-CHANGE-PASSWORD-05` | P0 | Challenge còn hạn và mã sai → `400` với thông báo mã không hợp lệ. Mật khẩu cũ và phiên hiện tại vẫn dùng được. Challenge chưa bị dùng và `FailedAttempts` tăng đúng một. | Dùng `[Fact]` với tài khoản tổng hợp và mã đúng từ inbox giả. Gửi cùng challenge ID với một mã hợp lệ về định dạng nhưng khác mã đã phát. |

[Controller](../../backend/src/AgriVision.API/Controllers/UsersController.cs#L47) · [xUnit và fixture đồng thời](../../backend/tests/AgriVision.ApiTests/Controllers/AuthImprovementTests.cs#L302).

### AdminLogoutAll — POST `/api/admin/users/{id}/logout-all`

| ID dự kiến | Ưu tiên | Ca kiểm và kết quả kỳ vọng | Cách triển khai |
|---|---|---|---|
| `API-ADMIN-LOGOUT-01` | P0 | Admin thu hồi hai phiên của đúng tài khoản → `204` rỗng. Hai token gọi `/me` nhận `401` với Bearer challenge, `Cache-Control: no-store` và mã `admin_logout`. Hai session ID có `RevokedAt` và reason `admin_logout`. Phiên tài khoản đối chứng vẫn `200`. Audit có đúng một event `RevokeAllSessions` theo actor và target. | Viết test HTTP có FQN riêng cho ca này và giữ test gộp trong `AdminPolicyTests`. |
| `API-ADMIN-LOGOUT-02` | P0 | Guest gọi vào target có phiên đang hoạt động → `401` có Bearer challenge. Token target vẫn `200` và không phát sinh audit thu hồi của target. | Thêm `[Fact]` với client guest và target đã đăng nhập, theo mẫu `Workspace_RejectsNonAdmins`. |
| `API-ADMIN-LOGOUT-03` | P0 | Admin gọi trên chính tài khoản mình → `400`. Token của admin vẫn dùng được và không phát sinh audit thu hồi theo actor, target và action. | Thêm `[Fact]` với một admin đăng nhập và dùng chính ID đó làm target. |
| `API-ADMIN-LOGOUT-04` | P1 | Admin gọi với GUID hợp lệ nhưng user không tồn tại → `404`. Phiên đối chứng vẫn hoạt động và không phát sinh event thu hồi theo actor, target và action. | Thêm ca HTTP cho nhánh `KeyNotFoundException` của service. |
| `API-ADMIN-LOGOUT-05` | P0 | User thường gọi vào target có phiên đang hoạt động → `403`. Token target vẫn `200` và không phát sinh audit thu hồi của target. | Thêm `[Fact]` với user thường và target đăng nhập độc lập. |
| `API-ADMIN-LOGOUT-06` | P0 | Admin gọi trên tài khoản admin khác → `400`. Cả hai token vẫn dùng được và không phát sinh audit thu hồi theo actor, target và action. | Thêm `[Fact]` với hai admin đăng nhập độc lập. |

[Test policy hiện có](../../backend/tests/AgriVision.ApiTests/Controllers/AdminPolicyTests.cs#L15) · [Test quyền và validation](../../backend/tests/AgriVision.ApiTests/Controllers/AdminWorkspaceTests.cs#L20) · [Service](../../backend/src/AgriVision.Infrastructure/Services/AdminWorkspaceService.cs#L69).

### PublicMedicines — GET `/api/medicines` và `/{id}`

| ID dự kiến | Ưu tiên | Ca kiểm và kết quả kỳ vọng | Cách triển khai |
|---|---|---|---|
| `API-MEDICINE-01` | P1 | Guest lọc theo `plantId`, `diseaseId` và `search` → `200` với đúng tập ID và `totalCount`. `plantId` hợp lệ nhưng không khớp → `200` với `items` rỗng và `totalCount=0`. | Thêm test lọc riêng. Tạo một thuốc khớp cả ba điều kiện, ba đối chứng mỗi thuốc chỉ khớp hai điều kiện, và một thuốc khớp từ khóa nhưng có cây và bệnh đích trên hai liên kết khác nhau. Chọn từ khóa đủ khác biệt để phép tìm gần đúng cũng loại đúng đối chứng thiếu từ khóa. |
| `API-MEDICINE-02` | P1 | Guest đọc chi tiết thuốc công khai → `200`. DTO trả đúng ID thuốc, `uses[].plantDiseaseId` của liên kết và nội dung vừa lưu. | Dùng `Medicine_ShouldPublishWithoutApproval_AndExposeSavedUsesPublicly`, bổ sung assertion HTTP status, ID, trait và mapping vào route detail. |
| `API-MEDICINE-03` | P0 | Thuốc đang hoạt động nhưng riêng tư hoặc thuốc đã vô hiệu hóa → chi tiết `404`. Danh sách công khai → `200` và loại đúng ID, kể cả với `includeInactive=true`. | Thêm theory 2 biến thể. Ca vô hiệu hóa dùng thao tác deactivate để lưu `IsActive=false` và `IsPublic=false`. Thuốc đối chứng công khai vẫn xuất hiện, thuốc bị ẩn vẫn truy xuất được qua API admin. |
| `API-MEDICINE-04` | P1 | Với `pageSize=1`, trang 1 và 2 trả đúng ID, `pageNumber`, `pageSize` và `totalCount=2`. Trang 3 trả `200`, `items` rỗng và `totalCount=2`. `pageNumber=0`, `pageSize=0` và `pageSize=101` → `400`. | Thêm một fact cho các request phân trang. Cô lập hai thuốc bằng `plantId` và `diseaseId` của fixture. Bỏ `search` trong ca này để kiểm thứ tự theo `ProductName` với hai tên phân biệt. Kiểm thông báo lỗi phân trang ở các request `400`. |

Gắn mỗi thuốc cần xuất hiện trong danh sách với một cặp cây–bệnh đang hoạt động có loại điều kiện `Disease`.

[Controller](../../backend/src/AgriVision.API/Controllers/MedicinesController.cs#L10) · [Bộ lọc và sắp xếp](../../backend/src/AgriVision.Infrastructure/Persistence/Repositories/MedicineRepository.cs) · [Test chi tiết và vòng đời thuốc](../../backend/tests/AgriVision.ApiTests/Controllers/KnowledgeMedicineTests.cs#L23).

### UserProfile — GET và PUT `/api/users/profile`

| ID dự kiến | Ưu tiên | Ca kiểm và kết quả kỳ vọng | Cách triển khai |
|---|---|---|---|
| `API-USER-PROFILE-01` | P0 | PUT tên có khoảng trắng và kèm các trường đặc quyền → `200`. DTO của cả PUT và GET trả tên đã trim, đúng ID, email, role và trạng thái ban đầu, không có `passwordHash`. | Dùng `Profile_UpdateTrimsNameAndIgnoresPrivilegedProperties`. |
| `API-USER-PROFILE-02` | P1 | Tên dài 1 và 60 ký tự → `200`, GET trả đúng tên mới. Tên rỗng và 61 ký tự → `400`, GET vẫn trả `200` với tên fixture. | Dùng `Profile_NameBoundary_DoesNotMutateOnFailure`, bổ sung kiểm GET status và yêu cầu đủ 4 biến thể TRX. |
| `API-USER-PROFILE-03` | P0 | Guest GET và PUT → `401` có Bearer challenge. Hồ sơ của tài khoản đối chứng vẫn đọc được với tên cũ. | Thêm theory cho hai HTTP method của route này, dùng một client guest và một client đã đăng nhập. |
| `API-USER-PROFILE-04` | P0 | Hai tài khoản A/B đọc đúng hồ sơ theo credential. Sau khi A đổi tên → `200`, GET của cả hai trả `200` với đúng ID và email. Tên A thay đổi, tên B giữ nguyên. | Thêm test HTTP với hai client, đọc lại cả hai hồ sơ. |

[Controller](../../backend/src/AgriVision.API/Controllers/UsersController.cs#L31) · [Contract và test biên hiện có](../../backend/tests/AgriVision.ApiTests/Controllers/UserAuthContractTests.cs#L178).

## Phần 3 — Bổ sung 10 ca trên các tab hiện có

| ID dự kiến | API name | Ưu tiên | Hành vi và bằng chứng cần kiểm | Cách triển khai |
|---|---|---|---|---|
| `API-AUTH-08` | `GetMe` | P0 | `GET /api/auth/me` với phiên hợp lệ → `200`, đúng ID, email và role của tài khoản vừa đăng ký. DTO không có `passwordHash`. | Ánh xạ `Register_ReturnsPublicIdentityAndUsableSession`. |
| `API-AUTH-09` | `GetMe` | P0 | `GET /api/auth/me` với credential thiếu hoặc không hợp lệ → `401` có Bearer challenge, không trả DTO tài khoản. Các route được bảo vệ còn lại trong test cũng trả `401`. | Ánh xạ `ProtectedEndpoints_ShouldRejectInvalidBearer` và bổ sung assertion cho `/me`. Giữ đủ 11 biến thể của test. Nhánh thiếu credential cũng được kiểm trong `API-HIST-04`. |
| `API-GUEST-SAVE-04` | `GuestSave` | P0 | Cùng chủ tài khoản lưu dự đoán khách → `201` với đúng Location và ID, xóa → `204`, rồi lưu lại bằng cùng guest token → `404`. Không tạo lại prediction, ảnh hoặc object. Xác nhận chỉ có một lần inference và một lần upload. | Thêm test HTTP với fake inference và storage có bộ đếm, dựa trên hành vi đã có unit test `GuestSave_DoesNotResurrectADeletedSavedPrediction`. |
| `API-CATALOG-03` | `DeleteCatalog` | P1 | Admin gọi `DELETE /api/admin/catalog/plants/{id}` khi storage xóa thành công → `204` rỗng. Bản ghi cây đã xóa và audit có đúng một event theo actor và action `DeleteCatalog_plants_{id}`. Object và journal entry của đúng image key đều vắng. | Thêm `[Fact]` trên PostgreSQL với storage giả trả thành công. Tạo ảnh qua route upload catalog. Trước DELETE, kiểm cây tham chiếu đúng object và journal upload đã hoàn tất. Đếm đúng một lần gọi xóa key. |
| `API-CATALOG-04` | `DeleteCatalog` | P1 | Admin gọi cùng route khi storage trả `false` → `204` rỗng. Bản ghi cây đã xóa và audit có đúng một event. Object còn và có đúng một journal entry mới cho image key đó để cleanup. | Thêm `[Fact]` với cùng cách tạo fixture, storage giả trả `false` và đúng một lần gọi xóa key. |
| `API-KNOW-03` | `PublicKnowledge` | P1 | Trước khi tắt cặp, public detail → `200` với cả hai ID liên kết, list lọc theo từng cặp có đúng tài liệu. Sau khi tắt một cặp, public detail → `200` chỉ còn liên kết đang hoạt động. Public list → `200`, chỉ bộ lọc theo cặp đang hoạt động còn trả tài liệu. Khi tắt cả hai, public detail → `404` và tài liệu vắng khỏi public list. Admin detail vẫn trả `200` với hai liên kết và cờ xuất bản ban đầu. | Thêm test HTTP với tài liệu đã publish và hai cặp tổng hợp riêng. Tắt từng cặp bằng `PUT /api/admin/plant-diseases/{id}/availability` → `200`, rồi lọc public list theo `plantId` và `diseaseId` của từng cặp và kiểm đúng ID tài liệu. |
| `API-HEALTH-04` | `DependencyHealth` | P1 | Khi DB lỗi và AI khỏe, `GET /api/health` → `503`, tổng `Degraded`, DB `Unhealthy`. `GET /api/health/deps` → `200`, tổng và `checks.aiService` đều `Healthy`, không có `checks.database`. Probe AI gọi upstream `/health` một lần và không thử mở kết nối DB. | Thêm test HTTP với cùng host. Bật interceptor lỗi DB sau startup, kiểm `/api/health` đã chạm interceptor, rồi so bộ đếm mở kết nối ngay trước và sau `/api/health/deps`. Dùng AI handler trả `200` và đếm cuộc gọi upstream. |
| `API-RESET-04` | `ResetPassword` | P0 | `POST /api/auth/forgot-password` với email đã đăng ký và email chưa đăng ký đều trả `202` với body rỗng. Chỉ tài khoản đã đăng ký nhận một email reset và có đúng một challenge `PasswordReset` chưa dùng trong DB. | Mở rộng `ForgotPassword_ShouldAcceptUnknownEmail` bằng hai địa chỉ tổng hợp riêng. Kiểm inbox theo từng địa chỉ và đọc token theo ID của tài khoản đã đăng ký. |
| `API-HIST-07` | `DeletePrediction` | P0 | Storage trả `false` khi xóa ảnh, DELETE dự đoán → `400` với lỗi giữ lại lịch sử. GET detail và ảnh vẫn `200`, metadata và object vẫn còn. Sau khi storage phục hồi, cùng owner xóa lại → `204`, detail và ảnh → `404`, DB và storage không còn dữ liệu tương ứng. | Thêm test HTTP với một prediction một ảnh, storage giả từ chối lần xóa đầu tiên. |
| `API-IMAGE-04` | `PrivateImage` | P1 | A đọc ảnh của mình → `200`, phiên thứ hai của cùng A đọc ảnh đó → `429` với `Retry-After` dương. Sau đó B đọc đúng bytes ảnh của B → `200`. Request `429` không gọi storage. | Mở rộng `DownloadBudget_IsPerOwner_AndLogoutRevokesOnlyCurrentSession`. Dùng host riêng với giới hạn một request ảnh/phút và storage có bộ đếm đọc. Tạo ảnh riêng qua `POST /api/predictions`, route dùng policy `prediction`, trước chuỗi GET dùng policy `image`. Dùng tài khoản thứ ba cho lượt đọc ảnh A trả `404`. Giữ kiểm logout và xác nhận `/me` phiên A thứ hai vẫn `200` sau khi phiên A đầu đăng xuất. |

`GetHealth` giữ **2 ca** cho DB sẵn sàng và DB lỗi. `CreateProfile` giữ **2 ca** cho vòng đời và biên độ dài tên. `ProfileAccess` có **3 ca**, ứng với khách, user khác chủ và admin khác chủ. `PublicKnowledge` và `DeletePrediction` đạt **3 ca** mỗi nhóm. `DeleteCatalog` và `DependencyHealth` đạt **4 ca** mỗi nhóm. [Ma trận sau PR #90](../reports/AGRI-145/api_contract_acceptance.md) · [Test hồ sơ](../../backend/tests/AgriVision.ApiTests/Controllers/AgriculturalProfilesControllerTests.cs) · [Test health](../../backend/tests/AgriVision.ApiTests/Controllers/HealthContractTests.cs).

## Trình tự triển khai và nghiệm thu

1. **Xác minh baseline 52 ID và hoàn tất mốc nội bộ 57 ID.** Đồng bộ `origin/main` và xác nhận SHA đã publish của đợt tách tồn tại trong Git local. Đối chiếu readback 52 ID/15 tab, gồm tám ID đã tách và hai ca live `API-HEALTH-01`, `API-PRED-GUEST-01`, với registry. Ghi SHA, run và attempt làm bằng chứng baseline. Kiểm tra xung đột ID với registry và lịch sử. Nếu `main` đã có thay đổi liên quan, đối chiếu chênh lệch và cập nhật mốc trước khi sửa registry. Tái sử dụng năm test hiện có theo bảng phần 1. Dùng một PR cho đợt mở rộng 52→86.
2. **Hoàn tất 19 ca trên bốn tab mới để đạt 76 ID.** Làm `ChangePassword` (5 ca) và `AdminLogoutAll` (6 ca) trước, rồi đến `UserProfile` và `PublicMedicines` (4 ca mỗi tab). Dùng PostgreSQL disposable, inbox giả cho challenge và dữ liệu riêng theo từng test. Xác nhận HTTP status, body/header và trạng thái sau request theo từng ca.
3. **Bổ sung 10 ca ở các nhóm hiện có để đạt 86 ID.** Ưu tiên bảo toàn dữ liệu, phạm vi xác thực và hành vi phát lại. Đối chiếu số ca cuối theo từng API name với bảng kế hoạch trước khi chạy CI.
4. **Ánh xạ và kiểm biến thể.** Cập nhật `tools/testcase-workflow/config/cases/`, `tools/testcase-workflow/config/test-groups.json` và `backend/tests/AgriVision.ApiTests/Contracts/api_manifest.json`. Mỗi ID .NET có đúng một `source_test` và một selector `FullyQualifiedName=` duy nhất. Giữ các trait `ApiCase` và ánh xạ manifest hiện có. Với test chưa có trait, thêm một trait duy nhất rồi liên kết các method/route thực sự được assert. Cập nhật `test_config_contracts.py` để kiểm tập ID, 84 selector .NET, đúng 2 ID live và phân bố ID trên cả 19 tab. Điền đủ `summary_name`, request và `expected_status`/`expected_body`/`expected_database` theo các assertion của mỗi dòng. Giữ ngưỡng TRX từ baseline 52 ID, ghim ngưỡng cho các theory trong bảng dưới và kiểm đúng một kết quả TRX cho mỗi nhánh mới tách riêng thành `[Fact]`. Đối chiếu tập tên hoặc đầu vào biến thể trong TRX gốc để phát hiện bản ghi thiếu hoặc trùng. [Guard registry và selectors](../../tools/testcase-workflow/tests/test_config_contracts.py#L123) · [Quy chuẩn kiểm thử](../../TESTING.md).
5. **Kiểm chứng local.** Restore theo lock/dependency của repo và chạy `workflow.py run api` trên PostgreSQL disposable với `AGRIVISION_RESULT_DIR` mới. Kiểm đúng **85 bản ghi `Passed`** gồm tập 84 ID .NET và `RUN-api`, kèm TRX gốc của invocation. Kiểm lại các fixture thay đổi về đồng thời/giới hạn với tài nguyên mới theo mục ổn định của `TESTING.md`. Chạy `compileall`, workflow unittest và `workflow.py sync --dry-run` trong checkout thử có state sạch (`.cache/testcase-workflow/state.json`) và `AGRIVISION_CASES_BEFORE_SHA` trỏ SHA đầy đủ đã publish baseline 52 ID. Kỳ vọng tập `add` đúng 34 ID trong kế hoạch, 0 `move`, 0 `deprecated_ids` và 129 ID tổng. [Hướng dẫn workflow](../../tools/testcase-workflow/README.md) · [Quy chuẩn kiểm thử](../../TESTING.md).
6. **Kiểm fixture Sheets 52→86.** Giữ các fixture lịch sử 4→44, 14→44 và fixture 44→52 của đợt tách. Bắt đầu fixture mới với snapshot 95 ID, 15 tab API, 0 pending và bộ artifact giả đủ 131 ID. Chạy sync hai lần từ hai state local sạch khác nhau với cùng artifact và cùng workbook giả để kiểm lần hai dựa trên snapshot workbook. Đối chiếu tập ID, cột H–M, công thức, hyperlink, `sheetId` các tab cũ và dữ liệu chỉnh tay. `Report bug` có 19 dòng tab và tổng 86 Passed. Xác nhận nội dung Manual được bảo toàn, `overlap = 0`, snapshot ẩn có đúng 129 ID và 0 pending sau mỗi lần. Giữ ngưỡng fake client tối đa 30 GET mỗi lượt, dưới 60 GET cho hai lượt và đúng một GET metadata cho mỗi workbook mỗi lượt. [Fixture hiện có](../../tools/testcase-workflow/tests/test_api_expansion_sync.py).
7. **Dừng để người dùng review trước commit.** Sau khi hoàn tất code và kiểm thử local, giữ thay đổi trong working tree. Tóm tắt diff, gửi kết quả kiểm thử và các mục còn vướng để người dùng review. Chỉ stage hoặc commit sau khi người dùng đã review và yêu cầu rõ ràng. Push và mở PR khi được người dùng yêu cầu.
8. **Kiểm CI của PR.** Ghi PR head SHA, checkout SHA của các job tạo artifact, run ID và attempt. Xác nhận `ci-gate` và `testcase-gate` trên cùng checkout SHA. Chạy `validate_results.py` với registry và ba ID `RUN-api`, `RUN-screen`, `RUN-playwright` trên bốn artifact backend, frontend, Playwright và live-contract từ đúng lượt chạy. Yêu cầu đúng **131 ID duy nhất, tất cả `Passed`**, rồi đối chiếu TRX theo bước 10. [Bộ kiểm artifact](../../tools/testcase-workflow/validate_results.py) · [Workflow PR](../../.github/workflows/testcase-workflow.yml#L231).
9. **Publish trên `main`.** Khi kiểm trước lượt publish, dùng quyền đọc để xác nhận `_AgriVision Sync State` đang ẩn và payload hợp lệ. Nếu trạng thái bất thường, lưu bằng chứng và chẩn đoán dựa trên snapshot/pending hiện tại trước khi chạy lại. Sau merge, theo dõi hai workflow của SHA merge. Job `sheets-sync` tự chạy với push `main` khi biến `AGRIVISION_WRITE_SHEETS=true`, sau `testcase-gate`. `ci-gate` chạy trong workflow riêng và là điều kiện nghiệm thu. Nếu cần publish thủ công hoặc merge SHA đã cũ, xác nhận tip `main`, đối chiếu registry/ma trận và kiểm `ci-gate` đã pass trên SHA đó, rồi dispatch **Testcase workflow** trên `main` với `force_sheets_sync=true`. Lượt dispatch tự chạy `testcase-gate` trước khi ghi. Ghi SHA merge, SHA publish và các run/attempt tương ứng. Nếu tập ID hoặc phân bố tab đã thay đổi trên `main`, cập nhật mốc nghiệm thu theo registry của SHA sẽ publish trước khi dispatch. Dùng job Sheets được bảo vệ và tránh sync local song song. [Workflow publish](../../.github/workflows/testcase-workflow.yml#L273) · [Kiểm tra tip `main`](../../tools/testcase-workflow/verify_publish_revision.py).
10. **Readback và lưu bằng chứng.** Sau khi hai gate và `sheets-sync` thành công trên SHA publish, yêu cầu đúng tập **86/86 ID API active `Passed` trên 19 tab**. Bốn tab mới có lần lượt 5 ca `ChangePassword`, 6 ca `AdminLogoutAll`, 4 ca `PublicMedicines` và 4 ca `UserProfile`. Đối chiếu giá trị H–M với registry và artifact. `Report bug` phải có 86 total, 86 Passed, 0 Failed/Blocked/Not run. Đọc lại snapshot ẩn với đúng 129 ID, 0 pending, kiểm Manual và `overlap = 0`. Đối chiếu 84 ca .NET theo `results.json`, `run_id`, selector, tên biến thể và TRX gốc, cùng 2 ca live theo job/artifact nguồn. Với TRX tái sử dụng, ghi CI run, attempt, checkout SHA và SHA-256 khớp nguồn. Với TRX chạy trực tiếp, ghi run, job, attempt, checkout SHA và SHA-256 của artifact Testcase workflow. Cập nhật báo cáo và task log theo quy tắc repo.

| ID mới ánh xạ tới theory | `min_trx_matches` |
|---|---:|
| `API-AUTH-09` | 11 |
| `API-CHANGE-PASSWORD-02` | 2 |
| `API-MEDICINE-03` | 2 |
| `API-USER-PROFILE-02` | 4 |
| `API-USER-PROFILE-03` | 2 |

**Điều kiện chốt.** Cả 34 ID mới có bằng chứng chạy, hai gate và job publish thành công, readback đúng tập 86 ID và phân bố của cả 19 tab khớp ma trận. Nếu một ca phát hiện sai contract, ghi lỗi theo nhóm và xử lý trong phạm vi được duyệt trước khi công bố kết quả. Owner/reviewer và lịch triển khai theo phân công của Jira và quy tắc repo.
