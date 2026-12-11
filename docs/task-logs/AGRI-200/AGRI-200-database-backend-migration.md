# AGRI-200 — Database and Backend migration

- **Owner** Chưa xác nhận | **Branch** `AGRI-200-database-backend-migration` | **Pull request** https://github.com/KayPham05/AgriAI/pull/100 (PR #98 đã merged)
- **Report** [README.md](../../reports/AGRI-200/README.md) | **Status** In Progress
- **Next / Blocker** Đã sửa P2 về lời giới thiệu thuốc, review trực tiếp toàn bộ PR #100 không phát hiện thêm High/Medium; chờ push, CI đúng SHA và approval backend/frontend/UI/Data. Backlog UI/nội dung và đánh giá độc lập giữ trong report.

## Log

### [2026-12-05 13:24 +07:00] Chuẩn bị đặc tả giới hạn chẩn đoán cà chua

- **Changed** Tạo nhánh từ main đã pull và soạn [spec.md](../../reports/AGRI-200/spec.md) để review.
- **Verified** Nhánh xuất phát từ `91616bc`, đối chiếu tĩnh luồng dự đoán, catalog và lịch sử. Kiểm thử ứng dụng và migration chưa chạy.
- **Remaining** Duyệt đặc tả, xác nhận checkpoint và kiểm kê DB trước khi triển khai.

### [2026-12-05 13:31 +07:00] Rà hợp đồng lỗi và phạm vi kiểm thử

- **Changed** Bổ sung mã lỗi `422`, nguồn phạm vi chẩn đoán, ngưỡng cảnh báo, `compose-smoke` và các suite bị ảnh hưởng vào [spec.md](../../reports/AGRI-200/spec.md).
- **Verified** Đối chiếu 5 nhận xét với mã nguồn. CI và các suite ứng dụng chưa chạy.
- **Remaining** Review hợp đồng lỗi và cấu hình phạm vi. Xác nhận fixture cà chua và ngưỡng với checkpoint triển khai.

### [2026-12-05 13:51 +07:00] Đối chiếu checkpoint GSMOCNN v8

- **Changed** Cập nhật Mục 1 và Mục 3 của [spec.md](../../reports/AGRI-200/spec.md) về kiến trúc, đầu vào, lớp ngoài phạm vi và ảnh hưởng DB.
- **Verified** Hai JSON, metadata của hai checkpoint và 11 vị trí nhãn được đối chiếu với migration v1.4. Có 10 vị trí cà chua khớp hoàn toàn. Suy luận thật và kiểm kê DB chưa chạy.
- **Remaining** Xác nhận transform gốc, thứ tự head cây và công thức ensemble. Kiểm chứng ảnh thuộc/ngoài phạm vi trước khi chuyển model.

### [2026-12-05 14:04 +07:00] Chốt GSMOCNN v8 cho AGRI-200

- **Changed** Cập nhật [spec.md](../../reports/AGRI-200/spec.md) để FastAPI, hợp đồng API, DB và smoke test cùng dùng GSMOCNN v8 làm mục tiêu triển khai.
- **Verified** Rà lại các mục liên quan đến model trong đặc tả. Lượt này chưa chạy inference, migration hoặc CI.
- **Remaining** Đối chiếu với inference gốc, kiểm kê mapping DB và nghiệm thu luồng thành công/từ chối trước khi bật model.

### [2026-12-05 14:22 +07:00] Xác nhận pipeline GSMOCNN v8 từ notebook

- **Changed** Ghi preprocessing, thứ tự cặp, TTA và công thức ensemble vào [spec.md](../../reports/AGRI-200/spec.md).
- **Verified** Đọc notebook và riêng `label_schema.json`, xác nhận đủ 11 cặp và 10 mapping cà chua. Smoke CPU chưa chạy do chưa cài xong PyTorch. Docker daemon chưa hoạt động.
- **Remaining** Chạy smoke trên ảnh mẫu, kiểm tra tập ảnh độc lập và đối chiếu kết quả khi tích hợp FastAPI.

### [2026-12-05 14:26 +07:00] Chạy smoke GSMOCNN v8 trong Docker

- **Changed** Thêm kết quả bốn ảnh và điểm cần xác nhận trước khi bật model vào [spec.md](../../reports/AGRI-200/spec.md).
- **Verified** Hai checkpoint nạp đủ key. Hai lượt CPU có Top-3 trùng nhau. Hai mẫu ngoài phạm vi đạt, hai ảnh mẫu cà chua lệch kỳ vọng. API, DB và CI chưa chạy.
- **Remaining** Xác nhận nhãn asset cà chua, chạy tập ảnh độc lập và nghiệm thu hợp đồng API khi tích hợp.

### [2026-12-05 14:32 +07:00] Kiểm tra GSMOCNN v8 trên bộ ảnh demo

- **Changed** Bổ sung kết quả Docker CPU trên bốn ảnh demo vào [spec.md](../../reports/AGRI-200/spec.md).
- **Verified** 4/4 ảnh khớp kỳ vọng theo tên ảnh, gồm hai ca cà chua và hai ca ngoài phạm vi. Hai nhánh đồng thuận Top-1. API, DB và CI chưa chạy.
- **Remaining** Xác nhận hai ảnh cà chua từ lượt trước và đánh giá bộ ảnh độc lập trước khi bật model.

### [2026-12-05 14:40 +07:00] Lưu Implementation Plan AGRI-200

- **Changed** Lưu [plan triển khai](../../plans/AGRI-200-gsmocnn-v8-plan.md) và liên kết từ báo cáo AGRI-200.
- **Verified** Đối chiếu năm bước của plan, liên kết tài liệu và checksum artifact. Lượt này chưa chạy ứng dụng, migration hoặc CI.
- **Remaining** Kiểm kê mapping DB trước khi triển khai FastAPI và xử lý các điều kiện bật model trong plan.

### [2026-12-05 14:51 +07:00] Xác định đích kiểm kê PostgreSQL

- **Changed** Chuẩn bị [truy vấn kiểm kê chỉ đọc](../../../database/catalog_readonly.sql) và ghi đích DB còn thiếu vào báo cáo.
- **Verified** So khớp tĩnh 10 mapping cà chua và chỉ số cà phê 10. Đã kiểm inventory Docker. Kiểm kê trên PostgreSQL chưa chạy.
- **Remaining** Xác nhận bản sao PostgreSQL, chạy kiểm kê và dừng ở Bước 1.

### [2026-12-05 14:53 +07:00] Xác minh tuổi của hai PostgreSQL dump

- **Changed** Ghi migration head thực tế của hai archive có sẵn vào [báo cáo](../../reports/AGRI-200/README.md).
- **Verified** Đọc riêng bảng EF history từ 2/2 dump, có 3 và 5 migration. Cả hai cũ hơn head trong mã nguồn. Kiểm kê DB đích chưa chạy.
- **Remaining** Chờ bản sao hoặc dump có dữ liệu mục tiêu để hoàn tất Bước 1.

### [2026-12-05 14:59 +07:00] Hoàn tất kiểm kê PostgreSQL local

- **Changed** Chuyển [truy vấn chỉ đọc](../../../database/catalog_readonly.sql) sang `database/` và ghi kết quả trong [báo cáo](../../reports/AGRI-200/README.md).
- **Verified** Restore bản sao cô lập và kiểm kê chỉ đọc thành công. Head khớp, 10/10 cặp cà chua active, chỉ số 10 là cà phê, tổng 39 dự đoán có snapshot và 117 dòng Top-K. Bản sao tạm đã dọn.
- **Remaining** Dừng sau Bước 1 để review. Chưa tích hợp FastAPI hoặc chạy nghiệm thu API/CI.

### [2026-12-05 15:12 +07:00] Bàn giao Bước 2 đang triển khai

- **Changed** Viết bản nháp kiến trúc và loader GSMOCNN v8, cập nhật test HTTP cho hai endpoint.
- **Verified** Hai ca hồi quy đã chạy và thất bại trên FastAPI cũ trong lượt RED Docker CPU. [Bằng chứng](../../reports/AGRI-200/README.md#bước-2--tiến-độ-khi-bàn-giao)
- **Remaining** Nối loader vào FastAPI, cập nhật schema/Docker, chạy nghiệm thu và dừng trước Bước 3.

### [2026-12-05 18:47 +07:00] Hoàn tất Bước 2 GSMOCNN v8 và FastAPI

- **Changed** Tích hợp kiến trúc, loader, preprocessing, TTA/ensemble, hai endpoint và cấu hình Docker. Khóa revision/checksum, chặn lớp 10 trước Top-K và bổ sung error schema 422.
- **Verified** Image mới pass 62 unit, 16 HTTP integration, 5 checkpoint tests và 8/8 lượt HTTP smoke. Thiếu artifact trả readiness 503, liveness 200. [Bằng chứng chi tiết](../../reports/AGRI-200/README.md#2026-12-05-1847-0700-hoàn-tất-bước-2-trên-docker-cpu)
- **Remaining** Dừng để review Bước 2. Backend .NET, frontend, full stack/CI và ảnh độc lập thuộc các bước tiếp theo.

### [2026-12-05 19:03 +07:00] Hoàn tất Bước 3 backend sau tự review

- **Changed** Adapter phân biệt từ chối 422 với lỗi hợp đồng 502 và outage 503. Service kiểm toàn bộ nhãn cà chua trước catalog và kiểm guest cũ trước gắn owner. Middleware có code. Đã review và bổ sung chặn null Top-K, đối chiếu catalog, kiểm lịch sử đa cây.
- **Verified** Restore/build thành công, build cuối 0 warning/error. Full suite pass 241 Unit, 82 Integration và 324 API, tổng 647/647, không skip trong phạm vi chạy. [Bằng chứng và bảng review](../../reports/AGRI-200/README.md#2026-12-05-1903-0700-hoàn-tất-bước-3-backend-net-sau-tự-review)
- **Remaining** Dừng trước Bước 4 để review. Full stack với checkpoint/R2 thật, CI/coverage và ảnh độc lập thuộc bước tiếp theo.

### [2026-12-05 19:42 +07:00] Review Bước 3 và sửa ranh giới lỗi

- **Changed** Index cà chua đi kèm tên sai trả 502 thay vì 422. Lỗi ảnh 400/413/415 có mã từ FastAPI trả 400. Upstream 5xx được ghi log.
- **Verified** Build sạch, pass 252/252 Unit, 82/82 Integration, 324/324 API. Codex review treo và đã hủy, chưa có kết quả. [Bằng chứng](../../reports/AGRI-200/README.md#2026-12-05-1942-0700-review-bước-3-và-sửa-ranh-giới-lỗi)
- **Remaining** Chốt mã lỗi khi FastAPI trả 200 với index 10, rồi sang Bước 4 frontend.

### [2026-12-05 19:49 +07:00] Chốt 502 cho response 200 chứa lớp ngoài phạm vi

- **Changed** Predict trả 502 khi response FastAPI thành công chứa lớp ngoài cà chua. `guest/save` giữ 422 có code cho token cũ.
- **Verified** Build sạch, pass 252/252 Unit, 82/82 Integration, 324/324 API. [Bằng chứng](../../reports/AGRI-200/README.md)
- **Remaining** Bước 4 frontend.

### [2026-12-05 20:11 +07:00] Đưa ba ảnh demo vào fixture checkpoint

- **Changed** Ba ảnh demo không watermark vào fixture repo; test checkpoint mặc định dùng fixture này. Bỏ ảnh cà chua khỏe có watermark.
- **Verified** Checkpoint test pass 5/5 trong image AI Bước 2. [Bằng chứng](../../reports/AGRI-200/README.md)
- **Remaining** Ảnh cà chua khỏe có giấy phép rõ ràng; Bước 4 frontend. Chưa commit.

### [2026-12-05 20:40 +07:00] Bước 4 frontend chỉ chẩn đoán cà chua

- **Changed** Lọc cây chẩn đoán theo `catalogKey === 'Ca_chua'`, thông báo phạm vi ở trang và luồng nhúng, copy lỗi `UNSUPPORTED_SPECIES`, xử lý guest/save bị từ chối, đổi ảnh mẫu sang ảnh cà chua đã kiểm chứng.
- **Verified** Frontend typecheck, lint, 583 test (coverage nhánh 74,13%) và build pass. [Bằng chứng](../../reports/AGRI-200/README.md)
- **Remaining** Bước 5 Tests & CI. Chưa commit.

### [2026-12-05 20:38 +07:00] Bổ sung test hộp thoại Diagnose qua route

- **Changed** Bổ sung integration test render trang với catalog nhiều cây, mở hộp thoại và kiểm chỉ có cà chua qua route/hook/mapper thật.
- **Verified** Test mới pass và bắt được bypass bộ lọc (3 mục thay vì 1). Full frontend suite 83 file, 584/584 test pass, typecheck/lint sạch. [Bằng chứng](../../reports/AGRI-200/README.md)
- **Remaining** Review Bước 4 trước Bước 5. Integration test dùng API giả lập; lượt browser inference thật được thực hiện trước đó.

Ghi chú thời gian: mốc 20:40 trong bản ghi trước đi trước giờ thực tế của lượt kiểm thử này. Giữ nguyên bản ghi cũ và ghi lượt mới theo giờ thực tế.

### [2026-12-05 21:01 +07:00] Bước 5 Tests, CI và smoke GSMOCNN v8

- **Changed** Script tải/kiểm checksum GSMOCNN v8 dùng chung cho `compose-smoke` và `live-contract`; smoke kiểm `200` cà chua và `422 UNSUPPORTED_SPECIES` ở FastAPI lẫn proxy; fixture live/testcase chuyển sang ảnh cà chua; RealCheckpoint thêm ca từ chối.
- **Verified** Compose smoke local exit 0, RealCheckpoint 2/2, `API-PRED-GUEST-01` Passed, 168 test workflow pass. [Bằng chứng](../../reports/AGRI-200/README.md)
- **Remaining** CI GitHub, live Playwright, ảnh cà chua khỏe có giấy phép. Chưa commit.

### [2026-12-05 21:30 +07:00] Live Playwright trên stack Compose cô lập

- **Changed** Không đổi mã; chạy live suite trên stack cô lập có seed demo user và Mailpit.
- **Verified** 10/13 pass, 1 skip có lý do. Hai fail catalog medicines/knowledge do DB mới rỗng. [Bằng chứng](../../reports/AGRI-200/README.md)
- **Remaining** Dữ liệu catalog thuốc/kiến thức; ảnh cà chua khỏe có giấy phép. Chưa commit.

### [2026-12-05 22:00 +07:00] Kiểm tra Bước 4 trên app thật

- **Changed** Không đổi mã; kiểm tra thủ công trên trình duyệt tích hợp.
- **Verified** Ảnh mẫu cà chua 69.4% Chay la som; ảnh lúa bị từ chối với thông báo hướng dẫn chọn ảnh cà chua; hộp thoại cây hỗ trợ chỉ có Cà chua. [Bằng chứng](../../reports/AGRI-200/README.md)
- **Remaining** Dữ liệu mô tả bệnh và khuyến nghị trong DB test; hiển thị "0.0 MB" của ảnh mẫu. Chưa commit.

### [2026-12-05 22:20 +07:00] Sửa hiển thị dung lượng ảnh nhỏ

- **Changed** Ảnh dưới 0,1 MB hiển thị KB thay vì "0.0 MB".
- **Verified** Typecheck, unit test và integration test diagnosis pass; full suite và build chạy lại trong lượt này. [Bằng chứng](../../reports/AGRI-200/README.md)
- **Remaining** Dữ liệu mô tả bệnh trong DB test. Chưa commit.

### [2026-12-05 22:44 +07:00] Kiểm chứng trước commit và push

- **Changed** Commit frontend `05a7771`, chuẩn bị commit riêng Tests/CI và push nhánh AGRI-200. Loại file bàn giao local khỏi staging.
- **Verified** Frontend typecheck/lint/build pass, full suite 585/585 sau khi chạy lại timeout AdminOverview. Backend build sạch, testcase workflow 168/168, cú pháp Python/YAML/JSON/shell hợp lệ. [Báo cáo](../../reports/AGRI-200/README.md)
- **Remaining** Xác nhận remote sau push. CI GitHub và các giới hạn Live Playwright đã ghi ở mục trước cần theo dõi riêng.

### [2026-12-06 00:11 +07:00] Bộ fixture 12 ảnh, mỗi lớp cà chua một ảnh

- **Changed** Đổi ảnh cháy lá sớm sang `ca_chua_chay_la_som.jpg`, thêm 9 ảnh cho các lớp còn lại gồm ảnh khỏe mạnh; test checkpoint có tham chiếu cho cả 12 ảnh, `run_healthy` không còn bị skip mặc định. Bổ sung cho mục 22:44: nhánh đã push tại `44230c4` trước lượt này.
- **Verified** 12/12 ảnh đúng nhãn, checkpoint test 5/5, frontend typecheck/lint/build và 46 test diagnosis pass, testcase workflow 168/168. [Báo cáo](../../reports/AGRI-200/README.md)
- **Remaining** `RealCheckpointApiTests`, `compose-smoke`, live `run_healthy` chưa chạy; nguồn/giấy phép ảnh do người dùng xác nhận. Chưa commit.

### [2026-12-06 00:21 +07:00] Cập nhật tài liệu cài đặt theo GSMOCNN v8

- **Changed** README, hướng dẫn Docker, AGENTS.md, tài liệu `.agents/` và roadmap chuyển sang hướng dẫn tải checkpoint GSMOCNN v8 và phạm vi chỉ lá cà chua.
- **Verified** Tìm kiếm không còn hướng dẫn cài đặt dùng checkpoint ConvNeXt; chỉ đổi tài liệu. [Báo cáo](../../reports/AGRI-200/README.md)
- **Remaining** Quyết định giữ hay xóa mã ConvNeXt cũ sau giai đoạn rollback. Chưa commit.

### [2026-12-06 00:24 +07:00] Sửa lệnh tải checkpoint cho PowerShell

- **Changed** README, hướng dẫn Docker và `.agents/commands/docker.md` gọi `bash.exe` của Git trong PowerShell, vì `bash` trơn trỏ tới WSL và lỗi `execvpe(/bin/bash) failed` khi chưa có distro.
- **Verified** Lệnh PowerShell mới tải ba artifact vào `ai/models/checkpoints/gsmocnn-v8/` của checkout `E:\AgriAI`, cả ba `OK` khi kiểm SHA-256.
- **Remaining** Chưa commit.

### [2026-12-06 00:27 +07:00] Dọn tài nguyên local và tài liệu lỗi thời

- **Changed** Xóa 12 Docker image thử nghiệm AGRI-200; đổi nhắc Cloudinary sang R2 trong hướng dẫn Docker và QA context; xóa hai file logo không còn tham chiếu.
- **Verified** Không còn image `agri200`, không còn tham chiếu tới hai logo, frontend build pass. [Báo cáo](../../reports/AGRI-200/README.md)
- **Remaining** Quy tắc tên model trong `project_rules.md` chờ nhóm quyết định. Chưa commit.

### [2026-12-06 10:29 +07:00] Rà soát và hoàn thiện bản nháp thuốc BVTV & kiến thức cà chua (Giai đoạn 1)

- **Changed** Rà soát toàn bộ 58 mục ban đầu và cập nhật [tomato_catalog_content.json](../../../database/content/tomato_catalog_content.json) (66 mục: 10 bệnh, 23 thuốc, 23 uses, 10 tài liệu; toàn bộ 66/66 giữ `draft` theo FR-05): bổ sung `Revus Opti 440SC`, `BM Bordeaux M 25WP`, `Profiler 711.1WG`, `Regalia 12SL`; chuyển 23/23 `activeIngredient` sang hàm lượng thành phẩm theo nhãn; sửa `Prev-AMTM 5.4ME` → `Prev-AM 5.4ME`; xóa 100% ghi chú nội bộ bị lọt; sửa dữ kiện PP351 (`28–32°C`), dịch ngược TYLCV, `phân chuồng đã ủ hoai mục`, cảnh báo an toàn `"4 đúng"`/FRAC/IRAC/GHS 3/ong/virus và cập nhật nguồn 2018–2026.
- **Verified** Đối chiếu nguyên văn 23/23 thuốc trên PDF TT 75/2025 PL I & TT 28/2026 PL II (0/24 hoạt chất cấm, 0/23 thuốc rút/đổi); kiểm định độc lập JSON pass `66/66` cấu trúc & `draft`, `0` lỗi giới hạn DB/`CatalogValidation`/`splitContent`, `0` meta-note hay liều lượng/PHI cứng, `28/28` URL trả trực tiếp HTTP `200 OK`. Unrun: backend/frontend tests và `--import-catalog-content --dry-run`. [Báo cáo](../../reports/AGRI-200/README.md#2026-12-06-1029-0700-rà-soát-và-hoàn-thiện-bản-nháp-nội-dung-thuốc-bvtv--kiến-thức-cà-chua-giai-đoạn-1)
- **Remaining** Triển khai Giai đoạn 2 (`--import-catalog-content --dry-run` xuất `contentHash` + tests) và Giai đoạn 3 (frontend); kiểm tra bao bì vật lý 6 thuốc ưu tiên + `Regalia 12SL` để người duyệt thật ký `approved` trước Giai đoạn 4. Chưa commit.

### [2026-12-07 11:40 +07:00] Giai đoạn 2 và 3: lệnh import nội dung cà chua và hiển thị thuốc ở màn chẩn đoán

- **Changed** Thêm `--import-catalog-content <path> [--dry-run]` ([CatalogContentFile.cs](../../../backend/src/AgriVision.Infrastructure/Persistence/CatalogContentFile.cs), [CatalogContentImport.cs](../../../backend/src/AgriVision.Infrastructure/Persistence/CatalogContentImport.cs), nhánh mới trong `Program.cs`): kiểm tra file, `contentHash` SHA-256, khóa bảng, ghi hai pha, chỉ ghi mục `approved` có người duyệt thật và hash khớp. Frontend map `recommendedMedicines` và `plantId`, hiện danh sách thuốc, link `/knowledge?plantId=&diseaseId=`, ẩn "Khuyến nghị xử lý" khi lá khỏe mạnh. Thêm [hướng dẫn duyệt](../../../database/content/README.md). Sau đó (2026-12-07, theo yêu cầu) thêm `conditionType: "Disease"` cho 8 bệnh cà chua riêng trong JSON vì gợi ý thuốc cần giá trị này; không đổi nội dung khác, toàn bộ 66 mục vẫn `draft` và mã băm của 8 mục đó đã đổi.
- **Verified** Backend: 278 Unit, 91 Integration (9 ca mới, gồm trigger, rollback giữa hai pha, khóa bảng; bỏ `LOCK TABLE` thì ca khóa fail), 328 API (4 ca mới), `dotnet build` sạch. Frontend: typecheck, lint, 593 test Vitest, `next build` pass. Codex review: 2 nhận xét, 1 sửa (bắt buộc đủ 4 trường nội dung bệnh), 1 không phải lỗi (thuốc đang public có công dụng đã duyệt ngoài file thì giữ nguyên). Chưa chạy: stack cô lập, `run_live_suite.py`, kiểm tra trình duyệt, dry-run trên DB thật. [Báo cáo](../../reports/AGRI-200/README.md)
- **Remaining** Người duyệt thật điền `review` (kèm hash từ dry-run); đối chiếu `Regalia 12SL`; Giai đoạn 4 (nạp vào môi trường, cập nhật mô tả PR #98). Chưa commit.

### [2026-12-06 11:45 +07:00] Danh mục chỉ còn cà chua: migration TomatoOnlyCatalog

- **Changed** Thêm migration một chiều [TomatoOnlyCatalog](../../../backend/src/AgriVision.Infrastructure/Persistence/Migrations/20261206110000_TomatoOnlyCatalog.cs) (nhóm đã đồng ý bỏ quy tắc dataset v1.4 cho DB): xóa 9 cây (Ca_phe, Cam, Che, Lua, Ngo, Nho, Ot, Sau_rieng, Xoai), 49 cặp cây–bệnh, công dụng thuốc và liên kết tài liệu của chúng, rồi bệnh mồ côi. Giữ 10 cặp cà chua cùng `Dom_vi_khuan`, `Khoe_manh`. Lịch sử chẩn đoán giữ nguyên qua `result_snapshot`; migration dừng và không đổi gì nếu cây bị xóa có ảnh lưu, hoặc snapshot của lượt chẩn đoán thiếu tên cây và bệnh của kết quả chính, hoặc thiếu mục Top-K (kèm tên cây) cho cặp bị xóa. Chỉ xóa 9 cây dataset theo tên; cây có tên khác 9 tên dataset được giữ (cây trùng tên sẽ bị xóa) nên "chỉ còn cà chua" là kết quả trên DB dataset, không phải bảo đảm cho mọi DB. Thuốc mất hết công dụng chuyển sang riêng tư; tài liệu còn liên kết cà chua giữ trạng thái duyệt. Khóa bảng `SHARE ROW EXCLUSIVE`. Sửa [CatalogImportTests](../../../backend/tests/AgriVision.IntegrationTests/Persistence/CatalogImportTests.cs) (dừng ở migration trước), [CatalogContentImportTests](../../../backend/tests/AgriVision.IntegrationTests/Persistence/CatalogContentImportTests.cs) (chia sẻ dòng bệnh bằng cây tạm), thêm [TomatoOnlyCatalogMigrationTests](../../../backend/tests/AgriVision.IntegrationTests/Persistence/TomatoOnlyCatalogMigrationTests.cs). Cập nhật AGENTS.md, README, `database/README.md`, `database/catalog_readonly.sql` và hướng dẫn trong `.agents/`, `docs/`. Không đổi `tomato_catalog_content.json`.
- **Verified** Codex review 2 vòng cho migration và test (cùng một lượt review tài liệu, báo 2 chỗ nói quá rộng, đã sửa): vòng 1 báo 3 lỗi (snapshot chỉ kiểm tra khác NULL; tài liệu cà chua bị bỏ duyệt khi xóa link; thiếu test Top-K), vòng 2 báo 2 lỗi (thiếu kiểm tra Top-K trong snapshot; thiếu khóa `knowledge_documents`/`medicines`), đã sửa cả năm. Backend: build 0 warning/0 error; 278 Unit, 331 API, 101 Integration pass. Thêm [TomatoOnlyCatalogTests](../../../backend/tests/AgriVision.ApiTests/Controllers/TomatoOnlyCatalogTests.cs) (API): fixture dừng ở migration trước, seed lịch sử cà phê (snapshot lúc dự đoán và snapshot kiểu cũ), chạy migration thật rồi đọc `/api/predictions` và `/api/predictions/{id}`; `AgriVisionFactory` có hook `MigrateDatabase`. Đột biến cho migration xóa lịch sử làm 2 test này fail; Codex review 2 vòng, vòng cuối không còn lỗi nghiêm trọng (lọc `Category!=RealCheckpoint&Category!=RealR2`). Frontend: typecheck, lint, 593 Vitest, `next build` pass (một lần chạy song song với backend có 1 test lỗi do tải CPU, chạy lại 593/593). Stack cô lập `agri200-live`: seed 3 lượt chẩn đoán Cà phê/Ngô/Cà chua, lần đầu migration dừng đúng do snapshot giả thiếu Top-K (DB không đổi), sau khi bổ sung snapshot migrate thành công, lần hai không đổi; còn 1 cây, 10 cặp, 10 bệnh, snapshot cây cũ nguyên vẹn, `GET /api/plants` chỉ trả `Ca_chua`, `GET /api/predictions` và `GET /api/predictions/{id}` (người dùng thử nghiệm đăng ký trong DB cô lập) đọc đủ 3 lượt Cà chua/Ngô/Cà phê với tên cây và bệnh từ snapshot, dry-run import 66 mục chờ duyệt, 0 thay đổi. Codex review tài liệu 3 vòng, vòng cuối không còn lỗi nghiêm trọng. DB chính chỉ được đọc (truy vấn `READ ONLY`): chưa có thuốc/tài liệu, 39 lượt chẩn đoán (117 Top-K) đều có snapshot thỏa điều kiện mới.
- **Remaining** Chưa áp dụng lên DB chính `agriai-postgres-1`: cần sao lưu và người dùng đồng ý rõ. Chưa commit. Dòng bệnh `Dom_vi_khuan`/`Khoe_manh` giờ chỉ cà chua dùng nhưng validator vẫn chặn ghi nội dung riêng (cần quyết định riêng). Chưa chạy `run_live_suite.py` và kiểm tra trình duyệt.

### [2026-12-06 12:10 +07:00] TomatoOnlyCatalog: Live E2E, browser UI và áp dụng lên DB chính

- **Changed** Theo yêu cầu, sao lưu rồi áp dụng `TomatoOnlyCatalog` lên DB chính `agriai-postgres-1` bằng image backend build từ cây làm việc hiện tại (`--migrate`, môi trường Production, không seed). Bản sao lưu `pg_dump -Fc` nằm trong `.cache/database-verification/` (tên `agrivision_20261206_120003_pre_TomatoOnlyCatalog_*.dump`, 99 098 byte, bị Git bỏ qua). Sửa [test E2E-DIAG-05](../../../frontend/tests/browser/e2e/test_diagnosis.py) theo hành vi đã đổi ở Giai đoạn 3 (lá khỏe không còn mục "Khuyến nghị xử lý" và thuốc, có link tài liệu kiến thức): DTO giả có thêm một thuốc, test kiểm tra link hiện ra còn mục xử lý và thuốc thì không; cập nhật ca tương ứng trong `tools/testcase-workflow/config/cases/screen.json` và [đặc tả E2E](../../reports/AGRI-145/frontend_e2e_test_specification.md).
- **Verified** Khôi phục bản sao lưu vào DB tạm trên postgres cô lập cho dấu vân tay trùng DB chính (head, số dòng, md5 id + snapshot của 39 lượt chẩn đoán). Chạy thử migration trên bản khôi phục rồi mới chạy trên DB chính; hai kết quả giống nhau: head `20261206110000_TomatoOnlyCatalog`, 1 cây `Ca_chua`, 10 cặp, 10 bệnh (có `Dom_vi_khuan`, `Khoe_manh`), 48 người dùng, 39 lượt chẩn đoán và 117 Top-K còn đủ, md5 snapshot không đổi, khóa ngoại tới cặp đã xóa thành NULL. Đã xóa DB tạm. Stack cô lập mới `agri200-e2e` (volume riêng, postgres 55434, AI GSMOCNN v8 thật, Mailpit, tài khoản demo seed lúc `--migrate` ở Development, thêm 1 thuốc và 1 tài liệu cà chua công khai bằng SQL chỉ trong DB này): `run_live_suite.py` 13/13 pass (70.8s; ảnh chẩn đoán đi qua R2 thật theo `.env`). `run_suite.py` lần đầu 39/40 (E2E-DIAG-05 hỏng do test cũ), sau khi sửa 40/40. Đột biến cho thuốc hiện cả với lá khỏe làm E2E-DIAG-05 fail; đã khôi phục nguồn và build lại. Workflow unit test 168/168. Codex review 2 vòng: vòng 1 báo test chưa bắt được việc hiện thuốc và tên ca trong config còn nói fallback, đã sửa; vòng 2 không còn lỗi nghiêm trọng.
- **Remaining** Chưa commit. Backend chính chưa khởi động lại (trước đó chỉ postgres chạy). Stack `agri200-live` và `agri200-e2e` còn tồn tại; dừng hay xóa chờ người dùng quyết định. Validator vẫn chặn nội dung riêng cho `Dom_vi_khuan`/`Khoe_manh`.

### [2026-12-06 15:16 +07:00] Sửa tài liệu catalog sau TomatoOnlyCatalog; đính chính trạng thái commit

- **Changed** Sửa các tài liệu còn nói "59 lớp"/"catalog đa cây" theo trạng thái DB chỉ còn cà chua (VPS deployment, plan v8, ghi chú database/Docker, roadmap, tech stack, remaining work, README); ConvNeXt giữ 59 lớp cho thí nghiệm. Đính chính: các dòng "Chưa commit" ở mục 2026-12-06 11:45, 12:10 và các mục trước đó đã lỗi thời; công việc đó nằm trong commit local `2081961`, `99ff53e`, `0e34f04`, `9f2a445` (chưa push), và backend chính đã chạy lại sau migration. Mục `[2026-12-07 11:40 +07:00]` ghi nhầm ngày: được viết ngày 2026-12-06, trước mục 11:45 (giờ chính xác không xác định); giữ nguyên theo quy tắc append-only.
- **Verified** Chỉ đổi tài liệu; rà `rg` "đa cây"/"59 lớp" trong `docs/`, `README.md`; không chạy test. Codex review 2 vòng: vòng 1 báo 2 lỗi (khẳng định "chỉ còn cà chua" quá rộng vì cây tên khác 9 tên dataset được giữ; checklist dùng CLI ConvNeXt để nghiệm thu GSMOCNN), vòng 2 báo 3 lỗi (roadmap còn CLI và cụm quá rộng; mục ngày 2026-12-07 sai thứ tự), đã sửa cả năm. [Báo cáo](../../reports/AGRI-200/README.md)
- **Remaining** Push và cập nhật PR #98 khi được cho phép; người duyệt nội dung thuốc; điều kiện bật model trong plan v8; quyết định giữ/xóa stack `agri200-live`, `agri200-e2e`.

### [2026-12-06 15:34 +07:00] Bổ sung nội dung bệnh cho Dom_vi_khuan và Khoe_manh

- **Changed** Theo yêu cầu, bỏ chặn ở parser cho hai dòng bệnh trước đây dùng chung (giữ chốt chặn theo DB khi còn cây khác dùng chung, kể cả cặp inactive); thêm nội dung và nguồn cho hai lớp vào `tomato_catalog_content.json` (vẫn `draft`, 66 mục), cập nhật `database/content/README.md`, thêm test Unit và Integration.
- **Verified** Build sạch; 278 Unit, 103 Integration, 331 API pass; đột biến tắt chốt chặn làm test mới fail; dry-run trên `agri200-live`: 66 pending, 0 changes. Codex review 2 vòng, vòng cuối không còn lỗi. [Báo cáo](../../reports/AGRI-200/README.md)
- **Remaining** Chưa commit. Người duyệt thật ký `approved` kèm `contentHash` mới cho 2 mục này.

### [2026-12-06 16:34 +07:00] Duyệt và kiểm chứng thông điệp UI
- **Changed:** Cập nhật [plan v8](../../plans/AGRI-200-gsmocnn-v8-plan.md) và [báo cáo](../../reports/AGRI-200/README.md) ghi nhận đã duyệt hai thông điệp UI cho phạm vi cà chua và lỗi `422 UNSUPPORTED_SPECIES`.
- **Verified:** Playwright trên app thật (`127.0.0.1:3100` → backend `5080` → AI `8000`) pass với `la_lua.jpg` và `la_xoai.jpg` (`422` trên `/diagnose` và `/`); Vitest diagnosis pass (`22/22`); Unrun/Blocked: full frontend/backend suites (không sửa mã ứng dụng).
- **Remaining:** Chưa commit; giữ các điều kiện bật model còn lại và duyệt nội dung thuốc.

### [2026-12-06 16:53 +07:00] Cập nhật điều kiện bật model trong plan v8, tạo phiếu duyệt v3
- **Changed:** Theo trả lời của người dùng, ghi vào [plan v8](../../plans/AGRI-200-gsmocnn-v8-plan.md): ảnh demo là ảnh công khai nên dùng được trong repo và CI; hai asset cũ lệch kỳ vọng đã được review, nguyên nhân là ảnh bị mờ; thông điệp UI đã duyệt (đã ghi từ mục 16:34). Điều kiện còn mở duy nhất: bộ ảnh độc lập và mức lỗi chấp nhận được, người dùng đang tìm ảnh. Làm lại phiếu duyệt nội dung ngoài repo `AGRI-200_Phieu_Duyet_Noi_Dung_Ca_Chua_v3.xlsx` (giữ nguyên v2): thêm nội dung, nguồn và hash mới cho `Dom_vi_khuan`, `Khoe_manh`, bỏ nhãn "dùng chung".
- **Verified:** Cả 66 hash trong phiếu v3 khớp dry-run trên `agri200-live` (66 pending, 0 changes); 351 công thức, dropdown và định dạng có điều kiện giống v2. Chưa mở bằng Excel, chưa recalc (máy không có LibreOffice). Nguồn ảnh công khai là lời người dùng xác nhận, chưa đối chiếu giấy phép từng ảnh.
- **Remaining:** Chưa commit. Mã phiên bản trong phiếu v3 là hash của `tomato_catalog_content.json` chưa commit (`752fc891…`); đổi nội dung JSON thì phải tạo lại phiếu. Bộ ảnh độc lập; người duyệt thật ký `approved`; Giai đoạn 4; push và cập nhật PR #98.

### [2026-12-06 16:55 +07:00] Rà JSON nội dung và tài liệu liên quan
- **Changed:** Sửa [database/content/README.md](../../../database/content/README.md): tiêu đề "9 bệnh" thành "9 bệnh và lá khỏe mạnh"; câu `conditionType` bỏ cách gọi "hai dòng dùng chung" (nay là 9 `Disease` và 1 `Healthy`). Không sửa JSON.
- **Verified:** JSON 66 mục (10 bệnh, 23 thuốc, 23 công dụng, 10 tài liệu), mọi mục `draft`, LF, SHA-256 `752fc891…`, 771 dòng. 66/66 hash trong `review_hashes_2026-12-07.md` khớp dry-run `agri200-live`. Công dụng thuốc và tài liệu trỏ đúng lớp và `classIndex`; mỗi lớp có đúng 1 tài liệu; nguồn bệnh đều `https`, `accessedAt` 2026-12-06. 26 test `CatalogContentFile` pass. Chưa chạy lại toàn bộ suite.
- **Remaining:** Chưa commit. Tài liệu nguồn của `Khoe_manh` còn Clemson và VAAS VT3 mà mục bệnh không dẫn (Clemson trả 403 khi kiểm); để người duyệt quyết định.

### [2026-12-06 16:59 +07:00] Đồng bộ nguồn Clemson cho mục bệnh Lá khỏe mạnh
- **Changed:** Thêm nguồn Clemson HGIC 2217 (cập nhật 11/07/2025) vào mục bệnh `Ca_chua___Khoe_manh` trong [tomato_catalog_content.json](../../../database/content/tomato_catalog_content.json) để khớp tài liệu cùng lớp đã dẫn nguồn này. Không thêm trang giống VAAS VT3 vì mục bệnh không nói về giống. Hash `Khoe_manh` đổi từ `e24a50ac…` sang `dc87868a…`; cập nhật [review_hashes_2026-12-07.md](../../../database/content/review_hashes_2026-12-07.md) (SHA-256 file `54525015…`, 778 dòng). Tạo lại phiếu duyệt ngoài repo `AGRI-200_Phieu_Duyet_Noi_Dung_Ca_Chua_v3.xlsx` (5 nguồn mới ở sheet 5).
- **Verified:** Trang Clemson mở được bằng trình duyệt và ghi cập nhật 11/07/2025 (curl nhận 403 do chặn bot, không phải lỗi liên kết). Dry-run lại trên `agri200-live`: 0 approved, 66 pending, 0 changes; chỉ hash `Khoe_manh` đổi. Python tự tính khớp 10/10 hash bệnh. 66/66 hash trong phiếu v3 khớp dry-run. 26 test `CatalogContentFile` pass. Codex review 1 vòng: không có lỗi. Chưa chạy lại toàn bộ suite.
- **Remaining:** Chưa commit. Phiếu v3 gắn với JSON này; đổi JSON thì tạo lại phiếu. Nguồn ảnh công khai là lời người dùng xác nhận.

### [2026-12-07 13:08 +07:00] Ký duyệt nội dung, import DB chính, hiện mô tả bệnh trên UI
- **Changed:** Sửa nội dung theo 10 vòng Codex review (bỏ nhắc Avatop; nhóm FRAC của Danjiri và Anti-xo; cảnh báo an toàn Agrovertin, Revus Opti, Ortiva; cách khử trùng dụng cụ cho virus khảm; tên nấm *Alternaria linariae*; ghi chú phạm vi "Khỏe mạnh" chỉ cho lá trong ảnh; hoạt chất Regalia `Reynoutria sachalinensis 12%`). Người duyệt Nguyễn Phạm Bảo Khanh ký lại, 66/66 `approved`. Tạo lại [review_hashes_2026-12-07.md](../../../database/content/review_hashes_2026-12-07.md); sửa dòng trạng thái [database/content/README.md](../../../database/content/README.md). Frontend [AnalysisResultCard.tsx](../../../frontend/src/components/diagnosis/AnalysisResultCard.tsx) hiện mục "Mô tả" và câu cuối riêng cho lá khỏe mạnh, thêm 2 test. Đổi test `Parse_RepositoryDraft_IsValidAndEntirelyPending` thành `Parse_RepositoryContent_IsValidAndEntirelySigned`. Import DB chính sau khi sao lưu `.cache/database-verification/agriai_before_content_import_20261207_120858.dump`.
- **Verified:** `agri200-live`: dry-run 66 approved, 0 `Warnings` → import → dry-run 0 changes; `run_live_suite.py` 13/13; kiểm trên trình duyệt ảnh bệnh (mô tả, triệu chứng, xử lý, thuốc đã duyệt) và lá khỏe (ẩn "Khuyến nghị xử lý", không có thuốc, link tài liệu #61). DB chính: khớp bản sao lưu trước khi nạp; dry-run 194 changes, 0 `Warnings`; import thoát 0; dry-run lại 66 approved, 0 changes; 23/23 thuốc, 23/23 công dụng, 10/10 tài liệu; 39 lượt chẩn đoán, 48 người dùng, head `20261206110000_TomatoOnlyCatalog`. Chạy lại 2026-12-07: backend 278 Unit, 331 API, 103 Integration (trừ `RealCheckpoint`/`RealR2`); frontend 595/595, typecheck, lint. Báo cáo quét UI user→admin kèm ảnh nằm ngoài Git tại `.cache/agri200-ui-audit/ui_audit_report.md`.
- **Remaining:** Chưa commit. Trigger `review_medicine` bỏ duyệt thuốc nhưng giữ `is_public=true` (lệnh import đã chặn đúng; gặp khi đổi hoạt chất Regalia bằng SQL trên DB cô lập). Lỗi UI chưa sửa: tên bệnh không dấu, carousel 16 cây trang chủ, key thô `Ca_chua`/`Khoe_manh`, thẻ `Khoe_manh`/`Nhen_do` thiếu ảnh, tổng quan admin dữ liệu giả, nút trang cấm truy cập, ảnh lúa ở IntroPage/AboutAiPage/HistoryPage.

### [2026-12-07 13:33 +07:00] Kiểm lại stack chính, tách UI Report, hướng dẫn chạy lại DB chính
- **Changed:** Thêm [ui_report.md](../../reports/AGRI-200/ui_report.md) (lỗi đã sửa F1–F10, tồn đọng #1–#10 và B1, mới N1–N15; ảnh nén trong `docs/reports/AGRI-200/assets/ui/`), [ui_tomato_only_proposals.md](../../reports/AGRI-200/ui_tomato_only_proposals.md) (P1–P7 nên làm ngay, L1–L8 làm sau; chưa sửa code UI). Thêm mục 5 "Chạy lại DB chính khi đã đổi catalog và migration" trong [docker_database_guide.md](../../docker_database_guide.md); cập nhật liên kết ở `database/content/README.md`, `docs/notes/database_migrations.md` (bỏ câu "chưa mục nào được duyệt"), `docs/notes/docker_run_guide.md`, `docs/README.md`, `.agents/commands/README.md` và khối trạng thái report. Build image `agriai-*` từ mã hiện tại và khởi động backend/frontend/ai-service chính (không `--migrate`); tạm dừng frontend/backend/ai-service của `agri200-live` để nhường cổng.
- **Verified:** Dry-run DB chính 66 approved, 0 pending, **0 changes**, không `Warnings`; 66/66 hash khớp `review_hashes_2026-12-07.md`. Quét Playwright 130 lượt (desktop 1366 px, mobile 390 px; khách, user, admin; chẩn đoán chỉ bằng khách): 10/10 bệnh, 23/23 thuốc, 10/10 tài liệu hiện đủ câu của bản đã ký; 10/10 lớp cà chua chẩn đoán đúng, số thuốc 6/0/0/2/0/0/9/3/0/3; lá lúa, lá xoài `422 UNSUPPORTED_SPECIES`; 74/74 link nội bộ `200`; không tràn layout, lỗi JS, ảnh vỡ. Lệnh `pg_restore` trong hướng dẫn chạy thử vào DB tạm `restore_test` trên Postgres cô lập (2 lần, thoát 0; 39 lượt chẩn đoán, head `TomatoOnlyCatalog`), đã xóa DB tạm. DB chính sau kiểm tra: 23 thuốc công khai đã duyệt, 10 tài liệu, 39 lượt chẩn đoán, 48 người dùng; 3 lần đăng nhập API thêm 3 dòng `user_sessions`.
- **Remaining:** Chưa commit. Lỗi UI trong UI Report và đề xuất P1–P7 chờ duyệt. Muốn chạy lại `agri200-live` phải dừng frontend/backend/ai-service của stack chính trước.

### [2026-12-07 15:17 +07:00] Đẩy PR #100, cập nhật command guide nhập nội dung
- **Changed:** Merge 2 commit gộp từ remote (không đổi file), push head `44d202c` và cập nhật mô tả PR #100 (nội dung đã ký, ảnh mới, lưu ý triển khai, việc còn tồn đọng). `.agents/commands/database.md`: thay mục import SQL dataset v1.4 bằng mục "Import reviewed tomato catalog content" (dry-run → import → dry-run `0 changes`), bỏ câu "restoration has not been tested", trỏ khôi phục về mục 5 hướng dẫn chung. `.agents/commands/docker.md`: thêm lệnh dry-run/import nội dung, sửa mục smoke CI theo GSMOCNN v8 (tải checkpoint bằng `download_gsmocnn_v8.sh`, ảnh cà chua → `Ca_chua___Chay_la_som`, ảnh lúa → `422`).
- **Verified:** Lệnh và đường dẫn trong guide khớp `database/content/README.md`, `docs/docker_database_guide.md` mục 5 và job `compose-smoke` trong `.github/workflows/ci.yml`; liên kết tương đối tới file đích đều tồn tại. Không chạy lại lệnh nào trên DB (chỉ đổi tài liệu).
- **Remaining:** GitHub Actions cho head mới; gán reviewer PR #100.

### [2026-12-07 15:50 +07:00] Sửa nhận xét review PR #100 (High/Medium/Low), mỗi mục có Codex review
- **Changed:** Importer gọi `MatchDocument` trong bước precondition nên DB có ≥2 tài liệu trùng tiêu đề bị từ chối thay vì tạo thêm bản trùng; migration `TomatoOnlyCatalog` chặn snapshot Top-K thiếu `disease.name`; mục `approved` thiếu/sai `reviewedAt` (không phải `yyyy-MM-dd`) thành PENDING; `RunAsync` ghi mọi dòng `ERROR` ra stderr và bắt thêm path sai định dạng; frontend bỏ thuốc thiếu `medicineId`/`plantDiseaseId`. Gỡ skill `ponytail` khỏi PR (tách PR riêng, còn trong commit `11fc8c6`); `AGENTS.md` dòng 10 sửa ConvNeXt → GSMOCNN v8. Giữ nguyên tiêu đề tài liệu #0 (`Alternaria solani`): đổi tiêu đề làm lệch hash đã ký và importer khớp theo tiêu đề nên sẽ tạo tài liệu mới.
- **Verified:** Mỗi test hồi quy fail trước khi sửa, pass sau khi sửa; Codex review (read-only) từng mục: `BLOCKING: no`. Backend 287 Unit, 105 Integration (trừ `RealCheckpoint`/`RealR2`), 331 API; frontend 595/595, typecheck, lint. Không chạy lại trên DB chính (DB chính đã áp dụng migration nên bản sửa guard không chạy lại ở đó). `database/content/README.md` ghi điều kiện `reviewedAt` và lỗi ra stderr.
- **Remaining:** Commit và push lên PR #100, chờ GitHub Actions. Người duyệt quyết định sửa tiêu đề tài liệu #0 và ký lại; mở PR riêng cho `ponytail` nếu team đồng ý.

### [2026-12-07 16:33 +07:00] Sửa lời giới thiệu thuốc và review lại toàn bộ PR #100
- **Changed:** `RecommendedMedicines.tsx` bỏ cam kết mọi thuốc đã được chuyên gia duyệt; `predictionApi.ts` sửa comment tương ứng, giữ quy tắc công khai/gợi ý thuốc hiện hành. Refresh status report; review trực tiếp toàn bộ diff không phát hiện thêm High/Medium.
- **Verified:** Backend 287 Unit + 331 API + 105 Integration (không RealCheckpoint/RealR2), frontend 595/595 + typecheck/lint/build/format hai file sửa, testcase workflow 168/168 pass; 76 link tương đối mới có đích. [Bằng chứng và giới hạn](../../reports/AGRI-200/README.md): full format còn 5 lỗi tái hiện trên `main`; rescue không đọc được workspace. Không chạy lại browser E2E, checkpoint/R2 thật hoặc DB chính.
- **Remaining:** Commit/push bản sửa theo yêu cầu người dùng, chờ CI đúng SHA và approval chuyên môn; backlog UI/nội dung đã ghi nhận không đổi.

### [2026-12-07 16:55 +07:00] Sửa 2 nhận xét Codex P2 trên PR #100 và review lại
- **Changed:** Migration [TomatoOnlyCatalog](../../../backend/src/AgriVision.Infrastructure/Persistence/Migrations/20261206110000_TomatoOnlyCatalog.cs) xóa thêm 34 bệnh dataset không phải cà chua theo tên khi không còn cặp nào (bệnh sót lại sau khi admin xóa cây bằng `CatalogDeletionService`); bệnh có tên khác tên dataset và bệnh admin gắn vào cây tự thêm được giữ; guard ảnh áp dụng cho cả bệnh này. Frontend `predictionApi.ts` quyết định lá khỏe theo `disease.conditionType` (khác `Unknown`), snapshot cũ thiếu metadata thì dựa vào `className`/tên chuẩn (`Khoe_manh`); `DiseaseDto` thêm `conditionType`. Thêm test hồi quy: migration sau khi xóa cây bằng service thật, bệnh mồ côi có ảnh; adapter 4 trường hợp; DTO → adapter → `AnalysisResultCard` với tên "Lá bình thường". Sửa mô tả migration trong [docker_database_guide.md](../../docker_database_guide.md).
- **Verified:** Các test mới fail trước khi sửa, pass sau khi sửa. Backend 287 Unit + 331 API + 107 Integration (trừ `RealCheckpoint`/`RealR2`); frontend 600/600, `tsc --noEmit`, Biome lint; Biome format sạch ở phần đã sửa sau chuẩn hóa LF (`predictionApi.test.ts` còn lỗi format có sẵn ở dòng 117). DB chính kiểm read-only: 10 bệnh, 0 bệnh không có cặp, chỉ còn `Ca_chua`.
- **Remaining:** Chưa commit. DB nào đã áp `TomatoOnlyCatalog` trước bản sửa sẽ không chạy lại; kiểm bằng truy vấn bệnh không có cặp nếu cần. Không chạy lại browser E2E, testcase workflow, checkpoint/R2 thật; chờ CI đúng SHA và approval.

### [2026-12-07 17:01 +07:00] Review lại bản sửa P2 trước khi commit
- **Changed:** Top-K không có chi tiết dùng cùng quyết định lá khỏe với kết quả chính; thêm test cho nhánh này và cho lịch sử (`HistoryPage`/`ProfilePage` lọc theo `isHealthy`): `Khoe_manh` đổi tên hiển thị vẫn là lá khỏe. Comment migration và [docker_database_guide.md](../../docker_database_guide.md) ghi đúng điều kiện giữ bệnh (theo tên, không theo người tạo). Sửa câu Biome format sai trong report và mục trước.
- **Verified:** Test lịch sử fail với `predictionApi.ts` của HEAD, pass sau khi sửa; chỉ `plant_diseases` có FK tới `diseases`. Chạy lại: backend 287 Unit + 331 API + 107 Integration (trừ `RealCheckpoint`/`RealR2`); frontend 600/600, `tsc --noEmit`, `pnpm run lint`. Lần chạy đầu frontend có 1 fail ở `App.logout.test.tsx` khi chạy song song backend (file không đổi), chạy riêng 3/3 pass, chạy lại toàn bộ 600/600.
- **Remaining:** Push, chờ CI đúng SHA và approval.
