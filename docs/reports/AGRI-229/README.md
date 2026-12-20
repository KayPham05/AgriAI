# AGRI-229 · Dọn Docker image trên VM

[PR #152](https://github.com/KayPham05/AgriAI/pull/152) đã merge. Đã cài [controller](../../../.github/scripts/staging.py) trên cả hai VM. Staging đã dọn tag thực tế. Production chờ lần phát hành đổi SHA. [Kế hoạch](../../plans/AGRI-229-docker-image-cleanup-plan.md) · [Test](../../../.github/scripts/test_staging.py).

| Phạm vi | Trạng thái |
|---|---|
| Python 3.12 local | 85/85 test controller, nằm trong 145/145 test Python của `.github/scripts` |
| Hai P2 bảo vệ rollback | 3 test mới, 5 tình huống đã tái hiện trước khi sửa và đạt sau khi sửa. Sai SHA, inspect lỗi hoặc ID lệch đều bỏ toàn bộ lượt dọn |
| Docker Desktop local | 6/6 tag mẫu có ID khớp theo thứ tự giữa ls và inspect theo lô. Chỉ đọc, lệnh xóa dùng mock |
| CI `python-tests` · PR #152 | [Run 50302015822](https://github.com/KayPham05/AgriAI/actions/runs/50302015822/job/155158443759) trên SHA `8cf2b018feaa9f1604a34b4ba8e9171e9cf04572` đang chạy lúc 20:11 ngày 18/12/2026 (+07:00) |
| CI `python-tests` · lần trước | Job đạt trên SHA `ef2b0fe2bb6a7529dbbde7a4a55885d298ea4b29`. Toàn bộ [run 50301547478](https://github.com/KayPham05/AgriAI/actions/runs/50301547478/job/155156540815) bị hủy |
| tomari-staging-vm | Cron 20:35 ngày 18/12/2026 (+07:00) triển khai thành công `7331e826a16222f35432b4bf2027aa6ce277c929`, có biên nhận backup, không rollback |
| tomari-prod-vm | Đã cài cùng controller lúc 21:26 ngày 18/12/2026 (+07:00). Ứng dụng vẫn ở `v1.1.0`, chưa kiểm chứng xóa thực tế |

### Chờ lần phát hành Production đổi SHA để nghiệm thu

**AGRI-229 còn In Progress.** [PR #153](https://github.com/KayPham05/AgriAI/pull/153) chỉ cập nhật tài liệu. Merge PR không đổi SHA ứng dụng đang chạy trên Production. Lượt cron 21:31 ngày 18/12 xác nhận controller bỏ qua khi SHA không đổi. Ngay cả khi có tag phiên bản mới trỏ đến cùng SHA, `deploy-tag` cũng chỉ kiểm tra ứng dụng và ghi marker, không gọi cleanup.

Dùng lần phát hành thật tiếp theo đã được duyệt qua `deploy-tag` hoặc `promote` khi không có pause. Không tạo release riêng để thử. Trước khi chuyển Done, ghi lại kết quả riêng của Production cho ba mốc sau.

1. **Trước phát hành** — Ghi SHA active/previous, tag và ID image, ID được mọi container tham chiếu và dung lượng trống.
2. **Sau khi đổi SHA thành công** — Đối chiếu tag thực tế đã gỡ và dung lượng. Giữ đủ 3 ref mới và 3 ref của bản vừa thay thế, cùng các ID được bảo vệ. Nếu trước đó vẫn chạy `debdc25c` thì đây là bản previous mới. Xác nhận hai endpoint health trả 200, lock đã nhả, không có pause mới. Kiểm tra marker theo luồng phát hành (`deploy-tag` ghi marker, `promote` không tự ghi).
3. **Cron kế tiếp cùng SHA** — Xác nhận có lượt fetch mới, không triển khai hay dọn lặp. Nếu không có tag đủ điều kiện xóa, ghi “chưa kiểm chứng xóa thực tế” và giữ phần nghiệm thu này mở.

### Staging · 18/12/2026 (+07:00)

Controller cũ lưu ở `~/scripts/staging.py.before-20261218T133236Z`. Controller mới khớp Git blob `12d66832871aa588a366a84a50038ea3d340fc51`, quyền 700.

| Bước | Tag ứng dụng | Dung lượng trống |
|---|---|---:|
| Trước khi dọn | 30 tag, active `b9eab8df`, previous `c37cbbc2` | 4,61 GiB |
| Dọn tay dưới lock | Gỡ 9 tag thuộc `cd4d5d33`, `03c46eb4`, `905539ee`. 23 tag còn lại giữ nguyên ID, gồm cả 2 tag hạ tầng | 11,39 GiB |
| Sau pull | 24 tag ứng dụng, gồm 3 tag mới | 9,14 GiB |
| Cleanup tự động lúc 20:37:33 | Gỡ 18 tag thuộc `c37cbbc2`, `55fe7073`, `debdc25c`, `8f2703cb`, `a5ea5ddb`, `0a34be0c` | 22,71 GiB |

ID rút gọn theo thứ tự frontend, backend, ai-service. Active `7331e826` giữ `a07f6f7a916f`, `dd775867be5a`, `3082382c1a03`. Previous `b9eab8df` giữ `d6e100302e7d`, `51a63e2fd773`, `8e28c2581adf`. PostgreSQL và Cloudflared giữ nguyên ID.

Qua Next.js nội bộ, `/api/health` và `/api/health/deps` đều HTTP 200, database và aiService Healthy. Truy cập domain không có phiên xác thực trả 302 tới Cloudflare Access ở cả hai đường dẫn.

Cron 20:40:05 fetch lại cùng SHA. Không dọn lặp, không có `cleanup incomplete`, lock đã nhả và không có `paused`. History, ID của 5 container và 6 image ứng dụng không đổi. Restart count đều 0. Hai endpoint nội bộ vẫn trả 200. Đĩa giảm từ 88% xuống 40% sử dụng.

### Production · 18/12/2026 (+07:00)

Đã sao lưu `~/scripts/staging.py.before-20261218T142638Z` và thay controller dưới deployment lock. File mới quyền 700, cùng SHA-256 `e7d9dc40172f07b7905505524f0bb8d1f0a52acb69ff9af4420a9a0c4acc657f` với Staging. Không phát hành ứng dụng.

| Bản | ID rút gọn theo thứ tự frontend, backend, ai-service |
|---|---|
| Active `debdc25c` · `v1.1.0` | `da23fae2bde4`, `3eff19cc1a81`, `7da36c9ff3b5` |
| Previous `cd4d5d33` · `v1.0.0` | `15f528e78a3d`, `f28a7dad9af8`, `b44a77f39060` |

Giữ nguyên 12 tag, gồm cả 3 tag cũ thuộc `71979aa5`. Đĩa trống 20,58 GiB trước và sau cài. Khi phát hành SHA mới, cần đối chiếu lại inventory, marker, health và cron kế tiếp. Việc còn đủ image previous không thay thế kiểm tra tương thích schema trước rollback.

Cron `deploy-tag` fetch lúc 21:31:02. Không có tag mới. Marker, active, previous, history, release log và ID của 5 container không đổi. Không pause, lock đã nhả, restart count đều 0. Qua cả Next.js nội bộ và `https://tomari.id.vn`, `/api/health` và `/api/health/deps` trả HTTP 200, database và aiService Healthy.

[Nhật ký](../../task-logs/AGRI-229/AGRI-229-image-cleanup.md)
