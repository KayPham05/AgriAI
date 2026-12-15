# AGRI-221 · Kế hoạch Staging Performance Test

- **Jira:** `AGRI-221` — `[Deployment] Staging Performance Test` · **Branch:** `AGRI-221-staging-performance-test`
- **Phạm vi:** `https://staging.tomari.id.vn` (`tomari-staging-vm`, `e2-medium`). Production đã go-live ngày 15/12/2026 qua [AGRI-225](../reports/AGRI-225/README.md); test tải Production làm ở ticket riêng, dùng lại script qua `BASE_URL`. Ngoài phạm vi: soak, spike riêng, `pg_stat_activity`, cold start, `p99`.
- **Cổng giờ:** chỉ bắn tải Staging **sau `2026-12-16 09:49 +07:00`** (AC #8 AGRI-217).
- **Nguyên tắc:** 1 file k6, chỉ dùng metric dựng sẵn, tái dùng ảnh mẫu trong repo, không thêm script/package/ảnh mới.
- **Đã debate 3 vòng với agy (2026-12-15)**, mọi nhận định dưới đây đã đối chiếu code/docs.

## 1. Script `tools/perf/staging_load_test.js`

- **Env:** `BASE_URL` (mặc định staging), `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET` (rỗng thì bỏ header), `TEST_ACCOUNTS` (`email:pass,…`, ≥ 4), `TEST_IMAGE_PATH` (mặc định `ai/tests/checkpoint/fixtures/gsmocnn_v8_demo/ca_chua_chay_la_som.jpg`), `STAGE_SECONDS` (mặc định `180`).
- **Tải:** 1 scenario `ramping-vus`, `startVUs: 1`, nhảy bậc bằng stage `0s`: `1 → 2 → 3 → 4 → 1`, mỗi bậc `STAGE_SECONDS`. Giữ `gracefulRampDown` mặc định. (Nhiều `constant-vus` nối tiếp sẽ chồng VU trong `gracefulStop`, có lúc 7 request cùng lúc trên tài khoản trùng.)
- **VU ↔ tài khoản 1-1:** `accounts[(exec.vu.idInTest - 1) % n]`.
- **Tag:** `kind: predict | api`. `stage` gắn lúc request bắt đầu, tính từ `t = (Date.now() - exec.scenario.startTime) / 1000 / S`: `t < 4` → `s1…s4`, `t < 4 + 2/3` → `rec_0_2m`, còn lại → `rec_2_3m`.
- **Vòng VU:** `POST /api/predictions` (multipart `file`, `timeout: '35s'`, lớn hơn mốc proxy Next.js 30s để nhận đúng mã server trả) → `GET /api/plants` → `GET /api/auth/me` → `sleep(1 + Math.random())`.
- **Lỗi:** `http.setResponseCallback(http.expectedStatuses(200, 201, 204, 429))` → `http_req_failed` chỉ gồm 5xx, timeout (`status 0`) và mã lạ. `429` đếm qua `http_reqs{status:429}`. Không dùng custom metric.
- **Thresholds** sinh bằng vòng lặp theo `stage` (k6 chỉ xuất sub-metric có threshold). `http_req_duration{kind:predict,stage:X}`: `s1` `p(95)<15000`, các stage khác dùng ngưỡng ghi nhận `p(95)>=0`. `http_req_failed{kind:predict,stage:X}`: `s1` `rate<0.01`, các stage khác `rate<=1`. `http_req_duration{kind:api,stage:X}`: `p(95)<=500`. Thêm `http_reqs{status:429}`: `count>=0`. Đặt `summaryTrendStats: ['med','p(95)']`.
- **`setup()`** (`setupTimeout: '120s'`, vì login gửi mail thông báo đồng bộ): đăng nhập từng tài khoản. Fail-fast nếu status khác 200, thiếu `token` hoặc nhận HTML của Cloudflare. `startedAt` = header `Date` của response login − 60s, tránh lệch đồng hồ máy chạy k6.
- **`teardown()`** (`teardownTimeout: '180s'`): mỗi tài khoản gom hết id qua `GET /api/predictions?FromDate=…&PageNumber=p&PageSize=100` rồi mới `DELETE /api/predictions/{id}` (204). Ghi `sleep(2)` trước mỗi GET vì WAF giới hạn 5 req/10s. GET lại để in `remaining`, chỉ tin số này khi GET trả 200.

## 2. Chuẩn bị (trước cổng giờ)

- [x] Cài k6 cục bộ, `k6 inspect tools/perf/staging_load_test.js` đạt. Tạo khung `docs/reports/AGRI-221/README.md` và task log `docs/task-logs/AGRI-221/AGRI-221-staging-performance-test.md`.
- [x] Chuẩn bị 4 tài khoản test: tắt 2FA, **0 ảnh đã lưu**. Quota 100 ảnh/user, và VU1 chạy suốt bài đo tạo khoảng 80 prediction.
- [x] Access app staging cần policy **Service Auth** cho Service Token (Allow sẽ redirect 302). Token chỉ giữ trong env shell, không commit.
- [x] **Đọc timeout AI thật trên VM:** `docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' agrivision-backend-1 | grep '^AiService__TimeoutSeconds='`. Runbook ghi 60s, Jira ghi 15s. Nếu khác 15s, **owner chọn** đặt lại 15s hay đo với giá trị hiện tại. Khi timeout lớn hơn 30s, proxy Next.js sẽ cắt request ở 30s. *(Đã xác nhận `60s`, owner chọn giữ nguyên `60s`.)*
- [x] **Owner duyệt cài passfile `tomari_cleanup`** (SEC-10 đang hoãn theo AGRI-215). Chưa có passfile thì AC #3 bị chặn. *(Đã cài `~/.config/tomari-cleanup/pgpass` `0600` trong thư mục `0700`, không bật cron; xác nhận login TCP `tomari_cleanup` và ACL tối thiểu đạt.)*

## 3. Chạy (sau cổng giờ)

1. Báo nhóm. Chỉ snooze `[Staging] CPU VM cao`. Policy #7 (`tomari_staging_app_errors`) nổ khi có lỗi chính là bằng chứng cho mục tiêu 3.
2. Trên VM: ghi `OOMKilled` và `RestartCount` của 5 container, chạy `docker stats --no-stream` mỗi 5 giây ghi ra `/tmp/agri221-stats.log`.
3. Smoke: `k6 run --vus 1 --iterations 2 tools/perf/staging_load_test.js`. Cờ CLI thay thế scenario, nên bước này chỉ kiểm Access, Bot Fight Mode, setup/teardown và `remaining = 0`. Nếu bị 403 hoặc challenge thì dừng, owner quyết định.
4. Chạy chính: `k6 run --summary-export tmp/agri221-summary.json tools/perf/staging_load_test.js`. Dừng ngay nếu có OOM hoặc restart.
5. Ghi lại `OOMKilled`/`RestartCount`. Chụp Dashboard `Tomari Staging Overview` (khung 30 phút) và email Policy #7 nếu có.

## 4. Dọn dẹp & báo cáo

1. Xác nhận `remaining = 0` cho cả 4 tài khoản.
2. Trên VM: chạy tay lệnh one-off trong `expire-images-staging.sh` (giữ lock và passfile), thay flag bằng `--process-image-deletions`. Lặp đến khi log báo `Deleted 0`, tối đa 10 lần, rồi ghi số `pending`/`blocked` cuối. Không commit script mới.
3. Gỡ snooze, báo nhóm đã xong.
4. Điền report theo AC #2: `p50`/`p95` theo bậc, `5xx`/timeout tách riêng `429`, bậc gãy, đỉnh CPU/RAM, OOM/Restart, hồi phục (`rec_2_3m` so với `s1`), ảnh dashboard, timeout AI thực tế và đề xuất `AI_TIMEOUT_SECONDS` cùng giới hạn container cho prod. Append task log.

## 5. Bẫy đã đối chiếu

| Bẫy | Nguồn | Xử lý |
|---|---|---|
| Predict giới hạn 10/phút và 8 đồng thời theo user. Login 10/phút theo IP. `/api/auth/me`, `/api/plants`, GET/DELETE predictions không có fixed-window | `StorageTrafficLimits.cs`, controllers | 1 VU/tài khoản. Không chạy quá 2 lần liên tiếp trong 1 phút |
| WAF Cloudflare: 5 req/10s/IP, exact `/api/predictions` (GET+POST), chặn 10s | `tomari_staging_deployment.md` 12.3 | Bài chính ≈ ≤ 2 POST/10s. Teardown `sleep(2)` |
| Timeout AI trên staging có thể là 60s, proxy Next.js mặc định 30s | `tomari_staging_deployment.md`, `next.config.ts` | Đọc giá trị thật ở bước 2. k6 dùng timeout 35s |
| Quota 100 ảnh/user (ảnh chưa xóa + upload đang chờ) → 400 | `ImageUploadJournal.cs` | Tài khoản bắt đầu từ 0 ảnh |
| Vừa xóa vừa phân trang làm sót bản ghi | `PredictionRepository.cs` | Gom id trước rồi mới xóa |
| Worker xóa tối đa 50 job/lần, `pending` gồm cả job đang backoff tới 240 phút | `ImageDeletionWorker.cs` | Dừng khi `Deleted 0`, tối đa 10 lần |
| `--expire-images` xóa cả ảnh hết hạn thật | `ImageExpiryCleanup.cs` | Không dùng thay `--process-image-deletions` |
| `429` có độ trễ thấp làm p95 predict thấp đi | — | Ghi chú khi đọc số nếu `429 > 0` |

## 6. Nghiệm thu (theo Jira)

| Chỉ số | Ngưỡng |
|---|---|
| Predict `p50`/`p95` theo bậc | `s1`: `p95 < 15s`, lỗi `< 1%`. Ghi bậc đầu tiên có 5xx hoặc timeout |
| API thường khi AI bận | `p95 ≤ 500ms` |
| `429` | Đếm riêng, không tính là lỗi hệ thống |
| CPU/RAM đỉnh 5 container | Ghi nhận. OOM `= 0`, RestartCount `= 0` |
| Hồi phục | `rec_2_3m` p95 trở về mức `s1` (trong ≤ 2 phút) |
| Dọn dẹp | `remaining = 0`, worker `Deleted 0` / `blocked 0`, đã gỡ snooze |
