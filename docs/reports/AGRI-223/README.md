# AGRI-223 — Danh mục thuốc, tên bệnh và ảnh trong kết quả chẩn đoán

- **Phạm vi:** Gộp AGRI-218, AGRI-219 và AGRI-220. Catalog có 79 mục đã duyệt gồm 10 bệnh, 26 thuốc, 33 công dụng và 10 tài liệu. Chuẩn hóa tên tiếng Việt của chín bệnh cà chua, thêm ảnh thu nhỏ và thu phóng ảnh thuốc.
- **Ảnh:** Năm ảnh bao bì đã được xác minh trong R2 private. API phục vụ ảnh cho 23/26 mục thuốc. Mục Penncozeb gộp hai dạng và hiển thị gói 75WG. Gói 80WP nhãn Việt Nam có khóa R2 riêng.
- **Còn thiếu:** Perolis 170SC, Regalia 12SL và Triforce 500WG cần ảnh đúng bao bì.
- **Nguồn:** [Danh mục đã duyệt](../../../database/content/tomato_catalog_content.json) · [Nguồn ảnh](../../../backend/src/AgriVision.Infrastructure/Assets/MedicinePackagingReferences.v2.json) · [Hướng dẫn Docker/R2](../../docker_database_guide.md#5-chạy-lại-db-chính-khi-đã-đổi-catalog-và-migration) · [Nhật ký](../../task-logs/AGRI-223/AGRI-223-catalog-and-medicine-images.md).
