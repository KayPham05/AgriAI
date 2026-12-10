# AGRI-210 — CODEOWNERS cho `main`

- **Owner:** kats205 | **Branch:** `AGRI-210-codeowners` | **Pull request:** pending
- **Jira:** AGRI-210 (Task) | **Task log:** [AGRI-210-codeowners.md](../../task-logs/AGRI-210/AGRI-210-codeowners.md)
- **Status:** Ready for PR. Thêm `.github/CODEOWNERS`; chưa bật quy tắc trong ruleset.
- **Next / Blocker:** Sau khi merge, admin repo bật `Require review from Code Owners` trong ruleset `main_protection`.

## Thay đổi

[`.github/CODEOWNERS`](../../../.github/CODEOWNERS): `@kats205` và `@KayPham05` là code owner của `frontend/`, `backend/`, `ai/`, `tools/`, `database/`, `experiments/`, `.github/`, `.githooks/`, `.agents/`, `AGENTS.md`, `docs/` và mặc định (`*`).

Đây là yêu cầu trực tiếp của chủ repo. Nó **khác** bảng reviewer theo người trong [project_rules §3.3](../../../.agents/rules/project_rules.md) (ai, backend, frontend có reviewer riêng); bảng đó chưa được sửa.

## Cần làm sau merge

1. Settings → Rules → Rulesets → `main_protection` → Pull request → bật **Require review from Code Owners** (cần quyền admin).
2. Khuyến nghị cùng lúc: bật **Require approval of the most recent reviewable push**.

## Hệ quả

- Một approval của một trong hai owner là đủ; tác giả không tự approve được, nên PR của `kats205` do `KayPham05` duyệt và ngược lại.
- PR của người thứ ba cần một trong hai owner duyệt.
- Cả hai cùng vắng thì không merge được PR nào (không có bypass actor trong ruleset).
