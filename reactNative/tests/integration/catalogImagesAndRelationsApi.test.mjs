import assert from 'node:assert/strict';
import test from 'node:test';

import { fetchCatalogList } from '../../src/features/catalog/catalogApi.ts';
import { fetchCatalogRelations } from '../../src/features/catalog/catalogDetailApi.ts';

function requireCatalogOrigin() {
  const raw = process.env.AGRI_CATALOG_API_URL;
  if (!raw) {
    throw new Error('Set AGRI_CATALOG_API_URL to a loopback backend origin (e.g. http://127.0.0.1:5080).');
  }
  const parsed = new URL(raw);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname), 'AGRI_CATALOG_API_URL must point to loopback.');
  return parsed.origin;
}

test('live v1.4 tomato-only plants catalog exposes valid plant UUIDs and names', async () => {
  const apiOrigin = requireCatalogOrigin();
  const result = await fetchCatalogList({ category: 'plants', apiOrigin, allowHttp: true, request: fetch });
  assert.equal(result.kind, 'loaded');
  assert.ok(result.items.length >= 1, 'Expected at least Tomato in public plants catalog');
  assert.ok(
    result.items.some((item) => /cà chua|tomato/i.test(`${item.title} ${item.searchText}`)),
    'Expected Tomato plant record in v1.4 catalog',
  );
});

test('live diseases catalog exposes tomato disease/condition classes with non-empty metadata', async () => {
  const apiOrigin = requireCatalogOrigin();
  const result = await fetchCatalogList({ category: 'diseases', apiOrigin, allowHttp: true, request: fetch });
  assert.equal(result.kind, 'loaded');
  assert.ok(result.items.length >= 1, 'Expected populated disease records');
  for (const item of result.items) {
    assert.match(item.id, /^[0-9a-f-]{36}$/i);
    assert.ok(item.title.trim().length > 0);
  }
});

test('fetchCatalogRelations by Tomato plantId links to active plant-disease pairs', async () => {
  const apiOrigin = requireCatalogOrigin();
  const plants = await fetchCatalogList({ category: 'plants', apiOrigin, allowHttp: true, request: fetch });
  assert.equal(plants.kind, 'loaded');
  const tomato = plants.items.find((item) => /cà chua|tomato/i.test(`${item.title} ${item.searchText}`));
  assert.ok(tomato, 'Expected Tomato plant in live v1.4 catalog');

  const relations = await fetchCatalogRelations({ apiOrigin, allowHttp: true, request: fetch, plantId: tomato.id });
  assert.equal(relations.kind, 'loaded', JSON.stringify(relations));
  assert.ok(relations.pairs.length >= 1, 'Expected at least 1 plant-disease pair for Tomato');
  for (const pair of relations.pairs) {
    assert.equal(pair.plantId, tomato.id);
    assert.match(pair.diseaseId, /^[0-9a-f-]{36}$/i);
    assert.ok(pair.plantName.trim().length > 0, 'Expected non-empty plantName on catalog pair');
    assert.ok(pair.diseaseName.trim().length > 0, 'Expected non-empty diseaseName on catalog pair');
  }
});

test('fetchCatalogRelations with non-existent UUID returns empty pairs cleanly without 500', async () => {
  const apiOrigin = requireCatalogOrigin();
  const relations = await fetchCatalogRelations({
    apiOrigin,
    allowHttp: true,
    request: fetch,
    plantId: 'ffffffff-ffff-ffff-ffff-ffffffffffff',
  });
  assert.equal(relations.kind, 'loaded');
  assert.deepEqual(relations.pairs, []);
});

test('paged medicines and documents return empty items and hasMore=false on out-of-range page 999', async () => {
  const apiOrigin = requireCatalogOrigin();
  for (const category of ['medicines', 'documents']) {
    const page = await fetchCatalogList({
      category,
      apiOrigin,
      allowHttp: true,
      request: fetch,
      pageNumber: 999,
    });
    assert.equal(page.kind, 'loaded');
    assert.deepEqual(page.items, []);
    assert.equal(page.hasMore, false);
  }
});

test('public catalog image and detail endpoints return valid image bytes or clean 404 without 5xx', async () => {
  const apiOrigin = requireCatalogOrigin();
  const [plants, diseases] = await Promise.all([
    fetchCatalogList({ category: 'plants', apiOrigin, allowHttp: true, request: fetch }),
    fetchCatalogList({ category: 'diseases', apiOrigin, allowHttp: true, request: fetch }),
  ]);
  assert.equal(plants.kind, 'loaded');
  assert.equal(diseases.kind, 'loaded');

  const urls = [...plants.items, ...diseases.items]
    .map((item) => item.imageUrl?.trim() ?? '')
    .filter((url) => url.startsWith('/') || /^https?:\/\//i.test(url))
    .map((url) => (url.startsWith('/') ? `${apiOrigin}${url}` : url));

  for (const imageUrl of urls.slice(0, 3)) {
    const res = await fetch(imageUrl, { method: 'GET', credentials: 'omit', redirect: 'error' });
    assert.equal(res.status, 200, `Expected HTTP 200 for catalog image ${imageUrl}, got ${res.status}`);
    const contentType = res.headers.get('content-type') ?? '';
    assert.match(contentType, /^image\//i, `Expected image/* Content-Type for ${imageUrl}, got ${contentType}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    assert.ok(bytes.byteLength > 0, `Expected non-empty image body for ${imageUrl}`);
  }

  // Always verify clean 404 contract on unknown catalog resource so this test never executes zero HTTP checks.
  const missingRes = await fetch(`${apiOrigin}/api/plants/ffffffff-ffff-ffff-ffff-ffffffffffff`, {
    method: 'GET',
    credentials: 'omit',
    redirect: 'error',
  });
  assert.equal(missingRes.status, 404);
});
