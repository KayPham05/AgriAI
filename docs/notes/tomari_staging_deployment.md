# Tomari staging — Nhật ký triển khai ngày 13/12/2026

**Staging đã hoạt động trên [staging.tomari.id.vn](https://staging.tomari.id.vn).** Người triển khai đã thử chẩn đoán thành công, thay token R2 và xác nhận đã sao lưu PostgreSQL thủ công lên R2. Phạm vi đợt này dừng ở bản sao thủ công.

Các bước dưới đây theo thứ tự thao tác trong phiên SSH. [Hướng dẫn hạ tầng Tomari](tomari_deployment_guide.md) dùng số mục riêng. Nhật ký dựa trên ảnh chụp và xác nhận của người triển khai. Đã chuẩn bị bucket backup cho production, chưa triển khai ứng dụng lên VM production.

## 1–4. VM, mã nguồn và checkpoint

| Bước | Thao tác và kết quả |
|---|---|
| 1. Bật VM | Project `tomari-staging`, VM `tomari-staging-vm`, zone `asia-southeast1-a`, trạng thái Running. |
| 2. SSH qua IAP | Máy e2-medium, RAM 3,8 GiB, swap 4 GiB, ổ gốc 38 GiB còn 31 GiB. Docker 29.10.2, Compose v5.8.1, Git 2.43.0. Ban đầu có hai container của `~/tunnel-test` và chưa có Docker volume. |
| 3. Lấy mã nguồn | Tạo deploy key chỉ đọc `tomari-staging-vm`, xác thực SSH với GitHub và clone `main` vào `~/agrivision`. Git báo sạch, cùng revision với `origin/main` khi clone. |
| 4. Tải model | Chạy [script tải DINOv2-Base KD](../../.github/scripts/download_dinov2_base_kd.sh). Cả `dinov2_base_kd.pth` và `dinov2_base_kd_summary.json` đều qua SHA-256. Thư mục `ai/models/checkpoints/dino_base_kd/` chiếm 333 MiB. Chưa chạy inference. |

Bản triển khai là [commit 2aa178845069cd52cd4aa9e53e0df1d7a0d671b5](https://github.com/KayPham05/AgriAI/commit/2aa178845069cd52cd4aa9e53e0df1d7a0d671b5) sau khi hợp nhất [PR #122](https://github.com/KayPham05/AgriAI/pull/122).

## 5. Cấu hình trên VM

`~/agrivision/.env` có quyền `600`, được Git bỏ qua. Kiểm tra bằng `awk` cho thấy 17/17 biến có giá trị. Cần kiểm tra kết nối thực tế sau khi khởi động ứng dụng.

| Nhóm | Đã thiết lập | Còn kiểm tra |
|---|---|---|
| PostgreSQL và JWT | Sinh riêng mật khẩu và khóa ký trên VM bằng OpenSSL. Backend đã kết nối DB để chạy migration và import. | Đăng nhập và phiên JWT. |
| CORS và AI | Origin `https://staging.tomari.id.vn`, model `dinov2-base-kd`, dataset `v1.4`, timeout 60 giây. | Dự đoán qua proxy Next.js. |
| R2 | Bucket private `agrivision-images-staging`, quyền Object Read & Write giới hạn trong bucket này. Backend tự tạo đường dẫn khi ghi ảnh. | Nếu đổi khóa sau khi backend đã chạy, tạo lại container backend để nhận cấu hình mới. Thử lưu và đọc lại ảnh của tài khoản thử nghiệm. |
| Google OAuth | Web client `Tomari Staging`, External / Testing, 4 test users. Client ID đúng định dạng và đã điền trước khi build. | Đối chiếu đúng client và JavaScript origin, thử đăng nhập sau Cloudflare Access. Nếu đổi Client ID, build lại frontend. |
| SMTP | Gmail riêng cho staging, `smtp.gmail.com`, cổng 587, STARTTLS, timeout 30 giây. | Kiểm tra gửi và nhận thư thử nghiệm. |
| Tunnel | Sao chép `TUNNEL_TOKEN` từ `~/tunnel-test/.env` sang `CLOUDFLARE_TUNNEL_TOKEN` trong file của ứng dụng. | Chỉ chuyển connector sau khi kiểm tra nội bộ. |

## 6–7. Docker Compose và image

Trên VM, ghép [docker-compose.yml](../../docker-compose.yml) với `~/agrivision/docker-compose.prod.yml`. Dù tên file có chữ `prod`, bản này dùng origin staging. File override được bỏ qua bằng `.git/info/exclude` trên VM. Override xóa cổng publish của cả bốn dịch vụ ứng dụng, tắt Swagger, đặt backend ở chế độ Production và yêu cầu frontend healthy trước khi khởi động cloudflared.

`dc config -q` thành công. Compose nhận đủ 5 service và volume `postgres_data`. Đã chạy `dc pull postgres cloudflared`, rồi `dc build` lần lượt cho frontend, backend và ai-service để hạn chế tải RAM.

| Image | Dung lượng trên đĩa theo `docker image ls` |
|---|---:|
| `postgres:16-alpine` | 435 MB |
| `cloudflare/cloudflared:latest` | 98,8 MB |
| `agrivision-frontend:latest` | 731 MB |
| `agrivision-backend:latest` | 194 MB |
| `agrivision-ai-service:latest` | 2,11 GB |

Sau build, `free -h` báo RAM khả dụng 3,0 GiB và `df -h /` báo còn 23 GiB. Đây là số đo trước khi nạp model.

## 8. PostgreSQL, migration và catalog

1. Chạy `dc up -d --wait --wait-timeout 120 postgres`. PostgreSQL 16.16 healthy, volume `agrivision_postgres_data`, database `agrivision_db`, user `agrivision_user`. Lệnh `\dt` ban đầu chưa thấy bảng.
2. Sao lưu bằng `pg_dump -Fc` trước migration. Chạy `dc run --rm --no-deps backend --migrate`. Log xác nhận migration kết thúc và chưa khởi động HTTP. Truy vấn `__EFMigrationsHistory` trả 20 migration, cuối cùng là `20261213073000_CatalogReferenceImages`. Có 19 bảng, gồm cả bảng lịch sử.
3. Chạy thử import [nội dung catalog cà chua](../../database/content/tomato_catalog_content.json), sao lưu lần hai, sau đó import chính thức và chạy thử lại theo [hướng dẫn database](../docker_database_guide.md). Migration thiết lập danh mục và đường dẫn ảnh. Lệnh import riêng nạp nội dung đã duyệt.

| Kết quả từ dòng `Summary` | Đã duyệt | Chờ duyệt | Thay đổi |
|---|---:|---:|---:|
| Dry-run trước import | 66 | 0 | 194 |
| Import chính thức | 66 | 0 | 194 |
| Dry-run sau import | 66 | 0 | 0 |

SQL sau import xác nhận 1 cây, 10 bệnh và trạng thái, 10 cặp cây–bệnh, 23 thuốc, 23 công dụng và 10 tài liệu. Cả 11 trường `image_key` của cây và bệnh đều trỏ tới `bundled/catalog/v1/`. Chưa kiểm tra tải ảnh qua HTTP.

Hai bản sao lưu nằm ở `~/backups/` trên VM, gồm `pre-migration-*.dump` (848 B) và `pre-catalog-*.dump` (58 KiB). Cả hai đều đọc được mục lục bằng `pg_restore --list`. Chưa thử khôi phục. **Cả hai bản đều có trước lần import chính thức.**

## 9. Kiểm tra dịch vụ trên VM

Nếu mở lại Cloud Shell, kết nối đúng VM bằng lệnh sau.

```bash
gcloud compute ssh tomari-staging-vm --zone=asia-southeast1-a --project=tomari-staging --tunnel-through-iap
```

Trong phiên SSH mới, khai báo lại hàm `dc` để luôn dùng cả hai file Compose. Khối lệnh này chỉ kiểm tra trạng thái.

```bash
cd ~/agrivision
dc() { docker compose -f docker-compose.yml -f docker-compose.prod.yml "$@"; }
hostname
git rev-parse HEAD
dc config -q && dc ps -a
```

Kết quả dưới đây ghi nhận lần khởi động đầu tiên. Khi mở lại phiên SSH, không cần chạy lại migration hay import chỉ để kiểm tra trạng thái.

- [x] **9.1** Đã chạy `dc up -d --wait --wait-timeout 300 ai-service`. Ảnh terminal ngày 13/12 cho thấy `/health`, `/health/live` và `/health/ready` đều trả HTTP 200 với trạng thái lần lượt là `Healthy`, `alive` và `ready`. Trước khi thử dự đoán, `docker stats` ghi nhận AI dùng 648,6 MiB, `free -h` báo RAM khả dụng 2,5 GiB và swap đã dùng 96 KiB.
- [x] **9.2** Ảnh terminal ngày 13/12 ghi nhận hai yêu cầu trực tiếp từ trong container AI tới `/v1/predictions` với ảnh mẫu của [compose-smoke](../../.github/workflows/ci.yml).
  - `ca_chua_chay_la_som.jpg` trả HTTP 200 sau 5,663 giây. Model `dinov2-base-kd` trả `Ca_chua` (100%) và `Chay_la_som` (97,59%).
  - `rice-leaf-cutout.png` trả HTTP 422 với mã `UNSUPPORTED_SPECIES` sau 5,750 giây.
  - Sau hai yêu cầu, `docker stats` báo AI dùng 710,1 MiB. VM còn 2,4 GiB RAM khả dụng, đã dùng 96 KiB swap. Các số đo phản ánh từng yêu cầu HTTP và bộ nhớ tại thời điểm kiểm tra. Chưa đo tải đồng thời hoặc kiểm tra qua backend.
- [x] **9.3** Sau `dc up -d --wait --wait-timeout 180 backend`, ảnh terminal ngày 13/12 ghi nhận API tại `http://backend:8080` trả HTTP 200 cho cả `/api/health` (database Healthy) và `/api/health/deps` (aiService Healthy). Backend dùng 131,5 MiB, VM còn 2,3 GiB RAM khả dụng.
  - Log cảnh báo khóa ASP.NET Core Data Protection có thể được lưu không mã hóa và middleware không xác định được cổng HTTPS để chuyển hướng. Cần rà soát lưu trữ khóa và kiểm tra HTTPS qua Cloudflare. Hai phép thử nội bộ chưa kiểm tra R2, SMTP hay OAuth.
- [x] **9.4** Sau `dc up -d --wait --wait-timeout 180 frontend`, ảnh terminal ngày 13/12 ghi nhận cả bốn dịch vụ healthy. Tại `http://frontend:3000`, trang chủ trả HTTP 200 với tiêu đề “Tomari - Phân loại bệnh lá cây”. Qua proxy Next.js, `/api/health` và `/api/health/deps` cùng trả HTTP 200, database và aiService đều Healthy. Frontend dùng 40,73 MiB, VM còn 2,3 GiB RAM khả dụng và 22 GiB trống trên ổ gốc.
- [x] **9.5** Ảnh terminal ngày 13/12 xác nhận cả hai yêu cầu khách tới `POST http://frontend:3000/api/predictions` đều đạt. Ảnh cà chua trả HTTP 200, nhãn `Ca_chua___Chay_la_som` và có token khách sau 6,982 giây. Ảnh lá lúa trả HTTP 422 với `UNSUPPORTED_SPECIES` sau 6,664 giây. Sau thử nghiệm, RAM khả dụng 2,2 GiB, swap đã dùng 96 KiB. Chưa thử qua tên miền hoặc với tài khoản đăng nhập.

## 10–11. Chuyển tunnel và thử chẩn đoán

- [x] **10.1–10.3** Đã gỡ stack thử nghiệm và chạy `dc up -d cloudflared` trong `~/agrivision`. Log lúc 10:20 UTC ngày 13/12 ghi nhận 4 kết nối QUIC và các kiểm tra DNS, UDP, TCP, Cloudflare API đều đạt.
- [x] **10.4** Ngày 13/12, API Cloudflare báo tunnel `tomari-staging` healthy, cấu hình phiên bản 2 trỏ `staging.tomari.id.vn` tới `http://frontend:3000`. Truy cập `/diagnose` khi chưa có phiên chuyển tới Cloudflare Access.
- [x] **11. Chẩn đoán thực tế** Người triển khai xác nhận đã thử thành công. Ảnh trình duyệt tại `/diagnose` hiển thị “Cháy lá sớm” với độ tin cậy 85,6% và thông báo đã lưu vào hồ sơ.

## Vận hành sau triển khai

- [x] Người triển khai xác nhận đã thay token R2. API Cloudflare xác nhận Access bảo vệ `staging.tomari.id.vn` với chính sách Allow `team-members` và phiên 24 giờ.
- [x] **12.2** Ngày 13/12, sau khi triển khai, API Cloudflare xác nhận `Tomari Staging - Bypass API Cache` đang bật với `cache: false` cho hostname `staging.tomari.id.vn` và đường dẫn bắt đầu bằng `/api/`. Chưa kiểm tra header của phản hồi trong phiên đăng nhập.
- [x] **12.3** Ngày 13/12, API Cloudflare xác nhận `Tomari - AI Prediction Rate Limit` đang bật. Rule đếm theo IP và trung tâm dữ liệu Cloudflare, ngưỡng 5 yêu cầu trong 10 giây, chặn 10 giây. So khớp chính xác `/api/predictions` gồm GET và POST trên mọi hostname được proxy trong zone. Chưa thử kích hoạt chặn. [Giới hạn gói Free](https://developers.cloudflare.com/waf/rate-limiting-rules/).
- [x] **12.4** Ngày 13/12, API zone báo Full, Universal SSL bật, TLS tối thiểu 1.2, TLS 1.3 bật, Always Use HTTPS và Automatic HTTPS Rewrites bật, HSTS tắt. Bot Fight Mode bật. Kiểm tra ngoài phiên đăng nhập tại `/diagnose` cho thấy HTTP 301 sang HTTPS, bắt tay TLS 1.3 với chứng chỉ hợp lệ cho `*.tomari.id.vn`, sau đó HTTP 302 tới Cloudflare Access.
- [x] **12.5** Ngày 13/12, người vận hành xác nhận chủ động tắt cảnh báo Tunnel Down cho `tomari-staging` vì VM thường xuyên bật, tắt theo từng đợt kiểm thử. API Cloudflare xác nhận chính sách `tunnel_health_event` chỉ áp dụng cho `tomari-prod`. Chưa thử gửi email.

## 13. Sao lưu PostgreSQL thủ công lên R2

| Bước | Kết quả ngày 13/12/2026 |
|---|---|
| 13.1–13.4 | Đã tạo `agrivision-backups-staging` và `agrivision-backups-prod`, tách khỏi bucket ảnh. Ảnh Dashboard cho thấy hai nhóm rule theo prefix `daily/`, `pre-deploy/` và `pre-migration/`. Không thấy rule xóa cho `manual/`. Chưa đối chiếu đầy đủ thời hạn thực tế. |
| 13.5.1–13.5.4 | Cấu hình remote `r2-staging` trong `~/.config/tomari-backup/rclone.conf` (quyền `600`). Lần upload đầu báo HTTP 501, lần thử lại thành công. Tệp thử 5 MiB tải về khớp SHA-256 và từng byte. Đã xóa tệp thử này trên R2 và VM. |
| 13.5.5–13.5.9 | Dùng `age` v1.4.0 trên Windows và VM. Khóa riêng staging nằm trên Windows. VM chỉ nhận `~/.config/tomari-backup/public-key.txt`, SHA-256 khớp với Windows. Tệp mẫu mã hóa trên VM, tải qua R2 rồi giải mã trên Windows khớp SHA-256 gốc. |
| 13.5.10 | Script `~/scripts/backup-postgres.sh` trên VM có quyền `700`, qua `bash -n`. Truy vấn trước khi chạy báo `agrivision_db` có dung lượng 9.631 kB. |
| 13.5.11 | Người triển khai xác nhận đã chạy `~/scripts/backup-postgres.sh manual` sau import. Script chuyển trực tiếp đầu ra `pg_dump -Fc` qua `age`, tải tệp `.dump.age` lên `agrivision-backups-staging/manual/` và đối chiếu SHA-256 khi đọc lại. Ảnh cuối không hiển thị tên object hoặc checksum của bản dump thật. |

**Phạm vi xác minh.** Đã thử giải mã tệp mẫu. Chưa thử khôi phục PostgreSQL từ bản dump trên R2 và chưa đặt lịch sao lưu tự động. Hai bản dump cục bộ trước migration và trước import vẫn còn trên VM.

**Trạng thái cuối phiên.** PostgreSQL, AI, backend và frontend đều `healthy`, cloudflared ở trạng thái `Up`. VM còn 2,3 GiB RAM khả dụng và 22 GiB trống trên ổ gốc, đã dùng 245 MiB swap.

## 14. IP và giới hạn yêu cầu

Ngày 13/12/2026, bản `2aa17884` chạy trên mạng `agrivision_default`. Khi gọi `/api/health` qua Next.js, cả 15 yêu cầu trả 200. `ss` ghi nhận frontend `172.19.0.5` kết nối trực tiếp đến backend `172.19.0.4:8080`. Đây là địa chỉ TCP tại thời điểm đo. Chưa ghi nhận giá trị `RemoteIpAddress` tại nơi tính hạn mức.

| Thời điểm UTC | Kết quả từ log backend của `POST /api/predictions` |
|---|---|
| 11:55–11:57 | Hai dự đoán đã đăng nhập trả 201. Hai dự đoán khách trả 200. |
| 11:58:33–11:59:06 | 10 form thiếu ảnh trả 400. Yêu cầu thứ 11 trả 429 tại backend, trình duyệt hiển thị `Retry-After: 60`. Phù hợp với [mặc định 10 lần/phút](../../backend/src/AgriVision.API/Middleware/StorageTrafficLimits.cs#L22). |
| 12:02:08 | Yêu cầu tiếp theo trả 200, cách lần 429 khoảng 182 giây. Đã qua cửa sổ một phút, chưa thể kết luận hai IP dùng chung hay tách hạn mức. |

Chưa kiểm tra riêng hạn mức đăng nhập hay việc Cloudflare chặn yêu cầu. Tạm dừng phần IP, chưa sửa proxy hoặc backend.

## 15. Kiểm tra bảo mật backend

**Ưu tiên xử lý JWT trong log SignalR.** Bản bàn giao nội bộ gồm 16 mục SEC và tiêu chí nghiệm thu. Các kết quả dưới đây ghi nhận phiên kiểm tra 13/12/2026 trước khi sửa.

| Bước | Kết quả và giới hạn kiểm tra |
|---|---|
| 15.1 Docker | Backend chạy .NET 9.0.23, UID 1654. PostgreSQL UID 70, Python AI UID 0. Không container nào bật privileged. Không publish 3000, 8080, 8000 hoặc 5432 ra host. Chưa đối chiếu firewall SSH của GCP trong đợt này. |
| 15.2 HTTP | Backend Production, Swagger tắt, 3 đường dẫn Swagger trả 404. Trong 4 origin thử, chỉ staging nhận header CORS cho GET có Authorization. HTTP 301 sang HTTPS, HTTPS 302 qua Access. Chưa xác minh đầy đủ header của trang sau Access. |
| 15.3 Phiên | Google login 200, đọc thông tin phiên 200, logout 204. Tổng phiên từ 5 lên 6, đang hoạt động từ 1 về 0, thu hồi từ 4 lên 6. Sau khi tải lại vẫn là khách. Chưa kiểm tra riêng JWT đã thu hồi trên staging. |
| 15.4 Phân quyền | Staging có 2 User đang hoạt động, chưa có Admin. Người thử xác nhận giao diện khách và User đạt. Người triển khai báo [SecurityAuthorizationTests](../../backend/tests/AgriVision.ApiTests/Controllers/SecurityAuthorizationTests.cs) đạt 33/33 trên Windows với DB cô lập. Chưa xác nhận 401/403 của API quản trị trên staging. |
| 15.5 Cách ly | Người thử xác nhận hai tài khoản chỉ thấy dữ liệu riêng, kể cả khi chuyển tài khoản trên cùng trình duyệt. |
| 15.6 R2 | Bucket ảnh staging tắt r2.dev, không có custom domain hoặc CORS. Người thử báo các bước upload và đọc lại ảnh đạt. Cả 5 ảnh còn hiệu lực và có thời hạn 30 ngày, 0 ảnh chờ dọn, 0 upload chờ xử lý. Chưa xác nhận lịch dọn ảnh. |
| 15.7 PostgreSQL | Backend dùng `agrivision_user` có quyền superuser, sở hữu DB và 19 bảng. `password_encryption=scram-sha-256`, `ssl=off`, `listen_addresses=*`, tối đa 100 kết nối. |
| 15.8 Log | Trong 42.924 dòng backend, 26 dòng khớp JWT đều thuộc `/api/session-events` có `access_token` (13 bắt đầu, 13 kết thúc). Container thiếu `/app/appsettings.json`. Cả 5 container dùng `json-file`, không thấy giới hạn dung lượng hoặc số tệp. |
| 15.9 Dependency | Audit cục bộ tại commit staging. NuGet không báo cảnh báo ở 7 project. Frontend có 46 lượt cảnh báo, gồm 1 High trong cây production. PyPI có 8 CVE liên quan phiên bản torch đã pin. Người triển khai xác nhận đã chạy kiểm tra VM, còn thiếu đầu ra để đối chiếu. |
| 15.10 Bàn giao | Chốt 16 mục theo nhóm việc ngày 13/12/2026. Ưu tiên SEC-12. Chưa xác minh bản sửa trên staging. |

## Kiểm tra ứng dụng tiếp theo

- [ ] Bổ sung kết quả VM và ghi bằng chứng nghiệm thu từng mã SEC sau khi triển khai bản sửa.
- [ ] Xác nhận SMTP, quyền quản trị, theo dõi lỗi và lịch bật/tắt VM của nhóm.
