import { useLocalSearchParams } from 'expo-router';

import { CatalogDetail } from '@/features/catalog/CatalogDetail';

export default function MedicineDetailRoute() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const recordId = typeof id === 'string' ? id : '';
  return <CatalogDetail key={recordId} category="medicines" id={recordId} />;
}
