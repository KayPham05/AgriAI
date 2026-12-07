# AGRI-200 — Database and Backend migration

- **Trạng thái** In Progress. Giai đoạn 4 xong ngày 2026-12-07: người duyệt Nguyễn Phạm Bảo Khanh ký `approved` đủ 66/66 mục của `database/content/tomato_catalog_content.json`; đã import vào stack cô lập `agri200-live` và DB chính (`agriai-postgres-1`). Thẻ kết quả chẩn đoán hiện thêm phần mô tả của bệnh. Đã sửa nhận xét review PR #100 (1 High, 3 Medium, 3/4 Low; tiêu đề tài liệu #0 chờ người duyệt ký lại): backend 287 Unit, 105 Integration, 331 API; frontend 595/595.
- **Nhánh** `AGRI-200-database-backend-migration`, tạo từ `origin/main` tại `91616bc35b40850a23f3724561caf9b9140c7610`.
- **Bằng chứng hiện tại** (2026-12-07) Dry-run DB chính: 66 approved, 194 changes, 0 `Warnings`; sau import dry-run lại 0 changes (kiểm lại lúc 13:12: 0 changes, 66/66 hash khớp); stack chính hiện đúng nội dung mới, [UI Report](ui_report.md) 10 lỗi đã sửa, 9 tồn đọng, 15 mới; 23/23 thuốc và 23/23 công dụng đã duyệt, 10/10 tài liệu công khai; 39 lượt chẩn đoán và 48 người dùng giữ nguyên. `run_live_suite.py` 13/13. Backend 278 Unit, 331 API, 103 Integration; frontend 595/595, typecheck, lint pass. Bằng chứng AI Bước 2 được giữ bên dưới. [Đặc tả](spec.md)
- **Fixture** Bộ 12 ảnh demo (một ảnh cho mỗi lớp cà chua 0–9 và 2 ảnh ngoài phạm vi) khớp nhãn 12/12 và test checkpoint thật pass 5/5 ngày 2026-12-06.
- **Tiếp theo** Commit và push lên PR #100; sửa lỗi UI theo [UI Report](ui_report.md) và [góp ý chuyển đổi](ui_tomato_only_proposals.md) (chờ duyệt); trigger `review_medicine` bỏ duyệt nhưng giữ `is_public`; bộ ảnh độc lập để bật model theo plan v8.

[Đặc tả để review](spec.md) · [Nhật ký công việc](../../task-logs/AGRI-200/AGRI-200-database-backend-migration.md) · [UI Report](ui_report.md) · [Góp ý UI cà chua](ui_tomato_only_proposals.md) · [Chạy lại DB chính](../../docker_database_guide.md#5-chạy-lại-db-chính-khi-đã-đổi-catalog-và-migration)

## Bước 1 — Kiểm kê PostgreSQL

- Docker Desktop chỉ có `agriai-postgres-1` đang chạy cho checkout `E:\AgriAI`. `pr64verify` đã dừng và là stack test có fixture riêng. Đọc riêng bảng lịch sử bằng `pg_restore --data-only --table=__EFMigrationsHistory --file=-`. Dump 17/10 có 3 migration, đến `20261007032722_DatasetV14Catalog`. Dump 23/10 có 5 migration, đến `20261017084202_OptionalAgriculturalProfiles`. Cả hai cũ hơn head trong mã nguồn. Chưa xác nhận được bản sao có lịch sử cần kiểm.
- Kỳ vọng từ mã nguồn ở `91616bc` là migration head `20261107134812_PasswordChangeTokenPurpose`, 10 cặp cà chua ở `0–9` và `Ca_phe___Dom_chay_phoma` ở `10`. Đã đối chiếu tĩnh [truy vấn](../../../database/catalog_readonly.sql), mapping migration v1.4 và 11 nhãn trong artifact.
- Chờ bản sao PostgreSQL để đọc migration head đã áp dụng, trạng thái active, UUID và thống kê lịch sử. Lượt này chưa kết nối DB.

### Kết quả trên bản sao local ngày 2026-12-05

- Nguồn là Docker Desktop `agriai-postgres-1` của checkout `E:\AgriAI`. Phiên nguồn xác nhận `transaction_read_only=on`. Archive được truyền qua bộ nhớ vào bản sao tạm PostgreSQL 16.15 có network `none`, không publish cổng. [Truy vấn kiểm kê](../../../database/catalog_readonly.sql) chạy trên bản sao với `transaction_read_only=on`, kết thúc `ROLLBACK` và container tạm đã được dọn.
- Head thực tế là `20261107134812_PasswordChangeTokenPurpose`, với 18 migration đã áp dụng. Cả 10 cặp `Ca_chua` ở index `0–9` khớp tên trong v1.4. Cây, bệnh và cặp đều active, với UUID đầy đủ. Index `10` khớp `Ca_phe___Dom_chay_phoma`. Catalog trong bản sao local đạt kỳ vọng để dùng mapping hiện có.
- Bằng chứng chi tiết, gồm UUID catalog và số liệu theo cây, nằm trong file local bị Git ignore `.cache/agri-200-db-audit/catalog-audit-20261205-145852-ddd25df4.txt`. Kết quả này áp dụng cho nguồn local đã sao chép.

| Cây trong lịch sử | Dự đoán | Có snapshot | Thiếu snapshot | Dòng Top-K |
| --- | ---: | ---: | ---: | ---: |
| Cà phê | 35 | 35 | 0 | 105 |
| Chè | 1 | 1 | 0 | 3 |
| Ngô | 1 | 1 | 0 | 3 |
| Nho | 1 | 1 | 0 | 3 |
| Sầu riêng | 1 | 1 | 0 | 3 |
| Tổng | 39 | 39 | 0 | 117 |

Bản sao có 0 liên kết thuốc và 0 liên kết tài liệu. Bước 1 đã hoàn tất. Việc tích hợp, kiểm thử API và CI thuộc các bước sau.

## Bước 2 — Tiến độ khi bàn giao

- Đã viết bản nháp [kiến trúc GSMOCNN v8](../../../ai/networks/gsmocnn_v8.py), [loader/ensemble](../../../ai/service/gsmocnn_v8.py) và cập nhật [test HTTP](../../../ai/tests/integration/test_inference_service.py). Hai ca hồi quy mới về lớp 10 thắng và đứng thứ hai đều thất bại trên FastAPI cũ trong lượt RED Docker CPU.
- Còn nối loader vào hai endpoint, cập nhật schema/cấu hình Docker và chạy lại unit, test HTTP với fake model, test checkpoint thật qua API và Docker smoke. Kết quả 4/4 ảnh demo thuộc script tham chiếu chạy trước khi tích hợp.

### [2026-12-05 18:47 +07:00] Hoàn tất Bước 2 trên Docker CPU

- **Changed** Tích hợp [hai kiến trúc](../../../ai/networks/gsmocnn_v8.py), [loader/ensemble](../../../ai/service/gsmocnn_v8.py), [FastAPI](../../../ai/service/app.py), [error schema](../../../ai/service/schemas.py), [Dockerfile](../../../ai/Dockerfile) và [Compose](../../../docker-compose.yml). Khóa revision `ca3603b9058149412bf3db444139584de58c1736` bằng SHA-256 của manifest và hai checkpoint. Nạp một lần tại startup với `weights_only=True`, `strict=True`, `eval()` và suy luận trong `inference_mode()`.
- **Pipeline** RGB, resize bilinear trực tiếp 299/384, ImageNet normalization, TTA gốc/lật ngang. Trung bình tổng log-softmax hai head tại 11 cặp, temperature 1.0, softmax từng nhánh, ensemble `0.4 × P_GSMO + 0.6 × P_PMJDM`. Xét argmax đủ 11 lớp trước Top-K. Lớp 10 thắng trả `422` với `error.code = "UNSUPPORTED_SPECIES"`. Ca thành công chỉ xuất index 0–9 với xác suất gốc và tổng điểm cà chua làm điểm nhóm.
- **API** `/predict` giữ multipart `file`, Top-3, confidence 0–1 làm tròn 6 chữ số. `/v1/predictions` giữ multipart `image`, `topK` 1–5, confidence phần trăm làm tròn 2 chữ số. Một nhóm `Ca_chua` trong response thành công. Chọn cố định `modelVersion = "gsmocnn-v8"` theo loader đã khóa revision, thay cấu hình tên model tự do. Các mã lỗi upload, validation, inference và readiness riêng biệt. Cấu hình mới dùng `AGRIVISION_GSMOCNN_V8_DIR` và mount checkpoint cha chỉ đọc. CLI cũ tiếp tục có checkpoint tại đường dẫn hiện có.
- **Verified** Image `agriai-ai-service:agri200-step2`, ID `sha256:88ad0067aa8e7db502478ee76af7714fa8ae440cc1f1a61ad52aefb2f94e221d`, CPU PyTorch 2.8.0. Lượt mới trên image này pass **62 unit**, **16 HTTP integration**, **5 checkpoint tests**. Test fake gồm lớp 10 thắng/đứng thứ hai, NaN, upload lỗi, checkpoint nhánh thứ hai thiếu/sai checksum. Test thật kiểm catalog v1.4, eval mode, điểm tham chiếu (sai số tối đa `1e-5`), Top-K 1/3/5, PNG/JPEG và lặp inference. [Log local](../../../.cache/agri-200-gsmocnn-v8/step2/built-image-tests.log)
- **Verified HTTP thật** Uvicorn khởi động bằng CMD của image, network `none`, mount checkpoint/demo chỉ đọc, gọi HTTP loopback bên trong container. **8/8 lượt gửi ảnh** pass. OpenAPI công bố error schema 422. Thiếu artifact trả liveness 200 và readiness/health 503 `MODEL_UNAVAILABLE`. Hai container test đã dừng và tự dọn. [HTTP ảnh demo](../../../.cache/agri-200-gsmocnn-v8/step2/http-ready.json) · [Thiếu artifact](../../../.cache/agri-200-gsmocnn-v8/step2/http-missing.json) · [Script local](../../../.cache/agri-200-gsmocnn-v8/step2/run-http-smoke.ps1)
- **Verified cấu hình** Compose resolve đúng thư mục `gsmocnn-v8`, checkpoint cha read-only và healthcheck `/health`. Kiểm bằng biến placeholder. [Cấu hình AI đã lọc](../../../.cache/agri-200-gsmocnn-v8/step2/compose-ai-service.json)
- **Remaining** Dừng để review Bước 2 trước Bước 3. Backend/frontend, full stack, CI `compose-smoke`, coverage và đánh giá ảnh độc lập còn ở các bước sau. Chờ quyền dùng ảnh trong repo/CI, ngưỡng, thông điệp UI và rollout/rollback theo plan.

| Ảnh demo | `/predict` | Nhãn chính và confidence | `/v1/predictions` |
| --- | --- | --- | --- |
| `ca_chua_chay_la.jpg` | 200 | `Ca_chua___Chay_la_som`, 0.693585, Top-3 `[0,6,1]` | 200, 69.36% |
| `ca_chua_khoe_manh.jpg` | 200 | `Ca_chua___Khoe_manh`, 0.607182, Top-3 `[4,8,9]` | 200, 60.72% |
| `la_lua.jpg` | 422 | `UNSUPPORTED_SPECIES` | 422, cùng mã |
| `la_xoai.jpg` | 422 | `UNSUPPORTED_SPECIES` | 422, cùng mã |

Lệnh đã chạy trong image mới từ root worktree, bind code read-only tại `/work`, demo read-only tại `/demo`, `OMP_NUM_THREADS=4`, `MKL_NUM_THREADS=4`, `AGRIVISION_GSMOCNN_V8_DIR=/work/ai/models/checkpoints/gsmocnn-v8` và `AGRIVISION_GSMOCNN_V8_SMOKE_DIR=/demo`.

```powershell
python -m unittest discover -s ai/tests/unit -t . -p 'test_*.py'
python -m unittest discover -s ai/tests/integration -t . -p 'test_*.py'
python -m unittest ai.tests.checkpoint.test_real_checkpoint -v
```

Ảnh cháy lá sớm có lớp ngoài phạm vi đứng thứ hai trong pipeline tham chiếu. API nhận ảnh này, loại index 10 khỏi Top-K và giữ điểm 0.693585. Bộ checkpoint test yêu cầu bốn ảnh demo local và fail rõ khi thiếu fixture hoặc artifact. Kết quả trên bốn ảnh là smoke kiểm chứng pipeline. [Hướng dẫn chạy](../../../ai/tests/README.md)

### [2026-12-05 19:03 +07:00] Hoàn tất Bước 3 backend .NET sau tự review

- **Changed** [Adapter FastAPI](../../../backend/src/AgriVision.Infrastructure/Services/FastApiPlantDiseasePredictor.cs) đọc status/body trước khi xử lý lỗi. Chỉ `422` có `error.code = "UNSUPPORTED_SPECIES"` được chuyển thành [exception nghiệp vụ](../../../backend/src/AgriVision.Application/Common/UnsupportedSpeciesException.cs). Middleware trả envelope `statusCode/message/code` với HTTP 422. Body sai JSON, sai schema hoặc lỗi 422 không đúng mã trả 502 qua [exception sai hợp đồng](../../../backend/src/AgriVision.Application/Common/InvalidAiResponseException.cs). Timeout, mất kết nối và upstream 5xx giữ 503. Response HTTP được dispose ở cả luồng thành công và từ chối.
- **Changed** [PredictionService](../../../backend/src/AgriVision.Application/Services/Implementations/PredictionService.cs) materialize toàn bộ Top-K và dùng [phạm vi cà chua](../../../backend/src/AgriVision.Application/Common/TomatoDiagnosisScope.cs) kiểm đúng 10 cặp index/name trước lần tra catalog đầu tiên. Index 10 bị chặn kể cả có tên cà phê hợp lệ. Kiểm tiếp index/name và tên cây–bệnh thực tế trong catalog. Winner inactive giữ lỗi cũ, mục phụ inactive bị bỏ, Top-K rỗng dừng trước recommendation, token guest, R2 và DB.
- **Changed** `guest/save` giữ khóa theo token, TTL, owner và đường trả kết quả đã lưu. Lần lưu mới kiểm phạm vi nhãn chính, mọi chi tiết Top-K và cặp lồng trong chi tiết trước khi gắn owner. Token cũ ngoài phạm vi trả 422 có code. Retry bản ghi đa cây đã lưu của đúng owner được đọc từ lịch sử như trước.
- **Quyết định triển khai** Dùng thông điệp công khai tạm thời “Hệ thống hiện chỉ chẩn đoán lá cà chua. Vui lòng gửi ảnh lá cà chua rõ nét.” Lỗi AI khác trong nhóm 4xx được coi là sai hợp đồng (502). Thông điệp UX cuối và rollout tiếp tục chờ review theo plan.
- **Verified** Restore thành công, build solution cuối có **0 warning, 0 error**. Host SDK 10.0.402, các project và test vẫn target `net9.0`. Lượt nghiệm thu cuối pass **241/241 Unit**, **82/82 Integration**, **324/324 API**, tổng **647/647**, không skip. Integration dùng filter `Category!=RealCheckpoint&Category!=RealR2`. Integration/API dùng PostgreSQL test cô lập qua Testcontainers. Đã đọc counter TRX và kiểm exit code từng suite. [Build log local](../../../.cache/agri-200-backend-step3/build.log)

| Suite | Log local | TRX local |
| --- | --- | --- |
| Unit 241/241 | [Log](../../../.cache/agri-200-backend-step3/final-unit.log) | [TRX](../../../.cache/agri-200-backend-step3/final-unit/final-unit.trx) |
| Integration 82/82 | [Log](../../../.cache/agri-200-backend-step3/final-integration.log) | [TRX](../../../.cache/agri-200-backend-step3/final-integration/final-integration.trx) |
| API 324/324 | [Log](../../../.cache/agri-200-backend-step3/final-api.log) | [TRX](../../../.cache/agri-200-backend-step3/final-api/final-api.trx) |

Đã tự review lại sau triển khai và sửa các điểm phát hiện trước lượt nghiệm thu cuối.

| Yêu cầu và điểm review | Kiểm chứng |
| --- | --- |
| Đúng envelope 422, phân biệt 502/503 | Unit ghép adapter với middleware, test timeout/HTTP outage/JSON sai và API assert `statusCode`, `code` |
| Chặn nhãn chính hoặc mục phụ index 10 trước catalog | Unit dùng repository/storage/medicine/guest store strict, xác nhận không có invocation. API kiểm cả guest/tài khoản, số prediction/image/pending upload giữ nguyên |
| Kết quả sai kiểu Top-K | Sửa sau review để null item trả sai hợp đồng trước catalog. Unit kiểm null item, tên/index lệch và Top-K rỗng sau lọc inactive |
| Catalog trả nhầm cây dù có className đúng | Bổ sung đối chiếu index và tên cây–bệnh thực tế. Unit xác nhận trả lỗi trước upload/ghi dữ liệu |
| Guest cũ ngoài phạm vi | Unit/API kiểm nhãn chính và Top-K, code 422, owner còn null, không upload hoặc tạo prediction/pending upload |
| Idempotency, owner, TTL và lịch sử đa cây | Các test retry đồng thời, save lỗi rồi retry, expired/foreign owner vẫn pass. Thêm test đọc lịch sử cà phê có/thiếu snapshot và retry bản ghi đa cây đã lưu |
| Hợp đồng thành công và đường đọc lịch sử | Các API test hiện có về guest 200, tài khoản/save 201, ảnh private, history và owner đều chạy trong full suite |

Lệnh nghiệm thu từ root, sau khi restore và build hoàn tất. Mỗi suite có log/TRX riêng dưới `.cache/agri-200-backend-step3/`.

```powershell
dotnet restore backend/AgriVision.sln
dotnet build backend/AgriVision.sln --no-restore
dotnet test backend/tests/AgriVision.UnitTests/AgriVision.UnitTests.csproj --no-build --no-restore
dotnet test backend/tests/AgriVision.IntegrationTests/AgriVision.IntegrationTests.csproj --no-build --no-restore --filter 'Category!=RealCheckpoint&Category!=RealR2'
dotnet test backend/tests/AgriVision.ApiTests/AgriVision.ApiTests.csproj --no-build --no-restore
```

- **Diễn biến kiểm thử** Năm ca RED ban đầu thất bại đúng lỗi 503 thay cho 422/502 và việc chạm catalog trước khi chặn index 10. [Log RED](../../../.cache/agri-200-backend-step3/red.log). Đã cập nhật fixture happy-path service sang nhãn `Ca_chua` v1.4, gồm khỏe tại index 4. Hai API test mapping lỗi đổi kỳ vọng từ 400 sang 502. Lượt build trung gian gặp DLL bị testhost đang chạy giữ và cảnh báo nullable, đã chờ test kết thúc, sửa nullable và xác minh build cuối sạch.
- **Remaining** Dừng để người dùng review trước Bước 4 frontend. R2 thật, checkpoint thật qua toàn chuỗi .NET–FastAPI, CI/coverage và bộ ảnh độc lập chưa nghiệm thu trong lượt backend này. Các bài Integration/API dùng DB test, dependency double và HTTP stub tương ứng. Bằng chứng checkpoint thật của Bước 2 vẫn được dẫn ở mục trước.

### [2026-12-05 19:42 +07:00] Review Bước 3 và sửa ranh giới lỗi

- **Changed** [Phạm vi cà chua](../../../backend/src/AgriVision.Application/Common/TomatoDiagnosisScope.cs) coi index 0–9 đi kèm tên khác là mapping hỏng (502), không trả 422. Index 10 hoặc cặp thuộc cây khác ngoài index 0–9 vẫn trả `UNSUPPORTED_SPECIES`. [Adapter FastAPI](../../../backend/src/AgriVision.Infrastructure/Services/FastApiPlantDiseasePredictor.cs) chuyển `400 INVALID_IMAGE`, `413 IMAGE_TOO_LARGE`, `415 UNSUPPORTED_IMAGE` thành lỗi ảnh 400. Mã khác trong nhóm 4xx vẫn trả 502. Upstream 5xx có log trước khi trả 503. Quyết định "4xx khác là sai hợp đồng" ở mục trước được thu hẹp theo thay đổi này.
- **Verified** Build 0 warning/error. Lượt chạy mới pass **252/252 Unit** (thêm 11 ca cho phạm vi và lỗi ảnh), **82/82 Integration**, **324/324 API**. [Unit](../../../.cache/agri-200-backend-step3/review-fix-unit.log) · [Integration](../../../.cache/agri-200-backend-step3/review-fix-integration.log) · [API](../../../.cache/agri-200-backend-step3/review-fix-api.log)
- **Remaining** Codex adversarial review bị treo sau khoảng 17 phút và đã hủy, chưa có kết quả. Điểm Codex nêu trước khi dừng đang chờ chốt: FastAPI trả 200 với index 10 hiện vẫn thành 422, trong khi plan xếp phản hồi sai hợp đồng vào 502. Guard này dùng chung với `guest/save`, nơi plan yêu cầu 422.

### [2026-12-05 19:49 +07:00] Chốt 502 cho response 200 chứa lớp ngoài phạm vi

- **Changed** Luồng predict dùng `TomatoDiagnosisScope.EnsureAiContract`: response FastAPI thành công chứa index 10 hoặc cặp không phải cà chua 0–9 (nhãn chính hoặc Top-K) trả **502**, vì từ chối ảnh hợp lệ phải đến qua `422 UNSUPPORTED_SPECIES` có mã. `guest/save` giữ `EnsureSupported`, token guest cũ ngoài phạm vi vẫn trả 422 có code theo plan. Bổ sung cho mục 19:42: điểm còn mở đã được người dùng chốt.
- **Verified** Build 0 warning/error. Pass **252/252 Unit**, **82/82 Integration**, **324/324 API**. Unit và API test luồng predict đổi kỳ vọng sang 502, không có `code`, không ghi DB/R2. [Unit](../../../.cache/agri-200-backend-step3/predict502-Unit.log) · [Integration](../../../.cache/agri-200-backend-step3/predict502-Integration.log) · [API](../../../.cache/agri-200-backend-step3/predict502-Api.log)
- **Remaining** Bước 4 frontend. CI, full stack với checkpoint thật và bộ ảnh độc lập chưa nghiệm thu.

### [2026-12-05 20:11 +07:00] Đưa ba ảnh demo vào fixture checkpoint

- **Changed** Thêm `ca_chua_chay_la.jpg`, `la_lua.jpg`, `la_xoai.jpg` (byte-identical với bản chạy tham chiếu) vào `ai/tests/checkpoint/fixtures/gsmocnn_v8_demo/`. [Test checkpoint](../../../ai/tests/checkpoint/test_real_checkpoint.py) mặc định đọc thư mục này, biến `AGRIVISION_GSMOCNN_V8_SMOKE_DIR` chỉ để ghi đè. Bỏ `ca_chua_khoe_manh.jpg` vì ảnh có watermark và số điện thoại của website bên thứ ba.
- **Verified** Trong image `agriai-ai-service:agri200-step2` (mount repo chỉ đọc, `--network none`), checkpoint test pass **5/5** không cần biến môi trường. [Log](../../../.cache/agri-200-gsmocnn-v8/fixtures/checkpoint-3-images.log)
- **Remaining** Cần ảnh cà chua khỏe có giấy phép rõ ràng cho test và ảnh mẫu frontend. Nguồn và quyền sử dụng của ba ảnh đã thêm do người dùng chịu trách nhiệm xác nhận. Chưa commit theo yêu cầu.

### [2026-12-05 20:40 +07:00] Bước 4 frontend chỉ chẩn đoán cà chua

- **Changed** Frontend giữ khóa catalog gốc (`catalogKey = record.name`); hộp thoại cây hỗ trợ ở Diagnose chỉ lấy `Ca_chua` qua [`diagnosisScope.ts`](../../../frontend/src/features/diagnosis/diagnosisScope.ts), danh mục tra cứu vẫn đa cây. Trang Diagnose và luồng nhúng hiển thị “Hiện chỉ hỗ trợ chẩn đoán lá cà chua.”. `422 UNSUPPORTED_SPECIES` hiện hướng dẫn chọn ảnh lá cà chua. `guest/save` giữ `code`; token cũ ngoài phạm vi bị xóa khỏi bản nháp và người dùng được hướng dẫn phân tích lại, lỗi dịch vụ vẫn cho retry. Ảnh mẫu đổi sang `frontend/src/assets/diagnosis/ca_chua_chay_la.jpg` (cùng byte với fixture checkpoint), vẫn không tự gửi suy luận.
- **Verified** `typecheck`, `lint` sạch; `test:coverage` 82 file, 583 test pass, branch coverage 74,13%; `build` thành công.
- **Remaining** Ảnh cà chua khỏe có giấy phép; Bước 5 Tests & CI, full stack với checkpoint thật. Chưa commit.

### [2026-12-05 20:38 +07:00] Bổ sung test hộp thoại Diagnose qua route

- **Changed** Thêm [integration test hộp thoại cấp trang](../../../frontend/tests/integration/diagnosis/DiagnoseSupportedPlants.test.tsx). Render `DiagnoseRoute` với provider thật, đi qua `useActivePlants` và `getPlants`, cấp response catalog gồm cà chua/cà phê/lúa. Sau lỗi ảnh ngoài phạm vi, thao tác mở hộp thoại và assert đúng một mục cà chua, không có cà phê hoặc lúa.
- **Verified** Test mới pass. Đã tạm bypass bộ lọc trong riêng file test mới để kiểm tra độ nhạy, test fail đúng vì thấy 3 mục thay vì 1, sau đó khôi phục nguyên trạng. Full frontend suite pass **83 file, 584/584 test**. `corepack pnpm typecheck` và `corepack pnpm lint` pass. [Log full suite local](../../../.cache/agri-200-dialog-test/full-suite.log) · [Log kiểm tra bypass](../../../.cache/agri-200-dialog-test/filter-bypass.log)
- **Phạm vi** Test dùng API giả lập và Image decoder giả lập trong jsdom, kiểm việc nối route/hook/API mapper/bộ lọc/hộp thoại. Lượt trình duyệt trước đã kiểm trực tiếp catalog thật 10 cây, hộp thoại chỉ có cà chua và inference thật với ảnh demo. Các phần đăng nhập/lưu tài khoản chưa được kiểm trên trình duyệt trong lượt này.
- **Remaining** Review Bước 4 trước Bước 5 Tests & CI. Coverage không đo lại trong lượt chỉ thêm test này.

Ghi chú thời gian: mốc 20:40 trong bản ghi trước đi trước giờ thực tế của lượt kiểm thử này. Giữ nguyên bản ghi cũ và ghi lượt mới theo giờ thực tế.

### [2026-12-05 21:01 +07:00] Bước 5 Tests, CI và smoke GSMOCNN v8

- **Changed** Thêm [`download_gsmocnn_v8.sh`](../../../.github/scripts/download_gsmocnn_v8.sh) tải `gsmo.pth`, `pmjdm_inspired.pth`, `ensemble.json` từ revision `ca3603b…` và kiểm SHA-256; `compose-smoke` và `live-contract` dùng chung script thay cho gói ConvNeXt cũ. `compose-smoke` kiểm ảnh `ca_chua_chay_la.jpg` trả `200` với nhãn/Top-K cà chua hợp lệ và `rice-leaf-cutout.png` trả `422 UNSUPPORTED_SPECIES` ở FastAPI và qua Next.js proxy → backend; thêm cấu hình R2 giả vì backend từ chối dự đoán khi thiếu cấu hình R2 (luồng khách không upload). `runtime.json`, `live_smoke.py`, `live_diagnosis.py`, `live_prediction_profile.py` đổi ảnh PNG tổng hợp/ảnh ớt sang ảnh cà chua. `LIVE-DIAGNOSIS-HEALTHY` bị skip có lý do cho tới khi có ảnh cà chua khỏe được cấp phép qua `AGRIVISION_HEALTHY_TOMATO_FIXTURE`. `RealCheckpointApiTests` dùng ảnh cà chua cho ca thành công và thêm ca `422` không ghi DB.
- **Verified** Script tải chạy sạch vào thư mục tạm, cả ba artifact `OK`. Bước `compose-smoke` chạy local trên Compose project cô lập (cổng AI 28000, shim `python3`) exit `0`. [Log](../../../.cache/agri-200-gsmocnn-v8/step5/compose-smoke.log) · [Artifact](../../../.cache/agri-200-gsmocnn-v8/step5/compose-artifacts/). `RealCheckpoint` với FastAPI loopback: 2/2 pass. [Log](../../../.cache/agri-200-gsmocnn-v8/step5/real-checkpoint.log). Adapter `API-PRED-GUEST-01` trên stack Compose: `Passed`. Unit test testcase workflow 168 pass, `sync --dry-run` chạy được.
- **Remaining** GitHub Actions chưa chạy. Live Playwright (`live_*`) chưa chạy vì cần mật khẩu demo user. Thiếu ảnh cà chua khỏe có giấy phép và bộ ảnh độc lập để quyết định bật model. Chưa commit.

### [2026-12-05 21:30 +07:00] Live Playwright trên stack Compose cô lập

- **Changed** Không đổi mã. Dựng stack cô lập (Compose project `agri200-live`, cổng 55433/28001) với migration riêng, seed demo user bằng override ngoài repo (`ASPNETCORE_ENVIRONMENT=Development` chỉ cho stack này) và Mailpit từ `docker-compose.e2e.yml`. Mật khẩu demo lấy từ `.env`, không ghi vào file tracked.
- **Verified** `run_live_suite.py`: 13 test, 10 pass, 1 skip có lý do (`run_healthy`, chưa có ảnh cà chua khỏe được cấp phép), 2 fail. Pass gồm: `live_smoke`, `live_account`, `live_diagnosis`, `live_prediction_profile`, `live_agricultural_profile`, `live_admin`, `live_catalog_admin`, `live_email_auth`, `run_catalog[plants]`, `run_catalog[diseases]`.
- **Remaining** Hai fail `run_catalog[medicines]` và `run_catalog[knowledge]` vì DB mới có 0 thuốc và 0 tài liệu kiến thức (chỉ có 10 cây); cần dữ liệu catalog trước khi chạy lại. `run_healthy` cần ảnh cà chua khỏe có giấy phép. Chưa commit.

### [2026-12-05 22:00 +07:00] Mở app thật kiểm tra Bước 4 trên trình duyệt

- **Changed** Không đổi mã. Dựng lại stack cô lập và mở `/diagnose` trong trình duyệt tích hợp của app.
- **Verified** Trang hiển thị "Hiện chỉ hỗ trợ chẩn đoán lá cà chua." Ảnh mẫu cà chua tải đúng, chỉ phân tích sau khi bấm "Phân tích ngay". Kết quả: Cà chua · Chay la som 69.4%, Top-3 Moc suong 1.4%, Dom la Septoria 1.0%, khớp tham chiếu. Ảnh lá lúa bị từ chối với thông báo "Hệ thống chỉ chẩn đoán lá cà chua. Vui lòng chọn ảnh lá cà chua rõ nét.", kèm nút "Xem danh sách cây hỗ trợ" và "Chọn mẫu thử". Hộp thoại danh sách chỉ có "Cà chua". Bằng chứng là nội dung trang đọc qua trình duyệt, không lưu ảnh chụp.
- **Remaining** Phần "Triệu chứng nhận diện" và "Khuyến nghị xử lý" hiện "Thông tin đang được cập nhật" vì DB test chưa có dữ liệu mô tả. Dòng "0.0 MB" của ảnh mẫu là lỗi hiển thị nhỏ, cần sửa để làm tròn kích thước. Chưa commit.

### [2026-12-05 22:20 +07:00] Sửa hiển thị dung lượng ảnh nhỏ

- **Changed** Thêm `formatImageSize` ([mã](../../../frontend/src/features/diagnosis/formatImageSize.ts)): dưới 0,1 MB hiển thị KB thay vì "0.0 MB".
- **Verified** Typecheck sạch; unit test định dạng và test chẩn đoán pass; full suite và build chạy lại theo kết quả trong lượt này. Chưa kiểm tra lại trên trình duyệt.
- **Remaining** Dữ liệu mô tả và khuyến nghị bệnh trong DB test. Chưa commit.

### [2026-12-05 22:44 +07:00] Kiểm chứng trước commit và push

- **Changed** Frontend Bước 4 được commit tại `05a7771` (`feat(web): AGRI-200 limit diagnosis UI to tomato leaves`). Gom riêng thay đổi fixture, kiểm thử checkpoint thật, live E2E, workflow và downloader GSMOCNN v8 vào commit CI tiếp theo. File bàn giao local được loại khỏi staging theo yêu cầu.
- **Verified** Lượt kiểm tra trước commit pass typecheck, lint, **84 file / 585 test frontend** và build Next.js. Backend build **0 warning, 0 error**. Testcase workflow chạy từ thư mục package pass **168/168**. Python AST, YAML của hai workflow, JSON runtime và `bash -n` downloader đều hợp lệ. Hook commit frontend đã chạy kiểm tra bí mật và báo không có leak.
- **Diễn biến kiểm thử** Lượt full frontend đầu tiên có timeout 5 giây ở `AdminOverview` khi cùng chạy build backend và testcase workflow. Chạy riêng `AdminOverview` pass 2/2, sau đó full suite pass 585/585. Bộ test không được sửa để né timeout. Lượt testcase workflow đầu chạy sai cwd gây lỗi import, đã chạy lại từ đúng thư mục package.
- **Remaining** GitHub Actions cần được kiểm tra sau push. Giữ các giới hạn Live Playwright đã ghi trước đó gồm hai ca catalog thuốc/tài liệu fail vì DB test thiếu dữ liệu và một ca cà chua khỏe skip vì thiếu ảnh được cấp phép.

### [2026-12-06 00:11 +07:00] Bộ fixture 12 ảnh, mỗi lớp cà chua một ảnh

- **Changed** Thay `ca_chua_chay_la.jpg` bằng `ca_chua_chay_la_som.jpg` (fixture checkpoint và ảnh mẫu frontend, cùng byte). Thêm 9 ảnh `ca_chua_<tình trạng>.jpg` cho index 1–9, gồm `ca_chua_khoe_manh.jpg`; giữ nguyên `la_lua.jpg`, `la_xoai.jpg`. Ảnh WEBP/PNG được chuyển sang JPEG thật (`convert("RGB")`, quality 95, không subsampling, cạnh dài tối đa 1280). [Test checkpoint](../../../ai/tests/checkpoint/test_real_checkpoint.py) có điểm tham chiếu Top-3 cho cả 12 ảnh và kiểm hợp đồng HTTP cho cả 10 ảnh cà chua. `run_healthy` mặc định dùng `ca_chua_khoe_manh.jpg`, biến môi trường chỉ để ghi đè. Cập nhật đường dẫn ảnh mẫu trong `DiagnosePage.tsx`, `ci.yml`, `runtime.json`, live E2E và `RealCheckpointApiTests`.
- **Verified** Trong image `agriai-ai-service:agri200-step2` (`--network none`, checkpoint read-only), 12/12 ảnh đúng nhãn theo tên file; `test_real_checkpoint` pass **5/5**. Frontend typecheck/lint/build pass, 8 file / 46 test diagnosis và features pass. Backend IntegrationTests build 0 warning/0 error. Testcase workflow 168/168. [Kết quả 12 ảnh](../../../.cache/agri-200-gsmocnn-v8/fixtures-12/result-jpeg95.log) · [Checkpoint tests](../../../.cache/agri-200-gsmocnn-v8/fixtures-12/checkpoint-tests.log)
- **Diễn biến kiểm thử** Ảnh do người dùng thay qua ba lượt: lượt đầu 8/12, sau khi thay 5 ảnh còn 11/12, sau khi thay ảnh khảm lá và ảnh khỏe đạt 12/12. Nén JPEG quality 92 làm ảnh đốm mục tiêu (417×234) giảm từ 77,7% xuống 53,5%; quality 95 không subsampling cho 80,8%, nên dùng thiết lập này.
- **Remaining** Chưa chạy: `RealCheckpointApiTests` với FastAPI thật, `compose-smoke`, live `run_healthy`, full frontend suite. Nguồn/giấy phép 12 ảnh do người dùng xác nhận. Đây là smoke một ảnh mỗi lớp, chưa phải đánh giá độ chính xác. Chưa commit.

### [2026-12-06 00:21 +07:00] Cập nhật tài liệu cài đặt theo GSMOCNN v8

- **Changed** [README](../../../README.md) và [hướng dẫn Docker](../../notes/docker_run_guide.md) thay bước đặt `best_convnext_tiny.pth` vào `plant/`, `disease/` bằng bước tải ba artifact GSMOCNN v8 qua [`download_gsmocnn_v8.sh`](../../../.github/scripts/download_gsmocnn_v8.sh); ghi rõ phạm vi chỉ lá cà chua và không cần migration. Đồng bộ `AGENTS.md`, `.agents/commands/docker.md`, `.agents/references/qa-project-context.md`, `.agents/rules/directory_structure.md` và [roadmap](../../development_roadmap.md).
- **Verified** Rà lại bằng tìm kiếm: ngoài code train/evaluate/CLI ConvNeXt và hướng dẫn Colab (vẫn đúng cho huấn luyện), không còn tài liệu cài đặt nào hướng tới checkpoint ConvNeXt. Chỉ đổi tài liệu, không chạy test.
- **Remaining** Mã ConvNeXt cũ (`ai/predict.py`, train/evaluate) được giữ để rollback và tái lập thí nghiệm, chờ người dùng quyết định có xóa sau khi ổn định hay không. Chưa commit.

### [2026-12-06 00:24 +07:00] Sửa lệnh tải checkpoint cho PowerShell

- **Changed** README, hướng dẫn Docker và `.agents/commands/docker.md` gọi `bash.exe` của Git trong PowerShell, vì `bash` trơn trỏ tới WSL và lỗi `execvpe(/bin/bash) failed` khi chưa có distro.
- **Verified** Lệnh PowerShell mới tải ba artifact vào `ai/models/checkpoints/gsmocnn-v8/` của checkout `E:\AgriAI`, cả ba `OK` khi kiểm SHA-256.
- **Remaining** Chưa commit.

### [2026-12-06 00:27 +07:00] Dọn tài nguyên local và tài liệu lỗi thời

- **Changed** Xóa 12 Docker image thử nghiệm của AGRI-200 (11 image `agri200-*` và `agriai-ai-service:agri200-step2`, không có container nào đang dùng). Bảng biến môi trường trong [hướng dẫn Docker](../../notes/docker_run_guide.md) và `.agents/references/qa-project-context.md` đổi `CLOUDINARY_*`/volume `uploads` sang R2 theo cấu hình hiện có. Xóa `frontend/public/images/logo.png` và `agriai-leaf-logo.png`; giao diện chỉ dùng `agriai-leaf-mark.png`.
- **Verified** `docker images` không còn image `agri200`. Tìm kiếm toàn repo (trừ task log/report lịch sử và skill bên thứ ba) không còn tham chiếu tới hai file logo; frontend build pass sau khi xóa.
- **Remaining** Quy tắc tên model `convnext-tiny-v<major>.<minor>` trong `.agents/rules/project_rules.md` chưa khớp `modelVersion = "gsmocnn-v8"`; chờ nhóm quyết định. Chưa commit.

### [2026-12-06 10:29 +07:00] Rà soát và hoàn thiện bản nháp nội dung thuốc BVTV & kiến thức cà chua (Giai đoạn 1)

- **Changed** Thẩm định toàn bộ 58 mục ban đầu và cập nhật trực tiếp [tomato_catalog_content.json](../../../database/content/tomato_catalog_content.json) (`725` dòng, SHA-256 `281CF5D4BC042EA8182D3604C5B948E0B681B0CEA8D95A036690AF5123590784`) lên **66 mục** (`10` `diseases`, `23` `medicines`, `23` `uses`, `10` `documents`). Toàn bộ **66/66** `review` giữ nguyên `status: "draft"` theo FR-05; `diseases[3]` (`Dom_vi_khuan`) và `diseases[4]` (`Khoe_manh`) giữ chuẩn shared-row (chỉ có `conditionType` và `sources: []`).
- **Quyết định & bổ sung đã áp dụng**
  - **Thuốc BVTV:** Khớp `đốm vòng/cà chua` và `cháy sớm/cà chua` vào `Ca_chua___Chay_la_som`; công nhận `sương mai/cà chua` đồng nghĩa `Ca_chua___Moc_suong` nhưng không nhập đại trà ~70 dòng (lẫn kháng sinh/thuốc trừ sâu/nấm đất), chỉ bổ sung có chọn lọc **3 thuốc** (`Revus Opti 440SC`, `BM Bordeaux M 25WP`, `Profiler 711.1WG`) cho `Moc_suong` (tổng 9 thuốc) và **1 thuốc sinh học** (`Regalia 12SL`, TT 75/2025 PL I tr. 252 STT 769) cho `Dom_vi_khuan` (tổng 2 thuốc); giữ **0 thuốc** cho `Dom_la_Septoria`, `Dom_muc_tieu`, `Moc_la`, `Virus_kham_la` và `Khoe_manh`.
  - **Nhãn & an toàn ("theo nhãn"):** Sửa `Prev-AMTM 5.4ME` → `Prev-AM 5.4ME`; chuyển 23/23 `activeIngredient` sang hàm lượng thành phẩm theo nhãn (`0` chuỗi `min XX%`); đổi `sourceUrl` của `Cyfarost 100SC` và `Avatop 60WG` từ `luatvietnam.vn` sang PDF ký số `ppd.gov.vn` (TT 28/2026 PL II); giữ nguyên tắc không ghi cứng liều lượng/PHI và hoàn thiện cảnh báo (`nguyên tắc 4 đúng`, luân phiên FRAC/IRAC, sơ cứu mang bao bì tới cơ sở y tế, cảnh báo riêng cho `Agrovertin 50EC` GHS 3, `Oshin 20WP` độc ong IRAC 4A, `Prev-AM 5.4ME`, `Ortiva 600SC`/`Revus Opti 440SC`, `BM Bordeaux M 25WP`, `Regalia 12SL`, và đẩy cảnh báo không chữa virus TYLCV lên câu 1 của `uses` lẫn `safetyWarning`).
  - **Bệnh học & nguồn:** Xóa 100% ghi chú nội bộ/người duyệt bị lọt (gồm `(thiếu nguồn)`, ghi chú biên tập và câu kiểm toán trong `labelReference`); đối chiếu toàn văn UF/IFAS PP351 (`journals.flvc.org/edis/article/view/108766`, `2019-11-06`) sửa nhiệt độ `Dom_muc_tieu` từ `21–27°C` sang `28–32°C (83–90°F)` + `16–44 giờ` lá ướt; sửa dịch ngược triệu chứng TYLCV thành `"vàng giữa các gân và ở mép lá"`; khôi phục `phân chuồng đã ủ hoai mục` ở câu *Trichoderma* của `Moc_suong` và sửa triệu chứng quả tránh nhầm thối đít quả thiếu canxi; đặt điều kiện an toàn cho phun nước nhện đỏ + bổ sung nguồn VN 2025–2026 (Chi cục TT&BVTV Nghệ An, VJAS/VNUA) và đại học Mỹ chuyên cà chua; bổ sung chất khử trùng đặc hiệu tobamovirus + cảnh báo `ToBRFV` phá vỡ `Tm-2²`; nâng cấp nguồn 2012 sang Sách VietGAP TTKNQG (12/2020), Viện BVTV/KNVN (2018), VNUA (2024), NC State (2023–2026), Clemson (2025).
- **Verified** Đối chiếu nguyên văn 23/23 thuốc trên PDF chính thức TT 75/2025/TT-BNNMT PL I (`355` trang) & TT 28/2026/TT-BNNMT PL II (`20` trang): **0/24 hoạt chất cấm** (TT 75 PL II), **0/23 thuốc rút/đổi** (TT 28 PL I). Kiểm định độc lập bản JSON sau chỉnh sửa pass: `66/66` cấu trúc hợp lệ & `draft`, `0` lỗi tràn độ dài DB / `CatalogValidation` / `catalogUi.ts`, `100/100` gạch đầu dòng `splitContent` sạch, `0` rò rỉ meta-note hay liều lượng/PHI cứng, **28/28 URL duy nhất trả trực tiếp HTTP `200 OK`** (0 chuyển hướng, 0 lỗi). Unrun: backend/frontend test suites và `--import-catalog-content --dry-run` (chưa triển khai Giai đoạn 2).
- **Remaining** Triển khai Giai đoạn 2 (`CatalogContentImport.cs`, `--dry-run` xuất `contentHash`, Unit/Integration/API tests) và Giai đoạn 3 (frontend hiển thị `recommendedMedicines` & link kiến thức). Trước khi người duyệt thật ký `approved` và chạy Giai đoạn 4, bắt buộc đối chiếu bao bì vật lý / app "Thuốc BVTV" Cục BVTV cho 6 sản phẩm ưu tiên (`Dithane M-45 80WP` Corteva/ADC vs Arysta, `Antracol 70WP` & `Oshin 20WP` & `Revus Opti 440SC` xác minh gia hạn GCN, `Prev-AM 5.4ME` PHI thực tế, `Cyfarost 100SC` & `Avatop 60WG` lô nhãn sau `15/08/2026`) cùng đơn vị/PHI trên chai `Regalia 12SL`. Chưa commit.

### [2026-12-07 11:40 +07:00] Giai đoạn 2 và 3: lệnh import nội dung cà chua và hiển thị thuốc ở màn chẩn đoán

- **Changed** Thêm `--import-catalog-content <path> [--dry-run]` ([CatalogContentFile.cs](../../../backend/src/AgriVision.Infrastructure/Persistence/CatalogContentFile.cs), [CatalogContentImport.cs](../../../backend/src/AgriVision.Infrastructure/Persistence/CatalogContentImport.cs), nhánh mới trong `Program.cs`): kiểm tra file, `contentHash` SHA-256, khóa bảng, ghi hai pha, chỉ ghi mục `approved` có người duyệt thật và hash khớp. Frontend map `recommendedMedicines` và `plantId`, hiện danh sách thuốc, link `/knowledge?plantId=&diseaseId=`, ẩn "Khuyến nghị xử lý" khi lá khỏe mạnh. Thêm [hướng dẫn duyệt](../../../database/content/README.md). Sau đó (2026-12-07, theo yêu cầu) thêm `conditionType: "Disease"` cho 8 bệnh cà chua riêng trong JSON vì gợi ý thuốc cần giá trị này; không đổi nội dung khác, toàn bộ 66 mục vẫn `draft` và mã băm của 8 mục đó đã đổi.
- **Verified** Backend: 278 Unit, 91 Integration (9 ca mới, gồm trigger, rollback giữa hai pha, khóa bảng; bỏ `LOCK TABLE` thì ca khóa fail), 328 API (4 ca mới), `dotnet build` sạch. Frontend: typecheck, lint, 593 test Vitest, `next build` pass. Codex review: 2 nhận xét, 1 sửa (bắt buộc đủ 4 trường nội dung bệnh), 1 không phải lỗi (thuốc đang public có công dụng đã duyệt ngoài file thì giữ nguyên). Chưa chạy: stack cô lập, `run_live_suite.py`, kiểm tra trình duyệt, dry-run trên DB thật. [Báo cáo](../../reports/AGRI-200/README.md)
- **Remaining** Người duyệt thật điền `review` (kèm hash từ dry-run); đối chiếu `Regalia 12SL`; Giai đoạn 4 (nạp vào môi trường, cập nhật mô tả PR #98). Chưa commit.

### [2026-12-06 15:16 +07:00] Sửa tài liệu còn nói catalog 59 lớp/đa cây sau TomatoOnlyCatalog

- **Changed** Cập nhật [vps_deployment.md](../../vps_deployment.md) (checklist 10 cặp cà chua khớp GSMOCNN v8, bước sao lưu và restore thử trước `--migrate`, nạp nội dung bằng `--import-catalog-content`), [plan v8](../../plans/AGRI-200-gsmocnn-v8-plan.md) (ghi chú `TomatoOnlyCatalog`, rollback cần restore bản sao lưu), `docs/notes/database_details.md`, `database_migrations.md`, `docker_run_guide.md` (lệnh smoke dùng ảnh cà chua/lá lúa như CI), `development_roadmap.md`, `tech_stack.md`, `remaining_work.md` và `README.md`. Phần ConvNeXt giữ "59 lớp" nhưng ghi rõ chỉ cho thí nghiệm, tách khỏi catalog DB. Giữ nguyên báo cáo lịch sử AGRI-79, AGRI-82 và notebook dataset. Không đổi điều kiện bật model còn mở trong plan v8.
- **Verified** Chỉ sửa tài liệu; rà `rg` cho "đa cây"/"59 lớp" trong `docs/`, `README.md`; đường dẫn ảnh smoke đối chiếu với `.github/workflows/ci.yml`. Codex review 2 vòng, 5 nhận xét đã sửa (phạm vi "chỉ còn cà chua" giới hạn vào catalog dataset vì cây tên khác được giữ; nghiệm thu GSMOCNN qua FastAPI–API–web thay vì CLI ConvNeXt; mục `[2026-12-07 11:40 +07:00]` ghi nhầm ngày, thực tế 2026-12-06, giữ nguyên theo append-only). Chưa chạy test (không đổi mã).
- **Remaining** Push và cập nhật mô tả PR #98 khi được cho phép; người duyệt nội dung thuốc; các điều kiện bật model trong plan v8.
