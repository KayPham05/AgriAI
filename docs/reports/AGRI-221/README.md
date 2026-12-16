# AGRI-221 · Staging Performance Test

- **Trạng thái:** Đã duyệt nghiệm thu [E.6](e6/report.html) · 25/25 ở 2 VU, quá tải từ 3 VU. Người duyệt chấp nhận chênh lệch p95 +2,025 ms riêng cho lượt này (§15).
- **Kế hoạch:** [AGRI-221-staging-performance-test-plan.md](../../plans/AGRI-221-staging-performance-test-plan.md) · **Task log:** [AGRI-221-staging-performance-test.md](../../task-logs/AGRI-221/AGRI-221-staging-performance-test.md).
- **Script:** [staging_load_test.js](../../../tools/perf/staging_load_test.js) · [PR #143](https://github.com/KayPham05/AgriAI/pull/143) · Ready for review.
- **Môi trường baseline:** `https://staging.tomari.id.vn` (`tomari-staging-vm`, `e2-medium`) · `AiService__TimeoutSeconds=60` (giữ nguyên cấu hình thực tế của staging theo quyết định owner; proxy Next.js mặc định `30s`, rất có khả năng đã hết thời gian chờ).

## Bài chính Singapore · 16/12/2026 11:46:13–12:02:00 (+07:00)

**Không đạt tiêu chí hồi phục.** Một lượt k6 v2.4.0 từ e2-medium riêng ở asia-southeast1-b qua Cloudflare. SHA `905539eeb7049a271ca202ab9649f7a51472a736`, Staging CD [#49706979304](https://github.com/KayPham05/AgriAI/actions/runs/49706979304) và [#49706913940](https://github.com/KayPham05/AgriAI/actions/runs/49706913940) đã hoàn tất. Khóa trống, 3 image khớp SHA, 4 tài khoản không có prediction. Hai health đều 200 Healthy trước và sau. Không thay thế hai kết quả local.

**1 → 2 → 3 → 4 → 1 VU**, 180 giây mỗi bậc. 84 vòng, 302 request gồm 252 request đo, 4 login và 46 request teardown. Tag tính tại lúc bắt đầu mỗi request. Số GET có thể khác hai lần số Predict khi vòng chạy qua ranh giới bậc.

| Bậc | VU | Tổng | Predict / GET | Predict p50 / p95 (ms) | GET p95 (ms) | Lỗi Predict | 429 / 5xx / timeout k6 |
|---|---:|---:|---:|---:|---:|---:|---:|
| s1 | 1 | 67 | 23 / 44 | 6.379,65 / 6.731,31 | 74,27 | 0% | 0 / 0 / 0 |
| s2 | 2 | 43 | 15 / 28 | 25.162,14 / 27.370,18 | 285,31 | 0% | 0 / 0 / 0 |
| s3 | 3 | 52 | 18 / 34 | 30.067,31 / 30.210,15 | 224,49 | 100% | 0 / 18 / 0 |
| s4 | 4 | 67 | 23 / 44 | 30.090,31 / 30.167,54 | 248,58 | 100% | 0 / 23 / 0 |
| rec_0_2m | 1 | 15 | 3 / 12 | 30.101,56 / 30.243,49 | 189,74 | 100% | 0 / 3 / 0 |
| rec_2_3m | 1 | 8 | 2 / 6 | 30.111,18 / 30.135,89 | 443,09 | 100% | 0 / 2 / 0 |

- **k6 exit 0, 19/19 threshold đạt.** s1 Predict p95 < 15 giây và lỗi < 1%. Cả 168 GET trả 200, p95 gộp plants/me ≤ 500 ms từng bậc. Sau s1, Predict chỉ kiểm p95 ≥ 0 và tỷ lệ lỗi ≤ 100%, không tự kiểm hồi phục.
- **38 Predict trả 201, 46 trả 500 (54,76%).** Lỗi đầu 11:52:55,893 ở s3. Cả 5 Predict hồi phục đều lỗi. Phút cuối p95 bằng 4,48 lần s1 nhưng chỉ có 2 mẫu lỗi. Từ s3, percentile phản ánh thời gian trả lỗi, không có mẫu thành công để kết luận hiệu năng suy luận.
- **Bằng chứng:** 46 lỗi dài 30,03–30,38 giây, 46 dòng `socket hang up` tại Next.js và 46 `fail:` backend kèm hủy request. Phù hợp với proxy cắt ở khoảng 30 giây trước timeout AI 60 giây. [Khóa suy luận](../../../ai/service/app.py#L135) tuần tự hóa trong mỗi tiến trình. Chưa có trace xuyên suốt để xác nhận thời gian xếp hàng. Policy #7 gửi cảnh báo 11:56:43. 94 dòng log khớp bộ lọc gồm 92 backend và 2 cloudflared cùng stream, không phải 94 HTTP 500.

| Đỉnh trong 181 mẫu/container | postgres | ai-service | backend | frontend | cloudflared |
|---|---:|---:|---:|---:|---:|
| CPU Docker (%) | 66,31 | 273,73 | 102,15 | 159,56 | 18,93 |
| RAM (MiB) | 35,21 | 621,10 | 203,60 | 78,93 | 17,71 |

- Cửa sổ request 11:46:25–12:01:31. Cả 5 container giữ nguyên ID, OOMKilled false → false, RestartCount 0 → 0. CPU là mẫu Docker thô, có đỉnh vượt 200%, không dùng riêng để định cỡ. Máy phát tải CPU đỉnh 28,76%, RAM khả dụng tối thiểu 3.520.920 KiB.
- **Đề xuất chưa áp dụng:** thử ngân sách AI 25 giây dưới proxy 30 giây kèm giới hạn hàng đợi, hủy việc chờ và trả lỗi quá tải có kiểm soát. Giữ giới hạn RAM Staging hiện tại làm mốc đối chứng, chưa chốt CPU/RAM Production từ một lượt. Đo thời gian chờ khóa, thời gian suy luận và CPU thực tế trước khi tăng worker hay đổi giới hạn. Chưa có bằng chứng 2 VU đáp ứng mục tiêu 15 giây.
- **Teardown:** 38/38 DELETE 204, 4/4 remaining=0, không lỗi. Khớp 38/38 job, worker Deleted 38 → 0, pending 0, blocked 0. Snooze CPU kết thúc 12:03:45. VM phát tải, đĩa và rule GCP tạm đã xóa, không còn IP đặt trước. Không thay đổi Cloudflare hoặc Production.
- [Tổng hợp và GCP API 11:33–12:03](../../../tmp/agri221/sg-main1/gcp.html) · [k6 HTML](../../../tmp/agri221/sg-main1/dashboard.html) · [CSV](../../../tmp/agri221/sg-main1/by-stage.csv) · [JSON](../../../tmp/agri221/sg-main1/summary.json) · [NDJSON](../../../tmp/agri221/sg-main1/points.ndjson) · [Thư mục cục bộ](../../../tmp/agri221/sg-main1/) gồm stdout/stderr, exit, log VM và worker, email đã lọc, kiểm kê và SHA-256. Biểu đồ dựng từ API, không có ảnh Console.

## Điều tra ngày 16/12/2026 · Phân tích lại lượt Singapore

- **Nghiệm thu hồi phục không đạt dù 19/19 threshold đạt.** Cả 5 Predict hồi phục trả 500. Phút cuối chỉ có 2 mẫu lỗi, không có p95 thành công để so với s1. Các mục smoke bên dưới ghi trạng thái tại thời điểm từng lượt.
- **Đối chiếu** [points.ndjson](../../../tmp/agri221/sg-main1/points.ndjson) và [events.ndjson](../../../tmp/agri221/sg-main1/events.ndjson) theo thời gian gần nhất. 46/46 HTTP 500 khớp 46 `socket hang up` và 46 `fail:` backend, lệch tối đa 76 ms. Cả 46 lỗi backend có `TaskCanceledException` trong 100 ms. FastAPI ghi 39 POST /predict 200, k6 nhận 38 Predict 201. Thiếu ID xuyên tầng để quy dòng dư cho request cụ thể.
- **Khả năng cao proxy hết thời gian chờ.** Tại `905539ee`, `frontend/next.config.ts` dùng rewrite mặc định (Next.js 16.4.5, `proxy-request.js` 30s), k6 35s, HttpClient AI 60s trên Staging (`DependencyInjection.cs:91`), policy ASP.NET 120s (`StorageTrafficLimits.cs:12`). `PredictionService.cs:90` truyền token đến `FastApiPlantDiseasePredictor.cs:43,86`. Hủy chờ HTTP không đảm bảo dừng model.
- **Chưa chứng minh tồn đọng.** `ai/service/app.py:133–140` đo gộp chờ khóa và suy luận, chạy tuần tự mỗi tiến trình, thiếu giới hạn chờ và kiểm tra disconnect trước khi chạy model. Từ Predict hồi phục đầu lúc 11:58:54,059, 31 [mẫu CPU AI](../../../tmp/agri221/sg-main1/resources.csv) có trung vị 144,61%, thấp nhất 124,67% theo Docker. Chưa xác định công việc nào dùng CPU.
- **[AGRI-228](https://phamtan.atlassian.net/browse/AGRI-228) (Bug, High) đang chặn nghiệm thu AGRI-221.** Đo riêng thời gian chờ, suy luận và số request chờ trước khi chốt giới hạn hoặc timeout. Mốc 25s có thể cắt cả request s2 đang thành công. AGRI-221 giữ In Progress để nghiệm thu lại theo plan.

## Lịch sử smoke và chẩn đoán

**Preflight 16/12/2026 10:35 +07:00** · VM khóa deploy trống, 3 image ứng dụng khớp `905539eeb7049a271ca202ab9649f7a51472a736`. Staging CD #49706979304 và #49706913940 hoàn tất cùng SHA. Qua Next.js trên VM, `/api/health` và `/api/health/deps` đều trả JSON 200. Qua URL công khai, cả hai trả 302 trước xác thực và JSON 200 với dependency Healthy sau xác thực lúc 10:39. 5/5 container đang chạy, OOMKilled=false, RestartCount=0. [Bằng chứng cục bộ](../../../tmp/agri221/preflight-1035/) chỉ là mẫu trước tải.

## 1. Smoke lần 1 · 16/12/2026 10:39:55–10:40:57 (+07:00)

k6 v2.4.0, 1 VU × 2 vòng. 20/20 HTTP thành công gồm 4 login, 6 request đo và 10 request teardown. Chỉ 1/19 threshold bị vượt. Các bậc không có mẫu không được tính là đạt.

| Bậc | Predict / API | Predict p50 / p95 (ms) | API p95 (ms) | Lỗi Predict / API | 429 / 5xx / timeout |
|---|---:|---:|---:|---:|---:|
| Smoke (tag s1) | 2 / 4 | 9.639,64 / 10.091,14 | **547,48** | 0% / 0% | 0 / 0 / 0 |

- Predict đạt p95 < 15.000 ms và lỗi < 1%. API vượt 47,48 ms. Hai GET `/api/plants` mất 512,76 và 553,61 ms, hai GET `/api/auth/me` mất 316,32 và 253,78 ms. Bốn mẫu chưa đủ kết luận nguyên nhân.
- Bài chính 1 → 2 → 3 → 4 → 1 VU, 180 giây/bậc chưa chạy. Chưa có số đo s1–s4, rec_0_2m, rec_2_3m, bậc gãy hay so sánh hồi phục. Chưa đủ cơ sở đề xuất thay đổi timeout hoặc giới hạn tài nguyên.

## 2. Tài nguyên trong smoke

Đỉnh quan sát từ 12 mẫu/container cách nhau 5 giây, 10:39:58–10:40:53, gồm setup và teardown. ID container không đổi.

| Container | CPU | RAM (MiB) | OOMKilled trước → sau | RestartCount trước → sau |
|---|---:|---:|---|---|
| postgres | 12,91% | 24,77 | false → false | 0 → 0 |
| ai-service | 99,37% | 672,60 | false → false | 0 → 0 |
| backend | 98,19% | 145,70 | false → false | 0 → 0 |
| frontend | 39,01% | 70,79 | false → false | 0 → 0 |
| cloudflared | 1,07% | 18,65 | false → false | 0 → 0 |

Cloud Monitoring lúc 10:41 ghi CPU VM 72,02%, RAM 36,07%. Hai dòng ERR của cloudflared lúc 10:40:33,445 ghi stream bị hủy từ xa, một dòng liên quan predictions. Chưa xác định liên hệ với k6. Không tính thành hai HTTP 5xx. Chưa xác minh email Policy #7.

## 3. Dọn dẹp và bằng chứng cục bộ

- 2/2 DELETE trả 204, 4/4 kiểm tra còn 0, không lỗi liệt kê hay xóa. Đối chiếu 2/2 job đúng prediction smoke trước khi chạy worker có khóa. 10:42:43–10:42:48, `--process-image-deletions` trả Deleted 2 rồi Deleted 0, pending 0, blocked 0. Snooze CPU Staging kết thúc 10:41:49.
- [Thư mục ngoài Git](../../../tmp/agri221/smoke/) · [k6 HTML](../../../tmp/agri221/smoke/dashboard.html) · [summary](../../../tmp/agri221/smoke/summary.json) · [time series](../../../tmp/agri221/smoke/points.ndjson) · [VM](../../../tmp/agri221/smoke/vm.log) · [worker](../../../tmp/agri221/smoke/worker.log). Cùng thư mục có stdout.log, stderr.log, exit.txt, timeline.txt và cd.json. Đã bỏ setup_data và ẩn định danh.
- [GCP 10:15–10:45](../../../tmp/agri221/smoke/gcp.html) dùng mẫu gốc từ Cloud Monitoring API theo bộ lọc Tomari Staging Overview vì Console không tải được ảnh dashboard. [Sự kiện đã lọc](../../../tmp/agri221/smoke/events.json).

## 4. Smoke lần 2 · 16/12/2026 11:14:08–11:15:14 (+07:00)

- Windows Time đồng bộ 11:13:08, độ lệch trung vị với VM khoảng +7 ms. [Preflight](../../../tmp/agri221/preflight-retry1/) qua HTTP/2 SIN, DNS/TCP/TLS 699/209/222 ms, 2 health 200, 2 GET plants 309 và 247 ms. SHA như lần 1, khóa trống, script và 19 threshold giữ nguyên.
- k6 v2.4.0, 1 VU × 2 vòng. 20/20 HTTP thành công. 2 Predict p50/p95 **11.010,45 / 11.550,00 ms**, lỗi 0%. 4 GET API p95 **630,38 ms > 500 ms** (lần 1 là 547,48 ms). Chỉ ngưỡng này bị vượt. 429/5xx/timeout đều 0. Dừng trước bài chính.

| GET | Vòng 1 (ms) | Vòng 2 (ms) | Backend action 1 / 2 (ms) |
|---|---:|---:|---:|
| /api/plants | 257,83 | 640,17 | 1,76 / 1,84 |
| /api/auth/me | 574,90 | 380,51 | 2,71 / 1,74 |

Cả hai GET chậm đều chờ byte đầu tiên gần như suốt request. Không có log cloudflared trong cửa sổ đo. Chưa tách được mạng, Access và proxy. [P0](../../../tmp/agri221/p0-1051/analysis.txt) và [P0.2](../../../tmp/agri221/p02-1102/analysis.txt) là chẩn đoán riêng.

| Đỉnh 14 mẫu/container | postgres | ai-service | backend | frontend | cloudflared |
|---|---:|---:|---:|---:|---:|
| CPU (%) | 11,84 | 104,93 | 37,14 | 47,33 | 0,89 |
| RAM (MiB) | 21,96 | 514,90 | 171,80 | 72,04 | 19,11 |

- 5/5 ID giữ nguyên, OOMKilled false → false, RestartCount 0 → 0. [GCP API 10:47–11:17](../../../tmp/agri221/smoke-retry1/gcp.html) lúc 11:15 ghi CPU VM 58,65%, RAM 34,31%. Không có mẫu app_errors. Không tìm thấy thư cảnh báo khớp trong hộp thư đã kiểm tra đến 11:17.
- DELETE 204 × 2, 4/4 remaining=0, không lỗi. Snooze CPU kết thúc 11:15:43. Worker có khóa đối chiếu đúng 2 job, 11:16:00–11:16:07 Deleted 2 → 0, pending 0, blocked 0.
- [Artifact đã lọc](../../../tmp/agri221/smoke-retry1/) · [k6 HTML](../../../tmp/agri221/smoke-retry1/dashboard.html) · [summary](../../../tmp/agri221/smoke-retry1/summary.json) · [metric](../../../tmp/agri221/smoke-retry1/points.ndjson) · [VM](../../../tmp/agri221/smoke-retry1/vm.log) · [worker](../../../tmp/agri221/smoke-retry1/worker.log).

## 5. Smoke chức năng Singapore · 16/12/2026 11:35:36–11:36:22 (+07:00)

- Staging `905539ee`, VM phát tải riêng e2-medium tại asia-southeast1-b, không Service Account. k6 Linux v2.4.0 đã kiểm SHA-256, script và 19 threshold giữ nguyên, gồm API ≤ 500 ms.
- Preflight Python nhận 403, Cloudflare ghi Browser Integrity Check. 4/4 GET health bằng curl mặc định và User-Agent của k6 trả 200 Healthy. Không đổi Cloudflare.
- **Một lần chạy, 1 VU × 2 vòng, exit 0.** 20/20 HTTP thành công gồm 4 login, 2 Predict 201, 4 GET API 200, 8 GET teardown 200 và 2 DELETE 204. Không có 429, 5xx hoặc timeout. Chỉ kiểm tra chức năng. Không kết luận p95 từ smoke, kết quả Singapore không thay thế hai lần đo local.
- Staging có 9 mẫu/container, cùng ID, 5/5 OOMKilled false → false và RestartCount 0 → 0. Máy phát tải có 45 mẫu, CPU đỉnh 4,52%, RAM khả dụng tối thiểu 3.527.628 KiB.

| Đỉnh Staging | postgres | ai-service | backend | frontend | cloudflared |
|---|---:|---:|---:|---:|---:|
| CPU (%) | 6,78 | 100,07 | 28,18 | 35,19 | 0,80 |
| RAM (MiB) | 32,28 | 476,10 | 182,20 | 51,49 | 15,50 |

- Teardown 4/4 remaining=0. Worker đối chiếu 2/2 job, Deleted 2 → 0, pending 0, blocked 0. Snooze CPU kết thúc 11:36:46. Kiểm tra sau dọn qua Docker để giữ giới hạn 4 GET health. Bốn dịch vụ healthy, cloudflared running.
- Đã xóa VM, đĩa và rule GCP `agri221-sg-smoke1-deny-ingress` priority 1100, không còn IP đặt trước. [Kiểm kê](../../../tmp/agri221/sg-smoke1/cleanup.json) · [Artifact ngoài Git](../../../tmp/agri221/sg-smoke1/) · [k6 HTML](../../../tmp/agri221/sg-smoke1/dashboard.html) · [GCP API](../../../tmp/agri221/sg-smoke1/gcp.html) · [Worker](../../../tmp/agri221/sg-smoke1/worker.log).

## 7. D.1 · Smoke Singapore sau AGRI-228 và C.2 · 16/12/2026

- 14:33:47–14:34:39 (+07), Staging `a5ea5ddbdad629c8ce7ddceb489a6503a1bfb35a`, timeout 25s. [Preflight](../../../tmp/agri221/sg-smoke2/preflight.txt) xác nhận 3 image, 4 tài khoản trống và queue trống. Hai health qua Cloudflare đều 200 Healthy trước và sau.
- [Smoke](../../../tmp/agri221/sg-smoke2/smoke.txt) từ e2-medium asia-southeast1-b, k6 Linux v2.4.0, 1 VU × 2 vòng, exit 0. [Checksum](../../../tmp/agri221/sg-smoke2/checksums.txt) khớp baseline, 19 threshold giữ nguyên. 20/20 HTTP thành công gồm 4 login, 2 Predict 201 (8,678s và 7,281s), 4 GET API 200 và 10 request teardown. Predict p95 8,608s, GET p95 88,59ms. Không có 429, 5xx hoặc timeout. Chỉ s1 có mẫu. Chưa kiểm chứng 2 VU hoặc hồi phục.
- [Tài nguyên](../../../tmp/agri221/sg-smoke2/vm.log) 15 mẫu/container, 5 ID giữ nguyên, OOM và restart 0. [Dọn ảnh](../../../tmp/agri221/sg-smoke2/worker.log) 2 DELETE 204, 4/4 remaining=0, khớp 2/2 job, Deleted 2 → 0, pending/blocked 0. Snooze CPU kết thúc 14:35:03. [Kiểm kê](../../../tmp/agri221/sg-smoke2/cleanup.json) không còn VM, đĩa, IP đặt trước hay rule tạm.

## 8. D.2 · Singapore 16/12/2026 14:40:25–14:56:15 (+07)

**Chưa đạt hồi phục độ trễ.** Đúng một bài chính trên `a5ea5ddbdad629c8ce7ddceb489a6503a1bfb35a`, timeout AI 25s. [Preflight](../../../tmp/agri221/sg-main2/preflight.txt), [k6 v2.4.0, checksum và health](../../../tmp/agri221/sg-main2/checksums-health.txt) khớp điều kiện D.1. e2-medium asia-southeast1-b, 1 → 2 → 3 → 4 → 1 VU, 180s/bậc. [k6](../../../tmp/agri221/sg-main2/http.txt) exit 0, 19/19 ngưỡng đạt, 1.538 HTTP gồm 486 Predict, 972 GET đo, 4 login và 76 teardown. Không có HTTP 500, timeout k6 hay socket hang up.

| Bậc | 201 / Predict | 503 | 429 | p50 / p95 chỉ 201 (s) | GET p95 (ms) |
|---|---:|---:|---:|---:|---:|
| s1 | 22/22 | 0 | 0 | 6,58 / 7,70 | 61,03 |
| s2 | 12/25 | 13 | 0 | 16,42 / 20,61 | 205,71 |
| s3 | 10/169 | 49 | 110 | 17,01 / 22,54 | 176,31 |
| s4 | 11/257 | 68 | 178 | 15,26 / 16,55 | 193,36 |
| rec_0_2m | 8/8 | 0 | 0 | 12,60 / 14,29 | 36,45 |
| rec_2_3m | 5/5 | 0 | 0 | 13,35 / 14,24 | 135,34 |

- [Theo bậc](../../../tmp/agri221/sg-main2/by-stage.csv) so với [baseline](../../../tmp/agri221/sg-main1/by-stage.csv). 2 VU giảm 100% → 48%, 5 → 4 lượt 201/phút. [Thời gian](../../../tmp/agri221/sg-main2/timing-check.txt) khớp 12 lần hết hạn chờ 10s trong 436ms và 1 lần [HttpClient timeout](../../../tmp/agri221/sg-main2/backend-counts.txt) ở 25s. [Log AI](../../../tmp/agri221/sg-main2/events.txt) toàn bài có 99 full, 30 expired. Chưa xác định nguồn 288 HTTP 429. Từ chối nhanh khiến số vòng tăng.
- [Hồi phục](../../../tmp/agri221/sg-main2/analysis.txt) từ 0/5 lên 13/13, 201 đầu sau khoảng 16,56s tính từ mốc giảm tải ước theo login cuối. Tag theo lúc bắt đầu request. P95 5 mẫu cuối 14,24s so với s1 7,70s. Trung vị inference 6,11 → 12,98s dù chờ tối đa 3,5ms ở phút cuối. Ghép gần nhất theo thời gian, không có ID xuyên tầng.
- [190 mẫu/container](../../../tmp/agri221/sg-main2/resources.csv) gồm setup/teardown. AI đỉnh 258,89% và 696,4 MiB. GET 972/972 đạt. Không OOM/restart. [Monitor](../../../tmp/agri221/sg-main2/vm.log) báo STOP_LOAD sau khi k6 đã thoát do worker tạm xuất hiện, lệnh dừng không tiếp cận được VM đã xóa. Docker events và ID xác nhận 5 dịch vụ giữ nguyên.
- [Cleanup](../../../tmp/agri221/sg-main2/worker.log) 68/68 DELETE 204, 4/4 remaining=0. Khớp 68/68 job, Deleted 50 → 18 → 0, pending/blocked 0. Health sau đo 2/2 Healthy. [Snooze](../../../tmp/agri221/sg-main2/snooze-end.txt) kết thúc 14:56:27. [Kiểm kê](../../../tmp/agri221/sg-main2/cleanup.json) không còn VM, đĩa, IP đặt trước hay rule tạm.

## 9. Smoke Singapore sau E.1 · 16/12/2026 15:11:52–15:12:38 (+07)

- [Preflight](../../../tmp/agri221/sg-smoke3/preflight.txt) trên `a5ea5ddb` xác nhận OMP_NUM_THREADS và MKL_NUM_THREADS cùng bằng 1, queue 10s, backend 25s. [k6 Linux v2.4.0](../../../tmp/agri221/sg-smoke3/checksums-health.txt) trên e2-medium asia-southeast1-b, checksum script và ảnh khớp D.1, 19 threshold giữ nguyên. Hai health qua Cloudflare đều 200 Healthy trước và [sau](../../../tmp/agri221/sg-smoke3/health-after.txt).
- [Một lượt 1 VU × 2 vòng](../../../tmp/agri221/sg-smoke3/smoke.txt), exit 0, 20/20 HTTP thành công. So với [D.1](../../../tmp/agri221/sg-smoke2/smoke.txt), Predict 201 vòng 1 và 2 từ 8,678 / 7,281s xuống 6,834 / 6,173s. Predict p95 8,608 → 6,801s, GET p95 88,59 → 50,67ms. Hai mẫu chỉ xác nhận chức năng. Chưa đo 2 VU hoặc hồi phục sau E.1.
- [17 mẫu/container](../../../tmp/agri221/sg-smoke3/vm.log), 5 ID giữ nguyên, không OOM/restart. [Inference và worker](../../../tmp/agri221/sg-smoke3/worker.log) ghi inference 5,780 / 5,608s, 2/2 job khớp, Deleted 2 → 0, pending/blocked 0. 2 DELETE 204, 4/4 remaining=0. Snooze kết thúc 15:12:49. [Kiểm kê](../../../tmp/agri221/sg-smoke3/cleanup.json) không còn VM, đĩa, IP đặt trước hoặc rule tạm.

## 10. Bài chính Singapore sau E.1 · 16/12/2026 15:20:01–15:35:46 (+07)

[Preflight](../../../tmp/agri221/sg-main3/preflight.txt) khớp a5ea5ddb, backend 25s, queue 10s, OMP/MKL 1. [Singapore e2-medium](../../../tmp/agri221/sg-main3/instance.json), [k6 v2.4.0](../../../tmp/agri221/sg-main3/checksums-health.txt), script và fixture khớp. Chạy một lần 1→2→3→4→1 VU × 180s/bậc. Exit 0, 19 threshold đạt. Script chấp nhận 429 và không giới hạn thực chất tỷ lệ lỗi Predict ngoài s1.

| Bậc | [Baseline 201](../../../tmp/agri221/sg-main1/by-stage.csv) | [D.2 201](../../../tmp/agri221/sg-main2/by-stage.csv) | [E.1 201](../../../tmp/agri221/sg-main3/by-stage.csv) | 503 / 429 | p50 / p95 của 201 (s) | GET p95 (ms) |
|---|---:|---:|---:|---:|---:|---:|
| s1 | 23/23 | 22/22 | 23/23 | 0 / 0 | 6,52 / 6,91 | 54,42 |
| s2 | 15/15 | 12/25 | 14/27 | 13 / 0 | 14,19 / 16,09 | 168,41 |
| s3 | 0/18 | 10/169 | 9/173 | 48 / 116 | 14,18 / 23,18 | 268,92 |
| s4 | 0/23 | 11/257 | 12/267 | 72 / 183 | 14,69 / 20,62 | 221,49 |
| rec_0_2m | 0/3 | 8/8 | 8/16 | 2 / 6 | 12,40 / 13,58 | 153,65 |
| rec_2_3m | 0/2 | 5/5 | 4/4 | 0 / 0 | 13,02 / 14,52 | 40,97 |

- 2 VU đạt 51,85%, 4,67 lượt 201/phút so với 48%, 4 ở D.2 và 100%, 5 ở baseline. [Ghép gần nhất theo thời gian](../../../tmp/agri221/sg-main3/timing-nearest.txt) khớp 13 expired sau 10s, lệch ≤62ms. Không có ID xuyên tầng. Toàn bài 103 full, 31 expired, 1 HTTP 503 sau 25,18s ở s3 phù hợp timeout backend. Chưa phân nguồn 305 HTTP 429.
- [Hồi phục](../../../tmp/agri221/sg-main3/analysis.txt) theo tag lúc bắt đầu request có 2 lần đầy hàng đợi rồi 6 lần 429, tiếp theo 12/12 thành công. 201 đầu sau khoảng 28,04s so với D.2 16,56s, ước theo login cuối. P95 phút cuối gấp 2,10 lần s1 với 4 mẫu. Inference trung vị 6,08 → 12,56s dù chờ tối đa 1,8ms ở phút cuối. Chưa xác định nguyên nhân inference chậm.
- 1.020/1.020 GET API đạt, không HTTP 500 hoặc timeout k6. [188 mẫu/container](../../../tmp/agri221/sg-main3/resources.csv), AI đỉnh 235,19% và 649,3 MiB, không OOM/restart. [Health và teardown](../../../tmp/agri221/sg-main3/http.txt) 2/2 Healthy, 70 DELETE 204, 4/4 remaining=0. [Worker](../../../tmp/agri221/sg-main3/worker.log) Deleted 50 → 20 → 0, pending/blocked 0. Snooze kết thúc 15:36:03. [Kiểm kê](../../../tmp/agri221/sg-main3/cleanup.json) sạch.

## 11. E.2–E.3 · Bằng chứng nghiệm thu ngày 16/12/2026

- AC #1 và #3 có bằng chứng tại §10. AC #2 bổ sung ảnh Google Cloud Console, Tomari Staging Overview 15:10–15:40 (+07), [CPU và RAM](../../../tmp/agri221/sg-main3/console-e1-1.jpg) và [disk, network, App/5xx và heartbeat](../../../tmp/agri221/sg-main3/console-e1-2.jpg). Dashboard có cả máy phát tải, App/5xx đếm log. [Policy #7](../../../tmp/agri221/sg-main1/policy7.txt) thuộc baseline. Artifact cục bộ ngoài Git.
- [Số liệu mọi Predict](../../../tmp/agri221/sg-main3/by-stage.csv) theo thứ tự s1 / s2 / s3 / s4 / rec_0_2m / rec_2_3m. P50 (ms) 6517 / 10649 / 18 / 15 / 6113 / 13018. P95 (ms) 6910 / 15150 / 10492 / 10156 / 13272 / 14524. Tỷ lệ 5xx (%) 0 / 48,15 / 27,75 / 26,97 / 12,50 / 0. Timeout k6 bằng 0. Toàn bài 135/510 HTTP 503 (26,47%), 305/510 HTTP 429 (59,80%). Cloudflare HTTP và firewall theo Ray ID ghi 289 rate limit, 2 edge khác, 13 origin, 1 chưa khớp.
- Đỉnh CPU Docker (%) / RAM (MiB) trong [188 mẫu mỗi dịch vụ](../../../tmp/agri221/sg-main3/resources.csv) gồm AI 235,19 / 649,3, backend 50,78 / 175,7, frontend 168,46 / 83,23, PostgreSQL 66,92 / 35,57, cloudflared 21,72 / 25,85. Không dùng đỉnh tức thời để suy ra số core cần cấp.
- Điểm gãy 2 VU. [Timing](../../../tmp/agri221/sg-main3/timing-nearest.txt) cho thấy 13 expired, inference trung vị 6,08 → 13,35s, phút cuối 12,56s dù chờ tối đa 1,8ms. [CPU cgroup](../../../tmp/agri221/sg-main3/vm.log) có throttling. Chưa chứng minh cạn burst. AGRI-228 còn chặn vì p95 phút cuối 14,52s so với 6,91s.
- Đề xuất cho bài đo Production riêng, chưa áp dụng. Thử AI_TIMEOUT_SECONDS=25, queue 10s và giữ mốc CPU / MiB của Staging cho lần đối chứng đầu (AI 1,5 / 1536, backend 1 / 512, frontend 1 / 384, PostgreSQL 1 / 512, cloudflared 0,5 / 128). Xác minh proxy và giới hạn thực trước khi đo. Không suy ra khả năng chịu tải Production.
- E.3 chỉ đọc. Staging e2-medium, asia-southeast1-a có e2-standard-2, IAM đủ stop/setMachineType/start và quota còn đủ. IP ngoài tạm, một pd-balanced 40 GB. Đề xuất backup mới trước khi stop, đổi loại trên cùng VM, start và kiểm tra dịch vụ. Rollback về e2-medium trên cùng đĩa. Tách kết quả theo loại máy, không quy cải thiện sau reboot riêng cho CPU.

## 12. E.4 · Nâng Staging ngày 16/12/2026 (+07)

- Backup manual bằng backup-postgres.sh lúc 15:57:11. pg_restore --list đạt, đọc lại R2 được 145.024 byte mã hóa khớp SHA-256 18aeccbe0fc438ba60a06986e79a37a5a01a7cc0ed66de7313134a3592f3a56a. Chưa thử restore. Receipt, cấu hình và before.json trên VM tại ~/.local/state/tomari-staging/agri221-e4-20261216/.
- Bắt đầu stop 15:57:34, cùng VM và đĩa, e2-medium → e2-standard-2 (2 vCPU, 8 GiB), RUNNING lúc 15:58:51. IP tạm đổi. Lúc Docker khởi động AI chưa sẵn sàng. Hai endpoint qua Cloudflare đều 200 Healthy lúc 16:00:02 và 16:00:20. Khoảng 148s từ lệnh stop đến lần xác minh đạt đầu tiên.
- Sau mốc cron 16:00, SHA a5ea5ddb, 5 ID container, image, environment, giới hạn, volume, cron và hash file cấu hình khớp trước nâng. Backend 25s, queue 10s, OMP/MKL 1, AI 1,5 CPU và 1,5 GiB. PostgreSQL sẵn sàng, 7 user, 12 prediction, 0 upload và 0 deletion chờ như trước. Không OOM hoặc restart ngoài lần boot. Không rollback. Chưa đo Predict trên máy mới.

## 13. E.5 · Singapore 16/12/2026 16:04:32–16:10:12 (+07)

[Preflight](../../../tmp/agri221/sg-e5/preflight.txt) e2-standard-2, SHA a5ea5ddb, cấu hình E.1. [Máy phát](../../../tmp/agri221/sg-e5/instance.json) e2-medium, asia-southeast1-b. [Script, fixture, k6 v2.4.0](../../../tmp/agri221/sg-e5/checksums-health.txt) khớp. [Một lượt](../../../tmp/agri221/sg-e5/generator.txt) CLI 60/120/120s, STAGE_SECONDS=60, gộp tag theo lúc bắt đầu request. s1 là phút đầu, s2+s3 là 2 VU, s4 và hai tag rec là hai phút hồi phục. Exit 0, 19 threshold đạt. VU thứ hai kết thúc vòng sau mốc giảm tải khoảng 11s.

| [Pha](../../../tmp/agri221/sg-e5/analysis.txt) | Predict 201 | p50 / p95 (s) | [Inference trung vị](../../../tmp/agri221/sg-e5/timing.txt) (s) | GET p95 (ms) |
|---|---:|---:|---:|---:|
| 1 VU đầu | 6/6 | 8,26 / 10,21 | 7,77 | 82,52 |
| 2 VU | 17/17 | 13,45 / 14,44 | 7,64 | 124,61 |
| Hồi phục phút 1 | 6/6 | 7,88 / 12,65 | 7,44 | 50,79 |
| Hồi phục phút 2 | 6/6 | 7,82 / 8,23 | 7,45 | 47,01 |

- So với §10, 2 VU từ 14/27 lên 17/17, hai lượt hoàn tất sau mốc hạ tải. Chờ tối đa 7,12s. [AI](../../../tmp/agri221/sg-e5/events.txt) completed 35, không full/expired. Ghép tuần tự theo thời gian, lệch tối đa 1,61s. 70/70 GET đạt. Không 429, 5xx, timeout, OOM hay restart. P95 đầu bài cao hơn E.1 (6,91s). Hồi phục 12/12 sau 2 VU. Chưa kiểm tra sau 4 VU như E.1.
- [Teardown](../../../tmp/agri221/sg-e5/http.txt) 35 DELETE 204, 4/4 remaining=0, health sau 2/2. [Worker](../../../tmp/agri221/sg-e5/worker.log) 35 → 0, pending/blocked 0. [Snooze](../../../tmp/agri221/sg-e5/snooze-end.txt) kết thúc 16:10:24. [Kiểm kê](../../../tmp/agri221/sg-e5/cleanup.json) sạch. Chờ duyệt E.6.

## 14. E.6 · Singapore 16/12/2026 16:16:17–16:32:02 (+07)

[Preflight](../../../tmp/agri221/sg-e6/preflight.txt) e2-standard-2, a5ea5ddb, cấu hình E.1. [Máy phát](../../../tmp/agri221/sg-e6/instance.json) e2-medium, asia-southeast1-b. [Checksum và k6 v2.4.0](../../../tmp/agri221/sg-e6/checksums-health.txt) khớp, 19 threshold đạt. [Đúng một lượt](../../../tmp/agri221/sg-e6/generator.txt) theo script gốc 1→2→3→4→1 VU × 180s, exit 0. Phân bậc theo lúc bắt đầu request.

| [Bậc](../../../tmp/agri221/sg-e6/analysis.txt) | 201/tổng | 503 / 429 | p50 / p95 mọi Predict (ms) | p95 thành công (ms) | GET p95 (ms) |
|---|---:|---:|---:|---:|---:|
| s1 | 20/20 | 0 / 0 | 7861 / 8238 | 8238,322 | 49,85 |
| s2 | 25/25 | 0 / 0 | 13470 / 14486 | 14486,292 | 63,03 |
| s3 | 21/177 | 40 / 116 | 14 / 14024 | 15441,829 | 48,45 |
| s4 | 23/274 | 58 / 193 | 12 / 9256 | 15778,781 | 49,45 |
| rec_0_2m | 11/22 | 4 / 7 | 3659 / 8405 | 8459,406 | 40,96 |
| rec_2_3m | 7/7 | 0 / 0 | 7783 / 8240 | 8240,347 | 37,50 |

- 2 VU đạt 100%, p95 201 là 14,49s so với E.1 14/27 và 16,09s, E.5 17/17 và 14,44s. [Inference](../../../tmp/agri221/sg-e6/timing.txt) trung vị 7,49s, chờ tối đa 6,23s. Ghép theo thứ tự thời gian, lệch tối đa 772ms. Quá tải từ 3 VU. [AI](../../../tmp/agri221/sg-e6/events.txt) ghi 107 completed, 102 full, 0 expired. HTTP 503 chiếm 102/525 (19,43%), tối đa 252,1ms. 316/525 HTTP 429 (60,19%). Đối chiếu Cloudflare HTTP và firewall theo Ray ID ghi 304 rate limit, 4 edge khác, 8 origin. Không 500 hoặc timeout k6. GET 1050/1050.
- [Sau 4 VU](../../../tmp/agri221/sg-e6/http.txt), VU thực về 1 sau khoảng 16s. Lỗi cuối +17,5s, 201 đầu +27,2s rồi thành công liên tiếp đủ 18 lượt, tính từ mốc hạ tải ước theo login cuối. E.1 hồi phục 12/20, p95 phút cuối 14,52s so với 6,91s đầu. E.5 hồi phục 12/12 sau 2 VU. E.6 hồi phục 18/29, phút cuối cao hơn đầu 2,025ms (+0,025%, 7 so với 20 mẫu). Chênh lệch này đã được chấp nhận riêng cho E.6.
- [189 mẫu/container](../../../tmp/agri221/sg-e6/vm.log) đỉnh CPU % / RAM MiB gồm AI 147,97 / 820,3, backend 36,09 / 247,1, frontend 46,91 / 135,4, PostgreSQL 33,60 / 61,98, cloudflared 2,69 / 43,68. Không OOM/restart. Hai health đạt trước và sau. 107 DELETE 204, 4/4 remaining=0. [Worker](../../../tmp/agri221/sg-e6/worker.log) 50 → 50 → 7 → 0, pending/blocked 0. [Snooze](../../../tmp/agri221/sg-e6/snooze-end.txt) kết thúc 16:32:15. [Kiểm kê](../../../tmp/agri221/sg-e6/cleanup.json) sạch.

## 15. Hồ sơ nghiệm thu E.6 · 16/12/2026

[Báo cáo HTML offline](e6/report.html) · [CSV theo bậc](e6/stages.csv) · [JSON tổng hợp](e6/summary.json) · [Dashboard CPU/RAM](e6/dashboard_resources.jpg) · [Dashboard lỗi và heartbeat](e6/dashboard_errors.jpg)

- [Kịch bản](../../../tools/perf/staging_load_test.js) trên e2-standard-2, SHA a5ea5ddb. 1.575 request trong 900 giây (1,75 request/s), cộng 119 request ngoài kịch bản. Predict thành công 107/525 (20,38%), 316 HTTP 429, 102 HTTP 503, 0 timeout. GET đạt 1.050/1.050.
- 2 VU đạt 25/25 (8,33 lượt thành công/phút), quá tải từ 3 VU. Đủ bằng chứng AC 1–3 của AGRI-221. Đã duyệt kết quả hồi phục trong 2 phút. P95 phút cuối 8.240,347 ms (7 mẫu) so với 8.238,322 ms đầu bài (20 mẫu), cao hơn 2,025 ms. Mức chênh lệch được chấp nhận riêng cho E.6, không thay đổi ngưỡng k6.
- Ảnh Console từ 16:16:17 đến 16:32:03 UTC+7 bao phủ cả lượt chạy. Chỉ đưa bản tổng hợp và ảnh đã giới hạn vùng hiển thị vào hồ sơ. HTML tự chứa, in A4 hai trang.
