# Góp ý UI/UX khi catalog chỉ còn cà chua (`TomatoOnlyCatalog`)

- Ngày 2026-12-07. Dựa trên lượt quét stack chính trong [ui_report.md](ui_report.md). Chỉ là đề xuất: **chưa sửa code UI**, chờ duyệt.
- Số hiệu trong ngoặc (#1, N1…) trỏ tới lỗi trong [ui_report.md](ui_report.md).

## Nên làm ngay

| # | Đề xuất | Lý do (thấy khi quét) | Phạm vi |
|---|---|---|---|
| P1 | **Tên tiếng Việt có dấu, bỏ khóa thô.** Sửa `diseases.vietnamese_name` (9 bệnh) bằng migration/dữ liệu; mọi chỗ hiển thị cặp cây–bệnh dùng tên tiếng Việt ("Cà chua · Mốc sương"), kể cả alt ảnh, "Tra cứu liên quan", "Hướng dẫn theo đối tượng" | Người dùng thấy "Chay la som", "Ca_chua / Dom_vi_khuan" ở danh sách, kết quả, Top-3, admin (#1, #3) | DB + `knowledgeApi.ts`, `PublicCatalog.tsx`, `PublicCatalogCard.tsx` |
| P2 | **Nêu rõ phạm vi "Chẩn đoán bệnh lá cà chua" ở mọi điểm vào**: title/meta site, hero trang chủ, ô tải ảnh ("Chỉ nhận ảnh lá cà chua"), tiêu đề kết quả ("Lá cà chua · Mốc sương"); thay dải ảnh 16 cây và ảnh ruộng lúa bằng ảnh cà chua; sửa trang About (GSMOCNN v8, 10 lớp cà chua) | Trang chủ, About, History khách vẫn quảng bá 16 loại cây; About ghi ConvNeXt-Tiny (#2, #9, #10, N15) | `layout.tsx`, `HomeBannerSlideshow.tsx`, `IntroPage.tsx`, `AboutAiPage.tsx`, `DiagnosePage.tsx` |
| P3 | **Tinh giản bộ lọc và điều hướng theo cây**: bỏ "Lọc theo cây" ở `/medicines`, `/knowledge` (chỉ có 1 lựa chọn), giữ "Lọc theo bệnh"; bỏ dòng tên cây trên thẻ bệnh; bỏ nút "Xem cây khác"; `/plants` thành "Cẩm nang cà chua" (hoặc chuyển thẳng tới trang cà chua) và đổi nhãn menu "Cây trồng" | Dropdown thừa, nút dẫn về danh sách chỉ có 1 cây (N7) | `PublicCatalog.tsx`, `PlantDetailPage.tsx`, menu |
| P4 | **Đổi nhãn "Trích xuất" → "Tài liệu kỹ thuật"** (hoặc "Cẩm nang VietGAP") ở menu, H1, title, footer, "… liên quan" | "Trích xuất" khó hiểu và trùng với "Trích xuất đặc trưng" ở bước phân tích (N2) | `catalogLabels`, menu, footer |
| P5 | **Trang thuốc hiện "Công dụng / Đối tượng đăng ký"** ngay dưới hoạt chất; với 3 thuốc trừ bọ phấn (TYLCV) đặt cảnh báo "Không chữa được cây đã nhiễm virus" thành hộp nổi bật | `targetUse` không hiện ở 23/23 trang chi tiết (N1) | `PublicCatalog.tsx` (CatalogContent thuốc) |
| P6 | **Copy từ chối và giới hạn tốc độ bằng tiếng Việt, cụ thể**: 422 giữ "Chỉ hỗ trợ lá cà chua" và thêm nút "Dùng ảnh mẫu lá cà chua"; 429 hiện "Bạn đã phân tích 10 ảnh trong 1 phút. Vui lòng chờ khoảng 1 phút" (đếm ngược, khóa nút), không dùng tiêu đề "Gián đoạn kết nối" | 429 hiện câu tiếng Anh dưới tiêu đề lỗi kết nối (N3) | `AnalysisIssueNotice.tsx`, `predictionApi.ts` |
| P7 | **Admin Tổng quan dùng số liệu thật** hoặc ẩn khối minh họa | 12 người dùng giả vs 48 thật, ảnh quả bưởi (#6) | `AdminOverview.tsx` |

## Có thể làm sau

| # | Đề xuất | Ghi chú |
|---|---|---|
| L1 | **Nhóm bệnh theo tác nhân** trên `/diseases`: Nấm và nấm noãn (Cháy lá sớm, Đốm lá Septoria, Đốm mục tiêu, Mốc lá, Mốc sương *Phytophthora*), Vi khuẩn (Đốm vi khuẩn), Virus (Khảm lá ToMV, Xoăn vàng lá TYLCV), Nhện hại (Nhện đỏ), và thẻ riêng "Lá khỏe mạnh" | Cần thêm trường tác nhân vào nội dung (người duyệt ký) hoặc bảng ánh xạ theo `className` ở frontend |
| L2 | **Tra cứu theo triệu chứng**: chip "đốm vòng đồng tâm", "đốm nhỏ viền vàng", "mốc mặt dưới lá", "lá khảm loang", "lá xoăn vàng", "chấm li ti + tơ nhện" dẫn tới bệnh tương ứng | Hữu ích khi không có ảnh |
| L3 | **Trang bệnh làm "hub" Bệnh ↔ Thuốc ↔ Tài liệu**: tab hoặc khối "Thuốc đã duyệt (n)" và "Tài liệu kỹ thuật" ngay trong trang bệnh; trang thuốc link ngược "Dùng cho: Mốc sương"; kết quả chẩn đoán link tới trang bệnh | Dữ liệu cặp đã có; với bệnh 0 thuốc (Septoria, Đốm mục tiêu, Mốc lá, Khảm lá) ghi rõ "Chưa có thuốc được duyệt — xem biện pháp canh tác" |
| L4 | **Lịch sử**: lazy-load ảnh + phân trang; gắn nhãn "Cây ngoài phạm vi hiện tại" cho mẫu cũ (Nho, Chè, Cà phê…); sửa ô ảnh hết hạn | N4, N5, N13 |
| L5 | Ảnh minh họa cho `Khỏe mạnh`, `Nhện đỏ`; bỏ dòng ghi chú nội bộ "tên tình trạng theo tên file…" | #4, N8 |
| L6 | Title trang chi tiết lấy từ API (tên bệnh/thuốc/tài liệu); bỏ thẻ `meta description` trùng; tiêu đề tài liệu Cháy lá sớm dùng *A. linariae* (cần ký lại) | N9, N11 |
| L7 | Hồ sơ nông nghiệp mặc định cây "Cà chua" và ghi chú "chẩn đoán hiện chỉ cho cà chua" bên cạnh ô nhập nhiều cây | `AgriculturalProfileForm.tsx` |
| L8 | Dọn dữ liệu tĩnh đa cây (`plantData.ts` 69 bệnh của nhiều cây, `cropPhotos.ts`, `cropRegions.ts`) sau khi P2–P3 xong | Giảm bundle và tránh lộ lại nội dung cũ |
