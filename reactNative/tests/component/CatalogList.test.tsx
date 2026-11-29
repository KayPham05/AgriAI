import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { router } from 'expo-router';

import { CatalogList } from '@/features/catalog/CatalogList';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), replace: jest.fn(), push: jest.fn() } }));

const rice = { id: '10000000-0000-4000-8000-000000000001', name: 'Rice', vietnameseName: 'Lúa', scientificName: 'Oryza sativa', description: null, category: 'Grain', isActive: true, createdAt: '2026-11-01T00:00:00Z', imageUrl: null };
const corn = { ...rice, id: '10000000-0000-4000-8000-000000000002', name: 'Corn', vietnameseName: null, scientificName: 'Zea mays' };
const medicine = (id: string, name: string) => ({ id, productName: name, activeIngredient: 'Hoạt chất tham khảo', targetUse: '', sourceUrl: 'https://example.test', safetyWarning: 'Đọc nhãn', labelReference: 'Nhãn', isApproved: true, isPublic: true, isActive: true, createdAt: rice.createdAt, updatedAt: rice.createdAt, uses: [] });
const page = (items: unknown[], pageNumber = 1, totalCount = items.length) => ({ items, pageNumber, pageSize: 20, totalCount, totalPages: Math.ceil(totalCount / 20), hasNextPage: pageNumber * 20 < totalCount, hasPreviousPage: pageNumber > 1 });
const reply = (body: unknown) => ({ status: 200, json: async () => body }) as never;

describe('public catalog lists', () => {
  const originalOrigin = process.env.EXPO_PUBLIC_API_URL;
  beforeEach(() => { jest.clearAllMocks(); process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test'; });
  afterAll(() => { if (originalOrigin === undefined) delete process.env.EXPO_PUBLIC_API_URL; else process.env.EXPO_PUBLIC_API_URL = originalOrigin; });

  it('filters the loaded plant collection and restores it without requesting a fake search API', async () => {
    jest.mocked(fetch).mockResolvedValue(reply([rice, corn]));
    await render(<CatalogList category="plants" />);
    expect(await screen.findByText('Lúa')).toBeVisible();
    await fireEvent.changeText(screen.getByLabelText('Tìm theo tên'), 'lua');
    expect(screen.getByText('Lúa')).toBeVisible();
    expect(screen.queryByText('Corn')).toBeNull();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
    expect(screen.getByText('Corn')).toBeVisible();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('retains plant information when its public thumbnail fails', async () => {
    jest.mocked(fetch).mockResolvedValue(reply([{ ...rice, imageUrl: `/api/catalog/plants/${rice.id}/image` }]));
    await render(<CatalogList category="plants" />);
    await fireEvent(await screen.findByLabelText('Ảnh Lúa'), 'error');
    expect(screen.getByText('Lúa')).toBeVisible();
    expect(screen.getByText('Oryza sativa')).toBeVisible();
    expect(screen.getByLabelText('Ảnh Lúa')).toBeVisible();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Lúa. Oryza sativa' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/plants/[id]', params: { id: rice.id } });
  });

  it('shows a request failure and allows retry instead of showing an empty catalog', async () => {
    jest.mocked(fetch).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(reply([]));
    await render(<CatalogList category="plants" />);
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('header', { name: 'Chưa có nội dung' })).toBeVisible();
  });

  it('reports a missing backend origin without sending a request', async () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    await render(<CatalogList category="plants" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa cấu hình địa chỉ API hợp lệ.');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('shows a timeout without turning it into an empty collection', async () => {
    jest.useFakeTimers();
    try {
      jest.mocked(fetch).mockImplementation((_url, init) => new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      }));
      await render(<CatalogList category="plants" />);
      await act(async () => { await jest.advanceTimersByTimeAsync(10_000); });
      expect(screen.getByRole('alert')).toHaveTextContent(/Máy chủ phản hồi chậm/);
      expect(screen.queryByRole('header', { name: 'Chưa có nội dung' })).toBeNull();
    } finally { await screen.unmount(); jest.useRealTimers(); }
  });

  it('replaces page 2 on a new query and discards a response from the previous query', async () => {
    let resolveOld!: (value: never) => void;
    jest.mocked(fetch).mockImplementation(async (url) => {
      const parsed = new URL(String(url));
      if (parsed.pathname === '/api/plants' || parsed.pathname === '/api/diseases') return reply([]);
      if (parsed.searchParams.get('search') === 'old') return new Promise((resolve) => { resolveOld = resolve; });
      if (parsed.searchParams.get('search') === 'new') return reply(page([medicine('new-id', 'Kết quả mới')]));
      return parsed.searchParams.get('pageNumber') === '2'
        ? reply(page([medicine('second-id', 'Trang hai')], 2, 21))
        : reply(page([medicine('first-id', 'Trang một')], 1, 21));
    });
    await render(<CatalogList category="medicines" />);
    expect(await screen.findByText('Trang một')).toBeVisible();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Tải thêm' }));
    expect(await screen.findByText('Trang hai')).toBeVisible();
    await fireEvent.changeText(screen.getByLabelText('Tìm theo tên'), 'old');
    await waitFor(() => expect(resolveOld).toBeDefined());
    await fireEvent.changeText(screen.getByLabelText('Tìm theo tên'), 'new');
    expect(await screen.findByText('Kết quả mới')).toBeVisible();
    await act(async () => resolveOld(reply(page([medicine('stale', 'Kết quả cũ')]))));
    expect(screen.queryByText('Kết quả cũ')).toBeNull();
    expect(screen.queryByText('Trang hai')).toBeNull();
    const lastQuery = new URL(String(jest.mocked(fetch).mock.calls.at(-1)?.[0]));
    expect(lastQuery.searchParams.get('pageNumber')).toBe('1');
    expect(lastQuery.pathname).toBe('/api/medicines');
  });

  it('renders document titles without fabricating summary or author fields', async () => {
    jest.mocked(fetch).mockImplementation(async (url) => String(url).includes('/knowledge-documents')
      ? reply(page([{ id: rice.id, title: 'Chăm sóc cây', content: '<script>unsafe()</script>', sourceUrl: '', isApproved: true, isPublic: true, isActive: true, createdAt: rice.createdAt, updatedAt: rice.createdAt, plantDiseaseIds: [] }]))
      : reply([]));
    await render(<CatalogList category="documents" />);
    expect(await screen.findByText('Chăm sóc cây')).toBeVisible();
    expect(screen.queryByText(/unsafe|Tác giả|Tóm tắt/)).toBeNull();
  });

  it('applies a single plant filter to page 1 and keeps the public API route', async () => {
    jest.mocked(fetch).mockImplementation(async (url) => {
      const parsed = new URL(String(url));
      if (parsed.pathname === '/api/plants') return reply([rice, corn]);
      if (parsed.pathname === '/api/diseases') return reply([]);
      return reply(page([medicine('filtered', parsed.searchParams.get('plantId') ? 'Theo cây đã chọn' : 'Tất cả thuốc')]));
    });
    await render(<CatalogList category="medicines" />);
    const user = userEvent.setup();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cây trồng: Tất cả' })).toBeEnabled());
    await user.press(await screen.findByRole('button', { name: 'Cây trồng: Tất cả' }));
    await user.press(screen.getByRole('radio', { name: 'Lúa' }));
    await user.press(screen.getByRole('radio', { name: 'Corn' }));
    expect(screen.getByRole('radio', { name: 'Lúa' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Corn' })).toBeChecked();
    await user.press(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(await screen.findByText('Theo cây đã chọn')).toBeVisible();
    const lastUrl = new URL(String(jest.mocked(fetch).mock.calls.at(-1)?.[0]));
    expect(lastUrl.searchParams.get('plantId')).toBe(corn.id);
    expect(lastUrl.searchParams.get('pageNumber')).toBe('1');
    expect(lastUrl.pathname).toBe('/api/medicines');
  });

  it('keeps already loaded items when loading more fails and retries the same next page', async () => {
    let secondPageAttempts = 0;
    jest.mocked(fetch).mockImplementation(async (url) => {
      const parsed = new URL(String(url));
      if (parsed.pathname !== '/api/medicines') return reply([]);
      if (parsed.searchParams.get('pageNumber') === '1') return reply(page([medicine('one', 'Đã tải')], 1, 21));
      if (++secondPageAttempts === 1) throw new Error('offline');
      return reply(page([medicine('two', 'Tải tiếp thành công')], 2, 21));
    });
    await render(<CatalogList category="medicines" />);
    const user = userEvent.setup();
    await user.press(await screen.findByRole('button', { name: 'Tải thêm' }));
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByText('Đã tải')).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Tải tiếp thành công')).toBeVisible();
    expect(screen.getByText('Đã tải')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Tải thêm' })).toBeNull();
  });

  it('keeps name and Healthy metadata visible when filtering diseases by their original name', async () => {
    jest.mocked(fetch).mockResolvedValue(reply([{ ...rice, name: 'Healthy', vietnameseName: 'Khỏe mạnh', conditionType: 'Healthy', symptoms: null, treatment: null, prevention: null, isContentApproved: false }]));
    await render(<CatalogList category="diseases" />);
    expect(await screen.findByText('Khỏe mạnh')).toBeVisible();
    await fireEvent.changeText(screen.getByLabelText('Tìm theo tên'), 'healthy');
    expect(screen.getByText('Khỏe mạnh')).toBeVisible();
    expect(screen.getByText('Healthy')).toBeVisible();
    await fireEvent.changeText(screen.getByLabelText('Tìm theo tên'), 'missing');
    expect(screen.getByRole('header', { name: 'Không có kết quả phù hợp' })).toBeVisible();
    const diseaseRequests = jest.mocked(fetch).mock.calls.filter(([url]) => new URL(String(url)).pathname === '/api/diseases');
    expect(diseaseRequests).toHaveLength(1);
    expect(String(diseaseRequests[0][0])).toBe('https://api.example.test/api/diseases');
  });

  it('loads public relation pages once for the disease list and selects the matching web leaf', async () => {
    const unrelated = Array.from({ length: 20 }, (_, index) => ({ id: `30000000-0000-4000-8000-${String(index).padStart(12, '0')}`, plantId: rice.id, diseaseId: corn.id, plantName: 'Rice', diseaseName: 'Other', className: 'Lua___Khoe_manh', isActive: true }));
    jest.mocked(fetch).mockImplementation(async (url) => {
      const parsed = new URL(String(url));
      if (parsed.pathname === '/api/diseases') return reply([{ ...rice, name: 'Dom_nau', vietnameseName: 'Đốm nâu', conditionType: 'Disease' }]);
      return parsed.searchParams.get('pageNumber') === '1' ? reply(page(unrelated, 1, 21))
        : reply(page([{ ...unrelated[0], id: '40000000-0000-4000-8000-000000000001', diseaseId: rice.id, className: 'Lua___Dom_nau' }], 2, 21));
    });
    await render(<CatalogList category="diseases" />);
    expect(await screen.findByLabelText('Ảnh Đốm nâu')).toHaveProp('source', require('../../assets/catalog/leaves/rice-brown-spot.webp'));
    const requests = jest.mocked(fetch).mock.calls.filter(([url]) => new URL(String(url)).pathname === '/api/plant-diseases');
    expect(requests).toHaveLength(2);
    expect(new URL(String(requests[1][0])).searchParams.get('pageNumber')).toBe('2');
    expect(requests[0][1]).toMatchObject({ headers: { Accept: 'application/json' }, credentials: 'omit' });
  });
});
