import { fetch } from 'expo/fetch';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { theme } from '@/theme/tokens';

import { fetchCatalogList, type CatalogItem } from './catalogApi';

export function CatalogFilters({ plantId, diseaseId, onChange }: {
  plantId: string; diseaseId: string; onChange: (kind: 'plant' | 'disease', value: string) => void;
}) {
  const [plants, setPlants] = useState<CatalogItem[]>([]);
  const [diseases, setDiseases] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState<'plant' | 'disease' | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all(['plants', 'diseases'].map((category) => fetchCatalogList({
      category: category as 'plants' | 'diseases', apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__, request: fetch, signal: controller.signal,
    }))).then(([plantResult, diseaseResult]) => {
      if (controller.signal.aborted) return;
      setLoading(false);
      if (plantResult.kind !== 'loaded' || diseaseResult.kind !== 'loaded') { setFailed(true); return; }
      setPlants(plantResult.items);
      setDiseases(diseaseResult.items);
    });
    return () => controller.abort();
  }, [reload]);
  const options = open === 'plant' ? plants : diseases;
  const selected = open === 'plant' ? plantId : diseaseId;
  return <View style={styles.filters}>
    <ActionButton label={`Cây trồng: ${plants.find((item) => item.id === plantId)?.title ?? 'Tất cả'}`} variant="secondary" disabled={loading || failed} onPress={() => setOpen('plant')} />
    <ActionButton label={`Bệnh và tình trạng: ${diseases.find((item) => item.id === diseaseId)?.title ?? 'Tất cả'}`} variant="secondary" disabled={loading || failed} onPress={() => setOpen('disease')} />
    {loading && <Text style={styles.note}>Đang tải bộ lọc…</Text>}
    {failed && <><Text accessibilityRole="alert" style={styles.note}>Không thể tải bộ lọc. Bạn vẫn có thể tìm kiếm danh sách.</Text><ActionButton label="Tải lại bộ lọc" variant="ghost" onPress={() => { setLoading(true); setFailed(false); setReload((value) => value + 1); }} /></>}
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
  note: { ...theme.typography.caption, color: theme.colors.textMuted },
});
