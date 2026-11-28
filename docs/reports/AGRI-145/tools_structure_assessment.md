# AGRI-145 — Đánh giá tổ chức mã nguồn `tools/` và lộ trình chống phình file

- **Ngày lập:** `2026-11-28 14:46 +07:00`
- **Phạm vi khảo sát:** Toàn bộ thư mục [tools/testcase-workflow](../../../tools/testcase-workflow), đối chiếu với [directory_structure.md](../../../.agents/rules/directory_structure.md) và [testcase-workflow.yml](../../../.github/workflows/testcase-workflow.yml).
- **Bối cảnh:** Trong đợt mở rộng 10 ca API (`AGRI-145`), `test_sheets_sync.py` tăng từ `569` lên `988` dòng và phải tách ra `test_api_expansion_sync.py` (`800` dòng), trong khi `test_workflow.py` đã đạt `908` dòng. Báo cáo này phân tích hiện trạng, chỉ ra nguyên nhân gốc, đề xuất cấu trúc đích theo từng giai đoạn và thiết lập bộ quy tắc chống phình file dài hạn.
- **Nguồn đo đạc:** Thống kê trực tiếp file và phân tích Python AST trên toàn bộ `tools/testcase-workflow/*.py` và `tools/testcase-workflow/config/*` tại thời điểm `2026-11-28` (không dùng số ước lượng).

---

## 1. Hiện trạng tổ chức mã nguồn trong `tools/`

Hiện tại `tools/` chỉ có một công cụ là `tools/testcase-workflow/`, gồm **22 file Python**, **6 file JSON** trong `config/` (trong đó `state.json` được `.gitignore`), `README.md` và `requirements.txt`.

### 1.1. Tổng quan phân bổ dung lượng

| Nhóm | Số file | Tổng số dòng | File lớn nhất | Nhận xét nhanh |
| --- | ---: | ---: | --- | --- |
| **CLI entrypoints** | 3 | `290` | `workflow.py` (`161` dòng) | Mỏng, vai trò rõ ràng |
| **Runtime modules** | 9 | `2,851` | `sheets_summary.py` (`438` dòng) | Phân tách trách nhiệm tương đối đều (`124–438` dòng) |
| **Test suites (`test_*.py`)** | 10 | **`4,543`** | `test_workflow.py` (`908` dòng) | **Điểm phình chính** (`59.1%` tổng dòng Python; 5 file > `550` dòng) |
| **Tracked config (`config/*.json`)** | 5 | `1,443` | `cases.json` (`1,260` dòng) | `cases.json` chiếm `87.3%` cấu hình tracked |
| **Gitignored runtime state** | 1 | `5,281` | `state.json` (`279.3 KB`) | Nằm lẫn trong `config/` dù là dữ liệu sinh khi chạy |

### 1.2. Chi tiết từng file Python (đo bằng AST)

#### A. CLI & Runtime (`12` file — `3,141` dòng)

| File | Số dòng | Hàm top-level | Class chính | Vai trò |
| --- | ---: | ---: | --- | --- |
| [sheets_summary.py](../../../tools/testcase-workflow/sheets_summary.py) | `438` | 8 (`411` dòng) | — | Tổng hợp dashboard (`Report`, `Report bug`, `Overview`), bảo toàn dòng ngoài registry |
| [sheets_client.py](../../../tools/testcase-workflow/sheets_client.py) | `404` | 1 (`2` dòng) | `SheetsClient` (`381` dòng, 21 method) | HTTP client Google Sheets API, retry, cache metadata/locale, snapshot |
| [runner_reports.py](../../../tools/testcase-workflow/runner_reports.py) | `393` | 13 (`349` dòng) | `PlaywrightCoverageError` | Parse `.trx`, Vitest JSON, Playwright JSON, `min_trx_matches` |
| [sheets_rows.py](../../../tools/testcase-workflow/sheets_rows.py) | `363` | 11 (`321` dòng) | — | Upsert dòng chi tiết, validate schema, chuyển tab `[Moved]` |
| [sheets_sync.py](../../../tools/testcase-workflow/sheets_sync.py) | `339` | 5 (`308` dòng) | — | Điều phối `sync`, journal recovery, deprecation, gọi dashboard |
| [case_runners.py](../../../tools/testcase-workflow/case_runners.py) | `318` | 10 (`270` dòng) | — | Chạy `run_group`, `run_case`, `run_all` (`.NET`, Vitest, Playwright, HTTP) |
| [registry_state.py](../../../tools/testcase-workflow/registry_state.py) | `275` | 17 (`189` dòng) | `CaseResult` | Load config, diff registry, Git baseline, khóa file & lưu `state.json` |
| [sheets_formulas.py](../../../tools/testcase-workflow/sheets_formulas.py) | `197` | 7 (`172` dòng) | — | Sinh công thức locale-aware (`,` / `;`) và dải ô mở |
| [workflow.py](../../../tools/testcase-workflow/workflow.py) | `161` | 1 (`49` dòng) | — | CLI entrypoint + re-export tương thích |
| [http_checks.py](../../../tools/testcase-workflow/http_checks.py) | `124` | 5 (`99` dòng) | — | Adapter live HTTP (`/api/health`, guest prediction) |
| [validate_results.py](../../../tools/testcase-workflow/validate_results.py) | `90` | 3 (`68` dòng) | — | CLI kiểm định artifact kết quả trên CI |
| [verify_publish_revision.py](../../../tools/testcase-workflow/verify_publish_revision.py) | `39` | 1 (`24` dòng) | — | CLI chặn rerun cũ ghi đè `main` trước khi publish Sheets |

#### B. Test suites (`10` file — `4,543` dòng, `121` test)

| File | Số dòng | Số test | Helper / Harness nội tuyến | Trạng thái kích thước |
| --- | ---: | ---: | --- | --- |
| [test_workflow.py](../../../tools/testcase-workflow/test_workflow.py) | **`908`** | 28 | 13 hàm top-level (`L38–L404`, **`367` dòng**) parse mã nguồn C# | Quá tải — gộp 4 nhóm trách nhiệm |
| [test_api_expansion_sync.py](../../../tools/testcase-workflow/test_api_expansion_sync.py) | **`800`** | 4 | 11 hàm (`165` dòng) + `ApiExpansionHarness` (`L243–L533`, **`291` dòng**) | Quá tải — ~`67%` là scaffolding/harness |
| [test_case_runners.py](../../../tools/testcase-workflow/test_case_runners.py) | **`610`** | 17 | Không có helper tách riêng; 2 nhóm test dài (`307` dòng chỉ cho TRX/Vitest parse) | Vượt ngưỡng khuyến nghị |
| [test_sheets_sync.py](../../../tools/testcase-workflow/test_sheets_sync.py) | `577` | 6 | `SyncSnapshotFixture` + **3** `FakeSyncClient` lồng trong method | Sát trần sau khi tách |
| [test_sheets_summary.py](../../../tools/testcase-workflow/test_sheets_summary.py) | `554` | 15 | `SummaryClientFixture` + **7** subclass (`FakeClient`×6, `EnUsClient`×1) | Nhiều boilerplate giả lập |
| [test_sheets_client.py](../../../tools/testcase-workflow/test_sheets_client.py) | `436` | 22 | 2 class `Response` nội tuyến | Hợp lý |
| [test_sheets_rows.py](../../../tools/testcase-workflow/test_sheets_rows.py) | `390` | 16 | **9** class `FakeClient` định nghĩa lặp lại trong các method | Lặp fake client cao |
| [test_browser_reports.py](../../../tools/testcase-workflow/test_browser_reports.py) | `144` | 6 | — | Gọn |
| [test_http_checks.py](../../../tools/testcase-workflow/test_http_checks.py) | `80` | 3 | `HttpResponse` (`2` dòng) | Gọn |
| [test_verify_publish_revision.py](../../../tools/testcase-workflow/test_verify_publish_revision.py) | `44` | 4 | — | Gọn |

#### C. Cấu hình `config/` (`6` file)

| File | Số dòng | Kích thước | Trạng thái Git | Ghi chú |
| --- | ---: | ---: | --- | --- |
| [cases.json](../../../tools/testcase-workflow/config/cases.json) | `1,260` | `76.1 KB` | Tracked | `57` testcase (`14` API + `42` Screen + `1` Viewpoint; trung bình ~`22` dòng/ca) |
| [test-groups.json](../../../tools/testcase-workflow/config/test-groups.json) | `118` | `2.7 KB` | Tracked | Mapping nhóm `api`, `screen`, `playwright` |
| [sheets.json](../../../tools/testcase-workflow/config/sheets.json) | `54` | `4.4 KB` | Tracked | Cấu hình layout 3 Google Spreadsheets |
| [naming-rules.json](../../../tools/testcase-workflow/config/naming-rules.json) | `6` | `0.2 KB` | Tracked | Quy ước mã ID và độ dài tab |
| [runtime.json](../../../tools/testcase-workflow/config/runtime.json) | `5` | `0.2 KB` | Tracked | Đường dẫn runtime mặc định |
| `state.json` | `5,281` | `279.3 KB` | Ignored | Snapshot/kết quả chạy cục bộ, đang nằm chung trong `config/` |

### 1.3. Đánh giá điểm mạnh của hiện trạng

- Đợt refactor Level 2 trước đó của `AGRI-145` đã giải quyết rất tốt nút thắt ở **code runtime**: không còn file production > `450` dòng, `workflow.py` đã rút gọn về `161` dòng.
- Quy ước tên file bám theo domain (`sheets_*`, `runner_reports`, `case_runners`) giúp đọc nhanh vai trò mà không cần mở file.
- Toàn bộ suite hiện chạy rất nhanh (`121` test trong ~`2.1s`), không phụ thuộc mạng hay Docker.

---

## 2. Phân tích 4 nguyên nhân gốc gây phình file

### Nguyên nhân 1 — Cấu trúc thư mục phẳng, chưa áp dụng chuẩn `tests/` + `helpers/` của repo
- `ai/` và `frontend/` đã chuẩn hóa cấu trúc tập trung (`ai/tests/`, `frontend/tests/{unit,component,integration,tooling}/` và `frontend/tests/helpers/`) theo [directory_structure.md](../../../.agents/rules/directory_structure.md).
- Ngược lại, `tools/` **chưa có mục quy định trong `directory_structure.md`**, nên toàn bộ 22 file Python (CLI + thư viện + test) nằm phẳng chung một thư mục. Khi số file tăng, không có vị trí chuẩn để đặt helper dùng chung cho test → lập trình viên có xu hướng nhồi helper ngay đầu file `test_*.py`.

### Nguyên nhân 2 — Nhân bản 4 bộ giả lập Google Sheets riêng rẽ (`20` class fake)
- Do không có `tests/helpers/fake_sheets.py` dùng chung, mỗi file test lại tự viết mô phỏng Google Sheets API theo cách riêng:
  - `test_sheets_rows.py`: **9** class `FakeClient` lồng trong từng test method.
  - `test_sheets_summary.py`: `SummaryClientFixture` + **7** subclass (`FakeClient`×6, `EnUsClient`×1).
  - `test_sheets_sync.py`: `SyncSnapshotFixture` + **3** `FakeSyncClient`.
  - `test_api_expansion_sync.py`: `ApiExpansionHarness` (`291` dòng, `13` method) + `11` hàm hỗ trợ (`165` dòng).
- Hệ quả trực tiếp: riêng 4 file test Sheets đã chiếm **`2,321` dòng** (`51%` toàn bộ test suite). Trong `test_api_expansion_sync.py`, **67% số dòng (`~535/800`) là scaffolding**, chỉ **33% (`261` dòng)** là 4 test case thực sự. Mỗi khi `SheetsClient` thêm 1 method mới (như `spreadsheet_locale` hay `batch_requests` invalidation), phải cập nhật rải rác ở nhiều fake client khác nhau.

### Nguyên nhân 3 — File test gộp nhiều trục trách nhiệm không cùng tốc độ thay đổi
- **`test_workflow.py` (`908` dòng):** đang gộp 4 trục độc lập:
  1. Mini-parser phân tích mã nguồn C# (`L38–L404`, `367` dòng) + bộ test parser (`L525–L623`, `99` dòng) → riêng trục này đã chiếm **`466` dòng (`51.3%`)**.
  2. Hợp đồng cấu hình & CI YAML (`cases.json`, `test-groups.json`, `overlap = 0` với Manual E2E, `testcase-workflow.yml`).
  3. CLI, validator artifact (`validate_results.py`), khóa file chạy song song và mốc Git (`load_previous_cases_from_git`).
  4. Tiện ích che giấu secret (`redaction`) và cắt tên tab.
- **`test_case_runners.py` (`610` dòng):** gộp test **parser định dạng báo cáo** (`runner_reports.py`: TRX exact FQN, `min_trx_matches`, Vitest JSON — riêng 4 test `L160–L466` dài `307` dòng) chung với test **điều phối chạy tiến trình** (`case_runners.py`: `run_group`, `run_case`, `run_all`, missing/stale report).

### Nguyên nhân 4 — Tập trung dữ liệu registry vào 1 file JSON và đặt chung runtime state
- `config/cases.json` hiện `1,260` dòng cho `57` ca. Với mật độ ~`22` dòng/ca, khi mở rộng lên `150–200` ca trên cả API/Screen/Viewpoint, file sẽ đạt `3,300–4,400` dòng → khó review diff và dễ xung đột merge giữa các PR làm tính năng khác nhau.
- `config/state.json` (`279 KB`, gitignored) là trạng thái sinh ra lúc chạy nhưng lại lưu trong `config/`, làm mờ ranh giới giữa **declarative config** (track trên Git) và **runtime cache** (tạm thời, nên thuộc `.cache/`).

---

## 3. Phương án tổ chức mục tiêu

### 3.1. Cấu trúc thư mục đích

Nguyên tắc thiết kế: **giữ nguyên 3 CLI entrypoint mỏng ở root** (`workflow.py`, `validate_results.py`, `verify_publish_revision.py`) để không phá bất kỳ lệnh nào trong [.github/workflows/testcase-workflow.yml](../../../.github/workflows/testcase-workflow.yml) hay tài liệu hướng dẫn.

```text
tools/testcase-workflow/
├── README.md
├── requirements.txt
├── workflow.py                      # CLI entrypoint mỏng (giữ nguyên đường dẫn CI)
├── validate_results.py              # CLI entrypoint mỏng
├── verify_publish_revision.py       # CLI entrypoint mỏng
├── config/
│   ├── naming-rules.json
│   ├── runtime.json                 # trỏ state_file mặc định sang .cache/testcase-workflow/state.json (GĐ 3)
│   ├── sheets.json
│   ├── test-groups.json
│   └── cases/                       # (GĐ 3) tách từ cases.json
│       ├── api.json                 # các ca API-*
│       ├── screen.json              # các ca WEB-* và E2E-*
│       └── viewpoint.json           # các mục VP-*
├── tcworkflow/                      # (GĐ 2) package nội bộ, tách rõ theo domain
│   ├── __init__.py                  # thuần stdlib (không eager-import sheets/third-party)
│   ├── registry/                    # toàn bộ subpackage registry thuần stdlib (phục vụ CI không pip install)
│   │   ├── __init__.py
│   │   ├── loader.py                # đọc config/cases (hỗ trợ cả file đơn & thư mục), schema guard
│   │   ├── results.py               # tách logic validate_results() ra khỏi CLI validate_results.py
│   │   └── state.py                 # CaseResult, diff registry, Git baseline, file lock, state I/O
│   ├── runners/
│   │   ├── __init__.py
│   │   ├── executors.py             # tách từ case_runners.py
│   │   ├── reports.py               # tách từ runner_reports.py
│   │   └── http_checks.py           # chuyển từ http_checks.py
│   └── sheets/
│       ├── __init__.py
│       ├── client.py                # chuyển từ sheets_client.py
│       ├── formulas.py              # chuyển từ sheets_formulas.py
│       ├── rows.py                  # chuyển từ sheets_rows.py
│       ├── summary.py               # chuyển từ sheets_summary.py
│       └── sync.py                  # chuyển từ sheets_sync.py
└── tests/                           # (GĐ 1) tách toàn bộ test + helper dùng chung
    ├── __init__.py                  # để `unittest discover -s tools/testcase-workflow` vẫn tự chạy
    ├── helpers/
    │   ├── __init__.py
    │   ├── fake_sheets.py           # 1 InMemorySheetsClient chuẩn thay cho 4 bản lặp
    │   ├── fixtures.py              # builder workbook 57 ca, Manual E2E, snapshot, formula eval
    │   └── csharp_selector.py       # chuyển 13 hàm parse C# (367 dòng) từ test_workflow.py
    ├── test_cli_workflow.py         # CLI, dry-run, lock, Git baseline, validate_results (~260 dòng)
    ├── test_config_contracts.py     # schema JSON, CI YAML, overlap=0, size guard (~230 dòng)
    ├── test_selector_guards.py      # kiểm selector C#/Vitest/Playwright (~180 dòng)
    ├── test_runner_reports.py       # tách từ test_case_runners.py: TRX/Vitest/Playwright parser (~320 dòng)
    ├── test_case_runners.py         # giữ phần điều phối run_group/run_case/run_all (~290 dòng)
    ├── test_browser_reports.py      # (~144 dòng)
    ├── test_http_checks.py          # (~80 dòng)
    ├── test_verify_publish_revision.py # (~44 dòng)
    ├── test_sheets_client.py        # (~436 dòng)
    ├── test_sheets_rows.py          # rút gọn nhờ dùng fake_sheets.py (~260 dòng)
    ├── test_sheets_summary.py       # rút gọn nhờ dùng fake_sheets.py (~360 dòng)
    ├── test_sheets_sync.py          # rút gọn nhờ dùng fake_sheets.py (~380 dòng)
    └── test_api_expansion_sync.py   # chỉ giữ 4 test + assertion nhờ dùng helpers (~260 dòng)
```

### 3.2. Sơ đồ phụ thuộc import một chiều

```mermaid
flowchart LR
  CLI["CLI Entrypoints (workflow.py, validate_results.py, verify_publish_revision.py)"]
  RUN["tcworkflow.runners (executors, reports, http_checks)"]
  SYNC["tcworkflow.sheets (sync, summary, rows, formulas, client)"]
  REG["tcworkflow.registry (loader, results, state)"]
  TESTS["tests/ (test_*.py + tests/helpers/)"]

  CLI --> RUN
  CLI --> SYNC
  CLI --> REG
  RUN --> REG
  SYNC --> REG
  TESTS --> CLI
  TESTS --> RUN
  TESTS --> SYNC
  TESTS --> REG
```

- **Quy tắc chiều import:** `CLI → runners / sheets → registry`; tuyệt đối không để `tcworkflow/*` import ngược từ `tests/` hoặc `CLI` (tách hàm `validate_results()` từ CLI `validate_results.py` vào `tcworkflow/registry/results.py` để xóa nhánh import ngược hiện hữu ở `registry_state.py:18`).
- **Ràng buộc stdlib cho `tcworkflow.registry`:** Job CI `test-result-summary` trong [testcase-workflow.yml](../../../.github/workflows/testcase-workflow.yml#L206-L228) chạy `validate_results.py` **không có bước `pip install -r requirements.txt`**. Do đó `tcworkflow/__init__.py` và toàn bộ `tcworkflow/registry/*` chỉ được dùng thư viện chuẩn Python (không eager-import `tcworkflow.sheets` / `requests` / `google-auth`).
- **Lưu ý tên package:** Thư mục `tools/testcase-workflow` chứa dấu gạch ngang (`-`) nên không thể dùng làm tên package Python trực tiếp; đặt package nội bộ `tcworkflow/` bên trong giúp mọi script chạy `python tools/testcase-workflow/workflow.py` import trực tiếp `from tcworkflow.sheets import ...` mà không cần sửa `PYTHONPATH`.

---

## 4. Lộ trình thực hiện qua 4 giai đoạn

> **Khuyến nghị thời điểm:** Không gộp đợt refactor cấu trúc này vào PR mở rộng 10 ca API hiện tại của `AGRI-145` (để giữ diff review rõ ràng và hoàn tất publish 57 ca lên Sheets trước). Nên tách thành nhánh/PR refactor độc lập ngay sau khi merge phần mở rộng API vào `main`.

### Giai đoạn 1 — Dọn `tests/`, rút `tests/helpers/` và tách file test quá dài *(Ưu tiên cao nhất)*
- **Mục tiêu:** Giải quyết ngay `100%` vấn đề phình file hiện tại mà **không đụng một dòng nào vào logic runtime**.
- **Công việc cụ thể:**
  1. Tạo `tools/testcase-workflow/tests/__init__.py` và `tools/testcase-workflow/tests/helpers/`.
  2. Dời toàn bộ 10 file `test_*.py` vào `tests/`. Kiểm chứng lệnh CI nguyên bản `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v` tự thu đủ toàn bộ test.
  3. Rút 13 hàm phân tích mã nguồn C# (`L38–L404` trong `test_workflow.py`) sang `tests/helpers/csharp_selector.py`.
  4. Tách `test_workflow.py` (`908` dòng) thành 3 file chuyên biệt:
     - `tests/test_cli_workflow.py`
     - `tests/test_config_contracts.py`
     - `tests/test_selector_guards.py`
  5. Hợp nhất phần lõi giả lập Google Sheets về `tests/helpers/fake_sheets.py` và `tests/helpers/fixtures.py` (chuyển từng file một để giữ diff nhỏ). **Tránh tạo "god mock":** `InMemorySheetsClient` chỉ giữ mô phỏng spreadsheet stateful chuẩn + hook/callback inject lỗi gọn nhẹ (`<= 350` dòng); các stub đặc thù `5–10` dòng ở `test_sheets_rows.py` kế thừa/override trực tiếp thay vì nhồi nhiều cờ cấu hình vào `fake_sheets.py`.
  6. Tách `test_case_runners.py` (`610` dòng) thành `tests/test_runner_reports.py` (TRX/Vitest/Playwright parser) và `tests/test_case_runners.py` (runner orchestration).
- **Rủi ro:** Thấp (chỉ chạm test; cần giữ đúng `sys.path` và cập nhật `Path(__file__).resolve().parents[2]` → `.parents[3]` khi test lùi xuống `tests/`).
- **Cổng nghiệm thu (Exit gate):**
  - `python -m compileall -q tools/testcase-workflow` exit `0`.
  - `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v` đạt số lượng test **>= 121** (không rớt test nào sau khi tách).
  - Không còn file `test_*.py` nào vượt ngưỡng cứng `550` dòng (khớp Bảng 5.2; các file tách mới đạt mục tiêu Soft `<= 400` dòng và không file helper nào `> 450` dòng).

### Giai đoạn 2 — Đóng gói module runtime vào `tcworkflow/{registry,runners,sheets}/`
- **Mục tiêu:** Xóa tình trạng 12 file nằm phẳng ở root, dọn tiền tố tên file lặp (`sheets_*`) và đảm bảo import một chiều sạch.
- **Công việc cụ thể:**
  1. Tạo package `tcworkflow/` với 3 subpackage `registry/`, `runners/`, `sheets/`. Giữ `tcworkflow/__init__.py` và toàn bộ `tcworkflow/registry/*` **thuần stdlib** (không kéo `requests`/`google-auth`).
  2. Tách logic `validate_results()` sang `tcworkflow/registry/results.py` để xóa nhánh import ngược `registry_state.py → validate_results.py`, biến `validate_results.py` ở root thành CLI wrapper mỏng.
  3. Dời cơ học từng nhóm module: `registry` trước → `sheets` → `runners`. Rà soát và cập nhật toàn bộ `Path(__file__).resolve().parents[...]` ở code runtime (đặc biệt `ROOT = Path(__file__).resolve().parents[2]` tại `registry_state.py:20` khi dời sâu thêm 2 cấp vào `tcworkflow/registry/state.py` cần đổi thành `.parents[4]` hoặc hàm tìm repo root an toàn).
  4. Giữ nguyên 3 CLI entrypoint ở root (`workflow.py`, `validate_results.py`, `verify_publish_revision.py`). Sau khi toàn bộ `tests/` chuyển sang import trực tiếp từ `tcworkflow.*`, rà lại và rút gọn các re-export tương thích không còn caller ngoài trong `workflow.py` (hiện chiếm ~`95/161` dòng) để duy trì ngân sách `<= 150` dòng (Soft) / `<= 200` dòng (Hard).
  5. Tách `registry_state.py` (`275` dòng) thành `loader.py` (đọc/validate config) và `state.py` (state/lock/Git baseline) để sẵn sàng cho Giai đoạn 3.
  6. Cập nhật đường dẫn import và mục tiêu `unittest.mock.patch` trong `tests/`.
- **Rủi ro:** Trung bình (dễ sót `parents[2]` ở runtime hoặc `patch("module.symbol")` khi đổi namespace — khắc phục bằng chạy full unittest sau từng subpackage được dời).
- **Cổng nghiệm thu:**
  - Chạy nguyên bộ lệnh CI tại [testcase-workflow.yml](../../../.github/workflows/testcase-workflow.yml) mà **không cần đổi CLI path**: `compileall`, `unittest discover`, `workflow.py sync --dry-run` (JSON output khớp 100% baseline 57 ca), `validate_results.py`, `verify_publish_revision.py`.
  - Xác nhận `validate_results.py` và `tcworkflow.registry` chạy được trong môi trường Python thuần stdlib (mô phỏng job `test-result-summary` không chạy `pip install`).
  - Chạy thử `workflow.py run screen` từ cả repo root lẫn thư mục `frontend/`.

### Giai đoạn 3 — Tách dữ liệu `config/cases.json` & di chuyển `state.json` *(Khi mở rộng > 80–100 ca)*
- **Mục tiêu:** Tránh xung đột merge trên file JSON hàng nghìn dòng và tách bạch config nguồn với cache runtime.
- **Công việc cụ thể:**
  1. Nâng cấp `load_cases(path)` trong `tcworkflow/registry/loader.py`:
     - Nếu `path` là file (ví dụ `cases.json` hoặc fixture tạm): giữ nguyên cách đọc hiện tại.
     - Nếu `path` là thư mục (ví dụ `config/cases/`): đọc tất cả `*.json` theo thứ tự tên file, gộp danh sách `cases` và chặn trùng `id` giữa các file.
  2. Tách `config/cases.json` (`1,260` dòng) thành `config/cases/api.json`, `config/cases/screen.json`, `config/cases/viewpoint.json`.
  3. Cập nhật `validate_results.py --expected-cases` dùng chung `load_cases(path)` từ `tcworkflow/registry/loader.py` (tránh lỗi `IsADirectoryError` do `read_text()` hiện tại) và cập nhật `load_previous_cases_from_git()`:
     - Hỗ trợ đọc `git ls-tree` trên `tools/testcase-workflow/config/cases/*.json` với fallback đọc `cases.json` đơn ở commit lịch sử trước khi tách.
     - Cập nhật nhánh local `git diff` từ file đơn sang thư mục `tools/testcase-workflow/config/cases` (và xử lý cả file `.json` mới untracked chưa `git add`).
  4. Bổ sung trường `state_file` vào `config/runtime.json` trỏ mặc định sang `.cache/testcase-workflow/state.json`, nối logic đọc/resolve theo `ROOT` trong `tcworkflow/registry/state.py` (thay thế hardcode `STATE = CONFIG / "state.json"` hiện tại), và **bắt buộc gọi `path.parent.mkdir(parents=True, exist_ok=True)` trong cả `write_json_atomic()` lẫn `state_lock()`** để không nổ `FileNotFoundError` trên máy mới clone hoặc CI runner sạch (giữ `.gitignore` cho cả 2 đường dẫn).
- **Rủi ro:** Trung bình–cao ở nhánh đọc lịch sử Git (`load_previous_cases_from_git` cần đọc được cả commit cũ dùng `cases.json` đơn lẫn commit mới dùng `config/cases/*.json`) và thao tác ghi state vào thư mục `.cache/` chưa tồn tại.
- **Cổng nghiệm thu:**
  - Bổ sung fixture Git repo chuyển tiếp từ `cases.json` đơn → `config/cases/*.json` xác nhận deprecation detection không mất ca cũ; bổ sung test tạo mới `.cache/.../state.json` khi thư mục `.cache/` chưa tồn tại.
  - `workflow.py sync --dry-run` cho diff bằng 0 so với trước khi tách (`57` ca, `0` add/update/deprecated), `validate_results.py --expected-cases tools/testcase-workflow/config/cases` pass xanh.
  - Kiểm tra `overlap = 0` giữa Automated E2E và Manual E2E vẫn nguyên vẹn.

### Giai đoạn 4 — Chuẩn hóa quy tắc & bật guardrail tự động
- **Mục tiêu:** Đảm bảo cấu trúc mới không bị phá vỡ âm thầm ở các PR tiếp theo.
- **Công việc cụ thể:**
  1. Cập nhật [.agents/rules/directory_structure.md](../../../.agents/rules/directory_structure.md): chèn mục **Section 5: Rules for `tools/`**, đẩy mục `Pre-commit checklist` hiện tại xuống **Section 6**, đồng thời cập nhật dòng mô tả đầu file (`ai/`, `frontend/`, `tools/` and `docs/`) và sơ đồ cây ở `Section 1`.
  2. Thêm test kiểm tra cấu trúc vào `tests/test_config_contracts.py` (chi tiết tại Mục 5.3).
  3. Cập nhật [tools/testcase-workflow/README.md](../../../tools/testcase-workflow/README.md) phản ánh cây thư mục mới.
- **Rủi ro:** Rất thấp.
- **Cổng nghiệm thu:** Test guardrail chạy trong `workflow-smoke` CI pass xanh; thử đặt file giả vi phạm ở root hoặc vượt ngưỡng dòng bị bắt đúng lỗi.

### Tóm tắt bảng tiến độ các giai đoạn

| Giai đoạn | Trọng tâm | Tác động đến CI YAML | Mức rủi ro | Hiệu quả giảm phình file |
| --- | --- | --- | --- | --- |
| **GĐ 1** | `tests/` + `tests/helpers/` + tách `test_workflow.py` & `test_case_runners.py` | **Không cần sửa** | Thấp | **Rất cao** (giảm `test_workflow.py` `908→~260`, `test_api_expansion_sync.py` `800→~260`) |
| **GĐ 2** | Package `tcworkflow/{registry,runners,sheets}/`, giữ 3 CLI ở root | **Không cần sửa** | Trung bình | **Trung bình–cao** (xóa 9 file phẳng ở root, ranh giới domain rõ) |
| **GĐ 3** | Tách `config/cases/*.json` + dời `state.json` ra `.cache/` | Cập nhật 1 cờ `--expected-cases` | Trung bình–cao | **Cao về dài hạn** (chống phình & xung đột merge khi > 100 ca) |
| **GĐ 4** | Quy chuẩn hóa `directory_structure.md` + test guardrail | **Không cần sửa** | Rất thấp | **Bền vững** (chặn tái phình tự động qua CI) |

---

## 5. Bộ quy tắc tổ chức và chống phình file dài hạn

Các quy tắc dưới đây đề xuất đưa trực tiếp vào mục `tools/` mới của [.agents/rules/directory_structure.md](../../../.agents/rules/directory_structure.md).

### 5.1. Quy tắc đặt vị trí file trong `tools/<tool-name>/`

1. **Root của mỗi tool chỉ chứa:**
   - CLI entrypoints mỏng (`<= 200` dòng mỗi file, chỉ làm parse args + gọi hàm điều phối).
   - File mô tả/phụ thuộc (`README.md`, `requirements.txt`).
   - Thư mục con chuẩn: `config/`, `<package>/`, `tests/`.
2. **Cấm đặt `test_*.py` ở root tool** sau Giai đoạn 1; mọi test phải nằm trong `tests/` (có `__init__.py` để `unittest discover` tự nhận).
3. **Cấm định nghĩa fixture/fake client lớn trực tiếp trong file test:** mọi class giả lập (như `InMemorySheetsClient`), builder dữ liệu hoặc parser phụ trợ dùng cho test phải đặt trong `tests/helpers/`.
4. **Cấm lưu file sinh tự động lúc chạy (cache, report, `state.json`) vào `config/`** (áp dụng từ Giai đoạn 3); `config/` chỉ chứa cấu hình nguồn được track trên Git.
5. **Tách biệt tuyệt đối Automated E2E và Manual E2E (`overlap = 0`):** giữ nguyên nguyên tắc hiện hành của repo; fixture kiểm tra bảo toàn Manual E2E chỉ đọc/mô phỏng cấu trúc tab `Manual E2E`, không bao giờ đăng ký Manual ID vào `config/cases*` hay `test-groups.json`.

### 5.2. Ngưỡng kích thước file & quy tắc kích hoạt tách (Trigger rules)

| Loại file | Ngưỡng mục tiêu (Soft) | Ngưỡng cứng phải tách (Hard) | Hành động bắt buộc khi vượt ngưỡng |
| --- | ---: | ---: | --- |
| CLI entrypoint (`workflow.py`, ...) | `<= 150` dòng | `200` dòng | Đẩy business logic xuống `<package>/` |
| Module runtime (`tcworkflow/**/*.py`) | `<= 350` dòng | `450` dòng | Tách theo trách nhiệm con (ví dụ: parsing vs orchestration, read vs write) |
| File test (`tests/test_*.py`) | `<= 400` dòng | `550` dòng | Tách theo chủ đề kiểm thử hoặc đẩy scaffolding sang `tests/helpers/` |
| Helper test (`tests/helpers/*.py`) | `<= 350` dòng | `450` dòng | Tách theo miền giả lập (`fake_sheets.py`, `fixtures.py`, `csharp_selector.py`) |
| File config JSON (`config/cases/*.json`) | `<= 600` dòng (~`25–30` ca) | `1,000` dòng | Tách theo domain/module chức năng (`api_auth.json`, `api_predictions.json`, ...) |

#### Quy tắc "3 dấu hiệu tách sớm" (áp dụng khi code review)
Dù chưa chạm ngưỡng cứng, cần tách ngay nếu xuất hiện một trong 3 dấu hiệu:
1. **Quy tắc 2 nơi / 60 dòng cho test helper:** một class fake/harness vượt `60` dòng hoặc có logic tương tự xuất hiện ở `>= 2` file test → chuyển vào `tests/helpers/`.
2. **Quy tắc tỷ lệ scaffolding:** phần dựng dữ liệu/giả lập chiếm `> 40%` tổng số dòng của một file `test_*.py` → tách phần dựng fixture ra `tests/helpers/`.
3. **Quy tắc đa lý do thay đổi:** một file test phải sửa vì `>= 2` thay đổi không liên quan (ví dụ: đổi cấu trúc CLI và đổi parser C# cùng chạm `test_workflow.py`) → tách file theo trục trách nhiệm.

### 5.3. Guardrail tự động đề xuất trong `tests/test_config_contracts.py`

Thêm 2 test kiểm tra tĩnh siêu nhẹ (~`25` dòng, chạy trong `< 5ms` ở mỗi lượt `workflow-smoke`):
1. **`test_tools_layout_has_no_root_test_files`:** khẳng định không có file `test_*.py` nằm trực tiếp ở `tools/testcase-workflow/` ngoài thư mục `tests/`.
2. **`test_python_files_stay_within_size_budget`:** kiểm tra mọi file `*.py` trong `tools/testcase-workflow/` đều không vượt ngưỡng cứng (`450` dòng với runtime, `550` dòng với `test_*.py`, `450` dòng với `tests/helpers/*.py`), cho phép một danh sách `ALLOWLIST` tường minh có ghi lý do/Jira key nếu có ngoại lệ tạm thời.

---

## 6. Rủi ro & điểm cần chú ý khi triển khai

1. **Tương thích `unittest discover` của CI:** [.github/workflows/testcase-workflow.yml](../../../.github/workflows/testcase-workflow.yml#L32) đang chạy `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v`. Để lệnh này tự quét vào `tests/` mà không cần sửa YAML, thư mục `tools/testcase-workflow/tests/` **bắt buộc** phải có `__init__.py`.
2. **Đường dẫn tương đối `__file__` / `parents[...]` ở cả runtime và tests:**
   - Trong `tests/`: mọi `Path(__file__).resolve().parent` trỏ về `tools/testcase-workflow` cần lên `.parent.parent` và `parents[2]` (như `test_workflow.py:11`) cần lên `parents[3]` (gom vào hằng số `REPO_ROOT`, `WORKFLOW_DIR` trong `tests/helpers/__init__.py`).
   - Trong runtime (GĐ 2): `registry_state.py:20` đang dùng `ROOT = Path(__file__).resolve().parents[2]` — khi chuyển sâu thêm 2 cấp vào `tcworkflow/registry/state.py` phải cập nhật lên `.parents[4]` (hoặc tìm repo root qua marker `.git`/`tools/testcase-workflow`) để tránh trỏ sai `CONFIG`/`STATE`/`git`.
3. **Biên giới stdlib cho job CI `test-result-summary`:** [.github/workflows/testcase-workflow.yml](../../../.github/workflows/testcase-workflow.yml#L206-L228) gọi `validate_results.py` mà **không chạy `pip install -r requirements.txt`**. Sau GĐ 2, `tcworkflow/__init__.py` và `tcworkflow/registry/*` tuyệt đối không được import thư viện ngoài ở top-level.
4. **Namespace của `unittest.mock.patch`:** Khi dời module ở Giai đoạn 2 (`sheets_sync.py` → `tcworkflow/sheets/sync.py`), các lệnh `patch("sheets_sync....")` phải chuyển sang `patch("tcworkflow.sheets.sync....")` và xác minh từng bước một để tránh test pass giả do patch sai namespace.
5. **Tạo thư mục `.cache/`, đọc cấu hình trong test & tương thích ngược lịch sử Git ở Giai đoạn 3:**
   - `write_json_atomic()` và `state_lock()` phải gọi `path.parent.mkdir(parents=True, exist_ok=True)` trước khi mở file `.lock`/`.tmp` vì `.cache/testcase-workflow/` không tồn tại sẵn trên Git.
   - Khi nối `state_file` qua `config/runtime.json`, giữ cơ chế `STATE` (hoặc `get_state_path()`) dễ patch để không gãy các lệnh `patch("...STATE", ...)` hiện hữu trong `test_sheets_sync.py` (`L426`, `L482`).
   - Chuyển 7 chỗ đọc trực tiếp `cases.json` bằng `.read_text()` trong `test_workflow.py` (`L467, 478, 501, 626, 675, 842`; cùng assertion `--expected-cases` ở `L491`) và `test_api_expansion_sync.py` (`L656`) sang dùng `load_cases()`.
   - Trước khi tách `cases.json` thành thư mục `config/cases/`, `load_previous_cases_from_git()` phải đọc được cả 2 bố cục (và đổi `git diff` pathspec sang thư mục) để commit đầu tiên ngay sau đợt tách không hiểu nhầm toàn bộ 57 ca cũ là `Deprecated`.
6. **Tách bạch với công việc đang mở của `AGRI-145`:** Báo cáo này là tài liệu phân tích & thiết kế lộ trình; chưa sửa code runtime, chưa chạy lại Docker/CI và chưa ghi live Google Sheets.
