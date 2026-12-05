import { localCatalogDetail, localCatalogList, localCatalogRelations } from '@/features/catalog/localCatalog';

describe('local catalog content boundary', () => {
  it('retains healthy content without inventing symptoms or server approval', () => {
    const result = localCatalogDetail('diseases', 'coffee-healthy');
    expect(result).toMatchObject({ kind: 'loaded', detail: {
      title: 'Lá khỏe mạnh', approved: false, local: true,
      sections: expect.arrayContaining([{ title: 'Loại tình trạng', content: 'Khỏe mạnh' }, { title: 'Triệu chứng', content: '' }]),
    } });
  });

  it('keeps photo-only conditions explicitly unclassified with no fabricated care instructions', () => {
    const result = localCatalogDetail('diseases', 'coffee-phoma-blight');
    expect(result).toMatchObject({ kind: 'loaded', detail: {
      approved: false, sections: expect.arrayContaining([
        { title: 'Loại tình trạng', content: 'Chưa phân loại' },
        { title: 'Chăm sóc', content: '' },
      ]),
    } });
  });

  it('resolves every bundled list entry and relation to an existing local detail', () => {
    for (const category of ['plants', 'diseases'] as const) {
      const list = localCatalogList(category);
      expect(list.items.length).toBeGreaterThan(0);
      expect(new Set(list.items.map((item) => item.id)).size).toBe(list.items.length);
      for (const item of list.items) {
        const result = localCatalogDetail(category, item.id);
        expect(result?.kind).toBe('loaded');
        if (result?.kind !== 'loaded') throw new Error(`Missing bundled detail: ${item.id}`);
        for (const pair of localCatalogRelations(result.detail)) {
          expect(localCatalogDetail('plants', pair.plantId)?.kind).toBe('loaded');
          expect(localCatalogDetail('diseases', pair.diseaseId)?.kind).toBe('loaded');
        }
      }
    }
  });

  it.each(['medicines', 'documents'] as const)('keeps missing %s content empty instead of inventing records', (category) => {
    expect(localCatalogDetail(category, 'coffee')).toEqual({ kind: 'not-found' });
    expect(localCatalogList(category).items).toEqual([]);
  });

  it('treats a UUID absent from the bundle as missing instead of using a backend fallback', () => {
    expect(localCatalogDetail('plants', '10000000-0000-4000-8000-000000000001')).toEqual({ kind: 'not-found' });
  });
});
