# AGRI-225 · Plan phát hành Production (Promote từ Staging & Go-live)

- **Jira:** `AGRI-225` · **Branch:** `AGRI-225-prod-release` (từ `main` `cd4d5d33`)
- **Nguồn:** [staging.py](../../.github/scripts/staging.py), [expire-images-staging.sh](../../.github/scripts/expire-images-staging.sh), [test_staging.py](../../.github/scripts/test_staging.py), [backup-postgres.sh](../../.github/scripts/backup-postgres.sh) (đã hỗ trợ Prod từ AGRI-224), [AGRI-224 README](../reports/AGRI-224/README.md), [ci_cd_plan.md](ci_cd_plan.md#cập-nhật-và-rollback)

**Mục tiêu:** Promote thủ công đúng SHA đã nghiệm thu trên Staging lên `tomari-prod-vm` bằng `staging.py promote <SHA>` (có backup, tự rollback khi lỗi), dọn ảnh hết hạn bằng `expire-images-staging.sh`, go-live `https://tomari.id.vn` kèm giám sát.

**Tiến độ 15/12/2026:** Giai đoạn 0 đạt 114/114 trên Docker Linux. Đã hoàn tất giai đoạn 1 và 2. Production chạy `cd4d5d33`. [SHA-256 script cho bước 1.4](../reports/AGRI-225/README.md#đối-chiếu-bước-14). [Bằng chứng](../reports/AGRI-225/README.md) · [Nhật ký](../task-logs/AGRI-225/AGRI-225-prod-release.md).

## Quyết định chính (đã debate với agy, 3 vòng)

1. **`promote` gọi thẳng `prepare()` của đường `update` (non-manual), chỉ bỏ `require_current_main()`.** Nhờ vậy nó có sẵn thứ tự `ai-service → backend → frontend`, backup `pre-deploy`, tự rollback về `active.json` khi lỗi và gỡ `paused` khi thành công. Sau review #139, các sự kiện triển khai có trường `promote`. Trước khi ghi đè `paused`, promote và rollback lưu nội dung cũ vào `history.jsonl` dưới trường `prior_pause`. Vì không đi qua `update()`, nó cố ý bỏ qua chốt `paused` và `docker manifest inspect`. Image chưa publish sẽ làm `pull --policy always` lỗi trước bước backup.
2. **Không thêm code fail-closed riêng cho `active.json`.** Khi thiếu file này, `promote` dừng ở `check_images(fallback)` vì image `agrivision-*:latest` không có trên Prod (`staging.py:121`, `:373`). Lỗi xảy ra trước backup và trước khi đổi container. Runbook seed `active.json` bằng `staging.release()`, không gõ JSON tay.
3. **Giải host trước lock:** đọc `hostname -s` trước `STATE.mkdir()`/`flock` để chọn đúng thư mục state; từ chối host lạ; chặn `update` trên Prod.
4. **Test cleanup:** chỉ chạy test Linux có sẵn lần lượt với 3 hostname (CI Ubuntu chạy). Không viết harness giả lập `flock` riêng cho Windows.

**Ngoài phạm vi:** auto-deploy Prod, cờ `--env`, script mới, Artifact Registry riêng cho Prod, SSH từ GitHub Actions, IaC, E2E toàn diện (thuộc Bước 7 — Nghiệm thu Production). Không xử lý migration một chiều trên Prod: lần đầu cần sẽ làm ở ticket riêng; `promote` hiện chưa có cờ `--no-rollback`. Giữ nguyên hành vi lock bận thoát `0`, giống Staging; người vận hành kiểm `active.json` sau mỗi lệnh.

## Giai đoạn 0 — Code & unit test (chỉ sửa 3 file có sẵn)

- [x] **0.1 `staging.py`**
  - `HOSTS = {"tomari-staging-vm": ("tomari-staging", "https://staging.tomari.id.vn"), "tomari-prod-vm": ("tomari-prod", "https://tomari.id.vn")}`, `HOST = "tomari-staging-vm"`; `validate()` so `Cors__AllowedOrigins` với `HOSTS[HOST][1]`.
  - `run_locked()`: `hostname -s` trước mkdir/lock; host lạ → `RuntimeError("Unexpected host")`; `update` trên `tomari-prod-vm` → `RuntimeError`; gán `HOST`, `STATE = Path.home() / ".local/state" / HOSTS[HOST][0]`; điều phối thêm `promote`.
  - `prepare(..., promote=False)`: gọi `require_current_main()` (2 chỗ) chỉ khi `not manual and not promote`.
  - `promote(sha)`: từ chối `"local"`, gọi `release(sha)` trước (SHA sai thì dừng trước khi chạm mạng), `git fetch origin refs/heads/main` (để `guard()` có commit), rồi `prepare(target, promote=True)`. Thêm subcommand `promote <sha>`.
- [x] **0.2 `expire-images-staging.sh`:** `case "$(hostname -s)"`: `tomari-staging-vm` → `tomari-staging`, `tomari-prod-vm` → `tomari-prod`, khác → `exit 2`. Giữ tên file, LF.
- [x] **0.3 `test_staging.py` (TDD, viết test đỏ trước):** `setUp()` patch thêm `Path.home` và `cd.HOST` để không chạm `$HOME` thật và không rò host giữa các test.
  1. `run_locked` trên Prod: `STATE` = `tomari-prod`, `promote` được gọi, `update` bị chặn; host lạ bị chặn trước mkdir/lock.
  2. CORS: origin Staging trên Prod (và ngược lại) dừng ở `validate()` trước backup.
  3. `promote` thành công: thứ tự xuôi, không gọi `ls-remote`, `active.json` = SHA, `previous.json` = bản cũ, không còn `paused`, có receipt backup.
  4. `promote` lỗi giữa chừng: tự rollback, `active.json` giữ bản cũ, `paused.rollback_status == "success"`.
  5. `promote` khi chưa seed `active.json`: lỗi trước backup, không đổi container; `promote local` bị từ chối.
  6. Cleanup: test Linux có sẵn chạy lần lượt `tomari-staging-vm`, `tomari-prod-vm`, host lạ (`exit 2`).
- [x] **0.4 Kiểm local:** `python -m unittest discover -s .github/scripts -p "test_*.py" -v` (ghi số skip trên Windows), `python -m py_compile .github/scripts/staging.py`, LF cho `.sh`, `git diff --check`.

## Giai đoạn 1 — Go-live (làm đúng thứ tự)

- [x] **1.1 Pre-flight:** kiểm cleanup policy Artifact Registry `tomari-staging/tomari` giữ tag SHA cần cho rollback; thêm `https://tomari.id.vn` vào Authorized JavaScript origins của OAuth Client dùng chung; Cloudflare: Cache Rule bypass `/api/*` cho `tomari.id.vn`, route tunnel `tomari-prod` → `http://frontend:3000`.
- [x] **1.2 Bật VM:** start `tomari-prod-vm`, bật lại Policy #4 (`10233274262463546956`).
- [x] **1.3 Tunnel:** `~/agrivision/.env` (`600`) có `CLOUDFLARE_TUNNEL_TOKEN` thật và `CORS_ALLOWED_ORIGINS=https://tomari.id.vn`; `docker compose -p agrivision -f docker-compose.yml -f docker-compose.prod.yml -f docker-compose.security.local.yml up -d cloudflared`. Phải chạy trước `promote` vì `check_vm()` yêu cầu tunnel đang chạy.
- [x] **1.4 Cài script & seed state:** cài `staging.py`, `expire-images-staging.sh` vào `~/scripts/` (`700`), SHA-256 khớp commit script `b11bbad5`, `py_compile`/`bash -n` đạt. Kiểm `git -C ~/agrivision cat-file -e 71979aa514f7eea8faeede9012411440dad51a23^{commit}` và `git -C ~/agrivision cat-file -e "${SHA}^{commit}"` với SHA đích đầy đủ. Nếu clone nông thiếu commit, fetch lịch sử cần thiết và kiểm lại cả hai trước khi tiếp tục. Chỉ seed lần đầu khi chưa có `active.json` và đã xác minh cả ba image đang chạy đúng SHA gốc. Seed với `umask 077`:
  `umask 077 && mkdir -p ~/.local/state/tomari-prod && test ! -e ~/.local/state/tomari-prod/active.json && python3 -c "import json,sys; sys.path.insert(0,'$HOME/scripts'); import staging; print(json.dumps(staging.release('71979aa514f7eea8faeede9012411440dad51a23')))" > ~/.local/state/tomari-prod/active.json`
- [x] **1.5 Promote:** `python3 ~/scripts/staging.py promote <SHA>`. Chỉ dùng SHA người vận hành đã nghiệm thu trên Staging, đã publish và **khác `71979aa5`**. Nếu trùng SHA đang chạy, controller từ `e7dceaee` báo `Promote target is already active` và giữ nguyên `paused`. Dùng `rollback --repair` nếu cần dựng lại bản active. Người vận hành xác nhận đã nghiệm thu `cd4d5d3323815293d526acee5d34235e58039b11` trên Staging (0 thay đổi `GUARDED` so với `71979aa5`). Xác minh:
  - receipt `pre-deploy/<SHA>-…` trên `agrivision-backups-prod`; 3 container chạy đúng image `<SHA>`;
  - `active.json` = `<SHA>`, `previous.json` = `71979aa5…`, không còn `paused`;
  - qua domain: `/api/health` và `/api/health/deps` = `200`, `/swagger/index.html` = `404`, `/api/*` có `cf-cache-status` `DYNAMIC`/`BYPASS`, `www` → `301` về root.
- [x] **1.6 Diễn tập rollback:** Domain đã truy cập được từ 1.3. Khi có lưu lượng, cần tính đến gián đoạn ngắn trong lúc đổi container. Chạy `staging.py rollback` → về `71979aa5`, health `200`, có `paused`. Rồi chạy `staging.py promote <SHA>` → về `<SHA>`, `paused` được gỡ. Đối chiếu `history.jsonl`; số migration và catalog không đổi.
- [x] **1.7 Cleanup:** `~/.config/tomari-cleanup/` (`700`) + `pgpass` (`600`, role `tomari_cleanup`); chạy tay `~/scripts/expire-images-staging.sh` → `exit 0`. Cron `30 20 * * *` UTC: lấy `umask` và `PATH` theo [mẫu Staging](ci_cd_plan.md#cron-và-xoay-log), nhưng chạy `"$HOME/scripts/expire-images-staging.sh"` và ghi log vào `$HOME/.local/state/tomari-prod/cleanup.log`. Backup `daily` chạy `0 20 * * *` và không giữ lock.
- [x] **1.8 Giám sát:** tạo 2 Uptime Check HTTPS (`/api/health`, `/api/health/deps`), gắn channel `Tomari Prod Ops Email` (`13621258990561051659`) và chờ trạng thái Passing; chạy `logger -t tomari-restart "AGRI-225 alert test"` → nhận 1 email từ Policy #6.

## Giai đoạn 2 — Tài liệu & bằng chứng

- [x] Thêm mục ngắn "Production" dưới [Cập nhật và rollback](ci_cd_plan.md#cập-nhật-và-rollback) (`promote`, `rollback`, `rollback --repair`, seed `active.json`, cron cleanup); tick checklist trong [tomari_deployment_guide.md](../notes/tomari_deployment_guide.md) và dòng "Dọn ảnh hết hạn" trong [vps_deployment.md](../vps_deployment.md).
- [x] `docs/reports/AGRI-225/README.md` ngắn (trạng thái, bảng bằng chứng, không lộ secret) và `docs/task-logs/AGRI-225/AGRI-225-prod-release.md`.
- [x] Chạy lại unit test, `git diff --check`, quét secret; chỉ commit/PR khi người dùng yêu cầu.
