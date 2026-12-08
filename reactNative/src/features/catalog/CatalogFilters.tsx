import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { FilterSheet, type FilterOption } from '@/components/ui/FilterSheet';
import { theme } from '@/theme/tokens';

import { conditionTypes, localCatalogList, plantGroups } from './localCatalog';
import type { CatalogCategory } from './catalogApi';
import type { CatalogFilterKind } from './useCatalogList';

const filters: Record<CatalogFilterKind, { label: string; options: FilterOption[] }> = {
  plant: { label: 'Cây trồng', options: localCatalogList('plants').items.map(item => ({ value: item.id, label: item.title })) },
  disease: { label: 'Bệnh và tình trạng', options: localCatalogList('diseases').items.map(item => ({
    value: item.id, label: [item.title, item.subtitle].filter(Boolean).join(' · '),
  })) },
  group: { label: 'Nhóm cây', options: plantGroups.map(value => ({ value, label: value })) },
  condition: { label: 'Loại tình trạng', options: conditionTypes.map(value => ({ value, label: value })) },
};

const categoryFilters: Record<CatalogCategory, readonly CatalogFilterKind[]> = {
  plants: ['group'], diseases: ['plant', 'condition'], medicines: ['plant', 'disease'], documents: ['plant', 'disease'],
};

export function CatalogFilters({ category, selection, onChange, onClear }: {
  category: CatalogCategory; selection: Record<CatalogFilterKind, string>; onChange: (kind: CatalogFilterKind, value: string) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState<CatalogFilterKind | null>(null);
  return <View style={styles.filters}>
    {categoryFilters[category].map(kind => {
      const { label, options } = filters[kind];
      const selected = options.find(option => option.value === selection[kind]);
      return <ActionButton key={kind} label={`${label}: ${selected?.label ?? 'Tất cả'}`} variant="secondary" onPress={() => setOpen(kind)} />;
    })}
    {categoryFilters[category].some(kind => Boolean(selection[kind])) && <ActionButton label="Xóa bộ lọc" variant="ghost" onPress={onClear} />}
    {open && <FilterSheet visible selectionMode="single" title={`Lọc ${filters[open].label.toLocaleLowerCase('vi')}`}
      options={[{ value: '', label: 'Tất cả' }, ...filters[open].options]}
      selectedValues={[selection[open]]} onCancel={() => setOpen(null)}
      onApply={(values) => {
        onChange(open, values[0] ?? '');
        setOpen(null);
      }} />}
  </View>;
}

const styles = StyleSheet.create({
  filters: { gap: theme.spacing.sm },
});
