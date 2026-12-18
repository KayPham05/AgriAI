# AGRI-229 · Dọn tag ứng dụng cũ sau deploy

[Jira AGRI-229](https://phamtan.atlassian.net/jira/browse/AGRI-229) · Đã triển khai trong mã nguồn local, chưa cài lên VM. Xem [báo cáo](../reports/AGRI-229/README.md).

Production đã được người vận hành chủ động tắt. Chỉ chuyển sang Production khi Staging ổn định và được duyệt. Trên Staging cần đối chiếu lần đổi SHA thành công với lượt cron tiếp theo cùng SHA, không có cảnh báo chưa xử lý và không mất image cần giữ.

## 1. Điểm gọi trong [.github/scripts/staging.py](../../.github/scripts/staging.py)

`run_locked()` chọn HOST/STATE và giữ flock đến hết cleanup. Sau khi kích hoạt thành công, `prepare()` trả về SHA trước triển khai để gọi `cleanup_images(sha, previous_sha)`. Giữ nguyên backup, health, guard migration và rollback. Không thêm cron, flag, dependency, trạng thái mới hay workflow.

| Luồng | Khi nào gọi đúng một lần |
|---|---|
| tomari-staging-vm · update | Ngay sau `prepare()` trong nhánh image_published(target). Đã có chặn pause và SHA trùng. Vẫn cấm update trên Production. |
| tomari-prod-vm · promote | Ghi nhận paused trước `prepare()`. Chỉ gọi trên Production sau `prepare()` thành công nếu ban đầu không pause. Trùng SHA đã bị `prepare()` từ chối. Giữ hành vi promote thủ công có thể giải pause cũ, chỉ bỏ cleanup trong ca này. |
| tomari-prod-vm · deploy-tag | Sau toàn bộ try/except phát hành, chỉ khi not already_active. Lúc đó health, active/previous, ghi `release-tag.json` và `paused.unlink()` đều đã thành công. Không đặt trong finally, không gọi thêm từ `prepare()`. |

Lock bận, sai host, thiếu manifest/image, SHA không đổi, chỉ ghi marker, lỗi trước khi hoàn tất, rollback và repair đều không dọn. Không đổi lỗi hoặc kết quả hiện tại của từng nhánh. `--no-rollback` vẫn theo điều kiện trên, thiếu image dự phòng thì không xóa.

## 2. Chọn tag trước khi xóa

1. Đọc `active.json` và `previous.json` từ STATE. Kết quả `version()` phải khớp lần lượt với SHA đích và SHA trước triển khai, kể cả khi cả hai file hợp lệ. Nếu có bản local, đối chiếu `local-images.json` như `check_images()` nhưng không pull hay tạo baseline.
2. Dùng `docker image ls --no-trunc` lập bảng ref → ID đầy đủ cho các ref cần giữ và tag thuộc phạm vi bước 4. Bỏ qua `<none>`. Chạy một lần `docker image inspect` cho cả sáu ref. Nếu thiếu, lỗi hoặc ID của bất kỳ ref nào khác với danh sách thì bỏ toàn bộ lượt dọn. Sau khi khớp mới gom ID để bảo vệ cả alias.
3. `docker ps -aq --no-trunc` rồi `docker container inspect --format '{{.Image}}'` cho cả danh sách ID container. Dùng ID thật từ inspect, tránh cột IMAGE của ps vì tag có thể đã đổi. Thêm mọi ID image vào tập giữ, kể cả container đã dừng và ngoài Compose. Sau deploy có app đang chạy, danh sách container rỗng là bất thường. Thiếu dòng, ID sai dạng, dữ liệu mâu thuẫn hay lỗi lệnh thì bỏ toàn bộ lượt dọn.
4. Chỉ chọn ref có repository khớp chính xác REGISTRY/app với app thuộc APPS (frontend, backend, ai-service), tag khớp toàn bộ `[0-9a-f]{40}` như release(), ID ngoài tập giữ. REGISTRY là asia-southeast1-docker.pkg.dev/tomari-staging/tomari. Bỏ qua latest, dangling, repo gần giống và tag khác.
5. Danh sách rỗng thì bỏ qua. Còn lại gọi đúng một `output("docker", "image", "rm", *sorted(tags), timeout=300)` theo tag local, không force, không xóa theo ID. [Docker có thể chỉ gỡ tag](https://docs.docker.com/reference/cli/docker/image/rm/) khi nhiều tag cùng trỏ một ID. Không đặt chỉ tiêu GiB thu hồi. Không prune, không sửa Artifact Registry, PostgreSQL, Cloudflared, volume hay backup.
6. Bắt Terminated trước và raise lại vì kế thừa RuntimeError. Lỗi đọc, parse, liệt kê, inspect, timeout hoặc rm chỉ log `cleanup incomplete` kèm host và lý do ngắn. Không nuốt KeyboardInterrupt. Không thay history, marker, paused, kết quả deploy hoặc chạy lại khi cùng SHA. rm có thể xóa một phần, kiểm tra lại inventory thực tế.

Giới hạn vận hành. flock chỉ tuần tự hóa các lệnh cùng dùng lock. Tránh đổi tag hay tạo container thủ công trong lúc deploy. Container dừng có thể giữ image lâu, cần kiểm tra khi có cảnh báo đĩa. Không tự xóa container.

## 3. Kiểm thử trước khi cài

Mở rộng StagingTests.command và self.calls trong [test_staging.py](../../.github/scripts/test_staging.py). Viết ca thất bại trước, dùng thư mục tạm, ID giả đủ độ dài và mock output, không dùng Docker thật.

- Ba đường thành công qua run_locked. Tại rm kiểm tra đúng STATE, active/previous mới, health đã qua, không pause, marker mới riêng deploy-tag và lock còn giữ. Dùng file handle truyền cho mock fcntl.flock để kiểm tra còn mở lúc rm và đã đóng khi thoát.
- Một danh sách trộn hai SHA cần giữ, alias cùng ID, container chạy/dừng, tag cũ hợp lệ, sai registry/app, tag ngắn/dài, latest và dangling. So chính xác argv, số lần gọi và timeout. Danh sách trống không gọi rm.
- Bổ sung assert không vào cleanup ở các test bỏ qua/lỗi mục 1, gồm lỗi lưu marker, lỗi unlink, promote từ pause và cron lần hai.
- Thiếu/hỏng từng file trạng thái sau deploy, thiếu một ref, baseline local sai, lỗi ls/ps/inspect đều không rm. Lỗi rm và timeout chỉ cảnh báo, không rollback, không báo lỗi release. SIGTERM khi dọn phải thoát, giữ nguyên kết quả đã lưu và nhả lock.

Chạy trên Linux/WSL (fcntl) từ root, trước hết `python3 -m unittest discover -s .github/scripts -p 'test_staging.py'` rồi lặp với `'test_*.py'`. Chỉ ghi CI python-tests đạt khi có run và SHA tương ứng.

## 4. Nghiệm thu lần lượt

- Cập nhật [ci_cd_plan.md](ci_cd_plan.md) về thứ tự và nhánh bỏ qua, [vps_deployment.md](../vps_deployment.md) về cảnh báo đĩa. Nếu còn dưới 6 GiB trên phân vùng Docker hoặc STATE trước pull, cleanup sau deploy không cứu được lượt đó. Kiểm tra `df -h /var/lib/docker`, `docker system df`, inventory và log trước khi xử lý thủ công có phê duyệt.
- Staging trước. Cài controller từ revision đã kiểm thử theo runbook, sao lưu bản cũ và so checksum `~/scripts/staging.py` trên VM với file đã duyệt trước khi cron nhận SHA mới. Ghi lại docker image ls --no-trunc, danh sách container và df -h trước/sau một update SHA mới đã publish. Khi hai SHA khác nhau phải còn đủ 6 ref, kiểm tra cả ID container và alias. GET /api/health và /api/health/deps qua https://staging.tomari.id.vn đều 200.
- Chỉ sau Staging đạt và phê duyệt vận hành mới cài cùng controller lên Production. Dùng đợt phát hành thật đổi SHA qua promote hoặc deploy-tag, không tạo release thử. Lặp kiểm tra trên https://tomari.id.vn, xác minh previous trỏ bản cũ và image còn đủ, giữ guard migration. deploy-tag có marker mới, promote không tự ghi marker. Không pause mới, lock nhả. Xem cron tiếp theo khi SHA không đổi, kể cả chỉ ghi marker, không dọn lại. Dùng log ngắn cho mỗi lần vào cleanup (host, số tag chọn nếu biết), đối chiếu với mốc cron và inventory.
- Nếu không có tag cũ, đối chiếu danh sách rỗng với log và ghi giới hạn bằng chứng, không tạo rác để thử. Dừng mở rộng nếu mất ref bảo vệ, health lỗi, trạng thái bất thường hoặc cảnh báo chưa giải thích được. Khôi phục controller cũ theo runbook nếu cần, không tự rollback ứng dụng vì lỗi cleanup.
- Ghi riêng mỗi VM trong [báo cáo](../reports/AGRI-229/README.md) và nối [nhật ký](../task-logs/AGRI-229/AGRI-229-image-cleanup.md). Ghi giờ, controller, SHA trước/sau, ref và ID giữ/xóa, đĩa trước/sau, hai HTTP status, marker, pause, lock và cron. Không có tag đủ điều kiện thì ghi “chưa kiểm chứng xóa thực tế” cho VM đó. Không suy ra số byte thu hồi từ số tag.
