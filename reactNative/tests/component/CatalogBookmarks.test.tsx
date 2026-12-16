import { render, screen, userEvent } from '@testing-library/react-native';
import { getItemAsync, setItemAsync } from 'expo-secure-store';
import { router } from 'expo-router';
import SavedCatalogRoute from '@/app/catalog/saved';
import { CatalogBookmarkButton } from '@/features/catalog/CatalogBookmarkButton';
import { matchesBookmark, readCatalogBookmarks, toggleCatalogBookmark } from '@/features/catalog/catalogBookmarks';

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

it('truncates long titles, strips blank titles, normalizes UUID case, and rejects invalid bookmark IDs', async () => {
  const upperId = 'C249A312-90F8-4F6A-9A77-0123456789AB';
  const lowerId = upperId.toLowerCase();
  const longTitle = 'Bệnh cháy lá cà chua rất dài vượt quá một trăm hai mươi ký tự để kiểm tra cắt gọn an toàn khi lưu trữ vào SecureStore trên thiết bị di động';

  expect(await toggleCatalogBookmark({ category: 'diseases', id: upperId, title: longTitle })).toBe(true);
  const afterAdd = await readCatalogBookmarks();
  expect(afterAdd).toHaveLength(1);
  expect(afterAdd[0]?.id).toBe(lowerId);
  expect(Array.from(afterAdd[0]?.title ?? '').length).toBeLessThanOrEqual(32);
  expect(matchesBookmark(afterAdd[0]!, { category: 'diseases', id: upperId })).toBe(true);

  // Toggling with different casing removes the existing entry instead of duplicating it
  expect(await toggleCatalogBookmark({ category: 'diseases', id: lowerId, title: '   ' })).toBe(false);
  expect(await readCatalogBookmarks()).toEqual([]);

  // Blank title is omitted rather than failing readCatalogBookmarks
  expect(await toggleCatalogBookmark({ category: 'plants', id: upperId, title: '   ' })).toBe(true);
  expect(await readCatalogBookmarks()).toEqual([{ category: 'plants', id: lowerId }]);

  // Invalid ID is rejected before writing to SecureStore
  await expect(toggleCatalogBookmark({ category: 'plants', id: '../bad/id', title: 'Bad' })).rejects.toThrow('Invalid catalog bookmark');
});

it('keeps 25 UUID bookmarks with long Vietnamese titles within the 2048-byte SecureStore limit', async () => {
  for (let i = 0; i < 25; i++) {
    const suffix = i.toString(16).padStart(12, '0');
    const id = `c249a312-90f8-4f6a-9a77-${suffix}`;
    const result = await toggleCatalogBookmark({
      category: 'diseases',
      id,
      title: `Bệnh đốm lá cà chua nghiêm trọng số ${i + 1}`,
    });
    expect(result).toBe(true);
  }
  const lastCall = jest.mocked(setItemAsync).mock.calls.at(-1);
  const storedPayload = lastCall?.[1] ?? '';
  expect(new TextEncoder().encode(storedPayload).length).toBeLessThanOrEqual(2048);
  const loaded = await readCatalogBookmarks();
  expect(loaded).toHaveLength(25);
});
