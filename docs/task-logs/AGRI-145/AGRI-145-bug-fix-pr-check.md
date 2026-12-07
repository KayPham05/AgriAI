# AGRI-145 — Bug fix PR check

- **Owner:** kats205 | **Branch:** `AGRI-145-bug-fix-pr-check` | **Pull request:** [PR #104](https://github.com/KayPham05/AgriAI/pull/104)
- **Report:** [README.md](../../reports/AGRI-145/README.md) | **Status:** Ready for PR
- **Next / Blocker** — Chờ CI trên commit sửa parser và reviewer duyệt. Sau merge: thêm job `bug-fix-pr` vào required checks của ruleset `main` và gỡ label `bug` khỏi #94 (người có quyền admin làm).

## Log

### [2026-12-07 23:18 +07:00] Template PR và check PR sửa bug (B7)

- **Changed** — Thêm `.github/pull_request_template.md` (mục `## Loại thay đổi`, `## Bug`), `.github/scripts/check_bug_pr.py` cùng test, workflow `.github/workflows/bug-fix-pr.yml`; cập nhật template ở [project_rules §3.2](../../../.agents/rules/project_rules.md). Theo quyết định D14, PR có label `bug` mà không chọn `Bug fix` thì check báo lỗi; theo D16, hai bản template giống nhau.
- **Verified** — `python -m unittest discover -s .github/scripts -p 'test_*.py'` **32/32** (29 test mới, 3 test có sẵn); các đột biến cho từng nhánh parser đều bị bắt; `git diff --check` sạch; YAML đọc được bằng PyYAML. Codex review qua nhiều lượt; lượt cuối không còn vấn đề chặn. Giới hạn đã chấp nhận: chỉ xoá comment HTML một dòng, nên checkbox nằm trong comment nhiều dòng vẫn được tính. Unrun: `actionlint` (chưa cài), workflow trên GitHub.
- **Remaining** — CI trên PR, lượt check thật khi sửa body hoặc label, và hai việc sau merge ở khối trạng thái.

### [2026-12-08 01:25 +07:00] Merge `origin/main` vào nhánh để gỡ conflict PR #104

- **Changed** — Merge `origin/main` (gồm B1) vào `AGRI-145-bug-fix-pr-check`. Conflict duy nhất ở [`docs/reports/AGRI-145/README.md`](../../reports/AGRI-145/README.md): giữ cả mục B1 (22:20) của `main` và mục B7 (23:18), xếp theo thời gian. Không đổi file trong `.github/`.
- **Verified** — `python -m unittest discover -s .github/scripts -p 'test_*.py'` **32/32** sau merge, `git diff --check` sạch, không còn marker conflict. Chưa chạy lại workflow trên GitHub.
- **Remaining** — CI xanh trên head mới (`ci-gate`, `testcase-gate`, `bug-fix-pr`), reviewer khác tác giả duyệt, merge, rồi admin thêm `bug-fix-pr` vào required checks của ruleset `main`.

### [2026-12-08 02:45 +07:00] Sửa kiểm tra Markdown cho PR #104

- **Changed** — Sửa [parser](../../../.github/scripts/check_bug_pr.py) và [test hồi quy](../../../.github/scripts/test_check_bug_pr.py) cho code block, heading lồng, evidence trống và tiền tố fix.
- **Verified** — Sáu test hồi quy bắt lỗi trước khi sửa. unittest **38/38**, test commitlint **1/1** và actionlint workflow B7 đạt. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Kiểm tra CI trên head mới, reviewer duyệt, rồi thực hiện hai việc sau merge ghi ở khối trạng thái.

### [2026-12-08 03:06 +07:00] Sửa khối thu gọn và evidence rỗng của PR #104

- **Changed** — Sửa [parser](../../../.github/scripts/check_bug_pr.py) và thêm [test hồi quy](../../../.github/scripts/test_check_bug_pr.py) cho heading trong `<details>`, danh sách rỗng và dấu đầu dòng trong log code.
- **Verified** — Tái hiện hai finding trước sửa. Sau sửa, **43/43** unittest và actionlint cho workflow B7 đạt. Template khớp §3.2. [Báo cáo AGRI-145](../../reports/AGRI-145/README.md).
- **Remaining** — Xác nhận CI và review lại trên SHA mới. Sau merge thực hiện hai việc ở khối trạng thái.
