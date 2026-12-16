# AGRI-226 · Phát hành Production theo tag

- **Owner:** `@kats205` | **Branch:** `AGRI-226-prod-release-tag` | **Pull request:** [#140](https://github.com/KayPham05/AgriAI/pull/140)
- **Report:** [README.md](../../reports/AGRI-226/README.md) | **Status:** In Progress
- **Next / Blocker:** Kiểm tra CI và review PR #140. Chờ duyệt riêng trước khi vận hành.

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
