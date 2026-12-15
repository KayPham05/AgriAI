# AGRI-225 · Phát hành Production

- **Ready for PR** · Đạt các tiêu chí giai đoạn 0–2 của AGRI-225. Production chạy `cd4d5d33`, bản dự phòng `71979aa5`. Nghiệm thu E2E toàn diện nằm ngoài phạm vi.
- [Kế hoạch](../../plans/AGRI-225-prod-release-plan.md) · [Nhật ký](../../task-logs/AGRI-225/AGRI-225-prod-release.md) · [Hạ tầng AGRI-224](../AGRI-224/README.md)
- [Controller](../../../.github/scripts/staging.py) · [Cleanup](../../../.github/scripts/expire-images-staging.sh) · [Tests](../../../.github/scripts/test_staging.py)

| Kiểm tra ngày 15/12/2026 | Bằng chứng |
|---|---|
| Windows, working tree trên `cd4d5d33` | `python -m unittest discover -s .github/scripts -p "test_*.py" -v` đạt 111, bỏ qua 3 test POSIX. Đảo thứ tự StagingTests đạt 47/47, khôi phục HOST, STATE và Path.home. |
| Docker Linux local | `python:3.12-bookworm`, repo chỉ đọc, cwd `/tmp`, `python -B -m unittest discover -s /repo/.github/scripts -p "test_*.py"` đạt 114/114, gồm 3 test POSIX. |
| Pre-flight registry | `gcloud artifacts repositories describe tomari` tại `tomari-staging/asia-southeast1` cho thấy immutableTags và cleanupPolicyDryRun đều true. `gcloud artifacts docker images list --include-tags` có đủ ai-service, backend, frontend cho cả `71979aa5` và `cd4d5d33`. Người vận hành xác nhận nghiệm thu Staging SHA `cd4d5d33`. |
| Cloudflare | API đọc lại ingress `tomari.id.vn` → `http://frontend:3000`, rule cache `/api/*` của cả hai host đều enabled với cache=false. Đã xác nhận HTTP 301 từ www về domain gốc ở 1.5. |
| Google Auth Platform | Client `Tomari Staging` lưu thành công cả `https://staging.tomari.id.vn` và `https://tomari.id.vn` (Console báo `OAuth client saved`). Chưa thử đăng nhập thực tế. |
| Chạy lại 20:43 +07 trước commit script | Docker Linux, cùng môi trường trên. Discover riêng `test_staging.py` đạt 56/56, toàn bộ `test_*.py` đạt 114/114, không skip. `py_compile staging.py`, `bash -n expire-images-staging.sh`, `git diff --check` và Gitleaks trên 9 file đều đạt. |

## Đối chiếu bước 1.4

SHA-256 từ Git blob tại `e7dceaeef7ec07fffde080205562fc63e8343203` sau [review #139](https://github.com/KayPham05/AgriAI/pull/139). Image Production dùng `cd4d5d33`.

| File trong `.github/scripts/` | SHA-256 |
|---|---|
| `staging.py` | `72927a640fcde2cbc3017572e51096d5fadefaa852633954993d1372202e6844` |
| `expire-images-staging.sh` | `e17926308e95b5131c74dc0665f04101ce93ab144f5df4579729dacacd7eb6f0` |

## Production · 15/12/2026

| Bước | Bằng chứng |
|---|---|
| 1.2–1.4 | GCP VM RUNNING, Policy #4 enabled, tunnel healthy. Lần cài đầu khớp checksum của `b11bbad5`, quyền 700. Seed `active.json` 600 sau khi đối chiếu ID 3 image `71979aa5`. |
| 1.5 | `~/.local/state/tomari-prod/history.jsonl` ghi success lúc 13:57:19 UTC. R2 `agrivision-backups-prod/pre-deploy/cd4d5d3323815293d526acee5d34235e58039b11-20261215T135635Z-dc7MVkdS.dump.age` khớp SHA-256 readback. Hai health 200 DYNAMIC, Swagger 404. |
| 1.6 | History 14:00:01 → 14:01:20 UTC, rollback `71979aa5` có paused rồi promote `cd4d5d33` hết paused. Hai health 200 cả hai lượt. SQL trước, giữa và sau giữ 25 migration, 1 plant, 10 diseases, 10 plant_diseases, 26 medicines, 33 medicine_uses, 10 knowledge_documents. |
| 1.7 | Đổi mật khẩu riêng `tomari_cleanup`, thư mục 700, pgpass 600. `cleanup.log` ghi 0 expired, 0 deleted/pending/blocked, exit 0. Đọc lại crontab UTC có backup 20:00 và cleanup 20:30. Chưa quan sát lần chạy tự động. |
| 1.8 HTTPS | Cloud Monitoring `uptime_check/check_passed` lúc 14:07:20 UTC đạt 6/6 điểm cho từng check `prod-https-api-health-nPpjTmYy7-s` và `prod-https-api-health-deps-qAHnLH_cF8E`. GET 60s, TLS, HTTP 200, timeout 10s. Policy `95634813608314648` và `15973384724937383964` gửi Tomari Prod Ops Email khi ≥2 điểm lỗi liên tục 120s. |
| 1.8 Email | Một log thử `bolwspf3gx4ke` lúc 14:06:56 UTC, Policy #6 mở [incident thử](https://console.cloud.google.com/monitoring/alerting/alerts/0.og8nongyw7ix?project=tomari-prod) lúc 14:07:09 UTC. Gmail nhận 1 thư [Prod] tương ứng lúc 21:07 +07. |

## Kiểm tra giai đoạn 2 · 15/12/2026

- Chạy lại trên Docker Linux như trên, `test_staging.py` đạt 56/56 và toàn bộ `.github/scripts` đạt 114/114, không skip. `py_compile` và `bash -n` đạt.
- Kiểm tra lại bằng curl và Cloudflare API. Tunnel healthy, root qua TLS 1.2 trả 200, hai health trả 200 DYNAMIC, Swagger 404 và www 301 về root.
- [Vận hành Production](../../plans/ci_cd_plan.md#production) · [Checklist triển khai](../../notes/tomari_deployment_guide.md) · [Giám sát và cron](../../vps_deployment.md).

## Review #139 · 2026-12-15 21:52 +07

- Docker Linux chạy lại `test_staging.py` đạt 58/58 và toàn bộ `.github/scripts` đạt 116/116, không skip. Test bao gồm rollback Production, cờ promote, SHA đang active và bảo toàn prior_pause.
- Đã đồng bộ `~/scripts/staging.py` từ `e7dceaee` dưới lock. SHA-256 khớp bảng trên, quyền 700, `py_compile` đạt. Đối chiếu 3/3 image đang chạy đúng `cd4d5d33`, previous `71979aa5`. Lượt diễn tập 1.6 dùng controller cũ.
