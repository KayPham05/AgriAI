# Nội dung thuốc BVTV và kiến thức cho 9 bệnh cà chua

`tomato_catalog_content.json` là bản nháp có nguồn (66 mục: 10 bệnh, 23 thuốc, 23 công dụng thuốc, 10 tài liệu). Mọi mục đang ở `review.status: "draft"`. Lệnh import chỉ ghi mục đã được **người thật** duyệt đúng phiên bản nội dung.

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

Một mục chỉ được ghi khi đủ ba điều kiện: `status` là `approved`, `reviewer` có giá trị và không phải `Claude`, và `contentHash` khớp nội dung hiện tại.

## Quy tắc mã băm

- Là SHA-256 của JSON chuẩn hóa của mục: sắp khóa, Unicode NFC, cắt khoảng trắng đầu và cuối, **bỏ trường `review`**.
- Mục thuốc không tính `uses`. Mỗi công dụng (`uses[]`) có `review` riêng, và hash của công dụng tính thêm `productName` và `activeIngredient` của thuốc cha.
- Công dụng chỉ được ghi khi **cả công dụng và thuốc cha** đều đã duyệt. Thuốc chỉ công khai khi mọi công dụng của nó trong DB đã duyệt và khớp nội dung.

## Điều người duyệt cần kiểm tra thêm

- **Regalia 12SL:** người phụ trách đã ghi nhận xác minh ở trang 252, STT 769 Phụ lục I Thông tư 75/2025/TT-BNNMT. Hãy đối chiếu lại với bao bì hoặc app Cục BVTV trước khi ký.
- **Số đăng ký:** danh mục không có cột số đăng ký, nên cần đối chiếu số đăng ký trên nhãn sản phẩm. Không điền liều lượng hay thời gian cách ly ngoài nhãn.
- **Dòng bệnh dùng chung** `Dom_vi_khuan` và `Khoe_manh` chỉ ghi `conditionType`; nội dung riêng cho cà chua nằm trong tài liệu kiến thức.
- **Điều kiện gợi ý thuốc:** backend chỉ gợi ý thuốc khi bệnh có `ConditionType = Disease`. File đặt `conditionType` cho 8 bệnh cà chua riêng (`Disease`) và hai dòng dùng chung (`Dom_vi_khuan` là `Disease`, `Khoe_manh` là `Healthy`). Khi import, giá trị này chỉ ghi nếu mục tương ứng đã duyệt; dry-run in cảnh báo `Warnings` nếu một bệnh có thuốc mà chưa là `Disease`.

## Chạy thật

Chỉ chạy sau khi đã đọc kết quả dry-run. Postgres phải healthy và đã chạy `--migrate`:

```powershell
docker compose run --rm --no-deps -v ./database/content:/app/content:ro backend --import-catalog-content /app/content/tomato_catalog_content.json
```

Chạy lại lần hai phải báo `0 changes`. Mã thoát: `0` thành công, `1` lỗi (có thông báo, DB không đổi), `2` sai cú pháp.
