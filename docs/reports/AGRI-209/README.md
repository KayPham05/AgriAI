# AGRI-209 — Admin đăng nhập từ trang tra cứu công khai không vào `/admin`

- **Owner:** kats205 | **Branch:** `AGRI-209-admin-public-login` | **Pull request:** pending
- **Jira:** [AGRI-209](https://phamtan.atlassian.net/browse/AGRI-209) (Bug, Minor/Medium) | **Task log:** [AGRI-209-admin-public-login.md](../../task-logs/AGRI-209/AGRI-209-admin-public-login.md)
- **Status:** Ready for PR. Chưa tái hiện trên trình duyệt thật hay Docker.
- **Next / Blocker:** Reviewer duyệt PR; cập nhật cột Testcase IDs của Bug List (`WEB-AUTH-01`, `WEB-AUTH-02`).

| Mục | Nội dung |
|---|---|
| Nguyên nhân | Trang công khai bỏ qua khởi động riêng tư (cờ `publicPage`, [AppProvider.tsx](../../../frontend/src/providers/AppProvider.tsx) dòng 168), còn lối vào admin chỉ chạy ở `/`, nên phiên admin đang chờ không bao giờ tới bước chuyển `/admin`. |
| Sửa | `handleAuthSuccess` gọi `router.replace('/')` khi vai trò là `Admin` và đang ở trang công khai, dùng lại lời chào admin và thông báo 4 giây rồi chuyển `/admin`. Người dùng thường giữ trang công khai. Bản sửa lấy từ PR #65 (chỉ `AppProvider` và test), tách khỏi phần secret scan và tài liệu AGRI-57. |
| Test hồi quy | `WEB-AUTH-01` (7 đường dẫn công khai: `/plants`, `/plants/coffee`, `/diseases`, `/medicines`, `/knowledge`, `/about`, `/diagnose`) đỏ trước sửa, xanh sau; `WEB-AUTH-02` giữ người dùng thường ở `/plants`. Nguồn: [App.authTiming.test.tsx](../../../frontend/tests/integration/app/App.authTiming.test.tsx). |
| Trước sửa | `vitest run tests/integration/app/App.authTiming.test.tsx`: 7 failed, 5 passed (commit test đỏ `87ba8f3`). |
| Sau sửa | Cùng tệp cùng `App.routing.test.tsx`: 25/25 passed, `--maxWorkers=3`; `pnpm typecheck` exit 0; `biome check` hai tệp sạch. |
| Giới hạn | Vitest dùng jsdom, mock xác thực và router; chưa kiểm điều hướng thật, backend hay Docker. |
