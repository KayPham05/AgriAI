# AGRI-222 — DINOv2-Base KD Default Inference Model

[Model · lịch sử PR #119](#key-configuration--artifact-summary) · [Production Performance Test](#production-performance-test)

- **Status:** PR #119 open (`AGRI-222-model-version`); review items addressed (60-image independent fixtures + Top-3 reference + real-checkpoint `799×1`/`1×799` test + CI `compose-smoke` `modelVersion` assertion + full repo docs sync)
- **Branch:** `AGRI-222-model-version` (from `main` @ `c913bb1`)
- **Default Model:** `dinov2-base-kd` (`AGRIVISION_MODEL_VERSION=dinov2-base-kd`)
- **Rollback Model:** `gsmocnn-v8` (`AGRIVISION_MODEL_VERSION=gsmocnn-v8`)

## Key Configuration & Artifact Summary

| Item | Value |
|---|---|
| Architecture | `Dinov2BaseKdNet` (`ViTFoundationV9_1`, `vit_base_patch14_reg4_dinov2.lvd142m`, `use_cosine=True`) |
| Input preprocessing | `392×392` `AspectPadResize` (fill `(124, 116, 104)`), ImageNet mean/std |
| Inference math | 2× horizontal flip TTA, `PLANT_GATE_WEIGHT=1.6`, `tau_plant=0.7` |
| Checkpoint path | `ai/models/checkpoints/dino_base_kd/dinov2_base_kd.pth` |
| HuggingFace source | `FOEHT/dinov2_base_kd` @ `11a3a387dabad379d7d336c68ac846ec7a0f3252` |
| Pinned SHA-256 | `255c75d9e26e932580259f45903e03abf3703f59fd6019fbc9445239b7b7e5b4` |
| Training summary metrics (`dinov2_base_kd_summary.json`) | `v10_test_acc = 0.99257`, `v10_test_f1 = 0.99115`, `v9_5349_acc = 0.9942`, `hard_neg_rejection = 0.93333` |

## Verification Summary (2026-12-10)

| Check | Result |
|---|---|
| `unittest ai.tests.unit.inference.test_dinov2_base_kd ai.tests.integration.test_inference_service` | 25/25 PASS (`1.930s`) |
| `unittest ai.tests.checkpoint.test_dinov2_base_kd_checkpoint` | 6/6 PASS (`29.866s`, 60 independent JPEG fixtures in `fixtures/dinov2_base_kd_demo/`: 41/50 tomato across 10 classes all >= 3/5; 10/10 hard negatives `422` >= 8/10; Top-3 reference probabilities on 12 canonical fixtures; real-checkpoint `799×1`/`1×799` PNGs `422`; env `AGRIVISION_SMOKE_DIR`) |
| `docker compose build ai-service` + `docker compose up -d --wait` | 4/4 containers `healthy` (`postgres`, `ai-service`, `backend`, `frontend`) |
| Live Docker `/v1/predictions` (`ca_chua_chay_la_som.jpg`) | `200`, `modelVersion: "dinov2-base-kd"`, `Ca_chua / Chay_la_som` (`97.59%`, `3115.91 ms`) |
| Live Docker `/predict` (`rice-leaf-cutout.png`) | `422 UNSUPPORTED_SPECIES` |

## Fixture Sources, License & Threshold Rationale

- **Sources & license (`ai/tests/checkpoint/fixtures/dinov2_base_kd_demo/`):**
  - **Publicly tracked in repo (2 images + `ATTRIBUTION.md`):** `09_plantdoc_hn1.jpg`, `10_plantdoc_hn2.jpg` from PlantDoc (Singh et al., 2020, **CC BY 4.0**).
  - **Private archive (kept out of public Git, `.gitignore` protected):** 58 field-crawled JPEGs (50 tomato from `01_handcraw_98` + 8 field hard negatives from `03_tomato2_60` / `02_argivision_test_vn`), hosted in private Hugging Face dataset `FOEHT/agrivision-dinov2-smoke-fixtures` @ `10aeb71732e5bde9db7841591527194e48113e01` (SHA-256 `79daed9fdad81ed28675555b5017c44acda1bc35a7328e7dd8eb05967b04ec79`) and downloaded via `.github/scripts/download_dinov2_smoke_fixtures.sh` in CI job `ai-checkpoint-tests` (gated by `dorny/paths-filter` and wired into `ci-gate`).
- **Why `41/50 (82%)` differs from `v10_test_acc = 0.99257` & why `>= 3/5`:**
  - `v10_test_acc = 0.99257` is measured on the in-distribution `V10 Test` split (`5,656` lab + field images).
  - The 50 fixture images are strictly out-of-distribution blind field photos (where full 437-image blind benchmark `all_test` measures `82.76%` tomato disease accuracy after the plant gate, with visual overlap among `Septoria` / `Bacterial Spot` / `Target Spot`).
  - `>= 3/5` per class acts as a coarse regression gate against preprocessing/loading regressions, complemented by `REFERENCE_TOP_THREE` (exact Top-3 indices + probabilities within `1e-3` on 12 canonical fixtures).

## Source & Documentation Paths

- Network: `ai/networks/dinov2_base_kd.py`
- Predictor & API selector: `ai/service/dinov2_base_kd.py`, `ai/service/app.py`, `ai/service/gsmocnn_v8.py`
- Tests: `ai/tests/unit/inference/test_dinov2_base_kd.py`, `ai/tests/checkpoint/test_dinov2_base_kd_checkpoint.py`, `ai/tests/integration/test_inference_service.py`, `ai/tests/checkpoint/test_real_checkpoint.py`
- Docker & Scripts: `docker-compose.yml`, `ai/Dockerfile`, `.env.example`, `.github/scripts/download_dinov2_base_kd.sh`
- Setup guide: `docs/notes/dinov2_base_kd_setup_guide.md`
- Task log: `docs/task-logs/AGRI-222/AGRI-222-model-version.md`

## Production Performance Test

**17–18/12/2026 (+07) · Production v1.1.0 · `debdc25c4fa315853a35c430589ae75c110c62ad`**

Cửa sổ riêng trước khi mở cho người dùng thật. Đích `tomari-prod-vm`, e2-standard-2, DINOv2-Base KD. Máy phát e2-medium Singapore qua Cloudflare. Giữ WAF và [k6 AGRI-221](../../../tools/perf/staging_load_test.js) blob `4b53f41002df40202fa18ef36e8fec6f237bb034`. [Plan và CLI](../../plans/AGRI-222-production-performance-test-plan.md) · [Nhật ký](../../task-logs/AGRI-222/AGRI-222-production-performance-test.md)

**4/4 AC đạt theo phạm vi Jira. RAM PostgreSQL tăng trong Soak, chưa đạt ngưỡng ổn định.** AC3 dựa trên Load với cấu hình tương đương. Production dùng timeout AI 20s từ 10:57 ngày 18/12. Ở timeout 15s, Load tăng dần đạt 27/27 ở 2 VU, xác nhận khởi chạy đồng thời chỉ đạt 25/26. Một VU chạy ổn với một ảnh cố định và hai GET mỗi vòng. Từ 3 VU, AI từ chối khi hàng chờ đầy. WAF tiếp tục giảm tải đến origin. Không quy đổi trực tiếp VU sang số người dùng.

[Fixture](../../../ai/tests/checkpoint/fixtures/gsmocnn_v8_demo/ca_chua_chay_la_som.jpg) SHA-256 `f84289e08749a6ff35678bbf3a440d9ac9b2948d57cba2a72cafcece4f64e478`. k6 v2.4.0, giờ CSV theo UTC ngày 17/12/2026, riêng `ac3_20s` ngày 18/12/2026.

### Báo cáo HTML ngoại tuyến

- [Dashboard tổng hợp](performance-report.html) đối chiếu các kịch bản, tài nguyên, chi phí và AC. Xem [số liệu tổng hợp và PostgreSQL theo thời gian](perf/summary.json).
- [k6 replay](k6-replay.html) cho phép chọn và tải HTML từng lượt do Grafana k6-web-dashboard v0.8.1 xuất. Có 7 lượt gồm Load (chứa Stress), Spike, Cold start, Soak bị ngắt, Soak 2 giờ và hai lượt xác nhận 15s, 20s.

**Cách dựng lại.** Trên bản sao `points.ndjson` đã lọc của từng lượt, bổ sung kiểu và đơn vị của 15 metric cùng mốc kết thúc để ghi hết khoảng cuối. Dùng `aggregate` theo khoảng 5 giây (Cold start 1 giây), bổ sung tên các phép thống kê và căn cột theo metric có mặt trong từng khoảng. Dùng `replay --export` cho từng lượt rồi nhúng 7 HTML vào một file chọn lượt. [Lệnh xuất trực tiếp và replay](../../../.agents/commands/performance.md#export-k6-html).

**Giới hạn.** Đây là bản dựng lại sau kiểm thử. Thiếu dữ liệu để khôi phục threshold gốc và replay Smoke riêng. Tổng HTTP gồm cả setup, teardown và GET, nên không dùng thay cho số Predict hoặc kết luận AC. Các file điểm đo và sự kiện trung gian chỉ lưu cục bộ. Riêng `summary.json` không đủ để dựng lại biểu đồ theo thời gian.

### Tổng hợp các kịch bản

Mỗi dòng tính trực tiếp từ các request của kịch bản, không lấy trung bình các phân vị từng bậc. Stress là phần 3–4 VU trong Load, không phải lượt chạy riêng. 503 và 429 chỉ tính Predict. Timeout k6 gồm cả GET. N/A khi ít hơn 100 mẫu cho p99.

| Kịch bản | 201/n | 503 / 429 | Predict p50 / p95 / p99 (ms) | GET 200/n | GET p95 (ms) | Timeout k6 |
|---|---:|---:|---:|---:|---:|---:|
| Smoke | 2/2 | 0 / 0 | 8351,201 / 9095,865 / N/A | 4/4 | 59,270 | 0 |
| Load | 104/523 | 104 / 315 | 21,071 / 13155,195 / 14981,107 | 1046/1046 | 93,178 | 0 |
| Stress · 3–4 VU | 42/459 | 102 / 315 | 17,415 / 13187,012 / 15033,374 | 918/918 | 86,635 | 0 |
| Spike | 47/216 | 25 / 144 | 16,622 / 8830,014 / 14184,485 | 432/432 | 89,058 | 0 |
| Cold start | 1/1 | 0 / 0 | 14094,685 / 14094,685 / N/A | 2/2 | 84,718 | 0 |
| Soak bị ngắt | 429/429 | 0 / 0 | 7333,376 / 8000,645 / 10260,255 | 857/858 | 81,739 | 1 |
| Soak 2 giờ | 758/758 | 0 / 0 | 7622,475 / 8140,595 / 8449,284 | 1516/1516 | 203,221 | 0 |
| Xác nhận 15s | 25/26 | 1 / 0 | 12733,105 / 14013,762 / N/A | 52/52 | 74,524 | 0 |
| Thử 20s | 26/26 | 0 / 0 | 12686,373 / 13805,163 / N/A | 52/52 | 84,456 | 0 |

Smoke chạy 1 VU × 2 vòng. Phần Stress đạt 42/459, tỷ lệ 503 là 22,22% và 429 là 68,63%. Soak bị ngắt được báo riêng. [Chi phí](perf/cost.csv) ước tính cho cả bốn máy phát là **0,25371 USD** trước thuế. Chi phí thực thu N/A.

### Load và đối chiếu [Staging E.6](../AGRI-221/e6/stages.csv)

Mỗi cặp theo thứ tự Staging / Production. Latency tính bằng ms. [CSV theo bậc](perf/stages.csv) tách riêng 201, tỷ lệ lỗi, thông lượng và từng GET. p99 chỉ báo khi tập có ≥100 mẫu.

| VU | 201/n | 503 | 429 | p50 | p95 | p95 riêng 201 | GET p95 |
|---|---|---|---|---|---|---|---|
| 1 | 20/20 · 16/16 | 0 / 0 | 0 / 0 | 7861 / 10030 | 8238 / 10571 | 8238 / 10571 | 50 / 123 |
| 2 | 25/25 · 27/27 | 0 / 0 | 0 / 0 | 13470 / 12642 | 14486 / 13179 | 14486 / 13179 | 63 / 77 |
| 3 | 21/177 · 19/184 | 40 / 47 | 116 / 118 | 14 / 16 | 14024 / 13957 | 15442 / 15168 | 48 / 56 |
| 4 | 23/274 · 23/275 | 58 / 55 | 193 / 197 | 12 / 18 | 9256 / 8680 | 15779 / 14865 | 49 / 97 |
| Về 1, 0–120s | 11/22 · 13/15 | 4 / 2 | 7 / 0 | 3659 / 7348 | 8405 / 10143 | 8459 / 10669 | 41 / 239 |
| Về 1, 120–180s | 7/7 · 6/6 | 0 / 0 | 0 / 0 | 7784 / 7431 | 8240 / 7667 | 8240 / 7667 | 38 / 61 |

- B = 3 ở cả hai môi trường. Staging 107/525 thành công, 19,43% 503 và 60,19% 429. Production 104/523, 19,89% 503 và 60,23% 429. Cả hai 0 timeout k6, mọi GET 200. p99 Production 15.076 và 14.842 ms ở 3 và 4 VU. 429 nhanh kéo thấp p50.
- Production có 503 đầu ở +360,16s, trước 429 ở +372,41s. Trong 208 POST tới AI, 102 bị từ chối, 2 vượt timeout backend 15s đã tính trong 503. Chờ hàng đợi cao nhất trong các lượt AI hoàn tất là 8,18s. Cloudflare Adaptive ước tính 310 phản hồi 429 tại edge và 11 tại origin, Security Events trả 300 mẫu rate limit. Thiếu Ray ID từng request nên chưa tách chính xác 315 lượt 429.
- Spike 1→6→1 VU trong 180/60/180s. Toàn bài 47/216 thành công, 25 lượt 503, 144 lượt 429, 432 GET 200. Riêng phút 6 VU có 8/169 thành công, p99 chung 14.788 ms. AI báo đầy 25 lần, Security Events có 140 mẫu. Hai cảnh báo 5xx Load và Spike đóng lúc 20:11 và 20:33.
- Hồi phục đo từ lịch hạ tải. E.6 về 1 VU sau ~16s, 201 đầu +27,2s, ngoại lệ p95 phút cuối +2,025 ms. Production dùng cửa sổ 60s đầu đạt §4, không tái lỗi. 201 đầu có thể thuộc vòng trước khi hạ tải.

| Bài | Về 1 VU | 201 đầu | Lỗi cuối | Đạt sau | n | p95 / nền (ms) | GET p95 (ms) | Chuỗi 201 cuối |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Load | 13,93s | 4,50s | 2,49s | 78,43s | 6 | 8423 / 10571 | 331 | 21 |
| Spike | 10,31s | 1,59s | 11,81s | 81,81s | 6 | 7520 / 8235 | 160 | 18 |

Spike đạt ngưỡng trong 120s. Phút cuối p95 9.486 ms lại cao hơn nền. Mốc scenario ước tính từ thời điểm kết thúc Predict đầu trừ duration, VU lấy mẫu khoảng 1s. Giữ tag cho Load, các bài khác phân theo thời gian bắt đầu, gồm GET cuối vòng đang chạy.

### Đối chiếu theo từng pha

k6 phân pha theo lúc gửi. Backend và AI đếm theo thời điểm ghi từng sự kiện, lấy mốc bắt đầu từ Predict đầu tiên. Yêu cầu có thể hoàn tất ở pha sau. Pha cuối gồm phần xử lý còn lại. Một timeout backend vẫn có thể được AI xử lý xong. Không cộng các cột để tính tổng request. N/A ở Cloudflare (qua/chặn) và backend (nhận) do thiếu Ray ID và số đếm đầy đủ theo pha. 429 là số k6 nhận, chưa thể quy hết cho Cloudflare.

| Pha | k6 POST | 429 | Cloudflare | Backend nhận | Gửi AI | AI xong | AI đầy | Timeout backend |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Load 1 | 16 | 0 | N/A | N/A | 16 | 15 | 0 | 0 |
| Load 2 | 27 | 0 | N/A | N/A | 27 | 26 | 0 | 0 |
| Load 3 | 184 | 118 | N/A | N/A | 66 | 21 | 46 | 1 |
| Load 4 | 275 | 197 | N/A | N/A | 78 | 23 | 54 | 1 |
| Load hạ 0–120s | 15 | 0 | N/A | N/A | 15 | 14 | 2 | 0 |
| Load hạ 120–180s | 6 | 0 | N/A | N/A | 6 | 7 | 0 | 0 |
| Spike 1 | 21 | 0 | N/A | N/A | 21 | 20 | 0 | 0 |
| Spike 6 | 169 | 137 | N/A | N/A | 32 | 7 | 24 | 0 |
| Spike hạ 0–120s | 20 | 7 | N/A | N/A | 13 | 14 | 1 | 0 |
| Spike hạ 120–180s | 6 | 0 | N/A | N/A | 6 | 6 | 0 | 0 |

[CSV theo pha](perf/stages.csv) có thêm RPS, Cold start, 12 khoảng Soak và hai lượt xác nhận.

### Cold start và Soak

- Restart riêng AI lúc 20:30:21,177. Startup xong sau 16,13s, thấy healthy sau 21,78s, Predict đầu 201 mất 14,095s. Từ restart đến 201 là 64,76s gồm cả chờ và setup. Đúng một inference, không warm-up. Có một 503 health/deps lúc restart.
- Lượt 20:34 bị dừng an toàn lúc 21:39:40. 429 Predict 201, 857 GET 200 và 1 GET plants timeout 60s (k6 1050), 428 vòng hoàn tất, 1 ngắt. Thiếu dấu vết vào controller ở thời điểm đó. GET me kế tiếp 200, kiểm tra plants lại 200. Chưa xác định nguyên nhân. Dọn và hoàn nguyên riêng.
- **Lượt độc lập 21:47:20–23:47:20, 1 VU liên tục 7.200s**. 758 vòng, 0 ngắt, 6,32 lượt 201/phút. Predict p50/p95/p99 = 7622/8141/8449 ms. GET p95 203 ms. Không 429. 5xx hoặc timeout 0/758 Predict và 0/2.274 tổng, cả 12 khoảng 10 phút đều 0%. Cloudflare ghi nhận mẫu 499/520 trên tuyến health riêng, ngoài k6. Không có cảnh báo mở lúc kiểm tra.
- [RAM và log từng 10 phút](perf/soak.csv) theo giây, log mỗi phút. Trung vị đầu → cuối (MiB) AI 651,9 → 651,8, backend 131,3 → 128,9, frontend 149,3 → 150,2, cloudflared 40,01 → 40,40, PostgreSQL 58,4 → 70,86. **Chưa đạt tiêu chí RAM không tăng dần** ở PostgreSQL khi dữ liệu tích lũy. Chưa đủ bằng chứng kết luận leak. Log đỉnh backend 29.905.171 byte, tối đa 3 file, nằm trong `json-file 10m × 3` tại các mẫu.

Sau dọn, PostgreSQL về 65,46 MiB rồi 63,30 MiB. Cgroup anon giảm 13,73 → 7,31 MiB, shmem 26,05 → 26,87 MiB. Cache và dữ liệu có thể góp phần. Cần theo dõi ở cùng kích thước dữ liệu để phân biệt.

Guard API kiểm tra lại lúc 11:21–11:22 (+07) ngày 18/12 trên cùng tiến trình PostgreSQL. Docker ghi 64 MiB, anon 5,41 MiB, shmem 26,88 MiB và active_file 26,57 MiB. Chưa thấy bằng chứng rò rỉ kéo dài. Mẫu sau dọn không xác định được phần tăng do cache trong hai giờ đo.

### Tài nguyên, cấu hình và xác nhận

Đỉnh Docker CPU % / RAM MiB, 100% tương ứng một vCPU. [Chi tiết từng bài](perf/resources.csv) · [Host, máy phát, PostgreSQL, giờ UTC gồm setup và teardown](perf/runs.csv)

| Dịch vụ | E.6 | Load Production | Xác nhận 15s | Xác nhận 20s | Giới hạn Production trước và sau |
|---|---|---|---|---|---|
| AI | 147,97 / 820,3 | 182,83 / 820,2 | 180,32 / 667 | 169,11 / 667,8 | 2.560 MiB |
| Backend | 36,09 / 247,1 | 116,02 / 244,7 | 117,77 / 159,2 | 119,35 / 151,5 | Theo host |
| Frontend | 46,91 / 135,4 | 65,15 / 156,7 | 45,52 / 172,3 | 46,78 / 216,5 | Theo host |
| PostgreSQL | 33,60 / 61,98 | 40,31 / 64,15 | 24,94 / 75,71 | 24,52 / 76,93 | Theo host |
| Cloudflared | 2,69 / 43,68 | 5,04 / 45,07 | 2,93 / 41,31 | 3,00 / 41,37 | Theo host |

- Cả 5 dùng chung 2 vCPU, không cap CPU riêng, không thấy throttling. Host đạt 100% CPU, RAM đỉnh 1.776 MiB trên 7,75 GiB. Giữ RAM và CPU hiện hành. E.6 giới hạn AI 1,5 CPU, 1.536 MiB và timeout 25s. Khác cấu hình và mạng nên không suy ra quan hệ nhân quả.
- PostgreSQL đỉnh 3/100 client ngoài observer. Lấy mẫu khoảng 1s, active cao nhất 263 ms, không quan sát thấy truy vấn >500 ms. Log chậm tắt, có thể bỏ sót giữa mẫu. CPU máy phát đỉnh 5,5%, RAM khả dụng ≥3.426 MiB.
- **Xác nhận 2 VU × 180s với 15s thất bại**. p95 Predict 14.014 ms, GET 52/52 p95 75 ms. Một 503/26 (3,85%) vượt ngưỡng 1%, k6 exit 99. Hai dispatch lúc 23:55:08,122. Backend timeout lúc 23:55:23,207. AI hoàn tất lượt thứ hai lúc 23:55:25,037 sau khi chờ 7,51s. 26 AI hoàn tất, 25 insert. Ở lượt này, `AI_TIMEOUT_SECONDS=15` → `AiService__TimeoutSeconds=15`.
- [Ba lần timeout backend](perf/timeouts.csv) được nhóm theo cụm log cách nhau dưới 1s. AI ghi nhận hoàn tất kế tiếp sau 570 và 1.496 ms trong Load, 1.830 ms trong bài xác nhận. Đây là đối chiếu theo thời gian, thiếu ID để ghép từng request.
- Hai POST đầu bậc 2 của Load cách nhau khoảng 5,02s theo k6. Trong bài xác nhận, chúng cách nhau khoảng 2,45 ms, backend ghi hai dispatch cùng mili giây. Đây là khác biệt về thời điểm đến. Chưa thể suy ra chỉ cần tăng timeout là đạt.
- Đối chiếu tĩnh tại `debdc25c` cho thấy [backend](../../../backend/src/AgriVision.Infrastructure/DependencyInjection.cs#L91) đặt timeout AI 15s, [Next.js rewrite](../../../frontend/next.config.ts) dùng mặc định 30s theo Next 16.4.5 cục bộ (`dist/server/lib/router-utils/proxy-request.js:37`), k6 POST 35s, [XHR web](../../../frontend/src/services/predictionApi.ts#L327) 60s. Chưa đo giới hạn proxy thực tế trên VM. Chờ lâu hơn không tăng năng lực CPU.

### AC3 · Thử 20 giây ngày 18/12

**PASS bài xác nhận tạm thời.** Một lượt `--vus 2 --duration 180s` từ 10:38:54 (+07), giữ nguyên CPU/RAM, quota 100, WAF, SHA và fixture. So sánh hai lượt khởi chạy đồng thời.

| Timeout | Predict 201 | 503 | p50 / p95 Predict (ms) | GET 200 | p95 GET (ms) | k6 exit |
|---|---|---|---|---|---|---|
| 15s | 25/26 | 1 | 12733 / 14014 | 52/52 | 75 | 99 |
| 20s | 26/26 | 0 | 12686 / 13805 | 52/52 | 84 | 0 |

- Hai dispatch đầu cách nhau 1 ms. AI chờ tối đa 8,51s, lần hoàn tất thứ hai sau khoảng 17,55s tính từ dispatch. Predict lâu nhất 18,397s. Không 429, timeout hay vòng bị ngắt. CPU host đỉnh 98,85%, AI 169,11% và 667,8 MiB. Chỉ 26 mẫu, chưa đủ báo p99 hoặc cam kết tải dài hạn 2 VU.
- Kết thúc bài thử, đã hoàn nguyên 15s theo duyệt. Health 200/200, 0 OOM, 0 restart ngoài kế hoạch, 0 cảnh báo mở. Dọn thêm 26 prediction và 26 object R2, còn nguyên 24 object ngoài bài. Sau lượt này có 6 tài khoản QA, 34 phiên chưa hết hạn.
- Máy phát riêng tồn tại 441 giây tính từ yêu cầu tạo đến khi xóa xong. Monitoring ghi 3.443.547 byte gửi tới 10:43, có thể thiếu 45 giây cuối. Chi phí ước tính 0,00631 USD trước thuế, trần 0,10 USD. Đã xóa VM, đĩa, IP và firewall.

### AC3 · Cấu hình chính thức ngày 18/12 (+07)

[Đối soát cấu hình và QA](perf/production-verification.json) · Chỉ đổi `AI_TIMEOUT_SECONDS=20` trong môi trường Production quyền 600. Không phát hành phiên bản mới.

- **10:37–10:43** Áp dụng 20s tạm thời, sau đó chạy `ac3_20s` lúc 10:38:54. Cả 26 Predict và 52 GET đạt. Đã trả về 15s trước khi được duyệt áp dụng lâu dài.
- **10:57–11:00** Recreate riêng backend `277f4bd8` → `9f8c96d3`. Giữ nguyên 5 image, CPU/RAM, model và SHA. Bốn dịch vụ còn lại giữ ID và thời điểm khởi động. Hash Compose backend chuyển từ `51fe1e4e…` sang `f2ac4555…`, khớp hash tính lại bằng override của bài thử. So sánh cấu hình kết xuất của cả 5 dịch vụ xác nhận chỉ đổi timeout.
- **Kiểm tra sau khi lưu** Hai health 200 trước và sau một POST khách dùng fixture chuẩn. HTTP 200 sau 8,576s, đúng nhãn `Ca_chua___Chay_la_som`, AI hoàn tất một lượt. Không lưu lịch sử, không ghi R2. DB 16 tài khoản, 9 prediction và 9 ảnh, 0 job. Tập 24 object ngoài bài giữ nguyên. Không kích hoạt rollback. Đã gỡ timer và bản sao tạm, lock rảnh, 0 cảnh báo đang mở.
- **Phạm vi bằng chứng** Dùng lại Load đã đạt sau lần áp dụng 20s đầu tiên vì cấu hình hiệu lực tương đương. Không có bài Load mới trên container chính thức. Log khởi động thiếu `libgssapi_krb5.so.2` cũng xuất hiện trước thay đổi. Không quan sát thấy lỗi tương tự sau khởi động trong cửa sổ xác minh.

### Đối soát và kết luận

| AC | Kết quả | Bằng chứng |
|---|---|---|
| 1 | PASS | Đủ Load, Spike, Cold và Soak 2 giờ trên Production trước mở cửa |
| 2 | PASS về báo cáo | Đủ bảng so sánh và chỉ số bổ sung. Xu hướng RAM PostgreSQL chưa đạt tiêu chí |
| 3 | PASS theo cấu hình tương đương | Load 2 VU × 180s sau khi đặt 20s tạm đạt 26/26. Cùng SHA, CPU/RAM và hash Compose tái dựng. Sau khi lưu 20s chỉ kiểm tra health và một Predict khách 200, không lặp Load |
| 4 | PASS | Không ghi nhận OOM/restart ngoài kế hoạch, dữ liệu performance đã sạch |

- [Đối soát](perf/cleanup.csv) gồm cả Smoke và Soak bị ngắt. 1.366 prediction đã dọn trong đợt đầu, cộng 26 của lượt 20s thành 1.392. Lúc 00:00 ngày 18/12, DB còn 16 tài khoản, 9 prediction, 9 ảnh, 0 upload/job chờ. R2 `users/` còn nguyên 24 object theo khóa và ETag, 9 ảnh live HEAD 200. Tại 00:00 có 30 phiên QA chưa hết hạn, sau bài 20s có 34. Không xóa tài khoản hoặc thu hồi phiên ngoài phạm vi.
- Restart AI chủ động một lần. Hai lượt nâng quota 100 → 1.300 và hai lần hoàn nguyên riêng backend ghi ở nhật ký. Kiểm tra cuối 5 RestartCount bằng 0, OOMKilled false, health 200/200, 0 cảnh báo mở. Dựa trên mẫu và StartedAt, lịch sử Docker events có giới hạn.
- Đã xóa máy phát, đĩa, IPv4 tạm và firewall. [Tổng chi phí ước tính](perf/cost.csv) cho 4 máy phát là **0,25371 USD** trước thuế, gồm 0,2474 USD cho 3 đợt đầu và 0,00631 USD cho lượt `ac3_20s`. Ba đợt đầu gồm Smoke 0,02401 USD, Load 0,02417 USD và gói Spike đến xác nhận 15s 0,19922 USD (trần riêng 0,35 USD). Theo §2A.1, tính thời gian từ khi yêu cầu tạo đến khi xóa xong theo Cloud Audit Logs × 0,04833 USD/giờ, cộng lưu lượng gửi theo Cloud Monitoring × 0,12 USD/GiB. Lưu lượng gồm IAP. Chưa có hóa đơn để xác nhận số tiền thực thu, chưa tính chi phí dịch vụ khác.
