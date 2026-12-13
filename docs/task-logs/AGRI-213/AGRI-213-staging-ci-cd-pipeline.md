# AGRI-213 — Staging CI/CD Pipeline

- **Owner:** kats205 | **Branch:** `AGRI-213-staging-ci-cd-pipeline` | **Pull request:** [#124](https://github.com/KayPham05/AgriAI/pull/124) (đã đóng) → [#125](https://github.com/KayPham05/AgriAI/pull/125) (đang review)
- **Report:** [README.md](../../reports/AGRI-213/README.md) | **Status:** In Progress
- **Next / Blocker:** Chờ reviewer xác nhận bản sửa trước khi merge và nghiệm thu trên staging. Giữ `STAGING_PUBLISH_ENABLED=false`.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-11 10:07 +07:00] Đồng bộ TESTING.md với repo hiện tại
- **Changed:** `TESTING.md` - cập nhật mô hình DINOv2-Base KD, Postman/Newman (§6.1), Playwright Test/`LIVE-*`, job CI và Testcase workflow, lệnh chạy; thêm dòng lịch sử §14.
- **Verified:** Mọi link tương đối trong TESTING.md tồn tại; `git diff --check` sạch; `node postman/validate_collection.cjs` exit 0; `python -m unittest discover -s .github/scripts -p 'test_*.py'` 43/43. Unrun: backend/frontend/Python suites, Newman (chỉ sửa tài liệu).
- **Remaining:** Review và commit theo yêu cầu.

### [2026-12-11 10:26 +07:00] Lập spec hiện trạng test và plan BC ≥ 90%
- **Changed:** `docs/reports/AGRI-213/test_inventory_spec.md`, `docs/plans/AGRI-213-branch-coverage-90-plan.md`, `docs/reports/AGRI-213/README.md` - spec từ Unit đến E2E và plan bổ sung test theo tầng.
- **Verified:** Số liệu lấy từ artifact CI run `48695512129` và Testcase workflow run `48695512089` (`6a2d0d45`, đều `success`). Codex review chỉ đọc: spec qua 2 vòng, plan qua 5 vòng, không còn finding High/Medium. Unrun: đo coverage local (Docker không chạy), chưa viết hay chạy test mới.
- **Remaining:** Duyệt D1–D5, sau đó bắt đầu Pha 1 theo plan.

### [2026-12-13 20:38 +07:00] Chuẩn bị pipeline CI/CD staging theo phạm vi Jira mới
- **Changed:** Thêm [workflow publish](../../../.github/workflows/staging.yml), [script triển khai](../../../.github/scripts/staging.py) và test local. Cấu hình kho Docker, WIF, IAM và GitHub Environment theo [kế hoạch](../../plans/ci_cd_plan.md).
- **Verified:** Chạy lại 49/49 test trong `.github/scripts`, gồm 6 test staging. [Report](../../reports/AGRI-213/README.md) ghi nhận đối chiếu GitHub, Google Cloud và ảnh SSH trước đó, gồm lỗi scope khi liệt kê image. Chưa chạy pipeline thật.
- **Remaining:** Sau review và merge, thử publish qua OIDC và pull trên VM. Xác minh backup, khôi phục DB cô lập, kiểm tra dịch vụ và rollback trước khi bật lịch.

### [2026-12-13 20:55 +07:00] Gia cố backup, rollback và kiểm tra trước khi publish
- **Changed:** Bổ sung [backup có biên nhận](../../../.github/scripts/backup-postgres.sh), kiểm tra image dự phòng, rollback ngược thứ tự, lưu trạng thái khi lỗi và [hướng dẫn restore](../../plans/ci_cd_plan.md#diễn-tập-khôi-phục-từ-r2-qua-iap). Tách lỗi Sheets khỏi điều kiện phát hành.
- **Verified:** [Report](../../reports/AGRI-213/README.md) ghi nhận unittest Linux 68/68, Windows 67 đạt và 1 bỏ qua POSIX, actionlint và ShellCheck đạt. PostgreSQL 16 cô lập khôi phục được dữ liệu mẫu, age và R2 giả lập.
- **Remaining:** Chưa chạy GitHub Actions, OIDC, registry, R2, IAP hoặc deploy và rollback trên VM trong đợt này. Cần nghiệm thu riêng trước khi bật cron.

### [2026-12-13 21:11 +07:00] Khôi phục hướng dẫn triển khai và sơ đồ vận hành
- **Changed:** Khôi phục [hướng dẫn Tomari](../../notes/tomari_deployment_guide.md), bổ sung chi tiết [Docker](../../notes/docker_pipeline.md), [VM](../../vps_deployment.md), [luồng chẩn đoán](../../tech_stack.md) và [CI/CD](../../plans/ci_cd_plan.md). Tách lịch sử CI khỏi quy trình staging hiện tại.
- **Verified:** Render thành công 19 sơ đồ Mermaid, kiểm tra cú pháp 14 khối Bash. Compose với biến giả có 5 service, không publish cổng và tắt Swagger.
- **Remaining:** Chưa chạy các lệnh trên VM hay phát hành image trong lần cập nhật tài liệu này. CD vẫn tắt.

### [2026-12-13 21:14 +07:00] Sửa rollback thủ công và dọn dẹp sau review
- **Changed:** [Controller](../../../.github/scripts/staging.py) ưu tiên image đã có khi rollback, dừng khi nhận SIGTERM và giữ biên nhận backup trong một bản ghi hủy. Thêm EXIT trap cho [restore](../../plans/ci_cd_plan.md#diễn-tập-khôi-phục-từ-r2-qua-iap) và [publish](../../../.github/workflows/staging.yml).
- **Verified:** [Bốn test hồi quy](../../../.github/scripts/test_staging.py) tái hiện lỗi trước sửa và đạt sau sửa. Windows đạt 71 test, bỏ qua một test POSIX. Actionlint, kiểm tra cú pháp Bash, bốn trường hợp EXIT giả lập và `git diff --check` đạt.
- **Remaining:** Chạy lại bộ test trên Linux để bao gồm `test_command_timeout`. Chưa thử registry, SSH, backup hoặc rollback thật.

### [2026-12-13 21:20 +07:00] Kiểm tra Linux và rà soát trước commit
- **Changed:** Cập nhật [report](../../reports/AGRI-213/README.md) với kết quả từ working tree trên nền `2aa17884`. Không sửa mã triển khai.
- **Verified:** Chạy `python -m unittest discover -s .github/scripts -p 'test_*.py' -v` trong container Linux x86_64 không có mạng, Python 3.12.16. Đạt 72/72 trong 0,416 giây, gồm `test_command_timeout`, không bỏ qua test nào. Actionlint và `git diff --check` đạt.
- **Remaining:** Phân tách tài liệu kiểm thử cũ khi chọn file commit và kiểm tra liên kết tương ứng. Chưa nghiệm thu publish, pull, backup và rollback trên staging.

### [2026-12-13 21:25 +07:00] Đồng bộ tên tài liệu với nhánh AGRI-213-staging-ci-cd-pipeline
- **Changed:** Đổi tên nhật ký, [kế hoạch coverage](../../plans/AGRI-213-staging-ci-cd-pipeline-coverage-90-plan.md) và [kiểm kê kiểm thử](../../reports/AGRI-213/AGRI-213-staging-ci-cd-pipeline-test-inventory.md). Giữ nguyên tên file tại thời điểm ghi các mục lịch sử.
- **Verified:** Kiểm tra liên kết từ mục lục, báo cáo và kế hoạch đến các đường dẫn mới.
- **Remaining:** Chưa commit hoặc push. Trạng thái triển khai staging không thay đổi.

### [2026-12-13 21:27 +07:00] Chuẩn bị phát hành nhánh AGRI-213
- **Changed:** Tách mã CI/CD (`9d863e1`) và tài liệu kiểm thử (`aa76d58`). Tài liệu vận hành trỏ đến [nhật ký bảo mật](../../notes/tomari_staging_deployment.md#15-kiểm-tra-bảo-mật-backend). Giữ bản bàn giao nội bộ trên máy theo quy tắc repo.
- **Verified:** Kiểm tra diff và quét Gitleaks cho hai commit trên. Kết quả 72/72 trên Linux thuộc lần chạy lúc 21:20.
- **Remaining:** Review và merge trước khi nghiệm thu publish, pull, backup và rollback trên staging.

### [2026-12-13 21:55 +07:00] Xử lý review PR #125 trên nền b3b6bf38
- **Changed:** Thêm [rollback --repair](../../plans/ci_cd_plan.md#cập-nhật-và-rollback), tách kiểm tra migration, hỗ trợ cache còn 3 GiB và cập nhật một chiều khi backend đã dừng. Đồng bộ trạng thái lỗi, xử lý ngắt tiến trình, đọc cấu hình PostgreSQL trong container, nâng checkout v7.0.1 và sửa sơ đồ cùng hướng dẫn cài đặt.
- **Verified:** Tái hiện hai P2 của reviewer trước khi sửa. [Bộ test](../../../.github/scripts/test_staging.py) cùng các test khác trong `.github/scripts` đạt 91/91 trên Linux, Windows đạt 90 và bỏ qua timeout POSIX. Bash syntax, actionlint, ba sơ đồ Mermaid, LF của các script đã sửa và `git diff --check` đạt. Đọc GitHub xác nhận biến publish là `false`.
- **Remaining:** Chưa commit, push, chạy CI cho bản sửa, publish hoặc deploy. Bổ sung bối cảnh `aa76d58` vào PR Summary và yêu cầu KayPham05 review lại sau khi cập nhật nhánh. Chưa nghiệm thu VM, registry hay R2 thật.
