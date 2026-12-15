# AGRI-223 — Danh mục thuốc, tên bệnh và ảnh bao bì

- **Owner:** phamtan606 | **Branch:** `AGRI-223-catalog-medicine-images` | **Pull request:** [#135](https://github.com/KayPham05/AgriAI/pull/135)
- **Report:** [README.md](../../reports/AGRI-223/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Review trước khi nhập vào `main`. Ba thuốc cần ảnh xác minh.

## Log

### [2026-12-15 10:19 +07:00] Xác minh ảnh R2 và catalog Docker

- **Changed:** Gắn ảnh thật cho bốn mục thuốc qua catalog R2 và migration. Lưu riêng ảnh bao bì Penncozeb 80WP nhãn Việt Nam.
- **Verified:** 5/5 đối tượng R2 khớp SHA-256. Cả hai cổng API và web Docker trả đúng 23/23 ảnh. DB Docker mới nhập 79 mục đã duyệt và có 23/26 mục thuốc gắn ảnh. Backend unit tests 304/304.
- **Remaining:** Tìm ảnh bao bì cho Perolis 170SC, Regalia 12SL và Triforce 500WG.

### [2026-12-15 10:36 +07:00] Gộp thay đổi vào AGRI-223

- **Changed:** Gộp nội dung catalog đã duyệt, chuẩn hóa tên bệnh, ảnh thu nhỏ trong kết quả chẩn đoán và tham chiếu R2. Bổ sung hướng dẫn Docker cho thành viên pull từ `main`.
- **Verified:** Backend unit 304/304, hai bộ test frontend 25/25, TypeScript và kiểm tra whitespace của patch đều đạt.
- **Remaining:** Review và merge vào `main`. Ba mục thuốc vẫn cần ảnh bao bì xác minh.

### [2026-12-15 10:46 +07:00] Đối chiếu hồ sơ và sửa kiểm tra CI của PR #135

- **Changed:** Ghi ngoại lệ đúng hai fingerprint Gitleaks của mã thuốc công khai. Test PostgreSQL kiểm tra 19 ảnh ở mốc cũ và 23 ảnh sau migration bổ sung. Mô tả PR ghi rõ các mục #67–#79 theo hồ sơ DOCX và AGRI-223.
- **Verified:** Gitleaks 8.24.2 quét lại commit bị báo và không còn phát hiện. Test migration PostgreSQL 1/1 đạt. Đối chiếu 13/13 mã băm DOCX, kiểm tra 23/23 ảnh qua API Docker khớp khóa R2.
- **Remaining:** Theo dõi CI của bản push mới. PR vẫn ở trạng thái Draft.

### [2026-12-15 10:47 +07:00] Giữ ngoại lệ đúng hai mã khi SHA thay đổi

- **Changed:** Thêm quy tắc khớp đúng hai dòng mã thuốc trong riêng tệp catalog v2 để áp dụng cả khi squash.
- **Verified:** Gitleaks 8.24.2 quét đúng commit bị báo mà không dùng fingerprint ngoại lệ và không phát hiện cảnh báo.
- **Remaining:** Kiểm tra lần chạy mới trên PR #135.
