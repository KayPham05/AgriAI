import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { FilterSheet, type FilterOption } from '@/components/ui/FilterSheet';
import { theme } from '@/theme/tokens';

import { fetchCatalogList, type CatalogCategory } from './catalogApi';
import { conditionTypes, localCatalogList, plantGroups } from './localCatalog';
import { liveCatalogOrigin, type CatalogFilterKind } from './useCatalogList';

const localFilters: Record<CatalogFilterKind, { label: string; options: FilterOption[] }> = {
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

const liveCategoryFilters: Record<CatalogCategory, readonly CatalogFilterKind[]> = {
  plants: [], diseases: ['condition'], medicines: ['plant', 'disease'], documents: ['plant', 'disease'],
};

export function CatalogFilters({ category, selection, onChange, onClear }: {
  category: CatalogCategory; selection: Record<CatalogFilterKind, string>; onChange: (kind: CatalogFilterKind, value: string) => void;
  onClear: () => void;
}) {
  const origin = liveCatalogOrigin();
  const isLive = origin !== null;
  const [open, setOpen] = useState<CatalogFilterKind | null>(null);
  const [liveOptions, setLiveOptions] = useState<{ plant: FilterOption[]; disease: FilterOption[]; condition: FilterOption[] }>({
    plant: [],
    disease: [],
    condition: [],
  });

  useEffect(() => {
    if (!origin) return;
    const controller = new AbortController();
    const allowHttp = typeof __DEV__ !== 'undefined' && __DEV__;
    void Promise.all([
      fetchCatalogList({ category: 'plants', apiOrigin: origin, allowHttp, request: fetch, signal: controller.signal }),
      fetchCatalogList({ category: 'diseases', apiOrigin: origin, allowHttp, request: fetch, signal: controller.signal }),
    ]).then(([plantsRes, diseasesRes]) => {
      if (controller.signal.aborted) return;
      const plant = plantsRes.kind === 'loaded'
        ? plantsRes.items.map(item => ({ value: item.id, label: item.title }))
        : [];
      const disease = diseasesRes.kind === 'loaded'
        ? diseasesRes.items.map(item => ({ value: item.id, label: item.title }))
        : [];
      const condition = diseasesRes.kind === 'loaded'
        ? [...new Set(diseasesRes.items.map(item => item.subtitle).filter(Boolean))].map(value => ({ value, label: value }))
        : [];
      setLiveOptions({ plant, disease, condition });
    });
    return () => controller.abort();
  }, [origin]);

  const filters = useMemo<Record<CatalogFilterKind, { label: string; options: FilterOption[] }>>(() => (
    isLive
      ? {
          plant: { label: 'Cây trồng', options: liveOptions.plant },
          disease: { label: 'Bệnh và tình trạng', options: liveOptions.disease },
          group: { label: 'Nhóm cây', options: [] },
          condition: { label: 'Loại tình trạng', options: liveOptions.condition },
        }
      : localFilters
  ), [isLive, liveOptions]);

  const activeKinds = isLive ? liveCategoryFilters[category] : categoryFilters[category];
  if (activeKinds.length === 0) return null;

  return <View style={styles.filters}>
    {activeKinds.map(kind => {
      const { label, options } = filters[kind];
      const selected = options.find(option => option.value === selection[kind]);
      return <ActionButton key={kind} label={`${label}: ${selected?.label ?? 'Tất cả'}`} variant="secondary" onPress={() => setOpen(kind)} />;
    })}
    {activeKinds.some(kind => Boolean(selection[kind])) && <ActionButton label="Xóa bộ lọc" variant="ghost" onPress={onClear} />}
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
