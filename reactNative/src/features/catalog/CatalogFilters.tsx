import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { theme } from '@/theme/tokens';

import { localCatalogList } from './localCatalog';

export function CatalogFilters({ plantId, diseaseId, onChange }: {
  plantId: string; diseaseId: string; onChange: (kind: 'plant' | 'disease', value: string) => void;
}) {
  const plants = localCatalogList('plants').items;
  const diseases = localCatalogList('diseases').items;
  const [open, setOpen] = useState<'plant' | 'disease' | null>(null);
  const options = open === 'plant' ? plants : diseases;
  const selected = open === 'plant' ? plantId : diseaseId;
  return <View style={styles.filters}>
    <ActionButton label={`Cây trồng: ${plants.find((item) => item.id === plantId)?.title ?? 'Tất cả'}`} variant="secondary" onPress={() => setOpen('plant')} />
    <ActionButton label={`Bệnh và tình trạng: ${diseases.find((item) => item.id === diseaseId)?.title ?? 'Tất cả'}`} variant="secondary" onPress={() => setOpen('disease')} />
    <FilterSheet visible={open !== null} selectionMode="single" title={open === 'plant' ? 'Lọc cây trồng' : 'Lọc bệnh và tình trạng'}
      options={[{ value: '', label: 'Tất cả' }, ...options.map((item) => ({ value: item.id, label: item.title }))]}
      selectedValues={[selected]} onCancel={() => setOpen(null)}
      onApply={(values) => {
        if (open) onChange(open, values[0] ?? '');
        setOpen(null);
      }} />
  </View>;
}

const styles = StyleSheet.create({
  filters: { gap: theme.spacing.sm },
});
