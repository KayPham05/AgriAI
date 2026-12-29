# AGRI-235 - Chuyển email Production sang Resend Free qua SMTP

- **Owner:** Unassigned | **Branch:** `AGRI-235-docs-production-resend` | **Pull request:** [#166](https://github.com/KayPham05/AgriAI/pull/166)
- **Report:** [README.md](../../reports/AGRI-235/README.md) | **Status:** Done
- **Next / Blocker:** Đã nghiệm thu vận hành. PR tài liệu chờ review.

---

## Log (append-only)

### [2026-12-28 16:58 +07:00] Khôi phục Gmail sau lần chuyển đầu
- **Changed:** Sau khi thử OTP Gmail trên v1.2.1 và xác minh tên miền gửi riêng, chuyển backend sang Resend lúc 16:53. Tiến trình chờ xác nhận qua SSH hết hạn và tự khôi phục hai tệp cấu hình Gmail.
- **Verified:** Sau khi khôi phục, hai API health trả 200, cả ba thư Gmail vào Inbox QA. Đặt lại mật khẩu trả 204 và xác minh 2FA trả 200.
- **Remaining:** Kiểm tra cách nhận xác nhận qua SSH và hạn mức trước khi thử lại.

### [2026-12-28 17:03 +07:00] Nghiệm thu Production qua Resend
- **Changed:** Sau khi thử nhận cả CR và LF, sao lưu Gmail dưới khóa triển khai. Cập nhật host, sender và mật khẩu trong cấu hình riêng của VM, đặt `Smtp__Username=resend` trong override và chỉ tạo lại backend.
- **Verified:** Trước và sau thử, Usage lần lượt là 16 và 20 thư trong ngày. Digest backend giữ nguyên `sha256:3add11fa72f8595930448c6b3b49174e3c8c285bbd1e6e64fcaed9f517d6bc42`. [Nghiệm thu](../../reports/AGRI-235/README.md) đạt 3/3 Inbox, cả hai mã dùng được trong 60 giây. Hai API health trả 200.
- **Remaining:** Giữ bản sao Gmail và kiểm tra sau 24 giờ.

### [2026-12-29 17:06 +07:00] Đối chiếu hai môi trường sau 24 giờ
- **Changed:** Kiểm tra chỉ đọc theo từng khóa gửi trên Resend và đối chiếu Cloud Logging với log Docker do cả hai backend đã được triển khai lại.
- **Verified:** 21/21 thư Delivered từ lần chuyển cuối. Không thấy lỗi gửi thư hay chi phí phát sinh. Cả hai tệp dự phòng vẫn có quyền 600. Không gửi thêm thư hoặc kiểm tra hộp thư người dùng.
- **Remaining:** Bổ sung báo cáo và nhật ký vào PR tài liệu.

### [2026-12-29 17:10 +07:00] Chuẩn bị PR tài liệu
- **Changed:** Tổng hợp kết quả chuyển SMTP, khôi phục Gmail và theo dõi 24 giờ trên nhánh tài liệu từ main tại 279189a7.
- **Verified:** 6/6 liên kết nội bộ hợp lệ. Đã rà soát thông tin nhạy cảm trong hai tệp. Không chạy lại ứng dụng hoặc gửi thư trong PR này.
- **Remaining:** Chờ review PR tài liệu.

### [2026-12-29 18:10 +07:00] Liên kết trực tiếp đến PR #166
- **Changed:** Thay liên kết tìm theo tên nhánh bằng liên kết trực tiếp đến PR tài liệu.
- **Verified:** GitHub xác nhận PR #166 đang mở từ `AGRI-235-docs-production-resend` vào `main` tại thời điểm đối chiếu. Không chạy lại ứng dụng hoặc gửi thư.
- **Remaining:** Chờ các kiểm tra bắt buộc và phê duyệt cho commit mới.
