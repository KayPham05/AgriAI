# AGRI-228 · Predict quá tải

- **Trạng thái triển khai local** · [PR #142](https://github.com/KayPham05/AgriAI/pull/142) đã sẵn sàng review, CI C.1 đạt. [Jira](https://phamtan.atlassian.net/browse/AGRI-228) chặn AGRI-221.
- [Plan](../../plans/AGRI-228-prediction-overload-recovery-plan.md) · [Task log](../../task-logs/AGRI-228/AGRI-228-prediction-overload-recovery.md)
- **Tiếp theo** · Cần review AI và backend trước khi merge. Timeout 25s chỉ thử local. Staging chưa đổi, chưa đo lại.

## Kiểm tra trên GitHub

- C.1 `b8890b634403b8c8cc11bcb96ea9c80961288961` đạt [CI](https://github.com/KayPham05/AgriAI/actions/runs/49735908335), [Testcase workflow](https://github.com/KayPham05/AgriAI/actions/runs/49735908323) và [Bug fix PR](https://github.com/KayPham05/AgriAI/actions/runs/49735908357).
- Sau khi đồng bộ main, `9e09dd122f0611e646322b21a5ed73c2456c32dd` chỉ thêm tài liệu AGRI-217 so với C.1. Xem [CI](https://github.com/KayPham05/AgriAI/actions/runs/49737566649) và [Testcase workflow](https://github.com/KayPham05/AgriAI/actions/runs/49737566791) của bản này.
- Các đường dẫn log và kịch bản bên dưới tính từ `tmp/agri228/` trong worktree local. Git không lưu các file này.

## Mốc C.1 · 16/12/2026

- [app.py](../../../ai/service/app.py) kiểm tra `owner.cancelling()` ngay trước khi cho chạy model. Khi AnyIO gọi lại trên task khác, yêu cầu hủy có thể đã tới trước khi task gốc bắt được `CancelledError`.
- `test_pending_cancellation_at_admission_skips_model` thất bại trên 64067115 (`b/c1-red.log`) vì model vẫn chạy một lần. Sau sửa, 10/10 test quá tải (`b/c1-green.log`) đạt trong 115/115 AI unit và integration (`b/c1-ai.log`).
- Kiểm tra thứ tự callback (`b/c1-scheduler.log`) không mock disconnect. Hủy trước và trong lúc xét nhận cho 0/50 lần gọi model mỗi trường hợp. Hủy sau khi đã nhận cho 50/50 lượt hoàn tất, không sót khóa, lượt chờ hay ảnh tạm.
- B02/B03 (`b/c1-edges.log`) giữ số lượt gọi model khi hủy trước thread và bảo toàn cancellation khi model lỗi. TCP local DINOv2 thật (`b/c1-tcp.log`) trả 200 × 2 và 503 × 1 khi gửi đồng thời, lượt sau disconnect trả 200. Không đo lại qua proxy ở C.1.

## Mốc B.1 · 16/12/2026

- **B02** · Dùng chung 10 giây cho chờ khóa và thread AnyIO. Kiểm tra lại ngay trước khi gọi model. **B03** · Khi đã hủy, vẫn đợi model đang chạy, ghi lỗi nếu có và truyền lại `CancelledError`.
- **Regression** · 4 test mới thất bại trước sửa (`b/b1-red.log`), 9/9 overload đạt (`b/b1-green.log`) trong 114/114 AI unit và integration (`b/b1-ai.log`). Kiểm tra bổ sung (`b/b1-edges.log`) đạt 100 lượt hủy quanh lúc lấy khóa và 10 đợt × 12 request. Khi hủy trước khi có thread, số lần gọi model giữ nguyên 20 → 20.
- **Guest local** · Next.js 16.4.5 → ASP.NET Core 10 → FastAPI DINOv2 thật. Thêm 31 giây trễ vào model thử. Mốc B, HttpClient 60s (`b/chain60.log`) trả 500 sau 30,027s. Chỉ đặt 25s trong container local cho B.1.

| B.1 qua proxy (`b/b1-chain25.log`) | Bình thường | Đầy | Hết hạn chờ | Model chậm | Kế tiếp |
|---|---:|---:|---:|---:|---:|
| HTTP / giây | 200 / 2,327 | 503 / 0,046 | 503 / 10,023 | 503 / 25,019 | 200 / 9,359 |

Log dịch vụ (`b/b1-server25.log`) xác nhận HttpClient hết hạn trước proxy. Model vẫn chạy đến 32,721s, lượt sau chờ 7,707s. Hủy guest khi chờ (`b/b1-abort.log`) giải phóng chỗ, lượt thay thế trả 200. Đã dọn Docker tạm. Chưa kiểm thử luồng đăng nhập, R2 thật hoặc hồi phục Staging. 25s vẫn có thể cắt request hợp lệ ở 2 VU.

## Mốc A · Kết quả trước B.1

[app.py](../../../ai/service/app.py) dùng chung 1 khóa + 1 lượt chờ mỗi tiến trình, giới hạn chờ thử 10s, trả 503 khi đầy. Không đổi HTTP timeout. Test gốc tái hiện 3 trường hợp chờ quá hạn và nhả khóa sớm khi hủy.

| Kiểm tra ngày 16/12/2026 | Kết quả local |
|---|---|
| AI unit + integration (`ai.log`), gồm [InferenceOverloadTests](../../../ai/tests/integration/test_inference_service.py) | 110/110, gồm 5 test mới |
| Backend (`backend.log`) · [predictor](../../../backend/tests/AgriVision.UnitTests/Services/FastApiPlantDiseasePredictorTests.cs) | Unit 396/396, FastApiContractTests 3/3, PredictionsControllerTests 37/37 |
| HTTP DINOv2 thật (`tcp.log`) · kịch bản local (`tcp.py`) | 3 request đồng thời trả 200 × 2 và 503 trong 18 ms. Request kế tiếp 200. Bỏ lượt chờ sau 101,2 ms khi ngắt kết nối. Ngắt cả request đang chạy, khóa giữ tới khi xong, request thay thế 200, không còn file .img |

Docker local `agriai-ai-service:latest`, Python 3.12, Torch 2.8.0+cpu, FastAPI 0.166.0, OMP_NUM_THREADS=2 cho HTTP, ảnh `ca_chua_chay_la_som.jpg`. Phiên bản khác Dockerfile/CI. Log ngoài Git. Bộ checkpoint 60 ảnh bị chặn tại setUpClass do thiếu fixture riêng. Chưa chạy toàn bộ backend integration/API, RealR2, E2E qua proxy hoặc Staging. Giới hạn chờ chưa loại trừ timeout nếu model chạy lâu.
