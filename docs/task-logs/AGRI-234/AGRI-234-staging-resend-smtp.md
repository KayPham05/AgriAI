# AGRI-234 - Chuyển email Staging sang Resend Free qua SMTP

- **Owner:** Unassigned | **Branch:** `AGRI-234-staging-resend-smtp` | **Pull request:** Pending
- **Report:** [README.md](../../reports/AGRI-234/README.md) | **Status:** In Progress
- **Next / Blocker:** Chờ review và image mới trên Staging. Kiểm tra OTP qua Gmail trước khi chuyển SMTP.

---

## Log (append-only)

### [2026-12-27 21:28 +07:00] Tách tên đăng nhập SMTP và kiểm tra điều kiện Staging
- **Changed:** Tạo nhánh từ `origin/main` tại `fd9185d8`. Thêm `Smtp:Username` tùy chọn trong `SmtpAccountEmailSender.cs`, kiểm thử SMTP loopback và ghi cách chuyển, hoàn tác trong báo cáo. Chưa thay đổi cấu hình triển khai.
- **Verified:** Trước sửa, trường hợp đăng nhập bằng `resend` thất bại vì dùng địa chỉ gửi. Sau sửa, 6/6 kiểm tra SMTP đạt trong 403/403 unit test. Integration lọc Auth đạt 6/6. TRX cục bộ trong `.cache/test-reports/agri234/`. Mailpit v1.21 nhận đủ hai thư với cùng From qua hai cấu hình đăng nhập. VM Staging dùng Gmail tại `fd9185d8`, OpenSSL xác minh STARTTLS tới Resend đạt. Truy vấn chỉ đọc tổng hợp `user_sessions` và `user_action_tokens` từ 01/12 UTC tới lúc kiểm tra có 139 bản ghi, cao nhất ngày 16/12 gồm 51 phiên và 1 mã. Đây không phải số thư thực gửi. Chưa thấy bản ghi cho `stg-mail.tomari.id.vn` trong zone Cloudflare.
- **Remaining:** Kiểm tra quota thực tế, xác minh DNS, khóa giới hạn quyền gửi và kiểm tra OTP bằng SMTP cũ sau khi triển khai backend mới. Nghiệm thu ba loại thư với Resend trên Gmail QA. Chưa chạy RealCheckpoint hay RealR2.

### [2026-12-27 21:29 +07:00] Kiểm tra hồi quy backend
- **Changed:** Bổ sung kết quả integration vào báo cáo.
- **Verified:** Bộ integration Docker lọc `Category!=RealCheckpoint&Category!=RealR2` đạt 121/121, không bỏ qua test trong bộ đã lọc. Đối chiếu `.cache/test-reports/agri234/agri234-integration.trx` và `agri234.trx`. Trình thử Mailpit tạm có cảnh báo NU1903 cho Microsoft.DotNet.ILCompiler 10.0.13, không thêm dependency vào dự án.
- **Remaining:** Chờ đăng nhập Resend và đưa thay đổi qua review trước khi chuyển SMTP Staging. Chưa triển khai hay gửi thư thật.

### [2026-12-27 21:42 +07:00] Chuẩn bị tên miền gửi và kiểm tra trước PR
- **Changed:** Thêm `stg-mail.tomari.id.vn` trên Resend Free ở Tokyo. Cloudflare chỉ thêm TXT tại `resend._domainkey.stg-mail` và hai CNAME DNS Only tại `rsend.stg-mail`, `send.stg-mail` theo hướng dẫn thực tế của Resend. Không đổi DNS gốc, mail nhận hay Production.
- **Verified:** Usage trước khi thêm domain ghi 0/3 tên miền, 0/100 thư ngày và 0/3.000 thư tháng. Cloudflare đọc lại khớp 3/3, Google DNS trả về cả ba bản ghi. Resend còn pending lúc kiểm tra. Chạy lại 6/6 test SMTP thành công, `dotnet format --verify-no-changes` trên hai tệp C# và `git diff --check` đạt.
- **Remaining:** Chờ Resend xác nhận, review và triển khai image mới qua main. Chưa cấp khóa, thay đổi SMTP hoặc nghiệm thu Inbox.

### [2026-12-27 21:43 +07:00] Xác nhận tên miền gửi
- **Changed:** Cập nhật kết quả xác minh vào báo cáo.
- **Verified:** Resend ghi nhận Domain verified lúc 21:42. Thẻ Records xác nhận cả ba bản ghi đạt, gửi bật và nhận tắt.
- **Remaining:** Chưa merge. Cấp khóa chỉ gửi khi có thể lưu trực tiếp vào cấu hình riêng Staging sau kiểm tra SMTP cũ. Chưa có bằng chứng giao thư qua Resend.
