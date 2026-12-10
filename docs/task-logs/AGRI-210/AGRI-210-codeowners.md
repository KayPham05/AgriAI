# AGRI-210 - CODEOWNERS cho main

- **Owner:** kats205 | **Branch:** `AGRI-210-codeowners` | **Pull request:** pending
- **Report:** [README.md](../../reports/AGRI-210/README.md) | **Status:** Ready for PR
- **Next / Blocker:** Reviewer duyệt; sau merge admin repo bật Require review from Code Owners.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-10 14:10 +07:00] Thêm CODEOWNERS
- **Changed:** `.github/CODEOWNERS` (mới): `@kats205` và `@KayPham05` cho mọi đường dẫn và từng miền; tài liệu AGRI-210. Không đổi ruleset.
- **Verified:** `gh api repos/KayPham05/AgriAI/rulesets` (chỉ đọc): `main_protection` yêu cầu 1 approval, `require_code_owner_review` đang `false`, không có bypass actor. Hai handle là collaborator `write`/`admin` của repo. Chưa kiểm cú pháp bằng GitHub (cần PR để GitHub báo lỗi CODEOWNERS).
- **Remaining:** Bật `Require review from Code Owners` (admin); sửa bảng reviewer trong project_rules §3.3 nếu muốn đồng bộ với CODEOWNERS.
