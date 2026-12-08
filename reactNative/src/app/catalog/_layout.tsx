import { Slot, usePathname } from 'expo-router';

import { resolveReturnTarget } from '@/features/auth/returnTarget';
import { CatalogAccess } from '@/features/catalog/CatalogAccess';

export default function CatalogLayout() {
  const returnTo = resolveReturnTarget(usePathname());

  return (
    <CatalogAccess returnTo={returnTo === '/(tabs)/home' ? '/(tabs)/catalog' : returnTo}>
      <Slot />
    </CatalogAccess>
  );
}
