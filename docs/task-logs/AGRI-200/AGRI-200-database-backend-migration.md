# AGRI-200 — Database and Backend migration

- **Owner** Chưa xác nhận | **Branch** `AGRI-200-database-backend-migration` | **Pull request** Pending
- **Report** [README.md](../../reports/AGRI-200/README.md) | **Status** In Progress
- **Next / Blocker** Commit bộ 12 ảnh fixture khi được yêu cầu, chạy live `run_healthy`, rồi tạo PR và kiểm chứng CI GitHub. Nguồn/giấy phép ảnh do người dùng xác nhận.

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
