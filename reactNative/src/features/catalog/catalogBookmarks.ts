import { getItemAsync, setItemAsync, WHEN_UNLOCKED_THIS_DEVICE_ONLY } from 'expo-secure-store';

export type BookmarkCategory = 'plants' | 'diseases';
export type CatalogBookmark = { category: BookmarkCategory; id: string; title?: string };

const key = 'agrivision.catalog.bookmarks';
const limit = 25;
const maxStoredTitleChars = 32;
const maxAcceptedTitleChars = 120;
const maxSecureStoreBytes = 2048;
let pending = Promise.resolve();

function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (const ch of value) {
    const cp = ch.codePointAt(0) ?? 0;
    bytes += cp <= 0x7f ? 1 : cp <= 0x7ff ? 2 : cp <= 0xffff ? 3 : 4;
  }
  return bytes;
}

function sanitizeTitle(title: string | undefined, maxChars = maxStoredTitleChars): string | undefined {
  if (typeof title !== 'string') return undefined;
  const trimmed = title.trim();
  if (!trimmed) return undefined;
  const truncated = Array.from(trimmed).slice(0, maxChars).join('').trim();
  return truncated || undefined;
}

function normalizeBookmark(item: CatalogBookmark): CatalogBookmark {
  const id = typeof item.id === 'string' ? item.id.trim().toLowerCase() : '';
  const title = sanitizeTitle(item.title);
  return title ? { category: item.category, id, title } : { category: item.category, id };
}

function isBookmark(value: unknown): value is CatalogBookmark {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (item.category === 'plants' || item.category === 'diseases') && typeof item.id === 'string'
    && /^[a-z0-9-]{1,64}$/i.test(item.id)
    && (item.title === undefined || (typeof item.title === 'string' && item.title.trim().length > 0 && item.title.length <= maxAcceptedTitleChars));
}

function fitWithinByteBudget(items: CatalogBookmark[]): CatalogBookmark[] {
  const next = items.map(normalizeBookmark);
  if (utf8ByteLength(JSON.stringify(next)) <= maxSecureStoreBytes) return next;

  for (const cap of [16, 8]) {
    for (let i = next.length - 1; i >= 0; i--) {
      if (utf8ByteLength(JSON.stringify(next)) <= maxSecureStoreBytes) return next;
      const entry = next[i]!;
      if (entry.title) {
        const shorter = sanitizeTitle(entry.title, cap);
        next[i] = shorter ? { category: entry.category, id: entry.id, title: shorter } : { category: entry.category, id: entry.id };
      }
    }
  }

  for (let i = next.length - 1; i >= 0; i--) {
    if (utf8ByteLength(JSON.stringify(next)) <= maxSecureStoreBytes) return next;
    const entry = next[i]!;
    if (entry.title) {
      next[i] = { category: entry.category, id: entry.id };
    }
  }
  return next;
}

export async function readCatalogBookmarks(): Promise<CatalogBookmark[]> {
  const raw = await getItemAsync(key);
  if (!raw) return [];
  const values: unknown = JSON.parse(raw);
  if (!Array.isArray(values) || !values.every(isBookmark)) throw new Error('Invalid catalog bookmarks');
  return values;
}

export function matchesBookmark(first: CatalogBookmark, second: CatalogBookmark): boolean {
  return first.category === second.category && first.id.trim().toLowerCase() === second.id.trim().toLowerCase();
}

export function toggleCatalogBookmark(item: CatalogBookmark): Promise<boolean | 'full'> {
  const request = pending.then(async () => {
    const normalized = normalizeBookmark(item);
    if (!isBookmark(normalized)) throw new Error('Invalid catalog bookmark');
    const current = await readCatalogBookmarks();
    const saved = current.some(record => matchesBookmark(record, normalized));
    if (!saved && current.length >= limit) return 'full' as const;
    const rawNext = saved ? current.filter(record => !matchesBookmark(record, normalized)) : [normalized, ...current];
    const next = fitWithinByteBudget(rawNext);
    if (!next.every(isBookmark) || utf8ByteLength(JSON.stringify(next)) > maxSecureStoreBytes) {
      throw new Error('Catalog bookmarks exceed storage constraints');
    }
    await setItemAsync(key, JSON.stringify(next), { keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    return !saved;
  });
  pending = request.then(() => undefined, () => undefined);
  return request;
}
