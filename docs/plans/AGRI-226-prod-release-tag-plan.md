# AGRI-226 · Plan phát hành Production theo tag phiên bản (vX.Y.Z)

- **Jira:** `AGRI-226` · **Branch:** `AGRI-226-prod-release-tag` (từ `main` `03c46eb4`)
- **Nguồn:** [staging.py](../../.github/scripts/staging.py), [test_staging.py](../../.github/scripts/test_staging.py), [ci_cd_plan.md#production](ci_cd_plan.md#production), [vps_deployment.md](../vps_deployment.md), [AGRI-225 README](../reports/AGRI-225/README.md)

**Mục tiêu:** Phát hành Production bằng `gh release create vX.Y.Z --target <SHA đã nghiệm thu trên Staging>`. Cron trên `tomari-prod-vm` tự phát hiện tag mới và gọi lại luồng `promote` sẵn có. GitHub Actions không có quyền vào VM.

**Điều kiện phát hành.** Chính Git tag kích hoạt cron, kể cả khi chưa có GitHub Release. Trước khi tạo tag, đối chiếu SHA đầy đủ đã nghiệm thu trên Staging với commit thuộc `main` và digest của cả ba image trong bản publish tương ứng. Kiểm tra tag chưa tồn tại và không có tag cao hơn đang chờ. Cron chọn phiên bản cao nhất, có thể bỏ qua bản trung gian. Kiểm tra tổ tiên Git không chứng minh đã nghiệm thu.

**Ngoài phạm vi:** nút Approve qua GitHub Environments, SSH từ Actions, tự migrate, changelog, ruleset mới, build mobile (`mobile-v*`), tạo tag thử `vX.Y.Z` trên GitHub, đồng bộ script lên Staging VM và dọn Docker image.

## Luồng `deploy-tag` (chỉ `tomari-prod-vm`, chạy trong `run_locked`)

1. Có `paused` thì ghi log và thoát 0.
2. Hai lệnh fetch nằm **ngoài** `try`, mỗi lệnh `timeout=120`. Lỗi mạng chỉ làm thoát 1 để lượt sau thử lại, không tạo `paused` và không gửi email.
   - `git fetch origin --prune "+refs/tags/*:refs/tags/*"`
   - `git fetch origin refs/heads/main`, rồi gán `main = FETCH_HEAD`
3. Khởi tạo `tag = sha = None` trước `try`. Trong `try`:
   1. Nếu có `release-tag.json`, gán `tag`/`sha` từ file. Nếu `refs/tags/<tag>^{commit}` khác `sha` (tag bị dời hoặc bị xóa) thì raise.
   2. Chọn `vX.Y.Z` lớn nhất theo bộ ba số. Mỗi phần chỉ gồm chữ số ASCII, không có số 0 thừa ở đầu. Không có tag mới hơn tag đã lưu thì thoát 0. Khi chọn tag mới, đặt `sha = None` để tránh ghép với SHA cũ.
   3. Lấy `sha = rev-parse refs/tags/<tag>^{commit}`. Nếu `git merge-base sha main` khác `sha` (tag không nằm trên `main`) thì raise. Không bắt exception ở bước này, để SIGTERM và lỗi git giữ nguyên thông báo gốc.
   4. Nếu `active.json` khớp `release(sha)`, kiểm tra ID ba image với container đang chạy và hai đường dẫn health qua proxy. Chỉ ghi `release-tag.json` (`tag`, `sha`, `timestamp`) khi đạt. Không pull, backup hay khởi động lại.
   5. Gọi `image_published(target)`, tách từ `update()`. Gặp `manifest unknown` thì ghi log chờ và thoát 0. Lỗi registry khác vẫn raise để `paused` và gửi email. Bước này chỉ chạy khi có tag mới đang chờ, nên rất hiếm khi gặp lỗi thoáng qua.
   6. Gọi `prepare(target, promote=True, tag=tag)` để dùng lại guard, backup và rollback. Khi bản mới healthy, giữ `paused` đến khi ghi xong `release-tag.json` rồi mới gỡ. Rollback tay vẫn giữ pause.
4. Khối `except (Exception, KeyboardInterrupt)` (giống `prepare()`):
   - Nếu chưa có `paused`: tạo `event = dict(tag=tag, sha=sha, reason=str(exc))`, gọi `record(event, result="aborted")`, rồi `save(paused, event)`. Dùng chung một dict giống `rollback()` để `paused` khớp `history.jsonl`.
   - Gửi một dòng `logger -t tomari-release "deploy-tag ..."`, tối đa 300 ký tự, rồi raise.
   - Lượt sau gặp `paused` nên không gọi lại logger. Kiểm chứng email riêng ở bước 2.2.
   - Lỗi trong khối backup đã được `prepare()` ghi `paused` kèm `backup_ref` (xem 0.1), nên không có dòng history trùng.

## Giai đoạn 0 — Code và unit test (chỉ sửa `staging.py` và `test_staging.py`)

- [x] **0.1 `staging.py`:**
  - Thêm `TAG`, `image_published()`, `deploy_tag()` và subcommand `deploy-tag`.
  - `prepare(..., tag=None)` ghi tag vào event, giữ pause khi backup lỗi và không tạo `local-incompatible` trên Prod.
  - Đổi thành `promote(sha, no_rollback=False)` và thêm cờ `--no-rollback`. Trên Prod, cả hai luồng promote yêu cầu `active.json` có SHA registry, kể cả khi tắt rollback. Nếu mất trạng thái, dừng và đối chiếu ba image theo [AGRI-225 bước 1.4](AGRI-225-prod-release-plan.md) trước khi khôi phục.
  - `run_locked` chặn `deploy-tag` ngoài Prod và truyền `no_rollback` cho `promote`.
- [x] **0.2 `test_staging.py`:** viết test đỏ trước, mở rộng fake `git` cho `tag -l`, `rev-parse`, `merge-base`.
  1. Chọn đúng `v1.10.0 > v1.9.0`; bỏ `mobile-v*`, pre-release và tag sai mẫu. Không deploy khi không có tag hoặc tag `<=` tag đã lưu (kể cả sau rollback tay).
  2. Có `paused` thì 0 lệnh. Fetch lỗi thì raise, không tạo `paused`, không gọi `logger`.
  3. Gọi 2 lần liên tiếp cho từng ca: GUARDED, migration lệch ở bản trước, tag ngoài `main`, tag đã lưu bị dời hoặc bị xóa (kể cả khi có tag mới hơn), lỗi registry khác `manifest unknown`. Kết quả mong đợi: `logger` đúng 1 lần, `paused` có `tag`/`sha`/`reason`, không chạy `up`, không ghi `release-tag.json`.
  4. Tag trùng SHA active chỉ ghi nhận sau khi đối chiếu image và health. Thiếu image, lệch ID hoặc health lỗi thì pause và không ghi nhận.
  5. Các ca deploy:
     - `manifest unknown`: chờ sạch.
     - Deploy đạt: history có `tag` và `promote=True`, ghi `release-tag.json`.
     - Lỗi sau backup: 1 dòng `aborted`, `paused` giữ `backup_ref`.
     - Deploy lỗi: tự rollback, có `paused`, `logger` 1 lần, không ghi `release-tag.json`.
  6. `run_locked("deploy-tag")` bị chặn trên Staging. `promote --no-rollback` trên Prod không tạo `local-incompatible` và chạy được khi backend cũ đã dừng.
  7. Lock bận thì bỏ lượt. Ghi tag lỗi sau khi deploy thì giữ pause và biên nhận backup. Thử lại cùng SHA sau kiểm tra không backup hay deploy lần nữa.
- [x] **0.3** Chạy `python -m py_compile` và `git diff --check`. Chạy một lần toàn bộ `.github/scripts` bằng `python -B -m unittest discover` trên Docker `python:3.12-bookworm`: phải đạt 100%, 0 skip.

## Giai đoạn 1 — Ruleset

- [ ] **1.1** KayPham05 chụp ảnh ruleset tag `v*` ở trạng thái Active, chặn tạo, sửa, xóa với người không phải admin.
- [ ] **1.2** Tài khoản có quyền push nhưng không phải admin chạy `git push origin <SHA>:refs/tags/v0.0.0-ruleset-check` và phải bị từ chối. Nếu push lọt thì xóa tag ngay. Tag này không khớp `TAG` nên VM bỏ qua.

## Giai đoạn 2 — VM Prod

- [ ] **2.1** Dưới lock, cài `~/scripts/staging.py` với `chmod 700`. SHA-256 phải khớp Git blob và `py_compile` phải đạt.
- [ ] **2.2** Tạo Log-based Alert `tomari-release`: chép filter của Policy #6 `tomari-restart` và gửi tới `Tomari Prod Ops Email`. Chạy `logger -t tomari-release "test"` và xác nhận nhận đúng 1 email.
- [ ] **2.3** Trước khi bật cron, kiểm tra các tag hiện có, trạng thái pause, quyền fetch không tương tác và đủ lịch sử Git. Cài cron `1-59/5 * * * *`. Deploy kéo dài vẫn có thể chặn lịch dọn ảnh hết hạn 20:30 UTC do chung `flock -n`. Kiểm tra `cleanup.log` và chạy bù theo quy trình được duyệt nếu bị bỏ lượt. Exit 0 có thể chỉ là bỏ lượt.
  - Dùng env giống dòng cron Staging: `umask 077`, `PATH`, `GIT_TERMINAL_PROMPT=0`. Bỏ `GIT_SSH_COMMAND` vì Prod clone bằng HTTPS ([AGRI-224 plan:28](AGRI-224-prod-infrastructure-plan.md)).
  - Ghi log vào `~/.local/state/tomari-prod/release.log` và thêm logrotate giống `update.log`.
- [ ] **2.4** Chỉ sau khi được duyệt riêng và kiểm tra lại điều kiện phát hành, xác nhận SHA active trên Prod vẫn là `cd4d5d3323815293d526acee5d34235e58039b11` của AGRI-225, đủ ba ID và health đạt. Nếu lệch thì dừng. Dự kiến dùng `gh release create v1.0.0 --target cd4d5d3323815293d526acee5d34235e58039b11`.
  - Lượt cron kế tiếp phải ghi `release-tag.json` mà không deploy. Lượt sau đó không làm gì.
  - Bước này chỉ nghiệm thu ghi nhận cùng SHA và lần chạy lặp. AGRI-225 diễn tập bằng controller cũ. Chưa nghiệm thu deploy SHA mới hoặc rollback thật qua controller này. Chờ duyệt riêng về AC Jira.

## Giai đoạn 3 — Tài liệu, report, task log

- [ ] **3.1** Cập nhật `ci_cd_plan.md#production` và `vps_deployment.md` (bảng cron, bảng alert):
  - Quy ước tag: `v*` cho server, `mobile-v*` cho app (VM bỏ qua). Backend phải tương thích ngược với các bản app mobile đã cài.
  - Khi guard chặn, giữ pause và kiểm tra thay đổi. Với Compose, catalog hoặc checkpoint, xử lý theo nguyên nhân và giữ rollback nếu tương thích. Chỉ dùng `promote --no-rollback <SHA>` khi đã duyệt [migration một chiều](ci_cd_plan.md#cập-nhật-và-rollback), dừng lịch trong cửa sổ bảo trì, sao lưu `pre-migration`, checkout đúng SHA và migrate thủ công. Kiểm tra schema, image, health và tag đang chờ trước khi bật lại lịch.
  - Khi một tag lỗi:
    - Nếu fetch lỗi hoặc thiếu manifest qua hai lượt liên tiếp, kiểm tra log, quyền truy cập và kết quả publish đủ ba image. Cron vẫn chờ, không tự pause cho hai trường hợp này.
    - Nếu tag **đã ghi nhận** bị dời hoặc xóa, giữ pause và đối chiếu lịch sử với SHA đã lưu. Tag vá mới không vượt qua kiểm tra này. Chỉ khôi phục tham chiếu gốc sau khi được duyệt, không xóa file trạng thái để bỏ qua kiểm tra.
    - Nếu deploy healthy nhưng ghi tag lỗi hoặc bị ngắt, giữ pause, đối chiếu history, backup, active/previous, container, health và tag cao nhất dưới lock. Sửa lỗi lưu trữ trước khi cho phép thử lại cùng SHA. Nếu marker đã ghi, cron sẽ bỏ qua. Nếu rollback trước khi marker được ghi, tag đó vẫn đang chờ.
    - Với tag mới chưa ghi nhận, gỡ `paused` sẽ cho cron xét tag cao nhất. Muốn bỏ qua bản lỗi thì duyệt và tạo tag vá mới **trước** khi gỡ `paused`.
    - Không `promote` tay một SHA khác khi tag lỗi còn chờ, vì `promote` xóa `paused`. Thay vào đó, dùng `rollback` (giữ `paused`) hoặc tạo tag mới trước.
- [x] **3.2** Tạo [report](../reports/AGRI-226/README.md) và [task log](../task-logs/AGRI-226/AGRI-226-prod-release-tag.md). Tiếp tục bổ sung bằng chứng theo từng mốc được duyệt.
