import data from './catalogContentData.json';
import { CATALOG_PAGE_SIZE, isPagedCatalog, type CatalogCategory, type CatalogItem, type CatalogPage } from './catalogApi';
import { readableCatalogText } from './catalogContent';
import { classReferencePhoto, plantReferencePhoto } from './catalogPhotos';
import type { CatalogDetailData, CatalogPair, DetailResult } from './catalogDetailApi';
import { supplementalCatalog, type BundledDocument, type BundledMedicine } from './catalogSupplemental';

const plantName = (id: string) => data.plants.find((plant) => plant.id === id)?.name ?? '';

export const plantGroups = [...new Set(data.plants.map(plant => plant.category))].filter(Boolean);
export const conditionTypes = [...new Set(data.diseases.map(disease => disease.category))].filter(Boolean);

function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function resolveLocalCondition(plantName: string, conditionName: string, className?: string | null): string | undefined {
  const plant = normalizeSearch(plantName);
  const condition = normalizeSearch(conditionName);
  const cropIds = new Set(data.plants.filter(item => normalizeSearch(item.name) === plant).map(item => item.id));
  const cropPhoto = plantName ? plantReferencePhoto(plantName) : undefined;
  if (cropPhoto) cropIds.add(cropPhoto.key);
  const matches = data.diseases.filter(item => cropIds.has(item.plantId) && normalizeSearch(item.name) === condition);
  const classKey = className ? classReferencePhoto(className)?.key : undefined;
  if (!classKey) return matches.length === 1 ? matches[0].id : undefined;

  const classMatch = data.diseases.find(item => item.id === classKey);
  if (!classMatch || (cropIds.size > 0 && !cropIds.has(classMatch.plantId))) return undefined;
  return matches.length === 0 || (matches.length === 1 && matches[0].id === classMatch.id) ? classMatch.id : undefined;
}

const searchIndex = new Map<string, { title: string; names: string; content: string }>();

function catalogSearchFields(category: CatalogCategory, item: CatalogItem) {
  const key = `${category}:${item.id}`;
  const indexed = searchIndex.get(key);
  if (indexed) return indexed;

  const record = localCatalogDetail(category, item.id);
  const detail = record.kind === 'loaded' ? record.detail : undefined;
  const title = normalizeSearch(item.title);
  const names = normalizeSearch(item.searchText);
  const content = normalizeSearch([names, ...(detail?.sections.map(section => readableCatalogText(section.content)) ?? []),
    ...(detail?.uses.map(use => readableCatalogText(use.labelDirections)) ?? [])].join(' '));
  const fields = { title, names, content };
  searchIndex.set(key, fields);
  return fields;
}

export function catalogSize(category: CatalogCategory): number {
  return { plants: data.plants.length, diseases: data.diseases.length,
    medicines: supplementalCatalog.medicines.length, documents: supplementalCatalog.documents.length }[category];
}

export function bundledCatalogPairs(): CatalogPair[] {
  const conditions = data.diseases.map((disease) => ({ id: `local:${disease.id}`, plantId: disease.plantId, diseaseId: disease.id }));
  return [...conditions, ...supplementalCatalog.relations].flatMap((pair) => {
    const disease = data.diseases.find((item) => item.id === pair.diseaseId && item.plantId === pair.plantId);
    const name = plantName(pair.plantId);
    return disease && name ? [{ ...pair, plantName: name, diseaseName: disease.name }] : [];
  });
}

function referenceMatches(record: BundledMedicine | BundledDocument, plantId: string, diseaseId: string) {
  if (!plantId && !diseaseId) return true;
  const ids = 'productName' in record ? record.uses?.map((use) => use.plantDiseaseId) : record.plantDiseaseIds;
  const pairs = bundledCatalogPairs().filter((pair) => ids?.includes(pair.id));
  return (!plantId || record.plantIds?.includes(plantId) || pairs.some((pair) => pair.plantId === plantId))
    && (!diseaseId || record.diseaseIds?.includes(diseaseId) || pairs.some((pair) => pair.diseaseId === diseaseId));
}

export function localCatalogList(category: CatalogCategory, query: {
  search?: string; plantId?: string; diseaseId?: string; plantGroup?: string; conditionType?: string; pageNumber?: number;
} = {}): CatalogPage {
  let items: CatalogItem[];
  if (category === 'plants') {
    items = data.plants.filter(plant => !query.plantGroup || plant.category === query.plantGroup)
      .map((plant) => ({ id: plant.id, title: plant.name, subtitle: plant.scientificName,
      photoName: plant.id, searchText: `${plant.name} ${plant.scientificName}`, local: true }));
  } else if (category === 'diseases') {
    items = data.diseases.filter(disease => (!query.plantId || disease.plantId === query.plantId)
      && (!query.conditionType || disease.category === query.conditionType))
      .map((disease) => ({ id: disease.id, title: disease.name, subtitle: plantName(disease.plantId),
      searchText: `${disease.name} ${disease.scientificName} ${plantName(disease.plantId)}`, local: true }));
  } else if (category === 'medicines') {
    items = supplementalCatalog.medicines.filter((item) => referenceMatches(item, query.plantId ?? '', query.diseaseId ?? ''))
      .map((item) => ({ id: item.id, title: item.productName, subtitle: item.activeIngredient ?? '', searchText: `${item.productName} ${item.activeIngredient ?? ''}`, local: true }));
  } else {
    items = supplementalCatalog.documents.filter((item) => referenceMatches(item, query.plantId ?? '', query.diseaseId ?? ''))
      .map((item) => ({ id: item.id, title: item.title, subtitle: '', searchText: item.title, local: true }));
  }
  const phrase = normalizeSearch(query.search ?? '');
  if (phrase) {
    const terms = phrase.split(' ');
    items = items.flatMap(item => {
      const { title, names, content } = catalogSearchFields(category, item);
      if (!terms.every(term => content.includes(term))) return [];
      const rank = title === phrase ? 0 : title.startsWith(phrase) ? 1 : names.includes(phrase) ? 2 : 3;
      return [{ item, rank }];
    }).sort((first, second) => first.rank - second.rank).map(match => match.item);
  }
  const paged = isPagedCatalog(category);
  const pageNumber = paged ? Math.max(1, Math.floor(query.pageNumber ?? 1)) : 1;
  const limit = pageNumber * CATALOG_PAGE_SIZE;
  return { items: paged ? items.slice(0, limit) : items, pageNumber, hasMore: paged && limit < items.length };
}

export function localCatalogDetail(category: CatalogCategory, id: string): DetailResult {
  const plant = category === 'plants' ? data.plants.find((item) => item.id === id) : undefined;
  const disease = category === 'diseases' ? data.diseases.find((item) => item.id === id) : undefined;
  const medicine = category === 'medicines' ? supplementalCatalog.medicines.find((item) => item.id === id) : undefined;
  const document = category === 'documents' ? supplementalCatalog.documents.find((item) => item.id === id) : undefined;
  let title: string;
  let sections: CatalogDetailData['sections'];
  if (plant) {
    title = plant.name;
    sections = [{ title: 'Tên khoa học', content: plant.scientificName }, { title: 'Nhóm cây', content: plant.category }, { title: 'Mô tả', content: plant.description }];
  } else if (disease) {
    title = disease.name;
    sections = [{ title: 'Loại tình trạng', content: disease.category }, { title: 'Tên khoa học', content: disease.scientificName }, { title: 'Mô tả', content: disease.overview },
      ...([['Triệu chứng', 'symptoms'], ['Đặc điểm nhận biết', 'visualCharacteristics'], ['Nguyên nhân', 'causes'], ['Chăm sóc', 'management'], ['Phòng ngừa', 'prevention']] as const)
        .map(([title, key]) => ({ title, content: disease[key].join('\n\n') }))];
  } else if (medicine) {
    title = medicine.productName;
    sections = ([['Hoạt chất', 'activeIngredient'], ['Phạm vi sử dụng', 'targetUse'], ['Cảnh báo an toàn', 'safetyWarning'], ['Tham chiếu nhãn', 'labelReference']] as const)
      .map(([title, key]) => ({ title, content: medicine[key] ?? '' }));
  } else if (document) {
    title = document.title;
    sections = [{ title: 'Nội dung', content: document.content ?? '' }];
  } else return { kind: 'not-found' };
  return { kind: 'loaded', detail: { id, category, title, sections, approved: false,
    sourceUrl: medicine?.sourceUrl ?? document?.sourceUrl ?? '', pairIds: document?.plantDiseaseIds ?? [],
    uses: medicine?.uses ?? [], photoName: plant?.id, local: true } };
}

export function localCatalogRelations(detail: CatalogDetailData): CatalogPair[] {
  const wanted = detail.category === 'documents' ? detail.pairIds : detail.uses.map((use) => use.plantDiseaseId);
  const matches = bundledCatalogPairs().filter((pair) => detail.category === 'plants' ? pair.plantId === detail.id
    : detail.category === 'diseases' ? pair.diseaseId === detail.id : wanted.includes(pair.id));
  if (detail.category !== 'plants' && detail.category !== 'diseases') return matches;
  // Distinct reference IDs can point at the same plant/condition; show that link once.
  return matches.filter((pair, index) => matches.findIndex((other) => other.plantId === pair.plantId && other.diseaseId === pair.diseaseId) === index);
}
