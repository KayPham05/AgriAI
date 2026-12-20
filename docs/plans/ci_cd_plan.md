# CI/CD Tomari

Staging tự cập nhật từ `main`. [Production](#production) kiểm tra tag web `vX.Y.Z` mỗi 5 phút và dùng lại các image đã nghiệm thu trên Staging.

- [Các bước kiểm tra CI](../notes/docker_pipeline.md) · [Cấu hình VM](../vps_deployment.md) · [Báo cáo AGRI-213](../reports/AGRI-213/README.md)
- [Nhật ký staging](../notes/tomari_staging_deployment.md) · [Kiểm tra bảo mật](../notes/tomari_staging_deployment.md#15-kiểm-tra-bảo-mật-backend) — ưu tiên SEC-12 về JWT trong log SignalR.

## Hiện trạng triển khai và CD — 2026-12-16

| Môi trường | Project và VM | Đường truy cập |
|---|---|---|
| Staging | `tomari-staging` · `tomari-staging-vm` · e2-medium 4 GB | `staging.tomari.id.vn` → Access OTP → tunnel `tomari-staging` |
| Production | `tomari-prod` · `tomari-prod-vm` · e2-standard-2 8 GB | `tomari.id.vn` → tunnel `tomari-prod` → `http://frontend:3000`. [AGRI-226](../reports/AGRI-226/README.md#production-23-và-24) ghi nhận `v1.0.0` trên SHA `cd4d5d33` đã chạy từ [AGRI-225](../reports/AGRI-225/README.md). |

Hai VM chạy Ubuntu 24.04 ở `asia-southeast1-a` với đĩa `pd-balanced` 40 GB. Lịch snapshot chạy lúc 02:00 giờ Việt Nam. Cả hai VM có 4 GiB swap. Quản trị qua IAP và OS Login. Runner chỉ ghi image lên Artifact Registry.

Bản staging hiện tại chạy Next.js, .NET 9, PostgreSQL 16, DINOv2-Base KD và R2. CI kiểm tra inference thật qua proxy. Sàn branch coverage của backend, frontend và Python lần lượt là 70%, 65% và 40%. Mục tiêu từng thành phần là 80%.

### Tiến độ nghiệm thu AGRI-213

| Bước | Trạng thái |
|---|---|
| 1–7 | PR #125 đã merge. CI, Testcase, publish qua OIDC, pull và cài script đạt. |
| 8 | Đã khôi phục bản mã từ R2 vào PostgreSQL 16 cô lập trên Windows. |
| 9–10 | `staging.py update` thành công. Người vận hành xác nhận website và API qua domain đạt. |
| 11 | Đã rollback về local và trở lại `cde40a2b`. Cả hai lượt có backup riêng, website đạt. |
| 12 | Khôi phục qua IAP vào PostgreSQL 16 cô lập trên VM đạt 12/12 kiểm tra. |
| 13 | Đã kiểm tra lại VM, đối chiếu release, lưu bằng chứng và gỡ pause ngày 14/12 (+07). |
| 14 | Logrotate đã kiểm tra ở chế độ debug. Cron 5 phút đã fetch đúng SHA đang chạy lúc 00:10 (+07). |
| 15 | VM tự động triển khai `39236ddd`. Cả ba dịch vụ khớp bản hiện tại và bản trước trong hai tệp release. Website đạt theo xác nhận của người vận hành. |

Xem [nhật ký, digest và số liệu đối chiếu](../notes/tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging).

## CD staging

**Đề xuất tiếp theo:** [AGRI-214 · Auto Migration và duyệt thay đổi dữ liệu trong PR #126](AGRI-214-staging-auto-migration-plan.md). Cho đến khi nghiệm thu cơ chế mới, VM vẫn chặn thay đổi migration theo quy trình hiện tại.

- [Kho Docker tomari](https://console.cloud.google.com/artifacts/docker/tomari-staging/asia-southeast1/tomari?project=tomari-staging) nằm tại Singapore, bật immutable tags. Policy của kho có một Writer (`tomari-publisher`) và một Reader (tài khoản Compute Engine mặc định đang gắn với VM staging). Các VM khác dùng chung tài khoản này cũng có quyền đọc kho.
- [Sơ đồ phân quyền và luồng image](../notes/tomari_deployment_guide.md#35-phát-hành-và-triển-khai-image) mô tả hai tài khoản ghi và đọc. [Sơ đồ hệ thống](../system_design_diagrams.md) tách đường phát hành image, truy cập website và sao lưu dữ liệu.
- [Pool tomari-github](https://console.cloud.google.com/iam-admin/workload-identity-pools/pool/tomari-github?project=tomari-staging) có provider OIDC `github-actions` đang bật. Connected service accounts xác nhận `tomari-publisher` gắn với `attribute.repository_id="1373035249"`. Điều kiện provider giới hạn cả owner ID, main, environment, workflow và hai sự kiện phát hành.
- GitHub Environment `staging` đã giới hạn nhánh `main`, tắt bypass và có ba biến bên dưới. `STAGING_PUBLISH_ENABLED=true`. [Run #49126948135](https://github.com/KayPham05/AgriAI/actions/runs/49126948135) đã phát hành đủ ba image cho `cde40a2b43205468c8a86e5a871140272dfba7dc`.

### Phát hành image

```mermaid
flowchart TD
    M[Push main] --> C[CI]
    M --> T[Testcase workflow]
    C --> W[workflow_run]
    T --> W
    W --> E{STAGING_PUBLISH_ENABLED = true và đúng nguồn main?}
    R[workflow_dispatch trên main] --> E
    E -- Không --> X[Bỏ qua phát hành]
    E -- Có --> G{Job check · SHA đầu main và cả hai gate đạt?}
    G -- Không --> X
    G -- Có --> P1[Job publish · xác minh cấu hình và kiểm tra lại gate]
    P1 -->|Đạt| B[Build ba image]
    B --> V{Kiểm tra lại SHA và gate}
    V -- Lỗi --> X
    V -- Đạt --> A[OIDC qua WIF]
    A --> P[Đẩy backend]
    P --> AI[Đẩy ai-service]
    AI --> F[Đẩy frontend cuối cùng vào Artifact Registry]
    F --> S[Ghi SHA và digest vào Summary]
```

Biến `STAGING_PUBLISH_ENABLED=false` chặn job `check` và `publish`, kể cả khi chạy `workflow_dispatch` thủ công. [Workflow](../../.github/workflows/staging.yml) chỉ nhận push qua `workflow_run` của repo này hoặc Run workflow tại `main`. [Gate](../../.github/scripts/staging.py) so SHA với đầu nhánh và kiểm tra lượt push mới nhất của từng workflow. CI phải thành công. Testcase phải hoàn tất và có đúng một job `testcase-gate` thành công. Nếu chỉ `sheets-sync` lỗi thì vẫn được publish, xử lý đồng bộ Sheets riêng. Thiếu job, hủy run hoặc lỗi khác đều chặn.

- Đặt `STAGING_WIF_PROVIDER`, `STAGING_PUBLISHER_SA` và `STAGING_GOOGLE_CLIENT_ID` trong Environment. Client ID công khai phải trùng `GOOGLE_CLIENT_ID` trên VM. Chỉ bật repository variable `STAGING_PUBLISH_ENABLED=true` sau review và merge. Không cấp quyền SSH cho runner.
- Job publish kiểm tra biến và gate trước build, kiểm tra lại sau build trước khi lấy token OIDC. Nếu gate đầu chưa đạt, đọc lý do bỏ qua trong Summary và log. Nếu kiểm tra sau build thất bại, job báo lỗi. Tag là SHA Git đầy đủ, giữ tag cũ khi chạy lại và push frontend cuối cùng. Muốn đổi build hoặc client ID, dùng commit mới.
- Ghi lại run ID, SHA và đủ ba digest `@sha256:…` trong Summary. Đối chiếu digest với registry và VM trước khi nghiệm thu. Summary chỉ chứng minh publish. VM có thể đang tắt hoặc đang chạy bản cũ.

### Chuẩn bị và thử trên staging

1. Dùng SSH qua IAP dưới user sở hữu `~/agrivision`. Giữ checkout làm mốc so sánh, deploy key chỉ đọc và file `docker-compose.prod.yml` riêng. Kiểm tra `.env` quyền 600, checkpoint, origin, Swagger tắt và không publish cổng. Giữ nguyên các tag `agrivision-<service>:latest` và ghi lại image ID cho lần rollback đầu.
2. Cấu hình `gcloud auth configure-docker asia-southeast1-docker.pkg.dev` cho user chạy cron. Ảnh SSH ghi nhận helper `gcloud`, scope `devstorage.read_only` và lỗi scope khi gọi `GetRepository`. VM đã pull thành công cả ba image dù lệnh liệt kê kho trước đó báo lỗi. Không tăng quyền chỉ vì lỗi lệnh liệt kê.
3. So sánh [mẫu backup](../../.github/scripts/backup-postgres.sh) với script hiện có trên VM. Script cũ đã hỗ trợ prefix nhưng chưa xác nhận hợp đồng JSON. Lưu bản cũ riêng trước khi thay. Cần `age`, `rclone`, `~/.config/tomari-backup/public-key.txt` (chỉ public key), `rclone.conf` quyền 600 với remote `r2-staging` giới hạn bucket `agrivision-backups-staging`. Đối chiếu fingerprint khóa, sao lưu khóa riêng age vào nơi an toàn ngoại tuyến độc lập và thử khôi phục khóa. Giữ khóa cũ tới khi các bản mã tương ứng hết hạn.
4. Kiểm tra lifecycle R2 cho từng prefix `pre-deploy/`, `pre-migration/`, `daily/`, `manual/` và thời gian giữ đủ dài để khôi phục. Giữ biên nhận ngoài VM cùng nhật ký phát hành. Không suy ra thời hạn thực tế từ tên rule.

Sau khi tắt lịch và xác nhận không còn tiến trình đang chạy, cài **cả hai** script từ SHA đã review. Thay giá trị mẫu trước khi chạy. Kiểm tra bản sao và quyền của script cũ trước khi thay thế.

```bash
set -euo pipefail
umask 077
cd ~/agrivision
state="$HOME/.local/state/tomari-staging"
mkdir -p "$state" ~/scripts
approved='<SHA-40-ky-tu-da-review>'
timeout 120 git fetch origin refs/heads/main
test "$(git rev-parse FETCH_HEAD)" = "$approved"
for script in staging.py backup-postgres.sh; do
  git show "$approved:.github/scripts/$script" > "$HOME/scripts/$script.new"
  if test -f "$HOME/scripts/$script"; then
    cp -p "$HOME/scripts/$script" "$HOME/scripts/$script.before-$(date -u +%Y%m%dT%H%M%SZ)"
  fi
done
python3 -m py_compile ~/scripts/staging.py.new
bash -n ~/scripts/backup-postgres.sh.new
install -m 700 ~/scripts/backup-postgres.sh.new ~/scripts/backup-postgres.sh
install -m 700 ~/scripts/staging.py.new ~/scripts/staging.py
rm -f -- ~/scripts/backup-postgres.sh.new ~/scripts/staging.py.new
rm -f -- ~/scripts/__pycache__/staging.py.*.pyc
rmdir --ignore-fail-on-non-empty ~/scripts/__pycache__ 2>/dev/null || true
timeout -k 10s 900s ~/scripts/backup-postgres.sh pre-deploy "$approved"
```

`pg_dump` dùng `POSTGRES_USER` và `POSTGRES_DB` trong container PostgreSQL, mặc định `agrivision_user` và `agrivision_db`. Mẫu tạo `pg_dump -Fc` trong thư mục tạm riêng, file 600, kiểm tra `PGDMP` và `pg_restore --list`, mã hóa age, tải lên và so SHA-256 của ciphertext đọc lại. Trap dọn file khi thoát. Sau mất điện hoặc SIGKILL cần kiểm tra file tạm còn sót khi đã khóa lịch. Không ghi nội dung dump, khóa hoặc cấu hình Compose vào log. Lưu JSON `object`, `sha256` và diễn tập restore bên dưới trước khi triển khai.

### Cập nhật và rollback

```mermaid
flowchart TD
    A[VM kiểm tra main] --> B{Có bản mới và đủ điều kiện cập nhật?}
    B -- Không --> C[Giữ bản đang chạy]
    B -- Có --> D[Pull image và kiểm tra bản dự phòng]
    D --> E{Backup pre-deploy đạt?}
    E -- Không --> C
    E -- Có --> F[Thay AI → backend → frontend]
    F --> G{Health và proxy đạt?}
    G -- Có --> H[Cập nhật active.json và lịch sử]
    G -- Không --> I[Ghi paused]
    I --> J{Cho phép rollback?}
    J -- Có --> K[Thử phục hồi frontend → backend → AI]
    K --> L[Đối chiếu image và schema trước khi bỏ pause]
    J -- Không --> L
```

- Chạy `python3 ~/scripts/staging.py update`. Cron và thao tác tay dùng chung `flock`. Đang khóa, đang `paused`, SHA không đổi hoặc chưa có manifest frontend thì bỏ qua. Lỗi quyền và mạng phải được điều tra. Timeout fetch 120 giây, ls-remote 45 giây, pull và backup mỗi lệnh 900 giây. VM lấy đầu main, không tự checkout.
- **Dung lượng và dịch vụ nền.** PostgreSQL phải healthy, tunnel phải chạy. Cần 6 GiB trống trên cả phân vùng Docker và thư mục trạng thái trước khi tải image. Nếu rollback đã có đủ image trong cache, chỉ cần 2 GiB như trước backup. Khi thiếu image registry, script kiểm tra lại ngưỡng 6 GiB rồi chỉ kéo service thiếu bằng `--policy missing`. Đánh giá lại hai ngưỡng theo dung lượng dump thực tế.
- **Bản đích.** Với SHA registry, `guard(sha)` đối chiếu checkout trên VM với cả bốn nhóm `GUARDED` gồm Compose, EF Migrations, `database/content/` và script tải DINOv2. Review và cập nhật checkout có kiểm soát trước khi triển khai các thay đổi này. Vẫn phải xác minh label OAuth, image đích và bản sao lưu `pre-deploy` kể cả khi khôi phục thủ công.
- **Bản dự phòng.** Update thường đối chiếu image đang chạy với bản dự phòng trước và sau backup. Để kiểm tra tương thích schema, script chỉ so thư mục EF Migrations của bản dự phòng với checkout. Thay đổi riêng Compose, catalog hoặc script tải checkpoint không buộc tắt rollback tự động. Đánh giá tương thích của cấu hình và dữ liệu trước khi cập nhật.
- **Lần đầu từ local.** Mốc build thủ công là `2aa178845069cd52cd4aa9e53e0df1d7a0d671b5` (`LOCAL_BASE`). Giữ commit này trên VM. Nếu thiếu commit hoặc EF Migrations khác checkout, dừng để kiểm tra. Ba image local phải khớp ID đã xác minh trong `local-images.json`. Không tự tạo ID từ container đang lệch phiên bản.
- Thay AI → backend → frontend, có thể gián đoạn ngắn. Sau health check Compose, thử proxy tối đa ba lần. Kiểm tra thêm đăng nhập và chẩn đoán thật qua Access. `active.json` là override đã xác minh, `previous.json` là bản trước. Khi vận hành dùng đủ ba file `docker compose -p agrivision -f docker-compose.yml -f docker-compose.prod.yml -f "$state/active.json" ps` nếu đã có active.
- Xem `$state/history.jsonl` để truy vết thời gian UTC, SHA đích, SHA trước và `backup_ref`. Backup pre-deploy chụp DB **trước** khi thay container. `local` chỉ ba tag mặc định ban đầu. Khi có lỗi hoặc SIGTERM trong lúc thay, đọc JSON `$state/paused`. Rollback thử lần lượt frontend → backend → AI kể cả khi một bước lỗi thông thường. SIGTERM hoặc Ctrl+C dừng vòng lặp ngay. `rollback_status=failed` hoặc `pending` có thể còn lẫn phiên bản. Dừng lưu lượng, đối chiếu từng image ID và DB trước khi can thiệp. Giữ cả lỗi gốc và `rollback_error` để điều tra.
- **Khôi phục thủ công.** Tắt cron, chờ nhả khóa, cô lập lưu lượng và đối chiếu schema. Dùng `python3 ~/scripts/staging.py rollback` để về `previous.json` hoặc `python3 ~/scripts/staging.py rollback <SHA-40-ky-tu>` để chọn commit có trên VM. Không truyền chuỗi `local`. Container ứng dụng cũ có thể đã dừng hoặc lệch phiên bản. Lệnh lưu trạng thái pause cũ vào `prior_pause` và giữ pause sau khi chạy.
- **Sửa trạng thái lệch.** Nếu `rollback_status=failed` hoặc một service bị crash, dùng `python3 ~/scripts/staging.py rollback --repair` để tạo lại các service theo `active.json` và giữ nguyên `previous.json`. Không kèm SHA. Nếu lần triển khai đầu thất bại trước khi có active, chỉ dùng được bộ image local có ID đã xác minh và schema tương thích. Sau lỗi kích hoạt, đối chiếu `result`, `timestamp` và `backup_ref` trong `paused` với dòng cuối của `history.jsonl`.
- **Migration một chiều.** Khi thấy EF Migrations thay đổi, script không tự suy ra tính đảo ngược của schema. Dừng lịch, sao lưu `pre-migration`, [migrate thủ công](../docker_database_guide.md), lưu SHA cũ và biên nhận riêng. Khi checkout đã khớp SHA được duyệt và main vẫn đúng bản vừa migrate, chạy `python3 ~/scripts/staging.py update --no-rollback` trong cửa sổ bảo trì. Backend cũ có thể đã dừng. Lệnh bỏ kiểm tra bản dự phòng, vẫn kiểm tra bản đích, PostgreSQL, tunnel và backup. Lệnh không tự migrate hoặc chạy lại backend cũ khi lỗi. Giữ bảo trì và ưu tiên sửa tiến lên nếu chưa hoàn tất.
- **Chặn local.** Khi dùng `--no-rollback`, script chỉ tạo `local-incompatible` nếu EF Migrations khác `LOCAL_BASE`. Cờ đã tồn tại tiếp tục chặn image local. Đừng xóa volume hoặc bỏ cờ để ép chạy bản không tương thích.
- Trước khi tiếp tục, đối chiếu ba container, schema, proxy, Access và SHA mong muốn trên main. Lưu bằng chứng rồi đổi tên `paused` sang tệp có thời gian riêng. Nếu main vẫn là bản lỗi, giữ pause để tránh deploy lại. Tắt biến GitHub chỉ dừng publish mới, không dừng VM pull tag đã có.

#### Dọn tag ứng dụng sau khi đổi SHA (AGRI-229)

Sau khi cài [controller](../../.github/scripts/staging.py) có AGRI-229, mỗi VM dọn tag trên Docker local trong cùng lock triển khai. Staging chạy sau `update` thành công. Production chạy sau `promote` thành công nếu ban đầu không pause. Với `deploy-tag`, chỉ dọn sau khi health đạt, trạng thái và `release-tag.json` đã lưu, `paused` đã gỡ. Bỏ qua khi lock bận, đang pause, thiếu image, triển khai lỗi, SHA không đổi (kể cả chỉ ghi marker), rollback hoặc repair.

Controller đối chiếu `active.json` và `previous.json` với SHA đích và SHA trước triển khai. ID từng tag của hai bản phải khớp giữa `docker image ls` và `docker image inspect`, kể cả khi dùng `--no-rollback`. Nếu thiếu hoặc lệch thì bỏ toàn bộ lượt dọn. Giữ mọi tag cùng ID với hai bản hoặc với bất kỳ container nào, kể cả đã dừng.

Chỉ gỡ tag SHA 40 ký tự hex của ba ứng dụng đúng registry bằng một lệnh `docker image rm` không force, timeout 300 giây. Lỗi dọn chỉ ghi `cleanup incomplete`, không đổi kết quả phát hành. SIGTERM vẫn dừng tiến trình.

Nghiệm thu [trên Staging](AGRI-229-docker-image-cleanup-plan.md) trước. Xác minh một lần đổi SHA, đủ sáu ref khi hai SHA khác nhau, cả hai endpoint health trả 200 và lượt kế tiếp cùng SHA không dọn lại. Chỉ chuyển sang Production khi Staging ổn định và vận hành phê duyệt. Dùng đợt phát hành thật.

#### Production

**Git tag kích hoạt phát hành kể cả khi chưa tạo GitHub Release.** Trên `tomari-prod-vm`, [controller](../../.github/scripts/staging.py) chạy `deploy-tag` theo [lịch Production](../vps_deployment.md#lịch-production). Không chạy thử lệnh này bằng tay. VM từ chối `update`. Khi dựng VM mới, chỉ khởi tạo `active.json` lần đầu theo [AGRI-225 §1.4](AGRI-225-prod-release-plan.md).

##### Trước khi tạo tag

1. Chọn phiên bản web theo [§1.5](../../.agents/rules/project_rules.md#15-web-and-mobile-releases). Dành `v*` cho web, backend và AI. VM chỉ nhận `vX.Y.Z` với ba số nguyên không âm, không có số 0 thừa. Mobile dùng `mobile-vX.Y.Z` riêng. Backend phải tương thích với các phiên bản mobile đã cài còn được hỗ trợ.
2. Đối chiếu SHA đủ 40 ký tự với nghiệm thu Staging, lịch sử `main` và lần publish thành công. So sánh digest của cả ba image frontend, backend và AI trên Artifact Registry với bản đã nghiệm thu. Dừng nếu thiếu bằng chứng, có thay đổi cần bảo trì hoặc chưa có bản dự phòng tương thích.
3. Kiểm tra `active.json`, `previous.json`, ID container, hai API health và trạng thái khóa. Với phát hành thông thường, dừng nếu có `paused`, thao tác khác đang chạy hoặc tag chờ xử lý. Khi cần phát hành tag vá để bỏ qua bản lỗi, xem [quy trình sự cố](#xử-lý-sự-cố-phát-hành). Dùng `git ls-remote --refs origin 'refs/tags/v*'` và đối chiếu với `release-tag.json` nếu đã có. Chọn số phiên bản cao hơn mọi tag web, kể cả bản lỗi. Cron chọn phiên bản lớn nhất theo thứ tự số và có thể bỏ qua bản trung gian.
4. Sau khi được duyệt, admin kiểm tra [ruleset](https://github.com/KayPham05/AgriAI/settings/rules/29687574) và tài khoản bằng `gh api user --jq .login`. Trên máy phát hành, dùng Bash và đặt `TAG` và `SHA` theo giá trị đã duyệt. Không dùng tên nhánh làm đích. Nếu lệnh lỗi, kiểm tra ref trước khi thử lại. Không dời, xóa hay dùng lại tag.

```sh
gh release create "${TAG:?}" --repo KayPham05/AgriAI --target "${SHA:?}"
```

##### Xác minh hai lượt cron

Kiểm tra `git ls-remote origin "refs/tags/$TAG" "refs/tags/$TAG^{}"` trên máy phát hành. Với tag có chú thích, dùng SHA của dòng `^{}`. Nếu khác SHA đã duyệt, dừng phát hành tiếp và báo ngay cho người vận hành vì cron có thể triển khai ở lượt kế tiếp. Qua IAP, chạy các lệnh chỉ đọc sau bằng tài khoản cron.

```sh
state="$HOME/.local/state/tomari-prod"
sudo journalctl -u cron --since '15 minutes ago' --no-pager | grep 'staging.py deploy-tag'
stat "$HOME/agrivision/.git/FETCH_HEAD"
tail -n 10 "$state/release.log" "$state/history.jsonl"
if test -f "$state/release-tag.json"; then cat "$state/release-tag.json"; fi
if test -e "$state/paused"; then echo "Production paused"; fi
```

- **Lượt đầu** kiểm tra `tag`, `sha`, `timestamp` trong `release-tag.json`. Nếu SHA đã active, controller chỉ kiểm tra ba ID và health rồi ghi marker. Không pull, sao lưu hoặc khởi động lại. Nếu SHA khác, controller dùng luồng promote có kiểm tra tương thích, backup `pre-deploy` và rollback tự động khi kích hoạt lỗi. Đối chiếu `tag`, `backup_ref`, `result`, active và previous với thực tế. Sau khi thay ứng dụng, controller chỉ gỡ pause khi ghi marker thành công.
- **Lượt kế tiếp** phải có lần fetch mới. Nếu không có tag mới hơn, marker giữ nguyên cả timestamp. Kiểm tra ID, thời điểm khởi động, restart count, history và danh sách backup không đổi giữa hai lượt. Cả hai lượt cần `/api/health` và `/api/health/deps` trả 200, DB và AI Healthy. Lock bận cũng thoát 0 nên cần kiểm tra journal và `FETCH_HEAD`.

##### Xử lý sự cố phát hành

| Dấu hiệu | Cách xử lý |
|---|---|
| Fetch lỗi hoặc log `Waiting for frontend` | Cron thử lại, không tự pause hay phát cảnh báo `tomari-release`. Nếu lặp hai lượt, kiểm tra mạng, quyền Git, registry và kết quả publish đủ ba image. Lỗi quyền registry hoặc lỗi pull image khác có thể gây pause. |
| Có `paused` hoặc cảnh báo | Dừng phát hành, giữ bằng chứng và kiểm tra `release.log`, `history.jsonl`, `paused` và `rollback_status`. Lượt sau bỏ qua trước khi fetch. Khi cần can thiệp, dừng riêng lịch phát hành sau khi được duyệt và chờ lock nhả. |
| Tag trong marker bị dời hoặc xóa | Đối chiếu SHA gốc với lịch sử. Chỉ khôi phục tham chiếu gốc khi được duyệt. Tag vá mới không vượt qua kiểm tra này. Giữ nguyên marker. |
| Ứng dụng healthy nhưng ghi marker lỗi hoặc bị ngắt | Giữ pause. Dưới lock, đối chiếu history, backup, active, previous, container, health và tag cao nhất. Sửa lỗi lưu trữ. Nếu marker chưa ghi và SHA vẫn active, cho phép thử lại sau khi duyệt. Nếu marker đã ghi, cron bỏ qua tag đó ngay cả sau rollback. |
| Tag lỗi chưa ghi marker | Rollback vẫn để tag chờ. Để bỏ qua bản lỗi, giữ pause, xác minh SHA và image của bản vá như khi phát hành thông thường rồi xin duyệt tag cao hơn. Tạo và xác minh tag vá trên remote trước khi gỡ pause. Tránh promote tay SHA khác vì promote thành công gỡ pause và cron có thể chạy lại tag lỗi. |

**Khôi phục.** Theo [quy trình rollback](#cập-nhật-và-rollback), dùng `python3 ~/scripts/staging.py rollback` để về previous hoặc `python3 ~/scripts/staging.py rollback --repair` để dựng lại active mà giữ previous. Cả hai giữ pause. Lệnh tự lấy lock, không bọc thêm khóa ngoài. Nếu rollback thất bại hoặc còn pending, cô lập lưu lượng và kiểm tra từng service cùng schema.

**Khi guard chặn.** Giữ pause, đối chiếu checkout và SHA đích. Với Compose, catalog hoặc checkpoint, xử lý nguyên nhân và giữ rollback nếu tương thích. Riêng migration một chiều đã duyệt, dừng lịch phát hành, mở cửa sổ bảo trì, lưu biên nhận `pre-migration`, checkout đúng SHA và [migrate thủ công](../docker_database_guide.md). Sau khi xác minh schema, dùng `python3 ~/scripts/staging.py promote --no-rollback <SHA>` cho đúng bản đã duyệt. Promote trùng SHA active sẽ bị từ chối. Khi đổi SHA, lệnh lưu `prior_pause` nếu có và ghi `promote: true` vào `history.jsonl`. Lệnh vẫn tạo backup trước khi thay ứng dụng, không tự migrate hoặc phục hồi backend cũ.

**Tiếp tục.** Đối chiếu schema, image, health, marker và tag cao nhất trên remote. Khi được duyệt, lưu lại bằng chứng, đổi tên `paused` nếu còn và khôi phục đúng một lịch phát hành. Theo dõi hai lượt như trên.

#### Diễn tập rollback lần đầu trên staging

Chỉ thực hiện trong cửa sổ bảo trì. Đối chiếu `active.json` với ba image đang chạy, `previous.json` với ba tag local và từng ID với `local-images.json`. Kiểm tra không có `paused` hoặc `local-incompatible`, không có migration lệch, cron đã tắt và đủ dung lượng. Lưu SHA registry đầy đủ trước khi chuyển.

```mermaid
flowchart TD
    A[Kiểm tra trạng thái và image dự phòng] --> B[Rollback về local]
    B --> C{Local và proxy đạt?}
    C -- Có --> D[Kiểm tra website và API qua domain]
    D --> E{Nghiệm thu đạt?}
    E -- Có --> F[Rollback về SHA registry đã lưu]
    F --> G{Image, health và domain đạt?}
    G -- Có --> H[Đối chiếu main và lưu bằng chứng trước khi gỡ pause]
    C -- Không --> X[Giữ pause và kiểm tra lỗi]
    E -- Không --> X
    G -- Không --> X
```

Lượt đi dùng `python3 ~/scripts/staging.py rollback`. Khi đã xác nhận bản local hoạt động, lượt về dùng `python3 ~/scripts/staging.py rollback <SHA-registry-đã-lưu>`. Hai lượt đều tạo backup riêng và giữ pause. Sau mỗi lượt, kiểm tra `history.jsonl` có `result=success`, `rollback_status=success` và `backup_ref`, rồi đối chiếu lại image thực tế. Nếu có lỗi, dừng quy trình, giữ pause và kiểm tra schema trước khi can thiệp.

### Diễn tập khôi phục từ R2 qua IAP

```mermaid
flowchart LR
    A[Biên nhận backup] --> B[Đối chiếu object R2]
    B --> C[Kiểm tra checksum]
    C --> D[Giải mã age]
    D --> E[Restore vào PostgreSQL cô lập]
    E --> F[Kiểm tra schema và dữ liệu]
    F --> G[Ghi kết quả diễn tập]
```

**Windows với Plink.** Trong lần diễn tập, VM chỉ nhận hai byte `79 0a` do gcloud tự gửi câu trả lời cho Plink. Đặt `$env:CLOUDSDK_SSH_PUTTY_FORCE_CONNECT = "false"` trong phiên PowerShell, dùng `--ssh-flag=-batch --ssh-flag=-T` và truyền bytes qua `subprocess.run(input=...)` của Python. Nếu Plink từ chối khóa máy chủ, dừng để xác minh fingerprint. So SHA-256 hai đầu với 128 KiB dữ liệu thử trước khi truyền archive thật.

Thực hiện bằng Bash/WSL trên máy tin cậy với gcloud, OpenSSH, age và rclone. Không dùng pipe văn bản của Windows PowerShell cho dump nhị phân. Dùng remote chỉ đọc được cấu hình cục bộ, không chép khóa riêng lên VM. Lấy object và checksum từ cùng biên nhận đáng tin cậy. Kiểm tra dung lượng, dùng tên container riêng, không mở cổng hoặc gắn volume ứng dụng. Chỉ dùng dump có nguồn đã kiểm chứng.

```bash
set -euo pipefail
umask 077
object='pre-deploy/<ten-trong-bien-nhan>.dump.age'
expected='<sha256-cua-file-ma-hoa>'
identity="$HOME/.config/age/staging.key"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
rclone copyto "r2-staging:agrivision-backups-staging/$object" "$work/db.dump.age"
printf '%s  %s\n' "$expected" "$work/db.dump.age" | sha256sum -c -
age -d -i "$identity" "$work/db.dump.age" > /dev/null
iap() {
  gcloud compute ssh tomari-staging-vm --project=tomari-staging --zone=asia-southeast1-a \
    --tunnel-through-iap --ssh-flag=-T --command="$1"
}
drill="tomari-restore-$(date -u +%Y%m%d%H%M%S)"
iap "docker run --rm -d --network none --name $drill -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=drill postgres:16-alpine"
iap "timeout 90 sh -c 'until docker exec $drill pg_isready -h 127.0.0.1 -U postgres -d drill; do sleep 2; done'"
age -d -i "$identity" "$work/db.dump.age" | iap \
  "docker exec -i $drill pg_restore --exit-on-error --single-transaction --no-owner --no-acl -U postgres -d drill"
iap "docker exec $drill psql -X -v ON_ERROR_STOP=1 -U postgres -d drill -c 'SELECT count(*) FROM public.\"__EFMigrationsHistory\";'"
```

So sánh migration cuối, số bản ghi catalog, lịch sử dự đoán và đường dẫn ảnh với mốc backup. Ghi lại kết quả. Dừng riêng container diễn tập bằng `iap "docker stop $drill"` sau khi kiểm tra, kể cả khi restore lỗi. Nếu shell đã thoát, mở lại kết nối IAP và xác minh tên container diễn tập trước khi dừng. Container tạm chỉ dùng mạng cô lập, không tái sử dụng chính sách trust trên DB ứng dụng. Tham khảo [pg_restore 16](https://www.postgresql.org/docs/16/app-pgrestore.html) và [gcloud compute ssh](https://cloud.google.com/sdk/gcloud/reference/compute/ssh).

Khi khôi phục thật cần phê duyệt riêng. Dừng lịch, chặn ghi, chụp thêm bản hiện tại và giữ volume cũ. Khôi phục sang DB mới, kiểm tra role/quyền và chuyển kết nối sau khi xác nhận schema. Dùng SHA tương thích với thời điểm dump (thường là `previous_sha`), đối chiếu digest và khởi động đủ ba image trong bảo trì. Kiểm tra health, sau đó đồng bộ `active.json` bằng bản override đã xác minh, lưu bản cũ riêng, cập nhật `previous.json` chỉ khi tương thích và ghi sự kiện restore vào lịch sử. Không dán SHA đích của backup vào active một cách máy móc. Kiểm tra lại object trong bucket ảnh R2, vì restore DB không khôi phục ảnh đã hết hạn và có thể để lại object mồ côi. Giữ pause đến khi xác minh xong.

### Cron và xoay log

Lịch dưới đây dành riêng cho Staging. Chỉ bật sau khi diễn tập thành công. Tạo trước `$state` quyền 700, file log quyền 600. Kiểm tra `command -v docker docker-credential-gcloud gcloud rclone age git python3` dưới cùng user và thêm thư mục thực tế vào PATH nếu cần.

```cron
*/5 * * * * umask 077 && PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND="ssh -o BatchMode=yes -o StrictHostKeyChecking=yes" /usr/bin/python3 "$HOME/scripts/staging.py" update >> "$HOME/.local/state/tomari-staging/update.log" 2>&1
```

Khi `FETCH_HEAD` trùng release đang chạy, `update` thoát mà không ghi log. Đối chiếu thời điểm cron gọi lệnh với nhật ký hệ thống. Một lượt không đổi SHA chưa chứng minh VM đã triển khai được bản mới.

Mẫu `/etc/logrotate.d/tomari-staging` do root quản lý. Thay USER và GROUP bằng kết quả `id -un`, `id -gn` và dùng đường dẫn home tuyệt đối thực tế. Kiểm tra trước bằng `sudo logrotate -d /etc/logrotate.d/tomari-staging`. Mỗi lượt cron mở lại file, dùng delaycompress để lượt trước ghi xong.

```text
/home/USER/.local/state/tomari-staging/update.log {
    su USER GROUP
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    create 0600 USER GROUP
}
```

Theo dõi dung lượng, lưu trữ riêng `history.jsonl` cùng biên nhận và cảnh báo khi có `paused` hoặc log lỗi kéo dài. Không đưa file trạng thái vào Git.

---

<details>
<summary>Hồ sơ CI tháng 9–10/2026 và đánh giá CD của AGRI-140</summary>

Các bảng, lệnh và kết quả bên dưới mô tả từng mốc lịch sử. Dùng [quy trình staging hiện tại](#cd-staging) cho AGRI-213.

## Hiện trạng đối chiếu ngày 2026-10-18 — AGRI-140

Checkout `237afa7`, nhánh `main`; người dùng cung cấp key AGRI-140. Phần lịch sử bên
dưới giữ nguyên kết quả từng đợt, không phải cấu hình hoặc phép đo mới nhất.

- Chỉ có [workflow CI](../../.github/workflows/ci.yml); chưa có publish/deploy job.
  `ci-gate` yêu cầu commitlint, secret-scan, compose-smoke, python-tests,
  backend-tests và frontend cùng thành công.
- Gate branch hiện hành: backend **60%**, frontend **60%**, Python **40%**;
  mục tiêu mỗi phần 80%. Không đổi gate trong cập nhật tài liệu này.
- Compose smoke tải hai checkpoint, kiểm SHA-256, build AI thật và gọi `/predict`
  trực tiếp để kiểm contract/59 nhãn. [Compose CI](../../docker-compose.ci.yml)
  chạy migration one-shot trước backend. Đây chưa phải prediction qua web/API/storage thật.
- [AI Dockerfile CPU](../../ai/Dockerfile) đã có. [Compose gốc](../../docker-compose.yml)
  còn build local, publish port web/API và bật Swagger; chưa có Compose production,
  Caddyfile, release manifest hoặc script deploy/backup/restore trong tập file kiểm tra.
- Backend chỉ migrate bằng `--migrate`; HTTP startup kiểm schema. Rollback image
  không tự rollback DB; không sửa migration history hoặc xóa volume.
- [QA local 2026-10-17](../reports/AGRI-127/system_qa.md) có model thật nhưng storage
  fake/jsdom; không thay nghiệm thu domain/HTTPS/cloud storage hoặc kết quả GitHub.
- `gh run list --workflow ci.yml --branch main --limit 5 --json databaseId,headSha,status,conclusion,url`
  ngày 2026-10-18 báo lỗi kết nối `api.github.com`; trạng thái CI từ xa **chưa xác minh**.
  Không suy ra workflow đang đỏ hoặc xanh.

## Đánh giá CD ngày 2026-10-18 — AGRI-140

**Nên bắt đầu chuẩn bị CD manual ngay; chưa nên bật tự deploy khi merge `main`.**
Cloudflare Free đủ cho DNS/proxy/HTTPS trong [thiết kế VPS](../vps_deployment.md);
không phải trở ngại phải nâng gói để viết CD. Còn thiếu bộ production và bằng chứng
vận hành nên chưa viết job deploy thực thi trong yêu cầu đánh giá này.

| Phần | Có thể làm tiếp | Điều kiện trước chạy/publish/deploy |
|---|---|---|
| Đóng gói release | Compose production độc lập dùng image, Caddyfile, env example không secret; benchmark image AI đã có | Không publish port nội bộ/Swagger; forwarded headers/HTTPS đúng; model và catalog 59 lớp khớp |
| Build/publish | Thiết kế build ba image, tag SHA và ghi digest sau `ci-gate` | CI thành công đúng SHA tin cậy trên main; registry/quyền package; không publish từ PR không tin cậy, không nhúng checkpoint/secret |
| Deploy manual | Thiết kế `workflow_dispatch` chọn SHA/release đã kiểm; serialize bằng concurrency, không hủy release đang migrate | VPS/domain thật, SSH host key và kênh runner→VPS phù hợp firewall, secret store và người vận hành được xác nhận |
| Migration và dữ liệu | Dùng CLI `--migrate` từ backend image đích; kế hoạch import catalog | Backup nhất quán ngoài VPS; restore thử trên DB riêng; compatibility/forward-only rõ ràng |
| Nghiệm thu release | Smoke nội bộ và HTTPS domain, auth/owner/guest/upload/history/ảnh hết hạn | R2 private/read/delete và không fallback local; E2E checkpoint thật; benchmark RAM/timeout/quá tải |
| Rollback | Manifest SHA/digest/model/migration/backup ID, lệnh quay image và quy trình restore | Diễn tập; migration không tương thích thì giữ maintenance và xử lý DB có chủ đích, không tự downgrade |

Lộ trình triển khai: chuẩn bị bộ production → xác minh CI đúng SHA → build/publish
release → diễn tập deploy/backup/restore bằng tay → workflow manual gọi cùng script.
Với quy mô demo một VPS, không bắt buộc dựng staging riêng; dùng project/DB thử riêng
cho diễn tập để giữ dữ liệu ứng dụng. Chỉ cân nhắc tự deploy sau merge khi quy trình
manual đã ổn định và được cho phép. Chưa tự tạo workflow, publish image hay cấu hình
GitHub Environment. Nếu dùng approval protection, kiểm hỗ trợ theo gói GitHub và độ
hiển thị repo; Cloudflare Free không quyết định tính năng đó.

Cloudflare bootstrap DNS/Origin CA làm riêng; deploy thường ngày không cần token sửa
zone hoặc private key Origin CA trên runner. Không mở SSH toàn Internet để tiện dùng
GitHub-hosted runner. Hướng dẫn workflow manual:
[GitHub Docs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

## Lịch sử kế hoạch và kết quả 2026-09-29–2026-10-07

> Cập nhật cấu hình 2026-10-01 trên nhánh `AGRI-75-ci-testing-setup`. Các số coverage bên dưới là kết quả cục bộ ngày 2026-09-29; chưa có kết quả GitHub Actions được xác nhận.

Gate backend cập nhật ngày 07/10/2026 lên 50%; kết quả backend trong bảng được đo lại cùng ngày. Các kết quả frontend/Python và Docker cũ giữ để tra cứu lịch sử. Xem [coverage report](../reports/AGRI-75/ci_branch_coverage.md).

### Mục tiêu lịch sử

CI build và kiểm tra Next.js, ASP.NET Core và Python; chạy unit test, integration test và hướng tới **branch coverage ít nhất 80% cho từng phần** backend, frontend, Python. Do tỷ lệ hiện có thấp hơn, gate tạm thời giữ mức sàn theo artifact đo: backend 50%, frontend 25%, Python 40%. Docker Compose kiểm tra khởi động và health. Chưa cấu hình CD staging vì chưa dùng đến; suy luận thật vẫn cần dịch vụ AI và checkpoint đã được kiểm chứng.

### Đã triển khai tại thời điểm kế hoạch cũ

| Phần | Cấu hình hiện tại | Kết quả cục bộ |
|---|---|---|
| CI | [Workflow](../../.github/workflows/ci.yml) chạy trên PR, push `main` và thủ công. Job `secret-scan` dùng Gitleaks; các job `compose-smoke`, `python-tests`, `backend-tests`, `frontend` độc lập; `ci-gate` tổng hợp. | Chưa kiểm chứng trên GitHub Actions. |
| Docker | [Compose gốc](../../docker-compose.yml) dựng PostgreSQL, API, Next.js; [Compose CI](../../docker-compose.ci.yml) thêm AI health mock. | Bốn service trong Compose CI healthy ở lần đo trước; mock chỉ kiểm tra health. |
| Backend | Unit và integration dùng PostgreSQL Testcontainers; xuất TRX/Cobertura, gộp bằng ReportGenerator; sàn 50%, mục tiêu 80%. | Ngày 07/10: unit 33/33, integration 13/13; branch gộp 213/364 = 58,52%. |
| Frontend | Node 24, pnpm 10.34.5; lint, Vitest coverage, Next.js build; sàn 25%, mục tiêu 80%. | 31/31 test; branch 255/954 = 26,72%. |
| Python | Python 3.12, dependency CPU; chạy suite AGRI-21 và coverage.py; sàn 40%, mục tiêu 80%. | 43/43 test trên Linux ở lần đo trước; branch 458/1024 = 44,73%. |

PostgreSQL dùng trực tiếp image `postgres:16-alpine`; schema do EF Core migration quản lý. Khi chỉ cần DB cục bộ, chạy `docker compose up -d postgres` từ root. Health check được ghi trực tiếp tại mỗi file, không thêm lớp template.

`/api/health` kiểm tra DB để Compose khởi động web/API độc lập với AI;
`/api/health/deps` giám sát AI. Timeout dự đoán mặc định 15 giây, chưa retry POST.
Compose smoke tắt AI mock để kiểm tra API/web còn hoạt động và kiểm tra quyền
ghi uploads của backend. HTTP contract stub nằm trong integration suite, không
được xem là kiểm chứng model thật. Đã bỏ cấu hình Dependabot ngày 2026-10-02
theo yêu cầu giữ phiên bản dependency hiện tại;
chưa thêm vulnerability/image scan gate hay coverage ratchet ở giai đoạn setup.

Chi tiết ca kiểm thử: [báo cáo unit/integration](../reports/AGRI-75/unit_integration_test_report.md). Cấu hình và artifact: [báo cáo coverage](../reports/AGRI-75/ci_branch_coverage.md).

#### Kiểm chứng sau chỉnh sửa ngày 2026-10-01

- Sau khi đưa backend về .NET 9, `dotnet test backend/AgriVision.sln --verbosity quiet` trên máy cục bộ: unit **18/18 pass**, integration với PostgreSQL Testcontainers **4/4 pass**. Chưa build lại Docker image hoặc đo lại branch coverage; các tỷ lệ trong bảng vẫn là của ngày 2026-09-29.
- Trước khi bỏ cấu hình staging, `docker compose config --quiet` pass cho Compose gốc, gốc + CI và staging. Compose smoke trên project thử nghiệm riêng: PostgreSQL, AI health mock, backend, frontend đều healthy; API và proxy trả `Healthy`. Container và volume thử nghiệm đã được dọn. Đây là bằng chứng của lần kiểm tra trước, chưa phải kiểm tra lại sau khi bỏ staging.
- Gitleaks v8.24.2 quét bản xuất 326 file nguồn hiện tại: không phát hiện secret. Đây là quét **file hiện tại**, không phải quét lịch sử Git; credential đã từng có trong Git vẫn cần chủ tài khoản xác minh và thu hồi/đổi nếu còn hiệu lực.
- actionlint 1.7.12 kiểm tra workflow: pass. GitHub Actions và VPS staging vẫn chưa được chạy.

Sau khi tách health và bổ sung kiểm thử HTTP contract (2026-10-01):

- Unit **18/18 pass**, integration **9/9 pass** trên .NET 9. HTTP stub kiểm tra
  multipart/JSON, timeout và 5xx; API dự đoán trả 503 khi AI không truy cập được.
- Compose gốc và gốc + CI: `config --quiet` pass. Build và smoke trên project
  riêng `agri-setup-6610f795`: bốn service healthy; backend chạy UID 1654,
  uploads có quyền ghi. Tắt AI mock: `/api/health/deps` trả 503, API health,
  proxy và frontend vẫn hoạt động. Đã dọn container/volume thử nghiệm.
- actionlint **1.7.7** trong container: pass. Chưa chạy workflow mới trên GitHub
  và chưa đo lại coverage.
- Gitleaks **v8.24.2**, `git --log-opts=--all --redact`: **65 commit, 31 finding**,
  exit 1. Finding gồm cấu hình/tài liệu cũ và file build/cache từng được commit;
  chưa phân loại hết false positive hay xác minh credential còn hiệu lực.
  Gate mới sẽ fail cho đến khi xử lý finding. Báo cáo đã redact tại
  `.cache/compose-setup/gitleaks-history.json` (ngoài Git); log smoke tại
  `.cache/compose-setup/`. Không rewrite lịch sử hoặc thêm ignore để ép pass.

**Trạng thái:** các test từ lần đo trước đạt interim floors; chưa có workflow GitHub Actions run được xác nhận. Backend dùng coverage gộp hai suite, không lấy trung bình hai tỷ lệ. Đã bỏ cấu hình CD staging chưa sử dụng để giữ cấu hình tối thiểu. Required check chưa được xác nhận trên GitHub.

### Việc tiếp theo cho CI trong kế hoạch cũ

1. Thêm test theo các nhánh nghiệp vụ còn thiếu: auth, validation/upload, lịch sử, lỗi DB/AI và UI/API contract. Nâng các sàn backend 50 → 65 → 80%, frontend 25 → 40 → 60 → 80%, Python 40 → 55 → 70 → 80%. Test cần xác nhận hành vi, không chỉ tăng tỷ lệ coverage.
2. Chạy workflow trên PR, kiểm tra từng job và artifact TRX/Cobertura. Sau khi pipeline xanh, cấu hình `ci-gate` làm required check theo quy tắc nhánh của nhóm.
3. Khi checkpoint, mapping nhãn và schema inference được chốt, thêm contract/E2E với AI thật: cùng ảnh phải cho kết quả nhất quán từ API tới UI, kể cả nhánh AI lỗi.

### Kế hoạch CD cũ và đính chính

Kế hoạch cũ chưa cấu hình CD staging; đề xuất bổ sung khi có nhu cầu triển khai.
Nhận định cũ backend tự migrate lúc startup đã được thay thế: HTTP startup hiện chỉ
kiểm schema, migration chạy CLI riêng `--migrate`. Phương án hiện hành là production
demo một VPS và deploy manual theo đánh giá AGRI-140 ở đầu tài liệu; staging riêng
không còn là điều kiện mặc định. Rollback image vẫn không tự rollback schema DB.

CI đạt mục tiêu khi ba coverage gate đều đạt 80%, mọi job pass trên GitHub Actions và required check được áp dụng. CD cần bằng chứng staging với AI thật và quy trình phát hành/rollback đã kiểm chứng.

</details>
