import data from './catalogContentData.json';
import { CATALOG_PAGE_SIZE, isPagedCatalog, matchCatalogName, type CatalogCategory, type CatalogItem, type CatalogPage } from './catalogApi';
import type { CatalogDetailData, CatalogPair, DetailResult } from './catalogDetailApi';
import { supplementalCatalog, type BundledDocument, type BundledMedicine } from './catalogSupplemental';

const plantName = (id: string) => data.plants.find((plant) => plant.id === id)?.name ?? '';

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

export function localCatalogList(category: CatalogCategory, query: { search?: string; plantId?: string; diseaseId?: string; pageNumber?: number } = {}): CatalogPage {
  let items: CatalogItem[];
  if (category === 'plants') {
    items = data.plants.map((plant) => ({ id: plant.id, title: plant.name, subtitle: plant.scientificName,
      photoName: plant.id, searchText: `${plant.name} ${plant.scientificName}`, local: true }));
  } else if (category === 'diseases') {
    items = data.diseases.map((disease) => ({ id: disease.id, title: disease.name, subtitle: plantName(disease.plantId),
      searchText: `${disease.name} ${disease.scientificName} ${plantName(disease.plantId)}`, local: true }));
  } else if (category === 'medicines') {
    items = supplementalCatalog.medicines.filter((item) => referenceMatches(item, query.plantId ?? '', query.diseaseId ?? ''))
      .map((item) => ({ id: item.id, title: item.productName, subtitle: item.activeIngredient ?? '', searchText: `${item.productName} ${item.activeIngredient ?? ''}`, local: true }));
  } else {
    items = supplementalCatalog.documents.filter((item) => referenceMatches(item, query.plantId ?? '', query.diseaseId ?? ''))
      .map((item) => ({ id: item.id, title: item.title, subtitle: '', searchText: item.title, local: true }));
  }
  items = items.filter((item) => matchCatalogName(item, query.search ?? ''));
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
