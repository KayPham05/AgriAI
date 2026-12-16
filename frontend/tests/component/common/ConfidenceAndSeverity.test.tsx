import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ConfidenceBar } from '@/components/common/ConfidenceBar';
import { SeverityModule } from '@/components/common/SeverityModule';

describe('SeverityModule', () => {
  it('renders nothing when severity is null or undefined', () => {
    const { container, rerender } = render(<SeverityModule severity={null} />);
    expect(container).toBeEmptyDOMElement();

    rerender(<SeverityModule severity={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('translates Mild, Moderate, Severe, and preserves custom levels', () => {
    const { rerender } = render(
      <SeverityModule
        severity={{ level: 'Mild', affectedAreaPercentage: 12, scaleRange: [25, 50, 75] }}
      />,
    );
    expect(screen.getByText('Mức độ: Nhẹ')).toBeInTheDocument();
    expect(screen.getByText('12%')).toBeInTheDocument();

    rerender(
      <SeverityModule
        severity={{ level: 'Moderate', affectedAreaPercentage: 45, scaleRange: [25, 50, 75] }}
      />,
    );
    expect(screen.getByText('Mức độ: Trung bình')).toBeInTheDocument();
    expect(screen.getByText('45%')).toBeInTheDocument();

    rerender(
      <SeverityModule
        severity={{ level: 'Severe', affectedAreaPercentage: 88, scaleRange: [25, 50, 75] }}
      />,
    );
    expect(screen.getByText('Mức độ: Nặng')).toBeInTheDocument();
    expect(screen.getByText('88%')).toBeInTheDocument();

    rerender(
      <SeverityModule
        severity={{ level: 'Trung bình', affectedAreaPercentage: 150, scaleRange: [25, 50, 75] }}
      />,
    );
    expect(screen.getByText('Mức độ: Trung bình')).toBeInTheDocument();
  });
});

describe('ConfidenceBar', () => {
  it('derives confidence tier labels and translates English category names', () => {
    const { rerender } = render(<ConfidenceBar confidence={0.9234} />);
    expect(screen.getByText('Độ tin cậy cao')).toBeInTheDocument();
    expect(screen.getByText('92.3%')).toBeInTheDocument();
    expect(screen.getByText(/Dự đoán của AI/)).toBeInTheDocument();

    rerender(<ConfidenceBar confidence={0.72} showExplanation={false} />);
    expect(screen.getByText('Độ tin cậy trung bình')).toBeInTheDocument();
    expect(screen.queryByText(/Dự đoán của AI/)).not.toBeInTheDocument();

    rerender(<ConfidenceBar confidence={0.41} />);
    expect(screen.getByText('Độ tin cậy thấp')).toBeInTheDocument();

    rerender(<ConfidenceBar confidence={0.5} category="High confidence" />);
    expect(screen.getByText('Độ tin cậy cao')).toBeInTheDocument();

    rerender(<ConfidenceBar confidence={0.5} category="Độ tin cậy thấp" />);
    expect(screen.getByText('Độ tin cậy thấp')).toBeInTheDocument();
  });
});
