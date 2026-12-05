import type { Plant } from '@/types';

// GSMOCNN v8 only diagnoses tomato leaves; the public catalog still lists every crop.
export const DIAGNOSIS_PLANT_KEY = 'Ca_chua';
export const DIAGNOSIS_SCOPE_NOTICE = 'Hiện chỉ hỗ trợ chẩn đoán lá cà chua.';

export function isDiagnosablePlant(plant: Plant): boolean {
  return Boolean(plant.backendId) && plant.catalogKey === DIAGNOSIS_PLANT_KEY;
}
