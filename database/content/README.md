# Nội dung thuốc BVTV và kiến thức cho cà chua (9 bệnh và lá khỏe mạnh)

`tomato_catalog_content.json` là nội dung có nguồn (66 mục: 10 bệnh, 23 thuốc, 23 công dụng thuốc, 10 tài liệu). Trạng thái duyệt và mã băm hiện hành của từng mục nằm trong [review_hashes_2026-12-07.md](review_hashes_2026-12-07.md). Lệnh import chỉ ghi mục đã được **người thật** duyệt đúng phiên bản nội dung.

## Cách duyệt một mục

1. Chạy dry-run để lấy mã băm của từng mục. Dry-run không ghi gì vào DB:

   ```powershell
   docker compose run --rm --no-deps -v ./database/content:/app/content:ro backend --import-catalog-content /app/content/tomato_catalog_content.json --dry-run
   ```

   Mỗi dòng `Entries` có dạng `PENDING (draft) medicine [Tên / hoạt chất] hash=<64 ký tự>`.
2. Đọc nội dung mục đó, đối chiếu nguồn (`sourceUrl`, nhãn sản phẩm, Danh mục thuốc BVTV hiện hành).
3. Sửa `review` của mục:

   ```json
   "review": { "status": "approved", "reviewer": "Tên người duyệt", "reviewedAt": "2026-12-07", "contentHash": "<hash từ dry-run>" }
   ```

4. Chạy lại dry-run. Mục hợp lệ hiện `APPROVED`. Sửa nội dung sau khi duyệt thì hash lệch và mục quay lại `PENDING (contentHash does not match ...)`.

Một mục chỉ được ghi khi đủ bốn điều kiện: `status` là `approved`, `reviewer` có giá trị và không phải `Claude`, `reviewedAt` là ngày hợp lệ dạng `yyyy-MM-dd`, và `contentHash` khớp nội dung hiện tại. Thiếu điều kiện nào thì mục hiện `PENDING` kèm lý do. Lỗi của lệnh import (file không đọc được, nội dung sai, import bị từ chối) in ra stderr với dòng `ERROR:` và thoát mã 1.

## Quy tắc mã băm

- Là SHA-256 của JSON chuẩn hóa của mục: sắp khóa, Unicode NFC, cắt khoảng trắng đầu và cuối, **bỏ trường `review`**.
- Mục thuốc không tính `uses`. Mỗi công dụng (`uses[]`) có `review` riêng, và hash của công dụng tính thêm `productName` và `activeIngredient` của thuốc cha.
- Công dụng chỉ được ghi khi **cả công dụng và thuốc cha** đều đã duyệt. Thuốc chỉ công khai khi mọi công dụng của nó trong DB đã duyệt và khớp nội dung.

## Điều người duyệt cần kiểm tra thêm

- **Regalia 12SL:** người phụ trách đã ghi nhận xác minh ở trang 252, STT 769 Phụ lục I Thông tư 75/2025/TT-BNNMT. Hãy đối chiếu lại với bao bì hoặc app Cục BVTV trước khi ký.
- **Số đăng ký:** danh mục không có cột số đăng ký, nên cần đối chiếu số đăng ký trên nhãn sản phẩm. Không điền liều lượng hay thời gian cách ly ngoài nhãn.
- **`Dom_vi_khuan` và `Khoe_manh`:** sau migration `TomatoOnlyCatalog` hai dòng bệnh này chỉ còn cà chua dùng, nên file có đủ mô tả, triệu chứng, xử lý, phòng ngừa như 8 bệnh khác. Lệnh import vẫn từ chối ghi nội dung nếu DB đích còn cây khác dùng chung dòng bệnh đó (ví dụ DB chưa chạy migration hoặc có cây tự thêm), để không ghi đè nội dung của cây đó.
- **Điều kiện gợi ý thuốc:** backend chỉ gợi ý thuốc khi bệnh có `ConditionType = Disease`. File đặt `conditionType` là `Disease` cho 9 bệnh (gồm `Dom_vi_khuan`) và `Healthy` cho `Khoe_manh`. Khi import, giá trị này chỉ ghi nếu mục tương ứng đã duyệt; dry-run in cảnh báo `Warnings` nếu một bệnh có thuốc mà chưa là `Disease`.

## Chạy thật

Chỉ chạy sau khi đã đọc kết quả dry-run. Postgres phải healthy và đã chạy `--migrate`:

```powershell
docker compose run --rm --no-deps -v ./database/content:/app/content:ro backend --import-catalog-content /app/content/tomato_catalog_content.json
```

Chạy lại lần hai phải báo `0 changes`. Mã thoát: `0` thành công, `1` lỗi (có thông báo, DB không đổi), `2` sai cú pháp.

Quy trình đầy đủ cho DB chính (backup, `--migrate`, dry-run, nạp, kiểm tra UI, hoàn tác): [docker_database_guide.md mục 5](../../docs/docker_database_guide.md#5-chạy-lại-db-chính-khi-đã-đổi-catalog-và-migration).
