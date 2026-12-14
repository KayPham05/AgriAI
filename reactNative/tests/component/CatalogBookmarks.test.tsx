import { render, screen, userEvent } from '@testing-library/react-native';
import { getItemAsync, setItemAsync } from 'expo-secure-store';
import { router } from 'expo-router';
import SavedCatalogRoute from '@/app/catalog/saved';
import { CatalogBookmarkButton } from '@/features/catalog/CatalogBookmarkButton';
import { readCatalogBookmarks, toggleCatalogBookmark } from '@/features/catalog/catalogBookmarks';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), WHEN_UNLOCKED_THIS_DEVICE_ONLY: 3 }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));

beforeEach(() => {
  let stored: string | null = null;
  jest.mocked(getItemAsync).mockImplementation(async () => stored);
  jest.mocked(setItemAsync).mockImplementation(async (_key, value) => { stored = value; });
});

it('persists a bookmark across mounts and removes it on request', async () => {
  const first = await render(<CatalogBookmarkButton category="plants" id="tomato" />);
  const user = userEvent.setup();
  await user.press(await screen.findByRole('button', { name: 'Lưu để xem lại', disabled: false }));
  expect(await screen.findByRole('button', { name: 'Bỏ lưu mục này', disabled: false })).toBeVisible();
  await first.unmount();
  await render(<CatalogBookmarkButton category="plants" id="tomato" />);
  await user.press(await screen.findByRole('button', { name: 'Bỏ lưu mục này', disabled: false }));
  expect(await screen.findByRole('button', { name: 'Lưu để xem lại', disabled: false })).toBeVisible();
  expect(await readCatalogBookmarks()).toEqual([]);
});

it('preserves both entries when two bookmark writes are requested together', async () => {
  const plant = { category: 'plants', id: 'tomato' } as const;
  const condition = { category: 'diseases', id: 'tomato-bacterial-spot' } as const;
  await Promise.all([toggleCatalogBookmark(plant), toggleCatalogBookmark(condition)]);
  expect(await readCatalogBookmarks()).toEqual([condition, plant]);
});

it('reopens the bookmarked offline record from the saved list', async () => {
  await toggleCatalogBookmark({ category: 'diseases', id: 'tomato-bacterial-spot' });
  await render(<SavedCatalogRoute />);
  await userEvent.setup().press(await screen.findByRole('button', { name: 'Đốm vi khuẩn' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/diseases/[id]', params: { id: 'tomato-bacterial-spot' } });
});

it('displays and reopens a live API UUID bookmark using its saved title', async () => {
  const liveId = 'c249a312-90f8-4f6a-9a77-0123456789ab';
  await toggleCatalogBookmark({ category: 'plants', id: liveId, title: 'Cà chua' });
  await render(<SavedCatalogRoute />);
  await userEvent.setup().press(await screen.findByRole('button', { name: 'Cà chua' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/plants/[id]', params: { id: liveId } });
});
