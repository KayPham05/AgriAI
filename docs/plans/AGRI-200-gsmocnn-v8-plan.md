# Implementation Plan AGRI-200 — Chẩn đoán cà chua bằng GSMOCNN v8

Triển khai theo thứ tự **kiểm kê DB → AI/FastAPI → backend → frontend → Tests & CI**. Chẩn đoán mới chỉ nhận `Ca_chua`. Kế hoạch ban đầu giữ danh mục tra cứu đa cây và mapping catalog v1.4; lấy pipeline trong notebook làm tham chiếu suy luận. [Đặc tả AGRI-200](../reports/AGRI-200/spec.md) · [Quy chuẩn kiểm thử](../../TESTING.md)

> **Cập nhật 2026-12-06.** Theo quyết định của nhóm, migration một chiều [TomatoOnlyCatalog](../../backend/src/AgriVision.Infrastructure/Persistence/Migrations/20261206110000_TomatoOnlyCatalog.cs) đã được sao lưu rồi áp dụng lên DB chính: catalog DB chính chỉ còn 1 cây `Ca_chua`, 10 cặp (index `0–9`) và 10 bệnh (cây có tên khác 9 tên dataset (ví dụ do admin thêm) được giữ cùng các cặp của nó); lịch sử chẩn đoán cây cũ đọc qua `result_snapshot`. Mapping 59 lớp v1.4 chỉ còn dùng cho thí nghiệm ConvNeXt-Tiny, tách khỏi catalog DB. Các mục bên dưới nói "đa cây" hoặc "không có migration" là phương án trước quyết định này. [Task log](../task-logs/AGRI-200/AGRI-200-database-backend-migration.md)

## 1. Kiểm kê đọc PostgreSQL

- **File.** Dùng [migration catalog v1.4](../../backend/src/AgriVision.Infrastructure/Persistence/Migrations/20261007032722_DatasetV14Catalog.cs) làm nguồn kỳ vọng. Ghi số liệu tổng hợp vào báo cáo và task log AGRI-200. Có thể lưu truy vấn lặp lại trong `database/catalog_readonly.sql`.
- **Thay đổi.** Trên bản sao DB, ghi migration head, UUID và trạng thái active của cây, bệnh và cặp cây–bệnh. Đối chiếu đủ 10 cặp tên/chỉ số `Ca_chua` ở `0–9` và xác nhận index `10` là `Ca_phe___Dom_chay_phoma`. Ghi số lượng dự đoán, chi tiết Top-K, lịch sử có và thiếu snapshot cùng liên kết thuốc/tài liệu theo cây để đối chiếu trước và sau triển khai.
- **Biên.** Giữ mapping, UUID, FK và dữ liệu lịch sử nếu kiểm kê khớp. Nếu thiếu nhãn, lệch chỉ số hoặc trạng thái active, ghi chênh lệch và chặn rollout để duyệt cách xử lý riêng. Phương án ban đầu không có migration; sau đó đã thêm `TomatoOnlyCatalog` (xem cập nhật ở đầu file).
- **Verify.** Chạy truy vấn trong transaction `BEGIN TRANSACTION READ ONLY` và kết thúc bằng `ROLLBACK`. Ví dụ từ root, trên Compose project đang trỏ vào **bản sao DB**. [Hướng dẫn DB](../docker_database_guide.md)

```powershell
Get-Content -Raw database/catalog_readonly.sql |
    docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U agrivision_user -d agrivision_db -P pager=off
```

## 2. Tích hợp AI và FastAPI

- **File.** Tạo `ai/networks/gsmocnn_v8.py` cho hai kiến trúc và `ai/service/gsmocnn_v8.py` cho loader, transform và ensemble. Sửa [FastAPI app](../../ai/service/app.py), [schema](../../ai/service/schemas.py), [Dockerfile AI](../../ai/Dockerfile) và [Compose](../../docker-compose.yml).
- **Loader.** Nạp một lần lúc startup từ thư mục `gsmocnn-v8` mount chỉ đọc. Cố định revision `ca3603b9058149412bf3db444139584de58c1736`, kiểm checksum, thứ tự 11 nhãn và schema cặp `[0,0]` đến `[0,9]`, rồi `[1,10]`. Dùng `weights_only=True`, `strict=True`, `eval()` và `inference_mode()`. Readiness trả `503` nếu thiếu hoặc sai artifact, hoặc một nhánh nạp lỗi. Giữ đường dẫn checkpoint cũ cho CLI hiện có và bộ rollback.
- **Suy luận.** Đổi ảnh sang RGB, resize bilinear trực tiếp tới `299×299` cho GSMO và `384×384` cho PMJDM, rồi chuẩn hóa ImageNet như notebook. Với từng nhánh, lấy tổng `log_softmax` tại các cặp cây–tình trạng, lấy trung bình điểm ảnh gốc và ảnh lật ngang, rồi áp dụng temperature `1.0` và softmax trên đủ 11 lớp. Kết hợp `0.4 × P_GSMO + 0.6 × P_PMJDM`. Chạy `argmax` trước khi lọc Top-K. Index `10` đứng đầu trả `422` với `error.code = "UNSUPPORTED_SPECIES"`, kể cả khi lớp cà chua đứng thứ hai. Ca thành công chỉ trả lớp `0–9` và giữ xác suất đã tính trên 11 lớp.
- **API.** Giữ multipart `file` và Top-3 ở `/predict`. Giữ multipart `image`, `topK` từ 1–5 và DTO hiện có ở `/v1/predictions`. Kết quả thành công có một nhóm `Ca_chua`. Điểm nhóm là tổng xác suất 10 lớp cà chua. Giữ đơn vị điểm của từng endpoint. Phân biệt lỗi upload, `422 VALIDATION_ERROR`, lỗi suy luận và lỗi readiness. Model chỉ có một lớp ngoài phạm vi, nên `NO_LEAF_DETECTED` cần một bộ kiểm tra riêng.
- **Verify.** Kiểm Top-K và điểm đối chiếu với pipeline tham chiếu ở cả hai endpoint. Bao gồm ca index `10` thắng và ca một nhánh không nạp được. Lệnh checkpoint thật chạy riêng với artifact đã xác minh. [Hướng dẫn test AI](../../ai/tests/README.md)

```powershell
python -m unittest discover -s ai/tests/unit -t . -p 'test_*.py'
python -m unittest discover -s ai/tests/integration -t . -p 'test_*.py'
python -m unittest ai.tests.checkpoint.test_real_checkpoint -v
```

## 3. Tích hợp backend .NET

- **File.** Sửa [adapter FastAPI](../../backend/src/AgriVision.Infrastructure/Services/FastApiPlantDiseasePredictor.cs), [PredictionService](../../backend/src/AgriVision.Application/Services/Implementations/PredictionService.cs) và [middleware lỗi](../../backend/src/AgriVision.API/Middleware/GlobalExceptionMiddleware.cs). Thêm exception nghiệp vụ và exception phản hồi AI sai hợp đồng ở tầng Application. Giữ route và DTO thành công trong `PredictionsController.cs`.
- **Adapter và lỗi.** Đọc status và body trước khi xử lý HTTP lỗi. Chỉ chuyển `422` có `error.code == "UNSUPPORTED_SPECIES"` sang lỗi nghiệp vụ. Middleware trả HTTP `422` với `{"statusCode":422,"message":"…","code":"UNSUPPORTED_SPECIES"}`. Phản hồi AI sai hợp đồng trả `502`. Timeout và AI không khả dụng giữ `503`. Giữ hình dạng lỗi hiện có của các endpoint khác.
- **Chặn trước khi tra DB.** Kiểm tra nhãn chính và toàn bộ Top-K thuộc tập 10 cặp `index/name` của cà chua **trước lần tra catalog đầu tiên**. Chặn index `10` kể cả khi upstream gửi tên hợp lệ của cà phê. Sau đó kiểm tra cặp, cây và bệnh trong DB. Giữ lỗi hiện tại nếu nhãn đứng đầu đã inactive, bỏ mục phụ inactive như hiện tại và dừng nếu Top-K còn rỗng. Mọi lỗi phải xảy ra trước khi gợi ý thuốc, cấp guest token, ghi DB hoặc upload R2.
- **`guest/save`.** Giữ khóa theo token, kiểm tra TTL và owner. Retry của bản ghi đã lưu trả dữ liệu hiện có cho đúng owner. Với lần lưu mới, kiểm tra kết quả tạm và Top-K theo phạm vi cà chua trước khi gắn owner hoặc ghi dữ liệu. Token cũ ngoài phạm vi trả `422` có mã. Token hết hạn hoặc khác owner giữ hành vi hiện tại. Giữ kết quả thành công `200` cho guest và `201` cho tài khoản hoặc guest save.
- **Verify.** Assert status, `code` và việc không có tác dụng phụ khi bị chặn. Kiểm retry đồng thời, quyền xem lịch sử và bản ghi cây cũ (đa cây) có và thiếu snapshot; sau `TomatoOnlyCatalog`, lịch sử cây cũ chỉ đọc được qua snapshot. Hai suite Integration và API cần Docker. [Lệnh backend](../../TESTING.md#backend)

```powershell
dotnet restore backend/AgriVision.sln
dotnet build backend/AgriVision.sln --no-restore
dotnet test backend/tests/AgriVision.UnitTests/AgriVision.UnitTests.csproj --no-build --no-restore
dotnet test backend/tests/AgriVision.IntegrationTests/AgriVision.IntegrationTests.csproj --no-build --no-restore --filter 'Category!=RealCheckpoint&Category!=RealR2'
dotnet test backend/tests/AgriVision.ApiTests/AgriVision.ApiTests.csproj --no-build --no-restore
```

## 4. Cập nhật frontend

- **File.** Sửa [DiagnoseRoute](../../frontend/src/features/diagnosis/DiagnoseRoute.tsx), [DiagnosePage](../../frontend/src/views/DiagnosePage.tsx), [predictionApi](../../frontend/src/services/predictionApi.ts), [AnalysisIssueNotice](../../frontend/src/components/diagnosis/AnalysisIssueNotice.tsx) và mapping kiểu cây trong [catalogApi](../../frontend/src/services/catalogApi.ts). Thêm ảnh demo đã duyệt vào assets chẩn đoán.
- **Phạm vi và ảnh mẫu.** Ban đầu giữ `GET /api/plants` trả đa cây; sau `TomatoOnlyCatalog` endpoint này chỉ trả `Ca_chua` trên DB dataset (cây tùy chỉnh khác tên vẫn được trả). Truyền khóa gốc `record.name` vào dữ liệu cây của frontend và lọc hộp thoại Diagnose bằng `Ca_chua`. Hiển thị “Hiện chỉ hỗ trợ chẩn đoán lá cà chua” ở cả trang Diagnose và luồng nhúng. Thay import `Cháy lá sớm  đốm vòng.jpg` bằng bản JPEG đã chạy qua smoke của `ca_chua_chay_la.jpg`. Giữ hành vi chọn ảnh mẫu mà chưa tự gửi suy luận.
- **Lỗi và retry.** Dùng parser mã lỗi hiện có cho upload và `guest/save`. Khi gặp `422 UNSUPPORTED_SPECIES`, hiện “Hệ thống chỉ chẩn đoán lá cà chua. Vui lòng chọn ảnh lá cà chua rõ nét.” Với kết quả guest cũ bị từ chối lưu, xóa bản nháp không còn lưu được và hướng dẫn phân tích lại. Giữ retry cho lỗi dịch vụ. Giữ cảnh báo `< 0.45` hoặc độ chênh `≤ 0.05` khi có đủ ba điểm trong lần tích hợp đầu.
- **Verify.** Test danh mục (đa cây trước `TomatoOnlyCatalog`, chỉ cà chua sau đó), hộp thoại chỉ có cà chua, ảnh mẫu tải đúng, `422` hiện hướng dẫn chọn lại, guest save xử lý bản nháp cũ và `503` vẫn cho retry. [Lệnh frontend](../../TESTING.md#frontend)

```powershell
Push-Location frontend
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm test:coverage
corepack pnpm build
Pop-Location
```

## 5. Tests, CI và điều kiện bật model

- **File.** Cập nhật `test_inference_service.py`, `test_real_checkpoint.py`, `RealCheckpointApiTests.cs` và các suite dự đoán hiện có. Đồng bộ [CI](../../.github/workflows/ci.yml), [Testcase workflow](../../.github/workflows/testcase-workflow.yml), fixture trong [runtime.json](../../tools/testcase-workflow/config/runtime.json) cùng `live_diagnosis.py` và `live_prediction_profile.py`. Giữ ID testcase hiện có. Nếu thay đổi assertion hoặc selector đã đăng ký, cập nhật cả registry và manifest tương ứng.
- **Artifact.** `compose-smoke` và `live-contract` dùng chung bước tải `gsmo.pth`, `pmjdm_inspired.pth` và `ensemble.json` từ revision đã chốt. Kiểm SHA-256 trước khi khởi động Compose. [Nguồn artifact](https://huggingface.co/FOEHT/agrivision-gsmocnn-v8/tree/ca3603b9058149412bf3db444139584de58c1736)

  | Artifact | SHA-256 |
  | --- | --- |
  | `gsmo.pth` | `1bbd7ecae64d4adf4f22352a734db6b231cc119f9c484670ae43875d5f252b6b` |
  | `pmjdm_inspired.pth` | `5ae6fe57eef476a56a4ccac7239471033931de7efbe3c76ded6e0f311ec548f4` |
  | `ensemble.json` | `75b6156edaad47d3ebd1213a27221e7a5c4e6f251beaacd8ad1ddae1e5a4dc59` |

- **Fixture và smoke.** Thay ảnh ớt và PNG tổng hợp đang dùng làm ca chẩn đoán thành công bằng JPEG demo đã kiểm chứng. Dùng ảnh demo khỏe cho ca cần nhãn `4` và `rice-leaf-cutout.png` cho ca từ chối. Kiểm `200` và nhãn/Top-K hợp lệ ở FastAPI và qua Next.js proxy. Kiểm `422` và `code` ở cả hai phía. Giữ ca lưu tài khoản, ca không ghi và kiểm tra owner trong bộ .NET cô lập.
- **Verify.** Chạy smoke trên Compose project cô lập. Chạy `RealCheckpoint` với `AGRIVISION_REAL_AI_URL` trỏ tới FastAPI loopback và kiểm tra có testcase thực thi. Playwright stub và live contract là hai lượt riêng. Chạy thêm `sync --dry-run` khi đổi registry. Giữ Manual E2E tách riêng, `overlap = 0`, và giữ floor coverage backend/frontend/Python ở `70/65/40`.

```powershell
docker compose -f docker-compose.yml -f docker-compose.ci.yml config --quiet
dotnet test backend/tests/AgriVision.IntegrationTests/AgriVision.IntegrationTests.csproj --filter 'Category=RealCheckpoint'
python frontend/tests/browser/e2e/run_suite.py --module test_diagnosis
python tools/testcase-workflow/workflow.py run-case API-HEALTH-01
python tools/testcase-workflow/workflow.py run-case API-PRED-GUEST-01
python tools/testcase-workflow/workflow.py sync --dry-run
```

### Điều kiện bật model và rollback

- **Điều kiện còn mở.** Chốt bộ ảnh độc lập gồm cà chua khỏe, cà chua bệnh, cây khác và ảnh không có lá, cùng mức lỗi nhận nhầm và từ chối nhầm chấp nhận được. Bộ ảnh này đang được tìm, chưa có. (**Đã xử lý ngày 2026-12-06 theo người dùng:** ảnh demo là ảnh công khai nên được dùng trong repo và CI; hai asset cũ lệch kỳ vọng đã được review, nguyên nhân là ảnh bị mờ; thông điệp UI “Hiện chỉ hỗ trợ chẩn đoán lá cà chua.” và thông báo 422 “Hệ thống chỉ chẩn đoán lá cà chua. Vui lòng chọn ảnh lá cà chua rõ nét.” đã được người dùng duyệt và kiểm chứng.) Dùng `argmax` cho lần tích hợp đầu. Chỉ xem xét đổi ngưỡng khi có số liệu đánh giá riêng.
- **Rollback.** Giữ cặp image ứng dụng và checkpoint cũ đã kiểm chứng tương thích. Nếu phải quay về pipeline đa cây, tạm dừng các `POST` chẩn đoán ở FastAPI và backend cùng `guest/save` cho đến khi xác minh lại phạm vi cà chua. Vì catalog DB đã chạy `TomatoOnlyCatalog` (một chiều, `Down` không dùng được), đổi image/checkpoint ConvNeXt không đủ để chẩn đoán cây khác: phải restore bản sao lưu trước migration (mất dữ liệu ghi sau thời điểm sao lưu) hoặc chỉ dùng ConvNeXt cho thí nghiệm ngoại tuyến. Giữ catalog và lịch sử ở chế độ đọc bình thường. Ghi run ID, SHA, phạm vi đạt và các phạm vi chưa nghiệm thu trước khi bật.
