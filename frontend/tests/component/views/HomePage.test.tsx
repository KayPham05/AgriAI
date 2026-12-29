import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HomePage } from '@/views/HomePage';
import { SUPPORTED_PLANTS } from '@/data/plantData';

describe('HomePage', () => {
  it('offers the Android APK and its QR code', () => {
    render(<HomePage plants={SUPPORTED_PLANTS} onNavigate={vi.fn()} onSelectPlant={vi.fn()} />);
    expect(screen.getByRole('link', { name: 'Tải APK' })).toHaveAttribute(
      'href',
      'https://github.com/KayPham05/AgriAI/releases/download/mobile-v1.2.1/Tomari-1.2.1.apk',
    );
    const qr = screen.getByAltText('Mã QR tải Tomari cho Android');
    expect(qr).toBeVisible();
    expect(qr).toHaveAttribute('src', '/images/tomari-android-1.2.1.png');
    expect(screen.getByText(/bản chính thức 1\.2\.1/)).toBeVisible();
  });

  it('shows the centered landing hero and keeps the original Home guidance', () => {
    render(<HomePage plants={SUPPORTED_PLANTS} onNavigate={vi.fn()} onSelectPlant={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Kiểm tra lá cây từ ảnh' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Chụp lá rõ nét' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Trước khi chụp ảnh: 3 lưu ý vàng' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Tìm hiểu cây bạn đang trồng' })).toBeVisible();
    expect(screen.getByRole('region', { name: 'Khám phá Tomari' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Ảnh cây trồng tương tác' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Chọn tính năng' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Rõ ràng từ thao tác đầu tiên.' })).toBeNull();
  });

  it('keeps the primary tasks reachable', async () => {
    const onNavigate = vi.fn();
    render(<HomePage plants={SUPPORTED_PLANTS} onNavigate={onNavigate} onSelectPlant={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Kiểm tra lá cây từ ảnh' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Chụp ảnh chẩn đoán' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tra cứu bệnh' }));
    expect(onNavigate.mock.calls).toEqual([['diagnose'], ['diseases']]);
  });

  it('opens a plant from its catalog card without the removed selector', async () => {
    const onSelectPlant = vi.fn();
    const user = userEvent.setup();
    render(
      <HomePage plants={SUPPORTED_PLANTS} onNavigate={vi.fn()} onSelectPlant={onSelectPlant} />,
    );
    const targetPlant = SUPPORTED_PLANTS.find((plant) => plant.id === 'coffee');
    expect(screen.queryByRole('combobox', { name: 'Cây trong cẩm nang' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Tìm hiểu cây Cà phê' }));
    expect(onSelectPlant).toHaveBeenCalledWith(targetPlant);
  });
});
