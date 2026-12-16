import type { ImageSourcePropType } from 'react-native';

import { cropPhotos, leafPhotos } from './catalogPhotoAssets';
import type { CatalogPair } from './catalogDetailApi';

export const LEAF_PHOTO_NOTE = 'Ảnh minh họa do người dùng cung cấp; tên tình trạng theo tên file, chưa được xác minh chuyên môn.';
export interface ReferencePhoto { key: string; source: ImageSourcePropType; note?: string }
const cropAliases: Record<string, string> = {
  cachua: 'tomato', caphe: 'coffee', cam: 'orange', che: 'tea', lua: 'rice', ngo: 'corn', ot: 'chili', pepper: 'chili',
  saurieng: 'durian', xoai: 'mango', chuoi: 'banana', khoaitay: 'potato', duahau: 'watermelon', buoi: 'pomelo', nho: 'grape',
};
function normalize(value: string) {
  return value.toLocaleLowerCase('vi').replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}
function cropKey(value: string) { const key = normalize(value); return cropAliases[key] ?? key; }

export function plantReferencePhoto(name: string, vietnameseName = ''): ReferencePhoto | undefined {
  return cropPhotos.find((photo) => photo.key === cropKey(name) || photo.key === cropKey(vietnameseName));
}

export function diseaseReferencePhoto(diseaseId: string, pairs: readonly CatalogPair[]): ReferencePhoto | undefined {
  for (const pair of pairs) {
    if (pair.diseaseId !== diseaseId || pair.isActive !== true || typeof pair.className !== 'string') continue;
    const photo = classReferencePhoto(pair.className);
    if (photo) return photo;
  }
  return undefined;
}

export function classReferencePhoto(className: string): ReferencePhoto | undefined {
  const parts = className.split('___');
  if (parts.length !== 2) return undefined;
  const crop = cropKey(parts[0]);
  const condition = normalize(parts[1].split('(')[0]);
  const photo = leafPhotos.find((candidate) => candidate.crop === crop && (
    normalize(candidate.condition.split('(')[0]) === condition
    || (candidate.healthy && ['healthy', 'khoemanh', 'lakhoemanh'].includes(condition))
    || (condition === 'domtao' && ['tea-algal-spot', 'durian-algal-spot'].includes(candidate.key))
    || (condition === 'nhendo' && candidate.key === 'tomato-spider-mite')
  ));
  return photo ? { key: photo.key, source: photo.source, note: LEAF_PHOTO_NOTE } : undefined;
}

export function localDiseasePhoto(id: string): ReferencePhoto | undefined {
  const photo = leafPhotos.find((item) => item.key === id);
  return photo ? { key: photo.key, source: photo.source, note: LEAF_PHOTO_NOTE } : undefined;
}

export type CatalogPhotoCategory = 'plants' | 'diseases' | 'medicines';

export function serverCatalogPhoto(origin: string | null, category: CatalogPhotoCategory, id: string,
  imageUrl?: string | null): { uri: string } | undefined {
  if (!origin || !id || !imageUrl) return undefined;
  const expected = `/api/catalog/${category}/${encodeURIComponent(id)}/image`;
  if (imageUrl !== expected &&
      !(imageUrl.startsWith(expected) && /^\?v=[a-z0-9._-]+$/i.test(imageUrl.slice(expected.length)))) return undefined;
  return { uri: origin + imageUrl };
}
