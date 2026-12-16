import { useLocalSearchParams } from 'expo-router';

import { CatalogDetail } from '@/features/catalog/CatalogDetail';

export default function DiseaseDetailRoute() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const recordId = typeof id === 'string' ? id : '';
  return <CatalogDetail key={recordId} category="diseases" id={recordId} />;
}
