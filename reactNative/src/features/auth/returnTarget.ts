export const ALLOWED_RETURN_TARGETS = [
  '/(tabs)/home',
  '/(tabs)/catalog',
  '/(tabs)/diagnosis',
  '/(tabs)/history',
  '/(tabs)/account',
  '/diagnosis/result',
  '/home',
  '/account',
  '/notifications',
  '/catalog/plants',
  '/catalog/diseases',
  '/catalog/medicines',
  '/catalog/documents',
  '/catalog/saved',
] as const;

type CatalogDetailTarget = `/catalog/${'plants' | 'diseases' | 'medicines' | 'documents'}/${string}`;
export type AllowedReturnTarget = (typeof ALLOWED_RETURN_TARGETS)[number] | CatalogDetailTarget;

const DEFAULT_RETURN_TARGET: AllowedReturnTarget = '/(tabs)/home';
const catalogDetailTarget = /^\/catalog\/(plants|diseases|medicines|documents)\/[A-Za-z0-9_-]{1,128}$/;

/** Validates an incoming return target against the mobile route whitelist. */
export function resolveReturnTarget(raw?: string | string[] | null): AllowedReturnTarget {
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  if (typeof candidate !== 'string') return DEFAULT_RETURN_TARGET;
  const trimmed = candidate.trim();
  if ((ALLOWED_RETURN_TARGETS as readonly string[]).includes(trimmed)) {
    return trimmed as AllowedReturnTarget;
  }
  if (catalogDetailTarget.test(trimmed)) return trimmed as CatalogDetailTarget;
  return DEFAULT_RETURN_TARGET;
}
