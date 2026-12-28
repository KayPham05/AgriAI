# AGRI-234 - Chuyển email Staging sang Resend Free qua SMTP

- **Owner:** Unassigned | **Branch:** `AGRI-234-docs-staging-resend` | **Pull request:** [#161](https://github.com/KayPham05/AgriAI/pull/161) đã merge, [PR tài liệu](https://github.com/KayPham05/AgriAI/pulls?q=is%3Apr+head%3AAGRI-234-docs-staging-resend)
- **Report:** [README.md](../../reports/AGRI-234/README.md) | **Status:** Done
- **Next / Blocker:** Không còn vướng mắc trên Staging.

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

### [2026-12-28 11:45 +07:00] Chuyển thử Resend và khôi phục Gmail
- **Changed:** Sau khi xác nhận OTP Gmail, sao lưu cấu hình trên VM Staging, chuyển SMTP dưới khóa triển khai và chỉ tạo lại backend. Khôi phục Gmail theo cùng quy trình khi khóa mới bị xóa giữa lượt thử. Không đổi Production.
- **Verified:** SHA `f6d9d1a22c3607784244a0605bf19321e16b375e` đạt [CI](https://github.com/KayPham05/AgriAI/actions/runs/52144411414), [Testcase](https://github.com/KayPham05/AgriAI/actions/runs/52144411396) và [Staging CD](https://github.com/KayPham05/AgriAI/actions/runs/52145144342). Backend giữ digest `sha256:7bcb88a5e6d3b566c14b45aa7d33c3f500183f0dc19ac8a55b2c6567753897c7`, hai API health 200 sau mỗi lần tạo lại. Resend đạt 2/3 loại thư, xác thực lại trả 535. Sau rollback Gmail đạt 3/3, reset 204 và xác minh 2FA 200. Xem [báo cáo](../../reports/AGRI-234/README.md).
- **Remaining:** Dùng khóa có sẵn theo chỉ định của chủ tài khoản. Chỉ Done sau khi cả ba thư Resend tự vào Inbox và hai mã dùng được trong hạn.

### [2026-12-28 11:48 +07:00] Nghiệm thu Resend bằng khóa có sẵn
- **Changed:** Xác nhận khóa Tomari Staging SMTP chỉ gửi cho tên miền Staging và đăng nhập SMTP thành công. Sao lưu Gmail tại `~/.local/state/tomari-staging/agri234-gmail-20261228-044642`, chuyển lại dưới khóa triển khai, chỉ tạo lại backend.
- **Verified:** Cùng SHA và digest như lượt trước. Hai API health 200, backend healthy, 0 restart, hai tệp cấu hình quyền 600. Log backend hiện tại không chứa khóa hoặc lỗi SMTP. [Kết quả](../../reports/AGRI-234/README.md) qua proxy Next.js và Gmail QA đạt 3/3 Inbox, hai mã dùng trong 60 giây. Resend ghi Delivered. SPF/DKIM đạt, Gmail không báo DMARC.
- **Remaining:** Không còn bước nghiệm thu Staging. Không thay đổi Production.

### [2026-12-28 11:51 +07:00] Chuẩn bị PR tài liệu sau nghiệm thu
- **Changed:** Đồng bộ báo cáo và nhật ký nghiệm thu trên nhánh tài liệu từ `main` tại `f6d9d1a2`.
- **Verified:** Kiểm tra 7 liên kết nội bộ và `git diff --check` đều đạt. Kết quả gửi thư thuộc lượt nghiệm thu lúc 11:47, không chạy lại trong PR này.
- **Remaining:** Chờ review PR tài liệu.
