# AGRI-213 — Staging CI/CD Pipeline · Kiểm kê kiểm thử (Unit → E2E)

- **Revision đo:** `main` @ `6a2d0d45aec450c695702ad60c3ced45d1dc344b` (2026-12-11).
- **Nguồn số liệu:**
  - Coverage và số test tự động lấy từ artifact CI run [`48695512129`](https://github.com/KayPham05/AgriAI/actions/runs/48695512129), kết quả `success`: `backend-test-results`, `frontend-coverage`, `python-coverage`, `compose-smoke-results` (bản sao ignored ở `.cache/agri213/ci/`).
  - Testcase workflow cùng SHA: run [`48695512089`](https://github.com/KayPham05/AgriAI/actions/runs/48695512089), `success`.
- **Giới hạn:** Docker local không chạy nên không đo lại tại máy. Số liệu ở đây là của CI trên SHA trên, không phải lần chạy mới. `BC` = branch coverage.

## 1. Kim tự tháp kiểm thử hiện tại

| Tầng | Thành phần | Vị trí | Số ca (nguồn) | Có tính vào BC? |
|---|---|---|---|---|
| Unit | Backend | `backend/tests/AgriVision.UnitTests/` | 287 test thực thi, 287 pass (TRX `unit.trx`); 166 `[Fact]`/`[Theory]` | Có |
| Unit | Frontend (unit, component, tooling) | `frontend/tests/{unit,component,tooling}/` | 67 file test (18 unit + 45 component + 4 tooling) | Có |
| Unit | Python | `ai/tests/unit/` | 73 test, 24 file (log CI `python-tests`) | Có |
| Unit | CI scripts | `.github/scripts/test_*.py` | 43 test | Không |
| Unit | Tool testcase workflow | `tools/testcase-workflow/tests/` | 195 test, 21 file (log `workflow-smoke`, run `48695512089`) | Không |
| Integration | Backend (PostgreSQL thật qua Testcontainers, adapter) | `backend/tests/AgriVision.IntegrationTests/` | 107 test thực thi, 107 pass; bỏ `RealCheckpoint`/`RealR2` | Có |
| Integration | Frontend (composition, network có kiểm soát) | `frontend/tests/integration/` | 21 file test | Có |
| Integration | Python FastAPI (model giả) | `ai/tests/integration/` | 16 test, 1 file | Có |
| API | Backend HTTP | `backend/tests/AgriVision.ApiTests/` | 332 test thực thi, 332 pass; 195 `[Fact]`/`[Theory]` | Có |
| API | Postman/Newman trên Compose thật | `postman/` | 182 testcase JUnit (`results.xml`, 2 iteration) | Không |
| System smoke | `compose-smoke` (FastAPI, backend, Next.js thật, checkpoint DINOv2) | `.github/workflows/ci.yml` | Các assertion shell và Python trong job; ở run này đã tải checkpoint và kiểm suy luận thật thành công | Không |
| Live contract | `API-HEALTH-01`, `API-PRED-GUEST-01` trên Compose thật | `.github/workflows/testcase-workflow.yml` (job `live-contract`) | 2 ca, đã nằm trong 86 ID `API-*` của registry | Không |
| Checkpoint | DINOv2-Base KD (CI), GSMOCNN v8 (chỉ chạy tay) | `ai/tests/checkpoint/` | Job `ai-checkpoint-tests` chỉ chạy suite DINOv2, khi `ai/**` hoặc script tải checkpoint đổi, hoặc khi chạy tay; ở run này các bước đều bị bỏ qua | Không |
| E2E UI | Playwright Test + ApiStub | `frontend/tests/e2e/` | 40 ca `E2E-*`, 7 spec | Không |
| E2E hệ thống | `LIVE-*` Python Playwright | `frontend/tests/browser/e2e/` | 13 hành trình (8 module, `LIVE-DIAGNOSIS-HEALTHY`, 4 `LIVE-CATALOG-*`); chạy tay | Không |
| Manual E2E | Checklist thủ công | `docs/reports/AGRI-145/manual_e2e_test_cases.md` | 10 ca | Không |

- Tổng Vitest trong CI: 88 file, 643 test pass.
- Registry testcase (`tools/testcase-workflow/config/cases/`) có 86 ca `API-*` và 47 ca Screen (7 `WEB-*`, 40 `E2E-*`).
- Tầng E2E, Postman và smoke không được đo coverage. BC trong tài liệu này chỉ đến từ Unit, Integration và API test.

## 2. Branch coverage hiện tại so với mục tiêu 90%

90% là ngưỡng phân tích của spec này theo yêu cầu AGRI-213. Mục tiêu dự án hiện hành là 80% mỗi thành phần; floor CI là 70% (backend), 65% (frontend), 40% (Python).

| Thành phần | BC hiện tại | Line | Floor CI | Thiếu để đạt 90% |
|---|---|---|---|---|
| Backend (gộp Unit + Integration + API) | **1774/2198 = 80.71%** | 4907/5339 = 91.91% | 70% | **+205 nhánh** |
| Frontend (`src/**`, Vitest V8) | **3044/4060 = 74.98%** | 3347/4537 = 73.77% | 65% | **+610 nhánh** |
| Python (Unit + Integration, `.coveragerc`) | **533/1112 = 47.93%** | 2171/3869 = 56.11% | 40% | **+468 nhánh** |

- Số nhánh cần thêm = `ceil(0.9 × valid) − covered`, giả định mẫu số không đổi.
- `coverage-summary.json` của frontend ghi `pct` 74.97 vì cắt bớt chữ số; 3044/4060 làm tròn là 74.98%.
- BC của từng suite backend nếu chạy riêng: Unit 40.80%, Integration 36.08%, API 65.64% (mẫu số 2314 trước khi gộp). Gate chỉ tính trên báo cáo gộp.

## 3. Khoảng trống theo thành phần

### 3.1. Backend (thiếu 424 nhánh; cần thêm 205)

| Project | BC | Thiếu |
|---|---|---|
| `AgriVision.Infrastructure` | 754/958 = 78.7% | 204 |
| `AgriVision.Application` | 797/916 = 87.0% | 119 |
| `AgriVision.API` | 216/316 = 68.4% | 100 |
| `AgriVision.Domain` | 7/8 = 87.5% | 1 |

Các file thiếu nhiều nhất (covered/valid, số nhánh thiếu):

| File | BC | Thiếu | Tầng nên bổ sung |
|---|---|---|---|
| `Application/Services/Implementations/PredictionService.cs` | 260/318 | 58 | Unit |
| `Infrastructure/Persistence/CatalogContentFile.cs` | 138/172 | 34 | Unit |
| `Infrastructure/Authentication/GoogleAccountLogin.cs` | 1/24 | 23 | Unit (fake Google validator) |
| `API/Hubs/SessionEventsHub.cs` | 0/22 | 22 | API (SignalR TestServer) |
| `API/Controllers/PredictionsController.cs` | 32/50 | 18 | API |
| `API/Program.cs` | 30/48 | 18 | API/Integration (các nhánh cấu hình) |
| `Infrastructure/Services/FastApiPlantDiseasePredictor.cs` | 58/72 | 14 | Integration (HTTP giả) |
| `Infrastructure/Persistence/ImageUploadJournal.cs` | 21/34 | 13 | Integration |
| `Infrastructure/Services/CatalogImageService.cs` | 73/86 | 13 | Unit/Integration |
| `API/Controllers/TwoFactorController.cs` | 18/30 | 12 | API |
| `Application/Services/Implementations/UserAvatarService.cs` | 60/72 | 12 | Unit |
| `Infrastructure/DependencyInjection.cs` | 14/26 | 12 | Unit (đăng ký theo cấu hình) |
| `Infrastructure/Persistence/CatalogContentImport.cs` | 138/150 | 12 | Integration |
| `Infrastructure/Persistence/DbInitializer.cs` | 1/12 | 11 | Integration |
| `API/Controllers/AuthController.cs` | 10/20 | 10 | API |

Có 2 file có nhánh nhưng chưa phủ nhánh nào: `SessionEventsHub.cs` và `AppDbContextFactory.cs`, cái sau là factory lúc design-time.

### 3.2. Frontend (thiếu 1016 nhánh; cần thêm 610)

| Nhóm | BC | Thiếu |
|---|---|---|
| `src/components/common` | 344/535 = 64.3% | 191 |
| `src/components/modals` | 182/340 = 53.5% | 158 |
| `src/features/knowledge` | 616/722 = 85.3% | 106 |
| `src/features/admin` | 420/494 = 85.0% | 74 |
| `src/views` | 307/398 = 77.1% | 91 |
| `src/providers` | 168/230 = 73.0% | 62 |
| `src/utils` (chủ yếu `validation.ts`, `gradcam.ts`) | 6/81 = 7.4% | 75 |
| `src/hooks` | 36/55 = 65.5% | 19 |
| `src/components/profile` | 100/148 = 67.6% | 48 |
| `src/components/agricultural-profile` | 112/148 = 75.7% | 36 |
| `src/components/features` (`GradCamViewer.tsx`) | 0/34 | 34 |
| `src/services` | 314/356 | 42 |

Các file thiếu nhiều nhất: `CropFilmStrip.tsx` (15/91, thiếu 76), `DiagnosePage.tsx` (169/221, thiếu 52), `AppProvider.tsx` (133/184, thiếu 51), `validation.ts` (0/49), `LoginModal.tsx` (76/124, thiếu 48), `GradCamViewer.tsx` (0/34), `KnowledgeAdmin.tsx` (131/160, thiếu 29), `gradcam.ts` (0/26), `PasswordChangeForm.tsx` (39/64, thiếu 25), `CropMap.tsx` (41/66, thiếu 25), `AgriculturalProfilesRoute.tsx` (74/98, thiếu 24), `NotificationsModal.tsx` (8/31, thiếu 23), `useAdminRail.ts` (7/27, thiếu 20).

- Số liệu theo file lấy từ `coverage-summary.json`. File Cobertura V8 chỉ ghi 2156 trong 4060 nhánh ở cấp dòng, nên không dùng nó để phân tích theo file.
- **Nghi là mã không dùng (cần xác minh trước khi lập plan test):** tìm trong `src/` không thấy chỗ nào import `src/utils/validation.ts` (49 nhánh), `src/utils/gradcam.ts` (26) hay `SeverityModule.tsx` (12). `features/diseases/*` (4 nhánh) chỉ được import từ `tests/helpers/AppHarness.tsx`. Tổng cộng 91 nhánh (87 + 4), chưa nhánh nào được phủ.

### 3.3. Python (thiếu 579 nhánh; cần thêm 468)

| Nhóm | BC | Thiếu |
|---|---|---|
| `ai/tasks/agri_21/scripts` (script dataset offline) | 390/856 = 45.6% | 466 |
| Root `ai/` (`train.py`, `evaluate.py`, `predict.py`) | 26/86 = 30.2% | 60 |
| `ai/data` | 44/64 = 68.8% | 20 |
| `ai/networks` | 3/16 = 18.8% | 13 |
| `ai/utils` | 23/36 = 63.9% | 13 |
| `ai/service` | 44/50 = 88.0% | 6 |
| `ai/configs` | 3/4 = 75.0% | 1 |

- Có 12 file chưa phủ nhánh nào, phần lớn là script dataset `agri_21` (ví dụ `build_v1_4_dataset.py`, `finalize_v1_3_dataset.py`, `audit_post_resize_near_duplicates.py`), cùng `evaluate.py` và `networks/convnext.py`.
- **Ràng buộc toán học:** kể cả khi phủ đủ 113 nhánh thiếu ngoài `tasks/agri_21`, BC Python chỉ đạt (533 + 113)/1112 = 58.1%. Muốn đạt 90% thì bắt buộc phải test script offline `agri_21`, hoặc phải có quyết định đã được duyệt về phạm vi đo coverage. TESTING.md §11 cấm âm thầm loại trừ code để xanh.

## 4. Nhận xét chất lượng (không tính vào BC)

- Tầng E2E đã có 40 ca dùng stub và 13 hành trình live. Nhưng E2E/LIVE không được đo coverage, nên chỉ thêm test ở các tầng này sẽ không làm tăng BC.
- Ở backend, suite API phủ nhiều nhất (65.64% khi chạy riêng), còn Unit và Integration riêng lẻ đều dưới 41%. Nhiều nhánh lỗi chỉ được phủ qua HTTP, nên việc chẩn đoán phụ thuộc vào tầng cao.
- Ở run này, các bước của `ai-checkpoint-tests` bị bỏ qua vì không có thay đổi liên quan, nên không có bằng chứng từ suite checkpoint chuyên dụng cho SHA này. Bằng chứng suy luận thật duy nhất là từ `compose-smoke`, gồm một ảnh cà chua và một ảnh bị từ chối.
- Tool testcase workflow, live contract và Postman không được đo coverage.
