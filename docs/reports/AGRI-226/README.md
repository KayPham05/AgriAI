# AGRI-226 · Phát hành Production theo tag

**In Progress · DoD chưa đạt.** [PR #140](https://github.com/KayPham05/AgriAI/pull/140) · [Plan](../../plans/AGRI-226-prod-release-tag-plan.md) · [Task log](../../task-logs/AGRI-226/AGRI-226-prod-release-tag.md)

**Hiện tại:** [Kiểm tra Production 2.0](#production-20) đạt về vận hành. Chờ chốt controller và duyệt [bước 2.1](../../plans/AGRI-226-prod-release-tag-plan.md#21-cài-controller).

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
