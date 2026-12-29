# AGRI-235 · SMTP Resend cho Production

**Done** · [Jira](https://phamtan.atlassian.net/browse/AGRI-235) · [Nhật ký](../../task-logs/AGRI-235/AGRI-235-production-resend-smtp.md)

Production dùng Resend Free qua STARTTLS cổng 587. [Backend](../../../backend/src/AgriVision.Infrastructure/Authentication/SmtpAccountEmailSender.cs) đăng nhập bằng `resend`, gửi từ `no-reply@mail.tomari.id.vn`. Khóa chỉ cho phép gửi từ [tên miền Production đã xác minh](https://resend.com/domains/ab0c524d-1cac-4102-8420-808d7ba9967c), tách biệt với [Staging](../AGRI-234/README.md).

## Nghiệm thu ngày 28/12/2026 (UTC+7)

Trên [v1.2.1](https://github.com/KayPham05/AgriAI/releases/tag/v1.2.1) tại `ea9456a6aca5186a44199cca883792c17187a039`, lượt đầu tự khôi phục Gmail sau 5 phút vì tiến trình SSH không nhận được xác nhận. Sau khi sửa cách đọc phím Enter, lượt chuyển lúc 17:02:29 hoàn thành trong 63 giây. Ba image giữ nguyên digest.

| Thư tự vào Inbox Gmail QA | Giờ nhận | Kết quả API từ lúc yêu cầu mã |
|---|---|---|
| Mã khôi phục | 17:02:51 | Đặt lại mật khẩu 204 sau 18,55 giây |
| OTP đăng nhập | 17:03:09 | Xác minh 2FA 200 sau 17,44 giây |
| Thông báo đăng nhập | 17:03:23 | Đăng xuất sau kiểm thử trả 204 |

SPF và DKIM đạt cả ba thư. Gmail không hiển thị kết quả DMARC. Resend ghi Delivered cho cả ba và thư xác nhận đổi mật khẩu.

## Kiểm tra sau 24 giờ · 29/12/2026, 17:03–17:06 (UTC+7)

| Nguồn | Kết quả |
|---|---|
| [Resend Emails](https://resend.com/emails), lọc theo khóa từ lần chuyển cuối | Production 20/20 và Staging 1/1 Delivered. Chỉ xác minh Inbox cho thư QA ở lượt nghiệm thu. |
| [Usage](https://resend.com/settings/usage) và Billing | Dùng chung 4/100 thư trong ngày, 37/3.000 trong tháng. Dưới ngưỡng dự phòng 80/ngày và 2.400/tháng. Gói Free 0 USD/tháng, chưa có hóa đơn. |
| VM và Cloud Logging của hai môi trường | Backend `279189a7`. Hai API health trả 200, database và AI Healthy. Không tìm thấy lỗi SMTP hoặc cảnh báo gửi thư trong log đã tra cứu từ lúc chuyển. |

## Khôi phục Gmail

1. Giữ khóa [triển khai](../../../.github/scripts/staging.py). Nếu health lỗi, digest lệch, hết quota, gửi lỗi, thư vào Spam, xác thực thất bại hoặc quá 5 phút chưa đạt nghiệm thu, khôi phục cả `.env` và `docker-compose.prod.yml` từ `~/.local/state/tomari-prod/agri235-gmail-20261228-100229` với quyền `600`. Làm bước này trước khi hạ về image chưa hỗ trợ username riêng.
2. Chỉ tạo lại backend, không pull hay build. Dùng project `agrivision` với Compose gốc, override Production, override bảo mật và `active.json` theo thứ tự của controller.
3. Đối chiếu digest, kiểm tra `/api/health` và `/api/health/deps`, xác minh một OTP mới qua Gmail trước khi nhả khóa.
