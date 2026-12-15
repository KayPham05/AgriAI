# AGRI-225 · Phát hành Production

- **In Progress** · Giai đoạn 0 đạt local, bước 1.1 đạt. Phạm vi tiếp theo chỉ đến 1.2. Chưa go-live, DoD chưa hoàn tất.
- [Kế hoạch](../../plans/AGRI-225-prod-release-plan.md) · [Nhật ký](../../task-logs/AGRI-225/AGRI-225-prod-release.md) · [Hạ tầng AGRI-224](../AGRI-224/README.md)
- [Controller](../../../.github/scripts/staging.py) · [Cleanup](../../../.github/scripts/expire-images-staging.sh) · [Tests](../../../.github/scripts/test_staging.py)

| Kiểm tra ngày 15/12/2026 | Bằng chứng |
|---|---|
| Windows, working tree trên `cd4d5d33` | `python -m unittest discover -s .github/scripts -p "test_*.py" -v` đạt 111, bỏ qua 3 test POSIX. Đảo thứ tự StagingTests đạt 47/47, khôi phục HOST, STATE và Path.home. |
| Docker Linux local | `python:3.12-bookworm`, repo chỉ đọc, cwd `/tmp`, `python -B -m unittest discover -s /repo/.github/scripts -p "test_*.py"` đạt 114/114, gồm 3 test POSIX. |
| Pre-flight registry | `gcloud artifacts repositories describe tomari` tại `tomari-staging/asia-southeast1` cho thấy immutableTags và cleanupPolicyDryRun đều true. `gcloud artifacts docker images list --include-tags` có đủ ai-service, backend, frontend cho cả `71979aa5` và `cd4d5d33`. Người vận hành xác nhận nghiệm thu Staging SHA `cd4d5d33`. |
| Cloudflare | API đọc lại ingress `tomari.id.vn` → `http://frontend:3000`, rule cache `/api/*` của cả hai host đều enabled với cache=false. Redirect 301 đã cấu hình, chưa thử HTTP. |
| Google Auth Platform | Client `Tomari Staging` lưu thành công cả `https://staging.tomari.id.vn` và `https://tomari.id.vn` (Console báo `OAuth client saved`). Chưa thử đăng nhập thực tế. |
| Chạy lại 20:43 +07 trước commit script | Docker Linux, cùng môi trường trên. Discover riêng `test_staging.py` đạt 56/56, toàn bộ `test_*.py` đạt 114/114, không skip. `py_compile staging.py`, `bash -n expire-images-staging.sh`, `git diff --check` và Gitleaks trên 9 file đều đạt. |

## Đối chiếu bước 1.4

SHA-256 từ Git blob tại commit script `b11bbad568d11542713aae940fc93269781e7d8c`. SHA image đã nghiệm thu vẫn là `cd4d5d33`.

| File trong `.github/scripts/` | SHA-256 |
|---|---|
| `staging.py` | `e13f8d142e2411e26d289214c1c8f83cbd775f5551ca5958bb3bed2b3e42e36e` |
| `expire-images-staging.sh` | `e17926308e95b5131c74dc0665f04101ce93ab144f5df4579729dacacd7eb6f0` |
