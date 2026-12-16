import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

// Preserve the web's sourced geometry and compact island offsets. No network.
const root = path.resolve(import.meta.dirname, '..');
async function load(relative) {
  const source = await readFile(path.resolve(root, relative), 'utf8');
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports }, { timeout: 1000 });
  return { source, exports };
}
const outline = await load('../frontend/src/data/vietnamOutline.ts');
const presentation = await load('../frontend/src/data/mapPresentation.ts');
const regionData = await load('../frontend/src/data/cropRegions.ts');
const { theme } = (await load('src/theme/tokens.ts')).exports;
const { VIETNAM_MAP_WIDTH, VIETNAM_MAP_HEIGHT, VIETNAM_OUTLINE_PATH, VIETNAM_ISLAND_GROUPS, projectVietnamLocation } = outline.exports;
const width = presentation.exports.CROP_MAP_PRESENTATION_WIDTH;
const offsets = presentation.exports.CROP_MAP_ISLAND_OFFSETS;
const texture = await readFile(path.resolve(root, '../frontend/public/images/vietnam-canopy-texture.webp'));
const islands = VIETNAM_ISLAND_GROUPS.map((group) => `<g transform="translate(${offsets[group.name] ?? 0},0)">
  ${group.landPaths.map((d) => `<path d="${d}"/>`).join('')}
  ${group.reefPaths.map((d) => `<path d="${d}" fill="none" stroke="${theme.colors.accent}"/>`).join('')}
  <text x="${group.label.x}" y="${group.label.y}" fill="${theme.colors.text}" stroke="${theme.colors.surface}" stroke-width="4" stroke-linejoin="round" paint-order="stroke" font-family="Arial, sans-serif" font-size="13">${group.name}</text>
</g>`).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${VIETNAM_MAP_HEIGHT}" viewBox="0 0 ${width} ${VIETNAM_MAP_HEIGHT}">
  <defs>
    <pattern id="canopy" patternUnits="userSpaceOnUse" width="${VIETNAM_MAP_WIDTH}" height="${VIETNAM_MAP_HEIGHT}">
      <image href="data:image/webp;base64,${texture.toString('base64')}" width="${VIETNAM_MAP_WIDTH}" height="${VIETNAM_MAP_HEIGHT}" preserveAspectRatio="xMidYMid slice"/>
    </pattern>
    <path id="mainland" d="${VIETNAM_OUTLINE_PATH}" fill-rule="evenodd"/>
    <filter id="depth" x="-15%" y="-10%" width="130%" height="125%">
      <feDropShadow dx="2" dy="7" stdDeviation="6" flood-color="${theme.colors.primaryPressed}" flood-opacity="0.45"/>
    </filter>
  </defs>
  <g filter="url(#depth)">
    <use href="#mainland" fill="url(#canopy)"/>
    <use href="#mainland" fill="none" stroke="${theme.colors.primaryPressed}" stroke-width="1.3" stroke-linejoin="round"/>
  </g>
  <g fill="url(#canopy)" stroke="${theme.colors.primary}" stroke-width="0.6" stroke-linejoin="round">
    ${islands}
  </g>
</svg>`;
const regions = regionData.exports.CROP_REGIONS.map((region) => {
  const point = projectVietnamLocation(region.longitude, region.latitude);
  return { ...region, x: point.x * VIETNAM_MAP_WIDTH / width, y: point.y };
});
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const output = { width, height: VIETNAM_MAP_HEIGHT, sourceHashes: { outline: sha256(outline.source), presentation: sha256(presentation.source), regions: sha256(regionData.source), texture: sha256(texture) }, regions };
await mkdir(path.join(root, 'dist/introduction'), { recursive: true });
await writeFile(path.join(root, 'dist/introduction/map.svg'), svg);
await writeFile(path.join(root, 'src/features/onboarding/introductionRegions.json'), JSON.stringify(output, null, 2) + '\n');
console.log(`Prepared existing web map and ${regions.length} representative crop regions.`);
