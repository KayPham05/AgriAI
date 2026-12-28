# AGRI-234 · SMTP Resend cho Staging

**Done** · [Jira](https://phamtan.atlassian.net/browse/AGRI-234) · [Nhật ký](../../task-logs/AGRI-234/AGRI-234-staging-resend-smtp.md)

Staging dùng Resend Free qua STARTTLS cổng 587 với khóa chỉ gửi cho `stg-mail.tomari.id.vn`. [PR #161](https://github.com/KayPham05/AgriAI/pull/161) đã triển khai tại `f6d9d1a22c3607784244a0605bf19321e16b375e`. [Backend](../../../backend/src/AgriVision.Infrastructure/Authentication/SmtpAccountEmailSender.cs) dùng địa chỉ gửi khi thiếu tên đăng nhập riêng.

| Kiểm tra ngày 27/12/2026 | Kết quả |
|---|---|
| [Unit test SMTP](../../../backend/tests/AgriVision.UnitTests/Services/SmtpAccountEmailSenderTests.cs) và toàn bộ unit test | 6/6 SMTP, 403/403 tổng cộng |
| Integration trên Docker, trừ RealCheckpoint và RealR2 | 121/121 đạt |
| Mailpit v1.21 trên localhost | Hai cấu hình gửi thành công với cùng địa chỉ From |
| VM Staging | STARTTLS tới smtp.resend.com:587 đạt, chứng chỉ hợp lệ |
| Resend Free, Tokyo | [Usage](https://resend.com/settings/usage) trước khi chuyển ghi 0/100 thư ngày, 0/3.000 thư tháng, 10 yêu cầu/giây |
| DNS của `stg-mail.tomari.id.vn` | [Resend](https://resend.com/domains/a551bd4d-72b0-48a5-b83e-ff42976efa8a) xác nhận Verified lúc 21:42 +07:00 cho tên miền và 3/3 bản ghi (TXT DKIM, hai CNAME). Chỉ bật gửi. |

## Nghiệm thu ngày 28/12/2026

| Lượt | Kết quả trên Gmail QA |
|---|---|
| Trước khi chuyển | OTP Gmail vào Inbox, bật 2FA thành công |
| Resend lần đầu | Mã khôi phục và OTP đăng nhập vào Inbox, dùng được trong 60 giây. SPF và DKIM đạt, Gmail không báo kết quả DMARC. Khóa bị xóa trong lúc thử, thông báo đăng nhập lỗi SMTP 535 khi kiểm tra lại. |
| Khôi phục Gmail | Hai mã dùng được trong 60 giây, cả ba thư vào Inbox, SPF/DKIM/DMARC đạt. Hai API health trả 200. |
| Resend với khóa có sẵn, 11:47 +07:00 | 3/3 tự vào Inbox. Mã khôi phục lúc 11:47:07, reset 204 lúc 11:47:20. OTP lúc 11:47:24, xác minh 200 lúc 11:47:37. Thông báo đăng nhập lúc 11:47:36. SPF và DKIM đạt cả ba, Gmail không báo DMARC. |

Giờ nhận theo Gmail, giờ xác minh theo phản hồi API. [Resend](https://resend.com/emails) ghi Delivered cho cả ba và thư xác nhận đổi mật khẩu. Không đổi Production.

## Chuyển và hoàn tác trên Staging

1. Kiểm tra [hạn mức còn lại](https://resend.com/docs/knowledge-base/account-quotas-and-limits) và trạng thái Verified. Sau khi image mới lên Staging, thử OTP với cấu hình Gmail cũ trước. Tạo khóa chỉ gửi cho `stg-mail.tomari.id.vn`, dùng `no-reply@stg-mail.tomari.id.vn` làm địa chỉ gửi.
2. Giữ khóa triển khai của [controller](../../../.github/scripts/staging.py), lưu cấu hình cũ an toàn và ghi lại digest. Chỉ thêm `Smtp__Username: resend` vào `services.backend.environment` trong `docker-compose.prod.yml` riêng trên VM Staging. Cập nhật `MAIL_HOSTNAME=smtp.resend.com`, `MAIL_SENDER` và `MAIL_PASSWORD` trong `.env` quyền 600. Giữ STARTTLS cổng 587.
3. Tạo lại riêng backend với project `agrivision`, Compose gốc, override của VM, override bảo mật và `active.json` theo thứ tự controller. Xác minh digest không đổi và hai API health trả 200 trước khi nhả khóa.
4. Chỉ Done khi OTP 2FA, thư khôi phục và thông báo đăng nhập tự vào Inbox QA. Dùng cả hai mã trong 60 giây kể từ khi cấp. Ghi thời gian và SPF/DKIM/DMARC, không ghi mã hay khóa. Nếu vào Spam, giữ task mở và kiểm thử lại sau khi xử lý.
5. Nếu gửi thư hoặc health lỗi, khôi phục cấu hình cũ dưới cùng khóa, bỏ username riêng, tạo lại backend và thử health cùng OTP. Khôi phục cấu hình trước khi quay về image chưa hỗ trợ username.
