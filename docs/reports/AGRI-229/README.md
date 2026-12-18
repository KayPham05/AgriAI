# AGRI-229 · Dọn Docker image trên VM

[PR #152](https://github.com/KayPham05/AgriAI/pull/152) · Đã triển khai [controller](../../../.github/scripts/staging.py) và [test](../../../.github/scripts/test_staging.py) theo [kế hoạch](../../plans/AGRI-229-docker-image-cleanup-plan.md). Chờ review và nghiệm thu Staging.

| Phạm vi | Trạng thái |
|---|---|
| Python 3.12 local | 85/85 test controller, nằm trong 145/145 test Python của `.github/scripts` |
| Hai P2 bảo vệ rollback | 3 test mới, 5 tình huống đã tái hiện trước khi sửa và đạt sau khi sửa. Sai SHA, inspect lỗi hoặc ID lệch đều bỏ toàn bộ lượt dọn |
| Docker Desktop local | 6/6 tag mẫu có ID khớp theo thứ tự giữa ls và inspect theo lô. Chỉ đọc, lệnh xóa dùng mock |
| CI `python-tests` · PR #152 | [Run 50302015822](https://github.com/KayPham05/AgriAI/actions/runs/50302015822/job/155158443759) trên SHA `8cf2b018feaa9f1604a34b4ba8e9171e9cf04572` đang chạy lúc 20:11 ngày 18/12/2026 (+07:00) |
| CI `python-tests` · lần trước | Job đạt trên SHA `ef2b0fe2bb6a7529dbbde7a4a55885d298ea4b29`. Toàn bộ [run 50301547478](https://github.com/KayPham05/AgriAI/actions/runs/50301547478/job/155156540815) bị hủy |
| tomari-staging-vm | Chưa cài và nghiệm thu |
| tomari-prod-vm | Người vận hành chủ động tắt VM. Chờ Staging ổn định, duyệt vận hành và đợt phát hành đổi SHA |

[Nhật ký](../../task-logs/AGRI-229/AGRI-229-image-cleanup.md)
