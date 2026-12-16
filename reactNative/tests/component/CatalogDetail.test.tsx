import { render, screen, userEvent } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { router } from 'expo-router';

import { CatalogDetail } from '@/features/catalog/CatalogDetail';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: jest.fn(() => false), replace: jest.fn(), push: jest.fn() } }));

describe('bundled catalog details', () => {
  beforeEach(() => jest.clearAllMocks());

  it('paginates only related records and resets on a different detail', async () => {
    const view = await render(<CatalogDetail category="plants" id="coffee" />);
    const user = userEvent.setup();
    const previous = () => screen.getByRole('button', { name: 'Trước' });
    const next = () => screen.getByRole('button', { name: 'Tiếp' });

    expect(previous()).toBeDisabled();
    expect(screen.getByText('Trang 1 / 2')).toBeVisible();
    expect(screen.getByRole('button', { name: /rỉ sắt/i })).toBeVisible();
    await user.press(next());
    expect(screen.getByText('Trang 2 / 2')).toBeVisible();
    expect(screen.getByRole('header', { name: 'Bệnh và tình trạng liên quan' })).toBeVisible();
    expect(screen.getByRole('header', { name: 'Thông tin cây trồng' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /rỉ sắt/i })).toBeNull();
    expect(next()).toBeDisabled();
    await user.press(previous());
    expect(screen.getByRole('header', { name: 'Thông tin cây trồng' })).toBeVisible();
    await user.press(next());
    await view.rerender(<CatalogDetail category="plants" id="tomato" />);
    expect(screen.getByText('Trang 1 / 3')).toBeVisible();
    expect(screen.getByRole('header', { name: 'Cà chua' })).toBeVisible();
  });

  it('preserves missing fields honestly and resolves related conditions by their own ID', async () => {
    await render(<CatalogDetail category="diseases" id="coffee-phoma-blight" />);
    expect(screen.getByRole('header', { name: 'Đốm cháy Phoma' })).toBeVisible();
    expect(screen.getAllByText('Đang cập nhật.').length).toBeGreaterThan(0);
    expect(screen.queryByText('Nội dung đã được duyệt')).toBeNull();
    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Cà phê' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/plants/[id]', params: { id: 'coffee' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['plants', 'diseases', 'medicines', 'documents'] as const)('shows missing %s content and a valid way back without an HTTP fallback', async (category) => {
    await render(<CatalogDetail category={category} id="missing-id" />);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Về danh sách' }));
    expect(router.replace).toHaveBeenCalledWith(`/catalog/${category}`);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not retain the previous detail when the route changes to an absent record', async () => {
    const view = await render(<CatalogDetail category="plants" id="coffee" />);
    expect(screen.getByRole('header', { name: 'Cà phê' })).toBeVisible();
    await view.rerender(<CatalogDetail category="plants" id="missing-id" />);
    expect(screen.queryByRole('header', { name: 'Cà phê' })).toBeNull();
    expect(screen.getByRole('header', { name: 'Nội dung không khả dụng' })).toBeVisible();
  });

  it('uses the native back stack when available', async () => {
    jest.mocked(router.canGoBack).mockReturnValueOnce(true);
    await render(<CatalogDetail category="plants" id="coffee" />);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Quay lại' }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
