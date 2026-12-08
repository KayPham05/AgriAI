# AGRI-145 — Nghiệm thu bug reporting

> **Đã gác (2026-12-08).** Bug Log `AA:AS`, công thức `REDUCE`/`INDIRECT` và mốc publish `AL1:AM2` đã gác theo S6 ([đặc tả](bug_reporting_spec.md), quyết định D17 trong [kế hoạch](../../plans/AGRI-145-bug-reporting-plan.md#6-mâu-thuẫn-thiếu-bằng-chứng-và-điểm-cần-quyết-định)). Code tương ứng không còn trên nhánh; tài liệu này chỉ giữ làm lịch sử. Mọi số liệu dưới đây là dữ liệu mô phỏng trên hai workbook thử.

## Phạm vi

Hai workbook thử dùng dữ liệu mô phỏng và ghi bằng service account. Workbook API có tab [Report bug](https://docs.google.com/spreadsheets/d/1TPcXWfFylpDRq9VL-ePde9uUO8DSYbh3JA4rm4vwAAI/edit#gid=0) và workbook Screen có tab [Report](https://docs.google.com/spreadsheets/d/1VNbmjRYIvkiBsVNcQNfDiMMzIkekytcdIYHaJpaFwsM/edit#gid=0). Cấu hình dùng để nghiệm thu chỉ áp dụng cho hai đích thử. Dữ liệu mô phỏng không phải bug sản phẩm đã xác nhận hoặc kết quả CI mới.

## Kết quả ngày 02/12/2026

| Phạm vi | Kết quả |
|---|---|
| Guard sao chép và chèn dòng | Sync tạo tab Screen từ mẫu thật của workbook thử. Vùng `AA:AS` của tab mới trống, Bug Log của tab nguồn và `Manual E2E` giữ nguyên qua readback. Công thức mảng, bảng nguồn và link vẫn đúng sau khi thêm dòng trước `Total`. |
| Mốc publish | Đọc lại 7 testcase mô phỏng, gồm 3 API và 4 Screen. Khi cố ý đổi trạng thái `API-QA-01` sau ghi, sync báo lệch, cả hai workbook giữ mốc cũ và dấu chưa xác nhận. Chạy lại khôi phục trạng thái, chốt hai mốc và đọc lại snapshot với `pending=[]`. |
| Bằng chứng và tổng hợp | Screen đếm 8 mã đã xác nhận và 1 mã `Chưa xác minh`. Hai dòng cùng mã tra chung trạng thái hồ sơ gốc. Thử đóng rồi mở lại hồ sơ API và xác nhận Screen giữ nhóm theo dõi, với link tới đúng `gid` và vùng gốc. Thêm tên tab không tồn tại cho thấy lỗi nguồn hiện trên dashboard. |
| Cục bộ | 165/165 unittest đạt. Hai fixture bổ sung kiểm lỗi đặt dấu Screen trước ghi và lỗi sau khi cập nhật dashboard API. Lượt bị gián đoạn giữ mốc cũ cùng journal, lần chạy lại xóa `pending`. `compileall`, `git diff --check` và `sync --dry-run` với 128 testcase đạt. |
| Diễn tập Vitest cục bộ | `WEB-PRED-01` cho kết quả `Failed` khi chèn assertion có chủ đích trong bản sao testcase, rồi `Passed` trên nguồn chuẩn. JSON Vitest giữ thông báo lỗi. Validator trả `1 → 0` và script của `testcase-gate` trả `1 → 0` khi cấp kết quả job mô phỏng. |
| GitHub Actions đã có | Artifact `testcase-frontend-results` của PR #92, run `46779419770`, có `WEB-PRED-01=Passed` và một match Vitest. Job checkout SHA `7389e4c085125f363e1964089b0864b02a6fee66`. `testcase-gate` thành công và `sheets-sync` skipped. Đây là bằng chứng lịch sử của ca sẽ dùng, chưa có lượt fail → sửa → retest cho thay đổi này. [Run PR #92](https://github.com/KayPham05/AgriAI/actions/runs/46779419770) |

Trên Draft PR thử, giữ nguyên tên và đường dẫn testcase `WEB-PRED-01`, thêm assertion fail có thông báo `AGRI-145 CI drill fixture` vào đầu khối kiểm kỳ vọng đầu tiên. Đọc artifact `testcase-frontend-results`, đối chiếu `test-result-summary` và `testcase-gate`, kiểm `sheets-sync` skipped, rồi bỏ assertion ở commit kế tiếp và kiểm lại cùng testcase. [Nguồn Vitest](../../../frontend/tests/integration/diagnosis/GuestDiagnosis.test.tsx) · [Workflow](../../../.github/workflows/testcase-workflow.yml)

## Diễn tập trên Draft PR #94

- Lượt fail, head `2f2160b`, checkout `b7126ad73502eeac2b4acc83ba4f65a6cd0aee12`, run `46882275872` attempt 1. Artifact ghi `WEB-PRED-01=Failed` với đúng một match Vitest. Validator báo `WEB-PRED-01` và `RUN-screen` fail trong 131 kết quả, `testcase-gate=failure`, `sheets-sync=skipped`. JSON đã chuẩn hóa chỉ giữ vị trí stack, còn log CI giữ thông báo assertion. [Run](https://github.com/KayPham05/AgriAI/actions/runs/46882275872) · [Artifact](https://github.com/KayPham05/AgriAI/actions/runs/46882275872/artifacts/15603301319) · [Log assertion](https://github.com/KayPham05/AgriAI/actions/runs/46882272686/job/143464165298)
- Lượt retest, head `b20ddb1`, checkout `4687a2266bd554a2c648739756d067d3ed10e996`, run `46883140829` attempt 1. Artifact ghi `WEB-PRED-01=Passed` (1/1 match) và `RUN-screen=Passed` (9/9 test). Backend gặp lỗi khởi động TestServer ở ca timeout Kestrel và làm cả hai gate đỏ ở attempt 1. [Artifact retest](https://github.com/KayPham05/AgriAI/actions/runs/46883140829/artifacts/15604096580) · [Log backend attempt 1](https://github.com/KayPham05/AgriAI/actions/runs/46883140756/job/143467202340)
- Attempt 2 trên cùng SHA xanh cả hai gate. Testcase backend dùng TRX CI đã xác minh theo checkout và attempt. Validator ghi `valid=true` với 131 kết quả, `failed_cases=[]`, và `sheets-sync=skipped`. [Testcase attempt 2](https://github.com/KayPham05/AgriAI/actions/runs/46883140829/attempts/2) · [CI attempt 2](https://github.com/KayPham05/AgriAI/actions/runs/46883140756/attempts/2)
- Dòng diễn tập trên Screen thử giữ riêng fail, link log và retest, số đếm bug giữ nguyên. [Hồ sơ diễn tập](https://docs.google.com/spreadsheets/d/1VNbmjRYIvkiBsVNcQNfDiMMzIkekytcdIYHaJpaFwsM/edit#gid=41731361&range=AA12:AS12)

Ba tiêu chí nghiệm thu đã đạt. Guard, mốc publish và công thức tổng quan đã được kiểm trên workbook thử. Draft PR #94 lưu bằng chứng diễn tập. PR triển khai riêng bắt đầu từ `main` ở `91616bc`. Trước khi rollout thật, đưa bản triển khai lên revision `main` và xác nhận quyền ghi cùng đích workbook theo plan. [Draft PR #94](https://github.com/KayPham05/AgriAI/pull/94)

## Ảnh từ workbook thử

Các ảnh được chụp từ bản hiển thị Google Sheets sau khi áp dụng định dạng ở workbook chính. Screen có 8 mã xác nhận trong fixture và 1 mã lịch sử ở nhóm `Chưa xác minh`.

![Tổng quan bug của workbook Screen thử](assets/bug-reporting/screen-dashboard.png)

![Tổng quan bug của workbook API thử](assets/bug-reporting/api-dashboard.png)

## Công thức đã chạy trên Sheets thử

Dùng locale `en_US` của workbook thử. Kiểm lại dấu phân tách công thức theo locale đích. Vùng `AA1:AG` là tổng quan bug. `AI1:AJ` giữ tên tab và gid của từng nguồn. `AL1:AM2` dành cho mốc publish. Vùng phụ `AN4:AU` giữ tám trường của bản ghi đã lọc. Các công thức link ở `AD4` và `AG4` trả `HYPERLINK` trực tiếp để giữ metadata link khi mảng mở rộng.

Điền công thức sau vào `AN4`. Thay `<WORKBOOK_ID>` bằng ID workbook chứa dashboard.

```text
=IF(COUNTA(AI2:AI)=0,"",LET(
       empty,{"","","","","","","",""},
       entries,REDUCE(empty,FILTER(AI2:AI,AI2:AI<>""),LAMBDA(acc,tab,
         LET(ref,"'"&SUBSTITUTE(tab,"'","''")&"'!",
             keys,INDIRECT(ref&"AA2:AA"),
             grid,HSTACK(keys,INDIRECT(ref&"AB2:AE"),INDIRECT(ref&"AQ2:AQ"),
               ARRAYFORMULA(IF(SEQUENCE(ROWS(keys))>0,tab,"")),SEQUENCE(ROWS(keys),1,2)),
             VSTACK(acc,IFERROR(FILTER(grid,keys<>""),IF(IFERROR(INDIRECT(ref&"AA1")&"","Lỗi nguồn")="Lỗi nguồn",{"Lỗi nguồn","Lỗi nguồn","","","Không đọc được tab","",tab,""},empty)))))),
       code,CHOOSECOLS(entries,1), flag,CHOOSECOLS(entries,2), kind,CHOOSECOLS(entries,3),
       testcase,CHOOSECOLS(entries,4), title,CHOOSECOLS(entries,5),
       primary,CHOOSECOLS(entries,6), names,CHOOSECOLS(entries,7), rownum,CHOOSECOLS(entries,8),
       effective,MAP(code,flag,primary,LAMBDA(key,st,home,
         IF(OR(home="",st="Theo dõi ở workbook khác"),st,IFNA(
           INDEX(FILTER(flag,code=key,primary="",(flag="Open")+(flag="Fixed — chờ retest")+(flag="Closed")+(flag="Won't fix")+(flag="Chưa xác minh")),1),
           "Lỗi hồ sơ gốc")))),
       links,MAP(names,rownum,LAMBDA(tab,r,IF(r="","","https://docs.google.com/spreadsheets/d/<WORKBOOK_ID>/edit#gid="&VLOOKUP(tab,AI2:AJ,2,FALSE)&"&range=AA"&r&":AS"&r))),
       IFNA(FILTER(HSTACK(code,title,kind,effective,names,testcase,links,primary),code<>"",flag<>"Duplicate",flag<>"Not a bug",flag<>"Triage"),"")
     ))
```

Đặt các công thức hiển thị ở đầu tab để vùng tổng quan vẫn tính lại khi sync chèn dòng trước `Total`.

| Ô | Công thức |
|---|---|
| `AA4` | `=ARRAYFORMULA(IF(AN4:AP="","",AN4:AP))` |
| `AD4` | `=MAP(AQ4:AQ,AU4:AU,LAMBDA(st,home,IF(st="Theo dõi ở workbook khác",HYPERLINK(home,st),st)))` |
| `AE4` | `=ARRAYFORMULA(IF(AR4:AS="","",AR4:AS))` |
| `AG4` | `=MAP(AT4:AT,LAMBDA(url,IF(url="","",HYPERLINK(url,"Bug Log"))))` |

Đặt bộ đếm ở dòng 2. `AA2` dùng `=SUM(AB2:AE2)`. `AB2` đếm mã duy nhất cho hai trạng thái mở. Áp dụng công thức một trạng thái cho `AC2:AF2` theo thứ tự `Closed`, `Won't fix`, `Theo dõi ở workbook khác`, `Chưa xác minh`.

```text
=IF(COUNTIF(AD4:AD,"Open")+COUNTIF(AD4:AD,"Fixed — chờ retest")=0,0,COUNTUNIQUE(FILTER(AA4:AA,(AD4:AD="Open")+(AD4:AD="Fixed — chờ retest"))))
=IF(COUNTIF(AD4:AD,"Closed")=0,0,COUNTUNIQUE(FILTER(AA4:AA,AD4:AD="Closed")))
```
