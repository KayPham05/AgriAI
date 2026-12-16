# AGRI-226 · Phát hành Production theo tag

**In Progress · DoD chưa đạt.** [PR #140](https://github.com/KayPham05/AgriAI/pull/140) · [Plan](../../plans/AGRI-226-prod-release-tag-plan.md) · [Task log](../../task-logs/AGRI-226/AGRI-226-prod-release-tag.md)

## 2026-12-16 · Kiểm tra cục bộ trên nền `7785c0fd`

- [Controller](../../../.github/scripts/staging.py) và [unit test](../../../.github/scripts/test_staging.py) · Tái hiện 5 ca lỗi trước khi sửa gồm tag sai định dạng, lệch ID, thiếu image, health lỗi và gỡ pause trước khi ghi tag.
- Docker Linux `python:3.12-bookworm`, repo chỉ đọc, không mạng. `python -B -m unittest discover -s /repo/.github/scripts` đạt 130/130, trong đó chạy riêng `-p test_staging.py` đạt 70/70, 0 skip. `py_compile` hai file đạt.
- Chưa xác minh ruleset, VM, cảnh báo, cron, phát hành hoặc rollback thật. Kết quả dùng Git và Docker giả trong test controller. Chưa có bằng chứng CI cho phần sửa cục bộ.

## 2026-12-16 · Review trước khi cập nhật PR

- `test_prod_promote_no_rollback_requires_versioned_active_release` tái hiện hai trường hợp thiếu `active.json` và dùng `local`. Controller chặn promote trên Prod trước backup để tránh ghi sai `previous.json`.
- Chạy lại hai lệnh unittest ở trên sau khi sửa, đạt 71/71 controller và 131/131 toàn bộ, 0 skip. `py_compile` đạt, `node --test .github/scripts/test_lint_commits.cjs` đạt 1/1.
- [Quy tắc phiên bản §1.5](../../../.agents/rules/project_rules.md#15-web-and-mobile-releases) tách tag web và mobile. Đối chiếu với bộ lọc tag của controller và `expo.version` trong [app.json](../../../reactNative/app.json).
