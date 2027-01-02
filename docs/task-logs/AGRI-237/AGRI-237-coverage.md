# AGRI-237 - Cập nhật số liệu độ phủ nhánh

- **Owner:** Chưa xác nhận | **Branch:** `AGRI-237-coverage` | **Pull request:** Chưa tạo
- **Report:** [README.md](../../reports/AGRI-237/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Chờ review trên main. Expo báo 10 gói khác phiên bản khuyến nghị.

## Log

### [2027-01-02 19:09 +07:00] Bổ sung test xác thực và nâng ngưỡng CI
- **Changed:** Thêm test đăng nhập Google và thiết lập mật khẩu. Áp dụng ngưỡng 90% cho Web, Mobile, Backend và 65% cho Python. Cập nhật tài liệu kiểm thử.
- **Verified:** Vitest 790/790, Jest 597/597, lint và typecheck đạt. Ba test script coverage đạt. Đã kiểm tra lại ngưỡng trên báo cáo Backend và AI của cùng mã nguồn. Xem [số liệu](../../reports/AGRI-237/README.md).
- **Remaining:** Chưa chạy GitHub Actions, build ứng dụng, E2E, RealCheckpoint hoặc RealR2 cho thay đổi này. Không nâng phiên bản phụ thuộc.

### [2027-01-02 19:15 +07:00] Chuẩn bị PR vào main
- **Changed:** Gom test, ngưỡng CI và tài liệu vào nhánh `AGRI-237-coverage`.
- **Verified:** Đã kiểm tra phạm vi thay đổi và xác nhận nhánh xuất phát từ `main` tại `faa52168`. Số liệu ở trên thuộc lần đo cục bộ trước đó.
- **Remaining:** Chờ review. Không theo dõi CI trong lượt tạo PR.
