import { act, render, screen, userEvent } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import { CatalogDetail } from '@/features/catalog/CatalogDetail';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn().mockReturnValue(true) } }));
const id = '10000000-0000-4000-8000-000000000001';
const diseaseId = '20000000-0000-4000-8000-000000000002';
const pairId = '30000000-0000-4000-8000-000000000003';
const plant = { id, name: 'Rice', vietnameseName: 'Lúa', scientificName: null, description: null, isActive: true, createdAt: '2026-11-01', category: 'Grain', imageUrl: null };
const disease = { ...plant, id: diseaseId, name: 'Brown spot', vietnameseName: 'Đốm nâu', symptoms: null, treatment: null, prevention: null, conditionType: 'Disease', isContentApproved: false };
const pair = { id: pairId, plantId: id, diseaseId, plantName: 'Rice', diseaseName: 'Brown spot', isActive: true, plantIsActive: true, diseaseIsActive: true, className: null, classIndex: null, conditionType: 'Disease' };
const page = (items: unknown[], pageNumber = 1, totalCount = items.length) => ({ items, pageNumber, pageSize: 20, totalCount });
const reply = (body: unknown, status = 200) => ({ status, json: async () => body }) as never;

describe('public catalog details', () => {
  const originalOrigin = process.env.EXPO_PUBLIC_API_URL;
  beforeEach(() => { jest.clearAllMocks(); process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test'; });
  afterAll(() => { if (originalOrigin === undefined) delete process.env.EXPO_PUBLIC_API_URL; else process.env.EXPO_PUBLIC_API_URL = originalOrigin; });

  it('shows missing plant fields honestly and opens the related disease by diseaseId', async () => {
    jest.mocked(fetch).mockImplementation(async (url) => String(url).includes('/plant-diseases') ? reply(page([pair])) : reply(plant));
    await render(<CatalogDetail category="plants" id={id} />);
    expect(await screen.findByRole('header', { name: 'Lúa' })).toBeVisible();
    expect(screen.getAllByText('Đang cập nhật.')).toHaveLength(2);
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Brown spot' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/diseases/[id]', params: { id: diseaseId } });
    expect(router.push).not.toHaveBeenCalledWith(expect.objectContaining({ params: { id: pairId } }));
  });

  it('preserves disease sections without an approval badge and pages related plants', async () => {
    jest.mocked(fetch).mockImplementation(async (url) => {
      const parsed = new URL(String(url));
      if (parsed.pathname.includes('/diseases/')) return reply(disease);
      return parsed.searchParams.get('pageNumber') === '2' ? reply(page([{ ...pair, id: '40000000-0000-4000-8000-000000000004', plantId: pairId, plantName: 'Another plant' }], 2, 21)) : reply(page([pair], 1, 21));
    });
    await render(<CatalogDetail category="diseases" id={diseaseId} />);
    expect(await screen.findByRole('header', { name: 'Đốm nâu' })).toBeVisible();
    expect(screen.queryByText('Nội dung đã được duyệt')).toBeNull();
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Tải thêm quan hệ' }));
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Another plant' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/plants/[id]', params: { id: pairId } });
  });

  it.each(['plants', 'diseases', 'medicines', 'documents'] as const)('shows %s 404 and a valid way back to its list', async (category) => {
    jest.mocked(fetch).mockResolvedValue(reply(null, 404));
    await render(<CatalogDetail category={category} id={id} />);
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Về danh sách' }));
    expect(router.replace).toHaveBeenCalledWith(`/catalog/${category}`);
    expect(screen.queryByRole('header', { name: 'Lúa' })).toBeNull();
  });

  it('renders the exact medicine warning/label and keeps unresolved use directions separate from disease links', async () => {
    jest.mocked(fetch).mockImplementation(async (url) => String(url).includes('/plant-diseases') ? reply(page([])) : reply({ id, productName: 'Tham khảo A', activeIngredient: 'Hoạt chất A', targetUse: 'Cây trong nhãn', sourceUrl: 'javascript:unsafe()', safetyWarning: 'Chỉ dùng theo nhãn', labelReference: 'Nhãn A', isApproved: false, isPublic: true, isActive: true, createdAt: '', updatedAt: '', uses: [{ plantDiseaseId: pairId, labelDirections: 'Nguyên văn hướng dẫn từ nhãn', isApproved: false }] }));
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    try {
      await render(<CatalogDetail category="medicines" id={id} />);
      expect(await screen.findByText('Chỉ dùng theo nhãn')).toBeVisible();
      expect(screen.getByText('Nhãn A')).toBeVisible();
      expect(await screen.findByText('Nguyên văn hướng dẫn từ nhãn')).toBeVisible();
      expect(screen.queryByRole('link')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Brown spot' })).toBeNull();
      expect(open).not.toHaveBeenCalled();
    } finally { open.mockRestore(); }
  });

  it('renders restricted document text and resolves pair IDs before exposing plant/disease navigation', async () => {
    jest.mocked(fetch).mockImplementation(async (url) => String(url).includes('/plant-diseases') ? reply(page([pair])) : reply({ id, title: 'Hướng dẫn', content: '<h2>Quan sát lá</h2><p>Nội dung dài &amp; an toàn.</p><script>unsafe()</script>', sourceUrl: 'https://example.test/doc', isApproved: true, isPublic: true, isActive: true, createdAt: '', updatedAt: '', plantDiseaseIds: [pairId, id] }));
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no browser'));
    try {
      await render(<CatalogDetail category="documents" id={id} />);
      expect(await screen.findByText(/Quan sát lá/)).toHaveTextContent(/Nội dung dài & an toàn/);
      expect(screen.queryByText(/unsafe/)).toBeNull();
      await userEvent.setup().press(await screen.findByRole('button', { name: 'Brown spot' }));
      expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/diseases/[id]', params: { id: diseaseId } });
      await userEvent.setup().press(screen.getByRole('link', { name: 'Nguồn: example.test' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/Không thể mở liên kết/);
      expect(open).toHaveBeenCalledWith('https://example.test/doc');
    } finally { open.mockRestore(); }
  });

  it('does not display a late detail after its owner route unmounts', async () => {
    let resolve!: (value: never) => void;
    jest.mocked(fetch).mockImplementation(() => new Promise((done) => { resolve = done; }));
    const view = await render(<CatalogDetail category="plants" id={id} />);
    await view.unmount();
    await act(async () => resolve(reply(plant)));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('retries the main request and independently retries relations without losing the detail', async () => {
    let detailAttempts = 0;
    let relationAttempts = 0;
    jest.mocked(fetch).mockImplementation(async (url) => {
      if (String(url).includes('/plant-diseases')) return ++relationAttempts === 1 ? reply(null, 503) : reply(page([pair]));
      return ++detailAttempts === 1 ? reply(null, 503) : reply(plant);
    });
    await render(<CatalogDetail category="plants" id={id} />);
    const user = userEvent.setup();
    await user.press(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('header', { name: 'Lúa' })).toBeVisible();
    await user.press(await screen.findByRole('button', { name: 'Thử lại quan hệ' }));
    expect(await screen.findByRole('button', { name: 'Brown spot' })).toBeVisible();
    expect(screen.getByRole('header', { name: 'Lúa' })).toBeVisible();
  });
});
