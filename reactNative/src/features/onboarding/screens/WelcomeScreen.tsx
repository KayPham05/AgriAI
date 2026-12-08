import { useState } from 'react';
import { Animated, Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { getCropTitle, IntroductionMap, IntroductionMapArtwork, introductionRegions } from '@/features/onboarding/IntroductionMap';
import { theme } from '@/theme/tokens';
import { useWelcomeMotion } from './useWelcomeMotion';

export type WelcomeIntent = 'guest-diagnosis' | 'login' | 'catalog' | 'account' | 'settings';

interface WelcomeScreenProps {
  onNavigate?: (intent: WelcomeIntent) => void;
  availableIntents?: readonly WelcomeIntent[];
}

const featuredRegions = [
  { id: 'dong-bac', label: 'Đông Bắc' },
  { id: 'lam-dong', label: 'Lâm Đồng' },
  { id: 'mekong-delta', label: 'Miền Tây' },
] as const;
const defaultRegion = featuredRegions[1].id;
const allFeaturedIds = featuredRegions.map((region) => region.id);
const filters = [{ id: null, label: 'Tất cả' }, ...featuredRegions] as const;
const intro = theme.introduction;

export function WelcomeScreen({ onNavigate, availableIntents }: WelcomeScreenProps = {}) {
  const [mapViewport, setMapViewport] = useState<{ width: number; height: number }>();
  const [filter, setFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>(defaultRegion);
  const [regionDetail, setRegionDetail] = useState<{ id: string | null } | null>(null);
  const { height, fontScale } = useWindowDimensions();
  const largeText = fontScale >= 1.5;
  const viewportHeight = Math.max(intro.mapMinHeight, Math.min(intro.mapMaxHeight, height * intro.mapHeightRatio));
  const mapWidth = Math.max(0, (mapViewport?.height ?? viewportHeight) - theme.spacing.md) * intro.mapAspectRatio;
  const artworkWidth = Math.min(mapWidth, intro.mapMaxWidth, mapViewport?.width ?? 0);
  const focusedRegion = introductionRegions.find((region) => region.id === filter);
  const scale = focusedRegion && artworkWidth > 0 ? intro.regionZoom : 1;
  // Pins use percentage coordinates within the artwork. Move that point to the center after scaling.
  const motion = useWelcomeMotion(regionDetail !== null || filter !== null, {
    x: focusedRegion ? (0.5 - focusedRegion.x / 100) * artworkWidth * scale : 0,
    y: focusedRegion ? (0.5 - focusedRegion.y / 100) * (artworkWidth / intro.mapAspectRatio) * scale : 0,
    scale,
  });
  const visibleRegionIds = filter ? [filter] : allFeaturedIds;
  const activeRegion = introductionRegions.find((region) => region.id === selected);
  const locality = activeRegion?.crops[0]?.locality;
  const cropTitles = activeRegion?.crops.map((crop) => getCropTitle(crop.plantId)).filter(Boolean).join(' · ');

  function action(intent: WelcomeIntent) {
    if (!onNavigate || (availableIntents && !availableIntents.includes(intent))) return undefined;
    return () => onNavigate(intent);
  }

  function selectPin(id: string) {
    setSelected(id);
    setRegionDetail({ id });
  }

  const login = action('login');
  const settings = action('settings');
  const diagnose = action('guest-diagnosis');
  const catalog = action('catalog');

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <View style={[styles.width, styles.header]}>
        <View accessible accessibilityLabel="AgriAI" style={styles.brand}>
          <View style={styles.logoTile}>
            <Image accessible={false} source={require('../../../../assets/agrivision-leaf-mark.png')} style={styles.logo} resizeMode="contain" />
          </View>
          <Text accessible={false} style={styles.brandName}>AgriAI</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Đăng nhập" disabled={!login}
            accessibilityState={{ disabled: !login }} onPress={login}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
            <View style={styles.loginPill}>
              <Image accessible={false} source={require('../../../../assets/shell/user-round.png')} style={styles.icon} />
              <Text style={[styles.label, !login && styles.disabledLabel]}>Đăng nhập</Text>
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Cài đặt" disabled={!settings}
            accessibilityState={{ disabled: !settings }} onPress={settings}
            style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]}>
            <View style={styles.gearTile}>
              <Text accessible={false} allowFontScaling={false} style={[styles.gear, !settings && styles.disabledLabel]}>⚙︎</Text>
            </View>
          </Pressable>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View style={[styles.width, styles.page]}>
          <Animated.View style={[styles.card, styles.cropCard, motion.headingStyle]}>
            <Image testID="welcome-tomato-photo" accessible={false} source={require('../../../../assets/catalog/crops/tomato.webp')}
              resizeMode="cover" style={styles.cropPhoto} />
            <View style={styles.cropCopy}>
              <Text style={styles.cropTag}>Cà chua</Text>
              <Text accessibilityRole="header" style={styles.heading}>Theo dõi sức khỏe lá cà chua</Text>
              <Text style={styles.caption}>Sương mai · Đốm vòng · Xoăn vàng lá</Text>
            </View>
          </Animated.View>

          <View accessibilityLabel="Lọc vùng trồng" style={styles.filters}>
            {filters.map(({ id, label }) => {
              const active = filter === id;
              return (
                <Pressable key={id ?? 'all'} accessibilityRole="button" accessibilityLabel={label}
                  accessibilityState={{ selected: active }}
                  onPress={() => { setFilter(id); setSelected(id ?? defaultRegion); }}
                  style={({ pressed }) => [styles.filterTarget, pressed && styles.pressed]}>
                  <View style={[styles.filterPill, active && styles.activeFilter]}>
                    <Text style={[styles.label, active && styles.activeLabel]}>{label}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.card, styles.mapCard]}>
            <View testID="welcome-map-viewport" style={[styles.mapViewport, { height: viewportHeight }]}
              onLayout={({ nativeEvent }) => setMapViewport(nativeEvent.layout)}>
              <Animated.View style={[styles.mapFrame, motion.mapStyle]}>
                <Animated.View style={motion.floatStyle}>
                  <IntroductionMapArtwork regionIds={visibleRegionIds} selected={selected} maxWidth={mapWidth}
                    zoomStyle={motion.zoomStyle} pinScale={motion.pinScale}
                    onBrowse={() => setRegionDetail({ id: null })} onSelect={selectPin} />
                </Animated.View>
              </Animated.View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={locality ? 'Xem chi tiết ' + locality : 'Xem vùng trồng'}
              onPress={() => setRegionDetail({ id: selected })}
              style={({ pressed }) => [styles.summary, pressed && styles.pressed]}>
              <View style={styles.summaryCopy} accessibilityLiveRegion="polite">
                <Text style={styles.summaryLabel}>Vùng trồng nổi bật</Text>
                <Text style={styles.heading}>{locality ?? activeRegion?.name}</Text>
                {cropTitles ? <Text style={styles.caption}>{cropTitles}</Text> : null}
              </View>
              <Image accessible={false} source={require('../../../../assets/shell/chevron-right.png')} style={styles.summaryArrow} />
            </Pressable>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.width, styles.footer]}>
        <View style={[styles.card, styles.actionCard]}>
          <Animated.View style={[styles.hint, motion.hintStyle]}>
            <Image accessible={false} source={require('../../../../assets/shell/camera.png')} style={styles.hintIcon} />
            <Text style={styles.hintText}>Chụp rõ lá để AI chẩn đoán.</Text>
          </Animated.View>
          <View style={[styles.actions, largeText && styles.stackedActions]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Dùng thử quét AI" accessibilityState={{ disabled: !diagnose }}
              accessibilityHint="Mở màn chụp hoặc chọn ảnh lá để dùng thử." disabled={!diagnose} onPress={diagnose}
              style={({ pressed }) => [styles.actionButton, styles.trialButton, largeText && styles.stackedButton,
                !diagnose && styles.disabledButton, pressed && styles.pressed]}>
              <Image accessible={false} source={require('../../../../assets/shell/camera.png')} style={[styles.actionIcon, styles.trialIcon]} />
              <Text style={[styles.actionLabel, styles.trialLabel, !diagnose && styles.disabledLabel]}>Dùng thử quét AI</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Tra cứu" accessibilityState={{ disabled: !catalog }}
              disabled={!catalog} onPress={catalog}
              style={({ pressed }) => [styles.actionButton, styles.catalogButton, largeText && styles.stackedButton,
                !catalog && styles.disabledButton, pressed && styles.pressed]}>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.searchIcon}>
                <View style={styles.searchLens} />
                <View style={styles.searchHandle} />
              </View>
              <Text style={[styles.actionLabel, !catalog && styles.disabledLabel]}>Tra cứu</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {regionDetail && (
        <Modal visible onRequestClose={() => setRegionDetail(null)}>
          <SafeAreaView style={styles.screen}>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng bản đồ"
              onPress={() => setRegionDetail(null)} style={styles.closeButton}>
              <Text style={styles.label}>Đóng</Text>
            </Pressable>
            <ScrollView contentContainerStyle={styles.regionContent}>
              <IntroductionMap selected={regionDetail.id}
                onSelect={(id) => setRegionDetail({ id: regionDetail.id === id ? null : id })} />
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: intro.canvas },
  width: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', paddingHorizontal: theme.spacing.control },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap',
    columnGap: theme.spacing.sm, paddingBottom: theme.spacing.xs,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  brandName: { ...theme.typography.brand, color: theme.colors.text },
  logoTile: {
    width: theme.spacing.xl, height: theme.spacing.xl, borderRadius: theme.radius.pill, backgroundColor: intro.logoSurface,
    alignItems: 'center', justifyContent: 'center',
  },
  logo: { width: theme.spacing.md, height: theme.spacing.lg },
  headerActions: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  headerButton: { minHeight: theme.layout.touchMin, justifyContent: 'center', flexShrink: 1 },
  loginPill: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.control,
    paddingVertical: theme.spacing.xs, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: intro.border,
  },
  settingsButton: {
    width: theme.layout.touchMin, height: theme.layout.touchMin, alignItems: 'center', justifyContent: 'center',
  },
  icon: { width: theme.spacing.md, height: theme.spacing.md, tintColor: intro.accent },
  gearTile: {
    width: theme.spacing.xl, height: theme.spacing.xl, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: intro.border,
    alignItems: 'center', justifyContent: 'center',
  },
  gear: { fontSize: theme.spacing.lg, color: theme.colors.text },
  label: { ...theme.typography.caption, fontWeight: '600', color: theme.colors.text },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: theme.spacing.sm },
  page: { gap: theme.spacing.xs },
  card: { borderWidth: 1, borderColor: intro.border, borderRadius: theme.radius.media, backgroundColor: intro.surface },
  cropCard: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.spacing.control,
    paddingVertical: theme.spacing.sm, gap: theme.spacing.control,
  },
  cropPhoto: { width: intro.cropPhotoSize, height: intro.cropPhotoSize, borderRadius: theme.radius.input },
  cropCopy: { flex: 1, gap: theme.spacing.xs },
  cropTag: {
    ...theme.typography.caption, lineHeight: 17, fontWeight: '600', color: theme.colors.onPrimary, alignSelf: 'flex-start',
    paddingHorizontal: theme.spacing.sm, borderRadius: theme.radius.pill, backgroundColor: intro.accent,
  },
  heading: { ...theme.typography.bodyStrong, lineHeight: 21, color: theme.colors.text },
  caption: { ...theme.typography.caption, color: theme.colors.textMuted },
  filters: { flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.sm },
  filterTarget: { minHeight: theme.layout.touchMin, justifyContent: 'center' },
  filterPill: {
    paddingHorizontal: theme.spacing.control, paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.pill, borderWidth: 1, borderColor: intro.border, backgroundColor: intro.surface,
  },
  activeFilter: { backgroundColor: intro.accent, borderColor: intro.accent },
  activeLabel: { color: theme.colors.onPrimary },
  mapCard: { padding: theme.spacing.sm, gap: theme.spacing.sm },
  mapViewport: {
    justifyContent: 'center', backgroundColor: intro.mapSurface, borderRadius: theme.radius.input, overflow: 'hidden',
  },
  mapFrame: { width: '100%' },
  summary: {
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, paddingHorizontal: theme.spacing.control,
    paddingVertical: theme.spacing.sm, gap: theme.spacing.sm,
    borderRadius: theme.radius.card, borderColor: intro.border, backgroundColor: intro.highlight,
  },
  summaryCopy: { flex: 1, gap: theme.spacing.xs / 2 },
  summaryLabel: { ...theme.typography.caption, color: intro.accent },
  summaryArrow: { width: theme.spacing.md, height: theme.spacing.md, tintColor: intro.accent },
  footer: { paddingBottom: theme.spacing.sm },
  actionCard: { padding: theme.spacing.control, gap: theme.spacing.sm },
  hint: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  hintIcon: { width: theme.spacing.md, height: theme.spacing.md, tintColor: intro.primary },
  hintText: { ...theme.typography.caption, flex: 1, color: theme.colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  stackedActions: { flexDirection: 'column', flexWrap: 'nowrap' },
  actionButton: {
    minHeight: theme.layout.touchMin, flexDirection: 'row', flexGrow: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: theme.spacing.control, paddingVertical: theme.spacing.sm, gap: theme.spacing.sm,
    borderRadius: theme.radius.card, borderWidth: 1,
  },
  trialButton: { flexBasis: 165, borderColor: intro.primary, backgroundColor: intro.primary },
  catalogButton: { flexBasis: 96, borderColor: intro.border, backgroundColor: intro.secondary },
  stackedButton: { width: '100%', flexBasis: 'auto', flexGrow: 0 },
  actionIcon: { width: theme.spacing.md, height: theme.spacing.md, tintColor: theme.colors.text },
  searchIcon: { width: theme.spacing.md, height: theme.spacing.md },
  searchLens: {
    width: theme.spacing.control, height: theme.spacing.control, borderWidth: 1.5,
    borderRadius: theme.radius.pill, borderColor: theme.colors.text,
  },
  searchHandle: {
    position: 'absolute', width: theme.spacing.xs + 2, height: 1.5, right: 0, bottom: 2,
    backgroundColor: theme.colors.text, transform: [{ rotate: '45deg' }],
  },
  trialIcon: { tintColor: theme.colors.onPrimary },
  actionLabel: { ...theme.typography.label, flexShrink: 1, color: theme.colors.text, textAlign: 'center' },
  trialLabel: { color: theme.colors.onPrimary },
  disabledButton: { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border },
  disabledLabel: { color: theme.colors.textMuted },
  pressed: { opacity: 0.78 },
  closeButton: { minHeight: theme.layout.touchMin, justifyContent: 'center', alignSelf: 'flex-end', paddingHorizontal: theme.spacing.gutter },
  regionContent: { padding: theme.spacing.gutter },
});
