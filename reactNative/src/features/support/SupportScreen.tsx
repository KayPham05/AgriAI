import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '@/theme/tokens';

export function SupportScreen({ title, children, onBack, testID = 'support-screen' }: {
  title: string;
  children: ReactNode;
  onBack?: () => void;
  testID?: string;
}) {
  return <SafeAreaView testID={testID} edges={['top', 'bottom', 'left', 'right']} style={supportStyles.screen}>
    <View style={supportStyles.header}>
      <Pressable testID="support-back-button" accessibilityRole="button" accessibilityLabel="Quay lại" style={supportStyles.back}
        onPress={onBack ?? (() => router.canGoBack() ? router.back() : router.replace('/(tabs)/account'))}>
        <Image accessible={false} source={require('../../../assets/login/back.png')} style={supportStyles.icon} />
      </Pressable>
      <Text accessibilityRole="header" style={supportStyles.title}>{title}</Text>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={supportStyles.content}>{children}</ScrollView>
  </SafeAreaView>;
}

export const supportStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.gutter, paddingBottom: theme.spacing.sm },
  back: { minWidth: theme.layout.touchMin, minHeight: theme.layout.touchMin, alignItems: 'center', justifyContent: 'center' },
  icon: { width: theme.shell.iconSize, height: theme.shell.iconSize },
  title: { ...theme.typography.headerTitle, color: theme.colors.text, flex: 1 },
  content: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', gap: theme.spacing.lg,
    paddingHorizontal: theme.spacing.gutter, paddingTop: theme.spacing.control, paddingBottom: theme.spacing.lg },
  section: { gap: theme.spacing.control },
  heading: { ...theme.typography.subtitle, color: theme.colors.text },
  body: { ...theme.typography.body, color: theme.colors.textMuted },
  caption: { ...theme.typography.caption, color: theme.colors.textMuted },
  error: { ...theme.typography.body, color: theme.colors.error },
  row: { paddingVertical: theme.spacing.control, gap: theme.spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.border },
});
