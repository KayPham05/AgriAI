# AGRI-224 · Plan hạ tầng Production (`tomari-prod`)

- **Jira:** `AGRI-224` — `[Deployment] Hoàn thiện hạ tầng Prod` · **Branch:** `AGRI-224-prod-infrastructure`
- **Nguồn:** [vps_deployment.md](../vps_deployment.md), [tomari_deployment_guide.md](../notes/tomari_deployment_guide.md), [AGRI-214 plan (ma trận SEC-09A)](AGRI-214-staging-auto-migration-plan.md), [AGRI-217 plan (monitoring)](AGRI-217-staging-monitoring-plan.md)

**Mục tiêu:** `tomari-prod-vm` chạy nội bộ 4 service với bảo mật, backup, monitoring ngang Staging. Chưa bật `cloudflared`, chưa mở `https://tomari.id.vn`.

## Phạm vi

- **Dùng lại:** bucket ảnh R2 prod, bucket `agrivision-backups-prod`, VM, tunnel `tomari-prod`; image SHA đã nghiệm thu trên Staging (registry `asia-southeast1-docker.pkg.dev/tomari-staging/tomari`). Không build trên VM, không làm pipeline CI prod.
- **Để sang ticket release:** bật `cloudflared`, route/cache rule Cloudflare, Google OAuth origin, 2 Uptime Check, cron cleanup `--expire-images` (`expire-images-staging.sh` cần `active.json` của `staging.py`).
- **Không cắt:** `.env`/`pgpass` `0600`, 0 host port, Swagger tắt, SEC-09A, backup `age` + restore cô lập ngoài VM, Ops Agent lọc 4 mẫu token.
- **Đã chốt (2026-12-15):** Prod dùng chung Google Client ID với Staging, nên dùng lại nguyên image frontend (đã bake `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `staging.yml:79`). `GOOGLE_CLIENT_ID` trong `.env` prod phải trùng giá trị đó; ở ticket release chỉ cần thêm origin `https://tomari.id.vn` vào cùng client.

## Giai đoạn 0 — Repo

- [x] `backup-postgres.sh`: thay check hostname + `state` + `remote` cố định bằng một `case "$(hostname -s)"` (`tomari-staging-vm` → staging, `tomari-prod-vm` → `tomari-prod` / `r2-prod:agrivision-backups-prod`, còn lại `exit 2`).
- [x] `test_staging.py` `BackupTests`: thêm subtest hostname prod, assert đích `rclone copyto` là `r2-prod:agrivision-backups-prod/...`, hostname lạ thoát `2`.
- [x] Chạy `python -m unittest discover -s .github/scripts -p "test_*.py" -v`, `git diff --check`. Tạo khung report + task log AGRI-224.

## Giai đoạn 1 — VM

- [x] Bật VM, SSH IAP, kiểm `free -h`, `df -h /`, `docker compose version` (≥ v2.24). Swap 4 GB chỉ khi thiếu. Cài `unattended-upgrades`, `age`, `rclone`. Gỡ `whoami`/`~/tunnel-test`.
- [x] SA của VM: `logging.logWriter`, `monitoring.metricWriter` (project `tomari-prod`) + `artifactregistry.reader` trên repo `tomari-staging/tomari`. Chạy `gcloud auth configure-docker asia-southeast1-docker.pkg.dev --quiet`.

## Giai đoạn 2 — Ứng dụng và SEC-09A

- [x] Clone repo bằng HTTPS vào `~/agrivision` (đã xóa `~/.ssh/github_deploy*`), chạy `download_dinov2_base_kd.sh` (SHA-256 OK, UID 10001 đọc được).
- [x] `.env` `0600` với secret riêng prod (đã điền mật khẩu nội bộ + `GOOGLE_CLIENT_ID` khớp frontend + `TOMARI_RUNTIME_DB_CONNECTION` + `TOMARI_AI_MEMORY_LIMIT=2560m` + đủ 4 biến `R2_*` ảnh prod + 3 biến `MAIL_*`).
- [x] `docker-compose.prod.yml`: `ports: !reset []`, Swagger tắt, CORS, `cloudflared`, `image:` ghim 3 image SHA staging (`71979aa514f7eea8faeede9012411440dad51a23`). Copy `docker-compose.staging-security.yml` → `docker-compose.security.local.yml`. `dc config -q`, `dc pull` đủ 4 image, mọi `up` dùng `--no-build`.
- [x] **Chưa dùng security overlay**: bật `postgres`, `--migrate` (25/25), `--import-catalog-content` (79 approved, 0 pending, dry-run 2 = `0 changes`).
- [x] SEC-09A: tạo 3 role `LOGIN` không thuộc tính thêm → `REVOKE ALL ON DATABASE agrivision_db FROM PUBLIC`, `REVOKE CREATE ON SCHEMA public FROM PUBLIC`, `GRANT CONNECT` → áp ACL copy từ Staging (chỉ `agrivision_user` + `pg_database_owner`, không `tomari_owner`) → `provision_runtime_roles.sql` đạt. 3/3 ca `42501` đạt.
- [x] Thêm security overlay, `up -d --no-build --wait` `ai-service` rồi `backend frontend` (không `cloudflared`).
- [x] Kiểm nội bộ: 4 container healthy, 0 host port; `frontend:3000/`, `/api/health`, `/api/health/deps` = 200; `backend:8080/swagger/index.html` = 404; ảnh cà chua 200 (`confidence=0.9759`, `guestToken`), ảnh lá lúa 422 (`UNSUPPORTED_SPECIES`); `pg_stat_activity` backend = `tomari_runtime`; đã ghi `free -m`, `docker stats --no-stream`.

## Giai đoạn 3 — Backup

- [x] Khóa `age` X25519 (`-pq=false`) riêng prod, private key ở máy giữ khóa Windows (không lên VM). `~/.config/tomari-backup/` `0700` (`public-key.txt` `63B`, `pgpass` `tomari_backup`, `rclone.conf` `r2-prod`, đều `0600`).
- [x] Copy `backup-postgres.sh` → `~/scripts/` (`0700`), chạy `manual`, lưu JSON receipt (`manual/local-20261215T100027Z-ZmKdMsd7.dump.age`, SHA-256 `2f2bf1f0...8d2`).
- [x] Restore thử **trên máy giữ khóa**: tải object, so SHA-256 receipt (`True`), `age -d` (`103,237B`), `postgres:16-alpine` `--network none`, tạo lại owner + 3 role, `pg_restore --single-transaction --exit-on-error` (`exit 0`), khớp `25` migration + `1` plant / `10` diseases / `26` medicines / `33` medicine_uses / `10` knowledge_documents, xóa sạch.
- [x] Cron `daily` `0 20 * * *` UTC.

## Giai đoạn 4 — Monitoring

- [x] Ops Agent với `exclude_sensitive` trước `parse_json`, gắn `labels.service`, không có `exclude_cloudflared`. 4 mẫu token giả (5 biến thể): 0 dòng lọt.
- [x] `check-container-restarts.sh` → `~/scripts/`, baseline (4/4 service), cron 1 phút với `TOMARI_RESTART_STATE_DIR=$HOME/.local/state/tomari-prod/restarts`.
- [x] Email channel (`13621258990561051659`), metric `tomari_prod_app_errors`, 7 policy `[Prod]` và dashboard `Tomari Prod Overview` clone JSON từ Staging. *(Còn bấm test email channel nếu muốn xác nhận hộp thư.)*

## Giai đoạn 5 — Tài liệu và bàn giao

- [x] Report + task log AGRI-224 (số đo thật, không secret); cập nhật `vps_deployment.md`, `tomari_deployment_guide.md` với các bước go-live còn lại.
- [x] Chốt với người vận hành: tắt tạm VM `tomari-prod-vm` và tắt Policy #4 `[Prod] VM ngung gui metric (>5m)` cho đến ticket release.
