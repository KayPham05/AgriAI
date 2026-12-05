import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { theme } from '@/theme/tokens';

import type { CatalogDetailData, CatalogPair } from './catalogDetailApi';
import { localCatalogRelations } from './localCatalog';

function PairLinks({ pair, detail }: { pair: CatalogPair; detail: CatalogDetailData }) {
  return <View style={styles.links}>
    {detail.category !== 'plants' && <ActionButton variant="ghost" label={pair.plantName || 'Xem cây trồng'} onPress={() => router.push({ pathname: '/catalog/plants/[id]', params: { id: pair.plantId } })} />}
    {detail.category !== 'diseases' && <ActionButton variant="ghost" label={pair.diseaseName || 'Xem bệnh và tình trạng'} onPress={() => router.push({ pathname: '/catalog/diseases/[id]', params: { id: pair.diseaseId } })} />}
  </View>;
}

export function CatalogRelations({ detail }: { detail: CatalogDetailData }) {
  const visible = localCatalogRelations(detail);
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={styles.heading}>{detail.category === 'plants' ? 'Bệnh và tình trạng liên quan' : detail.category === 'diseases' ? 'Cây trồng liên quan' : 'Cây trồng và tình trạng liên quan'}</Text>
    {detail.category !== 'medicines' && visible.map((pair) => <PairLinks key={pair.id} pair={pair} detail={detail} />)}
    {detail.uses.map((use, index) => <View key={`${use.plantDiseaseId}-${index}`} style={styles.section}>
      {visible.filter((pair) => pair.id === use.plantDiseaseId).map((pair) => <PairLinks key={pair.id} pair={pair} detail={detail} />)}
      <Text style={styles.text}>{use.labelDirections || 'Hướng dẫn trên nhãn đang cập nhật.'}</Text>
      <Text style={styles.note}>{use.isApproved ? 'Hướng dẫn này đã được duyệt.' : 'Hướng dẫn này chưa được duyệt.'}</Text>
      {!visible.some((pair) => pair.id === use.plantDiseaseId) && <Text style={styles.note}>Chưa xác định được cây và tình trạng từ quan hệ công khai.</Text>}
    </View>)}
    {visible.length === 0 && <Text style={styles.note}>Chưa có nội dung liên quan phù hợp.</Text>}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.control }, links: { gap: theme.spacing.sm },
  heading: { ...theme.typography.section, color: theme.colors.text },
  text: { ...theme.typography.body, color: theme.colors.text },
  note: { ...theme.typography.caption, color: theme.colors.textMuted },
});
