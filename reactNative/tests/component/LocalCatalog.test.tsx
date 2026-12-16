import { fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { router } from 'expo-router';

import { CatalogList } from '@/features/catalog/CatalogList';
import { CatalogDetail } from '@/features/catalog/CatalogDetail';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-router', () => ({ router: { canGoBack: () => false, back: jest.fn(), replace: jest.fn(), push: jest.fn() } }));

describe('bundled web catalog without a backend', () => {
  const originalOrigin = process.env.EXPO_PUBLIC_API_URL;
  beforeEach(() => { jest.clearAllMocks(); delete process.env.EXPO_PUBLIC_API_URL; });
  afterAll(() => { if (originalOrigin !== undefined) process.env.EXPO_PUBLIC_API_URL = originalOrigin; });

  it('searches plants offline and opens a stable local detail route', async () => {
    await render(<CatalogList category="plants" />);
    await fireEvent.changeText(screen.getByLabelText('Tìm cây trồng'), 'ca phe');
    const coffee = await screen.findByRole('button', { name: /Cà phê/ });
    await waitFor(() => expect(screen.queryByText('Cà chua')).toBeNull());
    await userEvent.setup().press(coffee);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/plants/[id]', params: { id: 'coffee' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('fills plant details from existing web content and links the correct local condition', async () => {
    await render(<CatalogDetail category="plants" id="coffee" />);
    expect(await screen.findByRole('header', { name: 'Cà phê' })).toBeVisible();
    expect(screen.getByText('Coffea arabica / canephora')).toBeVisible();
    expect(screen.getByText(/Cây công nghiệp lâu năm có giá trị kinh tế cao/)).toBeVisible();
    await userEvent.setup().press(await screen.findByRole('button', { name: /rỉ sắt/i }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/diseases/[id]', params: { id: 'coffee-leaf-rust' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('renders disease text and a missing image state without a server', async () => {
    await render(<CatalogDetail category="diseases" id="coffee-leaf-rust" />);
    expect(await screen.findByRole('header', { name: /rỉ sắt/i })).toBeVisible();
    expect(screen.queryByLabelText(/Ảnh .*rỉ sắt/i)).toBeNull();
    expect(screen.getByText('Ảnh chưa có hoặc không thể tải.')).toBeVisible();
    expect(screen.queryByText('Nội dung đã được duyệt')).toBeNull();
    const user = userEvent.setup();
    expect(screen.getByRole('header', { name: 'Triệu chứng' })).toBeVisible();
    await user.press(await screen.findByRole('button', { name: 'Cà phê' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/plants/[id]', params: { id: 'coffee' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('searches conditions offline and shows an honest no-results state', async () => {
    await render(<CatalogList category="diseases" />);
    await fireEvent.changeText(screen.getByLabelText('Tìm bệnh và tình trạng'), 'khong-co-tinh-trang-nay');
    expect(await screen.findByRole('header', { name: 'Không có kết quả phù hợp' })).toBeVisible();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
    expect(screen.queryByRole('header', { name: 'Không có kết quả phù hợp' })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not fabricate a missing local record or request a slug as a backend ID', async () => {
    await render(<CatalogDetail category="diseases" id="unknown-local-condition" />);
    expect(await screen.findByRole('header', { name: 'Nội dung không khả dụng' })).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('shows usable filters for the bundled medicine catalog without any API', async () => {
    await render(<CatalogList category="medicines" />);
    expect(await screen.findByRole('header', { name: 'Chưa có nội dung' })).toBeVisible();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Cây trồng: Tất cả' }));
    await userEvent.setup().press(screen.getByRole('radio', { name: 'Cà phê' }));
    await userEvent.setup().press(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(screen.getByRole('button', { name: 'Cây trồng: Cà phê' })).toBeEnabled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['plants', 'diseases', 'medicines', 'documents'] as const)('does not fetch missing %s UUID details from a backend', async (category) => {
    await render(<CatalogDetail category={category} id="10000000-0000-4000-8000-000000000001" />);
    expect(await screen.findByRole('header', { name: 'Nội dung không khả dụng' })).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });
});
