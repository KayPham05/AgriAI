# UI Report — AGRI-200, catalog chỉ cà chua (`TomatoOnlyCatalog`)

- Cập nhật: 2026-12-07 13:30 +07:00. Nhánh `AGRI-200-database-backend-migration`. Kiểm tra cuối trên **stack chính** `agriai-*` (Postgres `agriai-postgres-1` :5432, backend :5080, frontend :3000, AI GSMOCNN v8); image build từ mã nguồn hiện tại.
- Chỉ tổng hợp lỗi đã phát hiện, đã sửa và còn tồn đọng. Góp ý chuyển đổi UI: [ui_tomato_only_proposals.md](ui_tomato_only_proposals.md). Nhật ký kỹ thuật: [README.md](README.md), [task log](../../task-logs/AGRI-200/AGRI-200-database-backend-migration.md).
- Ảnh minh họa đã nén: [assets/ui/](assets/ui/). Mã như `d15_medicine_03` là tên ảnh chụp đầy đủ và dữ liệu quét thô (`findings_main.json`, script `main_audit.py`, log dry-run) chỉ lưu cục bộ trong `.cache/agri200-ui-audit/` (không vào Git).

## 1. Trạng thái đồng bộ stack chính

| Tầng | Kết quả | Bằng chứng |
|---|---|---|
| DB chính | Dry-run `--import-catalog-content` (rollback): **66 approved, 0 pending, 0 changes**, không `Warnings`; 66/66 `contentHash` khớp [`review_hashes_2026-12-07.md`](../../../database/content/review_hashes_2026-12-07.md) | `main-dryrun-6-recheck.log` (cục bộ) |
| Backend | `agriai-backend-1` healthy, chỉ kiểm schema khi khởi động (không chạy migration) | `docker ps` |
| Frontend — bệnh | 10/10 trang chi tiết hiện **đủ 100%** câu của Mô tả/Triệu chứng/Xử lý bản đã ký (gồm `Cháy lá sớm` *Alternaria linariae*, `Virus khảm lá` khử trùng 1:9 natri hypoclorit, `Khỏe mạnh`) | `d14_disease_00…09` |
| Frontend — thuốc | 23/23 trang chi tiết hiện đủ hoạt chất, cảnh báo, tham chiếu nhãn, hướng dẫn sử dụng bản mới (gồm Regalia 12SL `Reynoutria sachalinensis 12%`, Danjiri 10SC FRAC 22, Newtracon 70WP, Agrovertin 50EC, Revus Opti 440SC, Ortiva 600SC). Không còn `cốt khí củ`, `Avatop`, `Cyfarost`, `FRAC P03`, `TSP` trên mọi trang | `d15_medicine_00…22` |
| Frontend — tài liệu | 10/10 tài liệu hiện đủ 100% nội dung; tài liệu `#61` có câu "chỉ áp dụng cho lá trong ảnh" | `d16_doc_00…09` |
| Chẩn đoán (khách) | 10/10 lớp cà chua đúng lớp; 9 bệnh có Mô tả + Triệu chứng + Khuyến nghị; số thuốc 6/0/0/2/0/0/9/3/0/3 khớp DB; `Khỏe mạnh` không có Khuyến nghị, không có thuốc, link tài liệu; lá lúa và lá xoài trả `422 UNSUPPORTED_SPECIES` | `d30_diag_*`, `d31_*`, `m20_*` |
| Cache/build cũ | Không thấy: bản sửa #5 có trong bundle `agriai-frontend-1`, nội dung UI khớp JSON đã ký | — |

Không ghi nội dung vào DB chính. Chẩn đoán chạy bằng khách (lưu trong bộ nhớ). Ba lần đăng nhập bằng API để xem trang user/admin tạo thêm 3 dòng `user_sessions`.

## 2. Lỗi đã sửa và đã xác minh

| ID | Nhóm | Vị trí | Lỗi gốc | Thay đổi | Trạng thái | Bằng chứng |
|---|---|---|---|---|---|---|
| F1 (#5) | Hiển thị | `/diagnose`, `AnalysisResultCard.tsx` | Kết quả không có **Mô tả**; với lá khỏe, câu giới hạn phạm vi không hiện; chân trang ghi "…khi bệnh lan rộng" | Thêm mục Mô tả; chân trang riêng cho lá khỏe; +2 test | Đã sửa & đã xác minh | [d30 khỏe](assets/ui/diag_khoe_manh.jpg), [d30 đốm vi khuẩn](assets/ui/diag_dom_vi_khuan.jpg) |
| F2 (#8) | Tài liệu | `database/content/` | `review_hashes` ghi 0 approved, tên thuốc cũ; README ghi "mọi mục draft" | Tạo lại từ dry-run; README trỏ tới bảng hash | Đã sửa & đã xác minh | 66/66 hash khớp dry-run DB chính |
| F3 (C1) | Nội dung | Thuốc Anti-xo 200WP, Regalia 12SL | Khẳng định Bismerthiazol thuộc FRAC P03 | Bỏ; ghi "luân phiên thuốc có cơ chế khác" | Đã sửa & đã xác minh | `d15_medicine_03`, `_20` |
| F4 (C2) | Nội dung | Insuran, Perolis, Revus Opti, Amistar | Còn nhắc Avatop 60WG đã bị thay | Bỏ | Đã sửa & đã xác minh | 0 lần `Avatop` trên UI |
| F5 (C3) | Nội dung | Danjiri 10SC | Nhắc nhóm FRAC 21 không còn trong danh mục | Ghi FRAC 22, khác cơ chế | Đã sửa & đã xác minh | `d15_medicine_07` |
| F6 | Nội dung | Agrovertin 50EC, Revus Opti, Ortiva | Cảnh báo độc/PPE thiếu chính xác | Đường phơi nhiễm, đọc nhóm độc trên nhãn, bảo vệ hô hấp đúng loại trên nhãn | Đã sửa & đã xác minh | `d15_medicine_00`, `_14`, `_21` |
| F7 | Nội dung | Bệnh + tài liệu Virus khảm lá | Cách khử trùng dụng cụ (TSP) | Natri hypoclorit 1:9 (≈5%), ngâm ≥1 phút; Virkon S theo nhãn | Đã sửa & đã xác minh | `d14_disease_08`, `d16_doc_09` |
| F8 | Nội dung | Bệnh + tài liệu Cháy lá sớm | Tên tác nhân cũ | *Alternaria linariae* (đồng nghĩa *A. tomatophila*) | Đã sửa & đã xác minh | `d14_disease_00` |
| F9 | Nội dung | Tài liệu `#61`, Khỏe mạnh | Thiếu câu giới hạn kết luận cho lá trong ảnh | Thêm câu, "chưa cần dùng thuốc" | Đã sửa & đã xác minh | `d16_doc_07` |
| F10 | Nội dung | Regalia 12SL | Hoạt chất ghi "cốt khí củ" | `Reynoutria sachalinensis 12%` | Đã sửa & đã xác minh | `d18_search_medicines_regalia` |

## 3. Lỗi còn tồn đọng (kiểm lại trên stack chính)

| ID | Mức | Nhóm | Vị trí | Mô tả lỗi | Thay đổi đã áp dụng | Trạng thái | Bằng chứng |
|---|---|---|---|---|---|---|---|
| #1 | Cao | Dữ liệu | `/diseases`, chi tiết bệnh, `/plants/…`, kết quả chẩn đoán + Top-3, admin Bệnh/Cây | 9/10 tên bệnh không dấu ("Chay la som", "Moc suong"…); DB chính `diseases.vietnamese_name` là ASCII (chỉ `Khỏe mạnh` có dấu) | Chưa | Còn tồn đọng | [m13](assets/ui/diseases_list_mobile.jpg), [d30](assets/ui/diag_khoe_manh.jpg) (Top-3 "Nhen do", "Moc suong") |
| #2 | Trung bình | Nội dung tĩnh | `/`, `/home`, `/history` (khách) — `HomeBannerSlideshow.tsx` | Dải ảnh 16 loại cây (Lúa nước, Bắp, Cà phê, Sầu riêng…) | Chưa | Còn tồn đọng | [home](assets/ui/home_crop_carousel.jpg), `d01_landing`, `m02_home` |
| #3 | Trung bình | Hiển thị | Thẻ bệnh, "Tra cứu liên quan" (bệnh, cây, tài liệu), "Hướng dẫn theo đối tượng" (thuốc), alt ảnh — `PublicCatalog.tsx`, `PublicCatalogCard.tsx` | Khóa thô `Ca_chua`, `Ca_chua / Dom_vi_khuan`, `Khoe_manh`; alt "Chay la som trên lá Ca_chua" | Chưa | Còn tồn đọng | [d13 liên quan](assets/ui/plant_related_raw_keys.jpg) |
| #4 | Thấp | Ảnh | `/diseases`, `/plants/…` | `Khỏe mạnh`, `Nhen do` "Chưa có ảnh đối chiếu" | Chưa | Còn tồn đọng | `d05_diseases`, `d13_plant_00` |
| #6 | Trung bình | Admin | `/admin` Tổng quan — `AdminOverview.tsx`, `AdminMockProvider.tsx` | Dữ liệu minh họa: 12 người dùng (DB chính 48), ảnh quả bưởi/cam, tên giả | Chưa | Còn tồn đọng | [a01](assets/ui/admin_overview_mock.jpg) |
| #7 | Thấp | Copy | `/admin` khi là user | Nút "Về ứng dụng để đăng nhập" dù đã đăng nhập | Chưa | Còn tồn đọng | `u07_admin_forbidden` |
| #9 | Trung bình | Nội dung tĩnh | `IntroPage.tsx`, `AboutAiPage.tsx`, `HistoryPage.tsx` | Ảnh ruộng lúa (About), dải ảnh đa cây (Intro, History khách) ngoài phạm vi | Chưa | Còn tồn đọng | [d03](assets/ui/about_rice_image.jpg), `d09_history_guest` |
| #10 | Thấp | SEO/copy | `layout.tsx`, `/` | Title "AgriAI - Phân loại bệnh lá cây", meta "phân loại bệnh lá cây" — không nêu cà chua | Chưa | Còn tồn đọng | — |
| B1 | Trung bình | Backend | Trigger `review_medicine` | Bỏ duyệt thuốc khi nội dung đổi nhưng giữ `is_public=true` (import đã chặn đúng) | Chưa | Còn tồn đọng | [README](README.md), task log 2026-12-07 |

## 4. Lỗi mới phát hiện khi quét lại stack chính

| ID | Mức | Nhóm | Vị trí | Mô tả lỗi | Thay đổi đã áp dụng | Trạng thái | Bằng chứng |
|---|---|---|---|---|---|---|---|
| N1 | Trung bình | Hiển thị dữ liệu | `/medicines/[id]` (23/23 trang) | Trường **Công dụng** (`targetUse`, gồm "đối tượng đăng ký", "không chữa được virus trên cây đã nhiễm") không hiện ở trang chi tiết; chỉ thấy bị cắt ở thẻ danh sách | Chưa | Còn tồn đọng | `d15_medicine_*` (0/23 khớp `targetUse`) |
| N2 | Trung bình | Copy | Nhãn công khai cho tài liệu: menu "Trích xuất", H1 `/knowledge`, title "Trích xuất nông nghiệp", "Chi tiết trích xuất", "Trích xuất liên quan", footer "Tra cứu trích xuất" | Người dùng không hiểu "Trích xuất" là tài liệu kiến thức; còn trùng chữ "Trích xuất đặc trưng" ở bước phân tích | Chưa | Còn tồn đọng | `d07_knowledge`, `d16_doc_07` |
| N3 | Trung bình | Lỗi/trạng thái | `/diagnose` khi vượt 10 lượt/phút (`429`) | Hiện "Gián đoạn quá trình phân tích… Kết nối… bị gián đoạn" kèm câu tiếng Anh "Too many requests. Please try again later."; không báo thời gian chờ, nút "Phân tích lại ngay" vẫn mời bấm | Chưa | Còn tồn đọng | [d30 429](assets/ui/diag_429_message.jpg) |
| N4 | Trung bình | Hiệu năng/ảnh | `/history` | Tải ảnh của cả 39 mẫu cùng lúc; giới hạn ảnh 60/phút nên lần xem thứ hai trong 1 phút ra ô trống (`429`) | Chưa | Còn tồn đọng | [um02](assets/ui/history_mobile.jpg), `findings_main.json` |
| N5 | Thấp | Layout | `/history`, `PrivateImage.tsx` | Chữ "Ảnh không còn khả dụng" bị cắt trong ô 80 px ("…hông còn kha…") | Chưa | Còn tồn đọng | [um02](assets/ui/history_mobile.jpg) |
| N6 | Trung bình | Dữ liệu | `/plants/[id]` Cà chua; DB `plants.category` | Cà chua gắn nhãn "Cây lương thực" (nên là rau ăn quả) | Chưa | Còn tồn đọng | [d13](assets/ui/plant_tomato_header.jpg) |
| N7 | Thấp | Điều hướng | `/plants/[id]` | Nút "Xem cây khác" khi catalog chỉ có 1 cây | Chưa | Còn tồn đọng | [d13](assets/ui/plant_tomato_header.jpg) |
| N8 | Thấp | Copy | Thẻ bệnh `/diseases`, `/plants/…` | Dòng "Ảnh minh họa do người dùng cung cấp; tên tình trạng theo tên file, chưa được xác minh chuyên môn." lặp trên mọi thẻ, giọng nội bộ | Chưa | Còn tồn đọng | [m13](assets/ui/diseases_list_mobile.jpg) |
| N9 | Thấp | SEO | Chi tiết bệnh/thuốc/tài liệu | Title luôn "Chi tiết bệnh/thuốc/trích xuất \| AgriAI" (`generateMetadata` tra `plantData.ts` tĩnh theo id, không khớp GUID); `/home` có 2 thẻ `meta description` | Chưa | Còn tồn đọng | — |
| N10 | Thấp | Trạng thái lỗi | `/diseases/<id sai>`, `/medicines/<id sai>` | Chỉ có "Nội dung không còn khả dụng…" và nút "Thử lại" (vô ích với 404), không có link về danh sách | Chưa | Còn tồn đọng | `d11_disease_bad_id`, `d12_medicine_bad_id` |
| N11 | Thấp | Nội dung | Tài liệu "Cà chua: bệnh cháy lá sớm (đốm vòng) do *Alternaria solani*" | Tiêu đề vẫn dùng tên cũ, thân bài và mục bệnh dùng *A. linariae*; sửa cần người duyệt ký lại | Chưa | Còn tồn đọng | `d16_doc_00` |
| N12 | Thấp | Hiển thị | Thân tài liệu | URL nguồn in dạng chữ thường, không bấm được (đã có nút "Xem nguồn tham khảo") | Chưa | Còn tồn đọng | `d16_doc_07` |
| N13 | Thấp | Dữ liệu cũ | `/history` (user demo) | 39 mẫu đều là cây cũ (Nho, Chè, Sầu riêng, Cà phê, Ngô); bộ lọc "Cây trồng" chỉ có các cây này, không ghi chú "ngoài phạm vi hiện tại" | Chưa | Còn tồn đọng | [um02](assets/ui/history_mobile.jpg) |
| N14 | Thấp | Điều hướng | `/home`, `/history` khi là khách | Trang giới thiệu không có link sang Bệnh/Thuốc/Tài liệu (chỉ `/plants`); header khách chỉ có Đăng nhập/Tạo tài khoản | Chưa | Còn tồn đọng | `d02_home`, `m02_home` |
| N15 | Thấp | Copy | `/about`, `AboutAiPage.tsx` | Ghi "AgriAI dùng ConvNeXt-Tiny" và "so sánh… với các lớp cây và bệnh" trong khi model chạy thật là GSMOCNN v8 chỉ cho lá cà chua | Chưa | Còn tồn đọng | [d03](assets/ui/about_rice_image.jpg) |

Không thấy trên 130 lượt kiểm (desktop 1366 px, mobile 390 px, khách/user/admin): tràn ngang layout, lỗi JavaScript, ảnh vỡ, trang kẹt "Đang tải", chuỗi `undefined/NaN/null`, ký tự markdown thô (`**`, `\n`). 74/74 link nội bộ trả `200`. Lỗi console chỉ gồm `404` ở trang/ID không tồn tại, `422` ảnh ngoài phạm vi (đúng thiết kế) và `429` ở N3, N4. Tìm kiếm ("mốc", "Regalia", "virus", từ khóa rỗng → "Chưa có nội dung phù hợp…"), bộ lọc cây/bệnh mở được trên `/medicines`.
