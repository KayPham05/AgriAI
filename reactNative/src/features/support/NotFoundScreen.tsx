import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ui/ActionButton';
import { theme } from '@/theme/tokens';

interface NotFoundScreenProps {
  onHome: () => void;
  secondaryLabel: string;
  onSecondary: () => void;
}

export function NotFoundScreen({ onHome, secondaryLabel, onSecondary }: NotFoundScreenProps) {
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.content}>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.illustration}
          >
            <Text allowFontScaling={false} style={styles.code}>404</Text>
            <Image
              source={require('../../../assets/agrivision-leaf-mark.png')}
              resizeMode="contain"
              style={styles.leaf}
            />
          </View>
          <View style={styles.message}>
            <Text
              accessibilityRole="header"
              accessibilityLabel="Lỗi 404. Không tìm thấy trang"
              style={styles.title}
            >
              Không tìm thấy trang
            </Text>
            <Text style={styles.description}>
              Đường dẫn này có thể đã thay đổi hoặc trang không còn khả dụng.
            </Text>
          </View>
          <View style={styles.actions}>
            <ActionButton label="Về trang chủ" onPress={onHome} />
            <ActionButton label={secondaryLabel} onPress={onSecondary} variant="ghost" />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.gutter,
    paddingVertical: theme.spacing.xl,
  },
  content: { width: '100%', maxWidth: theme.layout.compactWidth, gap: theme.spacing.lg },
  illustration: {
    minHeight: 156,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.radius.media,
    backgroundColor: theme.colors.secondary,
  },
  code: { color: theme.colors.primary, fontSize: 72, fontWeight: '800', letterSpacing: -4 },
  leaf: { width: '30%', height: 104, transform: [{ rotate: '12deg' }] },
  message: { gap: theme.spacing.sm },
  title: { ...theme.typography.title, color: theme.colors.text },
  description: { ...theme.typography.body, color: theme.colors.textMuted },
  actions: { gap: theme.spacing.control },
});
