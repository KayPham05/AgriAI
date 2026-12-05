import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

// Build-time snapshot only: the mobile bundle never imports the web project.
const root = path.resolve(import.meta.dirname, '..');
const web = path.resolve(root, '../frontend/src/data');
const plantText = await readFile(path.join(web, 'plantData.ts'), 'utf8');
const leafText = await readFile(path.join(web, 'leafPhotos.ts'), 'utf8');
function evaluate(source, requireModule) {
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports, require: requireModule }, { timeout: 1000 });
  return exports;
}
const leaves = evaluate(leafText, (name) => {
  if (name.startsWith('@/assets/')) return { default: { src: name } };
  throw new Error(`Unexpected leaf dependency: ${name}`);
});
const data = evaluate(plantText, (name) => {
  if (name === './cropPhotos') return { getCropPhotoUrl: () => '' };
  if (name === './leafPhotos') return leaves;
  throw new Error(`Unexpected plant dependency: ${name}`);
});
const plants = data.SUPPORTED_PLANTS.map(({ id, name, scientificName, category, description }) => ({ id, name, scientificName, category, description }));
const diseases = data.ALL_DISEASES.map(({ id, name, plantId, scientificName = '', category, overview, symptoms, visualCharacteristics, causes, prevention, management }) =>
  ({ id, name, plantId, scientificName, category, overview, symptoms, visualCharacteristics, causes, prevention, management }));
// The web also exposes healthy/photo-only conditions through plant details.
for (const plant of data.SUPPORTED_PLANTS) {
  for (const condition of plant.conditions) {
    if (diseases.some((item) => item.id === condition.id)) continue;
    diseases.push({ id: condition.id, name: condition.name, plantId: plant.id,
      scientificName: condition.scientificName ?? '', category: condition.isHealthy ? 'Khỏe mạnh' : 'Chưa phân loại',
      overview: condition.shortDescription, symptoms: [], visualCharacteristics: [], causes: [], prevention: [], management: [] });
  }
}
for (const rows of [plants, diseases]) {
  if (!rows.length || new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error('Empty or duplicate catalog IDs.');
}
if (diseases.some((item) => !plants.some((plant) => plant.id === item.plantId))) throw new Error('Unresolved local plant relation.');
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const output = JSON.stringify({ source: 'Existing web catalog; not server approval or classifier output.',
  sources: { 'frontend/src/data/plantData.ts': sha256(plantText), 'frontend/src/data/leafPhotos.ts': sha256(leafText) }, plants, diseases }, null, 2) + '\n';
const target = path.join(root, 'src/features/catalog/catalogContentData.json');
if (process.argv.includes('--check')) {
  if (await readFile(target, 'utf8') !== output) throw new Error('Mobile content is stale. Run scripts/sync-catalog-content.mjs.');
} else await writeFile(target, output);
console.log(`Web catalog snapshot: ${plants.length} plants, ${diseases.length} conditions${process.argv.includes('--check') ? ' verified' : ' written'}.`);
