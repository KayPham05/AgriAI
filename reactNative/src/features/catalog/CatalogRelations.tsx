import { fetch } from 'expo/fetch';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { StatePanel } from '@/components/ui/StatePanel';
import { theme } from '@/theme/tokens';

import type { CatalogDetailData, CatalogPair } from './catalogDetailApi';
import { fetchCatalogRelations } from './catalogDetailApi';

function PairLinks({ pair, detail }: { pair: CatalogPair; detail: CatalogDetailData }) {
  return <View style={styles.links}>
    {detail.category !== 'plants' && <ActionButton variant="ghost" label={pair.plantName || 'Xem cây trồng'} onPress={() => router.push({ pathname: '/catalog/plants/[id]', params: { id: pair.plantId } })} />}
    {detail.category !== 'diseases' && <ActionButton variant="ghost" label={pair.diseaseName || 'Xem bệnh và tình trạng'} onPress={() => router.push({ pathname: '/catalog/diseases/[id]', params: { id: pair.diseaseId } })} />}
  </View>;
}

export function CatalogRelations({ detail, onPairsChange }: { detail: CatalogDetailData; onPairsChange?: (pairs: CatalogPair[]) => void }) {
  const [pairs, setPairs] = useState<CatalogPair[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const loadedPairs = useRef<CatalogPair[]>([]);
  const wanted = detail.category === 'documents' ? detail.pairIds : detail.uses.map((use) => use.plantDiseaseId);
  const scoped = detail.category === 'plants' || detail.category === 'diseases';

  function load(nextPage: number) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    void fetchCatalogRelations({ apiOrigin: process.env.EXPO_PUBLIC_API_URL, allowHttp: __DEV__, request: fetch,
      plantId: detail.category === 'plants' ? detail.id : undefined,
      diseaseId: detail.category === 'diseases' ? detail.id : undefined,
      pageNumber: nextPage, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      pending.current = null;
      setLoading(false);
      setFailed(result.kind !== 'loaded');
      if (result.kind === 'loaded') {
        loadedPairs.current = nextPage === 1 ? result.pairs : [...loadedPairs.current, ...result.pairs.filter((pair) => !loadedPairs.current.some((old) => old.id === pair.id))];
        setPairs(loadedPairs.current);
        onPairsChange?.(loadedPairs.current);
        setPage(nextPage);
        setHasMore(result.hasMore);
      }
    });
  }
  useEffect(() => {
    void load(1);
    return () => { pending.current?.abort(); pending.current = null; };
    // This component is keyed by its detail ID; paging is event-driven.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function next() { if (pending.current) return; setLoading(true); setFailed(false); void load(page + 1); }
  const visible = scoped ? pairs : pairs.filter((pair) => wanted.includes(pair.id));
  const needMore = hasMore && (scoped || wanted.some((id) => !pairs.some((pair) => pair.id === id)));
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={styles.heading}>{detail.category === 'plants' ? 'Bệnh và tình trạng liên quan' : detail.category === 'diseases' ? 'Cây trồng liên quan' : 'Cây trồng và tình trạng liên quan'}</Text>
    {detail.category !== 'medicines' && visible.map((pair) => <PairLinks key={pair.id} pair={pair} detail={detail} />)}
    {detail.uses.map((use, index) => <View key={`${use.plantDiseaseId}-${index}`} style={styles.section}>
      {visible.filter((pair) => pair.id === use.plantDiseaseId).map((pair) => <PairLinks key={pair.id} pair={pair} detail={detail} />)}
      <Text style={styles.text}>{use.labelDirections || 'Hướng dẫn trên nhãn đang cập nhật.'}</Text>
      <Text style={styles.note}>{use.isApproved ? 'Hướng dẫn này đã được duyệt.' : 'Hướng dẫn này chưa được duyệt.'}</Text>
      {!visible.some((pair) => pair.id === use.plantDiseaseId) && <Text style={styles.note}>Chưa xác định được cây và tình trạng từ quan hệ công khai.</Text>}
    </View>)}
    {!loading && !failed && visible.length === 0 && <Text style={styles.note}>{needMore ? 'Chưa tìm thấy quan hệ trên các trang đã tải.' : 'Chưa có quan hệ công khai phù hợp.'}</Text>}
    {loading && <StatePanel kind="loading" title="Đang tải quan hệ" message="Vui lòng chờ…" />}
    {failed && <StatePanel kind="error" title="Không thể tải quan hệ" message="Nội dung chính vẫn được giữ. Bạn có thể thử lại." actionLabel="Thử lại quan hệ" onAction={next} />}
    {!loading && !failed && needMore && <ActionButton label="Tải thêm quan hệ" variant="secondary" onPress={next} />}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.control }, links: { gap: theme.spacing.sm },
  heading: { ...theme.typography.section, color: theme.colors.text },
  text: { ...theme.typography.body, color: theme.colors.text },
  note: { ...theme.typography.caption, color: theme.colors.textMuted },
});
