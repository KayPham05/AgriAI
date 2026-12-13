# AGRI-213 — Staging CI/CD Pipeline · Kế hoạch branch coverage ≥ 90%

- **Đầu vào:** [Kiểm kê kiểm thử](../reports/AGRI-213/AGRI-213-staging-ci-cd-pipeline-test-inventory.md). Baseline là `main` @ `6a2d0d45`, CI run `48695512129`.
- **Mục tiêu:** BC ≥ 90% cho từng thành phần, đo trên báo cáo gộp hiện hành (backend Unit + Integration + API; frontend `src/**`; Python Unit + Integration theo `.coveragerc`). Mọi test mới phải có assertion hành vi độc lập theo [TESTING.md](../../TESTING.md) §5. Test chỉ để "chạy qua" code mà không assert thì không được tính.
- **Thứ tự:** từ tầng thấp lên cao: Unit → Component → Integration → API → E2E. Mỗi nhánh được bổ sung ở tầng thấp nhất quan sát được hành vi đó.
- **Trạng thái:** Draft, chờ duyệt các quyết định D1–D5. Đã qua 5 vòng Codex review (chỉ đọc), không còn finding High/Medium. Chưa có test nào được viết; các con số dưới đây là chỉ tiêu ước lượng, không phải kết quả.

## 1. Khoảng cách cần lấp

| Thành phần | Baseline | Cần thêm (mẫu số giữ nguyên) | Chỉ tiêu kế hoạch (có dự phòng) |
|---|---|---|---|
| Backend | 1774/2198 = 80.71% | +205 | +240 |
| Frontend | 3044/4060 = 74.98% | +610 | +680 |
| Python | 533/1112 = 47.93% | +468 | +476 (cần B-1.3b đạt ≥ +372) |

Phần dự phòng khoảng 10–15% để bù cho các nhánh không phủ được một cách có ý nghĩa, và cho mẫu số tăng khi code mới vào `main` trong lúc làm.

## 2. Quyết định cần người dùng chốt trước khi bắt đầu

| ID | Quyết định | Phương án | Ảnh hưởng |
|---|---|---|---|
| D1 | Script offline `ai/tasks/agri_21/scripts` (856/1112 nhánh Python) | Đường duy nhất để đạt 90% với phạm vi đo hiện tại là viết test (B-1.3b). Đổi phạm vi `.coveragerc` (ví dụ tách script offline) là một quyết định policy riêng, không phải cách để đạt 90%; nếu được duyệt thì báo cáo cả baseline trước và sau | Không loại module để xanh (TESTING.md §11). Phép tính chỉ để tham khảo: nếu tách hẳn script thì mẫu số còn 256 nhánh, cần ≥ 231 covered (+88) |
| D2 | Code frontend không được import trong `src/` (`utils/validation.ts`, `utils/gradcam.ts`, `SeverityModule.tsx`; 87 nhánh). `features/diseases/*` (4 nhánh) chỉ được dùng bởi test harness nên được xét riêng | (a) Xóa trong một PR refactor riêng, sau khi xác minh không có consumer; (b) giữ lại và test | Theo (a), mẫu số còn 3973 nhánh, cần ≥ 3576 covered (+532). Theo (b), cần +610 |
| D3 | Nâng floor CI (ratchet) sau mỗi pha | Chỉ nâng tới mức đã đo được ở CI, trong PR `ci` riêng có review | Ngăn coverage tụt lại; không tự sửa CI nếu chưa được duyệt |
| D4 | Jira cho từng pha | Dùng AGRI-213 hoặc người dùng tạo key mới cho mỗi pha | Không tự tạo key |
| D5 | Seam nhỏ trong production code để test được | `IGoogleTokenValidator` bọc `GoogleJsonWebSignature.ValidateAsync`; tách chế độ lệnh của `Program.cs` thành hàm gọi được; tham số hóa hằng số audit trong script `agri_21` | Mỗi seam là một thay đổi hành vi-trung lập, cần được duyệt và có test riêng. Nếu không duyệt, các nhánh đó tính là 0 trong chỉ tiêu |

Khuyến nghị: D2 (a); D5 duyệt từng seam một.

## 3. Quy trình bắt buộc cho mỗi bước

Mỗi bước (B-x) đi theo chuỗi sau:

1. Đọc source và contract của khu vực đó; lập ma trận nhánh cần phủ (nhánh, input, expected, nguồn contract).
2. Viết test ở đúng tầng, đúng thư mục hiện hành. Không thêm framework mới.
3. Chạy test của nhóm đó, rồi chạy suite và coverage của thành phần. Ghi covered/valid trước và sau.
4. **Codex review** (qua `codex:rescue`, chỉ đọc): kiểm assertion có độc lập không, test có thể bắt regression thật không, có smell nào không (assert yếu, sleep, phụ thuộc thứ tự), có đúng tầng không. Bắt buộc có dòng đầu nêu blocking (High/Medium) hay không.
5. Sửa mọi finding High/Medium đã xác minh, chạy lại, rồi review lại cho tới khi không còn blocking.
6. Ghi task log (append-only) gồm lệnh, số liệu và phần chưa chạy. Chỉ commit khi người dùng yêu cầu.

**Bước 0 trước mỗi pha — phân loại khả năng đạt:** với mỗi file mục tiêu, liệt kê từng nhánh thiếu trong báo cáo HTML coverage và phân loại thành: (1) đạt được ở tầng dự kiến; (2) cần seam (D5); (3) phòng thủ hoặc không đạt được (ví dụ nhánh null do compiler sinh, nhánh `catch` của API không bao giờ ném). Chỉ tiêu pha chỉ tính nhóm (1) và (2) đã duyệt. Nếu tổng không đủ 90%, dừng lại và báo người dùng thay vì viết test vô nghĩa.

Điều kiện dừng của mỗi pha: BC của thành phần đạt chỉ tiêu pha trong CI hoặc local với cùng config, test mới pass 3 lần liên tiếp không retry (TESTING.md §8), và không còn finding blocking.

## 4. Pha 1 — Unit (tầng thấp nhất)

### B-1.1 Backend Unit (`backend/tests/AgriVision.UnitTests/`) — chỉ tiêu +97

`GoogleAccountLogin.cs` (23 nhánh) chuyển sang Pha 3: nó cần `AppDbContext` thật và gọi validator Google qua method static.

| Mục tiêu | Thiếu | Hành vi cần phủ |
|---|---|---|
| `PredictionService.cs` | 58 | Nhánh Guest/User, lỗi AI/storage, `UNSUPPORTED_SPECIES`, profile không thuộc owner, phân trang/lọc ngày, rollback khi upload lỗi |
| `CatalogContentFile.cs` | 34 | Parse nội dung catalog: thiếu field, sai kiểu, trùng key, giá trị biên |
| `UserAvatarService.cs` | 12 | Định dạng/kích thước/rỗng, thay thế và xóa avatar cũ, lỗi storage |
| `DependencyInjection.cs` | 12 | Build `ServiceProvider` với từng cấu hình rồi **resolve** `IAmazonS3` và các service theo factory: R2 URL sai scheme, host, path, port, query hoặc userinfo, thiếu key hoặc bucket thì ném `ImageStorageException`; cấu hình hợp lệ thì tạo được client. Chỉ kiểm danh sách đăng ký là không đủ |
| `ImageStorageKey.cs`, `UserService.cs`, `AuthService.cs`, `CatalogValidation.cs`, `JwtTokenGenerator.cs`, `TomatoDiagnosisScope.cs`, `PasswordRecovery.cs`, `EmailTwoFactor.cs` | 41 | Nhánh validation, biên và lỗi còn thiếu |

### B-1.2 Frontend Unit (`frontend/tests/unit/`) — chỉ tiêu +110

| Mục tiêu | Thiếu | Hành vi cần phủ |
|---|---|---|
| `services/*Api.ts` (`predictionApi`, `catalogApi`, `authApi`, `agriculturalProfileApi`, `knowledgeApi`, `userApi`, `adminApi`, `sessionFetch`) | 42 | Status lỗi, body rỗng/sai JSON, abort, mapping DTO null |
| `features/admin/useAdminRail.ts`, `hooks/useSessionEvents.ts`, `providers/useUserNotifications.ts`, `hooks/useActivePlants.ts` | 48 | Kết nối, ngắt và kết nối lại, sự kiện thu hồi phiên, cleanup khi unmount (dùng `renderHook`) |
| `utils/*`, `data/*`, `providers/sessionProfile.ts` | ≥ 20 | Tùy D2; nếu giữ thì phủ đủ validation |

### B-1.3a Python Unit ngoài `agri_21` (`ai/tests/unit/`) — chỉ tiêu +90

| Mục tiêu | Thiếu | Hành vi cần phủ |
|---|---|---|
| `predict.py`, `train.py`, `evaluate.py` | 60 | Parse tham số, thiếu checkpoint hoặc mapping, chọn device, viết kết quả; model giả và tensor tổng hợp |
| `data/*`, `utils/*`, `configs/*` | 34 | Manifest lỗi, ảnh hỏng, mapping lớp, metric biên |
| `networks/*.py` | 13 | Nhánh khởi tạo và cấu hình (đầu vào nhỏ, không tải trọng số thật) |

### B-1.3b Python Unit cho script `agri_21` (`ai/tests/unit/tasks/agri_21/`) — chỉ tiêu +380 trên 466 nhánh thiếu

Nhiều script kiểm cứng kết quả audit. Ví dụ `build_v1_4_dataset.py` yêu cầu đúng 469 ảnh Ớt cũ, 6396 dòng batch Ớt mới và 59 lớp, nên một fixture nhỏ dùng chung không vượt qua được các kiểm tra này. Chia ngân sách theo nhóm script:

| Nhóm | Script (nhánh thiếu) | Cách tạo fixture | Ngân sách |
|---|---|---|---|
**Nhóm 1 — script kiểm cứng số liệu audit (163 nhánh thiếu).** Không sửa production code. Các bất biến được đáp ứng bằng fixture sinh bằng code, hoặc bằng `unittest.mock.patch` trên hằng số và hàm hash trong namespace của module khi chạy test:

| Script (thiếu) | Bất biến chặn | Fixture / mock | Ước lượng đạt được |
|---|---|---|---|
| `build_v1_4_dataset` (42) | Literal 469 ảnh Ớt cũ, 6396 dòng Ớt mới, 59 lớp; mỗi file nguồn phải tồn tại để copy | Sinh manifest CSV đủ 469 + 6396 dòng và 59 nhãn trên mọi split, kèm file rỗng tương ứng trong thư mục tạm; mỗi ca lỗi vi phạm đúng một bất biến (status/split sai, đường dẫn trùng, trùng SHA, group xuyên split, thiếu lớp, thiếu file) | 36 |
| `finalize_v1_3_dataset` (42) | `EXPECTED_ROWS` chứa SHA-256 cứng của 4 file thật, `CONFLICT_GROUP_ID` | `mock.patch` `EXPECTED_ROWS` thành SHA của file tạm, cùng group ID tổng hợp | 32 |
| `finalize_v1_4_dataset` (18) | `load_manifest_splits` (import vào namespace script) yêu cầu thư mục ảnh và mọi đường dẫn tồn tại; literal 88.000 dòng, 59 lớp; checksum từng ảnh; report leakage/hamming | Sinh `dataset_manifest.csv` 88.000 dòng; `mock.patch` `finalize_v1_4_dataset.load_manifest_splits` trả về record và mapping tổng hợp nhất quán; `mock.patch` `finalize_v1_4_dataset.sha256` trả checksum theo đường dẫn để phân biệt ảnh đúng và sai; report JSON tổng hợp; assert file output. Contract của loader thật được kiểm riêng trong `unit/data` | 14 |
| `relocate_v1_4_vietnamese_labels` (35) | Literal 88.000 đường dẫn duy nhất; 3 manifest split phải khớp bản chính sau relabel; 59 lớp; checksum từng ảnh; 6 thư mục nhãn Capsicum | Sinh 88.000 dòng với 3 split nhất quán và 59 nhãn (gồm 6 nhãn Capsicum), kèm thư mục nhãn, mapping CSV, metadata và hai report JSON đúng cấu trúc để đi tới cuối nhánh thành công; `mock.patch` `relocate_v1_4_vietnamese_labels.sha256` (hàm định nghĩa trong module) theo đường dẫn, trả checksum cho cả manifest nguồn và manifest trong staging; mỗi ca lỗi vi phạm đúng một bất biến | 28 |
| `prepare_v1_4_pepper` (18), `relabel_v1_4_checkpoint` (8) | Cấu trúc thư mục và nhãn cụ thể; checkpoint | CSV và ảnh tổng hợp; checkpoint giả bằng `torch.save` một dict nhỏ | 20 |
| **Tổng nhóm 1** | | | **130** (seam D5 không cần cho chỉ tiêu này) |

**Nhóm 2 và 3:**

| Nhóm | Script (thiếu) | Cách tạo fixture | Ước lượng |
|---|---|---|---|
| Xử lý rò rỉ và trùng lặp (218) | `resolve_v1_3_near_duplicate_leakage` (63), `resolve_post_resize_leakage` (47), `audit_post_resize_near_duplicates` (36), `check_post_resize_leakage` (20), `apply_hamming_near_duplicate_review` (16), `audit_near_duplicates_by_hamming` (10), `quarantine_near_duplicate_label_conflicts` (10), `build_exact_dedup_dataset` (9), `score_near_duplicate_hamming_candidates` (7) | Ảnh Pillow nhỏ tạo tạm, có hash trùng hoặc gần trùng có chủ đích | 180 |
| Còn lại (85) | `build_resized_dataset` (18), `generate_augmentation_contact_sheet` (16), `generate_v1_3_gap_evidence` (14), `apply_label_conflict_review` (11), `assign_group_ids` (9), `split_dataset_by_group` (9), `audit_dataset` (8) | `tempfile` với ảnh và CSV tổng hợp | 70 |

- Tổng ước lượng 130 + 180 + 70 = **380**. Các con số này chưa được xác minh từng nhánh. Python đạt 90% khi có ≥ 1001/1112 covered, tức B-1.3b cần ít nhất +372 nếu B-1.3a đạt +90 và Pha 3 phủ đủ 6 nhánh service.
- Bước 0 của pha phải đếm lại số nhánh đạt được thật cho từng script. Nếu tổng < 372 mà không có seam D5, dừng lại và báo người dùng kèm danh sách nhánh không đạt được, kèm lựa chọn: duyệt seam, hoặc chấp nhận Python < 90%. Không hạ phạm vi đo.
- Test có `mock.patch` hằng số vẫn phải assert output thật (file ghi ra, CSV, report) cho logic, không chỉ assert là đã được gọi.
- Giữ nguyên semantics v1.4: test chỉ quan sát, không sửa logic hay hằng số audit nếu chưa được duyệt (D5).
- `service/gsmocnn_v8.py` và `service/app.py` (6 nhánh) được phủ ở Pha 3.

## 5. Pha 2 — Component (frontend, `frontend/tests/component/`) — chỉ tiêu +300

| Mục tiêu | Thiếu | Hành vi cần phủ |
|---|---|---|
| `common/CropFilmStrip.tsx`, `CropMap.tsx`, `CropMapCanvas.tsx`, `SelectionFeedback.tsx`, `ConfidenceBar.tsx`, các loading screen, `ViewEntrance.tsx` | ~150 | Chọn/điều hướng bằng bàn phím, reduced motion, dữ liệu rỗng, biên confidence |
| `modals/LoginModal.tsx`, `NotificationsModal.tsx`, `HistoryDetailModal.tsx`, `EmailCodeForm.tsx`, `PasswordRecoveryForm.tsx`, `CameraCaptureModal.tsx`, `GoogleSignInButton.tsx`, `ReportModal.tsx` | ~150 | Validation, lỗi server, bị khóa hoặc cần 2FA, đếm ngược gửi lại mã, camera bị từ chối hoặc không có |
| `profile/*`, `agricultural-profile/*`, `components/features/GradCamViewer.tsx` (tùy D2), `home/*` | ~80 | Đổi mật khẩu, bật/tắt 2FA email, avatar, dialog lưu profile |

## 6. Pha 3 — Integration — chỉ tiêu backend +73, frontend +270, Python +6

- **Backend (`AgriVision.IntegrationTests`, Testcontainers PostgreSQL):** `GoogleAccountLogin` (23 nhánh; cần seam `IGoogleTokenValidator` theo D5 cho các nhánh token sai, thiếu `Subject`, email chưa xác minh, không phải Gmail/Workspace; tạo mới, liên kết tài khoản theo email và xung đột unique của PostgreSQL dùng DB thật; bản thân adapter Google chỉ kiểm việc truyền `Audience`); `FastApiPlantDiseasePredictor` (timeout, 4xx/5xx, JSON sai, HTTP handler giả); `ImageUploadJournal`; `CatalogContentImport`; `DbInitializer`; `CatalogImageMigration`; các repository (`PlantDisease`, `User`, `Prediction`); `UnitOfWork` (rollback); `ImageExpiryCleanup`; `R2ImageStorage` dùng S3 client giả.
- **Frontend (`frontend/tests/integration/`):** `DiagnosePage` (đủ các trạng thái lỗi và Top-3), `AppProvider` (phiên hết hạn, bị thu hồi, đăng xuất), `AgriculturalProfilesRoute`, `KnowledgeAdmin`, `PlantDiseaseManager`, `PublicCatalog`, `UserProfilePage`, `IntroPage`, `HistoryPage`, `AdminOverviewPanels`, `AdminCalendar`.
- **Python (`ai/tests/integration/`):** các nhánh lỗi HTTP còn thiếu của `service/app.py`, rollback `gsmocnn-v8` với model giả.

## 7. Pha 4 — API (`backend/tests/AgriVision.ApiTests/`) — chỉ tiêu +70

| Mục tiêu | Thiếu | Hành vi cần phủ |
|---|---|---|
| `Hubs/SessionEventsHub.cs` | 22 | Fixture SignalR qua `TestServer` với JWT và `UserSessions` seed trong PostgreSQL: thiếu JWT (401); JWT thiếu claim `sid` hoặc `NameIdentifier` (abort); session không tồn tại hoặc thuộc user khác (abort); user bị khóa (nhận `SessionRevoked` kiểu Locked); session bị thu hồi có lý do (nhận Revoked); thu hồi không lý do hoặc hết hạn (abort); session hợp lệ (giữ kết nối, nhận sự kiện khi bị thu hồi sau đó) |
| `PredictionsController.cs`, `TwoFactorController.cs`, `AuthController.cs`, `UsersController.cs`, `AdminUsersController.cs`, `AgriculturalProfilesController.cs` | 52 | Các status lỗi còn thiếu, quyền owner/Admin/Guest, Google login |
| `Program.cs` (tùy D5) | 18 | `--migrate`, `--migrate-catalog-images`, `--import-catalog-content`, `--expire-images` chạy rồi `return` trước khi khởi động HTTP, nên `WebApplicationFactory` không đi qua được. Chỉ tính khi seam tách chế độ lệnh được duyệt, kiểm bằng PostgreSQL disposable và storage giả. Chạy tiến trình con không ghi coverage vào collector, nên không tính. Nếu không có seam, chỉ tiêu là 0 |

Chỉ tiêu +70 lấy từ hub và controller (74 nhánh thiếu), không phụ thuộc `Program.cs`.

**Registry testcase (chỉ khi test mới là một ca cần báo cáo có ID; không bắt buộc với mọi test coverage):** làm theo [testcase workflow rules](../../.agents/rules/testcase_workflow_rules.md).

- Ca `dotnet`:
  1. Thêm `[Trait("ApiCase", "<key>")]` và key trong `api_manifest.json`.
  2. Thêm ca vào đúng shard `api_*.json`, với `selector` `FullyQualifiedName=...`, `source_test` và `min_trx_matches` khớp số dòng `[InlineData]`.
  3. Thêm ID vào `test-groups.json` `groups.api.case_ids`.
  4. Chạy `ApiManifestMappingTests` và `ApiManifestTests` (route parity, cần Docker), rồi checklist chung bên dưới với runner `api`.
- Không đụng hai live check `API-HEALTH-01` và `API-PRED-GUEST-01` nếu chưa có scope riêng.

**Checklist chung mỗi khi đổi registry hoặc `tools/testcase-workflow/`** (testcase workflow rules §5), chạy từ root:

```powershell
python -m compileall -q tools/testcase-workflow
python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v
python tools/testcase-workflow/workflow.py sync --dry-run
git diff --check
git status --short -- tools/testcase-workflow/
```

Sau đó chạy đúng runner của loại ca với thư mục kết quả mới cho mỗi lần chạy:

```powershell
$env:AGRIVISION_RESULT_DIR = ".cache/test-results/agri213-<pha>-<lan>"
python tools/testcase-workflow/workflow.py run api         # ca dotnet, cần Docker
python tools/testcase-workflow/workflow.py run screen      # ca vitest WEB-*
python tools/testcase-workflow/workflow.py run playwright  # ca E2E-*, cần Next.js production
```

## 8. Pha 5 — E2E (không làm tăng BC)

- Tầng E2E không được đo coverage. Pha này chỉ bổ sung hành trình quan trọng còn thiếu đã lộ ra ở các pha trước, ví dụ thông báo, 2FA email, lưu chẩn đoán vào profile. Thêm vào Playwright (`E2E-*`, ApiStub) hoặc `LIVE-*` khi cần hệ thống thật.
- Giữ `overlap = 0` giữa automated và Manual E2E. `LIVE-*` không vào `config/cases/` hay `test-groups.json`.
- Ca `playwright` mới:
  1. Thêm test vào `frontend/tests/e2e/*.spec.ts`, với tiêu đề bằng `selector` và tag `@E2E-<ID>` cùng `@P0|@P1|@P2`.
  2. Thêm ca vào `screen.json` (tab `WEB-E2E-<AREA>`), thêm ID vào `groups.playwright` và mô tả trong `docs/reports/AGRI-145/frontend_e2e_test_specification.md`.
  3. Chạy checklist chung (§7) với runner `playwright`; với ca `vitest` thì dùng runner `screen`.
- Ca `vitest` (`WEB-*`) ở Pha 2–3 nếu cần ID: `source_test` tính từ root, `selector` khớp tiêu đề `it()`, thêm ID vào `groups.screen.case_ids` và đảm bảo đường dẫn test nằm trong `groups.screen.args`.

## 9. Lịch trình và chỉ tiêu tích lũy

| Pha | Backend (covered/2198) | Frontend (covered/4060) | Python (covered/1112) |
|---|---|---|---|
| Baseline | 1774 (80.71%) | 3044 (74.98%) | 533 (47.93%) |
| Sau Pha 1 | 1871 (85.12%, +97) | 3154 (77.68%, +110) | 1003 (90.20%, +470) |
| Sau Pha 2 | — | 3454 (85.07%, +300) | — |
| Sau Pha 3 | 1944 (88.44%, +73) | 3724 (91.72%, +270) | 1009 (90.74%, +6) |
| Sau Pha 4 | 2014 (91.63%, +70) | — | — |

Phần trăm làm tròn 2 chữ số. Ngưỡng 90% tương ứng 1979/2198, 3654/4060 và 1001/1112 covered. Các số này tính với mẫu số baseline. Đo lại sau mỗi pha; nếu mẫu số thay đổi, tính lại phần còn thiếu trước khi sang pha sau.

## 10. Rủi ro

- Mẫu số tăng do code mới: đo lại theo `main` ở đầu mỗi pha.
- Test chỉ chạy qua code để tăng số: chặn bằng Codex review và TESTING.md §5.
- Flaky khi test bất đồng bộ, SignalR hay timer: dùng fake timer/barrier, không dùng sleep; chạy 3 lần (§8).
- Docker local đang không chạy: các bước Integration/API cần Docker hoặc phải dựa vào CI.
