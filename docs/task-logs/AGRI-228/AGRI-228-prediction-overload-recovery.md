# AGRI-228 · Prediction overload recovery

- **Owner** chưa phân công trên Jira · **Tác giả PR** `@kats205` · **Branch** `AGRI-228-prediction-overload-recovery` · **Pull request** [#142](https://github.com/KayPham05/AgriAI/pull/142)
- **Report** [README.md](../../reports/AGRI-228/README.md) · **Status** Ready for review
- **Next / Blocker** CI C.1 đã đạt. Chờ review AI và backend. Cấu hình timeout cần duyệt riêng. Bộ fixture DINOv2 đầy đủ vẫn thiếu.

## Log

### [2026-12-16 12:38 +07:00] Mốc A · Kiểm soát quá tải và hủy request
- **Changed:** Viết regression test trước, giới hạn chờ tại FastAPI, bảo vệ khóa và file tạm khi hủy, thêm số đo riêng và test backend cho 503. Không đổi timeout HTTP.
- **Verified:** 4 test ban đầu tái hiện lỗi. Sau sửa, AI 110/110, backend unit 396/396, contract 3/3, controller 37/37. [Bằng chứng HTTP local với checkpoint thật](../../reports/AGRI-228/README.md).
- **Remaining:** Thiếu fixture cho bộ checkpoint đầy đủ. Chưa xác minh qua Next.js hay đo lại AGRI-221. Chưa commit, push hoặc deploy.

### [2026-12-16 13:12 +07:00] Mốc B.1 · Hủy trước khi có thread và bảo toàn cancellation khi model lỗi
- **Changed:** Thêm 4 test trước sửa. Cập nhật `ai/service/app.py` để kiểm tra hạn chờ và disconnect khi có thread, giữ khóa tới khi model hoàn tất và ưu tiên cancellation. Chỉ thử HttpClient 25s trong Docker local.
- **Verified:** 4/4 test mới tái hiện lỗi trước sửa. Sau sửa đạt 114/114 AI gồm 9/9 overload. [Report và log](../../reports/AGRI-228/README.md) ghi nhận guest qua proxy trả 503 sau 25,019s khi cố ý làm chậm, lượt kế tiếp 200. Đã dọn stack local.
- **Remaining:** Chờ duyệt mốc C và quyết định timeout Staging. Chưa chạy lại suite .NET, bộ 60 fixture riêng, luồng đăng nhập hay Staging trong B.1. Chưa commit, push, deploy.

### [2026-12-16 13:14 +07:00] Mốc C · Kiểm tra trước khi mở PR vào main
- **Changed:** Chuẩn bị một commit gồm FastAPI, regression test AI và backend, plan, report và task log AGRI-228. Giữ timeout HTTP hiện có.
- **Verified:** Đối chiếu base main `905539ee`, diff và [bằng chứng B.1](../../reports/AGRI-228/README.md). Không chạy lại test tải trong bước này.
- **Remaining:** Theo dõi CI trên PR và chờ review chuyên môn. Chưa merge, deploy hoặc đo lại AGRI-221.

### [2026-12-16 13:33 +07:00] Mốc C.1 · Kiểm tra yêu cầu hủy ngay khi cấp quyền inference
- **Changed:** Thêm regression test trước khi sửa `predict_locked` trong `ai/service/app.py`. Giữ giới hạn chờ, khóa và timeout HTTP hiện có.
- **Verified:** Test mới thất bại trên `64067115` và đạt sau sửa. [Report C.1](../../reports/AGRI-228/README.md) ghi 115/115 test AI gồm 10/10 overload, 150 lượt kiểm tra thứ tự callback, B02/B03 và TCP local với DINOv2 thật.
- **Remaining:** Chờ CI trên HEAD mới và review chuyên môn. C.1 không chạy lại .NET, proxy 25s, bộ 60 fixture riêng hoặc AGRI-221. Chưa merge hay triển khai.

### [2026-12-16 13:48 +07:00] Đồng bộ PR #142 và bằng chứng C.1
- **Changed:** Bổ sung regression test C01, số liệu C.1, link CI và checklist trên PR. Chuyển link artifact ngoài Git thành đường dẫn local trong report.
- **Verified:** PR mở, đã thoát Draft. Jira chưa có assignee. [Report](../../reports/AGRI-228/README.md) phân biệt CI đã đạt ở `b8890b63` với các run của `9e09dd12`. C.1 đạt 10/10 overload trong 115/115 test AI local.
- **Remaining:** Chờ review chuyên môn. Chưa thay đổi timeout Staging hoặc đo lại AGRI-221.
