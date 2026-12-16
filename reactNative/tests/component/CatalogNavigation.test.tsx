import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import CatalogRoute from '@/app/(tabs)/catalog';
import { readCatalogBookmarks } from '@/features/catalog/catalogBookmarks';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useFocusEffect: (callback: () => void) => jest.requireActual('react').useEffect(callback, [callback]),
}));
jest.mock('@/features/catalog/catalogBookmarks', () => ({ readCatalogBookmarks: jest.fn() }));
let mockSessionStatus = 'user';
jest.mock('@/features/auth/StartupSession', () => ({
  useStartupSession: () => ({ session: { status: mockSessionStatus } }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockSessionStatus = 'user';
  jest.mocked(readCatalogBookmarks).mockResolvedValue([]);
});

it('requires login before showing catalog categories to a guest', async () => {
  mockSessionStatus = 'guest';
  await render(<CatalogRoute />);

  expect(screen.queryByRole('button', { name: /^Cây trồng\./ })).toBeNull();
  expect(readCatalogBookmarks).not.toHaveBeenCalled();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Đăng nhập' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/login', params: { returnTo: '/(tabs)/catalog' } });
});

describe('S26 signed-in catalog entry points', () => {
  it.each([
    [/^Cây trồng\./, '/catalog/plants'],
    [/^Bệnh và tình trạng\./, '/catalog/diseases'],
    [/^Thuốc tham khảo\./, '/catalog/medicines'],
  ])('opens the correct list for %s after authentication', async (label, pathname) => {
    await render(<CatalogRoute />);
    const entry = screen.getByRole('button', { name: label });
    expect(entry).toBeEnabled();
    await userEvent.setup().press(entry);
    expect(router.push).toHaveBeenCalledWith(pathname);
    expect(screen.getByLabelText('Tìm cây trồng, sâu bệnh')).toBeVisible();
  });
});

it('uses the disease catalog as the entry point for symptoms and care guidance', async () => {
  await render(<CatalogRoute />);
  expect(screen.queryByRole('button', { name: /^Tài liệu\./ })).toBeNull();
  expect(screen.getByText('Triệu chứng và cách chăm sóc')).toBeVisible();
});

it('counts the available bookmarks and navigates from the catalog shortcuts', async () => {
  jest.mocked(readCatalogBookmarks).mockResolvedValue([
    { category: 'plants', id: 'tomato' },
    { category: 'plants', id: 'unavailable-crop' },
  ]);
  await render(<CatalogRoute />);

  const user = userEvent.setup();
  await user.press(await screen.findByRole('button', { name: 'Đã lưu 1 mục' }));
  expect(router.push).toHaveBeenCalledWith('/catalog/saved');
  await user.press(screen.getByRole('button', { name: 'Cà chua' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/plants/[id]', params: { id: 'tomato' } });
  expect(screen.queryByRole('button', { name: 'Cài đặt' })).toBeNull();
});
