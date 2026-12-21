import { useEffect, useState } from 'react';
import { AccessibilityInfo, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { formatConfidencePercent } from '@/components/ui/ResultSummary';
import { StatePanel } from '@/components/ui/StatePanel';
import type { HomeWeatherState } from '@/features/home/fetchGardenWeather';
import type { RecentPredictionItem } from '@/features/home/fetchRecentPredictions';
import { theme } from '@/theme/tokens';
import { tomatoGlass } from '@/theme/tomatoGlass';

export type HomeHistoryState =
  | { status: 'loading' }
  | { status: 'loaded'; items: readonly RecentPredictionItem[] }
  | { status: 'error' };

export interface HomeScreenProps {
  isAuthenticated: boolean;
  fullName?: string;
  history?: HomeHistoryState;
  weather?: HomeWeatherState;
  onDiagnose: () => void;
  onLogin?: () => void;
  onCatalog?: () => void;
  onHistory?: () => void;
  onProfiles?: () => void;
  onNotifications?: () => void;
  unreadNotificationCount?: number;
  onSelectPrediction?: (id: string) => void;
  onRetryHistory?: () => void;
  onRefreshWeather?: () => void;
}

const tg = tomatoGlass.colors;

function formatDateLabel(raw: string): string {
  if (!raw) return 'Đã lưu';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${parsed.getFullYear()}`;
}

const TYPING_CHAR_MS = 24;

function TypedReminder({ text }: { text: string }) {
  const chars = Array.from(text);
  const [motionEnabled, setMotionEnabled] = useState(true);
  const [revealed, setRevealed] = useState(0);
  const [trackedText, setTrackedText] = useState(text);

  if (trackedText !== text) {
    setTrackedText(text);
    setRevealed(0);
  }

  useEffect(() => {
    let active = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) => {
      setMotionEnabled(!reduced);
    });
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (active) setMotionEnabled(!reduced);
      })
      .catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!motionEnabled || revealed >= chars.length) return undefined;
    const timer = setTimeout(() => {
      setRevealed((prev) => Math.min(chars.length, prev + 1));
    }, TYPING_CHAR_MS);
    return () => clearTimeout(timer);
  }, [chars.length, motionEnabled, revealed]);

  const isTyping = motionEnabled && revealed < chars.length;
  const visibleText = motionEnabled ? chars.slice(0, revealed).join('') : text;

  return (
    <Text accessibilityLabel={`Nhắc hôm nay: ${text}`} style={styles.reminderBody}>
      <Text style={styles.reminderLabel}>Nhắc hôm nay: </Text>
      {visibleText}
      {isTyping ? <Text style={styles.typingCursor}>|</Text> : null}
    </Text>
  );
}

/** S10 Home screen refactored to match Figma "Trang chủ · Android" (node 78:811). */
export function HomeScreen({
  isAuthenticated,
  fullName,
  history = { status: 'loaded', items: [] },
  weather,
  onDiagnose,
  onLogin,
  onCatalog,
  onHistory,
  onProfiles,
  onNotifications,
  unreadNotificationCount = 0,
  onSelectPrediction,
  onRetryHistory,
  onRefreshWeather,
}: HomeScreenProps) {
  const greeting = isAuthenticated && fullName?.trim() ? `Chào ${fullName.trim()}` : 'Vườn cà chua';
  const unavailableHint = 'Chức năng đang được chuẩn bị.';
  const recentItems = history.status === 'loaded' ? history.items.slice(0, 3) : [];

  const weatherHeadline =
    weather?.status === 'loaded'
      ? `${weather.data.temperatureC}°C  ·  ${weather.data.weatherLabel}`
      : weather?.status === 'loading'
        ? 'Đang cập nhật…'
        : '28°C  ·  Vườn nhà';

  const weatherSubline =
    weather?.status === 'loaded'
      ? `Độ ẩm ${weather.data.humidityPercent}%  ·  ${weather.data.wateringBadge}`
      : weather?.status === 'error'
        ? 'Không tải được thời tiết'
        : 'Theo dõi độ ẩm trước khi tưới';

  const reminderMessage =
    weather?.status === 'loaded'
      ? weather.data.wateringReminder
      : 'Kiểm tra độ ẩm đất trước khi tưới.';

  return (
    <SafeAreaView testID="home-screen" edges={['top']} style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.container}>
          <View style={styles.topBar}>
            <View accessible accessibilityLabel="AgriAI" style={styles.brand}>
              <Image
                source={require('../../../../assets/agrivision-leaf-mark.png')}
                accessible={false}
                style={styles.brandLogo}
                resizeMode="contain"
              />
              <Text accessible={false} style={styles.brandName}>AgriAI</Text>
            </View>
            <Pressable
              testID="home-notifications-button"
              accessibilityRole="button"
              accessibilityLabel="Thông báo"
              accessibilityState={{ disabled: !onNotifications }}
              accessibilityHint={
                onNotifications
                  ? unreadNotificationCount > 0
                    ? `Mở thông báo (${unreadNotificationCount} chưa đọc).`
                    : 'Mở danh sách thông báo.'
                  : unavailableHint
              }
              disabled={!onNotifications}
              onPress={onNotifications}
              style={({ pressed }) => [styles.bellButton, pressed && styles.pressed]}
            >
              <Image
                source={require('../../../../assets/shell/bell.png')}
                accessible={false}
                style={styles.bellIcon}
                resizeMode="contain"
              />
              {unreadNotificationCount > 0 && (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadText}>
                    {unreadNotificationCount > 9 ? '9+' : String(unreadNotificationCount)}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>

          <View style={styles.gardenCard}>
            <View style={styles.gardenTopRow}>
              <View style={styles.gardenCopy}>
                <Text accessibilityRole="header" style={styles.gardenTitle} numberOfLines={1}>
                  {greeting}
                </Text>
                <Text style={styles.weatherPrimary} numberOfLines={1}>
                  {weatherHeadline}
                </Text>
                <View style={styles.weatherMetaRow}>
                  <Text style={styles.weatherSecondary} numberOfLines={1}>
                    {weatherSubline}
                  </Text>
                  {weather?.status === 'error' && onRefreshWeather && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Làm mới thời tiết"
                      onPress={onRefreshWeather}
                      style={({ pressed }) => [styles.retryChip, pressed && styles.pressed]}
                    >
                      <Text style={styles.retryChipText}>Thử lại</Text>
                    </Pressable>
                  )}
                </View>
              </View>
              <View style={styles.gardenPhotoWrap}>
                <Image
                  source={require('../../../../assets/catalog/crops/tomato.webp')}
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel="Chùm cà chua trong vườn"
                  style={styles.gardenPhoto}
                  resizeMode="cover"
                />
              </View>
            </View>
            <View style={styles.gardenReminder}>
              <View style={styles.gardenReminderBar} />
              <TypedReminder text={reminderMessage} />
            </View>
          </View>

          <Pressable
            testID="home-scan-button"
            accessibilityRole="button"
            accessibilityLabel="Chụp ảnh lá"
            onPress={onDiagnose}
            style={({ pressed }) => [styles.scanBanner, pressed && styles.scanBannerPressed]}
          >
            <Image
              source={require('../../../../assets/shell/camera.png')}
              accessible={false}
              style={styles.scanIcon}
              resizeMode="contain"
            />
            <Text style={styles.scanTitle}>Chụp ảnh chẩn đoán</Text>
          </Pressable>

          {isAuthenticated ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>Lần chẩn đoán gần đây</Text>
                {onHistory && (
                  <Pressable
                    testID="home-see-all-history-button"
                    accessibilityRole="button"
                    accessibilityLabel="Xem tất cả"
                    onPress={onHistory}
                    style={({ pressed }) => [styles.seeAllButton, pressed && styles.pressed]}
                  >
                    <Text style={styles.seeAllText}>{'Xem tất cả ›'}</Text>
                  </Pressable>
                )}
              </View>

              {history.status === 'loading' ? (
                <StatePanel
                  kind="loading"
                  title="Đang tải kết quả gần đây"
                  message="Vui lòng đợi trong giây lát."
                />
              ) : history.status === 'error' ? (
                <StatePanel
                  kind="error"
                  title="Không tải được kết quả gần đây"
                  message="Vui lòng thử lại. Bạn vẫn có thể chụp ảnh lá ngay lúc này."
                  actionLabel="Thử lại"
                  onAction={onRetryHistory}
                />
              ) : recentItems.length === 0 ? (
                <StatePanel
                  kind="empty"
                  title="Chưa có kết quả gần đây"
                  message="Các lần chẩn đoán đã lưu sẽ hiển thị tại đây."
                />
              ) : (
                <View style={styles.recentList}>
                  {recentItems.map((item) => {
                    const title = item.plantName ? `${item.diseaseName} · ${item.plantName}` : item.diseaseName;
                    const dateLabel = formatDateLabel(item.createdAt);
                    const confidenceLabel = formatConfidencePercent(item.confidence);
                    return (
                      <Pressable
                        key={item.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${title}, ${dateLabel}, ${confidenceLabel}`}
                        accessibilityState={{ disabled: !onSelectPrediction }}
                        accessibilityHint={onSelectPrediction ? 'Mở chi tiết kết quả chẩn đoán.' : unavailableHint}
                        disabled={!onSelectPrediction}
                        onPress={onSelectPrediction ? () => onSelectPrediction(item.id) : undefined}
                        style={({ pressed }) => [styles.recentCard, pressed && styles.pressed]}
                      >
                        {item.imageUri ? (
                          <Image
                            testID={`recent-thumb-${item.id}`}
                            source={{ uri: item.imageUri }}
                            accessible={false}
                            style={styles.recentThumb}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={[styles.recentThumb, styles.recentThumbPlaceholder]}>
                            <Image
                              source={require('../../../../assets/shell/sprout.png')}
                              accessible={false}
                              style={styles.recentThumbIcon}
                              resizeMode="contain"
                            />
                          </View>
                        )}
                        <View style={styles.recentInfo}>
                          <Text style={styles.recentMeta} numberOfLines={1}>
                            {`${dateLabel} · ${confidenceLabel}`}
                          </Text>
                          <Text style={styles.recentTitle} numberOfLines={1}>
                            {title}
                          </Text>
                          <Text style={styles.recentLink}>Xem kết quả</Text>
                        </View>
                        <Text accessible={false} style={styles.recentChevron}>›</Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          ) : (
            <View style={styles.guestCard}>
              <Text accessibilityRole="header" style={styles.guestTitle}>Lưu kết quả của bạn</Text>
              <Text style={styles.guestBody}>Đăng nhập để xem và lưu các lần chẩn đoán.</Text>
              <Pressable
                testID="home-guest-login-button"
                accessibilityRole="button"
                accessibilityLabel="Đăng nhập"
                accessibilityHint={onLogin ? 'Mở màn hình đăng nhập.' : unavailableHint}
                accessibilityState={{ disabled: !onLogin }}
                disabled={!onLogin}
                onPress={onLogin}
                style={({ pressed }) => [styles.guestCta, !onLogin && styles.disabled, pressed && styles.pressed]}
              >
                <Text style={styles.guestCtaLabel}>Đăng nhập</Text>
              </Pressable>
            </View>
          )}

          <View style={styles.tileRow}>
            <Pressable
              testID="home-catalog-tile"
              accessibilityRole="button"
              accessibilityLabel="Tra cứu bệnh lá"
              accessibilityHint={onCatalog ? 'Mở danh mục tra cứu công khai.' : unavailableHint}
              accessibilityState={{ disabled: !onCatalog }}
              disabled={!onCatalog}
              onPress={onCatalog}
              style={({ pressed }) => [styles.tile, styles.catalogTile, !onCatalog && styles.disabled, pressed && styles.pressed]}
            >
              <Image
                source={require('../../../../assets/shell/tab-catalog.png')}
                accessible={false}
                style={styles.tileIcon}
                resizeMode="contain"
              />
              <View style={styles.tileCopy}>
                <Text style={styles.tileTitle}>Tra cứu bệnh lá</Text>
                <Text style={styles.tileSubtitle}>Dấu hiệu thường gặp</Text>
              </View>
            </Pressable>

            <Pressable
              testID="home-profiles-tile"
              accessibilityRole="button"
              accessibilityLabel={isAuthenticated && onProfiles ? 'Hồ sơ nông nghiệp' : 'Cách chụp lá'}
              accessibilityHint={
                isAuthenticated && onProfiles
                  ? 'Mở danh sách hồ sơ nông nghiệp.'
                  : 'Mở màn hình quét lá để bắt đầu.'
              }
              onPress={isAuthenticated && onProfiles ? onProfiles : onDiagnose}
              style={({ pressed }) => [styles.tile, styles.guideTile, pressed && styles.pressed]}
            >
              <Image
                source={require('../../../../assets/shell/camera.png')}
                accessible={false}
                style={styles.tileIcon}
                resizeMode="contain"
              />
              <View style={styles.tileCopy}>
                <Text style={styles.tileTitle}>{isAuthenticated && onProfiles ? 'Hồ sơ vườn' : 'Cách chụp lá'}</Text>
                <Text style={styles.tileSubtitle}>{isAuthenticated && onProfiles ? 'Theo dõi mùa vụ' : 'Mở khung quét AI'}</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tg.canvas },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: 28 },
  container: {
    width: '100%',
    maxWidth: theme.layout.contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    gap: 14,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandLogo: { width: 32, height: 32 },
  brandName: { fontSize: 25, lineHeight: 30, fontWeight: '700', color: tg.ink },
  bellButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: tg.card,
    borderWidth: 1,
    borderColor: tg.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellIcon: { width: 22, height: 22, tintColor: tg.inkWarm },
  unreadBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: tg.crimson,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { fontSize: 10, lineHeight: 12, fontWeight: '700', color: tg.onCrimson },
  gardenCard: {
    backgroundColor: tg.gardenCard,
    borderRadius: 22,
    paddingVertical: 14,
    paddingLeft: 16,
    paddingRight: 12,
    gap: 12,
  },
  gardenTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  gardenCopy: { flex: 1, gap: 4 },
  gardenTitle: { fontSize: 23, lineHeight: 28, fontWeight: '700', color: tg.inkHeading },
  weatherPrimary: { fontSize: 18, lineHeight: 24, fontWeight: '600', color: tg.inkBody },
  weatherMetaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  weatherSecondary: { fontSize: 13, lineHeight: 18, color: tg.mutedWarm, flexShrink: 1 },
  gardenReminder: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(144, 100, 47, 0.16)',
    paddingTop: 10,
    paddingRight: 4,
    gap: 8,
  },
  gardenReminderBar: {
    width: 3,
    alignSelf: 'stretch',
    borderRadius: 2,
    backgroundColor: tg.reminderBar,
  },
  reminderLabel: { fontWeight: '700', color: tg.reminderTitle },
  reminderBody: { flex: 1, fontSize: 13, lineHeight: 19, color: tg.reminderText },
  typingCursor: { color: tg.reminderBar, fontWeight: '700' },
  retryChip: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: tg.card,
    borderWidth: 1,
    borderColor: tg.cardBorder,
  },
  retryChipText: { fontSize: 12, fontWeight: '600', color: tg.crimson },
  gardenPhotoWrap: {
    width: 90,
    height: 90,
    borderRadius: 18,
    transform: [{ rotate: '2deg' }],
    shadowColor: tg.warmShadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 6,
    elevation: 3,
    overflow: 'hidden',
  },
  gardenPhoto: { width: '100%', height: '100%' },
  scanBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    backgroundColor: tg.actionBg,
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 10,
    shadowColor: tg.actionShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.9,
    shadowRadius: 8,
    elevation: 3,
  },
  scanBannerPressed: { backgroundColor: tg.actionPressed, elevation: 1, shadowOpacity: 0.35 },
  scanIcon: { width: 22, height: 22, tintColor: tg.actionOnPrimary },
  scanTitle: { fontSize: 17, lineHeight: 22, fontWeight: '700', color: tg.actionOnPrimary },
  section: { gap: 10 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: tg.inkBody },
  seeAllButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
  seeAllText: { fontSize: 14, lineHeight: 18, fontWeight: '600', color: tg.crimsonLink },
  recentList: { gap: 10 },
  recentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: tg.cardWhite,
    borderRadius: 18,
    padding: 10,
    gap: 14,
    shadowColor: tg.warmShadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 2,
  },
  recentThumb: { width: 84, height: 80, borderRadius: 12, backgroundColor: tg.gardenCard },
  recentThumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  recentThumbIcon: { width: 26, height: 26, tintColor: tg.mutedSoft },
  recentInfo: { flex: 1, gap: 3 },
  recentMeta: { fontSize: 13, lineHeight: 18, fontWeight: '500', color: tg.mutedSoft },
  recentTitle: { fontSize: 20, lineHeight: 25, fontWeight: '700', color: tg.inkBody },
  recentLink: { fontSize: 14, lineHeight: 18, fontWeight: '600', color: tg.crimsonLink },
  recentChevron: { fontSize: 26, lineHeight: 28, color: tg.inkBody, paddingRight: 6 },
  guestCard: {
    backgroundColor: tg.card,
    borderColor: tg.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
    gap: 10,
  },
  guestTitle: { fontSize: 19, lineHeight: 24, fontWeight: '700', color: tg.inkWarm },
  guestBody: { fontSize: 15, lineHeight: 22, color: tg.mutedWarm },
  guestCta: {
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: tg.actionBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  guestCtaLabel: { fontSize: 16, fontWeight: '600', color: tg.actionOnPrimary },
  tileRow: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    minHeight: 121,
    borderRadius: 20,
    padding: 15,
    justifyContent: 'space-between',
  },
  catalogTile: { backgroundColor: tg.catalogTile },
  guideTile: { backgroundColor: tg.guideTile },
  tileIcon: { width: 30, height: 30, tintColor: tg.muted },
  tileCopy: { gap: 2 },
  tileTitle: { fontSize: 17, lineHeight: 22, fontWeight: '600', color: tg.ink },
  tileSubtitle: { fontSize: 13, lineHeight: 18, color: tg.muted },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.84 },
});
