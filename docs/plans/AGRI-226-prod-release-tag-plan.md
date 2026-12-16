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

## Giai đoạn 1 — Bảo vệ tag Production

**Đạt kiểm tra cấu hình và phép thử chặn tạo tag lúc 18:19:15 ngày 16/12/2026 (+07).** Xem [bằng chứng và giới hạn xác minh](../reports/AGRI-226/README.md#ruleset-29687574). Không lặp lại phép thử.

### 1.1 KayPham05 cấu hình trên GitHub

1. Đăng nhập bằng tài khoản quản trị, mở [KayPham05/AgriAI → Settings → Rules → Rulesets](https://github.com/KayPham05/AgriAI/settings/rules). Nếu đã có ruleset bảo vệ `v*`, dừng để đối chiếu trước khi tạo thêm.
2. Chọn **New ruleset → New tag ruleset**. Kiểm tra biểu mẫu có mục **Target tags**. Đặt **Ruleset name** là `production-release-tags` và **Enforcement status** là **Active**.
3. Trong **Bypass list**, chọn **Add bypass**, tìm vai trò **Repository admin**, chọn **Add Selected** và giữ **Always allow**. Chỉ thêm vai trò này. Không thêm Write, Maintain, ứng dụng hay deploy key.
4. Trong **Target tags**, chọn **Add a target → Include by pattern**, nhập đúng `v*` rồi xác nhận. Để trống phần loại trừ. Không chọn tất cả tag. Mẫu này bao phủ `v1.0.0` và `v0.0.0-ruleset-check`, đồng thời để `mobile-v1.0.0` ngoài phạm vi.
5. Trong **Rules**, bật đủ **Restrict creations**, **Restrict updates** và **Restrict deletions** để chỉ người có quyền bypass được tạo, sửa hoặc xóa tag khớp mẫu. Admin vẫn phải tuân thủ [quy tắc phiên bản §1.5](../../.agents/rules/project_rules.md#15-web-and-mobile-releases), không dời, xóa hoặc dùng lại tag đã phát hành.
6. Rà lại tên repo, đối tượng **Tags**, mẫu, bypass và ba hạn chế rồi chọn **Create**. Quy tắc **Active** có hiệu lực ngay. Mở lại ruleset vừa lưu và gửi URL cùng ảnh chụp các trường trên cho người nghiệm thu. Che thông tin ngoài phạm vi. Không cần mở Releases hoặc tạo tag.

- [x] **1.1** KayPham05 đã tạo [production-release-tags #29687574](https://github.com/KayPham05/AgriAI/settings/rules/29687574) và gửi ảnh. Danh sách ruleset và API xác nhận trạng thái Active.

### 1.2 Đối chiếu chỉ đọc

- [x] **1.2** API trả về `target=tag`, `enforcement=active`, chỉ include `refs/tags/v*`, không exclude và đủ `creation`, `update`, `deletion`. Có thêm `non_fast_forward`.

```sh
gh api --method GET 'repos/KayPham05/AgriAI/rulesets?targets=tag&includes_parents=true' --paginate --jq '.[] | {id,name,target,enforcement}'
gh api --method GET 'repos/KayPham05/AgriAI/rulesets/29687574' --jq '{name,target,enforcement,conditions,rules:[.rules[].type],bypass_actors}'
```

Ảnh **New tag ruleset** cho thấy chỉ **Repository admin → Always allow**. API của tài khoản kiểm tra ẩn `bypass_actors`. Cần xem lại danh sách đã lưu bằng tài khoản admin trước khi bật cron.

### 1.3 Kết quả thử quyền tạo tag

- [x] **1.3** Sau khi được duyệt, `kats205` (có quyền ghi, không phải admin) thử tạo `v0.0.0-ruleset-check` đúng một lần. GitHub từ chối với `GH013` do hạn chế tạo ref. Git và API xác nhận tag không tồn tại sau phép thử.

Phép thử này chỉ xác minh quyền tạo. Đối chiếu quyền sửa và xóa qua cấu hình, không thử trên tag phát hành. Chỉ xem xét giai đoạn 2 sau khi nghiệm thu giai đoạn 1 và được duyệt riêng.

Tham khảo GitHub [cách tạo ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository), [các hạn chế](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets) và [quyền đọc bypass qua API](https://docs.github.com/en/rest/repos/rules#get-a-repository-ruleset).

## Giai đoạn 2 — Checklist Production

**Đã kiểm tra chỉ đọc ngày 16/12/2026, 18:23–18:26 (+07).** [Kết quả 2.0](../reports/AGRI-226/README.md#production-20). Chờ chốt controller và duyệt riêng từng bước 2.1–2.4. Kiểm tra lại trạng thái trước khi thao tác và dừng nếu có sai lệch.

### 2.0 Kiểm tra chỉ đọc trước cửa sổ triển khai

- [x] Đúng `tomari-prod-vm`, repo HTTPS `KayPham05/AgriAI`, đọc Git và registry không tương tác được. Clone đầy đủ lịch sử của hai bản đang giữ. VM và remote đều có 0 tag. Kiểm tra lại tag chỉ có ở VM trước khi bật lịch vì controller fetch với `--prune`.
- [x] Đối chiếu với [AGRI-225](../reports/AGRI-225/README.md). Active `cd4d5d33`, previous `71979aa5`, 6/6 digest khớp registry. Hai API health trả 200, đã kiểm tra backup và trạng thái triển khai. Không có `paused` hoặc `release-tag.json`.
- [x] CI đạt trên commit ứng viên `39b76efb`. Controller trên VM vẫn khớp `main` tại `8f2703cb`. Không chạy `deploy-tag` để kiểm tra thử vì lệnh có thể thay container.
- [ ] Chốt SHA controller được duyệt và xác minh CI, checksum của đúng SHA đó trước bước 2.1. PR #140 còn yêu cầu review tại thời điểm kiểm tra.

### 2.1 Cài controller

- [ ] Giữ lock `~/.local/state/tomari-prod/lock` trong lúc sao lưu script cũ và thay riêng `~/scripts/staging.py` bằng Git blob đã duyệt. Nếu lock bận thì dừng. Không ghi đè cấu hình VM, Compose, script backup hoặc dữ liệu trạng thái.
- [ ] Kiểm tra chủ sở hữu, quyền `700`, SHA-256, `py_compile` và `deploy-tag --help`. [Blob tham chiếu tại 39b76efb](https://github.com/KayPham05/AgriAI/blob/39b76efb6a5d1a05f8e00bbb40fcb6fa4c9200a7/.github/scripts/staging.py) có SHA-256 `18637fa3087e772f8c30672897954d8ef211f9b0b6e6c38aa021d10c4fde3f68`. Tính lại nếu đổi commit. Nếu kiểm tra lỗi, khôi phục script cũ dưới lock trước khi tiếp tục.

### 2.2 Cảnh báo

- [ ] Tạo policy riêng theo mẫu Policy #6, đổi bộ lọc từ `tomari-restart` sang `tomari-release` trên VM Prod, giữ kênh `Tomari Prod Ops Email`. Phát một log thử có thời điểm nhận diện. Xác nhận log, incident và đúng một email tương ứng trước khi bật lịch.

### 2.3 Bật cron

- [ ] KayPham05 mở lại ruleset đã lưu và xác nhận chỉ admin bypass. Kiểm tra lại không có tag phát hành chờ, không có pause hoặc thao tác bảo trì. Sao lưu crontab hiện tại. Giữ lịch backup 20:00 và dọn ảnh hết hạn 20:30 UTC.
- [ ] Thêm duy nhất một dòng `1-59/5 * * * *` chạy `python3 "$HOME/scripts/staging.py" deploy-tag` với `umask 077`, PATH phù hợp và `GIT_TERMINAL_PROMPT=0`. Prod dùng HTTPS. Ghi stdout và stderr vào `~/.local/state/tomari-prod/release.log`, cấu hình logrotate như Staging.
- [ ] Đọc lại crontab và quan sát một lượt không có tag qua nhật ký cron và trạng thái trước/sau. Lượt không có tag có thể không ghi log. Lock bận cũng thoát 0. Kiểm tra `cleanup.log` nếu deploy kéo dài qua 20:30 UTC và xin duyệt chạy bù nếu bị bỏ lượt.

### 2.4 Nghiệm thu cùng SHA bằng tag thật

- [ ] Chỉ sau khi duyệt riêng việc phát hành, kiểm tra lại điều kiện đầu plan và xác nhận `active.json` vẫn là `cd4d5d3323815293d526acee5d34235e58039b11`, đúng ba ID, health đạt và `v1.0.0` chưa tồn tại. Nếu khác thì dừng vì cron có thể deploy thật. Admin dự kiến dùng `gh release create v1.0.0 --repo KayPham05/AgriAI --target cd4d5d3323815293d526acee5d34235e58039b11`.
- [ ] Đối chiếu tag remote với SHA đã duyệt. Lượt cron đầu ghi đúng tag, SHA và timestamp trong `release-tag.json`. Lượt kế tiếp giữ nguyên cả timestamp. Xác nhận hai lượt không đổi active, previous, ID hoặc restart count, không tạo backup pre-deploy, không phát sinh pause và health vẫn đạt.

**Nếu có sự cố:** Dừng phát hành tiếp, giữ pause và bằng chứng. Khi được duyệt, vô hiệu hóa riêng lịch mới, kiểm tra tiến trình đang chạy rồi khôi phục controller dưới lock nếu cần. Không xóa hoặc dời tag. Nếu container đã đổi, kiểm tra schema và trạng thái rollback theo [quy trình phục hồi](ci_cd_plan.md#cập-nhật-và-rollback) trước khi can thiệp.

Bước 2.4 chỉ kiểm tra ghi nhận cùng SHA và tính lặp lại. AGRI-225 đã diễn tập bằng controller cũ. Deploy SHA mới, rollback thật và thay đổi AC Jira cần quyết định riêng.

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
