import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '@/theme/tokens';

export function CatalogHeader({ title, backLabel, onBack }: { title: string; backLabel: string; onBack: () => void }) {
  return <View style={styles.header}>
    <Pressable testID="catalog-back-button" accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack}
      style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
      <Image accessible={false} source={require('../../../assets/login/back.png')} style={styles.icon} />
    </Pressable>
    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    <View accessible={false} style={styles.balance} />
  </View>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.control, paddingBottom: theme.spacing.control },
  back: { minWidth: theme.layout.touchMin, minHeight: theme.layout.touchMin, alignItems: 'center', justifyContent: 'center' },
  balance: { width: theme.layout.touchMin },
  icon: { width: theme.shell.iconSize, height: theme.shell.iconSize },
  title: { ...theme.typography.headerTitle, color: theme.colors.text, flex: 1, textAlign: 'center' },
  pressed: { opacity: theme.catalog.pressedOpacity },
});
