# AGRI-237 · Độ phủ nhánh và ngưỡng CI

Đã kiểm tra cục bộ trên Windows với mã nguồn nền `faa52168` và thay đổi AGRI-237. Chưa có lượt GitHub Actions cho thay đổi này.

| Thành phần | Trước | Sau | Số nhánh đã chạy | Test đạt | Ngưỡng CI |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frontend | 89,93% | 90,12% | 4.126/4.578 | 790/790 | 90% |
| Mobile | 89,75% | 90,05% | 5.458/6.061 | 597/597 | 90% |
| Backend | 91,33% | 91,33% | 2.623/2.872 | 932/932 | 90% |
| Python AI | 68,03% | 68,03% | 781/1.148 | 115/115 | 65% |

- Web và Mobile chạy lại toàn bộ Vitest và Jest sau khi thêm test xác thực. Vitest hiển thị 90,12%. Script CI làm tròn cùng phân số thành 90,13%.
- Backend và AI dùng lại báo cáo cục bộ cùng mã nguồn để kiểm tra ngưỡng mới. Backend gộp 403 unit, 408 API và 121 integration. AI gồm 89 unit và 26 HTTP integration.
- TypeScript và lint đạt trên cả hai ứng dụng. Expo đề xuất cập nhật 10 gói hiện có. Không thay đổi phụ thuộc hoặc phạm vi đo.
- [Workflow](../../../.github/workflows/ci.yml) · [Vitest](../../../frontend/vitest.config.mts) · [Jest](../../../reactNative/jest.config.cjs) · [Hướng dẫn](../../../TESTING.md#11-coverage-và-ci)
