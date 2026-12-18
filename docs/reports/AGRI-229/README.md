# AGRI-229 · Dọn Docker image trên VM

[PR #152](https://github.com/KayPham05/AgriAI/pull/152) · Đã triển khai [controller](../../../.github/scripts/staging.py) và [test](../../../.github/scripts/test_staging.py) theo [kế hoạch](../../plans/AGRI-229-docker-image-cleanup-plan.md). Chờ review và nghiệm thu Staging.

| Phạm vi | Trạng thái |
|---|---|
| Python 3.12 local | 85/85 test controller, nằm trong 145/145 test Python của `.github/scripts` |
| Hai P2 bảo vệ rollback | 3 test mới, 5 tình huống đã tái hiện trước khi sửa và đạt sau khi sửa. Sai SHA, inspect lỗi hoặc ID lệch đều bỏ toàn bộ lượt dọn |
| Docker Desktop local | 6/6 tag mẫu có ID khớp theo thứ tự giữa ls và inspect theo lô. Chỉ đọc, lệnh xóa dùng mock |
| CI `python-tests` của [PR #151 đã đóng](https://github.com/KayPham05/AgriAI/pull/151) | [Run 50294527597](https://github.com/KayPham05/AgriAI/actions/runs/50294527597/job/155132771269) đạt trên SHA `4e89dfc660ede4370c5505b83d58dd1af46dd2f0`. Chưa xác minh CI của nhánh thay thế |
| tomari-staging-vm | Chưa cài và nghiệm thu |
| tomari-prod-vm | Người vận hành chủ động tắt VM. Chờ Staging ổn định, duyệt vận hành và đợt phát hành đổi SHA |

[Nhật ký](../../task-logs/AGRI-229/AGRI-229-image-cleanup.md)
