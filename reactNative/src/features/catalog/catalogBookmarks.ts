import { getItemAsync, setItemAsync, WHEN_UNLOCKED_THIS_DEVICE_ONLY } from 'expo-secure-store';

export type BookmarkCategory = 'plants' | 'diseases';
export type CatalogBookmark = { category: BookmarkCategory; id: string; title?: string };

const key = 'agrivision.catalog.bookmarks';
const limit = 25;
let pending = Promise.resolve();

function isBookmark(value: unknown): value is CatalogBookmark {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (item.category === 'plants' || item.category === 'diseases') && typeof item.id === 'string'
    && /^[a-z0-9-]{1,64}$/i.test(item.id)
    && (item.title === undefined || (typeof item.title === 'string' && item.title.trim().length > 0 && item.title.length <= 120));
}

export async function readCatalogBookmarks(): Promise<CatalogBookmark[]> {
  const raw = await getItemAsync(key);
  if (!raw) return [];
  const values: unknown = JSON.parse(raw);
  if (!Array.isArray(values) || !values.every(isBookmark)) throw new Error('Invalid catalog bookmarks');
  return values;
}

export function matchesBookmark(first: CatalogBookmark, second: CatalogBookmark): boolean {
  return first.category === second.category && first.id === second.id;
}

export function toggleCatalogBookmark(item: CatalogBookmark): Promise<boolean | 'full'> {
  const request = pending.then(async () => {
    const current = await readCatalogBookmarks();
    const saved = current.some(record => matchesBookmark(record, item));
    if (!saved && current.length >= limit) return 'full' as const;
    const next = saved ? current.filter(record => !matchesBookmark(record, item)) : [item, ...current];
    await setItemAsync(key, JSON.stringify(next), { keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    return !saved;
  });
  pending = request.then(() => undefined, () => undefined);
  return request;
}
