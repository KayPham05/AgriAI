# AGRI-221 · Staging Performance Test

- **Trạng thái:** In Progress (đang chuẩn bị trước cổng giờ `2026-12-16 09:49 +07:00`).
- **Kế hoạch:** [AGRI-221-staging-performance-test-plan.md](../../plans/AGRI-221-staging-performance-test-plan.md) · **Task log:** [AGRI-221-staging-performance-test.md](../../task-logs/AGRI-221/AGRI-221-staging-performance-test.md).
- **Script:** [staging_load_test.js](../../../tools/perf/staging_load_test.js).
- **Môi trường:** `https://staging.tomari.id.vn` (`tomari-staging-vm`, `e2-medium`) · `AiService__TimeoutSeconds=60` (giữ nguyên cấu hình thực tế của staging theo quyết định owner; proxy Next.js cắt ở `30s`).

## 1. Kết quả k6 theo bậc tải (`STAGE_SECONDS=180`)

| Bậc | VU | Predict `p50` (ms) | Predict `p95` (ms) | Predict lỗi (`5xx`/timeout) | API thường `p95` (ms) | Ghi chú |
|---|---:|---:|---:|---:|---:|---|
| `s1` | 1 | _TBD_ | _TBD_ | _TBD_ | _TBD_ | Ngưỡng: `p95 < 15000ms`, lỗi `< 1%` |
| `s2` | 2 | _TBD_ | _TBD_ | _TBD_ | _TBD_ | |
| `s3` | 3 | _TBD_ | _TBD_ | _TBD_ | _TBD_ | |
| `s4` | 4 | _TBD_ | _TBD_ | _TBD_ | _TBD_ | |
| `rec_0_2m` | 1 | _TBD_ | _TBD_ | _TBD_ | _TBD_ | 0–2 phút hồi phục |
| `rec_2_3m` | 1 | _TBD_ | _TBD_ | _TBD_ | _TBD_ | Phút 2–3 hồi phục (so với `s1`) |

- **`429` (rate limit/WAF):** _TBD_ (tách riêng khỏi lỗi hệ thống).
- **Bậc gãy đầu tiên (`5xx`/timeout):** _TBD_.
- **Hồi phục (`rec_2_3m` vs `s1`):** _TBD_.

## 2. Tài nguyên VM & Stability (5 container)

| Container | CPU đỉnh | RAM đỉnh | `OOMKilled` | `RestartCount` (trước → sau) |
|---|---:|---:|---|---|
| `agrivision-postgres-1` | _TBD_ | _TBD_ | _TBD_ | _TBD_ |
| `agrivision-ai-service-1` | _TBD_ | _TBD_ | _TBD_ | _TBD_ |
| `agrivision-backend-1` | _TBD_ | _TBD_ | _TBD_ | _TBD_ |
| `agrivision-frontend-1` | _TBD_ | _TBD_ | _TBD_ | _TBD_ |
| `agrivision-cloudflared-1` | _TBD_ | _TBD_ | _TBD_ | _TBD_ |

- **Dashboard `Tomari Staging Overview` (30 phút) & email Policy #7:** _TBD_.

## 3. Dọn dẹp & Đề xuất cho Production

- **Teardown `remaining` (4 tài khoản):** _TBD_.
- **Worker `--process-image-deletions`:** _TBD_ (`Deleted 0`, `pending`, `blocked`).
- **Snooze `[Staging] CPU VM cao`:** _TBD_.
- **Đề xuất cấu hình Production (`AI_TIMEOUT_SECONDS`, giới hạn CPU/RAM container):** _TBD_.
