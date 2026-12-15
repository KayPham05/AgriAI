# AGRI-221 - Staging Performance Test

- **Owner:** `@kats205` | **Branch:** `AGRI-221-staging-performance-test` | **Pull request:** pending
- **Report:** [README.md](../../reports/AGRI-221/README.md) | **Status:** In Progress
- **Next / Blocker:** Đã xong toàn bộ mục chuẩn bị §2; chờ qua cổng giờ `2026-12-16 09:49 +07:00` (AC #8 AGRI-217) để chạy smoke test và bài đo chính trên Staging.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-15 12:27 +07:00] Hoàn tất script k6, cài k6 local và tạo khung report/task log
- **Changed:** `tools/perf/staging_load_test.js`, `docs/reports/AGRI-221/README.md`, `docs/task-logs/AGRI-221/AGRI-221-staging-performance-test.md`, `docs/plans/AGRI-221-staging-performance-test-plan.md` - triển khai script k6 `ramping-vus` (`1→2→3→4→1`), setup/teardown chuẩn WAF và khung báo cáo/nhật ký công việc.
- **Verified:** Cài `GrafanaLabs.k6` v2.4.0 cục bộ; `k6 inspect tools/perf/staging_load_test.js` đạt (khớp 9 stage, `setupTimeout: 2m0s`, `teardownTimeout: 3m0s`, `summaryTrendStats: ["med","p(95)"]`, đủ 19 threshold và nạp ảnh mẫu thành công). Unrun/Blocked: chưa smoke/load test Staging (chờ sau cổng giờ `2026-12-16 09:49 +07:00`) và chưa kiểm tra `AiService__TimeoutSeconds` / `tomari_cleanup` trên `tomari-staging-vm`.
- **Remaining:** Kiểm tra chỉ đọc trên `tomari-staging-vm` (`AiService__TimeoutSeconds`, passfile `tomari_cleanup`, trạng thái 5 container), chuẩn bị 4 tài khoản test và Cloudflare Access Service Auth, chờ qua cổng giờ rồi chạy smoke và bài đo chính.

### [2026-12-15 14:39 +07:00] Hoàn tất toàn bộ bước chuẩn bị trước cổng giờ trên Staging & Cloudflare
- **Changed:** `docs/plans/AGRI-221-staging-performance-test-plan.md`, `docs/reports/AGRI-221/README.md`, `docs/task-logs/AGRI-221/AGRI-221-staging-performance-test.md` - ghi nhận `AiService__TimeoutSeconds=60` (owner chọn giữ nguyên), tick xong 5/5 mục chuẩn bị §2; trên hạ tầng đã gắn Cloudflare Access policy `Service Auth` (`tomari-staging-k6-perf`), tạo 4 tài khoản test và cài `~/.config/tomari-cleanup/pgpass` (`0700`/`0600`, không bật cron).
- **Verified:** Trên `tomari-staging-vm`: `AiService__TimeoutSeconds=60`, 5/5 container `Status=running`, `OOMKilled=false`, `RestartCount=0`, role `tomari_cleanup` (`rolcanlogin=t`, `rolsuper=f`, `medicines.image_key=SELECT`, `medicines.product_name=denied`, `pending_image_deletions=SELECT/DELETE`) và đăng nhập TCP qua `PGPASSFILE` trả `tomari_cleanup`; qua Cloudflare Access: `GET /api/plants` đạt `200`, 4 tài khoản `agri221-vu1..4@example.com` đăng ký đạt (`token=True`, `savedImages=0`). Unrun/Blocked: chưa chạy smoke/load test Staging (chờ sau cổng giờ `2026-12-16 09:49 +07:00`).
- **Remaining:** Chờ qua cổng giờ `2026-12-16 09:49 +07:00`, snooze `[Staging] CPU VM cao`, chạy smoke (`--vus 1 --iterations 2`), chạy bài đo chính k6 + `docker stats`, dọn R2 tay bằng `--process-image-deletions`, gỡ snooze và hoàn thiện report.

### [2026-12-15 22:06 +07:00] Đưa nhánh lên main sau AGRI-225
- **Changed:** Fast-forward nhánh từ `87ba2828` lên `03c46eb4` (merge PR #139, AGRI-225), áp dụng lại bản chuẩn bị từ stash. Plan ghi Production đã go-live qua AGRI-225, test tải Production làm ở ticket riêng.
- **Verified:** `git diff --check` đạt. `k6 inspect tools/perf/staging_load_test.js` đạt. Gitleaks không thấy secret trong 4 đường dẫn AGRI-221; script chỉ đọc secret qua biến môi trường. Không thao tác trên Staging.
- **Remaining:** Như mục trước. Main mới có 3 migration mới, nên trước khi bắn tải cần xác nhận Staging đã chạy bản tương ứng.
