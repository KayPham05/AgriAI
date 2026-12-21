# AGRI-222 · Nghiệm thu hiệu năng Production trước khi mở traffic

**18/12/2026 · Đã đo và dọn xong. 4/4 AC đạt theo phạm vi Jira. RAM PostgreSQL tăng trong Soak, chưa đạt ngưỡng ổn định. Timeout AI chính thức 20s, giữ CPU/RAM và image.** [Jira AGRI-222](https://phamtan.atlassian.net/browse/AGRI-222) · [k6 gốc](../../tools/perf/staging_load_test.js) · [AGRI-221 §14–15](../reports/AGRI-221/README.md) · [AGRI-226](../reports/AGRI-226/README.md).

Production chạy `v1.1.0` chứa AGRI-228. [Dashboard HTML offline](../reports/AGRI-222/performance-report.html) · [Kết quả và bằng chứng](../reports/AGRI-222/README.md#production-performance-test) · [Nhật ký riêng](../task-logs/AGRI-222/AGRI-222-production-performance-test.md). WAF, rate limit và logic k6 giữ nguyên. Quota 100 ảnh/user, chỉ nâng tạm lên 1.300 trong Soak.

| AC | Điều kiện để đánh dấu đạt | Bằng chứng |
|---|---|---|
| 1 | Trước khi mở cho người dùng thật, chạy đúng script AGRI-221 trên đích `tomari-prod-vm`, đủ Load, Spike, cold start và Soak 2 giờ liên tục (Jira cho phép 2–4 giờ) | Xác nhận chưa mở, SHA ứng dụng, checksum script/ảnh, profile và VU thực, thời gian từng lượt |
| 2 | [README AGRI-222](../reports/AGRI-222/README.md) có bảng Staging ↔ Production và mọi chỉ số bổ sung ở §4 | Bảng theo bậc, biểu đồ/tệp tổng hợp đã lọc, lý do từng số thiếu |
| 3 | Chốt và áp dụng CPU/RAM cùng `AI_TIMEOUT_SECONDS`, xác nhận lại một bậc ngắn | Cấu hình trước/sau, giá trị hiệu lực và kết quả cùng bậc |
| 4 | Không OOM/restart ngoài dự kiến, không còn prediction và ảnh R2 của lượt thử | ID, sự kiện, restart, đối soát API → DB → R2 sau từng lượt, kể cả khi dừng sớm |

## 1. Kiểm tra ban đầu và điều kiện trước khi đo

### 1.1. Đã có người dùng thật chưa?

**Xác nhận ngày 17/12/2026 (+07).** Production chưa mở cho người dùng thật. Người phụ trách xác nhận toàn bộ hoạt động dưới đây là QA nội bộ. Không dùng lại 6 tài khoản hiện hữu cho k6.

- Ngày 16/12, từ mốc 4 tài khoản/5 prediction, có thêm 2 Predict 201 lúc 23:21 và 23:25, thêm 1 tài khoản Google lúc 23:24 và 3 DELETE 204 lúc 23:33. Hai backup trước migration và trước promote đều có 5 tài khoản/4 prediction. Guard API thêm 1 tài khoản QA lúc 23:41, hai lượt Guest không tạo lịch sử. PostgreSQL lúc 00:10 ngày 17/12 có 6 tài khoản, 4 prediction, 0 upload chờ và 3 job xóa lịch sử chờ xử lý.
- Cloudflare Analytics trên domain gốc và www từ 23:42 đến 00:12 ước tính 379 request, gồm 364 monitor, 14 health khác và 1 GET trang chủ lúc 23:57 chưa xác định nguồn. Không thấy thao tác ghi API hay Security Events trong cửa sổ này. Dữ liệu có sampling. Kiểm tra lại ngay trước Smoke, dừng nếu có hành trình ngoài QA chưa giải thích.

Cloudflare ghi nhận 4 POST Predict trả 201 trong 24 giờ đến 23:15 (+07). Log AI ghi nhận lần thành công thứ năm lúc 23:16, khớp tổng 5 prediction trong PostgreSQL. Cloudflare có sampling, frontend chỉ có log khởi động và backend đã xoay log. Trước từng lượt, kiểm tra lại theo các bước sau.

1. Xác nhận tình trạng mở cửa chưa thay đổi, đối chiếu lịch QA/demo phát sinh và dành riêng cửa sổ đo cho AGRI-222. Tag phát hành không xác nhận tình trạng mở cửa.
2. Xem dữ liệu sẵn có từ khi public, tách 24 giờ gần nhất và 30 phút sát giờ chạy. Ghi múi giờ, khoảng có log, độ trễ, sampling và khoảng trống. Trên Cloudflare lọc `tomari.id.vn` và `www`, nhóm theo phút, host, đường dẫn chuẩn hóa, method, status, cache, bot và sự kiện WAF. Tách trang HTML, static, API, redirect và request bị chặn trước origin.
3. Đối chiếu log frontend/backend theo thời gian với đăng nhập, đăng ký, phiên sử dụng, tra cứu và chẩn đoán cả khách lẫn tài khoản. Đọc số lượng tổng hợp theo giờ trong DB cho tài khoản mới, hoạt động và prediction ngoài nhóm thử nếu có dữ liệu. Khách có thể chỉ lưu trong bộ nhớ, DB trống chưa đủ. Không xuất IP, email, token, ảnh hoặc nội dung SQL.
4. Chỉ trừ health check, bot, CI và QA khi khớp lịch, nguồn và đường dẫn đã biết. Ghi bảng `khoảng giờ | nguồn | tổng | monitor/bot | QA | người thật | chưa rõ | mức bao phủ`. Xem hành trình nhiều bước để phân biệt crawler và thao tác thật. Không cộng dồn edge với origin cho cùng request.
5. **Cho phép đề xuất chạy** khi người phụ trách xác nhận chưa mở, các nguồn đối chiếu đủ và không có người dùng thật hay hoạt động đáng ngờ chưa giải thích. Lặp kiểm tra trước mỗi lượt và giám sát trong suốt bài. Nếu chưa rõ, dừng ở kiểm tra chỉ đọc.

**Đã mở dù đang vắng khách** → loại Stress/Spike trên Production, kể cả ngoài giờ. Tạm giữ cả Load đến gãy, restart và Soak. Đề xuất quan sát thụ động trên Prod và đo chủ động ở môi trường cô lập tương đương, DB/R2 riêng. Xin duyệt chi phí, phạm vi và điều chỉnh AC trước khi thay thế. Không ghi kết quả môi trường khác là AC1 Production.

### 1.2. Xác minh đích và khả năng đo

- Đối chiếu project `tomari-prod`, VM `tomari-prod-vm`, e2-standard-2 (2 vCPU, 8 GB), đường Cloudflare → frontend → backend → AI/DB, health ứng dụng và phụ thuộc, dung lượng trống, cảnh báo, backup gần nhất và khả năng hoàn nguyên. Ghi image digest, SHA active, model, thread, giới hạn cgroup và timeout hiệu lực, không dump biến môi trường.
- Guard API sau phát hành, khoảng 00:07–00:10 ngày 17/12 (+07). VM còn 22 GiB, 5 dịch vụ hoạt động, 0 restart ứng dụng, hai health trả 200, Ops Agent active, 10 policy, rotation `json-file 10m × 3`. PostgreSQL 27/27 migration, `max_connections=100`, log chậm tắt. Backup đã đối chiếu. Do migration guard, nếu cần phục hồi phải theo quy trình maintenance thủ công.
- Model `dinov2-base-kd`, AI 2.560 MiB, CPU không đặt trần riêng, OMP/MKL không đặt, timeout backend → AI 15s. [Code AI tại SHA phát hành](https://github.com/KayPham05/AgriAI/blob/debdc25c4fa315853a35c430589ae75c110c62ad/ai/service/app.py) cho phép 1 request chờ mỗi tiến trình, tối đa 10s. Load xác nhận quá tải từ 3 VU.
- Kiểm tra deployment lock, pause, tag chờ xử lý, lịch backup 20:00 và cleanup 20:30 UTC. Chọn cửa sổ không trùng tác vụ, thống nhất không phát hành trong suốt phép đo. Để nguyên cron, lock và cảnh báo. Nếu có triển khai hoặc thay đổi cấu hình ngoài kế hoạch, dừng và tách kết quả.
- Xác nhận có thể đọc đủ telemetry §4, giới hạn log, quota, thời hạn JWT và đường dọn §5. Chốt người giám sát, người dừng, trần VU, ngân sách máy phát/R2 và cửa sổ gồm cả dọn dẹp trước khi xin duyệt tạo tải.

### 1.3. Phát hành bản chứa AGRI-228 trước Smoke · PASS

Guard API đã promote `debdc25c4fa315853a35c430589ae75c110c62ad` (previous `cd4d5d33`). Digest frontend/backend/AI lần lượt bắt đầu bằng `da23fae2bde4`, `3eff19cc1a81`, `7da36c9ff3b5`. Auth và Guest Predict đạt. Hai lượt cron 00:01 và 00:06 ngày 17/12 ghi marker `v1.1.0` đúng một lần lúc 00:01:04, không deploy lại, lock đã nhả, không pause. Tag remote đúng SHA. Tiêu đề và metadata GitHub Release còn ghi bản cũ tại lần kiểm tra 00:06. Các bước dưới đây dùng để đối chiếu nếu đổi bản.

1. Chọn SHA trên `main` chứa merge `a5ea5ddb`, kiểm tra thay đổi đi kèm, CI, bằng chứng Staging, image và phương án rollback. Đối chiếu controller đang cài với các sửa đổi sau review [AGRI-226](../reports/AGRI-226/README.md). Trình duyệt SHA, tag mới và cửa sổ phát hành theo [quy trình Production](../vps_deployment.md#lịch-production). Tạo tag có thể kích hoạt deploy tự động.
2. Sau khi được duyệt phát hành, xác minh backup, tag, marker, SHA active và digest của ba image ứng dụng. Kiểm tra 5 dịch vụ, hai endpoint health, cơ chế giới hạn một request chờ mỗi tiến trình AI, thời gian chờ tối đa 10s và phản hồi quá tải 503 theo code của SHA phát hành. Đo lại cấu hình hiệu lực, không mặc định dùng timeout hay tài nguyên Staging.
3. Lặp §1.1–1.2 sau phát hành. Nếu sai SHA, health lỗi, có traffic chưa rõ hoặc còn triển khai đang xử lý, dừng trước Smoke. Giữ cùng SHA cho toàn bộ các lượt đo và xác nhận.

## 2. Chuẩn bị sau khi được duyệt

### 2A.1. Kiểm tra chỉ đọc ngày 17/12/2026 (+07)

**Tài khoản.** Dùng [POST /api/auth/register](../../backend/src/AgriVision.API/Controllers/AuthController.cs) với `fullName`, `email`, `password` cho 4 User mới. Dùng 4 địa chỉ QA riêng do team kiểm soát vì [login gửi thông báo email](../../backend/src/AgriVision.Application/Services/Implementations/AuthService.cs). Mật khẩu ngẫu nhiên riêng, không chứa dấu phẩy phân cách `TEST_ACCOUNTS`. Không dùng SQL seed. Register tạo phiên, dự kiến HTTP 200. Xác minh role User, active, 2FA tắt, 0 prediction/ảnh/avatar/upload chờ và logout phiên đăng ký. Register và login dùng chung hạn mức 10/phút/IP. Tách lượt setup để tránh lockout và 429, dừng nếu login không trả 200 kèm token. [JWT](../../backend/src/AgriVision.Infrastructure/Authentication/JwtTokenGenerator.cs) mặc định 1.440 phút, phiên DB 10.080 phút. Kiểm tra hạn thực tế khi được phép đăng nhập, không ghi token vào log.

**Quyền dọn.** Kiểm tra qua IAP, PostgreSQL read-only và Cloudflare lúc 00:10–00:13. Backend trỏ đúng bucket ảnh Production, R2 Standard APAC, 0 quy tắc khóa đang bật.

- `tomari_runtime` có DELETE trên ba bảng prediction, INSERT các cột tạo job và SELECT các cột kiểm tra trùng. `tomari_cleanup` có quyền đăng nhập, passfile 0600, SELECT/DELETE hàng đợi, UPDATE đủ 6 cột trạng thái, SELECT các tham chiếu mà [worker](../../backend/src/AgriVision.Infrastructure/Persistence/ImageDeletionWorker.cs) cần. Dùng quy trình Compose với image active và passfile cleanup như [script vận hành](../../.github/scripts/expire-images-staging.sh), chỉ gọi `--process-image-deletions` sau duyệt. Script định kỳ gọi `--expire-images`, không chạy script đó để dọn bài thử.
- Có 3 job `pending/history` khác khóa, đúng bucket, đều đến hạn, 0 lần thử và 0 blocked. Không thấy tham chiếu còn sống trong các bảng đã kiểm tra. Worker lấy hàng đợi chung, không lọc theo lượt. Không gộp ba job vào số liệu k6.
- Analytics bucket ghi nhận GET/PUT thành công, chưa thấy DeleteObject trong khoảng 23:00 ngày 15/12 đến 00:10 ngày 17/12. Phiên Cloudflare không đọc được policy token backend. **Chưa xác minh quyền xóa object thực tế.** Trước Smoke cần bằng chứng [quyền Object Read & Write](https://developers.cloudflare.com/r2/api/tokens/) đúng bucket và đường đọc metadata, hoặc kết quả dọn QA được duyệt với đối soát object trước/sau. Không đổi quyền, không in khóa và không dùng quyền bucket backup để suy ra quyền bucket ảnh.

**Máy phát.** Đề xuất dùng `tomari-staging` để tách máy phát khỏi project Production. GCP API lúc 00:10–00:11 xác nhận billing bật, `e2-medium` có trong danh mục `asia-southeast1-b` (2 vCPU dùng chung, 4 GiB). Quota đã dùng/giới hạn ở Singapore cùng thời điểm cho cả hai project:

| CPU vùng | E2 CPU | CPU toàn cầu | VM | IPv4 đang dùng | PD chuẩn (GB) | SSD (GB) |
|---|---|---|---|---|---|---|
| 2/32 | 0/8 | 2/12 | 1/8 | 1/4 | 0/2.048 | 40/250 |

IAM project Staging trả đủ quyền tạo/xóa VM và đĩa, dùng subnet/IP ngoài, metadata, IAP và OS Login. Có rule IAP TCP 22. Quota đủ cho 1 máy, không bảo đảm còn capacity khi tạo. Kiểm tra lại subnet, firewall hiệu lực và quota sát giờ. Dùng Linux, đĩa khởi động pd-standard 10 GiB tự xóa theo VM, IPv4 tạm, không Service Account, chỉ SSH qua IAP.

**Dự toán tăng thêm bằng USD, chưa gồm thuế.** Giá tham khảo [e2-medium Singapore](https://skudex.io/compute/gcp/e2-medium) 0,04133/giờ, [IPv4](https://cloud.google.com/vpc/pricing-announce-external-ips) 0,005/giờ. Dự phòng đĩa 0,002/giờ và giả định [egress](https://cloud.google.com/vpc/network-pricing) 0,12/GiB cho lưu lượng tính phí. Đối chiếu lại SKU trước khi tạo. Các kịch bản dưới đây là dự toán riêng, không cộng dồn.

| Phạm vi | Giả định | GCP ước tính |
|---|---|---:|
| Chỉ Smoke và dọn | 1 giờ máy, 0,1 GiB egress | 0,061 USD |
| Toàn bộ các lượt gồm Soak | 4 giờ máy, 1 GiB egress | 0,314 USD |

Thời gian chờ duyệt khi máy còn chạy vẫn tính phí. Chưa gồm chi phí vượt hạn mức logging, email và R2. Fixture 121.262 byte, Soak 1.200 ảnh khoảng 0,146 GB/VU trước overhead. [R2 Standard](https://developers.cloudflare.com/r2/pricing/) có 10 GB-tháng, 1 triệu Class A và 10 triệu Class B miễn phí mỗi tháng trên tài khoản. DeleteObject miễn phí. Nếu còn đủ hạn mức thì dự kiến 0 USD R2. Chưa xác nhận phần còn lại, vượt ngưỡng có thể bị làm tròn theo đơn vị tính phí (4,50 USD/triệu Class A, 0,36 USD/triệu Class B).

### 2A.2–2A.3. Đã thực hiện ngày 17/12 (+07)

1. **2A.2** Cron 03:30 dọn 3 job QA. Đối soát 19 khóa còn lại, 4 ảnh live và hàng đợi sạch. Tạo 4 tài khoản riêng, kiểm tra JWT và quota. Bổ sung 2 tài khoản cho Spike theo duyệt gộp.
2. **2A.3** Tách máy phát khỏi Production. Smoke và Load đã dọn máy phát riêng. Các bài còn lại dùng chung một e2-medium Singapore, firewall riêng, trần 0,35 USD và giới hạn tồn tại 4 giờ.
3. **Smoke** `--vus 1 --iterations 2`, 4 login, 2 Predict 201, 4 GET 200. Hai job Smoke đã được dọn cùng một job admin được duyệt riêng. Các lượt tiếp theo chỉ dọn job performance sau khi đối chiếu toàn bộ hàng đợi.

### Chuẩn bị k6

- Dùng lại cách phát tải Singapore của E.6, máy riêng e2-medium `asia-southeast1-b` hoặc ghi rõ sai khác, k6 v2.4.0, đồng bộ giờ. Kiểm tra blob script `4b53f41002df40202fa18ef36e8fec6f237bb034` và checksum file trên máy phát cùng ảnh `ai/tests/checkpoint/fixtures/gsmocnn_v8_demo/ca_chua_chay_la_som.jpg`. Không chạy k6 trên VM đích.
- Tiến trình sạch, đặt rõ `BASE_URL=https://tomari.id.vn` vì mặc định là Staging. Bỏ cả hai biến `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`. Truyền `TEST_IMAGE_PATH` và `TEST_ACCOUNTS` qua môi trường kín. Script đăng nhập tuần tự bằng danh sách email/mật khẩu, tự lấy token trong setup 120s, không nhận JWT có sẵn hay tự refresh.
- Mỗi lượt dùng đúng `max(4, VU đỉnh)` tài khoản thử riêng, rỗng, không dùng song song. Script ánh xạ ID VU theo modulo, thêm tài khoản không xoay vòng quota. Kiểm tra mapping, JWT đủ đến hết teardown, hạn mức login/IP và prediction/user (mặc định đều 10/phút ở `StorageTrafficLimits.cs`), WAF và thời gian giữa các lượt. Không nới giới hạn để đạt số VU.
- Mỗi vòng POST JPEG `/api/predictions` (201, timeout 35s), GET `/api/plants` và `/api/auth/me` (200), nghỉ 1–2s. Kiểm tra quyền dọn trước khi chạy vì teardown tự xóa. Smoke 1 VU × 2 vòng, kiểm tra đủ mã phản hồi, metrics và dọn sạch trước bài chính.

### Điều kiện riêng về quota

Giữ **100 ảnh/user** ngoài Soak. [ImageUploadJournal.cs](../../backend/src/AgriVision.Infrastructure/Persistence/ImageUploadJournal.cs) tính cả upload chờ và avatar liên quan. Kiểm tra sức chứa từng tài khoản trước mỗi lượt, kể cả Load và Spike. Nếu không đủ, dừng để đánh giá lại.

**Riêng Soak 2 giờ, tạm nâng lên 1.300 ảnh/user.** E.6 đạt 6,667 lượt 201/phút ở 1 VU, tương đương khoảng 800 ảnh trong 2 giờ. Dự toán 10 Predict/phút × 120 phút × 1 ảnh = 1.200 ảnh/user, cộng 100 ảnh dự phòng. Kiểm tra lại rate limit và dung lượng R2 trên bản phát hành. Đây là dự toán, chưa phải số đo Production.

- Quota áp dụng toàn backend. Chỉ đổi khi đã duyệt cả thao tác nâng và hoàn nguyên, Production dành riêng cho bài đo đến khi khôi phục xong, tài khoản thử rỗng và đã kiểm tra khả năng dọn. Nếu thiếu điều kiện, hoãn Soak.
- Lưu cấu hình gốc. Dùng Compose override tạm truyền `StorageLimits__MaxImagesPerUser: "1300"` cho backend, giữ nguyên image, rate limit, WAF và các cấu hình khác. Chỉ thêm biến vào `.env` chưa bảo đảm container nhận được. Recreate riêng backend trước bài, xác minh quota hiệu lực, SHA, health và ghi lại ID mới.
- Giữ tải liên tục, không dọn giữa bài hoặc ghép nhiều lượt ngắn. Theo dõi số ảnh và upload chờ từng tài khoản. Báo cáo sai khác do dữ liệu có thể tích lũy vượt 100 ảnh/user. Dọn và hoàn nguyên theo §5 kể cả khi dừng sớm.

## 3. Các lượt đo và mốc phê duyệt

Load được duyệt riêng. Guard API nhường cửa sổ độc quyền cho các bước 3.2–3.5 theo duyệt gộp. Kiểm tra an toàn, dọn và đối soát sau từng lượt. Chạy tuần tự, không phát lại bài đã đủ bằng chứng. Dừng theo §5.

| Bước | Cách chạy | Quyết định |
|---|---|---|
| 3.1 Load | Giữ nguyên profile mặc định 1 → 2 → 3 → 4 → 1 VU, chuyển tức thì, 180s/bậc, tổng 15 phút | Xác định bậc gãy B và bậc ổn định cao nhất. Nếu chưa gãy, duyệt profile mở rộng từng +1 VU tới trần rồi về 1 trong 180s. Chạm trần vẫn chưa gãy thì báo B chưa biết |
| 3.2 Spike | Chỉ sau khi xác nhận B trên Production và Load đã hồi phục. 1 VU 180s → nhảy lên 2 × B giữ 60s → 1 VU 180s | Đo hồi phục §4. Nếu hạn mức tài khoản, WAF hoặc trần an toàn không cho phép, dừng xin quyết định, không thay B bằng số Staging |
| 3.3 Cold start | Sau khi hệ thống ổn định, duyệt restart riêng `ai-service`. Ghi thời điểm restart, ready và lần Predict đầu qua k6 1 VU × 1 vòng, không warm-up | Báo riêng restart → ready, độ trễ Predict và restart → 201, kể cả phần setup. Dùng log xác nhận không có inference xen trước. Mốc 6–13s AGRI-215 chỉ để tham khảo |
| 3.4 Soak | 2 giờ liên tục ở khoảng B/2, tối thiểu 1 VU, chỉ dùng bậc ổn định. Nếu B lẻ trình cả hai tỷ lệ để duyệt trước | Xác minh 1.300 ảnh/user trước khi đo. Theo dõi mỗi 5s, tổng hợp từng 10 phút, so đầu/giữa/cuối và sau giảm tải. Khôi phục 100 trước §3.5 |
| 3.5 Chốt và xác nhận | Trình bảng trước → đề xuất → hiệu lực cho 5 container và timeout, rủi ro, lệnh vận hành và hoàn nguyên. Sau duyệt áp dụng, chạy 180s ở cùng bậc ổn định cao nhất | So với cùng SHA, bậc, fixture và tuyến mạng trước đổi. Nếu giá trị hiện hành phù hợp, xác minh hiệu lực và xin xác nhận giữ nguyên kèm lượt kiểm chứng |

**Định nghĩa đã áp dụng.** B là bậc tăng đầu tiên phát sinh 5xx (kể cả 503) hoặc timeout Predict do quá tải, có log/tài nguyên đối chứng. Tách lỗi lẻ, lỗi máy phát và 429. Nếu chỉ chạm WAF hoặc s1 đã lỗi thì chưa đủ cơ sở chọn Spike/Soak. Bậc ổn định cần Predict 201, API 200 đạt ngưỡng, không bị bóp lưu lượng, không OOM/restart và không tích lũy hàng chờ.

Giữ logic file gốc, dùng CLI để thay lịch. B = 3, bậc ổn định cao nhất 2. Spike dùng `--vus 1 --stage 180s:1 --stage 0s:6 --stage 60s:6 --stage 0s:1 --stage 180s:1`. Cold dùng `--vus 1 --iterations 1`. B/2 = 1,5 VU, hai mức nguyên là 33,3% và 66,7% B. Chọn mức thấp đã duyệt `--vus 1 --duration 2h` để tránh duy trì tải sát ngưỡng. Xác nhận dùng `--vus 2 --duration 180s` sau hoàn nguyên.

## 4. Cách đo và bảng nghiệm thu

Lưu chuỗi điểm k6 cục bộ (`--out json`), lịch CLI thực tế, VU thực và số vòng bị ngắt. Tách setup/teardown, chỉ tính `kind=predict` và `kind=api`. Giữ tag `stage` cho Load chuẩn. Với lịch khác, lấy mốc 0 khi scenario bắt đầu sau setup. Đối chiếu log máy phát đã đồng bộ giờ với mẫu VU và request đầu. Nếu chỉ ước tính được mốc 0, ghi sai số. [k6 ghi thời điểm kết thúc request](https://grafana.com/docs/k6/latest/using-k6/metrics/reference/), nên ước tính lúc bắt đầu bằng cách trừ `http_req_duration`. Đánh dấu mẫu sát biên và kiểm tra bằng log. Nếu sai số làm đổi kết luận, ghi chưa đủ bằng chứng.

- **Spike** chia theo giây từ lúc bắt đầu scenario. Khoảng [0, 180) là 1 VU, [180, 240) là 2 × B, [240, 420) là hồi phục. Hạn hồi phục ở giây 360. Ghi riêng lúc VU thực về 1. Không cộng thời gian hoàn tất vòng đang chạy vào hạn 120s, kể cả khi [gracefulRampDown](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/ramping-vus/) cho phép thêm 30s.
- **Soak** chia 7.200s thành 12 khoảng liên tiếp, mỗi khoảng 600s. Dùng thời điểm bắt đầu request để phân pha, chờ kết quả của request còn chạy và ghi riêng vòng bị ngắt. Bỏ qua nhãn Load cố định của script cho cả Spike và Soak.

AC2 · Cột Production lần lượt là 201/n, 503/429, p50/p95, p95 riêng 201 và GET p95 (ms). Nguồn [CSV E.6](../reports/AGRI-221/e6/stages.csv), Staging e2-standard-2, `a5ea5ddb`, AI 1,5 CPU/1536 MiB, OMP/MKL 1, queue 10s, timeout 25s.

| Pha | Staging 201/tổng | 503 / 429 | p50 / p95 mọi Predict (ms) | p95 chỉ 201 (ms) | GET p95 (ms) | Production cùng chỉ số |
|---|---:|---:|---:|---:|---:|---|
| 1 VU | 20/20 | 0 / 0 | 7861 / 8238 | 8238 | 49,85 | 16/16 · 0/0 · 10030/10571 · 10571 · 123,42 |
| 2 VU | 25/25 | 0 / 0 | 13470 / 14486 | 14486 | 63,03 | 27/27 · 0/0 · 12642/13179 · 13179 · 76,98 |
| 3 VU | 21/177 | 40 / 116 | 14 / 14024 | 15442 | 48,45 | 19/184 · 47/118 · 16/13957 · 15168 · 55,77 |
| 4 VU | 23/274 | 58 / 193 | 12 / 9256 | 15779 | 49,45 | 23/275 · 55/197 · 18/8680 · 14865 · 97,47 |
| Hạ tải 0–120s | 11/22 | 4 / 7 | 3659 / 8405 | 8459 | 40,96 | 13/15 · 2/0 · 7348/10143 · 10669 · 239,19 |
| Hạ tải 120–180s | 7/7 | 0 / 0 | 7784 / 8240 | 8240 | 37,50 | 6/6 · 0/0 · 7431/7667 · 7667 · 61,45 |

- **Kết quả theo pha.** [Bảng đối chiếu](../reports/AGRI-222/README.md#đối-chiếu-theo-từng-pha) và [CSV](../reports/AGRI-222/perf/stages.csv) đếm sự kiện từ log backend và AI theo thời điểm. Thiếu Ray ID và số nhận tại backend theo pha nên các cột tương ứng ghi N/A.
- **Tải theo từng tầng.** Mỗi pha ghi VU, số POST Predict và RPS máy phát, số qua/chặn tại Cloudflare, số backend nhận và chuyển tới AI, số AI hoàn tất hoặc từ chối (đầy hàng chờ, hết hạn, ngắt kết nối). Đối chiếu Analytics, Security Events và log theo thời gian, dùng Ray ID khi có. Ghi rõ sampling và số chưa ghép được. Không cộng số giữa các tầng hoặc suy ra số tới AI từ tổng k6 trừ 429. Nếu WAF che điểm gãy AI, giữ nguyên WAF và báo chưa xác định B.
- **Lỗi và latency.** E.6 gãy từ 3 VU, 107/525 thành công, 102/525 HTTP 503, 316/525 HTTP 429, 0 timeout, GET 1050/1050. Báo số lượng và % từng mã theo bậc, tách 429 edge/origin/chưa rõ bằng Ray ID và log, timeout client theo error code, timeout backend, lỗi mạng và quota. Không đếm đôi. Báo p50/p95 mọi Predict và riêng 201, 201/phút, p99 chỉ khi từng tập của chính bậc đó có ≥100 mẫu, nếu thiếu ghi N/A kèm n. GET chung và từng route p95 ≤500ms. s1 có ngưỡng Predict p95 <15s và http_req_failed <1%. k6 chấp nhận 429 và ngưỡng lỗi Predict sau s1 cho phép 100% nên exit 0 không chứng minh đạt.
- **Hồi phục Load và Spike.** Từ mốc hạ tải theo lịch, ghi lúc còn 1 VU thực, lỗi cuối và 201 đầu. Xét cửa sổ trượt 60s kết thúc trong 120s đầu, toàn bộ Predict thành công, ít nhất 5 lượt hoàn tất, p95 ≤ p95 201 của 1 VU đầu cùng lượt, GET đạt, không tái lỗi đến hết quan sát. Báo cửa sổ đầu đạt, n, p95 và chuỗi 201 liên tiếp sau hạ tải. Thiếu mẫu thì chưa chứng minh. E.6 VU thực về 1 sau ~16s, 201 đầu +27,2s. Chênh +2,025ms phút thứ ba được duyệt riêng cho Staging.
- **Tài nguyên.** Ghi CPU % / RAM MiB đỉnh mỗi dịch vụ từ Docker hoặc Ops Agent, cả host, throttling, headroom và tải máy phát. Mốc E.6 AI 147,97/820,3, backend 36,09/247,1, frontend 46,91/135,4, PostgreSQL 33,60/61,98, cloudflared 2,69/43,68. Đối chiếu ID, StartedAt, RestartCount, OOMKilled và events liên tục. Yêu cầu 0 OOM, 0 restart ngoài các lần chủ động có ghi giờ.
- **Máy phát.** Theo dõi CPU, RAM, dung lượng đĩa trống và tốc độ tăng file JSON. Trước Soak, dùng số byte/request từ Load và số request dự kiến trong 2 giờ để dự trù dung lượng, cộng phần setup, teardown và dự phòng. Nếu máy phát bão hòa hoặc mất mẫu, dừng và tách kết quả bị ảnh hưởng.
- **PostgreSQL.** Lấy mẫu kết nối client và số đang active từ `pg_stat_activity` mỗi 5s, loại phiên đo, báo đỉnh quan sát và % `max_connections`. Kiểm tra lại log truy vấn chậm sau phát hành. Lần đọc 16/12 ghi nhận `log_min_duration_statement=-1`. Khi thiếu log, lấy mẫu riêng các truy vấn active đã chạy >500ms với chu kỳ ngắn hơn 5s, ghi chu kỳ thực và tránh đếm lặp cùng lượt thực thi. Chỉ lưu tổng hợp và thời lượng. Có thể bỏ sót giữa các mẫu, vì vậy báo “không quan sát thấy” nếu không bắt được mẫu, không kết luận 0. Xin duyệt riêng nếu cần bổ sung giám sát.
- **Soak.** Tính hai tỷ lệ cho cả bài và từng khoảng 10 phút. Tử số là số request trả 5xx hoặc timeout trong tập tương ứng, mỗi request chỉ tính một lần. Mẫu số lần lượt là toàn bộ request đo (Predict và hai GET) và riêng POST Predict. Báo cả tử số và mẫu số. Yêu cầu cả hai tỷ lệ toàn bài <1%, ghi riêng ngưỡng Predict là tiêu chí bổ sung của kế hoạch. Tách 429 và lượng 201 để phát hiện tải không tới AI. So trung vị và đáy RAM từng container sau warm-up ở tải ổn định, điều tra xu hướng tăng liên tục. Kiểm tra driver, rotation thực tế `10m × 3` và tổng kích thước file log từng container kể cả file xoay. Không coi thiếu mẫu là đạt.

## 5. Dừng, dọn và hoàn nguyên

- Dừng máy phát ngay khi có dấu hiệu người dùng thật, mất giám sát, sai đích/tài khoản, OOM/restart bất thường, health hoặc DB mất khả dụng, cảnh báo tài nguyên nghiêm trọng, quota sắp đầy hay không bảo đảm dọn được. Đề xuất dừng nếu 60s liên tục không có 201 hoặc lỗi 500/timeout kéo dài. 503 quá tải có kiểm soát được ghi nhận trong Load/Spike, không tự tăng trần. Kiểm tra sức khỏe sau dừng và báo người trực, không tự restart để xóa triệu chứng.
- **Trước từng lượt** ghi số liệu gốc theo tài khoản thử, hàng đợi, mốc giờ và phạm vi object. Script lấy `FromDate` lùi 60s theo đăng nhập đầu, thu ID trước khi DELETE, tối đa 50 trang × 100 mỗi tài khoản, chờ 2s mỗi GET và teardown chỉ có 180s. Ước tính cả thời gian DELETE, dự phòng dừng giữa chừng. Nếu phạm vi có thể chứa dữ liệu khác thì không chạy.
- **Dự toán trước Soak.** Với mỗi tài khoản đăng nhập, kể cả tài khoản không phát tải, dự kiến `max(1, ceil(số prediction / 100))` GET danh sách và 1 GET kiểm tra. Mỗi GET chờ 2s. Cộng thời gian HTTP của các GET và từng DELETE tuần tự theo số đo teardown Load, dự phòng độ trễ và so với 180s. Ví dụ 800 prediction trên một tài khoản và 3 tài khoản rỗng cần 15 GET, riêng thời gian chờ là 30s. Nếu sát hạn hoặc thiếu số liệu, dự trù thời gian và quyền dọn tiếp qua API theo ID trước khi duyệt Soak. Tính riêng thời gian xử lý R2 sau teardown.
- **Sau từng lượt** đối chiếu 201, prediction thực tạo kể cả request timeout, DELETE 204 và GET còn 0 từng tài khoản. Nếu teardown bị ngắt, 401, quá 180s hoặc `remaining=UNKNOWN`, xác minh và dọn tiếp qua API theo đúng ID của tài khoản thử. Không xóa theo khoảng giờ chung. [DeleteHistoryAsync](../../backend/src/AgriVision.Infrastructure/Persistence/PredictionImageDeletion.cs) xóa metadata và đưa job R2 vào hàng đợi trong cùng transaction. Quota được giải phóng khi commit.
- **R2** đối chiếu khóa của lượt thử với DB, pending upload/deletion, blocked và trạng thái object bằng quyền đọc. Dùng luồng `--process-image-deletions` hiện có theo phê duyệt, tối đa 50 job/lần, có thể xử lý cả job khác nên kiểm tra phạm vi trước, tôn trọng backoff. E.6 đã cần 50 → 50 → 7 → 0. Không coi DELETE 204 là bằng chứng R2 đã sạch. Không xóa trực tiếp DB/R2, không dùng `--expire-images` để dọn thử.
- **Hoàn nguyên sau Soak** kể cả khi bài bị hủy. Sau đối soát, gỡ override tạm, recreate riêng backend trên cùng SHA, xác minh quota trở về 100, hai health đạt và dữ liệu QA còn nguyên. Nếu dọn bị kẹt, vẫn hoàn nguyên quota, báo phần tồn và giữ AC4 mở. Ghi giờ và ID của cả hai lần recreate ngoài khoảng đo. Không chuyển bước hoặc mở traffic khi chưa xác minh xong.
- **Cấu hình** dùng kết quả tải ổn định, hàng chờ, CPU throttling, RAM và dư địa host, đối chiếu timeout AI với proxy và k6 35s. Kiểm tra `AI_TIMEOUT_SECONDS` → `AiService__TimeoutSeconds` thực nhận. Lưu bản trước đổi, xác minh backup và quy trình vận hành. Nếu health lỗi, hồi quy hoặc vượt giới hạn, dừng tải và hoàn nguyên cấu hình đã duyệt trên cùng SHA, kiểm tra lại 5 dịch vụ và hai health. Không đổi đồng thời model hoặc phiên bản.
- Kết thúc bằng kiểm kê tài nguyên máy phát, tài khoản thử và chi phí, xử lý tài nguyên tạm trong phạm vi được duyệt. Ghi mọi sai lệch và AC còn thiếu, kể cả bài bị hủy.

### Kết quả thực hiện 17–18/12 (+07)

- Load tăng dần B = 3, Spike 6 VU. Hồi phục 78,43s và 81,81s. Cold 14,095s cho lần Predict đầu.
- Soak đầu ngắt vì GET plants timeout. Hoàn nguyên và dọn 429 ảnh. Lượt độc lập đủ 2 giờ, 758/758 Predict thành công, dọn 758 ảnh. PostgreSQL tăng RAM trung vị trong bài, giảm một phần sau dọn. Chưa thể kết luận leak.
- Giữ nguyên CPU/RAM và timeout 15s. Xác nhận 2 VU × 180s trả 25/26 thành công, 1 timeout backend. Ngày 18/12 đã duyệt thử riêng 20s rồi trả về 15s. Lượt `ac3_20s` đạt 26/26 Predict, 52/52 GET. Sau phê duyệt, giữ nguyên CPU/RAM và áp dụng chính thức 20s lúc 10:57.
- Quota đã về 100, hai health 200, 0 ảnh thử và 0 job tồn. Máy phát và firewall đã dọn. Xem [báo cáo](../reports/AGRI-222/README.md#production-performance-test) và [bằng chứng](../reports/AGRI-222/perf/cleanup.csv).

### AC3 · PASS theo cấu hình tương đương ngày 18/12/2026

[Đối soát](../reports/AGRI-222/perf/production-verification.json) xác nhận timeout hiệu lực 20s, cùng SHA và cấu hình tương đương `ac3_20s`. Đã chạy Load 2 VU × 180s sau khi đặt 20s tạm thời. Sau khi lưu chính thức, chỉ xác minh một prediction khách 200 trong 8,576s và hai health 200. Không chạy lại tải. Không phải rollback.

**Quy trình đã áp dụng**

1. Giữ CPU/RAM và quota 100. Sau khi có duyệt và cửa sổ riêng với Guard API, kiểm tra SHA, backup, health, lock và nguồn cấu hình hiệu lực. [Compose](../../docker-compose.yml#L47) ánh xạ `AI_TIMEOUT_SECONDS` sang `AiService__TimeoutSeconds`. [Controller](../../.github/scripts/staging.py#L163) ghép base, prod, security nếu có rồi mới đến override của bản phát hành.
2. Ưu tiên `AI_TIMEOUT_SECONDS=20` trong `.env` riêng trên VM nếu không bị ghi đè. Giữ quyền 600. So sánh cấu hình kết xuất trong bộ nhớ, chỉ cho phép thay đổi timeout backend. Nếu khác phạm vi thì dừng. Không đưa file môi trường vào repo hoặc in ra log.
3. Dưới lock, chỉ recreate backend cùng image, không build hoặc pull. Xác nhận timeout hiệu lực 20s, hai health 200, 4 dịch vụ còn lại không đổi, không có cảnh báo mới. Nếu lỗi, phục hồi đúng trạng thái biến ban đầu, recreate riêng backend và xác minh lại 15s. Dùng bằng chứng `ac3_20s` khi cấu hình và SHA tương đương, không tự phát tải lại.

## 6. Giữ lịch sử AGRI-222

- Giữ nguyên [báo cáo model](../reports/AGRI-222/README.md) và [task log model](../task-logs/AGRI-222/AGRI-222-model-version.md) của PR #119. Không dùng kết quả đổi model làm bằng chứng hiệu năng.
- Giữ nguyên nội dung lịch sử tại chỗ, thêm mục lục ngắn phân biệt hai phạm vi và nối phần **Production Performance Test** ở cuối README hiện hữu theo AC2. Phần mới có trạng thái, bảng so sánh, chỉ số bổ sung và liên kết bằng chứng. Tạo log riêng `docs/task-logs/AGRI-222/AGRI-222-production-performance-test.md`, cập nhật trạng thái đầu và nối từng mục theo giờ +07:00 với Changed, Verified, Remaining.
- Dữ liệu thô giới hạn truy cập trong `tmp/agri222/<run>/` ngoài Git. Loại token, setup data, email trong lỗi k6, URL ký, khóa object và định danh trước khi chia sẻ. Chỉ lưu tổng hợp đã lọc trong `docs/reports/AGRI-222/perf/` nếu cần. Không đưa `HANDOFF.md` vào Git.
