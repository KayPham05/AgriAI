# Cách áp dụng và tạo migration database

Migration là file ghi lại thay đổi database, ví dụ thêm bảng hoặc cột. File nằm trong [backend/src/AgriVision.Infrastructure/Persistence/Migrations](../backend/src/AgriVision.Infrastructure/Persistence/Migrations/).

Có **hai việc thường gặp**:

- Đồng đội đã tạo migration, bạn pull về → làm **mục 1**.
- Bạn muốn thay đổi cấu trúc database → làm **mục 2**.
- Code mới đổi catalog (migration như `TomatoOnlyCatalog`) hoặc nội dung thuốc/tài liệu (`database/content/`) → làm **mục 5** để chạy lại DB chính.

Chạy lệnh bằng **PowerShell tại thư mục gốc dự án**, mở Docker Desktop trước. Làm từng bước; nếu lệnh lỗi thì dừng, xử lý lỗi rồi mới tiếp tục.

## 1. Pull code có migration mới: áp dụng vào DB của mình

Ví dụ: `main` có migration thêm một cột. Sau khi bạn nhận code đó, DB trên máy bạn vẫn chưa có cột mới. Cần build backend mới rồi chạy migration; **không tạo lại migration**.

```mermaid
flowchart TD
    A["Pull code có migration mới"] --> B["Bật PostgreSQL"]
    B --> C["Backup nếu DB đã có dữ liệu"]
    C --> D["Build backend mới"]
    D --> E["Chạy backend --migrate"]
    E --> F{"Migration thành công?"}
    F -->|Có| G["Khởi động backend mới"]
    F -->|Không| H["Đọc lỗi và sửa nguyên nhân"]
    H --> D
```

### Bước 1: Bật PostgreSQL và sao lưu DB

```powershell
docker compose up -d --wait postgres
```

Nếu DB đã có dữ liệu, backup trước khi cập nhật:

```powershell
New-Item -ItemType Directory -Force .cache/database-verification | Out-Null
$backupName = 'agrivision_' + [guid]::NewGuid().ToString('N') + '.dump'
docker compose exec -T postgres pg_dump -U agrivision_user -d agrivision_db -Fc -f "/tmp/$backupName"
if ($LASTEXITCODE -ne 0) { throw 'Backup lỗi; không chạy migration' }
docker compose cp "postgres:/tmp/$backupName" ".cache/database-verification/$backupName"
if ($LASTEXITCODE -ne 0) { throw 'Copy backup lỗi; không chạy migration' }
docker compose exec -T postgres rm -- "/tmp/$backupName"
```

File backup được giữ trong `.cache/database-verification`, không đưa lên Git.

### Bước 2: Build backend từ code vừa nhận

```powershell
docker compose build backend
```

#### Cơ sở dữ liệu dev từng chạy migration từ PR #120

Hai migration dưới đây đã đổi ID sau review. Nếu database dev từng áp dụng ID cũ, EF sẽ thấy ID mới còn thiếu và có thể báo lỗi cột hoặc bảng đã tồn tại.

| ID cũ | ID mới |
|---|---|
| 20261127080640_LoginLockout | 20261207080640_LoginLockout |
| 20261128164702_AccountDeletionReceipts | 20261208164702_AccountDeletionReceipts |

Sau khi backup, kiểm tra từng ID trong bảng `__EFMigrationsHistory` và đối chiếu schema với `Up()` tương ứng. Với mỗi migration có đúng ID cũ, chưa có ID mới và schema đã khớp, cập nhật `MigrationId` của dòng đó sang ID mới trong một transaction, giữ nguyên `ProductVersion`. Nếu không có dòng ID cũ, để EF áp dụng migration. Nếu cả hai ID tồn tại hoặc schema khác với `Up()`, dừng để kiểm tra trước khi chạy lại `--migrate`.

### Bước 3: Áp dụng migration

```powershell
docker compose run --rm --no-deps backend --migrate
```

Lệnh này chạy các migration còn thiếu rồi thoát. Migration đã chạy sẽ được bỏ qua. Không cần mở file SQL và chạy thủ công.

### Bước 4: Khởi động backend bằng image mới

```powershell
docker compose up -d --no-deps --wait backend
```

Backend bình thường chỉ kiểm tra migration, không tự cập nhật DB khi mở API. Nếu API báo pending migrations, kiểm tra lại bước 2–3.

## 2. Muốn thay đổi database: tạo migration mới

Cần **.NET SDK 9**. Ví dụ: bạn muốn thêm một thuộc tính cho `Plant`.

Cập nhật code chung trước khi tạo migration để giảm xung đột với thay đổi của đồng đội.

```mermaid
flowchart TD
    A["Cập nhật code chung"] --> B["Sửa Entity và cấu hình EF"]
    B --> C["Chuẩn bị tool và kết nối DB"]
    C --> D["Tạo migration bằng dotnet ef"]
    D --> E["Review và chạy tests đến khi đạt"]
    E --> F["Backup và áp dụng theo mục 1"]
    F --> G["Đưa code và migration vào cùng PR"]
```

### Bước 1: Sửa Entity và cấu hình EF

- Entity: `backend/src/AgriVision.Domain/Entities`.
- DbContext/configuration: `backend/src/AgriVision.Infrastructure/Persistence`.

Sửa model trong code trước để EF biết cần tạo thay đổi gì.

### Bước 2: Chuẩn bị tool và kết nối DB

```powershell
dotnet tool restore
docker compose up -d --wait postgres

# Lấy connection từ .env/Compose, đổi sang địa chỉ truy cập từ máy host
$composeSettings = docker compose config --format json | ConvertFrom-Json
$dbPort = [string]$composeSettings.services.postgres.ports[0].published
$env:ConnectionStrings__DefaultConnection = $composeSettings.services.backend.environment.ConnectionStrings__DefaultConnection.Replace('Host=postgres;', 'Host=127.0.0.1;').Replace('Port=5432;', "Port=$dbPort;")
```

Chạy các bước tiếp theo trong cùng cửa sổ PowerShell. Không in hoặc commit connection string vì có password.

### Bước 3: Tạo migration

Thay `AddPlantField` bằng tên mô tả thay đổi của bạn:

```powershell
dotnet ef migrations add AddPlantField --project backend/src/AgriVision.Infrastructure --startup-project backend/src/AgriVision.API --output-dir Persistence/Migrations
```

EF sinh file migration và cập nhật model snapshot. Đọc `Up()` để kiểm tra thay đổi sẽ áp dụng, `Down()` để kiểm tra cách hoàn tác. Chú ý các thao tác xóa bảng/cột vì có thể mất dữ liệu.

### Bước 4: Kiểm thử rồi áp dụng

Thêm test cho thay đổi mới và chạy tests:

```powershell
dotnet test backend/AgriVision.sln
```

Integration tests dùng PostgreSQL container riêng, không dùng DB ứng dụng.

Tests đạt thì **làm lại mục 1** để backup, build và áp dụng migration vừa tạo. Nếu muốn áp dụng trực tiếp bằng dotnet, sau backup dùng lệnh sau thay cho job `--migrate`:

```powershell
dotnet ef database update --project backend/src/AgriVision.Infrastructure --startup-project backend/src/AgriVision.API
```

Sau đó vẫn build/khởi động lại backend Docker để image khớp code mới.

### Bước 5: Chia sẻ cùng code

Đưa thay đổi Entity/configuration, migration C#, Designer và `AppDbContextModelSnapshot.cs` vào cùng PR. Đồng đội nhận code rồi làm mục 1.

Khi xong các lệnh dotnet, xóa biến chứa cấu hình khỏi phiên PowerShell:

```powershell
Remove-Item Env:ConnectionStrings__DefaultConnection
Remove-Variable composeSettings
```

## 3. Một vài lệnh và lưu ý cần nhớ

**Xem migration đã áp dụng trong DB:**

```powershell
@'
SELECT "MigrationId" FROM "__EFMigrationsHistory" ORDER BY "MigrationId";
'@ | docker compose exec -T postgres psql -U agrivision_user -d agrivision_db -P pager=off
```

**Hủy migration mới nhất, chưa áp dụng và chưa chia sẻ:** chuẩn bị tool/connection như mục 2, rồi chạy:

```mermaid
flowchart TD
    A["Muốn sửa hoặc hủy migration"] --> B{"Đã áp dụng hoặc chia sẻ?"}
    B -->|Có| C["Tạo migration mới để sửa"]
    B -->|Chưa| D{"Là bản nháp mới nhất?"}
    D -->|Có| E["migrations remove rồi sửa model"]
    D -->|Không| F["Review các bản nháp phụ thuộc trước"]
```

```powershell
dotnet ef migrations remove --project backend/src/AgriVision.Infrastructure --startup-project backend/src/AgriVision.API
```

Điều chỉnh lại model nếu bỏ thay đổi. Migration đã áp dụng hoặc chia sẻ thì sửa bằng migration mới; không xóa file/history để làm lại. Riêng `DatasetV14Catalog` không hỗ trợ rollback.

- Không dùng `docker compose down -v`: lệnh này xóa cả volume chứa dữ liệu.
- Khi API/DB lỗi, xem `docker compose logs --tail 80 backend postgres`.
- Dự án mới: copy `.env.example` thành `.env`, điền `POSTGRES_PASSWORD` và `JWT_SECRET` (ít nhất 32 UTF-8 bytes); chạy `docker compose build`, làm mục 1 (bỏ backup nếu DB mới), rồi `docker compose up -d --wait` để mở cả web/API/DB.
- Migration `DatasetV14Catalog` nạp 59 lớp v1.4, rồi `TomatoOnlyCatalog` xóa 9 cây dataset không phải cà chua nên danh mục dataset chỉ còn 10 lớp cà chua (cây có tên khác 9 tên dataset được giữ); bệnh dataset không còn cặp nào cũng bị xóa, kể cả bệnh còn sót lại vì admin đã xóa cây trước đó, còn bệnh có tên khác tên dataset hoặc bệnh admin đã gắn vào cây tự thêm được giữ. Không cần import catalog SQL thêm. `TomatoOnlyCatalog` cũng không hỗ trợ rollback: muốn khôi phục phải dùng backup. Migration dừng (không đổi gì) nếu cây hoặc bệnh bị xóa có ảnh lưu hoặc có lượt chẩn đoán chưa có snapshot.

## 4. Các trường hợp khác khi làm việc nhóm

**Hai người cùng tạo migration:** cập nhật code chung trước khi tạo migration mới. Nếu conflict migration hoặc model snapshot, kiểm tra thay đổi của cả hai người và giữ đủ Entity/configuration. Snapshot phải khớp toàn bộ model sau khi gộp; không chọn bừa một phía. Review và chạy tests theo mục 2 trước khi áp dụng; không sửa migration đã chia sẻ để xử lý conflict.

**Migration chạy bị lỗi:** đọc lỗi trực tiếp từ lệnh `--migrate`, sửa nguyên nhân rồi chạy lại. Job dùng `--rm` sẽ bị xóa sau khi thoát; logs của backend HTTP không thay thế output của job. Kiểm tra EF history ở mục 3 nếu cần biết bản nào đã hoàn tất. Không xóa volume/history và không mặc định rằng mọi thay đổi đều đã rollback.

**Chỉ cập nhật dữ liệu, không đổi bảng/cột:** làm theo mục 2, đặt tên migration như `UpdateCatalog`. EF có thể sinh `Up()`/`Down()` rỗng vì model không thay đổi. Thêm thao tác cập nhật dữ liệu vào `Up()`, chẳng hạn dùng `migrationBuilder.Sql(...)`; kiểm tra cách hoàn tác trong `Down()` và test bảo toàn dữ liệu. Sau đó backup và áp dụng như mục 1. Không sửa migration catalog cũ đã áp dụng.

**Chuyển branch có schema khác:** chuyển Git branch không tự đổi schema DB. Nếu code branch mới không tương thích với DB hiện tại, dùng database/volume riêng cho branch đó và áp dụng migration của nó. Giữ DB/volume cũ; không xóa dữ liệu hoặc rollback tùy tiện để ép schema khớp branch.

## 5. Chạy lại DB chính khi đã đổi catalog và migration

Ảnh catalog mặc định gồm 11 ảnh cà chua và ảnh bao bì cho 24 mục thuốc. Backend đọc các ảnh này từ R2 private và trả về qua `/api/catalog/{kind}/{id}/image?v=...` (có cache `public, max-age=3600` cho bản ghi công khai khớp `?v=`, giữ `private, no-store` cho preview admin/bản ghi ẩn). Web dùng URL nguồn (`imageSourceUrl`) để ghi công.
Dùng cùng bucket R2 đã cấu hình của dự án, hoặc sao chép đủ 36 đối tượng sang bucket riêng trước khi triển khai. Con số này gồm ảnh Penncozeb 80WP được lưu riêng. Trên Docker local chưa cấu hình `R2__*`, endpoint ảnh trả `503` và giao diện hiện trạng thái rỗng.
Ảnh cà chua dùng tiền tố `category/tomato/reference/v1/` với 11 tệp nguồn upload trong [catalog cà chua](../backend/src/AgriVision.Infrastructure/Assets/Catalog) (thư mục này chỉ là nguồn đồng bộ lên R2, không còn nhúng vào runtime).
Khóa của 25 ảnh thuốc nằm trong [catalog đối tượng thuốc](../backend/src/AgriVision.Application/Common/medicine_reference_objects.json).
DB mới nhận liên kết ảnh khi chạy migration và nạp nội dung đã duyệt theo các bước dưới đây.

**Khi thành viên cập nhật Docker từ `main`.** Trong `.env` local, dùng endpoint và bucket R2 chung của nhóm qua `R2_SERVICE_URL`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID` và `R2_SECRET_ACCESS_KEY`. Bộ khóa cần quyền đọc các đối tượng catalog. Lấy khóa qua kênh chia sẻ bí mật của nhóm và giữ trong `.env` local. Sau khi pull, build backend/frontend, chạy `--migrate`, rồi dry-run và nạp catalog ở bước 4–5 nếu có thay đổi. Áp dụng cả với volume PostgreSQL đã có. Kiểm tra `/medicines` và URL `/api/catalog/medicines/{id}/image?v=...` sau khi khởi động lại stack.

Dùng khi pull code có migration catalog mới (ví dụ `TomatoOnlyCatalog`) hoặc file nội dung [tomato_catalog_content.json](../database/content/tomato_catalog_content.json) đã được ký lại. DB chính là volume `postgres_data` của project Compose gốc (`agriai`, cổng `5432`). Làm tuần tự; bước nào lỗi thì dừng, không bỏ qua.

```mermaid
flowchart TD
    A["Pull code"] --> B["Bật Postgres và backup"]
    B --> C["Build backend, frontend, ai-service"]
    C --> D["backend --migrate"]
    D --> E["Dry-run nạp nội dung"]
    E --> F{"0 pending, không Warnings?"}
    F -->|Không| G["Dừng, báo người phụ trách nội dung"]
    F -->|Có| H["Nạp thật"]
    H --> I["Dry-run lại = 0 changes"]
    I --> J["Khởi động stack và kiểm tra UI"]
```

**Bước 1 — Pull code, bật Postgres, backup.** Làm như mục 1 Bước 1 và giữ lại `$backupName` trong cùng cửa sổ PowerShell để restore nếu cần. Migration catalog có thể chạy một chiều (`TomatoOnlyCatalog` xóa cây không phải cà chua, `Down` không dùng được), nên **không bỏ bước backup**.

**Bước 2 — Build image từ code mới.** Nếu một stack khác (ví dụ stack thử `agri200-live`) đang giữ cổng 3000/5080/8000, dừng nó bằng `docker stop <tên container>`; không dùng `down -v`.

```powershell
docker compose build backend frontend ai-service
```

**Bước 3 — Áp dụng migration và kiểm tra bản mới nhất.**

```powershell
docker compose run --rm --no-deps backend --migrate
@'
SELECT max("MigrationId") FROM "__EFMigrationsHistory";
'@ | docker compose exec -T postgres psql -U agrivision_user -d agrivision_db -At
```

Kết quả phải là migration mới nhất trong thư mục Migrations. Migration `TomatoOnlyCatalog` dừng mà giữ nguyên dữ liệu nếu cây bị xóa còn ảnh lưu hoặc lượt chẩn đoán chưa có snapshot. Nếu gặp lỗi, đọc thông báo và báo người phụ trách trước khi sửa dữ liệu.

**Ảnh bao bì thuốc sau khi cập nhật.** Migration `MedicineCatalogImages` gắn 19 ảnh cho các mục đã có. Migration `AdditionalMedicinePackagingImages` gắn thêm ảnh Agrovertin 50EC, Flint Pro 648WG, Penncozeb và Rovral 50WP. Migration `AdditionalMedicinePackagingImagesV3` gắn ảnh Triforce 500WG. Catalog hiện có một mục chung cho Penncozeb 75WG và 80WP nên hiển thị bao bì 75WG. Ảnh 80WP nhãn Việt Nam có khóa riêng trong R2. Bản cài mới nhận các liên kết khi nhập catalog đã duyệt ở bước 5. Perolis 170SC và Regalia 12SL hiện “Chưa có ảnh bao bì”. Khi triển khai lên staging, kiểm tra bucket R2 đích đã có đủ 36 đối tượng, rồi sao lưu và áp dụng migration. [Hướng dẫn triển khai Tomari](notes/tomari_deployment_guide.md)

**Bước 4 — Dry-run nạp nội dung (không ghi gì).**

```powershell
docker compose run --rm --no-deps -v ./database/content:/app/content:ro backend --import-catalog-content /app/content/tomato_catalog_content.json --dry-run
```

Đọc dòng `Summary:` cuối cùng:

| Kết quả | Việc cần làm |
|---|---|
| `79 approved, 0 pending, N changes`, không có mục `Warnings` | Sang bước 5 |
| `... 0 changes` | DB đã khớp, bỏ qua bước 5 |
| Có `PENDING` (chưa ký hoặc `contentHash does not match`) | Dừng. File nội dung có mục chưa duyệt hoặc đã bị sửa sau khi ký; báo người duyệt ký lại theo [hướng dẫn duyệt](../database/content/README.md) |
| Lỗi `medicine '...' is public but has a use that is not approved` | Dừng. Thuốc trong DB bị sửa ngoài lệnh import (trigger bỏ duyệt nhưng vẫn để công khai); báo admin xử lý thuốc đó rồi chạy lại dry-run |
| Có mục `Warnings` | Dừng và báo người phụ trách nội dung |

So `contentHash` của từng mục với [review_hashes_2026-12-07.md](../database/content/review_hashes_2026-12-07.md) nếu cần đối chiếu.

**Bước 5 — Nạp thật, rồi dry-run lại.**

```powershell
docker compose run --rm --no-deps -v ./database/content:/app/content:ro backend --import-catalog-content /app/content/tomato_catalog_content.json
```

Mã thoát `0` là thành công. Chạy lại lệnh dry-run ở bước 4: phải báo `0 changes`.

**Bước 6 — Khởi động stack bằng image mới và kiểm tra.**

```powershell
docker compose up -d --wait
```

Mở `http://localhost:3000` và tải lại trang (Ctrl+F5):

- `/diseases` có 10 mục cà chua, `/medicines` có 26 thuốc (24 mục có ảnh), `/knowledge` có 10 tài liệu.
- Chẩn đoán một ảnh lá cà chua bệnh có Mô tả, Triệu chứng, Khuyến nghị xử lý và thuốc; ảnh lá khỏe không có thuốc; ảnh lá cây khác báo "Chỉ hỗ trợ lá cà chua".

Compose gốc chạy `Production`, không tạo tài khoản demo; dùng tài khoản sẵn có hoặc đăng ký mới. Danh sách lỗi UI đang biết: [ui_report.md](reports/AGRI-200/ui_report.md).

**Hoàn tác.** Chỉ restore khi migration hoặc nạp nội dung làm hỏng dữ liệu. Lệnh `pg_restore` dưới đây đã chạy thử thành công vào một DB tạm (2026-12-07), chưa diễn tập trên DB chính; nên restore thử vào DB riêng trước. Sau khi restore về trạng thái trước migration, cần chạy lại image/code cũ vì backend mới sẽ từ chối khởi động khi còn migration thiếu.

```powershell
docker compose stop backend frontend
docker compose cp ".cache/database-verification/$backupName" "postgres:/tmp/$backupName"
docker compose exec -T postgres pg_restore -U agrivision_user -d agrivision_db --clean --if-exists --no-owner --single-transaction "/tmp/$backupName"
if ($LASTEXITCODE -ne 0) { throw 'Restore lỗi; DB giữ nguyên trạng thái trước lệnh restore' }
docker compose exec -T postgres rm -- "/tmp/$backupName"
```
