# AGRI-213 — Staging CI/CD Pipeline

- **Owner:** kats205 | **Branch:** `AGRI-213-staging-auto-deploy-acceptance` | [PR bàn giao #127](https://github.com/KayPham05/AgriAI/pull/127) | **PR triển khai:** [#124](https://github.com/KayPham05/AgriAI/pull/124) (đã đóng) → [#125](https://github.com/KayPham05/AgriAI/pull/125) (đã merge vào `main` tại `cde40a2b`)
- **Status:** In Progress — Staging tự động chuyển từ `cde40a2b` sang `39236ddd` sau khi merge PR #127.
- **Next / Blocker:** Đã nghiệm thu triển khai tự động trên staging. Tiếp theo là bàn giao tài liệu AGRI-213.
- [Task log](../../task-logs/AGRI-213/AGRI-213-staging-ci-cd-pipeline.md) · [Kế hoạch CI/CD](../../plans/ci_cd_plan.md) · [Sơ đồ và hướng dẫn vận hành](../../notes/tomari_deployment_guide.md) · [Nhật ký staging](../../notes/tomari_staging_deployment.md)

## CI/CD staging — 13–14/12/2026

| Phạm vi | Kết quả và bằng chứng |
|---|---|
| [GitHub Actions](../../../.github/workflows/staging.yml) | Trên `main` tại `cde40a2b43205468c8a86e5a871140272dfba7dc`, [CI](https://github.com/KayPham05/AgriAI/actions/runs/49126056216), [Testcase](https://github.com/KayPham05/AgriAI/actions/runs/49126056249) và [publish thủ công qua OIDC](https://github.com/KayPham05/AgriAI/actions/runs/49126948135) đều đạt. |
| [Triển khai tự động](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging) | 00:56:59 ngày 14/12 (+07), ba dịch vụ healthy trên `39236ddd`. Controller xác minh backup, không cần rollback. Hai tệp release khớp cả ba dịch vụ. Người vận hành xác nhận website đạt. Cả năm container có 0 lần restart, không có cờ OOM. |
| [Artifact Registry](https://console.cloud.google.com/artifacts/docker/tomari-staging/asia-southeast1/tomari?project=tomari-staging) | Kho `tomari` dùng tag bất biến. [Provider OIDC](https://console.cloud.google.com/iam-admin/workload-identity-pools/pool/tomari-github?project=tomari-staging) liên kết repo với publisher có quyền Writer. Tài khoản VM có quyền Reader trên kho. |
| [Triển khai trên VM](../../../.github/scripts/staging.py) | VM pull đủ ba image, digest khớp. Lệnh `update` chuyển từ local sang registry, `result=success`, không cần rollback. Website và API qua domain đạt theo xác nhận của người vận hành. Cả 5 container có 0 lần restart. |
| [Rollback hai chiều](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging) | Registry → local → registry, cả hai lượt báo thành công và có backup riêng. Website đạt sau mỗi lượt. Kiểm tra lại ngày 14/12 xác nhận ID image đang chạy và dự phòng khớp, 20 migration và website đạt. Đã lưu bằng chứng và gỡ pause ngày 14/12 (+07). |
| [Backup](../../../.github/scripts/backup-postgres.sh) | Khôi phục bản mã thử nghiệm từ R2 vào PostgreSQL 16 cô lập trên Windows. Khớp SHA-256, 20 ID migration và số lượng bản ghi ở 10 bảng. Trên VM qua IAP, PostgreSQL cô lập có 19 bảng, đạt 12/12 kiểm tra. Đã dọn container thử. |
| [Gitleaks](../../../.gitleaksignore) | PR #127 giới hạn ngoại lệ ở ba mã sản phẩm của commit AGRI-201 `7e9c3cef`. Gitleaks v8.24.2 tái hiện 3 cảnh báo, còn 0 sau sửa và 1 khi bỏ ngoại lệ dòng 33 trong bản thử. |
| [Kiểm thử local](../../../.github/scripts/test_staging.py) | Linux x86_64, Python 3.12.16 đạt 91/91. Windows đạt 90, bỏ qua `test_command_timeout` dành cho POSIX. Đã tái hiện và kiểm tra lại rollback từ cache ở 3 GiB, sửa container lệch phiên bản và cập nhật một chiều khi backend cũ đã dừng. |

[Kiến trúc staging](../../system_design_diagrams.md) · [Quy trình rollback](../../plans/ci_cd_plan.md#diễn-tập-rollback-lần-đầu-trên-staging) · [Restore qua IAP](../../plans/ci_cd_plan.md#diễn-tập-khôi-phục-từ-r2-qua-iap)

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
