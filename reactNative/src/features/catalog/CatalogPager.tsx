import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '@/components/ui/ActionButton';
import { theme } from '@/theme/tokens';

export function CatalogPager({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
  if (total < 2) return null;

  return <View style={styles.pager}>
    <Text accessibilityLiveRegion="polite" style={styles.count}>Trang {page} / {total}</Text>
    <View style={styles.buttons}>
      <View style={styles.button}><ActionButton label="Trước" variant="secondary" disabled={page <= 1}
        onPress={() => onChange(page - 1)} /></View>
      <View style={styles.button}><ActionButton label="Tiếp" disabled={page >= total}
        onPress={() => onChange(page + 1)} /></View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  pager: { gap: theme.spacing.sm },
  count: { ...theme.typography.caption, color: theme.colors.textMuted, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: theme.spacing.control },
  button: { flex: 1 },
});
