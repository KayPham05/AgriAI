import { act, fireEvent, render, renderHook, screen, userEvent } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import { CatalogList } from '@/features/catalog/CatalogList';
import { CatalogDetail } from '@/features/catalog/CatalogDetail';
import { useCatalogList } from '@/features/catalog/useCatalogList';
import CatalogRoute from '@/app/(tabs)/catalog';

// Content-file fixtures prove that future JSON additions need no UI or API changes.
// They are not shipped reference records or claims of a live API integration.
jest.mock('@/features/catalog/catalogSupplementalData.json', () => ({
  medicines: Array.from({ length: 21 }, (_, index) => ({
    id: `reference-${index}`, productName: `Tham khảo ${index}`, activeIngredient: 'Hoạt chất từ nhãn',
    safetyWarning: 'Cảnh báo nguyên văn từ nhãn', labelReference: 'Nhãn tham khảo', sourceUrl: 'javascript:unsafe()',
    plantIds: index === 20 ? ['rice'] : ['coffee'], diseaseIds: ['coffee-leaf-rust'],
    uses: index === 0 ? [{ plantDiseaseId: 'coffee-rust-pair', labelDirections: 'Nguyên văn nhãn', isApproved: false }]
      : index === 1 ? [{ plantDiseaseId: 'broken-pair', labelDirections: 'Hướng dẫn chưa gắn quan hệ', isApproved: false }] : [],
  })),
  documents: [{ id: 'care-note', title: 'Hướng dẫn đọc nhãn', content: '<h2>Quan sát lá</h2><p>Nội dung &amp; an toàn.</p><script>unsafe()</script>',
    sourceUrl: 'https://example.test/guide', plantDiseaseIds: ['coffee-rust-pair', 'missing-pair'] }],
  relations: [{ id: 'coffee-rust-pair', plantId: 'coffee', diseaseId: 'coffee-leaf-rust' },
    { id: 'broken-pair', plantId: 'missing-plant', diseaseId: 'coffee-leaf-rust' }],
}));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('@/features/auth/StartupSession', () => ({ useStartupSession: () => ({ session: { status: 'user' } }) }));
jest.mock('expo-router', () => ({
  router: { canGoBack: () => false, back: jest.fn(), replace: jest.fn(), push: jest.fn() },
  useFocusEffect: (callback: () => void) => jest.requireActual('react').useEffect(callback, [callback]),
}));

describe('future bundled medicine/document content', () => {
  beforeEach(() => jest.clearAllMocks());

  it('automatically makes populated reference categories available without an empty-content label', async () => {
    await render(<CatalogRoute />);
    expect(screen.queryByText('Sắp có')).toBeNull();
    expect(screen.getByText('Thông tin tham khảo và nguồn')).toBeVisible();
    await userEvent.setup().press(screen.getByRole('button', { name: /^Thuốc tham khảo\./ }));
    expect(router.push).toHaveBeenCalledWith('/catalog/medicines');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('automatically renders added medicines, searches locally and resets pagination on query change', async () => {
    await render(<CatalogList category="medicines" />);
    expect(await screen.findByText('Tham khảo 0')).toBeVisible();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Tải thêm' }));
    await fireEvent.changeText(screen.getByLabelText('Tìm thuốc tham khảo'), 'Tham khảo 20');
    expect(await screen.findByText('1 thuốc tham khảo')).toBeVisible();
    expect(screen.getByText('Tham khảo 20')).toBeVisible();
    expect(screen.queryByText('Tham khảo 0')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tải thêm' })).toBeNull();
    await userEvent.setup().press(screen.getByRole('button', { name: /Tham khảo 20/ }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/medicines/[id]', params: { id: 'reference-20' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('filters bundled medicines by a local plant ID without a request', async () => {
    await render(<CatalogList category="medicines" />);
    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Cây trồng: Tất cả' }));
    await user.press(screen.getByRole('radio', { name: 'Lúa nước' }));
    await user.press(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(screen.getByText('Tham khảo 20')).toBeVisible();
    expect(screen.queryByText('Tham khảo 0')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('renders an added medicine with exact warning and safe resolved relations', async () => {
    await render(<CatalogDetail category="medicines" id="reference-0" />);
    expect(await screen.findByText('Cảnh báo nguyên văn từ nhãn')).toBeVisible();
    expect(screen.getByText('Nguyên văn nhãn')).toBeVisible();
    expect(screen.getByText('Hướng dẫn này chưa được duyệt.')).toBeVisible();
    expect(screen.queryByRole('link')).toBeNull();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Cà phê' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/plants/[id]', params: { id: 'coffee' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('automatically renders an added document in its list and filters by its resolved relation', async () => {
    await render(<CatalogList category="documents" />);
    expect(await screen.findByText('Hướng dẫn đọc nhãn')).toBeVisible();
    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Cây trồng: Tất cả' }));
    await user.press(screen.getByRole('radio', { name: 'Cà phê' }));
    await user.press(screen.getByRole('button', { name: 'Áp dụng' }));
    await user.press(screen.getByRole('button', { name: 'Hướng dẫn đọc nhãn' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/documents/[id]', params: { id: 'care-note' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sanitizes added document content and never creates a link for an unresolved pair', async () => {
    await render(<CatalogDetail category="documents" id="care-note" />);
    expect(await screen.findByText(/Quan sát lá/)).toHaveTextContent(/Nội dung & an toàn\./);
    expect(screen.queryByText(/unsafe/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Nguồn: example.test' })).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Cà phê' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /missing/ })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('retains medicine directions when their referenced pair cannot be resolved', async () => {
    await render(<CatalogDetail category="medicines" id="reference-1" />);
    expect(screen.getByText('Hướng dẫn chưa gắn quan hệ')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Cà phê' })).toBeNull();
    expect(screen.queryByRole('button', { name: /missing/ })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('shows a source handoff failure without losing the document', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no browser'));
    try {
      await render(<CatalogDetail category="documents" id="care-note" />);
      await userEvent.setup().press(screen.getByRole('link', { name: 'Nguồn: example.test' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/Không thể mở liên kết/);
      expect(screen.getByRole('header', { name: 'Hướng dẫn đọc nhãn' })).toBeVisible();
      expect(open).toHaveBeenCalledWith('https://example.test/guide');
    } finally { open.mockRestore(); }
  });

  it('does not duplicate a plant condition when a supplemental record adds another relation ID for it', async () => {
    await render(<CatalogDetail category="plants" id="coffee" />);
    expect(screen.getAllByRole('button', { name: /rỉ sắt/i })).toHaveLength(1);
  });

  it('stops pagination at the final local page and resets it when the disease filter changes', async () => {
    const { result } = await renderHook(() => useCatalogList('medicines'));
    expect(result.current.items).toHaveLength(20);
    await act(() => result.current.loadMore());
    expect(result.current.items).toHaveLength(21);
    expect(result.current.pageNumber).toBe(2);
    await act(() => result.current.loadMore());
    expect(result.current.pageNumber).toBe(2);
    await act(() => result.current.changeFilter('disease', 'rice-brown-spot'));
    expect(result.current.pageNumber).toBe(1);
    expect(result.current.items).toEqual([]);
    await act(() => result.current.changeFilter('disease', 'coffee-leaf-rust'));
    expect(result.current.items).toHaveLength(20);
    expect(fetch).not.toHaveBeenCalled();
  });
});
