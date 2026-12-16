# AGRI-228 · Giới hạn chờ suy luận và hồi phục sau quá tải

[Bug High](https://phamtan.atlassian.net/browse/AGRI-228) chặn [AGRI-221](https://phamtan.atlassian.net/browse/AGRI-221). Base `905539ee`. [Báo cáo](../reports/AGRI-228/README.md).

## A · Thay đổi và xác minh local

1. Viết test cho hai endpoint với model giả. Giữ khóa để kiểm tra đầy hàng, hết hạn, disconnect và khả năng nhận lại request. Hủy request nhiều lần khi thread đang chạy để kiểm tra khóa và file tạm.
2. Trong `ai/service/app.py`, dùng chung khóa hiện có cho một inference và tối đa một lượt chờ mỗi tiến trình. Chờ tối đa 10 giây trong bản thử, kiểm tra disconnect mỗi 100 ms và trước khi chạy. Trả 503 AI_BUSY khi đầy hoặc hết hạn.
3. Giữ khóa và ảnh tới khi thread kết thúc. Ghi riêng queue_wait_ms và inference_ms. Tận dụng mapping 503 của backend, giữ nguyên timeout HTTP và model.
4. Chạy unit và integration AI, test backend liên quan, kiểm tra DINOv2 thật qua HTTP local. Đối chiếu không còn khóa, lượt chờ hoặc file tạm sau disconnect.

## B–D · Chờ phê duyệt riêng

- B. Rà soát diff và số đo. Giới hạn chờ không giới hạn thời gian model. Chỉ cân nhắc đổi timeout khi có số đo xuyên tầng.
- C. Sau phê duyệt phát hành, kiểm tra bản triển khai và khả năng quay lại bản trước.
- D. Chỉ đo lại khi được phép, giữ nguyên plan `docs/plans/AGRI-221-staging-performance-test-plan.md` trên nhánh AGRI-221. Kiểm tra không có 500 do proxy, hồi phục trong 2 phút, p95 thành công phút cuối về s1, giữ tiêu chí s1, GET, OOM, restart và cleanup. Báo riêng thành công, 503, 429 và timeout vì từ chối nhanh có thể làm tăng tần suất request.
