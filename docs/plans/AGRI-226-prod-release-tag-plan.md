# AGRI-226 · Plan phát hành Production theo tag phiên bản (vX.Y.Z)

- **Jira:** `AGRI-226` · **Branch:** `AGRI-226-prod-release-tag` (từ `main` `03c46eb4`)
- **Nguồn:** [staging.py](../../.github/scripts/staging.py), [test_staging.py](../../.github/scripts/test_staging.py), [ci_cd_plan.md#production](ci_cd_plan.md#production), [vps_deployment.md](../vps_deployment.md), [AGRI-225 README](../reports/AGRI-225/README.md)

**Mục tiêu:** Phát hành Production bằng `gh release create vX.Y.Z --target <SHA đã nghiệm thu trên Staging>`. Cron trên `tomari-prod-vm` tự phát hiện tag mới và gọi lại luồng `promote` sẵn có. GitHub Actions không có quyền vào VM.

**Điều kiện phát hành.** Chính Git tag kích hoạt cron, kể cả khi chưa có GitHub Release. Trước khi tạo tag, đối chiếu SHA đầy đủ đã nghiệm thu trên Staging với commit thuộc `main` và digest của cả ba image trong bản publish tương ứng. Kiểm tra tag chưa tồn tại và không có tag cao hơn đang chờ. Cron chọn phiên bản cao nhất, có thể bỏ qua bản trung gian. Kiểm tra tổ tiên Git không chứng minh đã nghiệm thu.

**Ngoài phạm vi:** nút Approve qua GitHub Environments, SSH từ Actions, tự migrate, changelog, thay đổi ruleset khác ngoài `production-release-tags`, build mobile (`mobile-v*`), tạo tag thử `vX.Y.Z` trên GitHub, đồng bộ script lên Staging VM và dọn Docker image.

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
   5. Với SHA khác active, gọi `image_published(target)`. Nếu thiếu manifest frontend, ghi log chờ rồi thoát 0. Lỗi registry khác đi vào nhánh xử lý sự cố.
   6. Gọi `prepare(target, promote=True, tag=tag)` để dùng lại guard, backup và rollback. Khi bản mới healthy, giữ `paused` đến khi ghi xong `release-tag.json` rồi mới gỡ. Rollback tay vẫn giữ pause.
4. Khối `except (Exception, KeyboardInterrupt)` (giống `prepare()`):
   - Nếu chưa có `paused`: tạo `event = dict(tag=tag, sha=sha, reason=f"{type(exc).__name__}: {exc}")`, gọi `record(event, result="aborted")`, rồi `save(paused, event)`. Dùng chung một dict giống `rollback()` để `paused` khớp `history.jsonl`.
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

## Giai đoạn 1 — Bảo vệ tag Production

**Đạt kiểm tra cấu hình và phép thử chặn tạo tag lúc 18:19:15 ngày 16/12/2026 (+07).** Xem [bằng chứng và giới hạn xác minh](../reports/AGRI-226/README.md#ruleset-29687574). Không lặp lại phép thử.

### 1.1 KayPham05 cấu hình trên GitHub

1. Đăng nhập bằng tài khoản quản trị, mở [KayPham05/AgriAI → Settings → Rules → Rulesets](https://github.com/KayPham05/AgriAI/settings/rules). Nếu đã có ruleset bảo vệ `v*`, dừng để đối chiếu trước khi tạo thêm.
2. Chọn **New ruleset → New tag ruleset**. Kiểm tra biểu mẫu có mục **Target tags**. Đặt **Ruleset name** là `production-release-tags` và **Enforcement status** là **Active**.
3. Trong **Bypass list**, chọn **Add bypass**, tìm vai trò **Repository admin**, chọn **Add Selected** và giữ **Always allow**. Chỉ thêm vai trò này. Không thêm Write, Maintain, ứng dụng hay deploy key.
4. Trong **Target tags**, chọn **Add a target → Include by pattern**, nhập đúng `v*` rồi xác nhận. Để trống phần loại trừ. Không chọn tất cả tag. Mẫu này bao phủ `v1.0.0` và `v0.0.0-ruleset-check`, đồng thời để `mobile-v1.0.0` ngoài phạm vi.
5. Trong **Rules**, bật đủ **Restrict creations**, **Restrict updates**, **Restrict deletions** và **Block force pushes** để chỉ người có quyền bypass được tạo, sửa hoặc xóa tag khớp mẫu. Admin vẫn phải tuân thủ [quy tắc phiên bản §1.5](../../.agents/rules/project_rules.md#15-web-and-mobile-releases), không dời, xóa hoặc dùng lại tag đã phát hành.
6. Rà lại tên repo, đối tượng **Tags**, mẫu, bypass và bốn hạn chế rồi chọn **Create**. Quy tắc **Active** có hiệu lực ngay. Mở lại ruleset vừa lưu và gửi URL cùng ảnh chụp các trường trên cho người nghiệm thu. Che thông tin ngoài phạm vi. Không cần mở Releases hoặc tạo tag.

- [x] **1.1** KayPham05 đã tạo [production-release-tags #29687574](https://github.com/KayPham05/AgriAI/settings/rules/29687574) và gửi ảnh. Danh sách ruleset và API xác nhận trạng thái Active.

### 1.2 Đối chiếu chỉ đọc

- [x] **1.2** API trả về `target=tag`, `enforcement=active`, chỉ include `refs/tags/v*`, không exclude và đủ `creation`, `update`, `deletion`. Có thêm `non_fast_forward`.

```sh
gh api --method GET 'repos/KayPham05/AgriAI/rulesets?targets=tag&includes_parents=true' --paginate --jq '.[] | {id,name,target,enforcement}'
gh api --method GET 'repos/KayPham05/AgriAI/rulesets/29687574' --jq '{name,target,enforcement,conditions,rules:[.rules[].type],bypass_actors}'
```

Ảnh KayPham05 mở lại ruleset đã lưu tại **Bypass list → All** xác nhận chỉ có **Repository admin → Always allow**. API của tài khoản kiểm tra vẫn ẩn `bypass_actors`.

### 1.3 Kết quả thử quyền tạo tag

- [x] **1.3** Sau khi được duyệt, `kats205` (có quyền ghi, không phải admin) thử tạo `v0.0.0-ruleset-check` đúng một lần. GitHub từ chối với `GH013` do hạn chế tạo ref. Git và API xác nhận tag không tồn tại sau phép thử.

Phép thử này chỉ xác minh quyền tạo. Đối chiếu quyền sửa và xóa qua cấu hình, không thử trên tag phát hành. Chỉ xem xét giai đoạn 2 sau khi nghiệm thu giai đoạn 1 và được duyệt riêng.

Tham khảo GitHub [cách tạo ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository), [các hạn chế](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets) và [quyền đọc bypass qua API](https://docs.github.com/en/rest/repos/rules#get-a-repository-ruleset).

## Giai đoạn 2 — Checklist Production

**Đã nghiệm thu 2.0–2.4 ngày 16/12/2026 (+07).** Xem [controller và cảnh báo](../reports/AGRI-226/README.md#production-21-và-22), [cron và phiên bản web v1.0.0](../reports/AGRI-226/README.md#production-23-và-24).

### 2.0 Kiểm tra chỉ đọc trước cửa sổ triển khai

- [x] Đúng `tomari-prod-vm`, repo HTTPS `KayPham05/AgriAI`, đọc Git và registry không tương tác được. Clone đầy đủ lịch sử của hai bản đang giữ. VM và remote đều có 0 tag. Kiểm tra lại tag chỉ có ở VM trước khi bật lịch vì controller fetch với `--prune`.
- [x] Đối chiếu với [AGRI-225](../reports/AGRI-225/README.md). Active `cd4d5d33`, previous `71979aa5`, 6/6 digest khớp registry. Hai API health trả 200, đã kiểm tra backup và trạng thái triển khai. Không có `paused` hoặc `release-tag.json`.
- [x] CI đạt trên commit ứng viên `39b76efb`. Controller trên VM vẫn khớp `main` tại `8f2703cb`. Không chạy `deploy-tag` để kiểm tra thử vì lệnh có thể thay container.
- [x] KayPham05 đã [duyệt controller tại 3332ca14](https://github.com/KayPham05/AgriAI/pull/140#pullrequestreview-6370441906). Kiểm tra lại CI và checksum đúng commit trước khi cài. SHA ứng dụng vẫn là `cd4d5d33`.

### 2.1 Cài controller

- [x] Đã sao lưu và thay riêng `~/scripts/staging.py` dưới lock `~/.local/state/tomari-prod/lock`. [Blob đã duyệt tại 3332ca14](https://github.com/KayPham05/AgriAI/blob/3332ca14b1925e5aeb572b7dc288d36e0aa68146/.github/scripts/staging.py) khớp SHA-256 `18637fa3087e772f8c30672897954d8ef211f9b0b6e6c38aa021d10c4fde3f68`.
- [x] Đúng chủ sở hữu và quyền `700`. `py_compile` và `deploy-tag --help` đạt. Đã nhả lock, kiểm tra lại qua IAP, trạng thái ứng dụng và cron không đổi.

### 2.2 Cảnh báo

- [x] Policy riêng cho `tomari-release` trên VM Prod dùng kênh `Tomari Prod Ops Email`. Lần đầu chỉ thấy log. Lần hai đối chiếu được log, một incident và một email tương ứng. [Chi tiết nghiệm thu](../reports/AGRI-226/README.md#production-21-và-22).

### 2.3 Bật cron

- [x] Đã xác minh bypass theo 1.2. VM và remote có 0 tag, không có pause, marker hoặc lock bận. Đúng tài khoản, UTC, checksum controller và policy trên instance Prod. Git qua HTTPS và 3/3 manifest đọc được không tương tác.
- [x] Đã ghi nhận trạng thái 5 container, history và health. Sao lưu crontab và logrotate. Giữ nguyên lịch kiểm tra restart, backup 20:00 và cleanup 20:30 UTC.
- [x] Đã cài và đọc lại đúng một dòng dưới đây lúc 21:50:23. `release.log` quyền 600. `logrotate -d` nhận đúng một log, xoay hằng ngày và giữ 14 bản.

```cron
1-59/5 * * * * umask 077 && PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin GIT_TERMINAL_PROMPT=0 /usr/bin/python3 "$HOME/scripts/staging.py" deploy-tag >> "$HOME/.local/state/tomari-prod/release.log" 2>&1
```

- [x] Khi chưa có tag, cron chạy lúc 21:51:01, `FETCH_HEAD` cập nhật lúc 21:51:05 khớp `main` tại `8f2703cb`. Không có lỗi, pause hoặc marker. Trạng thái, container và health giữ nguyên.

### 2.4 Nghiệm thu cùng SHA bằng tag thật

- [x] Xác nhận SHA `cd4d5d3323815293d526acee5d34235e58039b11` thuộc `main`, đã nghiệm thu Staging, khớp active và 3/3 image đang chạy. Health đạt, chưa có tag chờ. KayPham05 phát hành [v1.0.0](https://github.com/KayPham05/AgriAI/releases/tag/v1.0.0) lúc 22:04:28, GitHub và VM cùng trả đúng SHA.
- [x] Lượt 22:06 ghi `release-tag.json` lúc 22:06:05. Lượt 22:11 fetch lại, giữ nguyên timestamp và checksum marker. Cả hai lượt giữ nguyên active, previous, history và 5 container, không có backup mới hoặc pause, hai API health trả 200.

**Nếu có sự cố:** Dừng phát hành tiếp, giữ pause và bằng chứng. Khi được duyệt, vô hiệu hóa riêng lịch mới, kiểm tra tiến trình đang chạy rồi khôi phục controller dưới lock nếu cần. Không xóa hoặc dời tag. Nếu container đã đổi, kiểm tra schema và trạng thái rollback theo [quy trình phục hồi](ci_cd_plan.md#cập-nhật-và-rollback) trước khi can thiệp.

**Phạm vi nghiệm thu theo [AGRI-226](https://phamtan.atlassian.net/browse/AGRI-226).** Bước 2.4 đạt khi cron ghi nhận tag thật `v1.0.0` trên SHA đang chạy và lượt sau giữ nguyên marker. AC yêu cầu không rollback Production thật vì [AGRI-225, bước 1.6](../reports/AGRI-225/README.md) đã diễn tập với controller cũ. Deploy SHA khác và diễn tập rollback bằng controller mới nằm ngoài AC của ticket này.

## Giai đoạn 3 — Tài liệu, report, task log

- [x] **3.1** Hoàn thiện [quy trình Production](ci_cd_plan.md#production), [lịch cron](../vps_deployment.md#lịch-production) và [cảnh báo](../vps_deployment.md#giám-sát-và-cảnh-báo-google-cloud-monitoring). Xem [xử lý sự cố](ci_cd_plan.md#xử-lý-sự-cố-phát-hành) khi fetch lỗi, thiếu manifest, guard chặn, tag bị thay đổi, ghi marker lỗi hoặc cần rollback.
- [x] **3.2** Cập nhật [report](../reports/AGRI-226/README.md#production-23-và-24) và [task log](../task-logs/AGRI-226/AGRI-226-prod-release-tag.md) với bằng chứng 2.3–2.4 và giới hạn nghiệm thu.

**Kết luận.** Đã đủ [bằng chứng cho bốn AC](../reports/AGRI-226/README.md#đối-chiếu-ac-và-dod). Để merge PR #140, cần nhánh cập nhật với `main`, ba check bắt buộc đạt và approval hợp lệ cho lần push cuối. Không cần tạo thêm tag để hoàn tất AGRI-226.
