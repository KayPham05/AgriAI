import { SUPPORTED_PLANTS } from '@/data/plantData';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IntroPage } from '@/views/IntroPage';

describe('IntroPage', () => {
  it('links to the public OAuth pages in the footer', () => {
    render(<IntroPage plants={SUPPORTED_PLANTS} onLogin={vi.fn()} onRegister={vi.fn()} />);
    const footer = within(screen.getByRole('contentinfo'));
    const links = within(footer.getByRole('navigation', { name: 'Thông tin Tomari' }));
    expect(links.getByRole('link', { name: 'Giới thiệu' })).toHaveAttribute('href', '/about.html');
    expect(links.getByRole('link', { name: 'Chính sách quyền riêng tư' })).toHaveAttribute(
      'href',
      '/privacy.html',
    );
    expect(links.getByRole('link', { name: 'Điều khoản sử dụng' })).toHaveAttribute(
      'href',
      '/terms.html',
    );
  });

  it('lets visitors download the Android app without signing in', () => {
    render(<IntroPage plants={SUPPORTED_PLANTS} onLogin={vi.fn()} onRegister={vi.fn()} />);
    expect(screen.getByRole('link', { name: 'Tải APK' })).toHaveAttribute(
      'href',
      'https://github.com/KayPham05/AgriAI/releases/download/mobile-v1.2.1/Tomari-1.2.1.apk',
    );
    const qr = screen.getByAltText('Mã QR tải Tomari cho Android');
    expect(qr).toBeVisible();
    expect(qr).toHaveAttribute('src', '/images/tomari-android-1.2.1.png');
    expect(screen.getByText(/bản chính thức 1\.2\.1/)).toBeVisible();
  });

  it('shows only tomato photographs in the regional film strip', () => {
    render(<IntroPage plants={SUPPORTED_PLANTS} onLogin={vi.fn()} onRegister={vi.fn()} />);
    const strip = screen.getByRole('region', { name: 'Dải ảnh cây trồng' });
    const photos = within(strip).getAllByRole('img');
    expect(photos).toHaveLength(5);
    expect(within(strip).getByRole('img', { name: /cà chua bi vàng/i })).toBeVisible();
    expect(photos.every((photo) => photo.getAttribute('alt')?.includes('cà chua'))).toBe(true);
  });
  it.each([
    { frameWidth: 100, first: 500, second: 600, last: 900 },
    { frameWidth: 36.375, first: 182, second: 218, last: 327 },
  ])(
    'wraps keyboard navigation with $frameWidth px frames',
    ({ frameWidth, first, second, last }) => {
      render(<IntroPage plants={SUPPORTED_PLANTS} onLogin={vi.fn()} onRegister={vi.fn()} />);
      const strip = screen.getByRole('region', { name: 'Dải ảnh cây trồng' });
      Object.defineProperties(strip, {
        clientWidth: { value: 400 },
        scrollWidth: { value: 1500 },
        scrollTo: {
          value: ({ left }: ScrollToOptions) => {
            strip.scrollLeft = Math.round(left ?? 0);
          },
        },
      });
      const firstFrame = strip.firstElementChild;
      if (!firstFrame) throw new Error('Film strip has no frames');
      vi.spyOn(firstFrame, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, frameWidth));
      strip.scrollLeft = first;
      fireEvent.keyDown(strip, { key: 'ArrowRight' });
      expect(strip.scrollLeft).toBe(second);
      fireEvent.keyDown(strip, { key: 'End' });
      expect(strip.scrollLeft).toBe(last);
      fireEvent.keyDown(strip, { key: 'ArrowRight' });
      expect(strip.scrollLeft).toBe(first);
      fireEvent.keyDown(strip, { key: 'ArrowLeft' });
      expect(strip.scrollLeft).toBe(last);
      fireEvent.keyDown(strip, { key: 'Home' });
      expect(strip.scrollLeft).toBe(first);
    },
  );

  it('lets visitors explore the crop map before signing in', async () => {
    render(<IntroPage plants={SUPPORTED_PLANTS} onLogin={vi.fn()} onRegister={vi.fn()} />);

    const hero = screen.getByRole('region', { name: 'Khám phá cây trồng' });
    const map = within(hero).getByRole('region', { name: 'Bản đồ cây trồng Việt Nam' });
    const strip = within(hero).getByRole('region', { name: 'Dải ảnh cây trồng' });
    const scrollTo = vi.fn();
    Object.defineProperties(strip, {
      clientWidth: { value: 400 },
      scrollTo: { value: scrollTo },
    });
    vi.spyOn(strip.firstElementChild as HTMLElement, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 100),
    );
    expect(within(hero).getByRole('heading', { name: 'Cà chua theo vùng' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Banner Tomari' })).toBeNull();
    expect(screen.getAllByRole('region', { name: 'Bản đồ cây trồng Việt Nam' })).toHaveLength(1);
    const lamDongPin = within(map).getByRole('button', { name: 'Xem Cà chua tại Lâm Đồng' });
    await userEvent.click(lamDongPin);

    const panel = within(hero).getByRole('region', { name: 'Lâm Đồng' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(panel).getByText('Cà chua bi vàng')).toBeVisible();
    expect(within(panel).getByText('Cà chua bi sô-cô-la')).toBeVisible();
    expect(within(panel).getAllByRole('img')).toHaveLength(2);
    expect(within(panel).queryByRole('button', { name: 'Xem cây trong cẩm nang' })).toBeNull();
    expect(within(hero).getByRole('heading', { name: 'Cà chua theo vùng' })).toBeVisible();
    expect(strip).toBeVisible();
    expect(
      within(strip).getByRole('button', { name: 'Xem Cà chua bi vàng tại Lâm Đồng' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 550 }));
    expect(within(hero).getByRole('region', { name: 'Bản đồ cây trồng Việt Nam' })).toBe(map);

    for (const [region, variety] of [
      ['Đồng bằng sông Hồng', 'Cà chua bi đỏ'],
      ['Quảng Bình', 'Cà chua tròn đỏ'],
      ['An Giang', 'Cà chua bi thuôn'],
    ]) {
      const pin = within(map).getByRole('button', { name: `Xem Cà chua tại ${region}` });
      await userEvent.click(pin);
      expect(within(hero).getByRole('region', { name: region })).toBe(panel);
      expect(within(panel).getByText(variety)).toBeVisible();
      expect(within(panel).getAllByRole('img')).toHaveLength(1);
      expect(pin).toHaveAttribute('aria-pressed', 'true');
      expect(
        within(strip).getByRole('button', { name: `Xem ${variety} tại ${region}` }),
      ).toHaveAttribute('aria-pressed', 'true');
    }
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 750 }));
    await userEvent.click(within(panel).getByRole('button', { name: 'Đóng thông tin địa điểm' }));
    expect(within(hero).getByRole('heading', { name: 'Cà chua theo vùng' })).toBeVisible();
    expect(within(hero).getByRole('region', { name: 'Dải ảnh cây trồng' })).toBeVisible();
    expect(within(hero).queryByRole('region', { name: 'An Giang' })).toBeNull();
    await userEvent.click(lamDongPin);
    await userEvent.keyboard('{Escape}');
    expect(lamDongPin).toHaveFocus();
    expect(within(hero).getByRole('heading', { name: 'Cà chua theo vùng' })).toBeVisible();
  });

  it('opens the matching map region from a film image and returns focus to it', async () => {
    const user = userEvent.setup();
    render(<IntroPage plants={SUPPORTED_PLANTS} onLogin={vi.fn()} onRegister={vi.fn()} />);
    const strip = screen.getByRole('region', { name: 'Dải ảnh cây trồng' });
    const frame = within(strip).getByRole('button', {
      name: 'Xem Cà chua bi sô-cô-la tại Lâm Đồng',
    });
    await user.click(frame);
    expect(screen.getByRole('region', { name: 'Lâm Đồng' })).toBeVisible();
    expect(frame).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Xem Cà chua tại Lâm Đồng' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.keyboard('{Escape}');
    expect(frame).toHaveFocus();
  });

  it('introduces Tomari and routes each primary action correctly', async () => {
    // Arrange
    const onLogin = vi.fn();
    const onRegister = vi.fn();
    render(<IntroPage plants={SUPPORTED_PLANTS} onLogin={onLogin} onRegister={onRegister} />);

    // Assert
    expect(screen.getByRole('heading', { name: /Nhìn kỹ chiếc lá/i })).toBeInTheDocument();
    const logoSource = screen.getByRole('img', { name: 'Logo Tomari' }).getAttribute('src');
    expect(logoSource).not.toBeNull();
    expect(new URL(logoSource ?? '', 'http://localhost').searchParams.get('url')).toBe(
      '/images/tomari-mark.png',
    );
    expect(screen.getAllByText('DINOv2-Base KD').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('article')).toHaveLength(3);

    // Act
    await userEvent.click(screen.getAllByRole('button', { name: /Tạo tài khoản/i })[0]);
    await userEvent.click(screen.getByRole('button', { name: /^Đăng nhập$/i }));

    // Assert
    expect(onRegister).toHaveBeenCalledOnce();
    expect(onLogin).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: /Khám phá bản demo/i })).not.toBeInTheDocument();
  });

  it('offers registration and links to the anonymous prediction section from the closing banner', async () => {
    const onRegister = vi.fn();
    const onLogin = vi.fn();
    render(<IntroPage plants={SUPPORTED_PLANTS} onLogin={onLogin} onRegister={onRegister} />);
    const banner = screen.getByRole('region', { name: 'Bắt đầu với Tomari' });
    await userEvent.click(within(banner).getByRole('button', { name: 'Tạo tài khoản' }));
    expect(onRegister).toHaveBeenCalledOnce();
    expect(onLogin).not.toHaveBeenCalled();
    expect(within(banner).getByRole('link', { name: 'Thử dự đoán' })).toHaveAttribute(
      'href',
      '#try-prediction',
    );
    expect(screen.getByRole('region', { name: 'Dự đoán ngay' })).toHaveAttribute(
      'id',
      'try-prediction',
    );
    expect(onLogin).not.toHaveBeenCalled();
    expect(within(banner).getByText(/không cần tài khoản/)).toBeVisible();
  });
});
