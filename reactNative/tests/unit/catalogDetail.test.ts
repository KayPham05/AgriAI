import { fetchCatalogDetail, fetchCatalogRelations } from '@/features/catalog/catalogDetailApi';
import { safeExternalLink, readableCatalogText } from '@/features/catalog/catalogContent';

const id = '10000000-0000-4000-8000-000000000001';
const other = '20000000-0000-4000-8000-000000000002';
const origin = 'https://api.example.test';
const plant = { id, name: 'Rice', vietnameseName: 'Lúa', scientificName: null, description: null, isActive: true, createdAt: '2026-11-01', category: 'Grain', imageUrl: null };

describe('catalog detail contracts', () => {
  it('loads the exact public plant and preserves missing fields without fake content', async () => {
    const request = jest.fn().mockResolvedValue({ status: 200, json: async () => plant });
    const result = await fetchCatalogDetail({ category: 'plants', id, apiOrigin: origin, request });
    expect(request).toHaveBeenCalledWith(`${origin}/api/plants/${id}`, expect.objectContaining({ headers: { Accept: 'application/json' }, credentials: 'omit', redirect: 'error' }));
    expect(result).toMatchObject({ kind: 'loaded', detail: { id, title: 'Lúa', sections: [{ title: 'Tên khoa học', content: '' }, { title: 'Nhóm cây', content: 'Grain' }, { title: 'Mô tả', content: '' }] } });
  });

  it('does not infer disease approval from active status', async () => {
    const result = await fetchCatalogDetail({ category: 'diseases', id, apiOrigin: origin, request: async () => ({ status: 200, json: async () => ({ ...plant, symptoms: null, treatment: null, prevention: null, conditionType: 'Healthy', isContentApproved: false }) }) });
    expect(result).toMatchObject({ kind: 'loaded', detail: { approved: false } });
  });

  it.each([404, 503])('distinguishes HTTP %s without loading stale cached content', async (status) => {
    const result = await fetchCatalogDetail({ category: 'plants', id, apiOrigin: origin, request: async () => ({ status, json: async () => plant }) });
    expect(result.kind).toBe(status === 404 ? 'not-found' : 'error');
    expect(result).not.toHaveProperty('detail');
  });

  it('rejects malformed IDs before HTTP and rejects a response for another ID', async () => {
    const request = jest.fn().mockResolvedValue({ status: 200, json: async () => ({ ...plant, id: other }) });
    expect(await fetchCatalogDetail({ category: 'plants', id: '../x', apiOrigin: origin, request })).toEqual({ kind: 'not-found' });
    expect(request).not.toHaveBeenCalled();
    expect(await fetchCatalogDetail({ category: 'plants', id, apiOrigin: origin, request })).toMatchObject({ kind: 'error' });
  });

  it('loads public relationships by plantId and preserves distinct relation/disease IDs', async () => {
    const pair = { id: other, plantId: id, diseaseId: '30000000-0000-4000-8000-000000000003', plantName: 'Rice', diseaseName: 'Brown spot', className: null, classIndex: null, isActive: true, conditionType: 'Disease', plantIsActive: true, diseaseIsActive: true };
    const request = jest.fn().mockResolvedValue({ status: 200, json: async () => ({ items: [pair], pageNumber: 2, pageSize: 20, totalCount: 21 }) });
    expect(await fetchCatalogRelations({ apiOrigin: origin, request, plantId: id, pageNumber: 2 })).toMatchObject({ kind: 'loaded', pairs: [pair], hasMore: false });
    expect(request.mock.calls[0][0]).toBe(`${origin}/api/plant-diseases?pageNumber=2&pageSize=20&plantId=${id}`);
  });

  it('ignores a response after the detail request is cancelled', async () => {
    const controller = new AbortController();
    const result = await fetchCatalogDetail({ category: 'plants', id, apiOrigin: origin, signal: controller.signal, request: async () => { controller.abort(); return { status: 200, json: async () => plant }; } });
    expect(result).toEqual({ kind: 'cancelled' });
  });
});

describe('restricted native content', () => {
  it('preserves readable paragraphs and list entries while dropping executable/embedded content', () => {
    expect(readableCatalogText('<h2>Chăm sóc</h2><script>alert(1)</script><style>secret</style><p>Giữ &amp; kiểm tra</p><ul><li>Lá</li><li>Rễ</li></ul><iframe src="x">hidden</iframe>')).toBe('Chăm sóc\n\nGiữ & kiểm tra\n\n• Lá\n• Rễ');
  });

  it.each(['javascript:alert(1)', 'data:text/html,a', 'file:///x', 'https://user:pass@example.test', 'https://example.test\\@other.test', 'https://example.test/\nfoo'])('refuses external URL %s', (url) => {
    expect(safeExternalLink(url)).toBeNull();
  });

  it('returns the actual source hostname for a valid HTTPS link', () => {
    expect(safeExternalLink('https://example.test/document?q=rice')).toEqual({ url: 'https://example.test/document?q=rice', hostname: 'example.test' });
  });

  it('decodes numeric entities without executing decoded markup or losing plain comparisons', () => {
    expect(readableCatalogText('pH < 5 > 3; &#225; &#x1F331; &#0; &#x110000; &quot;lá&quot; &apos;rễ&apos; &nbsp;')).toBe('pH < 5 > 3; á 🌱   "lá" \'rễ\'');
    expect(readableCatalogText('&lt;script&gt;text only&lt;/script&gt;')).toBe('<script>text only</script>');
  });

  it('allows plain HTTP sources but rejects malformed URLs', () => {
    expect(safeExternalLink('http://example.test/doc')).toEqual({ url: 'http://example.test/doc', hostname: 'example.test' });
    expect(safeExternalLink('not-a-url')).toBeNull();
  });
});
