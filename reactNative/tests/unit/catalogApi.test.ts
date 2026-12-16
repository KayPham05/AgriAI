import { fetchCatalogList } from '@/features/catalog/catalogApi';

const origin = 'https://api.example.test';
const plant = { id: '10000000-0000-4000-8000-000000000001', name: 'Rice', vietnameseName: 'Lúa', scientificName: 'Oryza sativa', description: null, category: 'Grain', isActive: true, createdAt: '2026-11-01T00:00:00Z', imageUrl: null };

describe('public catalog transport', () => {
  it('loads a plant collection without search/paging, credentials or a Bearer token', async () => {
    const request = jest.fn().mockResolvedValue({ status: 200, json: async () => [plant] });
    const result = await fetchCatalogList({ category: 'plants', apiOrigin: origin, request, search: 'Lua', pageNumber: 3 });
    expect(request).toHaveBeenCalledWith(`${origin}/api/plants`, expect.objectContaining({ method: 'GET', headers: { Accept: 'application/json' }, credentials: 'omit', redirect: 'error' }));
    expect(result).toMatchObject({ kind: 'loaded', items: [{ id: plant.id, title: 'Lúa', subtitle: 'Oryza sativa', searchText: 'Lúa Rice Oryza sativa' }], hasMore: false });
  });

  it.each(['medicines', 'documents'] as const)('uses the public %s route with server filters and paging', async (category) => {
    const request = jest.fn().mockResolvedValue({ status: 200, json: async () => ({ items: [], pageNumber: 2, pageSize: 20, totalCount: 41, totalPages: 3, hasNextPage: true, hasPreviousPage: true }) });
    const result = await fetchCatalogList({ category, apiOrigin: origin, request, search: '  lá & rễ  ', plantId: plant.id, diseaseId: plant.id, pageNumber: 2 });
    const url = new URL(request.mock.calls[0][0]);
    expect(url.pathname).toBe(category === 'documents' ? '/api/knowledge-documents' : '/api/medicines');
    expect(Object.fromEntries(url.searchParams)).toEqual({ pageNumber: '2', pageSize: '20', search: 'lá & rễ', plantId: plant.id, diseaseId: plant.id });
    expect(result).toMatchObject({ kind: 'loaded', items: [], pageNumber: 2, hasMore: true });
  });

  it('preserves Healthy condition metadata without inventing severity', async () => {
    const request = jest.fn().mockResolvedValue({ status: 200, json: async () => [{ ...plant, name: 'Healthy', vietnameseName: 'Khỏe mạnh', conditionType: 'Healthy', symptoms: null, treatment: null, prevention: null, isContentApproved: false }] });
    const result = await fetchCatalogList({ category: 'diseases', apiOrigin: origin, request });
    expect(result).toMatchObject({ kind: 'loaded', items: [{ title: 'Khỏe mạnh', subtitle: 'Healthy' }] });
    expect(result).not.toHaveProperty('severity');
  });

  it.each([401, 404, 429, 503])('returns error for HTTP %s without pretending the catalog is empty', async (status) => {
    expect(await fetchCatalogList({ category: 'plants', apiOrigin: origin, request: async () => ({ status, json: async () => [] }) })).toMatchObject({ kind: 'error' });
  });

  it.each([null, {}, [{ id: 'broken' }]])('rejects a malformed collection', async (body) => {
    expect(await fetchCatalogList({ category: 'plants', apiOrigin: origin, request: async () => ({ status: 200, json: async () => body }) })).toMatchObject({ kind: 'error' });
  });

  it('does not request an invalid origin or send user credentials to redirects', async () => {
    const request = jest.fn();
    expect(await fetchCatalogList({ category: 'plants', apiOrigin: 'https://user:pass@api.example.test', request })).toMatchObject({ kind: 'error' });
    expect(request).not.toHaveBeenCalled();
  });

  it('ignores a late response after cancellation', async () => {
    const controller = new AbortController();
    const request = async () => { controller.abort(); return { status: 200, json: async () => [plant] }; };
    expect(await fetchCatalogList({ category: 'plants', apiOrigin: origin, request, signal: controller.signal })).toEqual({ kind: 'cancelled' });
  });

  it('distinguishes a deadline from cancellation', async () => {
    jest.useFakeTimers();
    try {
      const result = fetchCatalogList({ category: 'plants', apiOrigin: origin, timeoutMs: 100, request: (_url, init) => new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted')))) });
      await jest.advanceTimersByTimeAsync(100);
      expect(await result).toEqual({ kind: 'error', reason: 'timeout' });
    } finally { jest.useRealTimers(); }
  });
});
