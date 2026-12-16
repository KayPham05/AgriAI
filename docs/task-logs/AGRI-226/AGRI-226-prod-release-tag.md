# AGRI-226 · Phát hành Production theo tag

- **Owner:** `@kats205` | **Branch:** `AGRI-226-prod-release-tag` | **Pull request:** [#140](https://github.com/KayPham05/AgriAI/pull/140)
- **Report:** [README.md](../../reports/AGRI-226/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Đạt 4/4 AC. Kiểm tra `ci-gate`, `testcase-gate`, `bug-fix-pr` và approval trên HEAD cuối trước khi merge.

## Log

### [2026-12-16 17:48 +07:00] Kiểm tra tag, trạng thái đang chạy và phục hồi
- **Changed:** Fast-forward đến `7785c0fd`, giữ phạm vi Production trong [plan](../../plans/AGRI-226-prod-release-tag-plan.md). Siết định dạng tag, xác minh image và health cùng SHA, ghi tag trước khi gỡ pause.
- **Verified:** Tái hiện 5 ca lỗi. Sau sửa, Linux đạt 70/70 controller và 130/130 toàn bộ unittest script, 0 skip. `py_compile` và `git diff --check` đạt. Xem [báo cáo](../../reports/AGRI-226/README.md).
- **Remaining:** Chưa commit hoặc push thay đổi, chưa chạy CI cho bản sửa hay kiểm tra thực tế ruleset, VM, cron, cảnh báo, phát hành và rollback.

### [2026-12-16 17:55 +07:00] Review trước khi cập nhật PR #140
- **Changed:** Chặn promote trên Prod khi thiếu SHA đang chạy, bổ sung test và hướng dẫn khôi phục trạng thái.
- **Verified:** Tái hiện hai trường hợp trước khi sửa. Linux đạt 71/71 controller và 131/131 toàn bộ unittest script, 0 skip. `py_compile` và test commitlint đạt. Xem [báo cáo](../../reports/AGRI-226/README.md).
- **Remaining:** Theo dõi CI sau push. Chưa thay đổi Jira, VM, cron hoặc tạo tag và phát hành.

### [2026-12-16 17:58 +07:00] Ghi quy tắc nâng phiên bản web và mobile
- **Changed:** Bổ sung [§1.5](../../../.agents/rules/project_rules.md#15-web-and-mobile-releases) về SemVer, tag và số build trên từng nền tảng.
- **Verified:** Đối chiếu định dạng tag với controller và phiên bản Expo trong `reactNative/app.json`. `git diff --check` đạt cho thay đổi quy tắc.
- **Remaining:** Kiểm tra CI trên commit tài liệu mới. Chưa phát hành phiên bản nào.

### [2026-12-16 18:10 +07:00] Hướng dẫn cấu hình tag ruleset
- **Changed:** Cập nhật [plan](../../plans/AGRI-226-prod-release-tag-plan.md) với các bước cấu hình cho KayPham05 và tách nghiệm thu chỉ đọc khỏi phép thử tạo tag.
- **Verified:** Hai lệnh GET chạy thành công. Danh sách tag ruleset trống, kiểm tra cú pháp đọc chi tiết bằng branch ruleset `main_protection`. Xem [report](../../reports/AGRI-226/README.md).
- **Remaining:** Chờ URL và ảnh cấu hình đã lưu để đối chiếu. Chỉ thử quyền tạo tag sau khi được duyệt riêng.

### [2026-12-16 18:20 +07:00] Nghiệm thu chặn tạo tag và chuẩn bị checklist Production
- **Changed:** Ghi [bằng chứng giai đoạn 1](../../reports/AGRI-226/README.md#ruleset-29687574) và bổ sung [checklist 2.0–2.4](../../plans/AGRI-226-prod-release-tag-plan.md#giai-đoạn-2--checklist-production).
- **Verified:** API xác nhận ruleset active. Lúc 18:19:15, GitHub chặn lần thử tạo tag của `kats205` với `GH013`. Git và API xác nhận remote không có tag thử.
- **Remaining:** API ẩn bypass đã lưu. Chưa thử sửa hoặc xóa tag. Chưa thực hiện bước nào trên Production.

### [2026-12-16 18:30 +07:00] Ghi nhận kiểm tra Production chỉ đọc
- **Changed:** Cập nhật [plan](../../plans/AGRI-226-prod-release-tag-plan.md#giai-đoạn-2--checklist-production) và [report 2.0](../../reports/AGRI-226/README.md#production-20) theo kết quả lúc 18:23–18:26 (+07).
- **Verified:** Active `cd4d5d33`, previous `71979aa5`, 6/6 digest khớp, hai health 200 và có object backup. Ba workflow của ứng viên `39b76efb` đạt, xem run và SHA đầy đủ trong report.
- **Remaining:** Chờ duyệt controller. Chưa cài script, đổi cron, tạo tag hay deploy. Chưa tính lại checksum backup hoặc thử restore.

### [2026-12-16 20:56 +07:00] Nghiệm thu controller và cảnh báo Production
- **Changed:** Ghi nhận controller `3332ca14` và policy `tomari-release` trong [report](../../reports/AGRI-226/README.md#production-21-và-22). Chuẩn bị [checklist 2.3](../../plans/AGRI-226-prod-release-tag-plan.md#23-bật-cron).
- **Verified:** Checksum và kiểm tra script đạt, ứng dụng không đổi. Lần thử đầu chỉ thấy log, lần hai có một incident và một email khớp. Incident đã đóng. Ruleset active, 0 tag `v*`, GET bằng `kats205` không trả `bypass_actors`.
- **Remaining:** Cần bằng chứng danh sách bypass sau khi lưu và duyệt bật lịch. Chưa bật cron phát hành, tạo tag hay deploy.

### [2026-12-16 22:22 +07:00] Nghiệm thu cron và Tomari Web v1.0.0
- **Changed:** Ghi nhận xác minh bypass, bật lịch và hai lượt cron trong [plan](../../plans/AGRI-226-prod-release-tag-plan.md#23-bật-cron) và [report](../../reports/AGRI-226/README.md#production-23-và-24). Cập nhật [quy trình phát hành và phục hồi](../../plans/ci_cd_plan.md#production), [lịch và cảnh báo Production](../../vps_deployment.md#lịch-production).
- **Verified:** Lượt 21:51 chưa có tag. KayPham05 phát hành `v1.0.0` tại `cd4d5d33`. Lượt 22:06 ghi marker, lượt 22:11 giữ nguyên timestamp và checksum. Không đổi active, previous, history, container hoặc danh sách backup R2. Hai API health trả 200, không có pause.
- **Remaining:** Chưa thử phát hành SHA mới và rollback bằng controller `3332ca14`. Chưa quan sát lần xoay log thực tế. Chờ duyệt các bước tiếp theo.

### [2026-12-16 22:25 +07:00] Rà soát tài liệu trước khi cập nhật PR #140
- **Changed:** Làm rõ [trường hợp tạo tag vá](../../plans/ci_cd_plan.md#xử-lý-sự-cố-phát-hành) khi bản lỗi chưa ghi marker. Giữ pause trong lúc duyệt và xác minh tag vá.
- **Verified:** Đối chiếu hướng dẫn với controller tại `3332ca14`. Chạy lại `python -B -m unittest discover -s .github/scripts -p test_staging.py` trên Windows ngoài sandbox sau khi Git Bash bị chặn. 69 test đạt, 2 test POSIX bỏ qua. Commitlint đạt.
- **Remaining:** Giới hạn nghiệm thu 2.4 giữ nguyên. Chưa triển khai SHA mới hoặc diễn tập rollback bằng controller mới.

### [2026-12-16 22:30 +07:00] Đối chiếu phạm vi nghiệm thu với Jira
- **Changed:** Chỉnh kết luận trong [plan](../../plans/AGRI-226-prod-release-tag-plan.md#24-nghiệm-thu-cùng-sha-bằng-tag-thật) và [report](../../reports/AGRI-226/README.md#đối-chiếu-ac-và-dod). Đính chính nhận định trước đây về yêu cầu thử SHA mới và rollback thật.
- **Verified:** Đối chiếu bốn AC với kết quả Linux, ruleset, email, hai lượt cron và tài liệu. Jira yêu cầu dùng SHA đang chạy và không rollback Production thật. [AGRI-225 §1.6](../../reports/AGRI-225/README.md) đã diễn tập với controller cũ.
- **Remaining:** Chờ các check bắt buộc và review hợp lệ trên HEAD cuối. Giữ Jira mở đến khi hoàn tất quy trình PR.

### [2026-12-16 22:39 +07:00] Giữ trạng thái kích hoạt và lỗi gốc khi phát hành
- **Changed:** Sửa [controller](../../../.github/scripts/staging.py) và [test hồi quy](../../../.github/scripts/test_staging.py) cho lỗi lưu marker và lỗi gửi cảnh báo.
- **Verified:** Trước khi sửa, `paused` còn `pending` và lỗi thiếu `logger` che lỗi tag ngoài main. Sau sửa, cả hai ca đạt. Windows chạy 132 test Python, 129 đạt, bỏ qua 2 ca flock và 1 ca process group. Test Node đạt 1/1.
- **Remaining:** Xác minh CI và review trên HEAD mới. VM vẫn dùng controller `3332ca14`.
