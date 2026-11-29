import { router } from 'expo-router';

import { CatalogScreen } from '@/features/catalog/screens/CatalogScreen';

export default function CatalogRoute() {
  return <CatalogScreen onSelectCategory={(category) => router.push(`/catalog/${category}`)} />;
}
