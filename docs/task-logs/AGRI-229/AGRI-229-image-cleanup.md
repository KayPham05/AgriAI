# AGRI-229 · Docker image cleanup

Owner: Bảo Khanh Nguyễn Phạm · Branch: AGRI-229-docker-image-cleanup
Report: [AGRI-229](../../reports/AGRI-229/README.md) · Status: Ready for PR
Pull request: [Tra cứu theo nhánh](https://github.com/KayPham05/AgriAI/pulls?q=is%3Apr+head%3AAGRI-229-docker-image-cleanup) → main
Next / Blocker: Hai P2 đã qua test local. Chờ CI và nghiệm thu Staging. Giữ Production tắt đến khi Staging ổn định và được duyệt.

### [2026-12-18 12:29 +07:00] Lập kế hoạch dọn tag sau deploy

- Changed: Thêm [kế hoạch](../../plans/AGRI-229-docker-image-cleanup-plan.md) và báo cáo chung cho hai VM.
- Verified: Đối chiếu [Jira](https://phamtan.atlassian.net/jira/browse/AGRI-229) với controller, test, CI và runbook tại b9eab8df. Phản biện 2 vòng với agy trên thuật toán đã lược thông tin hạ tầng.
- Remaining: Chưa triển khai, chạy test, CI hay thao tác VM. Nghiệm thu Staging trước Production.

### [2026-12-18 19:02 +07:00] Triển khai và kiểm thử local

- Changed: Thêm cleanup trong lock sau update, promote và deploy-tag. Cập nhật [luồng CD](../../plans/ci_cd_plan.md) và [hướng dẫn ổ đĩa](../../vps_deployment.md).
- Verified: Python 3.12 offline, unittest discover trong `.github/scripts` đạt 82/82 với `test_staging.py` và 142/142 với `test_*.py`. Kiểm tra [định dạng Docker local](../../reports/AGRI-229/README.md) chỉ đọc.
- Remaining: Chưa chạy CI, xóa tag thật hoặc thao tác VM. Production do người vận hành chủ động tắt.

### [2026-12-18 19:16 +07:00] Bảo vệ rollback khi trạng thái hoặc image không khớp

- Changed: So SHA hai file với lần triển khai vừa hoàn tất, kiểm tra ID từng tag bằng một lệnh inspect theo lô. Bổ sung 3 regression test.
- Verified: Cả 5 tình huống thất bại trước sửa và đạt sau sửa. Python 3.12 local đạt 85/85 test controller và 145/145 test script. [Đối chiếu Docker chỉ đọc](../../reports/AGRI-229/README.md) đạt 6/6 tag mẫu.
- Remaining: Chưa chạy CI hay kiểm chứng xóa thật. Chưa thao tác VM.

### [2026-12-18 19:22 +07:00] Chuẩn bị PR vào main

- Changed: Tách tài liệu lịch Staging thành commit riêng. Đưa controller, regression test và hướng dẫn vận hành vào cùng PR.
- Verified: Kiểm tra diff và phạm vi nhánh. Kết quả test local nằm ở mục 19:16.
- Remaining: Chờ review. Không theo dõi CI trong lượt này. Chưa nghiệm thu trên VM.
