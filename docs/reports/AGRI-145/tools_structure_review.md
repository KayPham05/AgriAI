# AGRI-145 — Review độc lập sau triển khai refactor cấu trúc `tools/` (GĐ 1 → GĐ 4)

- **Ngày review:** `2026-11-28 22:36 +07:00`
- **Nhánh khảo sát:** `AGRI-145-testcase-design-demo` (working tree cục bộ trên Windows, Python 3.15; không sửa code runtime, không ghi live Google Sheets, không commit/push).
- **Tài liệu đối chiếu:** [tools_structure_assessment.md](tools_structure_assessment.md) · [tools_structure_verification.md](tools_structure_verification.md) · [AGRI-145-testcase-workflow.md](../../task-logs/AGRI-145/AGRI-145-testcase-workflow.md) · [directory_structure.md](../../../.agents/rules/directory_structure.md) · [testcase-workflow.yml](../../../.github/workflows/testcase-workflow.yml).
- **Kết luận tại thời điểm review 22:36:** **PASS — `0 P0`, `0 P1`, `2 P2` nhỏ, `2 P3` ghi chú.** Số liệu trong Mục 1–3 là lịch sử của lượt review ban đầu.
- **Cập nhật (2026-11-29 00:00 +07:00):** Đóng F1–F3 và validation catalogue; người dùng yêu cầu commit local. Windows chạy lại **149/149**; source khớp bản Linux/Python 3.12 **149/149** ngày 28/11. Giữ nguyên F4; không push/PR/ghi Sheets. Bằng chứng mới tại Mục 7.

---

## 1. Kết quả kiểm chứng độc lập trên mã nguồn thực tế

| Hạng mục kiểm tra | Lệnh / Phương pháp kiểm tra độc lập | Kết quả đo thực tế | Trạng thái |
| --- | --- | --- | --- |
| **Biên dịch cú pháp** | `python -m compileall -q tools/testcase-workflow` | Exit `0` | **PASS** |
| **Suite kiểm thử CI gốc** | `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v` | **`131/131` pass** (`0` fail, `0` error, `0` skip) | **PASS** |
| **Dry-run idempotent** | `python tools/testcase-workflow/workflow.py sync --dry-run` | Exit `0`, **`57` ca** (`47` unchanged / `10` add / `0` deprecated) | **PASS** |
| **Ngân sách kích thước `*.py`** | Đo trực tiếp `splitlines()` trên toàn bộ `40` file Python | CLI max `68/200`, runtime max `438/450`, helper max `382/450`, `fake_sheets.py` `212/350`, test max `436/550`; `0` file `test_*.py` ở root | **PASS** |
| **Ngân sách `config/*.json`** | Đo trực tiếp `splitlines()` trên `7` file JSON tracked | `api.json` `395`, `screen.json` `854`, `viewpoint.json` `19` (tất cả `<= 1,000`) | **PASS** |
| **Biên giới thuần stdlib (`-S`)** | `python -S` import `validate_results`, `tcworkflow.registry.{loader,results,state}` + phân tích AST | `stdlib_import_ok=True, cases=57`; `0` import third-party, `0` import ngược `tcworkflow → CLI/tests` | **PASS** |
| **`.gitignore` cho `state.json`** | `git check-ignore -v tools/testcase-workflow/config/state.json .cache/testcase-workflow/state.json` | Khớp `.gitignore:141` (đường dẫn cũ) và `.gitignore:79` (`/.cache/`) | **PASS** |
| **Đồng bộ tài liệu & tasklog** | Đọc trực tiếp `directory_structure.md`, `tools/testcase-workflow/README.md`, `AGRI-145-testcase-workflow.md` | Section 5 `Rules for tools/`, Section 6 `Pre-commit checklist`, đủ 4 mốc tasklog GĐ 1→4 | **PASS** |
| **Định dạng diff** | `git diff --check` | Exit `0`, không lỗi khoảng trắng | **PASS** |

---

## 2. Danh sách Finding chi tiết

### Finding F1 — `[P2]` `load_cases()` chấp nhận thư mục rỗng im lặng và `validate_results.py` chưa bắt lỗi I/O cho `--expected-cases`

- **Vị trí:**
  - [tcworkflow/registry/loader.py](../../../tools/testcase-workflow/tcworkflow/registry/loader.py#L66-L69)
  - [validate_results.py](../../../tools/testcase-workflow/validate_results.py#L20-L26)
- **Hiện trạng:**
  - `load_cases(path)` khi nhận `source.is_dir()` mà không có file `*.json` nào sẽ có `paths = []` và trả về `[]` im lặng thay vì báo lỗi. Nếu truyền một thư mục rỗng vào `validate_results.py --expected-cases <empty_dir>`, tập `expected` sẽ không được bổ sung ID nào và có thể pass giả.
  - `validate_results.py` chỉ bắt `except ValueError` ở dòng 25, nên nếu truyền `--expected-cases` trỏ tới đường dẫn không tồn tại hoặc file JSON lỗi cú pháp thì CLI sẽ ném traceback thô (`FileNotFoundError` / `json.JSONDecodeError`) thay vì thoát gọn qua `parser.error(...)`.
- **Đề xuất khắc phục:**
  1. Trong `tcworkflow/registry/loader.py:load_cases()`, thêm kiểm tra `if source.is_dir() and not paths: raise ValueError(f"no case JSON files found under {source}")`.
  2. Trong `validate_results.py:main()`, mở rộng `except (ValueError, OSError, json.JSONDecodeError) as error: parser.error(str(error))`.
  3. Bổ sung 2 test tương ứng trong `tests/test_registry_loader.py`.

---

### Finding F2 — `[P2]` Lệch nhỏ giữa mã nguồn và sơ đồ phụ thuộc Mục 3.2 (`runners → sheets`)

- **Vị trí:**
  - [tcworkflow/runners/executors.py](../../../tools/testcase-workflow/tcworkflow/runners/executors.py#L17) (gọi tại [L316](../../../tools/testcase-workflow/tcworkflow/runners/executors.py#L316))
  - [workflow.py](../../../tools/testcase-workflow/workflow.py#L50-L51)
  - [tools_structure_assessment.md](tools_structure_assessment.md#L170-L189)
- **Hiện trạng:**
  - Sơ đồ phụ thuộc Mục 3.2 mô tả 2 nhánh song song `CLI → runners → registry` và `CLI → sheets → registry` (không có cạnh `runners → sheets`).
  - Thực tế `tcworkflow/runners/executors.py:17` vẫn `import tcworkflow.sheets.sync as sheets_sync` để gọi `sheets_sync.sync(False, write_sheets)` ở cuối `run_all()`. Nhánh này không gây vòng lặp import (`sheets` không import `runners`), nhưng làm `runners` phụ thuộc trực tiếp vào `sheets` (kéo theo các phụ thuộc của tầng Sheets khi import `executors`).
- **Đề xuất khắc phục (chọn 1 trong 2):**
  - *(Ưu tiên)* Đẩy lời gọi `sync(False, args.sheets)` của lệnh `run-all` lên CLI entrypoint `workflow.py` (hoặc truyền callback `on_complete`), giữ `tcworkflow/runners/` tách hoàn toàn khỏi `tcworkflow/sheets/`.
  - *(Hoặc)* Nếu giữ `run_all()` tự điều phối cả `sync`, cập nhật bổ sung cạnh `RUN --> SYNC` trong sơ đồ Mục 3.2 của [tools_structure_assessment.md](tools_structure_assessment.md#L170-L189) để tài liệu khớp mã nguồn.

---

### Finding F3 — `[P3]` Thứ tự `sys.path.insert` dư thừa và độ phủ guardrail tự động

- **Vị trí:**
  - [tests/test_config_contracts.py](../../../tools/testcase-workflow/tests/test_config_contracts.py#L1-L34)
  - [tests/test_registry_loader.py](../../../tools/testcase-workflow/tests/test_registry_loader.py#L66-L87)
  - [config/cases/screen.json](../../../tools/testcase-workflow/config/cases/screen.json) (`854` dòng)
- **Hiện trạng:**
  1. Trong `tests/test_config_contracts.py`, dòng 1 (`from tcworkflow.registry.loader import load_cases`) và dòng 10 chạy **trước** `sys.path.insert(0, str(WORKFLOW.parent))` ở dòng 13 — làm dòng 12–13 trở thành code thừa (vẫn pass dưới `unittest discover -s tools/testcase-workflow`, nhưng chạy trực tiếp file lẻ sẽ lỗi ở dòng 1).
  2. Guardrail tự động `test_python_files_stay_within_size_budget` mới khóa các file `*.py`, chưa tự kiểm ngưỡng cứng `1,000` dòng cho `config/cases/*.json`. Hiện `config/cases/screen.json` đã ở mức **`854` dòng** (vượt ngưỡng Soft `600` và chỉ cách ngưỡng Hard `1,000` khoảng `6–7` ca Screen nữa).
  3. Test `python -S` trong `tests/test_registry_loader.py` kiểm chứng `validate_results.py` (`loader.py` + `results.py`), chưa import đồng thời `tcworkflow.registry.state` trong cùng subprocess (dù kiểm tra độc lập xác nhận `state.py` hiện đạt thuần stdlib).
- **Đề xuất khắc phục:**
  - Dọn bỏ `WORKFLOW` / `sys.path.insert` thừa (hoặc đưa lên trước lệnh import) trong `tests/test_config_contracts.py`.
  - Cân nhắc thêm kiểm ngưỡng `<= 1,000` dòng cho `config/cases/*.json` và bổ sung `import tcworkflow.registry.state` vào kiểm tra `python -S`.

---

### Finding F4 — `[P3]` Ghi chú tương thích chuỗi lịch sử & phạm vi nhánh PR

- **Vị trí:**
  - [tcworkflow/sheets/rows.py](../../../tools/testcase-workflow/tcworkflow/sheets/rows.py#L14) và [tcworkflow/sheets/sync.py](../../../tools/testcase-workflow/tcworkflow/sheets/sync.py#L339)
  - Working tree nhánh `AGRI-145-testcase-design-demo`
- **Hiện trạng:**
  1. Chuỗi `"Removed from cases.json; historical row retained."` vẫn nhắc tên file cũ `cases.json`. Đây là hành vi **nên giữ nguyên** để không làm lệch chuỗi kiểm tra `[Deprecated]` so với các dòng đã xuất bản trước đây trên Google Sheets và fixture hồi quy.
  2. Working tree hiện đang chứa đồng thời cả đợt mở rộng `10` ca API (`AGRI-145`) và đợt refactor cấu trúc 4 giai đoạn.
- **Đề xuất:** Giữ nguyên chuỗi `DEPRECATED_CASE_NOTICE` (ghi nhận rõ chủ đích tương thích ngược); trước khi đẩy PR cần chốt tách riêng hay gộp PR theo quy trình nhóm, đồng thời chạy lại CI Ubuntu (`.github/workflows/testcase-workflow.yml`) và fresh `AgriVision.ApiTests` trên Docker đối với commit cuối cùng.

---

## 3. Tóm tắt khuyến nghị hành động

| Mức độ | Mã | Hành động đề xuất | Bắt buộc trước merge? |
| --- | --- | --- | --- |
| **P2** | F1 | Chặn thư mục rỗng trong `load_cases()` và bắt `OSError`/`JSONDecodeError` ở `validate_results.py` | Nên làm (~4 dòng + 2 test) |
| **P2** | F2 | Tách `run_all` gọi `sync` lên `workflow.py` hoặc cập nhật cạnh `RUN --> SYNC` trong sơ đồ Mục 3.2 | Nên làm để khớp 100% thiết kế |
| **P3** | F3 | Dọn `sys.path.insert` thừa ở `test_config_contracts.py`; mở rộng guard cho `config/cases/*.json` & `state.py` (`-S`) | Tùy chọn |
| **P3** | F4 | Giữ chuỗi `DEPRECATED_CASE_NOTICE`; tách/chốt nhánh PR sạch & chạy CI Ubuntu + Docker API tests | Theo quy trình PR |

<a id="p2-p3-resolution"></a>

## 4. Khắc phục P2/P3 và kiểm chứng [2026-11-28 23:03 +07:00]

| Finding | Trạng thái hiện tại | Thay đổi / bằng chứng |
|---|---|---|
| F1 · P2, catalogue rỗng/I/O | **Resolved** ở commit local `fd04355` | `load_cases()` từ chối thư mục không có JSON và catalogue không có case. Validator bắt ValueError/OSError, exit 2 gọn. JSONDecodeError vốn là ValueError, nên nhận định traceback JSON trong review ban đầu được đính chính; test malformed JSON xác nhận không traceback. |
| F2 · P2, runners phụ thuộc Sheets | **Resolved** trong working tree local | Bỏ import/call Sheets khỏi `tcworkflow/runners/executors.py`. `run_all(guest_image, health_url, guest_url)` chỉ chạy đủ nhóm/case rồi trả bool. `workflow.py` gọi `sync(False, args.sheets)` sau runner, sau đó exit 1 nếu có ca thất bại. Giữ nguyên CLI flags, thứ tự sync và việc tiếp tục thu kết quả khi nhóm/case khác fail. Sơ đồ hai nhánh tại assessment nay khớp code, không cần thêm cạnh trái thiết kế. |
| F3 · P3, bootstrap và guardrail | **Resolved** | Bỏ sys/WORKFLOW/sys.path.insert thừa trong `test_config_contracts.py`. Thêm guard `config/cases/*.json <= 1000` và test tạm chấp nhận đúng 1000 / bắt 1001 dòng; tắt guard thử nghiệm khiến negative test fail đúng. Kiểm `python -S` hiện import **loader/results/state** đồng thời và cấm dependency dịch vụ/third-party, đã được bổ sung ở `tests/test_validator_catalogue_errors.py` từ lượt trước. |
| F4 · P3, chuỗi lịch sử / release scope | **Compatibility preserved; release held** | Giữ nguyên `DEPRECATED_CASE_NOTICE` và test hồi quy. Nhánh mới đã tách từ main; các commit trước vẫn chỉ local. CI GitHub/review/merge/publish không thực hiện theo lựa chọn người dùng; đây là công việc phát hành còn lại, không phải lỗi code được bỏ qua. |

### Kiểm chứng mới

- `python -m compileall -q tools/testcase-workflow`: exit **0**.
- Windows/Python 3.15 full discovery: **146/146**, **8.663s**, 0 fail/error/skip.
- Linux/Python 3.12 full discovery: **146/146**, **1.101s**, 0 fail/error/skip; container elapsed **18.036s**. Image pin `python@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016`, snapshot tracked-only cùng overlay đúng 6 file sửa, không mount credentials/cache/state. Đây là local Linux smoke, không phải GitHub Actions.
- Regression P2 quan sát red trước sửa (**5 subcase fail**): subprocess `-S` không thể import runners khi chặn Sheets; CLI chưa nhận đúng tham số, chưa gọi sync và chưa truyền failure bool. Sau sửa, import guard pass; CLI success/failure × có/không `--sheets` giữ đúng thứ tự/exit; runner thực vẫn gọi đủ **3** nhóm và **2** live case khi có lỗi.
- P3 negative proof: JSON 1000 dòng pass, 1001 dòng fail đúng tên file/ngưỡng; monkeypatch vô hiệu hóa guard làm test âm fail. Fixture chỉ nằm trong thư mục tạm và đã được dọn.
- Đủ **141/141** test method trước lượt này được giữ, thêm **5** test mới; không skip/disable. Toàn bộ **57** case chuẩn hóa và stdout dry-run khớp nguyên baseline: **47 unchanged / 10 add / 0 deprecated**; overlap Automated/Manual **0** qua contract test.
- Đo trực tiếp **45** file Python / **7** JSON: max **438/854** dòng; CLI `workflow.py` **71**, `executors.py` **315**, `test_config_contracts.py` **219**, test mới **74** dòng. Hard budgets đều pass; AST của mọi runner không còn import Sheets. Snapshot Linux khớp toàn bộ **52** file Python/JSON hiện hành.

Bằng chứng raw nằm ở `.cache/tools_structure_followup_20261128/` (Windows/Linux logs, snapshot source, dry-run, bảng dòng), và `.cache/api_expansion_recheck_20261128/p2_p3_json_guard_mutation.log` (negative proof). Chỉ source/config/test/doc trong phạm vi được sửa; không đổi nội dung cases JSON, dữ liệu/mô hình, chuỗi deprecation hay CI YAML. Không stage/commit/push mới, không ghi Sheets trong lượt P2/P3 này.

<a id="f1-f3-closure"></a>

## 5. Đóng F1–F3 theo checklist [2026-11-28 23:12 +07:00]

| Yêu cầu | Trạng thái / bằng chứng hiện hành |
|---|---|
| F1 · Chặn thư mục không có `*.json` | **Closed** — `tcworkflow/registry/loader.py:load_cases()` raise ValueError khi không có paths; còn chặn cả catalogue `cases=[]`. Test trực tiếp `test_load_cases_rejects_a_directory_without_case_json_files` ở **`tests/test_registry_loader.py`** kiểm thư mục chỉ chứa `notes.txt`, không có JSON. |
| F1 · Bắt lỗi CLI qua `parser.error(...)` | **Closed** — `validate_results.py:main()` ghi rõ tuple `(OSError, json.JSONDecodeError, ValueError)` theo checklist và gọi `parser.error(str(error))`. JSONDecodeError là ValueError nhưng được nêu tường minh theo yêu cầu. Test CLI trong **`test_registry_loader.py`** kiểm thư mục rỗng, catalogue rỗng, file thiếu và JSON lỗi cú pháp: exit **2**, stderr có `error:`, không traceback, không stdout Passed giả. |
| F2 · Runners tách khỏi Sheets | **Closed** — mọi module `tcworkflow/runners/*.py` không import Sheets; `run_all()` chỉ chạy các nhóm/case và trả bool. CLI `workflow.py` gọi `sync(False, args.sheets)` sau runner rồi exit 1 nếu kết quả fail. Test giữ đúng thứ tự/flag, failure propagation và không bỏ qua nhóm/live case; subprocess `-S` chặn import Sheets vẫn import được runners. |
| F3 · Bootstrap thừa | **Closed** — `tests/test_config_contracts.py` không còn `sys`, `WORKFLOW` hoặc `sys.path.insert`; giữ đúng lệnh discovery chuẩn. |
| F3 · JSON size guard | **Closed** — guard tự động kiểm `config/cases/*.json <= 1000`; test tạm xác nhận **1000 pass / 1001 fail**. Kiểm chứng âm vô hiệu hóa guard làm test fail đã được lưu ở lượt trước; full suite lượt này chạy lại cả hai test. |
| F3 · `python -S` có state trong đúng file test | **Closed** — chuyển nguyên hai test catalogue/stdlib từ `test_validator_catalogue_errors.py` vào **`tests/test_registry_loader.py`**, không xóa test case. Script `-S` chứa trực tiếp **`import tcworkflow.registry.state`** và import guard cấm Sheets/runners/third-party; test file riêng cũ được bỏ sau khi chuyển. |
| F4 · Tương thích và an toàn | **Preserved** — owning file `tcworkflow/sheets/rows.py` khớp HEAD, nên `DEPRECATED_CASE_NOTICE` giữ nguyên. Byte state local và repository HEAD không đổi sau nghiệm thu; không chạy live sync, không stage/commit/push. |

### Kết quả chạy mới

- `python -m compileall -q tools/testcase-workflow`: **exit 0**.
- `python -m unittest discover -s tools/testcase-workflow -p 'test_*.py' -v`: **147/147**, **7.188s**, **0 fail/error/skip**. Đủ **146** method cũ được giữ; bổ sung **1** test trực tiếp loader, hai test catalogue/stdlib chỉ chuyển file.
- `python tools/testcase-workflow/workflow.py sync --dry-run`: **exit 0**, stdout khớp toàn bộ baseline ban đầu, gồm thứ tự: **57** ca, **47 unchanged / 10 add / 0 deprecated**. Không ghi state; không thay dữ liệu 57 testcase.
- `python -S` import **loader/results/state**: **PASS**, đọc được **57** ca, không kéo Sheets/runners/google/requests. Cùng kiểm chứng nằm trong full suite tại đúng file yêu cầu.
- `git diff --check`: **exit 0**. Đã xử lý dòng trống EOF phát hiện khi chuyển test, không để lại cảnh báo whitespace. Đo **44** Python / **7** JSON; max **438/854** dòng; `test_registry_loader.py` **188** dòng, toàn bộ hard budgets pass.

Raw evidence: ignored `.cache/tools_structure_closure_20261128/` (`compileall.log`, `unittest.log`, `dry_run.log`, `diff_check.log`, `metrics.json`). Các kết quả Linux **146/146** và API ở mục/lượt trước giữ nguyên bằng chứng lịch sử, không được trình bày như fresh run của checklist **147** test này. Trong phạm vi F1–F3 không còn hạng mục code/test chưa xử lý; phát hành GitHub/Sheets tiếp tục ngoài lượt này theo giới hạn người dùng.

<a id="catalogue-shape-validation"></a>

## 6. Validation cấu trúc JSON và nghiệm thu local [2026-11-28 23:50 +07:00]

### Thiếu sót tìm thêm khi đánh giá mở rộng

Checklist F1–F3 trước đó đã đóng, nhưng loader vẫn giả định JSON đúng cấu trúc.
Các đầu vào `{}`, `{"cases": null}` hoặc case thiếu `id` gây KeyError/TypeError
và traceback CLI; ID rỗng hoặc không phải chuỗi còn có thể được chấp nhận.
Đây là thiếu sót mới của đường đọc catalogue, không phải bằng chứng các test cũ đã bao phủ hết validation.

- **Sửa:** `normalize_case()` từ chối entry không phải object và ID thiếu/null/sai kiểu/rỗng/whitespace. `load_cases()` kiểm đối tượng gốc có `cases` là list, thêm tên file và vị trí case (đánh số từ 1) cho lỗi entry. Lỗi trở thành ValueError để CLI hiện `error:` và exit **2**, không traceback hay JSON Passed. Duplicate check dùng chung, vẫn chặn trùng ID giữa các file; không thêm dependency.
- **Test trước sửa:** Hai regression mới trong `tests/test_registry_loader.py` tái hiện lỗi thật (red log: **52 failures, 1 error**). CLI kiểm **23** dạng catalogue/entry sai, mỗi dạng chạy cả đường file lẫn thư mục (**46** subprocess `-S`); test trực tiếp normalizer kiểm ID thiếu, null, số, bool, list, object và chuỗi rỗng/whitespace. Sau sửa, suite registry **12/12** pass.
- **Windows/Python 3.15 mới:** `python -m compileall -q tools/testcase-workflow` exit **0**; discovery chuẩn `-v` **149/149**, **15.227s**, 0 fail/error/skip. Giữ đủ **147** test của lượt trước, thêm **2** regression; test chuyển file được giữ nguyên.
- **Linux/Python 3.12 mới:** discovery **149/149**, **2.816s**, 0 fail/error/skip; compile, dry-run **57** ca / **0** deprecated và stdlib registry `-S` pass. Container dùng image pin ở Mục 4, snapshot source hiện tại chỉ đọc; đối chiếu SHA-256 khớp toàn bộ **51** Python/JSON files. Không mount Git metadata, ignored cache/state hoặc credentials. Đây là smoke local, không phải GitHub Actions.
- **Bất biến:** stdout Windows khớp nguyên baseline **47 unchanged / 10 add / 0 deprecated**; 57 case sau chuẩn hóa bằng normalizer tại HEAD khớp source hiện tại, các file case JSON và owning file `DEPRECATED_CASE_NOTICE` không đổi. **44** Python / **7** JSON, max **438/854** dòng; loader **100**, registry test **236** dòng, hard budgets pass; `git diff --check` sạch.

### Phạm vi sẵn sàng và nợ bảo trì

Các lỗi validation vừa tái hiện và checklist cấu trúc cũ đã được xử lý ở local.
Các hàm Sheets dài, module state có nhiều trách nhiệm và dependency qua biến
toàn cục vẫn là nợ bảo trì đã nhận diện; không có bằng chứng chúng gây regression
trong lượt này. Giữ chúng cho các thay đổi hành vi có phạm vi riêng, tránh mở rộng
đợt sửa chỉ để chia thêm file. Validation ở đây bảo vệ cấu trúc catalogue và các
trường bắt buộc hiện có, không tuyên bố là một JSON Schema đầy đủ cho mọi metadata tùy chọn.

Bằng chứng: ignored `.cache/commit_readiness_20261128/catalogue_{red,green}.log`
và `final/{compileall,tests,linux_tests,dry_run}.log`, `metrics.json`,
`source_hashes.json`. API **3 × 294/294** ở review API là bằng chứng của lượt
trước, không chạy lại backend cho thay đổi Python này. Chưa stage/commit/push,
chưa chạy GitHub CI/review/merge/publish, không ghi live Sheets.

**Kiểm tra commit local cuối:** Gitleaks không phát hiện secret trong **14** file
sửa/mới và **2** commit local; file test bị xóa chỉ là chuyển nguyên test sang
registry suite. Commitlint pass với message mẫu
`fix(testcase): AGRI-145 close workflow review gaps`; index vẫn rỗng.
Đã xác nhận đủ **147** method trước lượt sửa và **51** Python/JSON files vẫn
khớp snapshot vừa chạy trên cả hai hệ điều hành. Source/test/doc hiện đủ điều
kiện tạo commit local; nợ bảo trì và các bước release còn lại được ghi rõ ở trên.
Raw scan/commitlint logs nằm cùng thư mục `final/` nêu trên; không stage hay tạo commit để kiểm tra hook.

<a id="local-commit-verification"></a>

## 7. Nghiệm thu trước commit local [2026-11-29 00:00 +07:00]

Người dùng yêu cầu commit theo rule repo; quyền này chỉ áp dụng commit local,
không cấp quyền push/PR/publish. Phạm vi là đóng các finding của workflow đã
refactor: biên runner/Sheets, validation catalogue, guard JSON và regression/docs.

- Chạy mới compileall exit **0**, full unittest Windows **149/149** (**15.213s**, 0 fail/error/skip) và sync dry-run exit **0**, stdout khớp nguyên baseline **57** ca (**47 unchanged / 10 add / 0 deprecated**).
- SHA-256 của **51** Python/JSON files khớp snapshot đã nghiệm thu Linux/Python 3.12 tại Mục 6 ngày 28/11 (**149/149**); không chạy lại Linux hoặc backend API trong bước commit vì source không thay đổi.
- Report/tasklog được cập nhật theo quyền commit mới; các mục lịch sử không ghi Sheets/stage/commit của lượt trước được giữ nguyên bối cảnh. Raw log mới ở ignored `.cache/commit_readiness_20261128/commit/{compileall,tests,dry_run}.log`.
- Dùng commit message `fix(testcase): AGRI-145 close workflow review gaps`; hooks Gitleaks và commitlint được giữ bật. CI GitHub/review/merge/publish vẫn chưa thực hiện.
