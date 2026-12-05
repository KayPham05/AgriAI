# AGRI-200 — Database and Backend migration

- **Trạng thái** In Progress. Bước 3 backend .NET đã triển khai, tự review và kiểm chứng local, chờ review trước Bước 4.
- **Nhánh** `AGRI-200-database-backend-migration`, tạo từ `origin/main` tại `91616bc35b40850a23f3724561caf9b9140c7610`.
- **Bằng chứng hiện tại** Sau khi chốt 502 cho predict, backend pass 252 Unit, 82 Integration và 324 API. Build cuối sạch. Bằng chứng AI Bước 2 được giữ bên dưới. [Đặc tả](spec.md)
- **Tiếp theo** Review Bước 3 trước khi triển khai frontend theo [plan triển khai](../../plans/AGRI-200-gsmocnn-v8-plan.md).

[Đặc tả để review](spec.md) · [Nhật ký công việc](../../task-logs/AGRI-200/AGRI-200-database-backend-migration.md)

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

