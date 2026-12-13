# AGRI-213 — Staging CI/CD Pipeline

- **Owner:** kats205 | **Branch:** `AGRI-213-staging-ci-cd-pipeline` | **Pull request:** [#124](https://github.com/KayPham05/AgriAI/pull/124) (đã đóng) → [#125](https://github.com/KayPham05/AgriAI/pull/125) (đang review)
- **Status:** In Progress — Bản sửa sau review đạt 91/91 test Linux cục bộ. Chưa nghiệm thu trên VM, `STAGING_PUBLISH_ENABLED=false`.
- **Next / Blocker:** Cần reviewer xác nhận hai trường hợp rollback từ cache và cập nhật khi backend đã dừng. Sau khi merge, nghiệm thu publish, pull và restore trước khi bật lịch.
- [Task log](../../task-logs/AGRI-213/AGRI-213-staging-ci-cd-pipeline.md) · [Kế hoạch CI/CD](../../plans/ci_cd_plan.md) · [Sơ đồ và hướng dẫn vận hành](../../notes/tomari_deployment_guide.md) · [Nhật ký staging](../../notes/tomari_staging_deployment.md)

## CI/CD staging — 13/12/2026

| Phạm vi | Kết quả và bằng chứng |
|---|---|
| [GitHub Actions](../../../.github/workflows/staging.yml) | Environment `staging` chỉ cho phép `main`, tắt bypass. Kiểm tra CI và `testcase-gate` theo SHA trước và sau build. Chỉ lỗi riêng `sheets-sync` được bỏ qua. Đã kiểm tra actionlint, ShellCheck và Summary với Docker giả. |
| [Artifact Registry](https://console.cloud.google.com/artifacts/docker/tomari-staging/asia-southeast1/tomari?project=tomari-staging) | Kho `tomari` dùng tag bất biến. [Provider OIDC](https://console.cloud.google.com/iam-admin/workload-identity-pools/pool/tomari-github?project=tomari-staging) liên kết repo với publisher có quyền Writer. Tài khoản VM có quyền Reader trên kho. |
| [Triển khai trên VM](../../../.github/scripts/staging.py) | Ảnh SSH xác nhận `devstorage.read_only`, Docker helper `gcloud` và script backup qua `bash -n`, có chế độ `pre-deploy`. Lệnh liệt kê image lỗi `ACCESS_TOKEN_SCOPE_INSUFFICIENT` tại `GetRepository`. Chưa thử Docker pull. |
| [Backup](../../../.github/scripts/backup-postgres.sh) | PostgreSQL 16 cô lập đã dump, đọc mục lục và restore được bản ghi mẫu vào DB khác. Mô phỏng age và R2. Biên nhận gồm object và SHA-256 gắn với release trong `history.jsonl`. |
| [Kiểm thử local](../../../.github/scripts/test_staging.py) | Linux x86_64, Python 3.12.16 đạt 91/91. Windows đạt 90, bỏ qua `test_command_timeout` dành cho POSIX. Đã tái hiện và kiểm tra lại rollback từ cache ở 3 GiB, sửa container lệch phiên bản và cập nhật một chiều khi backend cũ đã dừng. |

Để nghiệm thu, ghi lại run, SHA và digest khi publish qua OIDC. Kiểm tra pull trên VM, [restore bản mã từ R2 qua IAP](../../plans/ci_cd_plan.md#diễn-tập-khôi-phục-từ-r2-qua-iap), proxy và rollback trước khi bật lịch. Migration vẫn thực hiện thủ công.

## Lịch sử tài liệu kiểm thử — 11/12/2026

Số liệu trong [kiểm kê kiểm thử](AGRI-213-staging-ci-cd-pipeline-test-inventory.md) và [kế hoạch branch coverage ≥ 90%](../../plans/AGRI-213-staging-ci-cd-pipeline-coverage-90-plan.md) thuộc đợt cập nhật [TESTING.md](../../../TESTING.md) trên nhánh `AGRI-213-add-test-documentation` tại `6a2d0d45`.

| BC (CI run `48695512129`, `6a2d0d45`) | Hiện tại | Cần thêm để đạt 90% |
|---|---|---|
| Backend | 1774/2198 = 80.71% | +205 |
| Frontend | 3044/4060 = 74.98% | +610 |
| Python | 533/1112 = 47.93% | +468 |

| Mục TESTING.md | Thay đổi | Nguồn đối chiếu |
|---|---|---|
| Mở đầu, §10 | DINOv2-Base KD mặc định, rollback `gsmocnn-v8`, `422 UNSUPPORTED_SPECIES`, catalog chỉ cà chua; v1.4/59 lớp giữ cho ConvNeXt-Tiny | `AGENTS.md`, `ai/tests/README.md`, `docs/reports/AGRI-222/` |
| §3 | Thêm Postman/Newman, tool testcase, CI scripts; bỏ cấm Postman | `postman/`, `tools/testcase-workflow/tests/`, `.github/scripts/` |
| §6.1 | Quy tắc collection Postman và phạm vi CI | `postman/AGENTS.md`, `.github/workflows/ci.yml` |
| §9 | Playwright Test (tag, reporter, `E2E_BASE_URL`, `PLAYWRIGHT_AUTO_START`), `LIVE-*`, Mailpit | `frontend/playwright.config.ts`, `frontend/tests/`, `docker-compose.e2e.yml` |
| §11 | Danh sách job CI, `compose-smoke`, `ai-checkpoint-tests`, Testcase workflow | `.github/workflows/ci.yml`, `.github/workflows/testcase-workflow.yml` |
| §12 | Lệnh `test:e2e`, Postman, tool testcase, checkpoint | `frontend/package.json`, `.agents/commands/` |
