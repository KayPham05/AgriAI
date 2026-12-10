# AGRI-208 — Writer `Run History` ghi dòng mang định dạng header

- **Owner:** kats205 | **Branch:** `AGRI-208-run-history-writer` | **Pull request:** pending
- **Jira:** [AGRI-208](https://phamtan.atlassian.net/browse/AGRI-208) (Bug, Low) | **Task log:** [AGRI-208-run-history-writer.md](../../task-logs/AGRI-208/AGRI-208-run-history-writer.md)
- **Status:** Ready for PR. Chưa chạy với Google Sheets thật.
- **Next / Blocker:** Reviewer duyệt PR; sau merge, dòng `Run History` ghi từ lượt kế tiếp có định dạng thường (dòng cũ giữ nguyên).

| Mục | Nội dung |
|---|---|
| Nguyên nhân | `append` dùng `insertDataOption=INSERT_ROWS`; Sheets sao chép định dạng dòng phía trên nên dòng đầu mang định dạng header ([client.py](../../../tools/testcase-workflow/tcworkflow/sheets/client.py)). |
| Sửa | Sau khi ghi và đọc lại, [run_history.py](../../../tools/testcase-workflow/tcworkflow/sheets/run_history.py) đặt lại định dạng dòng vừa ghi về mặc định bằng `repeatCell` (`clear_format_request`). Giữ `append` để an toàn khi nhiều lượt chạy cùng lúc. |
| Test hồi quy | `test_appended_rows_do_not_keep_the_header_format` ([test_sheets_run_history.py](../../../tools/testcase-workflow/tests/test_sheets_run_history.py)): đỏ trước sửa (dòng 2 mang `header`), xanh sau sửa. Client giả ở [fake_sheets.py](../../../tools/testcase-workflow/tests/helpers/fake_sheets.py) mô phỏng việc thừa hưởng định dạng. |
| Giới hạn | `repeatCell` chỉ kiểm bằng client giả, chưa gửi lên Sheets API thật. Không đổi dòng đã ghi trước đó. |
