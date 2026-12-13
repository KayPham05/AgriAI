# AGRI-213 — Staging CI/CD Pipeline

- **Owner:** kats205 | **Branch:** `AGRI-213-staging-auto-deploy-acceptance` | [PR bàn giao #127](https://github.com/KayPham05/AgriAI/pull/127) | **PR triển khai:** [#124](https://github.com/KayPham05/AgriAI/pull/124) (đã đóng) → [#125](https://github.com/KayPham05/AgriAI/pull/125) (đã merge vào `main` tại `cde40a2b`)
- **Report:** [README.md](../../reports/AGRI-213/README.md) | **Status:** In Progress
- **Next / Blocker:** Đã nghiệm thu triển khai tự động trên staging. Tiếp theo là bàn giao tài liệu AGRI-213.

---

## Log (append-only; do not edit or delete past entries)

### [2026-12-11 10:07 +07:00] Đồng bộ TESTING.md với repo hiện tại
- **Changed:** `TESTING.md` - cập nhật mô hình DINOv2-Base KD, Postman/Newman (§6.1), Playwright Test/`LIVE-*`, job CI và Testcase workflow, lệnh chạy; thêm dòng lịch sử §14.
- **Verified:** Mọi link tương đối trong TESTING.md tồn tại; `git diff --check` sạch; `node postman/validate_collection.cjs` exit 0; `python -m unittest discover -s .github/scripts -p 'test_*.py'` 43/43. Unrun: backend/frontend/Python suites, Newman (chỉ sửa tài liệu).
- **Remaining:** Review và commit theo yêu cầu.

### [2026-12-11 10:26 +07:00] Lập spec hiện trạng test và plan BC ≥ 90%
- **Changed:** `docs/reports/AGRI-213/test_inventory_spec.md`, `docs/plans/AGRI-213-branch-coverage-90-plan.md`, `docs/reports/AGRI-213/README.md` - spec từ Unit đến E2E và plan bổ sung test theo tầng.
- **Verified:** Số liệu lấy từ artifact CI run `48695512129` và Testcase workflow run `48695512089` (`6a2d0d45`, đều `success`). Codex review chỉ đọc: spec qua 2 vòng, plan qua 5 vòng, không còn finding High/Medium. Unrun: đo coverage local (Docker không chạy), chưa viết hay chạy test mới.
- **Remaining:** Duyệt D1–D5, sau đó bắt đầu Pha 1 theo plan.

### [2026-12-13 20:38 +07:00] Chuẩn bị pipeline CI/CD staging theo phạm vi Jira mới
- **Changed:** Thêm [workflow publish](../../../.github/workflows/staging.yml), [script triển khai](../../../.github/scripts/staging.py) và test local. Cấu hình kho Docker, WIF, IAM và GitHub Environment theo [kế hoạch](../../plans/ci_cd_plan.md).
- **Verified:** Chạy lại 49/49 test trong `.github/scripts`, gồm 6 test staging. [Report](../../reports/AGRI-213/README.md) ghi nhận đối chiếu GitHub, Google Cloud và ảnh SSH trước đó, gồm lỗi scope khi liệt kê image. Chưa chạy pipeline thật.
- **Remaining:** Sau review và merge, thử publish qua OIDC và pull trên VM. Xác minh backup, khôi phục DB cô lập, kiểm tra dịch vụ và rollback trước khi bật lịch.

### [2026-12-13 20:55 +07:00] Gia cố backup, rollback và kiểm tra trước khi publish
- **Changed:** Bổ sung [backup có biên nhận](../../../.github/scripts/backup-postgres.sh), kiểm tra image dự phòng, rollback ngược thứ tự, lưu trạng thái khi lỗi và [hướng dẫn restore](../../plans/ci_cd_plan.md#diễn-tập-khôi-phục-từ-r2-qua-iap). Tách lỗi Sheets khỏi điều kiện phát hành.
- **Verified:** [Report](../../reports/AGRI-213/README.md) ghi nhận unittest Linux 68/68, Windows 67 đạt và 1 bỏ qua POSIX, actionlint và ShellCheck đạt. PostgreSQL 16 cô lập khôi phục được dữ liệu mẫu, age và R2 giả lập.
- **Remaining:** Chưa chạy GitHub Actions, OIDC, registry, R2, IAP hoặc deploy và rollback trên VM trong đợt này. Cần nghiệm thu riêng trước khi bật cron.

### [2026-12-13 21:11 +07:00] Khôi phục hướng dẫn triển khai và sơ đồ vận hành
- **Changed:** Khôi phục [hướng dẫn Tomari](../../notes/tomari_deployment_guide.md), bổ sung chi tiết [Docker](../../notes/docker_pipeline.md), [VM](../../vps_deployment.md), [luồng chẩn đoán](../../tech_stack.md) và [CI/CD](../../plans/ci_cd_plan.md). Tách lịch sử CI khỏi quy trình staging hiện tại.
- **Verified:** Render thành công 19 sơ đồ Mermaid, kiểm tra cú pháp 14 khối Bash. Compose với biến giả có 5 service, không publish cổng và tắt Swagger.
- **Remaining:** Chưa chạy các lệnh trên VM hay phát hành image trong lần cập nhật tài liệu này. CD vẫn tắt.

### [2026-12-13 21:14 +07:00] Sửa rollback thủ công và dọn dẹp sau review
- **Changed:** [Controller](../../../.github/scripts/staging.py) ưu tiên image đã có khi rollback, dừng khi nhận SIGTERM và giữ biên nhận backup trong một bản ghi hủy. Thêm EXIT trap cho [restore](../../plans/ci_cd_plan.md#diễn-tập-khôi-phục-từ-r2-qua-iap) và [publish](../../../.github/workflows/staging.yml).
- **Verified:** [Bốn test hồi quy](../../../.github/scripts/test_staging.py) tái hiện lỗi trước sửa và đạt sau sửa. Windows đạt 71 test, bỏ qua một test POSIX. Actionlint, kiểm tra cú pháp Bash, bốn trường hợp EXIT giả lập và `git diff --check` đạt.
- **Remaining:** Chạy lại bộ test trên Linux để bao gồm `test_command_timeout`. Chưa thử registry, SSH, backup hoặc rollback thật.

### [2026-12-13 21:20 +07:00] Kiểm tra Linux và rà soát trước commit
- **Changed:** Cập nhật [report](../../reports/AGRI-213/README.md) với kết quả từ working tree trên nền `2aa17884`. Không sửa mã triển khai.
- **Verified:** Chạy `python -m unittest discover -s .github/scripts -p 'test_*.py' -v` trong container Linux x86_64 không có mạng, Python 3.12.16. Đạt 72/72 trong 0,416 giây, gồm `test_command_timeout`, không bỏ qua test nào. Actionlint và `git diff --check` đạt.
- **Remaining:** Phân tách tài liệu kiểm thử cũ khi chọn file commit và kiểm tra liên kết tương ứng. Chưa nghiệm thu publish, pull, backup và rollback trên staging.

### [2026-12-13 21:25 +07:00] Đồng bộ tên tài liệu với nhánh AGRI-213-staging-ci-cd-pipeline
- **Changed:** Đổi tên nhật ký, [kế hoạch coverage](../../plans/AGRI-213-staging-ci-cd-pipeline-coverage-90-plan.md) và [kiểm kê kiểm thử](../../reports/AGRI-213/AGRI-213-staging-ci-cd-pipeline-test-inventory.md). Giữ nguyên tên file tại thời điểm ghi các mục lịch sử.
- **Verified:** Kiểm tra liên kết từ mục lục, báo cáo và kế hoạch đến các đường dẫn mới.
- **Remaining:** Chưa commit hoặc push. Trạng thái triển khai staging không thay đổi.

### [2026-12-13 21:27 +07:00] Chuẩn bị phát hành nhánh AGRI-213
- **Changed:** Tách mã CI/CD (`9d863e1`) và tài liệu kiểm thử (`aa76d58`). Tài liệu vận hành trỏ đến [nhật ký bảo mật](../../notes/tomari_staging_deployment.md#15-kiểm-tra-bảo-mật-backend). Giữ bản bàn giao nội bộ trên máy theo quy tắc repo.
- **Verified:** Kiểm tra diff và quét Gitleaks cho hai commit trên. Kết quả 72/72 trên Linux thuộc lần chạy lúc 21:20.
- **Remaining:** Review và merge trước khi nghiệm thu publish, pull, backup và rollback trên staging.

### [2026-12-13 21:55 +07:00] Xử lý review PR #125 trên nền b3b6bf38
- **Changed:** Thêm [rollback --repair](../../plans/ci_cd_plan.md#cập-nhật-và-rollback), tách kiểm tra migration, hỗ trợ cache còn 3 GiB và cập nhật một chiều khi backend đã dừng. Đồng bộ trạng thái lỗi, xử lý ngắt tiến trình, đọc cấu hình PostgreSQL trong container, nâng checkout v7.0.1 và sửa sơ đồ cùng hướng dẫn cài đặt.
- **Verified:** Tái hiện hai P2 của reviewer trước khi sửa. [Bộ test](../../../.github/scripts/test_staging.py) cùng các test khác trong `.github/scripts` đạt 91/91 trên Linux, Windows đạt 90 và bỏ qua timeout POSIX. Bash syntax, actionlint, ba sơ đồ Mermaid, LF của các script đã sửa và `git diff --check` đạt. Đọc GitHub xác nhận biến publish là `false`.
- **Remaining:** Chưa commit, push, chạy CI cho bản sửa, publish hoặc deploy. Bổ sung bối cảnh `aa76d58` vào PR Summary và yêu cầu KayPham05 review lại sau khi cập nhật nhánh. Chưa nghiệm thu VM, registry hay R2 thật.

### [2026-12-13 23:23 +07:00] Nghiệm thu staging đến hết bước 10
- **Changed:** Sau khi merge PR #125, bật publish, cài script trên VM và chạy `update` thủ công từ bản local `2aa17884` sang image `cde40a2b`. Cập nhật [kế hoạch](../../plans/ci_cd_plan.md), [nhật ký staging](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging) và [report](../../reports/AGRI-213/README.md).
- **Verified:** Trên `cde40a2b43205468c8a86e5a871140272dfba7dc`, [CI](https://github.com/KayPham05/AgriAI/actions/runs/49126056216), [Testcase](https://github.com/KayPham05/AgriAI/actions/runs/49126056249) và [publish](https://github.com/KayPham05/AgriAI/actions/runs/49126948135) đạt. Đã đối chiếu ba digest, restore R2 trên Windows, 20 migration và số lượng ở 10 bảng. Log VM báo thành công, 5 container không restart. Người vận hành xác nhận website và API qua domain đạt.
- **Remaining:** Bước 11 chưa có kết quả kiểm tra điều kiện hoặc diễn tập rollback. Còn restore qua IAP và bước 12 bật cron, theo dõi cập nhật tự động. Chưa nghiệm thu production.

### [2026-12-13 23:33 +07:00] Đối chiếu rollback hai chiều và kiến trúc staging
- **Changed:** Bổ sung [sơ đồ hệ thống](../../system_design_diagrams.md) và [luồng phát hành](../../notes/tomari_deployment_guide.md#35-phát-hành-và-triển-khai-image) qua GitHub Actions, OIDC/WIF, Artifact Registry, VM và R2.
- **Verified:** [Nhật ký bước 11](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging) ghi nhận ba ID local khớp, rollback về local rồi trở lại `cde40a2b` thành công. Hai lượt có biên nhận backup riêng. Ảnh SSH cuối ghi ba container ứng dụng healthy và SHA trùng main. Người vận hành xác nhận website đạt sau cả hai lượt.
- **Remaining:** Chưa xác nhận gỡ pause hoặc bật cron. Còn diễn tập restore qua IAP và nghiệm thu một chu kỳ cập nhật tự động.

### [2026-12-13 23:57 +07:00] Khôi phục PostgreSQL qua IAP và dọn container thử
- **Changed:** Bổ sung cách truyền nhị phân bằng Plink trên Windows vào [kế hoạch CI/CD](../../plans/ci_cd_plan.md#diễn-tập-khôi-phục-từ-r2-qua-iap).
- **Verified:** Theo ảnh terminal của người vận hành, SHA-256 mẫu 128 KiB khớp. Restore qua IAP có 19 bảng và đạt 12/12 kiểm tra. Sau khi dọn container thử, VM còn năm container staging. Xem [nhật ký](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging).
- **Remaining:** Kiểm tra lại RAM khả dụng (793 MiB ở lần đo cuối) và đối chiếu release trước khi gỡ pause. Chưa nghiệm thu cron.

### [2026-12-13 23:59 +07:00] Kiểm tra lại VM sau diễn tập
- **Changed:** Cập nhật [nhật ký staging](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging) và hướng dẫn đọc docker stats.
- **Verified:** Ảnh SSH ghi nhận RAM khả dụng 2,2 GiB, 5 container chạy, 0 restart và không có cờ OOM. Ba tag ứng dụng khớp main tại cde40a2b. Pause vẫn còn sau rollback thủ công.
- **Remaining:** Đối chiếu ID image, schema và truy cập qua domain trước khi lưu bằng chứng, gỡ pause và nghiệm thu cron.

### [2026-12-14 00:01 +07:00] Đối chiếu release trước khi gỡ pause
- **Changed:** Cập nhật [nhật ký staging](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging) và checklist bàn giao.
- **Verified:** Theo ảnh SSH, main trùng cde40a2b, pause khớp lịch sử, cả ba dịch vụ healthy và ID image hiện tại lẫn dự phòng đều khớp. DB có 20 migration, mới nhất là 20261213073000_CatalogReferenceImages. Người vận hành xác nhận website đạt.
- **Remaining:** Lưu bằng chứng và gỡ pause trên VM. Chưa bật cron hoặc nghiệm thu triển khai tự động.

### [2026-12-14 00:04 +07:00] Lưu bằng chứng và gỡ pause sau rollback
- **Changed:** Người vận hành lưu bằng chứng và đổi tên tệp pause dưới khóa triển khai. Xem [nhật ký staging](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging).
- **Verified:** Ảnh SSH ghi nhận NOT PAUSED, thư mục evidence-20261213T170324Z và tệp paused.20261213T170324Z.json. Bốn container healthy, Cloudflared đang chạy.
- **Remaining:** Kiểm tra môi trường cron, xoay log và nghiệm thu một lần tự động triển khai SHA mới.

### [2026-12-14 00:05 +07:00] Kiểm tra môi trường cron
- **Changed:** Ghi kết quả bước 14.1–14.2 vào [nhật ký staging](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging).
- **Verified:** Ảnh SSH xác nhận cron và logrotate.timer hoạt động. Môi trường giả lập đọc được main và manifest frontend, nhận diện remote R2 và chạy được trợ giúp của lệnh update.
- **Remaining:** Cài quy tắc xoay log, bật lịch và xác minh triển khai SHA mới qua cron.

### [2026-12-14 00:07 +07:00] Kiểm tra quy tắc xoay log staging
- **Changed:** Người vận hành tạo update.log và cài quy tắc riêng cho Tomari. Xem [nhật ký staging](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging).
- **Verified:** Ảnh SSH xác nhận quyền 0600 cho log, 0644 cho cấu hình root và logrotate -d đọc đúng một log với 14 bản lưu. File đang trống.
- **Remaining:** Chưa quan sát lần xoay thật. Còn bật cron và nghiệm thu cập nhật tự động.

### [2026-12-14 00:11 +07:00] Xác nhận cron chạy khi SHA không đổi
- **Changed:** Người vận hành cài lịch 5 phút trong crontab cá nhân. Cập nhật [sơ đồ kiến trúc](../../system_design_diagrams.md) và [nhật ký](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging).
- **Verified:** Ảnh SSH cho thấy cron gọi staging.py update lúc 00:10:01 (+07). FETCH_HEAD cập nhật lúc 00:10:04 và trùng cde40a2b. Log trống, năm container vẫn chạy.
- **Remaining:** Xác minh publish và triển khai tự động với SHA mới. Chưa quan sát lần xoay log thực tế.

### [2026-12-14 00:14 +07:00] Chuẩn bị PR tài liệu nghiệm thu staging
- **Changed:** Tách nhánh AGRI-213-staging-ci-cd-handoff từ main tại cde40a2b. Đồng bộ hướng dẫn vận hành, sơ đồ và báo cáo sau PR #125.
- **Verified:** Đối chiếu lịch cron với staging.py và điều kiện publish với staging.yml. Lượt fetch cùng SHA chưa kiểm chứng việc thay container tự động.
- **Remaining:** Sau khi PR được duyệt và merge, đối chiếu SHA mới theo [bước 15](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging).

### [2026-12-14 00:19 +07:00] Giới hạn ngoại lệ Gitleaks cho ba mã sản phẩm
- **Changed:** Thêm ba fingerprint vào [tệp ngoại lệ](../../../.gitleaksignore) cho product_key ở dòng 3, 28 và 33 của MedicinePackagingReferences.v1.json, commit 7e9c3cefeec6d2c02802e0b74f2f8866383463c9. Giữ nguyên quy tắc generic-api-key và phạm vi quét mọi nhánh.
- **Verified:** [secret-scan #49139317503](https://github.com/KayPham05/AgriAI/actions/runs/49139317503/job/151160296660) trên PR #127 tại 32b9735e14fa4db66570deb810489bd743814e1f báo ba mã sản phẩm. Docker Gitleaks v8.24.2 quét riêng commit AGRI-201 cho 3 cảnh báo trước sửa, 0 sau sửa và đúng 1 ở dòng 33 khi bỏ fingerprint tương ứng trong bản đối chứng.
- **Remaining:** Kiểm tra lại CI trên commit mới của PR #127 và nghiệm thu sau merge.

### [2026-12-14 00:30 +07:00] Xử lý review tài liệu PR #127
- **Changed:** Khôi phục sáu ký hiệu § trong bảng lịch sử TESTING.md, đồng bộ cấp tiêu đề, ngày và các bước nghiệm thu. Sửa sơ đồ backup, vị trí cạnh SSH qua IAP và thứ tự kiểm tra manifest trước khi pull.
- **Verified:** Bảng lịch sử khớp origin/main. Đã kiểm tra liên kết, neo và backtick, render 24 sơ đồ Mermaid trong sáu tài liệu.
- **Remaining:** Sau khi PR #126 merge, phối hợp với KayPham05 để chỉ giữ một cơ chế cho phép ba mã sản phẩm giữa .gitleaks.toml và .gitleaksignore. Nếu squash hoặc rebase, kiểm tra lại fingerprint vì SHA mới sẽ khác 7e9c3cef.

### [2026-12-14 00:59 +07:00] Xác nhận triển khai tự động sau PR #127
- **Changed:** Cập nhật [nhật ký nghiệm thu](../../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging) và hướng dẫn vận hành theo kết quả bước 15.5.
- **Verified:** Publish tự động #49142472672 cho 39236ddd18e821923c333aacf67ff81a4a9a3432 thành công. Ảnh SSH ghi nhận backup đã xác minh, ba dịch vụ chạy đúng SHA của main, không có pause hoặc rollback.
- **Remaining:** Xác nhận hai tệp release và kiểm tra website, API qua domain sau cập nhật.

### [2026-12-14 01:00 +07:00] Hoàn tất nghiệm thu triển khai tự động trên staging
- **Changed:** Đồng bộ kết quả bước 15.6 trong báo cáo, kế hoạch và hướng dẫn vận hành.
- **Verified:** Ảnh SSH xác nhận frontend, backend và ai-service cùng dùng 39236ddd trong active.json và cde40a2b trong previous.json. Người vận hành xác nhận website thực tế đạt sau deploy.
- **Remaining:** Bàn giao tài liệu AGRI-213. Chưa quan sát lần xoay log thực tế.
