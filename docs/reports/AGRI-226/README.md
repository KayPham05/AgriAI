# AGRI-226 · Phát hành Production theo tag

**Ready for PR · Đạt 4/4 AC. DoD còn phần review và merge.** [PR #140](https://github.com/KayPham05/AgriAI/pull/140) · [Plan](../../plans/AGRI-226-prod-release-tag-plan.md) · [Task log](../../task-logs/AGRI-226/AGRI-226-prod-release-tag.md)

**Hiện tại:** [Nghiệm thu v1.0.0](#production-23-và-24) dùng controller `3332ca14`. Hai bản sửa xử lý lỗi sau review thuộc PR, chưa cài trên VM. Xem [đối chiếu AC và DoD](#đối-chiếu-ac-và-dod).

## 2026-12-16 · Kiểm tra cục bộ trên nền `7785c0fd`

- [Controller](../../../.github/scripts/staging.py) và [unit test](../../../.github/scripts/test_staging.py) · Tái hiện 5 ca lỗi trước khi sửa gồm tag sai định dạng, lệch ID, thiếu image, health lỗi và gỡ pause trước khi ghi tag.
- Docker Linux `python:3.12-bookworm`, repo chỉ đọc, không mạng. `python -B -m unittest discover -s /repo/.github/scripts` đạt 130/130, trong đó chạy riêng `-p test_staging.py` đạt 70/70, 0 skip. `py_compile` hai file đạt.
- Chưa xác minh ruleset, VM, cảnh báo, cron, phát hành hoặc rollback thật. Kết quả dùng Git và Docker giả trong test controller. Chưa có bằng chứng CI cho phần sửa cục bộ.

## 2026-12-16 · Review trước khi cập nhật PR

- `test_prod_promote_no_rollback_requires_versioned_active_release` tái hiện hai trường hợp thiếu `active.json` và dùng `local`. Controller chặn promote trên Prod trước backup để tránh ghi sai `previous.json`.
- Chạy lại hai lệnh unittest ở trên sau khi sửa, đạt 71/71 controller và 131/131 toàn bộ, 0 skip. `py_compile` đạt, `node --test .github/scripts/test_lint_commits.cjs` đạt 1/1.
- [Quy tắc phiên bản §1.5](../../../.agents/rules/project_rules.md#15-web-and-mobile-releases) tách tag web và mobile. Đối chiếu với bộ lọc tag của controller và `expo.version` trong [app.json](../../../reactNative/app.json).

## 2026-12-16 18:10 +07 · Giai đoạn 1 đang chờ cấu hình

- [GitHub API](https://api.github.com/repos/KayPham05/AgriAI/rulesets?includes_parents=true) trả về 2 branch ruleset và 0 tag ruleset. [Danh sách tag bắt đầu bằng v](https://api.github.com/repos/KayPham05/AgriAI/git/matching-refs/tags/v) trống lúc 18:09 +07.
- Đã duyệt bổ sung `production-release-tags`. Chờ KayPham05 cung cấp URL và ảnh cấu hình theo [giai đoạn 1](../../plans/AGRI-226-prod-release-tag-plan.md#giai-đoạn-1--bảo-vệ-tag-production). Chưa thử push tag.

## Ruleset 29687574

Ngày 16/12/2026, giờ +07. [Cấu hình GitHub](https://github.com/KayPham05/AgriAI/settings/rules/29687574) · [API](https://api.github.com/repos/KayPham05/AgriAI/rulesets/29687574)

| Bước | Bằng chứng nghiệm thu |
|---|---|
| 1.1–1.2 · 18:16 | `production-release-tags` active, target `tag`, include duy nhất `refs/tags/v*`, exclude trống. API trả về `creation`, `update`, `deletion`, `non_fast_forward`. |
| 1.3 · 18:18:51 | `kats205` có `push=true`, `admin=false`. Ref thử chưa tồn tại. Dùng SHA [main 8f2703cb](https://github.com/KayPham05/AgriAI/commit/8f2703cb0c3339999ee4185bc341d803a750de53). |
| 1.3 · 18:19:15 | Một lần push `refs/tags/v0.0.0-ruleset-check` bị từ chối, exit 1. GitHub trả `GH013` và `Cannot create ref due to creations being restricted.` |
| Đọc lại remote | `git ls-remote --exit-code --refs` với đúng ref trả 2. [API matching-refs](https://api.github.com/repos/KayPham05/AgriAI/git/matching-refs/tags/v0.0.0-ruleset-check) trả `[]`, exit 0. Không tạo tag. |

Ảnh biểu mẫu trước khi lưu chỉ có **Repository admin → Always allow**. API ẩn danh sách bypass đã lưu. Phép thử chứng minh tài khoản trên bị chặn tạo tag. Quyền sửa, xóa và force push chỉ được đối chiếu qua cấu hình.

## Production 2.0

Kiểm tra chỉ đọc ngày 16/12/2026, 18:23–18:26 (+07) qua IAP, Git, Docker, Artifact Registry, R2 và HTTPS. Chưa cài controller mới.

| Nguồn | Kết quả |
|---|---|
| Git trên `tomari-prod-vm` | Đọc đúng repo qua HTTPS mà không cần nhập thông tin. Git trả `is-shallow-repository=false`. Các file Git theo dõi khớp checkout `71979aa5`. VM chưa có commit main `8f2703cb`. Không chạy fetch. VM và remote đều có 0 tag. |
| `active.json` / `previous.json` | Active `cd4d5d3323815293d526acee5d34235e58039b11`, previous `71979aa514f7eea8faeede9012411440dad51a23`. Cả hai commit có trên VM, không lệch đường dẫn GUARDED với checkout. |
| Docker / registry | VM đọc được 6/6 manifest. Cả 6 RepoDigests khớp digest cấp index của tag SHA trên registry. ID container / tiền tố image active lần lượt là frontend `e75fe6a5b6c7 / 15f528e78a3d`, backend `91de8d28d17a / f28a7dad9af8`, AI `e5bd37cda9d0 / b44a77f39060`. |
| Dịch vụ | 3 ứng dụng và PostgreSQL healthy, Cloudflared running, cả 5 có 0 restart. `/api/health` và `/api/health/deps` trả 200 DYNAMIC, database và AI Healthy. |
| State và cron | Còn 24 GiB. Không thấy lock đang giữ, `paused` hay `release-tag.json`. Backup 20:00 và cleanup 20:30 UTC, chưa có lịch `deploy-tag`. Log cleanup ghi 0 deleted, pending và blocked. |
| `backup-daily.log` / R2 | Biên nhận 15/12 lúc 20:00:03 UTC, SHA-256 `d56f4393944f003cf486cff4469b2469cf9a5cfcd74a933b854512a801cb6c54`. Object tồn tại, 103 453 byte. Chỉ đọc metadata, chưa tính lại checksum hoặc restore. |
| `~/scripts/staging.py` | Quyền 700, SHA-256 `72927a640fcde2cbc3017572e51096d5fadefaa852633954993d1372202e6844` khớp blob trên main `8f2703cb`. |

Ứng viên `39b76efb6a5d1a05f8e00bbb40fcb6fa4c9200a7` đạt [CI 9/9](https://github.com/KayPham05/AgriAI/actions/runs/49780724646), [Testcase 7 đạt, sheets-sync bỏ qua](https://github.com/KayPham05/AgriAI/actions/runs/49780724643) và [Bug fix PR 1/1](https://github.com/KayPham05/AgriAI/actions/runs/49780724717). PR #140 còn `REVIEW_REQUIRED` lúc kiểm tra.

## Production 2.1 và 2.2

Ngày 16/12/2026 (+07). KayPham05 [duyệt](https://github.com/KayPham05/AgriAI/pull/140#pullrequestreview-6370441906) `3332ca14b1925e5aeb572b7dc288d36e0aa68146`. [CI 9/9](https://github.com/KayPham05/AgriAI/actions/runs/49786733198), [Testcase 7 đạt, sheets-sync bỏ qua](https://github.com/KayPham05/AgriAI/actions/runs/49786733147), [Bug fix PR 1/1](https://github.com/KayPham05/AgriAI/actions/runs/49786733206).

| Giờ | Bằng chứng |
|---|---|
| 19:28:27 · 2.1 | Thay nguyên tử `~/scripts/staging.py` dưới lock. Bản sao `~/scripts/staging.py.before-3332ca14-20261216T122827Z` khớp checksum 2.0. Bản mới khớp [blob và SHA-256](../../plans/AGRI-226-prod-release-tag-plan.md#21-cài-controller). Cả hai đúng chủ sở hữu, quyền 700. `py_compile` và `deploy-tag --help` đạt. |
| 19:28:43 · IAP | Lock đã nhả. Active `cd4d5d33`, previous `71979aa5`, history, cron, ID và StartedAt của 5 container không đổi, 0 restart. Không có pause hoặc marker. Hai API health trả 200 DYNAMIC, DB và AI Healthy. |
| 19:46:09 · 2.2 | [Policy 913049797352036842](https://console.cloud.google.com/monitoring/alerting/policies/913049797352036842?project=tomari-prod) lọc syslog `jsonPayload.message:"tomari-release"` trên instance `978848321394625433`. Kênh `Tomari Prod Ops Email`, giới hạn 300 giây, tự đóng sau 1.800 giây. Cần cập nhật bộ lọc khi thay VM. |
| 19:46:40 | Logging nhận `bpjf7df1ip3dg`. Sau hơn 5 phút chưa thấy incident hoặc email tương ứng, chưa rõ nguyên nhân. |
| 19:52:12 | Log thử `12an2mbfc5tve7` tạo [incident 0.og9zv4kjwn5e](https://console.cloud.google.com/monitoring/alerting/alerts/0.og9zv4kjwn5e?project=tomari-prod) lúc 19:52:23. Gmail có đúng một ALERT khớp policy và incident. Đọc lại lúc 20:55, policy vẫn bật, incident đã đóng lúc 20:26:59. |

**Kiểm tra trước 2.3 lúc 20:54.** [Ruleset 29687574](https://github.com/KayPham05/AgriAI/settings/rules/29687574) vẫn active, chỉ gồm `refs/tags/v*`, không loại trừ, đủ bốn hạn chế như bước 1.2. Remote có 0 tag `v*`. GET bằng `kats205` thiếu trường `bypass_actors`. Ảnh trước khi lưu và lỗi GH013 ở 1.3 chưa chứng minh chỉ admin được bypass sau khi lưu.

## Production 2.3 và 2.4

Ngày 16/12/2026 (+07). Ảnh KayPham05 mở lại ruleset đã lưu, mục **Bypass list → All**, chỉ có **Repository admin → Always allow**. API xác nhận mẫu và bốn hạn chế ở bước 1.2.

| Giờ | Bằng chứng |
|---|---|
| 21:50:23 · 2.3 | Sao lưu crontab và logrotate tại `~/.local/state/tomari-prod/before-cron-20261216T144931Z-NUkR/`. Đọc lại đúng một lịch `1-59/5 * * * *` chạy `deploy-tag`. Các lịch cũ giữ nguyên. `release.log` quyền 600, `logrotate -d` nhận một log, xoay hằng ngày, giữ 14 bản. |
| 21:51:01 | Chưa có tag. `FETCH_HEAD` cập nhật 21:51:05 khớp `main` tại `8f2703cb`. Log trống, chưa có marker hoặc pause. |
| 21:52 · 2.4 | SHA `cd4d5d3323815293d526acee5d34235e58039b11` thuộc `main`, đã [nghiệm thu Staging](../AGRI-225/README.md), [publish thành công](https://github.com/KayPham05/AgriAI/actions/runs/49521642855). Active khớp chính xác. Ba ID đang chạy khớp image local, ba digest khớp registry. |
| 22:04:28 | KayPham05 tạo [Tomari Web v1.0.0](https://github.com/KayPham05/AgriAI/releases/tag/v1.0.0). GitHub API, Git remote và tag sau fetch trên VM đều khớp SHA trên. |
| 22:06:01 | Cron fetch lúc 22:06:03, ghi `release-tag.json` với `v1.0.0`, đúng SHA và timestamp `2026-12-16T15:06:05+00:00`. |
| 22:11:01 | Fetch mới lúc 22:11:03. Timestamp, thời điểm sửa và SHA-256 marker (`476c74b9…5d1e5eae`) không đổi. `release.log` vẫn chỉ có một dòng ghi nhận phát hành. |

Cả hai lượt giữ nguyên `active.json` (SHA ứng dụng `cd4d5d33`), `previous.json` (`71979aa5`) và `history.jsonl` theo đối chiếu checksum. Cả 5 container giữ nguyên ID, thời điểm khởi động và 0 restart. Danh sách backup R2 `pre-deploy/` không đổi. Không có pause, lock đã nhả, hai API health trả 200 DYNAMIC, DB và AI Healthy.

## Đối chiếu AC và DoD

Ngày 16/12/2026, đối chiếu [Jira AGRI-226](https://phamtan.atlassian.net/browse/AGRI-226). Bảng tổng hợp bằng chứng đã ghi nhận, không phải lần chạy lại trên Production.

| AC | Kết quả |
|---|---|
| 1 · Unit test | Linux đạt 131/131, 0 skip, gồm 71 test controller. [Các ca kiểm tra](../../../.github/scripts/test_staging.py) bao gồm thứ tự tag, guard, pause, cảnh báo, ghi marker và bỏ qua tag cũ sau rollback. |
| 2 · Quyền tạo tag | [Ruleset](#ruleset-29687574) Active, chỉ admin bypass theo ảnh đã lưu. GitHub chặn tài khoản có quyền ghi bằng GH013. |
| 3 · Production và email | [Hai lượt cron](#production-23-và-24) ghi nhận cùng SHA đúng một lần. [Thử cảnh báo](#production-21-và-22) lần đầu chỉ thấy log, lần hai có một incident và một email khớp. |
| 4 · Tài liệu và bảo mật | Đã cập nhật [CI/CD](../../plans/ci_cd_plan.md#production), [VPS](../../vps_deployment.md#lịch-production), report và task log. [Secret scan](https://github.com/KayPham05/AgriAI/actions/runs/49832536469/job/153544104996) đạt tại `3e13dfe0281323faaecd9e67bae66fc576e166f7`. |

**DoD.** Đã đủ bằng chứng kỹ thuật. Còn kiểm tra các điều kiện merge trên HEAD cuối và hoàn tất PR. AC không yêu cầu deploy SHA khác và ghi rõ không rollback Production thật. [AGRI-225 §1.6](../AGRI-225/README.md) dùng controller cũ. Hai thao tác này chưa được thử trên Production với controller mới.

### [2026-12-16 22:39 +07:00] Xử lý lỗi sau review

- **Changed:** Khi ứng dụng đã healthy nhưng ghi marker lỗi, `paused` giữ kết quả kích hoạt cuối cùng và biên nhận backup. Nếu `logger` thất bại, controller ghi lỗi cảnh báo riêng rồi phát lại lỗi phát hành gốc.
- **Verified:** Hai test hồi quy tái hiện lỗi trước khi sửa và đạt sau khi sửa. Bộ Python trên Windows đạt 129/132, 3 test chỉ chạy trên Linux. Test Node cho commitlint đạt 1/1.
- **Remaining:** Đối chiếu CI Linux trên HEAD mới. Bằng chứng Production ở trên thuộc bản đã cài trước review.
