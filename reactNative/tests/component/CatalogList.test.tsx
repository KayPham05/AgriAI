import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { router } from 'expo-router';

import { CatalogList } from '@/features/catalog/CatalogList';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));

describe('bundled catalog lists', () => {
  beforeEach(() => { jest.clearAllMocks(); });

  it('filters bundled plants and restores the list without a request', async () => {
    await render(<CatalogList category="plants" />);
    expect(screen.getByText('Lúa nước')).toBeVisible();
    await fireEvent.changeText(screen.getByLabelText('Tìm theo tên'), 'lua');
    expect(screen.getByText('Lúa nước')).toBeVisible();
    expect(screen.queryByText('Bắp (Ngô)')).toBeNull();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
    expect(screen.getByText('Bắp (Ngô)')).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('retains plant information and navigation when its bundled thumbnail fails', async () => {
    await render(<CatalogList category="plants" />);
    await fireEvent(screen.getByLabelText('Ảnh Lúa nước'), 'error');
    expect(screen.getByText('Lúa nước')).toBeVisible();
    expect(screen.getByText('Oryza sativa')).toBeVisible();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Lúa nước. Oryza sativa' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/plants/[id]', params: { id: 'rice' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps healthy conditions searchable without turning them into diseases', async () => {
    await render(<CatalogList category="diseases" />);
    await fireEvent.changeText(screen.getByLabelText('Tìm theo tên'), 'khoe manh');
    expect(screen.getAllByText('Lá khỏe mạnh').length).toBeGreaterThan(0);
    await fireEvent.changeText(screen.getByLabelText('Tìm theo tên'), 'missing');
    expect(screen.getByRole('header', { name: 'Không có kết quả phù hợp' })).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('selects the matching web leaf without downloading relation pages', async () => {
    await render(<CatalogList category="diseases" />);
    await fireEvent.changeText(screen.getByLabelText('Tìm theo tên'), 'dom nau');
    expect(screen.getByLabelText('Ảnh Đốm nâu')).toHaveProp('source', require('../../assets/catalog/leaves/rice-brown-spot.webp'));
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['medicines', 'documents'] as const)('does not show a network failure or invented content for empty %s', async (category) => {
    await render(<CatalogList category={category} />);
    expect(screen.getByRole('header', { name: 'Chưa có nội dung' })).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tải thêm' })).toBeNull();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Về Tra cứu' }));
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/catalog');
    expect(fetch).not.toHaveBeenCalled();
  });
});
