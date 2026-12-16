# AGRI-226 · Phát hành Production theo tag

- **Owner:** `@kats205` | **Branch:** `AGRI-226-prod-release-tag` | **Pull request:** [#140](https://github.com/KayPham05/AgriAI/pull/140)
- **Report:** [README.md](../../reports/AGRI-226/README.md) | **Status:** In Progress
- **Next / Blocker:** Chờ review PR #140, chốt SHA controller và duyệt bước 2.1. Xác nhận bypass đã lưu trước khi bật cron.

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
