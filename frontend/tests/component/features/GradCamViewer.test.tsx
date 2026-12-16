import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { GradCamViewer } from '@/components/features/GradCamViewer';

describe('GradCamViewer', () => {
  const sampleBoxes = [
    { id: 'box-1', x: 10, y: 20, width: 30, height: 40, label: 'Đốm lá', confidence: 0.88 },
  ];

  it('switches tabs, adjusts overlay/compare sliders, and toggles boxes & segmentation', async () => {
    const user = userEvent.setup();
    render(
      <GradCamViewer
        originalUrl="https://example.test/orig.jpg"
        heatmapUrl="https://example.test/heat.png"
        overlayUrl="https://example.test/overlay.png"
        segmentationUrl="https://example.test/seg.png"
        detectionBoxes={sampleBoxes}
        diseaseLabel="Cháy lá sớm"
        isDemo={true}
      />,
    );

    expect(screen.getByText('Xem thử bản đồ nhiệt')).toBeInTheDocument();
    expect(screen.getByText(/Bản demo:/)).toBeInTheDocument();
    expect(screen.getByAltText('Ảnh lá gốc')).toHaveAttribute(
      'src',
      'https://example.test/orig.jpg',
    );
    expect(screen.getByText('Đốm lá (88%)')).toBeInTheDocument();

    // Toggle boxes off and back on
    const boxToggle = screen.getByRole('button', { name: 'Khung định vị đã lưu' });
    expect(boxToggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(boxToggle);
    expect(boxToggle).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText('Đốm lá (88%)')).not.toBeInTheDocument();

    // Toggle segmentation on
    const segToggle = screen.getByRole('button', { name: 'Mặt nạ phiến lá' });
    expect(segToggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(segToggle);
    expect(segToggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByAltText('Mặt nạ phân đoạn đã lưu')).toBeInTheDocument();

    // Switch to Heatmap tab (hides overlay, segmentation, boxes)
    await user.click(screen.getByRole('tab', { name: 'Bản đồ nhiệt' }));
    expect(screen.getByAltText('Bản đồ nhiệt đã lưu')).toHaveAttribute(
      'src',
      'https://example.test/heat.png',
    );
    expect(screen.queryByAltText('Mặt nạ phân đoạn đã lưu')).not.toBeInTheDocument();

    // Switch to Overlay tab and adjust opacity slider
    await user.click(screen.getByRole('tab', { name: 'Lớp phủ' }));
    expect(screen.getByAltText('Lớp màu phủ trên ảnh gốc')).toBeInTheDocument();
    const opacitySlider = screen.getByLabelText(/Độ mờ lớp màu:/);
    fireEvent.change(opacitySlider, { target: { value: '0.4' } });
    expect(screen.getByText('Độ mờ lớp màu: 40%')).toBeInTheDocument();

    // Switch to Compare tab and adjust split slider
    await user.click(screen.getByRole('tab', { name: 'So sánh' }));
    expect(screen.getByAltText('Bản đồ nhiệt so sánh')).toBeInTheDocument();
    const splitSlider = screen.getByLabelText(/Vị trí phân tách:/);
    fireEvent.change(splitSlider, { target: { value: '75' } });
    expect(screen.getByText('Vị trí phân tách: 75%')).toBeInTheDocument();
    expect(screen.getByText('Lớp dự đoán: Cháy lá sớm')).toBeInTheDocument();
  });

  it('renders saved non-demo copy and falls back to overlayUrl when heatmapUrl is empty', async () => {
    const user = userEvent.setup();
    render(
      <GradCamViewer
        originalUrl="https://example.test/orig.jpg"
        heatmapUrl=""
        overlayUrl="https://example.test/overlay.png"
        diseaseLabel="Khỏe mạnh"
        isDemo={false}
      />,
    );

    expect(screen.getByText('Bản đồ nhiệt đã lưu')).toBeInTheDocument();
    expect(screen.getByText(/Vùng chú ý của mô hình/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Khung định vị đã lưu' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mặt nạ phiến lá' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Bản đồ nhiệt' }));
    expect(screen.getByAltText('Bản đồ nhiệt đã lưu')).toHaveAttribute(
      'src',
      'https://example.test/overlay.png',
    );

    await user.click(screen.getByRole('tab', { name: 'Lớp phủ' }));
    expect(screen.getByAltText('Lớp màu phủ trên ảnh gốc')).toHaveAttribute(
      'src',
      'https://example.test/overlay.png',
    );

    await user.click(screen.getByRole('tab', { name: 'So sánh' }));
    expect(screen.getByAltText('Bản đồ nhiệt so sánh')).toHaveAttribute(
      'src',
      'https://example.test/overlay.png',
    );
  });
});
