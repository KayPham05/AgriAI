# AGRI-226 · Phát hành Production theo tag (vX.Y.Z) và dọn Docker image trên Staging

- **Jira:** `AGRI-226` · **Branch:** `AGRI-226-prod-release-tag` (từ `main` `03c46eb4`)
- **Nguồn:** [staging.py](../../.github/scripts/staging.py), [test_staging.py](../../.github/scripts/test_staging.py), [ci_cd_plan.md#production](ci_cd_plan.md#production), [vps_deployment.md](../vps_deployment.md), [AGRI-225 README](../reports/AGRI-225/README.md)

**Mục tiêu:** Phát hành Production bằng `gh release create vX.Y.Z --target <SHA đã nghiệm thu trên Staging>`. Cron trên `tomari-prod-vm` tự phát hiện tag mới và gọi lại luồng `promote` sẵn có. GitHub Actions không có quyền vào VM.

**Mục tiêu Staging:** Sau mỗi lần tự động triển khai thành công một SHA mới, giữ bản đang chạy và bản rollback, chỉ dọn image ứng dụng cũ trên VM.

**Ngoài phạm vi:** nút Approve qua GitHub Environments, SSH từ Actions, tự migrate, changelog, ruleset mới, build mobile (`mobile-v*`), tạo tag thử `vX.Y.Z` trên GitHub, dọn image trên Production hoặc xóa image trong Artifact Registry.

## Luồng `deploy-tag` (chỉ `tomari-prod-vm`, chạy trong `run_locked`)

1. Có `paused` thì ghi log và thoát 0.
2. Hai lệnh fetch nằm **ngoài** `try`, mỗi lệnh `timeout=120`. Lỗi mạng chỉ làm thoát 1 để lượt sau thử lại, không tạo `paused` và không gửi email.
   - `git fetch origin --prune "+refs/tags/*:refs/tags/*"`
   - `git fetch origin refs/heads/main`, rồi gán `main = FETCH_HEAD`
3. Khởi tạo `tag = sha = None` trước `try`. Trong `try`:
   1. Nếu có `release-tag.json`, gán `tag`/`sha` từ file. Nếu `refs/tags/<tag>^{commit}` khác `sha` (tag bị dời hoặc bị xóa) thì raise.
   2. Chọn tag lớn nhất khớp `TAG = re.compile(r"v(\d+)\.(\d+)\.(\d+)")` (dùng `fullmatch`, so theo tuple số). Không có tag, hoặc tag `<=` tag đã lưu, thì thoát 0. Nếu có tag mới, gán `tag` mới và đặt `sha = None` để `paused` không ghép tag mới với SHA cũ.
   3. Lấy `sha = rev-parse refs/tags/<tag>^{commit}`. Nếu `git merge-base sha main` khác `sha` (tag không nằm trên `main`) thì raise. Không bắt exception ở bước này, để SIGTERM và lỗi git giữ nguyên thông báo gốc.
   4. Nếu `active.exists() and json.loads(active.read_text()) == release(sha)` (giống `update()`) thì chỉ ghi `release-tag.json` (`tag`, `sha`, `timestamp`) rồi thoát 0.
   5. Gọi `image_published(target)`, tách từ `update()`. Gặp `manifest unknown` thì ghi log chờ và thoát 0. Lỗi registry khác vẫn raise để `paused` và gửi email. Bước này chỉ chạy khi có tag mới đang chờ, nên rất hiếm khi gặp lỗi thoáng qua.
   6. Gọi `prepare(target, promote=True, tag=tag)`. Hàm này đã có `guard()` cho GUARDED và cho migration của bản trước. Thành công thì ghi `release-tag.json`.
4. Khối `except (Exception, KeyboardInterrupt)` (giống `prepare()`):
   - Nếu chưa có `paused`: tạo `event = dict(tag=tag, sha=sha, reason=str(exc))`, gọi `record(event, result="aborted")`, rồi `save(paused, event)`. Dùng chung một dict giống `rollback()` để `paused` khớp `history.jsonl`.
   - Gửi một dòng `logger -t tomari-release "deploy-tag ..."`, tối đa 300 ký tự, rồi raise.
   - Lượt sau gặp `paused` nên email chỉ gửi 1 lần.
   - Lỗi trong khối backup đã được `prepare()` ghi `paused` kèm `backup_ref` (xem 0.1), nên không có dòng history trùng.

## Giai đoạn 0 — Code và unit test (chỉ sửa `staging.py` và `test_staging.py`)

- [x] **0.1 `staging.py`:**
  - Thêm `TAG`, `image_published()`, `deploy_tag()` và subcommand `deploy-tag`.
  - `prepare(..., tag=None)` ghi `event["tag"]`. Dòng 401 đổi thành `if manual or tag:`. Dòng 383 đổi thành `no_rollback and HOST != "tomari-prod-vm" and migrations_changed("local")`.
  - Đổi thành `promote(sha, no_rollback=False)` và thêm cờ `--no-rollback`.
  - `run_locked` chặn `deploy-tag` ngoài Prod và truyền `no_rollback` cho `promote`.
- [x] **0.2 `test_staging.py`:** viết test đỏ trước, mở rộng fake `git` cho `tag -l`, `rev-parse`, `merge-base`.
  1. Chọn đúng `v1.10.0 > v1.9.0`; bỏ `mobile-v*`, pre-release và tag sai mẫu. Không deploy khi không có tag hoặc tag `<=` tag đã lưu (kể cả sau rollback tay).
  2. Có `paused` thì 0 lệnh. Fetch lỗi thì raise, không tạo `paused`, không gọi `logger`.
  3. Gọi 2 lần liên tiếp cho từng ca: GUARDED, migration lệch ở bản trước, tag ngoài `main`, tag đã lưu bị dời hoặc bị xóa (kể cả khi có tag mới hơn), lỗi registry khác `manifest unknown`. Kết quả mong đợi: `logger` đúng 1 lần, `paused` có `tag`/`sha`/`reason`, không chạy `up`, không ghi `release-tag.json`.
  4. Tag trùng SHA active: chỉ ghi `release-tag.json`, không gọi manifest/backup/up/logger.
  5. Các ca deploy:
     - `manifest unknown`: chờ sạch.
     - Deploy đạt: history có `tag` và `promote=True`, ghi `release-tag.json`.
     - Lỗi sau backup: 1 dòng `aborted`, `paused` giữ `backup_ref`.
     - Deploy lỗi: tự rollback, có `paused`, `logger` 1 lần, không ghi `release-tag.json`.
  6. `run_locked("deploy-tag")` bị chặn trên Staging. `promote --no-rollback` trên Prod không tạo `local-incompatible` và chạy được khi backend cũ đã dừng.
- [x] **0.3** Chạy `python -m py_compile` và `git diff --check`. Chạy một lần toàn bộ `.github/scripts` bằng `python -B -m unittest discover` trên Docker `python:3.12-bookworm`: phải đạt 100%, 0 skip.

## Giai đoạn 0.5 — Tự động dọn Docker image trên Staging

- [ ] **0.5.1 Điểm chạy.** Trong `update()` trên `tomari-staging-vm`, chỉ dọn sau khi `prepare()` triển khai SHA mới thành công, health check đạt, đã ghi nhận thành công và cập nhật cả hai file trạng thái. Giữ nguyên khóa của `run_locked` đến khi dọn xong. Không thêm cron. Bỏ qua nếu đang pause, SHA không đổi, chờ image, deploy lỗi hoặc dùng `--no-rollback`. Không gọi từ `deploy-tag`, `promote`, rollback hay repair.
- [ ] **0.5.2 Kiểm tra trước khi xóa.** Xác minh hostname và Docker daemon cục bộ của Staging. Đọc lại `active.json` và `previous.json`, đối chiếu với SHA mới và SHA trước deploy. Yêu cầu hai bộ release hợp lệ, khác nhau, đủ 3 image mỗi bộ trên VM và ID của bản active khớp container đang chạy. Nếu thiếu dữ liệu, gặp bản `local`, trạng thái không khớp hoặc kiểm tra lỗi, bỏ qua toàn bộ và ghi lý do.
- [ ] **0.5.3 Chọn và xóa image.** Chỉ xét tag SHA đủ 40 ký tự hex của `frontend`, `backend`, `ai-service` thuộc đúng `asia-southeast1-docker.pkg.dev/tomari-staging/tomari`. Loại mọi ID thuộc hai bản được giữ hoặc được container sử dụng, kể cả container đã dừng. Kiểm tra lại tag và ID trước khi xóa từng `repository:tag` bằng `docker image rm --no-prune`. Cấm force và prune diện rộng. Giữ PostgreSQL, Cloudflared, volume, backup và mọi image ngoài phạm vi.
- [ ] **0.5.4 Khi gặp lỗi.** Giới hạn thời gian chạy, dừng dọn khi kiểm tra hoặc xóa lỗi, ghi cảnh báo, số tag đã xóa và chênh lệch dung lượng đĩa. Giữ kết quả deploy thành công, không kích hoạt rollback hoặc tạo `paused` do lỗi dọn image.
- [ ] **0.5.5 Unit test.** Viết test trước trong `test_staging.py` với Docker giả. Kiểm tra thứ tự dưới lock, danh sách tag chính xác, ID dùng chung, container đã dừng, tag đổi giữa hai lần kiểm tra, không còn gì để xóa, lỗi giữa chừng và timeout. Mọi trường hợp bỏ qua ở 0.5.1–0.5.2 và mọi luồng Prod phải có 0 lệnh xóa. Chạy lại bộ kiểm tra 0.3 sau khi sửa code.

## Giai đoạn 1 — Ruleset

- [ ] **1.1** KayPham05 chụp ảnh ruleset tag `v*` ở trạng thái Active, chặn tạo, sửa, xóa với người không phải admin.
- [ ] **1.2** Tài khoản có quyền push nhưng không phải admin chạy `git push origin <SHA>:refs/tags/v0.0.0-ruleset-check` và phải bị từ chối. Nếu push lọt thì xóa tag ngay. Tag này không khớp `TAG` nên VM bỏ qua.

## Giai đoạn 2 — VM Prod

- [ ] **2.1** Dưới lock, cài `~/scripts/staging.py` với `chmod 700`. SHA-256 phải khớp Git blob và `py_compile` phải đạt.
- [ ] **2.2** Tạo Log-based Alert `tomari-release`: chép filter của Policy #6 `tomari-restart` và gửi tới `Tomari Prod Ops Email`. Chạy `logger -t tomari-release "test"` và xác nhận nhận đúng 1 email.
- [ ] **2.3** Cài cron `1-59/5 * * * *` để tránh phút 20:30 UTC của cleanup, vì cleanup dùng chung lock `flock -n`.
  - Dùng env giống dòng cron Staging: `umask 077`, `PATH`, `GIT_TERMINAL_PROMPT=0`. Bỏ `GIT_SSH_COMMAND` vì Prod clone bằng HTTPS ([AGRI-224 plan:28](AGRI-224-prod-infrastructure-plan.md)).
  - Ghi log vào `~/.local/state/tomari-prod/release.log` và thêm logrotate giống `update.log`.
- [ ] **2.4** Tạo tag thật duy nhất: `gh release create v1.0.0 --target cd4d5d3323815293d526acee5d34235e58039b11`.
  - Lượt cron kế tiếp phải ghi `release-tag.json` mà không deploy. Lượt sau đó không làm gì.
  - *Không rollback Prod thật:* AGRI-225 bước 1.6 đã diễn tập rollback, còn ca "sau rollback không deploy lại" đã có unit test 0.2.1. Cần người dùng duyệt sửa AC Jira cho khớp.

## Giai đoạn 2.5 — Triển khai và nghiệm thu trên Staging

- [ ] **2.5.1** Khi được phép triển khai, xác nhận đúng `tomari-staging-vm`, lưu bản script hiện tại và cập nhật riêng `~/scripts/staging.py` dưới deploy lock. Kiểm tra quyền `700`, SHA-256 và `py_compile` như bước 2.1. Giữ nguyên cron, cấu hình VM và dữ liệu.
- [ ] **2.5.2** Theo dõi lần `update` thành công tiếp theo có SHA mới và image cũ đủ điều kiện. Đối chiếu danh sách tag, ID, dung lượng đĩa và log trước/sau bước dọn. Xác nhận còn đủ 6 image active/rollback cùng PostgreSQL và Cloudflared. Có thể còn image được bảo vệ khác. Nếu chưa có tag đủ điều kiện, ghi nhận chưa kiểm chứng thao tác xóa thực tế.
- [ ] **2.5.3** Xác nhận bước dọn không làm đổi ID hoặc tăng restart count của container sau deploy. Kiểm tra `/api/health` và `/api/health/deps` trả HTTP 200 với database và AI healthy. Lượt cron cùng SHA không xóa thêm. Nếu bất thường, dừng triển khai tính năng và khôi phục script đã lưu dưới lock trước lượt tiếp theo.

## Giai đoạn 3 — Tài liệu, report, task log

- [ ] **3.1** Cập nhật `ci_cd_plan.md#production` và `vps_deployment.md` (bảng cron, bảng alert):
  - Quy ước tag: `v*` cho server, `mobile-v*` cho app (VM bỏ qua). Backend phải tương thích ngược với các bản app mobile đã cài.
  - Bản có GUARDED: làm theo mục "Migration một chiều" ([ci_cd_plan.md](ci_cd_plan.md#cập-nhật-và-rollback)), gồm sao lưu `pre-migration`, checkout SHA của tag và migrate thủ công. Sau đó chạy `promote --no-rollback <SHA>`. Không cần tắt cron vì `paused` đã chặn sẵn. Lượt cron sau sẽ ghi nhận tag.
  - Khi một tag lỗi:
    - Tag lỗi vẫn ở trạng thái chờ. Gỡ `paused` thì cron thử lại đúng tag đó. Muốn bỏ qua thì tạo tag vá mới **trước** khi gỡ `paused`.
    - Không `promote` tay một SHA khác khi tag lỗi còn chờ, vì `promote` xóa `paused`. Thay vào đó, dùng `rollback` (giữ `paused`) hoặc tạo tag mới trước.
  - Ghi rõ phạm vi dọn image Staging, cách kiểm tra hai bản được giữ và xử lý cảnh báo. Lưu bằng chứng 2.5 riêng với kết quả phát hành Prod.
- [ ] **3.2** Tạo `docs/reports/AGRI-226/README.md` ngắn và `docs/task-logs/AGRI-226/AGRI-226-prod-release-tag.md`. Không lộ secret. Chỉ commit hoặc tạo PR khi người dùng yêu cầu.
