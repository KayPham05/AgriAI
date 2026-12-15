import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RecommendedMedicines } from '@/components/diagnosis/RecommendedMedicines';
import type { RecommendedMedicine } from '@/types';

const sampleMedicine: RecommendedMedicine = {
  medicineId: '11111111-1111-4111-8111-111111111111',
  plantDiseaseId: '22222222-2222-4222-8222-222222222222',
  productName: 'Amistar 250 SC',
  activeIngredient: 'Azoxystrobin 250 g/l',
  targetUse: 'Bệnh đốm vòng (cháy lá sớm) trên cà chua',
  sourceUrl: 'https://example.com/amistar',
  safetyWarning: 'Đọc kỹ nhãn trước khi dùng.',
  labelReference: 'TT 75/2025/TT-BNNMT',
  labelDirections: 'Pha theo hướng dẫn trên bao bì.',
  imageUrl: '/api/catalog/medicines/11111111-1111-4111-8111-111111111111/image?v=amistar.jpg',
};

describe('RecommendedMedicines', () => {
  it('renders a medicine thumbnail and opens a zoomable dialog when clicked', () => {
    render(<RecommendedMedicines medicines={[sampleMedicine]} />);

    const zoomTrigger = screen.getByRole('button', {
      name: /Phóng to ảnh thuốc Amistar 250 SC/i,
    });
    expect(zoomTrigger).toBeInTheDocument();

    const thumb = within(zoomTrigger).getByRole('img', { name: /Amistar 250 SC/i });
    expect(thumb.getAttribute('src')).toContain(sampleMedicine.imageUrl as string);

    fireEvent.click(zoomTrigger);

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Amistar 250 SC')).toBeInTheDocument();
    expect(within(dialog).getByText('100%')).toBeInTheDocument();

    const zoomImageButton = within(dialog).getByRole('button', {
      name: /Nhấn để phóng to 200%/i,
    });
    expect(zoomImageButton).toHaveClass('cursor-zoom-in', 'shrink-0');
    expect(zoomImageButton.parentElement).toHaveClass('justify-center');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Phóng to' }));
    expect(within(dialog).getByText('150%')).toBeInTheDocument();
    expect(zoomImageButton).toHaveClass('cursor-zoom-out', 'shrink-0');
    expect(zoomImageButton.parentElement).toHaveClass('block');
    expect(zoomImageButton.parentElement).not.toHaveClass('justify-center');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Thu nhỏ' }));
    expect(within(dialog).getByText('100%')).toBeInTheDocument();
    expect(zoomImageButton).toHaveClass('cursor-zoom-in');

    fireEvent.click(zoomImageButton);
    expect(within(dialog).getByText('200%')).toBeInTheDocument();
    expect(zoomImageButton).toHaveClass('cursor-zoom-out');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Đặt lại' }));
    expect(within(dialog).getByText('100%')).toBeInTheDocument();
    expect(zoomImageButton).toHaveClass('cursor-zoom-in');
  });

  it('hides the thumbnail when the medicine image fails to load', () => {
    render(<RecommendedMedicines medicines={[sampleMedicine]} />);
    const thumb = screen.getByRole('img', { name: /Amistar 250 SC/i });
    fireEvent.error(thumb);

    expect(
      screen.queryByRole('button', { name: /Phóng to ảnh thuốc Amistar 250 SC/i }),
    ).not.toBeInTheDocument();
  });

  it('does not render a thumbnail when imageUrl is null or missing', () => {
    const legacyUndefined: RecommendedMedicine = { ...sampleMedicine };
    delete legacyUndefined.imageUrl;

    const { rerender } = render(<RecommendedMedicines medicines={[legacyUndefined]} />);
    expect(screen.queryByRole('img', { name: /Amistar 250 SC/i })).not.toBeInTheDocument();

    rerender(<RecommendedMedicines medicines={[{ ...sampleMedicine, imageUrl: null }]} />);
    expect(screen.queryByRole('img', { name: /Amistar 250 SC/i })).not.toBeInTheDocument();
  });
});
