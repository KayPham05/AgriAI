export type CatalogCategory = 'plants' | 'diseases' | 'medicines' | 'documents';

export interface CatalogItem {
  id: string;
  title: string;
  subtitle: string;
  searchText: string;
  photoName?: string;
  imageUrl?: string;
  local?: boolean;
}

export interface CatalogPage {
  items: CatalogItem[];
  pageNumber: number;
  hasMore: boolean;
}

export type CatalogResult =
  | ({ kind: 'loaded' } & CatalogPage)
  | { kind: 'error'; reason: 'network' | 'service' | 'timeout' | 'configuration' }
  | { kind: 'cancelled' };

export interface CatalogRequest {
  category: CatalogCategory;
  apiOrigin: string | undefined;
  request: (url: string, init: RequestInit) => Promise<Pick<Response, 'status' | 'json'>>;
  allowHttp?: boolean;
  search?: string;
  plantId?: string;
  diseaseId?: string;
  pageNumber?: number;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export const CATALOG_PAGE_SIZE = 20;

export function isPagedCatalog(category: CatalogCategory) {
  return category === 'medicines' || category === 'documents';
}

export function catalogOrigin(value: string | undefined, allowHttp = false): string | null {
  try {
    const url = new URL(value ?? '');
    if ((url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseItem(raw: unknown, category: CatalogCategory): CatalogItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = text(item.id);
  const name = text(item.name);
  const title = category === 'medicines' ? text(item.productName)
    : category === 'documents' ? text(item.title) : text(item.vietnameseName) || name;
  if (!id || !title) return null;
  const subtitle = category === 'plants' ? text(item.scientificName)
    : category === 'diseases' ? text(item.conditionType)
    : category === 'medicines' ? text(item.activeIngredient) : '';
  return { id, title, subtitle, searchText: [title, name, category === 'plants' ? subtitle : ''].filter(Boolean).join(' '), photoName: name, imageUrl: text(item.imageUrl) };
}

/** Public read-only transport: deliberately has no session/token dependency. */
export async function fetchCatalogList(deps: CatalogRequest): Promise<CatalogResult> {
  if (deps.signal?.aborted) return { kind: 'cancelled' };
  const origin = catalogOrigin(deps.apiOrigin, deps.allowHttp);
  if (!origin) return { kind: 'error', reason: 'configuration' };
  const paged = isPagedCatalog(deps.category);
  const pageNumber = paged ? deps.pageNumber ?? 1 : 1;
  if (!Number.isSafeInteger(pageNumber) || pageNumber < 1) return { kind: 'error', reason: 'configuration' };
  const endpoint = deps.category === 'documents' ? 'knowledge-documents' : deps.category;
  const url = new URL(`${origin}/api/${endpoint}`);
  if (paged) {
    url.searchParams.set('pageNumber', String(pageNumber));
    url.searchParams.set('pageSize', String(CATALOG_PAGE_SIZE));
    for (const key of ['search', 'plantId', 'diseaseId'] as const) {
      if (deps[key]?.trim()) url.searchParams.set(key, deps[key]!.trim());
    }
  }
  const controller = new AbortController();
  const cancel = () => controller.abort();
  deps.signal?.addEventListener('abort', cancel, { once: true });
  const deadline = setTimeout(cancel, deps.timeoutMs ?? 10_000);
  const aborted = (): CatalogResult => deps.signal?.aborted
    ? { kind: 'cancelled' } : { kind: 'error', reason: 'timeout' };
  try {
    const response = await deps.request(url.toString(), {
      method: 'GET', headers: { Accept: 'application/json' },
      credentials: 'omit', redirect: 'error', signal: controller.signal,
    });
    if (controller.signal.aborted) return aborted();
    if (response.status !== 200) return { kind: 'error', reason: 'service' };
    let body: unknown;
    try { body = await response.json(); } catch { return { kind: 'error', reason: 'service' }; }
    if (controller.signal.aborted) return aborted();
    const record = body && typeof body === 'object' ? body as Record<string, unknown> : null;
    const rows = paged ? record?.items : body;
    if (!Array.isArray(rows)) return { kind: 'error', reason: 'service' };
    const items = rows.map((item) => parseItem(item, deps.category));
    if (items.some((item) => item === null)) return { kind: 'error', reason: 'service' };
    if (paged && (!Number.isSafeInteger(record?.totalCount) || (record!.totalCount as number) < 0
      || record?.pageNumber !== pageNumber || record?.pageSize !== CATALOG_PAGE_SIZE)) return { kind: 'error', reason: 'service' };
    return { kind: 'loaded', items: items as CatalogItem[], pageNumber,
      hasMore: paged && pageNumber * CATALOG_PAGE_SIZE < (record!.totalCount as number) };
  } catch {
    return controller.signal.aborted ? aborted() : { kind: 'error', reason: 'network' };
  } finally {
    clearTimeout(deadline);
    deps.signal?.removeEventListener('abort', cancel);
  }
}

export function matchCatalogName(item: CatalogItem, query: string) {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLocaleLowerCase('vi').trim();
  return normalize(item.searchText).includes(normalize(query));
}
