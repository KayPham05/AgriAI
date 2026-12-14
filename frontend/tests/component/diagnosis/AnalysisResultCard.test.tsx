import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AnalysisResultCard } from '@/components/diagnosis/AnalysisResultCard';
import { RecommendedMedicines } from '@/components/diagnosis/RecommendedMedicines';
import { mapPredictionResult } from '@/services/predictionApi';
import { successfulPrediction } from '../../helpers/prediction';

const medicine = {
  medicineId: 'm1',
  plantDiseaseId: 'plant-disease-id',
  productName: 'Thuốc A 80WP',
  activeIngredient: 'Mancozeb 800 g/kg',
  targetUse: 'Bệnh mốc sương trên cà chua',
  sourceUrl: 'https://example.test/registry',
  safetyWarning: 'Đeo đồ bảo hộ khi pha và phun.',
  labelReference: 'Thông tư 75/2025/TT-BNNMT',
  labelDirections: 'Liều lượng và thời gian cách ly theo nhãn.',
};

function withMedicines(overrides: Record<string, unknown> = {}, medicines = [medicine]) {
  return {
    ...successfulPrediction,
    diagnosis: {
      ...successfulPrediction.diagnosis,
      plantId: 'plant-id',
      recommendedMedicines: medicines,
      ...overrides,
    },
  };
}

describe('AnalysisResultCard', () => {
  it.each([
    ['https://example.test/registry', true],
    ['http://example.test/registry', true],
    ['javascript:alert(1)', false],
    ['https://user:pass@example.test/registry', false],
    ['/medicines/current', false],
  ] as const)(
    'shows the saved source %s only when it is a safe external link',
    async (sourceUrl, visible) => {
      const user = userEvent.setup();
      render(<RecommendedMedicines medicines={[{ ...medicine, sourceUrl }]} showSavedDetails />);
      await user.click(screen.getByText('Thuốc bảo vệ thực vật tham khảo'));
      await user.click(screen.getByText('Thông tin đã lưu'));

      const source = screen.queryByRole('link', { name: 'Xem nguồn đã lưu' });
      if (visible) expect(source).toHaveAttribute('href', sourceUrl);
      else expect(source).not.toBeInTheDocument();
    },
  );

  it('uses available catalog advice and does not invent extra predictions', async () => {
    const result = {
      ...successfulPrediction,
      dto: {
        ...successfulPrediction.dto,
        predictedPlantDisease: {
          ...successfulPrediction.dto.predictedPlantDisease,
          disease: {
            ...successfulPrediction.dto.predictedPlantDisease.disease,
            symptoms: 'Đốm tròn có vòng đồng tâm trên lá.',
            treatment: 'Đối chiếu tình trạng cây với cán bộ kỹ thuật.',
          },
        },
      },
    };
    render(<AnalysisResultCard analysisResult={result} isLoading={false} />);
    await userEvent.click(screen.getByText('Triệu chứng nhận diện'));
    await userEvent.click(screen.getByText('Khuyến nghị xử lý'));
    expect(screen.getByText('Đốm tròn có vòng đồng tâm trên lá.')).toBeVisible();
    expect(screen.getByText('Đối chiếu tình trạng cây với cán bộ kỹ thuật.')).toBeVisible();
    expect(
      within(screen.getByRole('list', { name: 'Dự đoán Top-3' })).getAllByRole('listitem'),
    ).toHaveLength(1);
  });

  it('does not offer retry when no valid image is available', () => {
    render(<AnalysisResultCard analysisResult={null} isLoading={false} error="Ảnh không hợp lệ" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Ảnh không hợp lệ');
    expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
  });

  it('guides users to analyze an image when no result is available', () => {
    render(<AnalysisResultCard analysisResult={null} isLoading={false} />);
    expect(
      screen.getByRole('heading', { name: 'Kết quả chẩn đoán sẽ xuất hiện tại đây' }),
    ).toBeVisible();
    expect(screen.getByText('Phân tích ngay').tagName).toBe('STRONG');
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it.each([true, false])(
    'shows live loading instead of a stale result, uploading=%s',
    (isUploading) => {
      render(
        <AnalysisResultCard
          analysisResult={successfulPrediction}
          isLoading
          isUploading={isUploading}
        />,
      );
      expect(screen.getByRole('region', { name: 'Kết quả phân tích' })).toHaveAttribute(
        'aria-busy',
        'true',
      );
      expect(screen.getByRole('status')).toHaveTextContent(
        isUploading ? 'Đang tải ảnh lên' : 'Đang phân loại ảnh lá',
      );
      expect(screen.queryByRole('heading', { name: 'Bệnh cháy lá sớm' })).toBeNull();
    },
  );

  it('renders actual probabilities and missing catalog information without inventing data', async () => {
    const result = {
      ...successfulPrediction,
      diagnosis: {
        ...successfulPrediction.diagnosis,
        top_predictions: [
          { plant: 'Cà chua', label: 'Bệnh cháy lá sớm', confidence: 0.94 },
          { plant: 'Khoai tây', label: 'Lá khỏe mạnh', confidence: 0.04 },
          { plant: 'Cà chua', label: 'Đốm lá', confidence: 0.02 },
        ],
      },
    };
    render(<AnalysisResultCard analysisResult={result} isLoading={false} />);
    await userEvent.click(screen.getByText('Triệu chứng nhận diện'));
    await userEvent.click(screen.getByText('Khuyến nghị xử lý'));
    expect(screen.getByRole('heading', { name: 'Bệnh cháy lá sớm' })).toBeVisible();
    const rankings = within(screen.getByRole('list', { name: 'Dự đoán Top-3' }));
    expect(rankings.getAllByRole('listitem')).toHaveLength(3);
    expect(rankings.getByText('Cà chua · Bệnh cháy lá sớm')).toBeVisible();
    expect(rankings.getByText('Khoai tây · Lá khỏe mạnh')).toBeVisible();
    expect(rankings.getByText('4.0%')).toBeVisible();
    expect(rankings.getByText('2.0%')).toBeVisible();
    expect(screen.getByText('Chưa có triệu chứng trong cẩm nang.')).toBeVisible();
    expect(screen.getByText('Chưa có khuyến nghị xử lý trong cẩm nang.')).toBeVisible();
  });

  it('shows the API error and allows retry without showing stale results', async () => {
    const retry = vi.fn();
    render(
      <AnalysisResultCard
        analysisResult={successfulPrediction}
        isLoading={false}
        error="API tạm thời không khả dụng"
        onRetry={retry}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('API tạm thời không khả dụng');
    expect(screen.queryByRole('heading', { name: 'Bệnh cháy lá sớm' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it.each([
    [0.799, 'low'],
    [0.8, 'high'],
  ] as const)('marks confidence %s with the %s tone', (confidence, tone) => {
    const result = withMedicines({ confidence });
    render(<AnalysisResultCard analysisResult={result} isLoading={false} />);
    expect(
      screen.getByText('Độ tin cậy mô hình').closest('[data-confidence-tone]'),
    ).toHaveAttribute('data-confidence-tone', tone);
  });

  it('summarizes each recommended medicine and links to its catalog entry', async () => {
    render(<AnalysisResultCard analysisResult={withMedicines()} isLoading={false} />);
    const toggle = screen.getByText('Thuốc bảo vệ thực vật tham khảo');
    expect(toggle.closest('details')).not.toHaveAttribute('open');
    await userEvent.click(toggle);
    expect(toggle.closest('details')).toHaveAttribute('open');
    const list = screen.getByRole('list', { name: 'Thuốc bảo vệ thực vật tham khảo' });
    const item = within(list).getByRole('listitem');
    expect(within(item).getByRole('heading', { name: 'Thuốc A 80WP' })).toBeVisible();
    expect(within(item).getByText('Mancozeb 800 g/kg')).toBeVisible();
    expect(within(item).getByText('Bệnh mốc sương trên cà chua')).toBeVisible();
    expect(within(item).queryByText('Liều lượng và thời gian cách ly theo nhãn.')).toBeNull();
    expect(within(item).queryByText('Đeo đồ bảo hộ khi pha và phun.')).toBeNull();
    expect(within(item).queryByText('Thông tư 75/2025/TT-BNNMT')).toBeNull();
    expect(within(item).getByRole('link', { name: 'Xem chi tiết Thuốc A 80WP' })).toHaveAttribute(
      'href',
      '/medicines/m1',
    );
    expect(screen.getByText(/thời gian cách ly ghi trên nhãn/)).toBeVisible();
  });

  it('shows no medicine section when the list is empty or missing', () => {
    const { rerender } = render(
      <AnalysisResultCard analysisResult={withMedicines({}, [])} isLoading={false} />,
    );
    expect(screen.queryByRole('list', { name: 'Thuốc bảo vệ thực vật tham khảo' })).toBeNull();
    rerender(
      <AnalysisResultCard
        analysisResult={withMedicines({ recommendedMedicines: undefined })}
        isLoading={false}
      />,
    );
    expect(screen.queryByText('Thuốc bảo vệ thực vật tham khảo')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Khuyến nghị xử lý' })).toBeVisible();
  });

  it('uses the catalog destination even when the medicine source is unsafe', async () => {
    render(
      <AnalysisResultCard
        analysisResult={withMedicines({}, [{ ...medicine, sourceUrl: 'javascript:alert(1)' }])}
        isLoading={false}
      />,
    );
    await userEvent.click(screen.getByText('Thuốc bảo vệ thực vật tham khảo'));
    const list = screen.getByRole('list', { name: 'Thuốc bảo vệ thực vật tham khảo' });
    const links = within(list).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', '/medicines/m1');
  });

  it('hides treatment advice and medicines for a healthy leaf', () => {
    render(
      <AnalysisResultCard analysisResult={withMedicines({ isHealthy: true })} isLoading={false} />,
    );
    expect(screen.queryByRole('heading', { name: 'Khuyến nghị xử lý' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Thuốc bảo vệ thực vật tham khảo' })).toBeNull();
    expect(screen.getByRole('link', { name: /Xem chi tiết về/ })).toBeVisible();
  });

  it('hides treatment advice for the healthy class even when its display name was edited', () => {
    const pair = successfulPrediction.dto.predictedPlantDisease;
    const dto = {
      ...successfulPrediction.dto,
      predictedPlantDisease: {
        ...pair,
        className: 'Ca_chua___Khoe_manh',
        classIndex: 4,
        disease: {
          ...pair.disease,
          name: 'Khoe_manh',
          vietnameseName: 'Lá bình thường',
          conditionType: 'Healthy',
        },
      },
    };
    render(
      <AnalysisResultCard
        analysisResult={{ ...successfulPrediction, dto, diagnosis: mapPredictionResult(dto) }}
        isLoading={false}
      />,
    );
    expect(screen.queryByRole('heading', { name: 'Khuyến nghị xử lý' })).toBeNull();
    expect(screen.getByText(/theo dõi định kỳ các lá khác/)).toBeVisible();
  });

  it('shows the catalog description, including the healthy-leaf scope note', () => {
    const description = 'Kết quả này chỉ áp dụng cho lá được chụp.';
    const result = withMedicines({ isHealthy: true });
    const healthy = {
      ...result,
      dto: {
        ...result.dto,
        predictedPlantDisease: {
          ...result.dto.predictedPlantDisease,
          disease: { ...result.dto.predictedPlantDisease.disease, description },
        },
      },
    };
    render(<AnalysisResultCard analysisResult={healthy} isLoading={false} />);
    expect(screen.getByText('Tổng quan')).toBeVisible();
    expect(screen.getByText(description)).toBeVisible();
    expect(screen.queryByText(/bệnh lan rộng/)).toBeNull();
    expect(screen.getByText(/theo dõi định kỳ các lá khác/)).toBeVisible();
  });

  it('omits the description section when the catalog has none', () => {
    render(<AnalysisResultCard analysisResult={withMedicines()} isLoading={false} />);
    expect(screen.queryByText('Tổng quan')).toBeNull();
    expect(screen.getByText(/bệnh lan rộng/)).toBeVisible();
  });

  it('links directly to the diagnosed disease', () => {
    render(<AnalysisResultCard analysisResult={withMedicines()} isLoading={false} />);
    expect(screen.getByRole('link', { name: 'Xem chi tiết về Bệnh cháy lá sớm' })).toHaveAttribute(
      'href',
      '/diseases/disease-id',
    );
  });

  it('omits the disease link when the disease id is unknown', () => {
    render(
      <AnalysisResultCard
        analysisResult={withMedicines({ diseaseId: undefined })}
        isLoading={false}
      />,
    );
    expect(screen.queryByRole('link', { name: /Xem chi tiết về/ })).toBeNull();
  });

  it('shows no medicine for a low confidence result', () => {
    render(
      <AnalysisResultCard
        analysisResult={withMedicines()}
        isLoading={false}
        issue={{ code: 'LOW_CONFIDENCE_SOFTMAX' }}
      />,
    );
    expect(screen.queryByText('Thuốc A 80WP')).toBeNull();
  });
});
