# AGRI-225 · Phát hành Production

- **Owner:** `@kats205` | **Branch:** `AGRI-225-prod-release` | **Pull request:** [#139](https://github.com/KayPham05/AgriAI/pull/139)
- **Report:** [README.md](../../reports/AGRI-225/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Chờ CI và reviewer kiểm tra lại PR #139.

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

### [2026-12-15 21:05 +07:00] Ghi nhận phát hành, rollback và cleanup
- **Changed:** Bật VM, Policy #4 và tunnel, cài script từ `b11bbad5`, promote, diễn tập rollback, đặt cron dọn ảnh 20:30 UTC.
- **Verified:** [Bằng chứng](../../reports/AGRI-225/README.md) ghi nhận 3/3 image đúng SHA, rollback và promote lại đạt, 25 migration và số bản ghi catalog không đổi, cleanup exit 0.
- **Remaining:** Xác minh 1.8. Chưa quan sát lần chạy cron tự động.

### [2026-12-15 21:07 +07:00] Xác minh giám sát Production
- **Changed:** Tạo hai Uptime Check HTTPS và hai policy gửi Tomari Prod Ops Email. Phát đúng một log thử qua Policy #6.
- **Verified:** [Báo cáo](../../reports/AGRI-225/README.md) ghi nhận 6/6 điểm đo đạt cho mỗi endpoint, incident thử và 1 email [Prod] trong Gmail.
- **Remaining:** Đối chiếu tài liệu giai đoạn 2. Chưa quan sát cron tự chạy.

### [2026-12-15 21:13 +07:00] Hoàn tất tài liệu và kiểm tra giai đoạn 2
- **Changed:** Cập nhật hướng dẫn CI/CD, deployment, VPS và [bằng chứng phát hành](../../reports/AGRI-225/README.md). Đánh dấu các mục đã xác minh.
- **Verified:** Docker Linux đạt 56/56 test controller và 114/114 toàn suite script. py_compile, bash -n, git diff --check và Gitleaks đạt. Đã kiểm tra lại tunnel, TLS 1.2, health, cache, Swagger và redirect.
- **Remaining:** Chưa mở PR. Chưa quan sát cron tự chạy hoặc nghiệm thu E2E toàn diện.

### [2026-12-15 21:19 +07:00] Rà soát tài liệu lệch trên nhánh
- **Changed:** Sửa swap Production trong `ci_cd_plan.md`, trạng thái `whoami` trong hướng dẫn triển khai, dòng tham chiếu `staging.py` và ghi chú `--no-rollback` trong plan, nguồn thư mục restart Production trong `vps_deployment.md`.
- **Verified:** Đối chiếu tài liệu với `staging.py`, `expire-images-staging.sh` và `check-container-restarts.sh` tại `af2642c3`. `git diff --check` đạt. Không đổi script nên không chạy lại unit test.
- **Remaining:** Commit `af2642c3` chưa push. Chưa mở PR. Chưa quan sát cron tự chạy.

### [2026-12-15 21:33 +07:00] Xác minh trước khi mở draft PR
- **Changed:** Chốt các đính chính tài liệu vận hành AGRI-225 và ghi kết quả kiểm tra.
- **Verified:** Docker Linux chạy toàn bộ unittest trong `.github/scripts` đạt 114/114, không skip. `git diff --check` và Gitleaks đạt.
- **Remaining:** Domain review và kiểm tra CI trên PR. Chưa quan sát lượt cron tự động.

### [2026-12-15 21:52 +07:00] Xử lý review PR #139
- **Changed:** `e7dceaee` ghi cờ promote, lưu prior_pause và từ chối SHA đang active. Bổ sung test rollback Production, cập nhật hướng dẫn và cài controller trên VM.
- **Verified:** [Báo cáo](../../reports/AGRI-225/README.md) ghi nhận Docker Linux 58/58 và 116/116, không skip. VM khớp SHA-256, py_compile đạt, 3/3 image đúng SHA.
- **Remaining:** Chờ CI và review lại. Chưa chạy promote hoặc rollback trên Production với controller mới.
