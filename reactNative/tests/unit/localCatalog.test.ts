import { localCatalogDetail, localCatalogList, localCatalogRelations, resolveLocalCondition } from '@/features/catalog/localCatalog';

describe('local catalog content boundary', () => {
  it('finds condition characteristics with accent-insensitive words in any order', () => {
    const result = localCatalogList('diseases', { search: 'diep luc khi khong' });
    expect(result.items.some(item => item.id === 'coffee-leaf-rust')).toBe(true);
    expect(result.items.some(item => item.id === 'coffee-healthy')).toBe(false);
  });

  it('finds a number from the condition text without matching unrelated records', () => {
    const result = localCatalogList('diseases', { search: '8' });
    expect(result.items.some(item => item.id === 'coffee-leaf-rust')).toBe(true);
    expect(result.items.some(item => item.id === 'coffee-healthy')).toBe(false);
  });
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

  it.each(['medicines', 'documents'] as const)('does not fabricate missing %s details', (category) => {
    expect(localCatalogDetail(category, 'coffee')).toEqual({ kind: 'not-found' });
  });

  it('resolves a condition only when its crop and label match together', () => {
    expect(resolveLocalCondition('Ca chua', 'Dom vi khuan')).toBe('tomato-bacterial-spot');
    expect(resolveLocalCondition('Cà phê', 'Đốm vi khuẩn')).toBeUndefined();
    expect(resolveLocalCondition('', 'Lá khỏe mạnh')).toBeUndefined();
    expect(resolveLocalCondition('Lúa nước', 'Đốm nâu hại lúa', 'Lua___Dom_nau')).toBe('rice-brown-spot');
    expect(resolveLocalCondition('Cà phê', 'Đốm nâu hại lúa', 'Lua___Dom_nau')).toBeUndefined();
  });

  it('bundles documented crop guidance and resolves its local condition link', () => {
    const result = localCatalogDetail('documents', 'guide-tomato-early-blight');
    if (result.kind !== 'loaded') throw new Error('Missing early blight guide');
    expect(result.detail.sourceUrl).toBe('https://ipm.ucanr.edu/agriculture/tomato/early-blight/');
    expect(localCatalogRelations(result.detail)).toEqual([expect.objectContaining({ plantId: 'tomato', diseaseId: 'tomato-early-blight' })]);
  });

  it('treats a UUID absent from the bundle as missing instead of using a backend fallback', () => {
    expect(localCatalogDetail('plants', '10000000-0000-4000-8000-000000000001')).toEqual({ kind: 'not-found' });
  });
});
