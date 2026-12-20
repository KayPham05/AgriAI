# AGRI-229 · Docker image cleanup

Owner: Bảo Khanh Nguyễn Phạm · Branch: AGRI-229-deployment-evidence
Report: [AGRI-229](../../reports/AGRI-229/README.md) · Status: In Progress
Pull request: [#153 báo cáo](https://github.com/KayPham05/AgriAI/pull/153) · [#152 controller đã merge](https://github.com/KayPham05/AgriAI/pull/152)
Next / Blocker: Chờ lần phát hành Production đổi SHA để nghiệm thu xóa tag và kiểm tra cron kế tiếp. Merge #153 chưa đủ để chuyển Done.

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

### [2026-12-18 20:06 +07:00] Tách phạm vi PR thay thế

- Changed: Tạo nhánh từ `244493d8`, bỏ hai commit xóa tài liệu và thêm HTML reporter khỏi phạm vi PR. Thống nhất `restart: always` theo mẫu Compose.
- Verified: 145/145 test script local đạt. Giữ đủ 173 tài liệu, 43 liên kết Markdown đã kiểm tra đều có đích. [Kết quả CI cũ](../../reports/AGRI-229/README.md) chỉ áp dụng cho #151.
- Remaining: Chờ review độc lập và nghiệm thu Staging. Chưa thao tác VM.

### [2026-12-18 20:07 +07:00] Mở PR #152

- Changed: Đóng #151 và mở [PR #152](https://github.com/KayPham05/AgriAI/pull/152) bằng kats205, mời KayPham05 review.
- Verified: Diff với main gồm 8 file, không xóa file. Controller và test giống bản đã kiểm tra local.
- Remaining: Chưa xác minh CI của PR mới. Chưa merge hay triển khai VM.

### [2026-12-18 20:09 +07:00] Giữ hai thay đổi đi kèm trong PR #152

- Changed: Theo xác nhận của chủ dự án, PR gồm cả `f945e731` xóa 173 tài liệu cũ và `d70c5170` bổ sung báo cáo HTML backend/frontend.
- Verified: Sau khi gộp, 145/145 test script local đạt. So với `4e89dfc6`, chỉ bốn file tài liệu có thay đổi.
- Remaining: Các liên kết đến tài liệu đã xóa vẫn giữ nguyên. Chưa chạy lại test backend/frontend, chưa merge vào main hay thao tác VM.

### [2026-12-18 20:11 +07:00] Kiểm tra hướng dẫn Staging và bằng chứng CI của PR #152

- Changed: Cập nhật [báo cáo](../../reports/AGRI-229/README.md) theo từng SHA của [PR #152](https://github.com/KayPham05/AgriAI/pull/152).
- Verified: Hai đoạn hướng dẫn và năm service trong [mẫu Compose](../../notes/tomari_deployment_guide.md) cùng dùng `restart: always`. Job `python-tests` đạt trên `ef2b0fe2` trong run 50301547478 bị hủy.
- Remaining: Job `python-tests` của run 50302015822 trên `8cf2b018` đang chạy khi kiểm tra. Chưa xác minh cấu hình trực tiếp trên VM.

### [2026-12-18 20:40 +07:00] Nghiệm thu cleanup tự động trên tomari-staging-vm

- Changed: Sao lưu controller, cài bản `7331e826`, kiểm tra active/previous và mọi container dưới lock trước khi gỡ 9 tag cũ nhất. Cron tự deploy và dọn 18 tag.
- Verified: [Kết quả Staging](../../reports/AGRI-229/README.md) xác nhận đủ 6 ref, 2 endpoint nội bộ HTTP 200, dung lượng trống 4,61 → 22,71 GiB. Cron 20:40 không dọn lặp. Năm service dùng restart policy always.
- Remaining: Domain chưa đăng nhập trả 302 tới Cloudflare Access. Chưa thao tác Production.

### [2026-12-18 21:31 +07:00] Cài controller trên tomari-prod-vm

- Changed: Sao lưu controller và cài nguyên tử bản `7331e826` dưới lock. Giữ ứng dụng ở `v1.1.0`.
- Verified: [Bằng chứng Production](../../reports/AGRI-229/README.md) xác nhận checksum khớp Staging, cron 21:31 không deploy lại, giữ 12 tag và 5 container, không pause. Hai endpoint qua domain và nội bộ đều HTTP 200.
- Remaining: Chưa kiểm chứng xóa thực tế trên Production. Chờ đợt phát hành đổi SHA, không tạo release thử.

### [2026-12-19 11:39 +07:00] Làm rõ điều kiện nghiệm thu Production

- Changed: Bổ sung [ba mốc nghiệm thu](../../reports/AGRI-229/README.md) trước và sau phát hành, rồi ở lượt cron kế tiếp.
- Verified: Đối chiếu controller với bằng chứng ngày 18/12. Cron giữ nguyên SHA và trường hợp chỉ ghi marker đều bỏ qua cleanup.
- Remaining: Chờ phát hành thật đổi SHA, xác nhận tag đã xóa, đủ image rollback, health, marker, lock, pause và không dọn lặp. Giữ In Progress.
