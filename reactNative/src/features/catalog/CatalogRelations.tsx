import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { theme } from '@/theme/tokens';

import { fetchCatalogRelations, type CatalogDetailData, type CatalogPair } from './catalogDetailApi';
import { localCatalogRelations } from './localCatalog';
import { CatalogPhoto } from './CatalogPhoto';
import { fetchCatalogList } from './catalogApi';
import { CatalogPager } from './CatalogPager';
import { liveCatalogOrigin } from './useCatalogList';

const relatedPageSize = 4;

function RelatedEntry({ category, id, title, imageUrl }: { category: 'plants' | 'diseases'; id: string; title: string; imageUrl?: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title}
    onPress={() => router.push({ pathname: `/catalog/${category}/[id]`, params: { id } })}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    <View style={styles.thumbnail}>
      <CatalogPhoto category={category} id={id} title={title} imageUrl={imageUrl} thumbnail />
    </View>
    <Text style={styles.linkTitle}>{title}</Text>
    <Image accessible={false} source={require('../../../assets/shell/chevron-right.png')} style={styles.icon} />
  </Pressable>;
}

function PairLinks({ pair, detail, photos }: { pair: CatalogPair; detail: CatalogDetailData; photos: ReadonlyMap<string, string> }) {
  return <View style={styles.links}>
    {detail.category !== 'plants' && <RelatedEntry category="plants" id={pair.plantId} imageUrl={photos.get(pair.plantId)} title={pair.plantName || 'Xem cây trồng'} />}
    {detail.category !== 'diseases' && <RelatedEntry category="diseases" id={pair.diseaseId} imageUrl={photos.get(pair.diseaseId)} title={pair.diseaseName || 'Xem bệnh và tình trạng'} />}
  </View>;
}

export function CatalogRelations({ detail }: { detail: CatalogDetailData }) {
  const origin = liveCatalogOrigin();
  const isLive = origin !== null && detail.local !== true;
  const [page, setPage] = useState(1);
  const [livePairs, setLivePairs] = useState<CatalogPair[]>([]);
  const [photos, setPhotos] = useState<ReadonlyMap<string, string>>(() => new Map());

  useEffect(() => {
    if (!isLive || !origin) return;
    const controller = new AbortController();
    const categories = (['plants', 'diseases'] as const).filter(category => category !== detail.category);
    const request = { apiOrigin: origin, allowHttp: __DEV__, request: fetch, signal: controller.signal };
    void Promise.all(categories.map(category => fetchCatalogList({ ...request, category }))).then(results => {
      if (controller.signal.aborted) return;
      const photoEntries = results.flatMap(result => result.kind === 'loaded'
        ? result.items.flatMap(item => item.imageUrl ? [[item.id, item.imageUrl] as const] : [])
        : []);
      setPhotos(new Map(photoEntries));
    });
    return () => controller.abort();
  }, [isLive, origin, detail.category]);

  useEffect(() => {
    if (!isLive || !origin) return;
    const controller = new AbortController();
    void fetchCatalogRelations({
      apiOrigin: origin,
      allowHttp: typeof __DEV__ !== 'undefined' && __DEV__,
      request: fetch,
      plantId: detail.category === 'plants' ? detail.id : undefined,
      diseaseId: detail.category === 'diseases' ? detail.id : undefined,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted || result.kind !== 'loaded') return;
      if (detail.category === 'documents') {
        const wanted = new Set(detail.pairIds);
        setLivePairs(result.pairs.filter((pair) => wanted.has(pair.id)));
      } else if (detail.category === 'medicines') {
        const wanted = new Set(detail.uses.map((use) => use.plantDiseaseId));
        setLivePairs(result.pairs.filter((pair) => wanted.has(pair.id)));
      } else {
        setLivePairs(result.pairs);
      }
    });
    return () => controller.abort();
  }, [isLive, origin, detail]);

  const pairs = isLive ? livePairs : localCatalogRelations(detail);
  const paginate = detail.category === 'plants' || detail.category === 'diseases';
  const total = Math.ceil(pairs.length / relatedPageSize);
  const offset = (page - 1) * relatedPageSize;
  const visiblePairs = paginate ? pairs.slice(offset, offset + relatedPageSize) : pairs;
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={styles.heading}>{detail.category === 'plants' ? 'Bệnh và tình trạng liên quan' : detail.category === 'diseases' ? 'Cây trồng liên quan' : 'Cây trồng và tình trạng liên quan'}</Text>
    {detail.category !== 'medicines' && visiblePairs.map((pair) => <PairLinks key={pair.id} pair={pair} detail={detail} photos={photos} />)}
    {detail.uses.map((use, index) => <View key={`${use.plantDiseaseId}-${index}`} style={styles.section}>
      {pairs.filter((pair) => pair.id === use.plantDiseaseId).map((pair) => <PairLinks key={pair.id} pair={pair} detail={detail} photos={photos} />)}
      <Text style={styles.text}>{use.labelDirections || 'Hướng dẫn trên nhãn đang cập nhật.'}</Text>
      <Text style={styles.note}>{use.isApproved ? 'Hướng dẫn này đã được duyệt.' : 'Hướng dẫn này chưa được duyệt.'}</Text>
      {!pairs.some((pair) => pair.id === use.plantDiseaseId) && <Text style={styles.note}>Chưa xác định được cây và tình trạng từ quan hệ công khai.</Text>}
    </View>)}
    {pairs.length === 0 && <Text style={styles.note}>Chưa có nội dung liên quan phù hợp.</Text>}
    {paginate && <CatalogPager page={page} total={total} onChange={setPage} />}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.control }, links: { gap: theme.spacing.sm },
  heading: { ...theme.typography.section, color: theme.colors.primaryPressed },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control, padding: theme.spacing.sm,
    backgroundColor: theme.colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.border, borderRadius: theme.radius.card },
  thumbnail: { width: theme.catalog.relationPhotoSize, height: theme.catalog.relationPhotoSize, borderRadius: theme.radius.input,
    overflow: 'hidden', backgroundColor: theme.colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  linkTitle: { ...theme.typography.bodyStrong, color: theme.colors.text, flex: 1 },
  icon: { width: theme.shell.iconSize, height: theme.shell.iconSize },
  pressed: { opacity: theme.catalog.pressedOpacity },
  text: { ...theme.typography.body, color: theme.colors.text },
  note: { ...theme.typography.caption, color: theme.colors.textMuted },
});
