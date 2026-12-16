import assert from 'node:assert/strict';
import test from 'node:test';

import { fetchCatalogList } from '../../src/features/catalog/catalogApi.ts';
import { fetchCatalogDetail, fetchCatalogRelations } from '../../src/features/catalog/catalogDetailApi.ts';

const apiOrigin = process.env.AGRI_CATALOG_API_URL;
if (!apiOrigin) throw new Error('Set AGRI_CATALOG_API_URL to the project backend origin. This suite only reads public catalog endpoints.');

for (const category of ['plants', 'diseases', 'medicines', 'documents']) {
  test(`real public ${category} contract without authentication`, async () => {
    const requests = [];
    const result = await fetchCatalogList({
      category, apiOrigin, allowHttp: true,
      request: (url, init) => { requests.push({ url, init }); return fetch(url, init); },
    });
    assert.equal(result.kind, 'loaded', JSON.stringify(result));
    assert.ok(Array.isArray(result.items));
    assert.equal(result.pageNumber, 1);
    assert.equal(typeof result.hasMore, 'boolean');
    assert.equal(requests[0].init.headers.Authorization, undefined);
    for (const item of result.items) {
      assert.ok(item.id.length > 0);
      assert.ok(item.title.length > 0);
      assert.equal(typeof item.subtitle, 'string');
    }
    if (category === 'medicines' || category === 'documents') {
      const filtered = await fetchCatalogList({ category, apiOrigin, allowHttp: true, request: fetch, search: 'catalog-contract-unmatched-4f285da3' });
      assert.equal(filtered.kind, 'loaded');
      assert.deepEqual(filtered.items, []);
      assert.equal(filtered.hasMore, false);
    }
  });
}

for (const category of ['plants', 'diseases']) {
  test(`every real public ${category} record opens its matching detail`, async () => {
    const collectionResponse = await fetch(`${apiOrigin}/api/${category}`, { credentials: 'omit', redirect: 'error' });
    assert.equal(collectionResponse.status, 200);
    const records = await collectionResponse.json();
    assert.ok(Array.isArray(records));
    assert.ok(records.length > 0, 'A populated public collection is required for this regression.');
    for (const record of records) {
      const result = await fetchCatalogDetail({ category, id: record.id, apiOrigin, allowHttp: true, request: fetch });
      assert.equal(result.kind, 'loaded', `${category}/${record.id}: ${result.kind}`);
      assert.equal(result.detail.id, record.id);
      assert.equal(result.detail.title, (record.vietnameseName?.trim() || record.name.trim()));
      assert.equal(result.detail.sections.length, category === 'plants' ? 3 : 5);
      for (const section of result.detail.sections) assert.equal(typeof section.content, 'string');
    }
  });
}

for (const category of ['plants', 'diseases', 'medicines', 'documents']) {
  test(`real public ${category} detail and not-found contract`, async (context) => {
    const missing = await fetchCatalogDetail({ category, id: 'ffffffff-ffff-ffff-ffff-ffffffffffff', apiOrigin, allowHttp: true, request: fetch });
    assert.equal(missing.kind, 'not-found');
    const list = await fetchCatalogList({ category, apiOrigin, allowHttp: true, request: fetch });
    assert.equal(list.kind, 'loaded');
    if (!list.items.length) { context.skip('No public record is available; 404 was checked, populated detail remains unverified.'); return; }
    const id = list.items[0].id;
    const result = await fetchCatalogDetail({ category, id, apiOrigin, allowHttp: true, request: fetch });
    assert.equal(result.kind, 'loaded', JSON.stringify(result));
    assert.equal(result.detail.id, id);
    assert.equal(result.detail.title, list.items[0].title);
    assert.ok(result.detail.sections.length > 0);
    if (category === 'plants' || category === 'diseases') {
      const relations = await fetchCatalogRelations({ apiOrigin, allowHttp: true, request: fetch, [category === 'plants' ? 'plantId' : 'diseaseId']: id });
      assert.equal(relations.kind, 'loaded', JSON.stringify(relations));
      for (const pair of relations.pairs) assert.equal(pair[category === 'plants' ? 'plantId' : 'diseaseId'], id);
    }
  });
}
