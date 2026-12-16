import { catalogOrigin, type CatalogCategory, type CatalogRequest } from './catalogApi.ts';

export interface CatalogSection { title: string; content: string }
export interface MedicineUse { plantDiseaseId: string; labelDirections: string; isApproved: boolean }
export interface CatalogDetailData {
  id: string;
  category: CatalogCategory;
  title: string;
  sections: CatalogSection[];
  approved: boolean;
  sourceUrl: string;
  pairIds: string[];
  uses: MedicineUse[];
  photoName?: string;
  imageUrl?: string;
  local?: boolean;
}
export interface CatalogPair {
  id: string; plantId: string; diseaseId: string; plantName: string; diseaseName: string;
  className?: string | null;
  isActive?: boolean;
}
type PublicDeps = Pick<CatalogRequest, 'apiOrigin' | 'allowHttp' | 'request' | 'signal' | 'timeoutMs'>;
type Failure = { kind: 'not-found' } | { kind: 'cancelled' } | { kind: 'error' };
export type DetailResult = { kind: 'loaded'; detail: CatalogDetailData } | Failure;
export type RelationsResult = { kind: 'loaded'; pairs: CatalogPair[]; hasMore: boolean } | Failure;
const guidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

async function readPublic(path: string, deps: PublicDeps): Promise<{ kind: 'loaded'; body: unknown } | Failure> {
  if (deps.signal?.aborted) return { kind: 'cancelled' };
  const origin = catalogOrigin(deps.apiOrigin, deps.allowHttp);
  if (!origin) return { kind: 'error' };
  const controller = new AbortController();
  const cancel = () => controller.abort();
  deps.signal?.addEventListener('abort', cancel, { once: true });
  const deadline = setTimeout(cancel, deps.timeoutMs ?? 10_000);
  const aborted = (): Failure => deps.signal?.aborted ? { kind: 'cancelled' } : { kind: 'error' };
  try {
    const response = await deps.request(`${origin}${path}`, { method: 'GET', headers: { Accept: 'application/json' }, credentials: 'omit', redirect: 'error', signal: controller.signal });
    if (controller.signal.aborted) return aborted();
    if (response.status === 404) return { kind: 'not-found' };
    if (response.status !== 200) return { kind: 'error' };
    const body: unknown = await response.json();
    return controller.signal.aborted ? aborted() : { kind: 'loaded', body };
  } catch { return controller.signal.aborted ? aborted() : { kind: 'error' }; }
  finally { clearTimeout(deadline); deps.signal?.removeEventListener('abort', cancel); }
}

export async function fetchCatalogDetail(deps: PublicDeps & { category: CatalogCategory; id: string }): Promise<DetailResult> {
  if (!guidPattern.test(deps.id)) return { kind: 'not-found' };
  const endpoint = deps.category === 'documents' ? 'knowledge-documents' : deps.category;
  const result = await readPublic(`/api/${endpoint}/${deps.id}`, deps);
  if (result.kind !== 'loaded') return result;
  const data = record(result.body);
  if (!data || text(data.id).toLowerCase() !== deps.id.toLowerCase()) return { kind: 'error' };
  const title = deps.category === 'documents' ? text(data.title) : deps.category === 'medicines'
    ? text(data.productName) : text(data.vietnameseName) || text(data.name);
  if (!title) return { kind: 'error' };
  const fields: [string, string][] = deps.category === 'plants'
    ? [['Tên khoa học', 'scientificName'], ['Nhóm cây', 'category'], ['Mô tả', 'description']]
    : deps.category === 'diseases'
      ? [['Loại tình trạng', 'conditionType'], ['Mô tả', 'description'], ['Triệu chứng', 'symptoms'], ['Chăm sóc', 'treatment'], ['Phòng ngừa', 'prevention']]
      : deps.category === 'medicines'
        ? [['Hoạt chất', 'activeIngredient'], ['Phạm vi sử dụng', 'targetUse'], ['Cảnh báo an toàn', 'safetyWarning'], ['Tham chiếu nhãn', 'labelReference']]
        : [['Nội dung', 'content']];
  const uses = Array.isArray(data.uses) ? data.uses.map((value) => {
    const use = record(value);
    return use && guidPattern.test(text(use.plantDiseaseId)) ? { plantDiseaseId: text(use.plantDiseaseId), labelDirections: text(use.labelDirections), isApproved: use.isApproved === true } : null;
  }) : [];
  if (uses.some((use) => !use)) return { kind: 'error' };
  const pairIds = deps.category === 'documents' && Array.isArray(data.plantDiseaseIds) ? data.plantDiseaseIds : [];
  if (pairIds.some((id) => typeof id !== 'string' || !guidPattern.test(id))) return { kind: 'error' };
  return { kind: 'loaded', detail: { id: text(data.id), category: deps.category, title,
    sections: fields.map(([title, key]) => ({ title, content: text(data[key]) })),
    approved: data.isContentApproved === true, sourceUrl: text(data.sourceUrl),
    pairIds: pairIds as string[], uses: uses as MedicineUse[], photoName: text(data.name), imageUrl: text(data.imageUrl) } };
}

export async function fetchCatalogRelations(deps: PublicDeps & { plantId?: string; diseaseId?: string; pageNumber?: number }): Promise<RelationsResult> {
  const page = deps.pageNumber ?? 1;
  if (!Number.isSafeInteger(page) || page < 1 || [deps.plantId, deps.diseaseId].some((id) => id !== undefined && !guidPattern.test(id))) return { kind: 'error' };
  const params = new URLSearchParams({ pageNumber: String(page), pageSize: '20' });
  if (deps.plantId) params.set('plantId', deps.plantId);
  if (deps.diseaseId) params.set('diseaseId', deps.diseaseId);
  const result = await readPublic(`/api/plant-diseases?${params}`, deps);
  if (result.kind !== 'loaded') return result;
  const data = record(result.body);
  if (!data || !Array.isArray(data.items) || data.pageNumber !== page || data.pageSize !== 20 || !Number.isSafeInteger(data.totalCount) || (data.totalCount as number) < 0) return { kind: 'error' };
  const pairs = data.items.map((value) => {
    const pair = record(value);
    return pair && ['id', 'plantId', 'diseaseId'].every((key) => guidPattern.test(text(pair[key])))
      && (!deps.plantId || pair.plantId === deps.plantId) && (!deps.diseaseId || pair.diseaseId === deps.diseaseId)
      ? { ...pair, id: text(pair.id), plantId: text(pair.plantId), diseaseId: text(pair.diseaseId), plantName: text(pair.plantName), diseaseName: text(pair.diseaseName) } as CatalogPair : null;
  });
  if (pairs.some((pair) => !pair)) return { kind: 'error' };
  return { kind: 'loaded', pairs: pairs as CatalogPair[], hasMore: page * 20 < (data.totalCount as number) };
}
