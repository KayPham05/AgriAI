import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { fetchCatalogList } from '../../src/features/catalog/catalogApi.ts';
import { fetchCatalogDetail, fetchCatalogRelations } from '../../src/features/catalog/catalogDetailApi.ts';
import { readableCatalogText, safeExternalLink } from '../../src/features/catalog/catalogContent.ts';

if (!process.env.AGRI_CATALOG_QA_STATE) throw new Error('Set AGRI_CATALOG_QA_STATE to a disposable catalog_qa_environment.py state file.');
const state = JSON.parse(fs.readFileSync(process.env.AGRI_CATALOG_QA_STATE, 'utf8'));
assert.match(state.prefix, /^agri183-catalog-qa-/);
assert.equal(new URL(state.origin).hostname, '127.0.0.1');
const deps = { apiOrigin: state.origin, allowHttp: true, request: fetch };

for (const category of ['medicines', 'documents']) {
  test(`${category}: populated public pages, exact filter and new-query page 1`, async () => {
    const first = await fetchCatalogList({ ...deps, category });
    const second = await fetchCatalogList({ ...deps, category, pageNumber: 2 });
    assert.equal(first.kind, 'loaded'); assert.equal(second.kind, 'loaded');
    assert.equal(first.items.length, 20); assert.equal(first.hasMore, true);
    assert.equal(second.items.length, 3); assert.equal(second.hasMore, false);
    assert.equal(new Set([...first.items, ...second.items].map((item) => item.id)).size, 23);
    const ids = category === 'medicines' ? state.medicine_ids : state.document_ids;
    assert.ok(![...first.items, ...second.items].some((item) => item.id === ids[23]), 'Unpublished fixture must not leak to public lists');
    const filtered = await fetchCatalogList({ ...deps, category, plantId: state.pair_b.plantId, diseaseId: state.pair_b.diseaseId, pageNumber: 1 });
    assert.equal(filtered.kind, 'loaded');
    assert.deepEqual(filtered.items.map((item) => item.id), [ids[22]]);
    const searched = await fetchCatalogList({ ...deps, category, search: category === 'medicines' ? 'QA Thuốc tham khảo 23' : 'QA Tài liệu 23' });
    assert.equal(searched.kind, 'loaded'); assert.equal(searched.pageNumber, 1);
    assert.deepEqual(searched.items.map((item) => item.id), [ids[22]]);
  });
}

test('medicine detail preserves its real fixture warning, label and scoped use', async () => {
  const result = await fetchCatalogDetail({ ...deps, category: 'medicines', id: state.medicine_ids[0] });
  assert.equal(result.kind, 'loaded');
  assert.equal(result.detail.title, 'QA Thuốc tham khảo 01');
  assert.equal(result.detail.sections.find((section) => section.title === 'Cảnh báo an toàn').content, 'QA: không sử dụng nội dung này để xử lý cây.');
  assert.equal(result.detail.sections.find((section) => section.title === 'Tham chiếu nhãn').content, 'Nhãn QA 01');
  assert.deepEqual(result.detail.uses.map((use) => use.plantDiseaseId), [state.pair_a.id]);
  assert.equal(result.detail.uses[0].labelDirections, 'Hướng dẫn nhãn QA, không áp dụng thực tế.');
  assert.ok(safeExternalLink(result.detail.sourceUrl));
});

test('document detail retains long text and resolves a relationship ID before exposing its disease', async () => {
  const result = await fetchCatalogDetail({ ...deps, category: 'documents', id: state.document_ids[0] });
  assert.equal(result.kind, 'loaded');
  assert.equal(result.detail.title, 'QA Tài liệu 01');
  const content = readableCatalogText(result.detail.sections[0].content);
  assert.ok(content.includes('Đoạn 40:')); assert.ok(content.endsWith('KẾT THÚC TÀI LIỆU QA'));
  assert.ok(!content.includes('qa_script_must_not_render'));
  assert.deepEqual(result.detail.pairIds, [state.pair_a.id]);
  const relations = await fetchCatalogRelations({ ...deps, plantId: state.pair_a.plantId });
  assert.equal(relations.kind, 'loaded');
  const pair = relations.pairs.find((candidate) => candidate.id === result.detail.pairIds[0]);
  assert.ok(pair); assert.equal(pair.diseaseId, state.pair_a.diseaseId);
  assert.notEqual(pair.id, pair.diseaseId);
});
