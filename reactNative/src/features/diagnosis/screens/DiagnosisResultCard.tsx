import { StyleSheet, Text, View } from 'react-native';

import { ResultConfidence } from '@/components/ui/ResultSummary';
import { useHistoryFonts } from '@/features/history/useHistoryFonts';
import { theme } from '@/theme/tokens';
import { tomatoGlass } from '@/theme/tomatoGlass';

interface Props {
  plantName?: string;
  diseaseName?: string;
  confidence: number;
  lowConfidenceWarning: boolean;
  informationPending?: boolean;
  snapshot?: boolean;
}

export function DiagnosisResultCard({
  plantName, diseaseName, confidence, lowConfidenceWarning, informationPending, snapshot,
}: Props) {
  const fontsReady = useHistoryFonts();
  return (
    <View style={styles.card}>
      <Text style={styles.label}>{plantName ? `Bệnh dự đoán · ${plantName}` : 'Bệnh dự đoán'}</Text>
      <Text accessibilityRole="header" style={[styles.title, fontsReady && styles.titleFont]}>
        {diseaseName || 'Chưa xác định tình trạng'}
      </Text>
      {snapshot && <Text style={styles.caption}>Bản lưu lịch sử (snapshot)</Text>}
      <ResultConfidence inline tomato confidence={confidence} lowConfidenceWarning={lowConfidenceWarning}
        informationPending={informationPending} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: tomatoGlass.colors.resultSurface, borderRadius: 20, padding: 16, gap: 4 },
  label: { ...theme.typography.label, color: tomatoGlass.colors.resultMuted },
  title: { ...theme.typography.title, color: tomatoGlass.colors.resultInk },
  titleFont: { fontFamily: 'SourceSansSemiBold', fontWeight: 'normal' },
  caption: { ...theme.typography.caption, color: tomatoGlass.colors.resultMuted },
});
