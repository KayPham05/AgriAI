import { act, fireEvent, render, renderHook, screen, userEvent, waitFor } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { router } from 'expo-router';

import { CatalogList } from '@/features/catalog/CatalogList';
import { useCatalogList } from '@/features/catalog/useCatalogList';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));

describe('bundled catalog lists', () => {
  beforeEach(() => { jest.clearAllMocks(); });

  it('applies the last search after 100 ms and resets the page', async () => {
    jest.useFakeTimers();
    try {
      const { result } = await renderHook(() => useCatalogList('plants'));
      await act(() => result.current.changePage(2));
      await act(() => result.current.changeSearch('1'));
      await act(() => { jest.advanceTimersByTime(50); });
      await act(() => result.current.changeSearch('x'));
      expect(result.current.search).toBe('x');
      await act(() => { jest.advanceTimersByTime(99); });
      expect(result.current.selectedPage).toBe(2);
      await act(() => { jest.advanceTimersByTime(1); });
      expect(result.current.selectedPage).toBe(1);
      expect(result.current.items[0]?.id).toBe('mango');
    } finally { jest.useRealTimers(); }
  });

  it('filters plants by their bundled group and returns to the first page', async () => {
    await render(<CatalogList category="plants" />);
    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Tiếp' }));
    await user.press(screen.getByRole('button', { name: 'Nhóm cây: Tất cả' }));
    await user.press(screen.getByRole('radio', { name: 'Cây ăn trái' }));
    await user.press(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(screen.getByText('Trang 1 / 2')).toBeVisible();
    expect(screen.getByText('7 cây trồng')).toBeVisible();
    expect(screen.getByText('Xoài')).toBeVisible();
    expect(screen.queryByText('Cà phê')).toBeNull();
    await user.press(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(screen.getByText('14 cây trồng')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Nhóm cây: Tất cả' })).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('combines crop and condition filters with local text search', async () => {
    await render(<CatalogList category="diseases" />);
    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Cây trồng: Tất cả' }));
    await user.press(screen.getByRole('radio', { name: 'Cà chua' }));
    await user.press(screen.getByRole('button', { name: 'Áp dụng' }));
    await user.press(screen.getByRole('button', { name: 'Loại tình trạng: Tất cả' }));
    await user.press(screen.getByRole('radio', { name: 'Khỏe mạnh' }));
    await user.press(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(screen.getByText('1 tình trạng')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Lá khỏe mạnh. Cà chua' })).toBeVisible();
    await fireEvent.changeText(screen.getByLabelText('Tìm bệnh và tình trạng'), 'ri sat');
    expect(await screen.findByRole('header', { name: 'Không có kết quả phù hợp' })).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('replaces the disease page and searches across the whole offline catalog', async () => {
    await render(<CatalogList category="diseases" />);
    const user = userEvent.setup();
    const next = () => screen.getByRole('button', { name: 'Tiếp' });
    expect(screen.getByText('Trang 1 / 16')).toBeVisible();
    expect(screen.getAllByRole('button', { name: /\. / })).toHaveLength(5);
    await user.press(next());
    expect(screen.getByText('Trang 2 / 16')).toBeVisible();

    await fireEvent.changeText(screen.getByLabelText('Tìm bệnh và tình trạng'), 'phoma');
    expect(await screen.findByText('Đốm cháy Phoma')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Tiếp' })).toBeNull();
    await user.press(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
    expect(screen.getByText('Trang 1 / 16')).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('filters bundled plants and restores the list without a request', async () => {
    await render(<CatalogList category="plants" />);
    expect(screen.getByText('Lúa nước')).toBeVisible();
    await fireEvent.changeText(screen.getByLabelText('Tìm cây trồng'), 'lua');
    expect(screen.getByText('Lúa nước')).toBeVisible();
    await waitFor(() => expect(screen.queryByText('Bắp (Ngô)')).toBeNull());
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
    await fireEvent.changeText(screen.getByLabelText('Tìm bệnh và tình trạng'), 'khoe manh');
    expect((await screen.findAllByText('Lá khỏe mạnh')).length).toBeGreaterThan(0);
    await fireEvent.changeText(screen.getByLabelText('Tìm bệnh và tình trạng'), 'missing');
    expect(await screen.findByRole('header', { name: 'Không có kết quả phù hợp' })).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('selects the matching web leaf without downloading relation pages', async () => {
    await render(<CatalogList category="diseases" />);
    await fireEvent.changeText(screen.getByLabelText('Tìm bệnh và tình trạng'), 'dom nau');
    expect(await screen.findByLabelText('Ảnh Đốm nâu')).toHaveProp('source', require('../../assets/catalog/leaves/rice-brown-spot.webp'));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('offers a source for medicines when there are no bundled products', async () => {
    await render(<CatalogList category="medicines" />);
    expect(screen.getByRole('header', { name: 'Chưa có nội dung' })).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tải thêm' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Tra cứu nguồn chính thức' })).toBeEnabled();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Về Tra cứu' }));
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/catalog');
    expect(fetch).not.toHaveBeenCalled();
  });
});
