import { useState } from 'react';
import { Animated, Image, Pressable, ScrollView, Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { IntroductionMap, IntroductionMapArtwork } from '@/features/onboarding/IntroductionMap';
import { theme } from '@/theme/tokens';
import { useWelcomeMotion } from './useWelcomeMotion';

export type WelcomeIntent = 'guest-diagnosis' | 'login' | 'catalog' | 'account';
interface WelcomeScreenProps {
  onNavigate?: (intent: WelcomeIntent) => void;
  availableIntents?: readonly WelcomeIntent[];
}

export function WelcomeScreen({ onNavigate, availableIntents }: WelcomeScreenProps = {}) {
  const [mapHeight, setMapHeight] = useState<number>();
  const [selected, setSelected] = useState<string | null>(null);
  const [regionsOpen, setRegionsOpen] = useState(false);
  const motion = useWelcomeMotion(regionsOpen);
  const largeText = useWindowDimensions().fontScale >= 1.5;
  function action(intent: WelcomeIntent) {
    if (!onNavigate || (availableIntents && !availableIntents.includes(intent))) return undefined;
    return () => onNavigate(intent);
  }
  const catalog = action('catalog');
  const login = action('login');
  const diagnose = action('guest-diagnosis');
  return <View style={styles.screen}>
    <Image testID="welcome-tomato-background" accessible={false}
      source={require('../../../../assets/catalog/crops/tomato.webp')}
      resizeMode="cover" style={styles.backgroundPhoto} />
    <View pointerEvents="none" style={styles.backgroundOverlay} />
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeContent}>
    <StatusBar style="dark" />
    <ScrollView style={styles.pageScroll} contentContainerStyle={styles.pageContent} showsVerticalScrollIndicator={false}>
    <View style={styles.navigation}>
      <View style={styles.navigationInner}>
        <View accessible accessibilityLabel="AgriAI" style={styles.brandRow}>
          <Image accessible={false} source={require('../../../../assets/agrivision-leaf-mark.png')} style={styles.mark} resizeMode="contain" />
          <Text accessible={false} style={styles.brandName}>AgriAI</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Đăng nhập" accessibilityState={{ disabled: !login }}
          disabled={!login} onPress={login} style={({ pressed }) => [styles.headerTextButton, pressed && styles.pressed]}>
          <Text style={[styles.headerLabel, !login && styles.disabledLabel]}>Đăng nhập</Text>
        </Pressable>
      </View>
    </View>
    <Animated.View style={[styles.welcomeCopy, motion.headingStyle]}>
      <Text accessibilityRole="header" accessibilityLabel="Mỗi chiếc lá, một câu chuyện." style={styles.welcomeTitle}>
        {'Mỗi chiếc lá,\nmột câu chuyện.'}
      </Text>
      <Text style={styles.welcomeDescription}>Chạm bản đồ, khám phá những miền cây trái.</Text>
    </Animated.View>
    <View style={styles.mapViewport} testID="welcome-map-viewport"
      onLayout={({ nativeEvent }) => setMapHeight(nativeEvent.layout.height)}>
      <Animated.View style={[styles.mapFrame, motion.mapStyle]}>
      <Animated.View style={motion.floatStyle}>
      <IntroductionMapArtwork selected={selected}
        maxWidth={mapHeight === undefined ? undefined : Math.max(0, mapHeight - theme.spacing.md) * theme.introduction.mapAspectRatio}
        onBrowse={() => setRegionsOpen(true)}
        onSelect={(id) => { setSelected(id); setRegionsOpen(true); }} />
      </Animated.View>
      </Animated.View>
    </View>
    <Animated.View style={[styles.hint, motion.hintStyle]}>
      <Text style={styles.hintLabel}>Bắt đầu với một ảnh lá rõ nét.</Text>
    </Animated.View>
    <View style={[styles.actions, largeText && styles.stackedActions]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Dùng thử quét AI" accessibilityState={{ disabled: !diagnose }}
        accessibilityHint="Mở màn chụp hoặc chọn ảnh lá để dùng thử."
        disabled={!diagnose} onPress={diagnose}
        style={({ pressed }) => [styles.actionButton, styles.trialButton, largeText && styles.stackedButton, !diagnose && styles.disabledButton, pressed && styles.pressed]}>
        <Text style={[styles.actionLabel, styles.trialLabel, !diagnose && styles.disabledLabel]}>Dùng thử quét AI</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Tra cứu" accessibilityState={{ disabled: !catalog }}
        disabled={!catalog} onPress={catalog}
        style={({ pressed }) => [styles.actionButton, styles.catalogButton, largeText && styles.stackedButton, !catalog && styles.disabledButton, pressed && styles.pressed]}>
        <Text style={[styles.actionLabel, !catalog && styles.disabledLabel]}>Tra cứu</Text>
      </Pressable>
    </View>
    </ScrollView>
    {regionsOpen && <Modal visible onRequestClose={() => setRegionsOpen(false)}>
      <SafeAreaView style={styles.screen}>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng bản đồ"
          onPress={() => setRegionsOpen(false)} style={styles.closeButton}>
          <Text style={styles.headerLabel}>Đóng</Text>
        </Pressable>
        <ScrollView contentContainerStyle={styles.regionContent}>
          <IntroductionMap key={selected ?? 'regions'} selected={selected}
            onSelect={(id) => setSelected((previous) => previous === id ? null : id)} />
        </ScrollView>
      </SafeAreaView>
    </Modal>}
    </SafeAreaView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  safeContent: { flex: 1 },
  pageScroll: { flex: 1 },
  pageContent: { flexGrow: 1 },
  welcomeCopy: { width: 'auto', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'stretch',
    marginHorizontal: theme.spacing.gutter, marginTop: theme.spacing.xs, padding: theme.spacing.control,
    borderRadius: theme.radius.card, backgroundColor: theme.introduction.copySurface, gap: theme.spacing.xs },
  welcomeTitle: { ...theme.typography.headerTitle, color: theme.introduction.ink },
  welcomeDescription: { ...theme.typography.caption, color: theme.introduction.ink },
  hint: { alignSelf: 'center', maxWidth: theme.layout.contentMaxWidth, marginHorizontal: theme.spacing.gutter,
    marginTop: theme.spacing.xs, paddingHorizontal: theme.spacing.control, paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.card, backgroundColor: theme.introduction.copySurface },
  hintLabel: { ...theme.typography.caption, color: theme.introduction.ink, textAlign: 'center' },
  backgroundPhoto: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  backgroundOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.introduction.photoOverlay },
  navigation: { marginHorizontal: theme.spacing.gutter, marginTop: theme.spacing.sm, marginBottom: theme.spacing.sm,
    borderRadius: theme.radius.pill, backgroundColor: theme.introduction.surface },
  navigationInner: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.control, paddingVertical: theme.spacing.xs },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingLeft: theme.spacing.sm },
  brandName: { ...theme.typography.section, color: theme.introduction.ink },
  mark: { width: theme.introduction.logoWidth, height: theme.introduction.logoHeight },
  headerTextButton: { minWidth: theme.layout.touchMin, minHeight: theme.layout.touchMin, justifyContent: 'center', paddingHorizontal: theme.spacing.xs, paddingVertical: theme.spacing.sm },
  headerLabel: { ...theme.typography.label, color: theme.introduction.ink },
  actions: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap',
    gap: theme.spacing.sm, paddingHorizontal: theme.spacing.gutter, paddingTop: theme.spacing.xs, paddingBottom: theme.spacing.sm },
  stackedActions: { flexDirection: 'column', flexWrap: 'nowrap' },
  stackedButton: { width: '100%', flexBasis: 'auto', flexGrow: 0 },
  actionButton: { flexGrow: 1, flexBasis: 140, minHeight: 56, borderRadius: theme.radius.pill,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.md },
  trialButton: { flexBasis: 180, backgroundColor: theme.introduction.ink },
  catalogButton: { flexBasis: 100, backgroundColor: theme.introduction.sunflower },
  actionLabel: { ...theme.typography.bodyStrong, color: theme.introduction.ink, textAlign: 'center' },
  trialLabel: { color: theme.introduction.onInk },
  disabledButton: { backgroundColor: theme.introduction.disabledSurface },
  disabledLabel: { color: theme.colors.textMuted },
  pressed: { opacity: 0.78 },
  mapViewport: { flex: 1, minHeight: theme.introduction.mapMinHeight, justifyContent: 'center', paddingHorizontal: theme.spacing.sm },
  mapFrame: { width: '100%' },
  closeButton: { minHeight: theme.layout.touchMin, justifyContent: 'center', alignSelf: 'flex-end', paddingHorizontal: theme.spacing.gutter },
  regionContent: { padding: theme.spacing.gutter },
});
