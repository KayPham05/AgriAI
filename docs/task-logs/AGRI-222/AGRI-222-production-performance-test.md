# AGRI-222 · Production Performance Test
- **Owner** [kats205](https://github.com/kats205) | **Branch** `AGRI-222-production-performance-test` | **Pull request** [#150](https://github.com/KayPham05/AgriAI/pull/150)
- **Report** [Production Performance Test](../../reports/AGRI-222/README.md#production-performance-test) · [k6 replay](../../reports/AGRI-222/k6-replay.html) | **Status** Ready for PR
- **Next / Blocker** AC3 đạt theo cấu hình tương đương. RAM PostgreSQL tăng trong Soak, tiếp tục theo dõi. Chưa có hóa đơn GCP.

### [2026-12-17 19:39 +07:00] Chuẩn bị và Smoke
- **Changed** Dùng v1.1.0 sau Guard API, 4 tài khoản QA riêng và máy phát Singapore.
- **Verified** Smoke 1 VU × 2, 20/20 HTTP thành công, p95 Predict 9.096 ms. Đã đối soát 2 job Smoke cùng 1 job admin có duyệt riêng.
- **Remaining** Đo Load sau khi xác minh lại đợt stop/start chủ động của team.

### [2026-12-17 20:12 +07:00] Load chuẩn
- **Changed** Chạy 1→2→3→4→1, 180s/bậc, không đổi logic k6.
- **Verified** 523 vòng, B = 3, hồi phục 78,43s. Dọn 104 ảnh và máy phát. Cảnh báo 5xx đã đóng.
- **Remaining** Spike 6 VU, Cold, Soak và xác nhận.

### [2026-12-17 20:33 +07:00] Spike và Cold
- **Changed** Thêm 2 tài khoản thử, một VM và firewall tạm. Restart riêng AI lúc 20:30:21,177 sau Spike.
- **Verified** 216 vòng Spike, hồi phục 81,81s. Cold 1/1, dọn lần lượt 47 và 1 ảnh.
- **Remaining** Soak với timer dự phòng hoàn nguyên sau 150 phút.

### [2026-12-17 21:45 +07:00] Soak bị ngắt
- **Changed** 20:33:12–20:33:20 backend `219bd8fe` → `18db9543` quota 1.300. Dừng 21:39:40 sau 60s thiếu 201, k6 exit 105.
- **Verified** 429 DELETE 204. Worker dọn 399, hoàn nguyên `fb065554` lúc 21:44:27, dọn tiếp 30 sau backoff. Hàng đợi sạch, GET plants kiểm tra lại 200.
- **Remaining** Chạy đủ 2 giờ độc lập sau preflight và xác nhận cửa sổ với Guard API. Không cộng thời lượng.

### [2026-12-17 23:54 +07:00] Soak đủ 2 giờ
- **Changed** 21:46:18–21:46:25 backend `fb065554` → `f1e61741`. Soak 1 VU từ 21:47:20 đến 23:47:20.
- **Verified** Dọn 758 ảnh, 16 lô. 23:54:03 backend `d802c3da` healthy, hash Compose gốc `51fe1e4e16b999a7673688e65ffa8fd02614a0075bb63581156c7c025a95e8ab`, không còn override, quota mặc định 100, timer inactive.
- **Remaining** Kiểm chứng 2 VU với timeout 15s. Theo dõi RAM PostgreSQL.

### [2026-12-18 00:00 +07:00] Xác nhận và giải phóng Production
- **Changed** Chạy 2 VU × 180s. Dọn 25 ảnh, máy phát, đĩa, IP, firewall và kết thúc giám sát tạm. Báo Guard API giải phóng cửa sổ.
- **Verified** 25/26 Predict 201, 1 timeout backend → 503, k6 exit 99. Đối soát DB/R2 sạch, health 200/200, quota 100, Ops Agent và cron active, lock rảnh.
- **Remaining** Không nghiệm thu 2 VU. Không tự đổi CPU/RAM hoặc timeout. Chưa có hóa đơn GCP cuối kỳ.

### [2026-12-18 00:03 +07:00] Tổng hợp bằng chứng
- **Changed** Cập nhật plan, nối README và lưu CSV tổng hợp. Giữ lịch sử model của PR #119.
- **Verified** Đối chiếu 24 dòng theo pha, 60 dòng RAM/log, 5 lượt chính và 2 lượt bổ sung trong bảng dọn.
- **Remaining** AC3, xu hướng RAM và nguyên nhân GET timeout. Không cập nhật Jira.

### [2026-12-18 00:04 +07:00] Đối chiếu timeout và thời điểm phát tải
- **Changed** Bổ sung phân tích AC3 vào README từ dữ liệu đã lưu.
- **Verified** Hai POST đầu cách nhau 5,02s so với 2,45 ms. Đối chiếu Next 16.4.5 với lockfile bản phát hành, timeout proxy mặc định 30s theo mã cục bộ.
- **Remaining** Chưa xác nhận runtime proxy, chưa duyệt cấu hình mới hoặc máy phát bổ sung. Không tác động Production.

### [2026-12-18 00:18 +07:00] Đối soát chi phí máy phát
- **Changed** Bổ sung [số liệu chi phí](../../reports/AGRI-222/perf/cost.csv) cho ba đợt.
- **Verified** Cloud Audit Logs ghi đủ 3 lần tạo và 3 lần xóa. Cloud Monitoring có 30, 21 và 222 điểm gửi mạng. Tính lại tổng ước tính 0,2474 USD trước thuế.
- **Remaining** Chưa có hóa đơn thực tế. Chưa duyệt thử timeout mới và thêm máy phát cho AC3.

### [2026-12-18 00:19 +07:00] Đối chiếu ba cụm timeout
- **Changed** Lưu [mốc timeout và AI hoàn tất kế tiếp](../../reports/AGRI-222/perf/timeouts.csv) từ log đã lọc.
- **Verified** Hai cụm trong Load và một cụm khi xác nhận, chênh 570–1.830 ms. Thiếu ID liên kết nên chỉ đối chiếu theo thời gian.
- **Remaining** AC3 chờ duyệt thử timeout và máy phát bổ sung. Không phát tải.

### [2026-12-18 10:45 +07:00] AC3 thử 20 giây và hoàn nguyên
- **Changed** Sau khi Guard API nhường cửa sổ, backend `d802c3da` → `9b30842b` lúc 10:37:50, nhận 20s. Chạy duy nhất 2 VU × 180s. Backend `277f4bd8` trở lại 15s lúc 10:43:21, hash gốc khớp, timer inactive.
- **Verified** 116/116 HTTP đúng mã, 26 vòng, exit 0. Worker dọn 26 job, 26 HEAD 404, 9 ảnh live 200, 24 object khác khớp ETag. DB 16/9/9, 0 job. Không còn tài nguyên máy phát. Giải phóng cửa sổ 10:44:48.
- **Remaining** Chưa duyệt 20s lâu dài. [Báo cáo](../../reports/AGRI-222/README.md#production-performance-test) tách hai lượt xác nhận. Chưa có hóa đơn cuối kỳ.

### [2026-12-18 10:51 +07:00] Dashboard ngoại tuyến và kiểm tra số liệu
- **Changed** Bổ sung [dashboard](../../reports/AGRI-222/performance-report.html), [JSON](../../reports/AGRI-222/perf/summary.json) và bảng 9 dòng trong README. Stress là hai bậc Load 3–4 VU.
- **Verified** Chromium offline ở 320, 390, 768 và 1.440 px, xem ảnh desktop và mobile. Kiểm tra bộ lọc và JSON tải xuống khớp 7 CSV, E.6 và 9/9 dòng Markdown. PostgreSQL đủ 7.200 mẫu trong 12 khoảng.
- **Remaining** AC3 chờ duyệt cấu hình chính thức. Không chạy thêm tải, chưa có hóa đơn GCP cuối kỳ.

### [2026-12-18 10:52 +07:00] Xác minh đường cấu hình AC3
- **Changed** Ghi phương án áp dụng và hoàn nguyên timeout trong plan.
- **Verified** Đọc Compose và controller tại `debdc25c`. Bằng chứng hoàn nguyên lúc 10:43 ghi nhận timeout hiệu lực 15s.
- **Remaining** Cần duyệt cấu hình lâu dài trước khi thay đổi VM. Chưa thay đổi Production.

### [2026-12-18 11:00 +07:00] Áp dụng chính thức timeout AI 20 giây
- **Changed** Trong cửa sổ riêng với Guard API, chỉ đổi timeout và recreate backend theo phê duyệt. Đồng bộ plan, README, HTML và [bằng chứng](../../reports/AGRI-222/perf/production-verification.json).
- **Verified** Cấu hình hiệu lực khớp override của lượt 2 VU × 180s đã PASS trước đó. Sau khi lưu, guest 200 đúng nhãn trong 8,576s, health 200/200, 5 image và CPU/RAM không đổi, DB/R2 nguyên vẹn. Không rollback, đã dọn timer và bản sao tạm.
- **Remaining** Không chạy lại Load đã PASS. Cần tiếp tục quan sát RAM PostgreSQL, CPU và cảnh báo thư viện lúc khởi động. Jira và Git remote giữ nguyên.

### [2026-12-18 11:23 +07:00] Rà soát trước commit
- **Changed** Chuyển 13 file performance sang nhánh từ `origin/main` tại `b9eab8df`. Tách đỉnh tài nguyên 15s và 20s, ghi rõ cơ sở AC3, bổ sung [số liệu theo pha](../../reports/AGRI-222/perf/stages.csv) và cảnh báo RAM trong README và HTML.
- **Verified** Guard API xác nhận cùng nhánh và SHA. Hash 13 file trước và sau khi chuyển khớp. Đếm theo giờ log được 208 lượt chuyển tới AI trong Load và 72 trong Spike. Guard ghi PostgreSQL 64 MiB lúc 11:21–11:22 trên cùng tiến trình. Không chạy lại tải.
- **Remaining** Chưa có số Cloudflare qua/chặn và backend nhận đầy đủ theo pha hoặc hóa đơn cuối kỳ. Theo dõi RAM khi dữ liệu tích lũy. Chờ duyệt commit, push và PR.

### [2026-12-18 11:30 +07:00] Chuẩn bị PR vào main
- **Changed** Đã duyệt đưa 13 file tài liệu và bằng chứng AGRI-222 lên nhánh chung. Giữ riêng thay đổi ngoài phạm vi.
- **Verified** Đối chiếu lại 9 dòng tổng hợp Markdown, 7 CSV, JSON xuất từ HTML, 7.200 mẫu PostgreSQL và cấu hình chính thức. Lịch sử model nguyên vẹn.
- **Remaining** Chờ CI và người phụ trách review PR. Chưa merge.

### [2026-12-18 11:38 +07:00] Bổ sung k6 replay
- **Changed** Liên kết hai HTML trong README và ghi [lệnh xuất HTML](../../../.agents/commands/performance.md#export-k6-html) trực tiếp hoặc từ dữ liệu đã lưu.
- **Verified** Mở offline cả 7 lượt và đối chiếu tổng HTTP với điểm đo. Dashboard tổng hợp giữ nguyên. Không chạy lại tải.
- **Remaining** Không có replay Smoke riêng hoặc threshold gốc. Dùng bảng theo kịch bản để đối chiếu Predict.

### [2026-12-18 12:03 +07:00] Đồng bộ thông tin PR và chi phí
- **Changed** Cập nhật người phụ trách, liên kết PR #150 và tổng chi phí ước tính của bốn máy phát trong kết luận.
- **Verified** Đối chiếu 16 file của PR và [bốn dòng chi phí](../../reports/AGRI-222/perf/cost.csv). Tổng trước thuế là 0,2474 + 0,00631 = 0,25371 USD.
- **Remaining** Chờ CI và review. Chưa có hóa đơn cuối kỳ.
