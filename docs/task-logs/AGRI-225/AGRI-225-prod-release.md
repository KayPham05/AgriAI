# AGRI-225 · Phát hành Production

- **Owner:** Chưa xác nhận | **Branch:** `AGRI-225-prod-release` | **Pull request:** pending
- **Report:** [README.md](../../reports/AGRI-225/README.md) | **Status:** In Progress
- **Next / Blocker:** Sau khi push, thực hiện 1.2 và dừng trước khi bật tunnel.

## Log

### [2026-12-15 20:36 +07:00] Ghi nhận giai đoạn 0 và kiểm tra registry
- **Changed:** Thêm promote theo SHA, tách state và CORS theo host, chặn update trên Prod, cập nhật cleanup và test. Bổ sung kiểm tra cả hai commit ở 1.4.
- **Verified:** Lượt trước đạt 114/114 trên Docker Linux, 111 đạt và 3 skip trên Windows. Kiểm tra mới thấy đủ 6 tag image, VM TERMINATED. Xem [báo cáo](../../reports/AGRI-225/README.md).
- **Remaining:** OAuth, Cloudflare, cài script theo commit PR, phát hành và diễn tập rollback. Chưa chạy trên VM.

### [2026-12-15 20:40 +07:00] Hoàn tất pre-flight 1.1
- **Changed:** Đặt route domain gốc tới frontend, thêm rule bypass API cho Prod, thêm origin Google OAuth và cập nhật hướng dẫn.
- **Verified:** Đọc lại ingress, cache và rule redirect 301 qua Cloudflare API. Google báo lưu thành công. Người vận hành xác nhận Staging `cd4d5d33`.
- **Remaining:** Chưa kiểm tra HTTP hoặc đăng nhập qua domain. Chưa commit theo yêu cầu, bước 1.4 cần checksum từ commit PR.

### [2026-12-15 20:44 +07:00] Chốt script phát hành và checksum
- **Changed:** Commit `b11bbad568d11542713aae940fc93269781e7d8c` gồm ba file script. Ghi SHA-256 hai Git blob trong [báo cáo](../../reports/AGRI-225/README.md) để đối chiếu ở 1.4.
- **Verified:** Docker Linux chạy riêng `python -B -m unittest discover -s /repo/.github/scripts -p test_staging.py` đạt 56/56, toàn suite đạt 114/114. py_compile, bash -n, git diff --check và Gitleaks đạt.
- **Remaining:** Push hai commit, bật VM và Policy #4, xác minh cloudflared chưa chạy. Dừng sau 1.2, chưa mở PR.
