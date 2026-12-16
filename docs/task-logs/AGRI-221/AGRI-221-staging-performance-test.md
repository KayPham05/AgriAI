# AGRI-221 - Staging Performance Test

- **Owner:** `@kats205` | **Branch:** `AGRI-221-staging-performance-test` | **Pull request:** [#143](https://github.com/KayPham05/AgriAI/pull/143)
- **Report:** [README.md](../../reports/AGRI-221/README.md) | **Status:** Ready for review
- **Next / Blocker:** [E.6](../../reports/AGRI-221/e6/report.html) đã được duyệt. Chờ @kats205 duyệt PR.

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

### [2026-12-16 10:38 +07:00] Preflight sau migration Staging
- **Changed:** Ghi nhận preflight tại [report](../../reports/AGRI-221/README.md). Giữ nguyên script, VU và threshold.
- **Verified:** 10:35 +07:00, SHA `905539eeb7049a271ca202ab9649f7a51472a736` khớp 3/3 image, Staging CD #49706979304 và #49706913940 đã hoàn tất, khóa trống. Nội bộ 2/2 health JSON 200, 5/5 container không OOM hoặc restart. Qua Cloudflare thiếu xác thực 2/2 trả 302.
- **Remaining:** Chưa chạy smoke, bài chính hoặc teardown. Chờ xác thực Staging và xác minh lại trước khi chạy.

### [2026-12-16 10:46 +07:00] Smoke Staging 905539ee vượt ngưỡng API
- **Changed:** Cập nhật [report](../../reports/AGRI-221/README.md) và lưu bằng chứng ngoài Git tại `tmp/agri221/smoke/`. Không đổi script, VU hay threshold.
- **Verified:** 10:39:55–10:40:57, 2/2 health công khai 200 sau xác thực, 20/20 HTTP thành công, Predict p95 10.091,14 ms, API p95 547,48 ms > 500 ms (exit 99). 5/5 container không OOM hoặc restart, 4/4 remaining=0, worker Deleted 2 → 0, pending/blocked 0, snooze kết thúc 10:41:49.
- **Remaining:** Chưa chạy bài chính hoặc đánh giá hồi phục. Đối chiếu độ trễ plants và hai dòng ERR cloudflared. Dùng dữ liệu GCP API thay ảnh Console do lỗi tải, chưa xác minh email Policy #7.

### [2026-12-16 11:18 +07:00] Đồng bộ Windows Time và chạy lại smoke đúng một lần
- **Changed:** Cập nhật [report](../../reports/AGRI-221/README.md), lưu bằng chứng ngoài Git trong `tmp/agri221/preflight-retry1/` và `tmp/agri221/smoke-retry1/`. Không đổi kịch bản hoặc threshold.
- **Verified:** 11:14:08–11:15:14, Staging 905539ee, 20/20 HTTP thành công. Predict p95 11.550 ms, API p95 630,38 ms > 500 ms (exit 99). 5/5 container không OOM hoặc restart, 4/4 remaining=0, worker Deleted 2 → 0, pending/blocked 0, snooze kết thúc.
- **Remaining:** Chờ quyết định sau hai lần smoke vượt ngưỡng. Chưa chạy bài chính, chưa có dữ liệu hồi phục.

### [2026-12-16 11:39 +07:00] Smoke chức năng từ Singapore và dọn tài nguyên
- **Changed:** Cập nhật [report §5](../../reports/AGRI-221/README.md), lưu artifact ngoài Git tại `tmp/agri221/sg-smoke1/`. Tạo rồi xóa VM phát tải và rule GCP riêng, không đổi Cloudflare.
- **Verified:** 11:35:36–11:36:22, SHA 905539ee, 4/4 GET health curl đạt sau 403 từ Python. Một smoke k6, 2 vòng, exit 0, 20/20 HTTP thành công. 5/5 container không OOM hoặc restart, 4/4 remaining=0, worker Deleted 2 → 0, pending/blocked 0. Đã xác minh kiểm kê sau dọn.
- **Remaining:** Chờ xác nhận trước bài chính. Không kết luận p95 hoặc thay kết quả local bằng smoke Singapore.

### [2026-12-16 12:07 +07:00] Bài chính Singapore · gãy tại 3 VU
- **Changed:** Cập nhật [report](../../reports/AGRI-221/README.md), lưu artifact ngoài Git tại `tmp/agri221/sg-main1/`. Tạo và xóa VM phát tải, đĩa và rule GCP tạm.
- **Verified:** 11:46:13–12:02:00, Staging 905539ee. Một lượt 84 vòng, k6 exit 0, 19/19 threshold đạt. GET 168/168 thành công. Predict 38/84 thành công, 46 HTTP 500 gồm 5/5 request hồi phục. Không OOM/restart. 38/38 DELETE, 4/4 remaining=0, worker Deleted 38 → 0, pending/blocked 0, đã gỡ snooze và kiểm kê.
- **Remaining:** Không đạt hồi phục. Cần đo thời gian xếp hàng và kiểm tra chuỗi timeout. Chưa thay đổi cấu hình hoặc chạy lại. Kết quả Singapore không thay thế kết quả local.

### [2026-12-16 12:23 +07:00] Đối chiếu 46 HTTP 500 và thống nhất tách bug
- **Changed:** Cập nhật [report](../../reports/AGRI-221/README.md) và trạng thái theo dõi. Giữ AGRI-221 In Progress, chờ duyệt bản nháp bug riêng.
- **Verified:** Phân tích lại `tmp/agri221/sg-main1/` và mã Staging `905539ee`. 46/46 HTTP 500 khớp lỗi proxy và backend trong 76 ms. Lượt cũ đạt 19/19 threshold nhưng 5/5 Predict hồi phục lỗi. Chưa xác nhận tồn đọng AI.
- **Remaining:** Sau khi duyệt bug, đo chờ khóa, suy luận và disconnect trước khi chọn cách sửa. Chưa tạo Jira, sửa code, đổi cấu hình, deploy hay chạy lại test.

### [2026-12-16 12:26 +07:00] Tạo AGRI-228 để xử lý lỗi Predict
- **Changed:** Tạo [AGRI-228](https://phamtan.atlassian.net/browse/AGRI-228) (Bug, High), liên kết Blocks AGRI-221 và cập nhật report. Phạm vi tập trung vào giới hạn chờ, hủy request và hồi phục sau quá tải.
- **Verified:** Đọc lại cả hai ticket trên Jira. AGRI-228 ở To Do, AGRI-221 ở Review / Test thuộc nhóm In Progress và bị chặn bởi AGRI-228.
- **Remaining:** Chờ khắc phục AGRI-228 và phê duyệt đo lại theo plan. Chưa sửa code, deploy hoặc chạy lại test.

### [2026-12-16 14:36 +07:00] D.1 · Smoke Singapore sau AGRI-228
- **Changed:** Chạy một smoke 1 VU × 2 vòng trên Staging `a5ea5ddb` với timeout 25s, giữ script, ảnh và 19 threshold. Lưu bằng chứng ngoài Git tại `tmp/agri221/sg-smoke2/`.
- **Verified:** [Report §7](../../reports/AGRI-221/README.md) ghi 20/20 HTTP thành công, Predict 201 × 2, GET API 200 × 4. Không OOM/restart. 4/4 remaining=0, worker Deleted 2 → 0, pending/blocked 0. Đã kết thúc snooze và dọn hạ tầng tạm.
- **Remaining:** Chưa chạy D.2. Chờ duyệt trước khi đo 1 → 2 → 3 → 4 → 1 VU, đối chiếu tỷ lệ 201 tại 2 VU và khả năng hồi phục với baseline.

### [2026-12-16 14:58 +07:00] D.2 · Đo lại Singapore trên AGRI-228
- **Changed:** Chạy đúng một bài chính trên Staging `a5ea5ddb`, 25s, giữ nguyên script, VU, 19 threshold. Đối chiếu baseline và lưu dữ liệu đã lọc tại `tmp/agri221/sg-main2/`.
- **Verified:** [Report §8](../../reports/AGRI-221/README.md) ghi 2 VU đạt 12/25, hồi phục 13/13 nhưng p95 phút cuối 14,24s so với 7,70s ở s1. GET 972/972, không HTTP 500, OOM hay restart. Đã dọn 68 ảnh và tài nguyên tạm.
- **Remaining:** Chưa đạt hồi phục độ trễ. Chờ duyệt trước khi thay đổi cấu hình hoặc đo tiếp.

### [2026-12-16 15:14 +07:00] Smoke Singapore sau E.1
- **Changed:** Chạy một smoke 1 VU × 2 vòng với OMP_NUM_THREADS=1 và MKL_NUM_THREADS=1, giữ nguyên script và 19 threshold. Lưu bằng chứng ngoài Git tại `tmp/agri221/sg-smoke3/`.
- **Verified:** [Report §9](../../reports/AGRI-221/README.md) ghi 20/20 HTTP thành công, 2 Predict 201, p95 6,801s so với 8,608s ở D.1. Đã dọn 2 ảnh và toàn bộ hạ tầng tạm, không OOM/restart.
- **Remaining:** Chờ duyệt bài chính để đo tỷ lệ thành công ở 2 VU và hồi phục sau tải so với D.2.

### [2026-12-16 15:39 +07:00] Bài chính Singapore sau E.1
- **Changed:** Chạy đúng một lượt với script, VU và threshold gốc. Lưu bằng chứng tại tmp/agri221/sg-main3/. Giữ nguyên cấu hình Staging.
- **Verified:** [Report §10](../../reports/AGRI-221/README.md) ghi 14/27 Predict đạt ở 2 VU, 13 hết hạn chờ. Hồi phục 12/20, p95 phút cuối 14,52s so với s1 6,91s. Đã dọn 70 ảnh, VM, đĩa, rule tạm và kết thúc snooze.
- **Remaining:** Chưa nghiệm thu 2 VU và độ trễ hồi phục. Chờ owner duyệt bước tiếp theo.

### [2026-12-16 15:53 +07:00] E.2–E.3 · Điều tra và kiểm tra phương án nâng Staging
- **Changed:** Bổ sung [report §11](../../reports/AGRI-221/README.md) và hai ảnh Console ngoài Git. Không đổi VM, không chạy k6.
- **Verified:** Đọc lại Jira, dữ liệu E.1, Monitoring, Cloudflare, IAM, quota, disk và restart policy. Đã đối chiếu phương án với agy. 13 lỗi ở 2 VU khớp hết hạn chờ. Chưa chứng minh nghẽn CPU là nguyên nhân duy nhất.
- **Remaining:** AGRI-228 chưa đạt hồi phục. Chờ duyệt backup và bảo trì E.4. Thử nghiệm sau đổi máy cần duyệt riêng.

### [2026-12-16 16:00 +07:00] E.4 · Backup và nâng Staging
- **Changed:** Backup cấu hình và PostgreSQL mã hóa, đổi cùng VM sang e2-standard-2. IP ngoài tạm đã đổi.
- **Verified:** [Report §12](../../reports/AGRI-221/README.md) ghi checksum R2, đối chiếu cấu hình E.1, số bản ghi và hai lần health đạt, gồm sau mốc cron 16:00.
- **Remaining:** Chờ duyệt E.5. Chưa tạo VM phát tải, chưa chạy k6 hoặc xác nhận hiệu năng sau nâng.

### [2026-12-16 16:12 +07:00] E.5 · Kiểm tra nhanh 1 → 2 → 1 VU
- **Changed:** Chạy một lượt Singapore 5 phút với lịch tải CLI. Giữ cấu hình E.1 trên e2-standard-2 và lưu artifact tại tmp/agri221/sg-e5/.
- **Verified:** [Report §13](../../reports/AGRI-221/README.md) ghi 17/17 ở 2 VU, hồi phục 12/12, p95 phút cuối 8,23s so với 10,21s đầu. Dọn đủ 35 ảnh, máy phát, disk, rule và kết thúc snooze.
- **Remaining:** Chưa đo 3–4 VU trên máy mới. Chờ duyệt E.6.

### [2026-12-16 16:34 +07:00] E.6 · Bài chính Singapore sau nâng Staging
- **Changed:** Chạy đúng một bài 15 phút, giữ script, VU và threshold. Lưu artifact tại tmp/agri221/sg-e6/.
- **Verified:** [Report §14](../../reports/AGRI-221/README.md) ghi 25/25 ở 2 VU, bắt đầu quá tải ở 3 VU. Sau 4 VU có 11 lỗi rồi 18 lượt thành công liên tiếp. Đã dọn 107 ảnh và hạ tầng tạm, giữ e2-standard-2.
- **Remaining:** Chờ owner đánh giá p95 phút cuối cao hơn đầu 2,025ms trên 7 mẫu. Chưa đổi trạng thái Jira.

### [2026-12-16 16:40 +07:00] Xuất hồ sơ nghiệm thu E.6
- **Changed:** Bổ sung [HTML](../../reports/AGRI-221/e6/report.html), CSV, JSON và hai ảnh Tomari Staging Overview vào [report §15](../../reports/AGRI-221/README.md). Chỉ dùng dữ liệu sg-e6, không chạy lại k6.
- **Verified:** Tính lại từ 1.694 request, tách 1.575 request trong kịch bản. Đối chiếu 6 khoảng đo và hàng tổng giữa HTML, CSV và JSON. Kiểm tra 189 mẫu mỗi container, hai ảnh nhúng, mở ngoại tuyến và in thử 2 trang A4.
- **Remaining:** Chờ duyệt hồ sơ và tiêu chí hồi phục chênh 2,025 ms. Chưa commit, push hoặc đổi Jira.

### [2026-12-16 16:45 +07:00] Duyệt nghiệm thu E.6
- **Changed:** Cập nhật [hồ sơ E.6](../../reports/AGRI-221/e6/report.html) theo quyết định chấp nhận chênh lệch p95 +2,025 ms cho lượt này. Giữ số liệu và ngưỡng k6.
- **Verified:** P95 phút cuối 8.240,347 ms (7 mẫu), đầu bài 8.238,322 ms (20 mẫu). Đối chiếu HTML, CSV và JSON với dữ liệu E.6.
- **Remaining:** Chưa push hoặc chuyển Jira sang Done.

### [2026-12-16 17:12 +07:00] Đối chiếu review PR #143
- **Changed:** Đồng bộ trạng thái PR và checklist. Xác nhận “Copy of Testcase Screen” là bản chính, giữ nguyên ID trong `tools/testcase-workflow/config/sheets.json`.
- **Verified:** Google Sheets trả về 16 tab. Google Drive xác nhận Service Account `sheets-test-runner` có quyền Editor (`writer`). `sync --dry-run` và `git diff --check` đạt. Không ghi lên Sheets.
- **Remaining:** PR đã yêu cầu @kats205 review. Chờ phê duyệt, chưa merge hoặc đổi Jira.
