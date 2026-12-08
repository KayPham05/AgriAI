import { Image, StyleSheet } from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { Badge, BadgeText } from '@/components/ui/badge';
import { Box } from '@/components/ui/box';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import { Pressable } from '@/components/ui/pressable';
import { formatConfidencePercent } from '@/components/ui/ResultSummary';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { ScrollView } from '@/components/ui/scroll-view';
import { StatePanel } from '@/components/ui/StatePanel';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import type { HomeWeatherState } from '@/features/home/fetchGardenWeather';
import type { RecentPredictionItem } from '@/features/home/fetchRecentPredictions';
import { theme } from '@/theme/tokens';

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

const LOW_CONFIDENCE_THRESHOLD = 0.8;

function formatDateLabel(raw: string): string {
  if (!raw) return 'Đã lưu';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${parsed.getFullYear()}`;
}

interface QuickActionCardProps {
  badge: string;
  badgeTone: 'muted' | 'secondary';
  title: string;
  subtitle: string;
  onPress?: () => void;
  accessibilityHint: string;
}

function QuickActionCard({
  badge,
  badgeTone,
  title,
  subtitle,
  onPress,
  accessibilityHint,
}: QuickActionCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !onPress }}
      accessibilityHint={accessibilityHint}
      disabled={!onPress}
      onPress={onPress}
      className={`flex-1 rounded-[18px] border border-border bg-card p-3.5 items-start gap-1.5 ${!onPress ? 'opacity-70' : 'active:bg-muted'}`}
    >
      <Badge action={badgeTone === 'secondary' ? 'success' : 'info'} variant="solid" size="sm">
        <BadgeText>{badge}</BadgeText>
      </Badge>
      <Text size="md" bold className="text-foreground">
        {title}
      </Text>
      <Text size="xs" className="text-muted-foreground">
        {subtitle}
      </Text>
    </Pressable>
  );
}

/** S10 Home screen (Modern Light v2) supporting Guest and User variants without faking unavailable metrics. */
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
  const greeting = isAuthenticated && fullName?.trim() ? `Chào ${fullName.trim()}` : 'Chào bạn';
  const unavailableHint = 'Chức năng đang được chuẩn bị.';
  const recentItems = history.status === 'loaded' ? history.items.slice(0, 3) : [];

  return (
    <SafeAreaView edges={['top']}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        <Box className="w-full max-w-[640px] self-center px-5 pt-2 pb-28">
          <VStack space="md">
          <HStack space="md" className="items-center justify-between">
            <VStack space="xs" className="flex-1">
              <Text size="xs" bold className="text-primary">
                Sổ tay vườn nhà
              </Text>
              <Heading size="xl" bold className="text-foreground">
                {greeting}
              </Heading>
            </VStack>
            <Pressable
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
              className={`w-12 h-12 rounded-full bg-card border border-border items-center justify-center ${onNotifications ? 'active:bg-muted' : ''}`}
            >
              <Image
                source={require('../../../../assets/shell/bell.png')}
                accessible={false}
                style={{ width: 22, height: 22, tintColor: theme.colors.primary }}
                resizeMode="contain"
              />
              {unreadNotificationCount > 0 && (
                <Box className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-destructive border-2 border-background items-center justify-center">
                  <Text size="2xs" bold className="text-primary-foreground">
                    {unreadNotificationCount > 9 ? '9+' : String(unreadNotificationCount)}
                  </Text>
                </Box>
              )}
            </Pressable>
          </HStack>

          <Box style={styles.heroCard}>
            <Image
              source={require('../../../../assets/welcome-rice-field.png')}
              accessible
              accessibilityRole="image"
              accessibilityLabel="Cánh đồng lúa trong vườn nhà"
              style={styles.heroImage}
              resizeMode="cover"
            />
            <Box pointerEvents="none" style={styles.heroScrim} />
            <Box style={styles.heroOverlay}>
              <Badge action="info" variant="solid" size="sm" className="bg-accent">
                <BadgeText className="text-primary-foreground">AI Chẩn đoán lá cây</BadgeText>
              </Badge>
              <Heading size="xl" className="text-primary-foreground">
                Kiểm tra sức khỏe cây trồng
              </Heading>
              <Text size="xs" className="text-secondary">
                Chụp một lá rõ nét để kiểm tra tình trạng cây.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Chụp ảnh lá"
                onPress={onDiagnose}
                style={({ pressed }) => [styles.heroCta, pressed && styles.heroCtaPressed]}
              >
                <Text size="sm" bold className="text-primary">
                  {'Chụp hoặc chọn ảnh lá →'}
                </Text>
              </Pressable>
            </Box>
          </Box>

          {weather && (
            <Card variant="outline" size="md" className="rounded-[18px]">
              {weather.status === 'loading' ? (
                <HStack space="md" className="items-center justify-between">
                  <VStack space="xs" className="flex-1">
                    <Text size="sm" bold className="text-foreground">
                      Thời tiết & Tưới nước
                    </Text>
                    <Text size="xs" className="text-muted-foreground">
                      Đang cập nhật thời tiết vườn...
                    </Text>
                  </VStack>
                  <Badge action="info" size="sm">
                    <BadgeText>Đang tải</BadgeText>
                  </Badge>
                </HStack>
              ) : weather.status === 'error' ? (
                <HStack space="md" className="items-center justify-between">
                  <VStack space="xs" className="flex-1">
                    <Text size="sm" bold className="text-foreground">
                      Nhắc nhở tưới nước
                    </Text>
                    <Text size="xs" className="text-muted-foreground">
                      Không tải được thời tiết. Hãy kiểm tra độ ẩm đất trước khi tưới.
                    </Text>
                  </VStack>
                  {onRefreshWeather && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Làm mới thời tiết"
                      onPress={onRefreshWeather}
                      className="px-3 py-1.5 rounded-full bg-secondary active:bg-muted"
                    >
                      <Text size="xs" bold className="text-primary">
                        Thử lại
                      </Text>
                    </Pressable>
                  )}
                </HStack>
              ) : (
                <VStack space="sm">
                  <HStack space="md" className="items-center justify-between">
                    <HStack space="sm" className="items-center flex-1">
                      <Box className="w-11 h-11 rounded-xl bg-muted items-center justify-center">
                        <Text accessible={false} size="lg">
                          {weather.data.weatherLabel === 'Có mưa'
                            ? '🌧️'
                            : weather.data.weatherLabel === 'Có mây'
                              ? '⛅'
                              : '☀️'}
                        </Text>
                      </Box>
                      <VStack className="flex-1">
                        <Text size="md" bold className="text-foreground">
                          {`${weather.data.temperatureC}°C · ${weather.data.weatherLabel}`}
                        </Text>
                        <Text size="xs" className="text-muted-foreground">
                          {`Độ ẩm ${weather.data.humidityPercent}%`}
                        </Text>
                      </VStack>
                    </HStack>
                    <Badge action={weather.data.wateringTone} size="md">
                      <BadgeText>{weather.data.wateringBadge}</BadgeText>
                    </Badge>
                  </HStack>
                  <Text size="xs" className="text-muted-foreground">
                    {weather.data.wateringReminder}
                  </Text>
                </VStack>
              )}
            </Card>
          )}

          <HStack space="md">
            {isAuthenticated && (
              <QuickActionCard
                badge="Quản lý"
                badgeTone="muted"
                title="Hồ sơ nông nghiệp"
                subtitle="Theo dõi vườn cây và mùa vụ"
                onPress={onProfiles}
                accessibilityHint={onProfiles ? 'Mở danh sách hồ sơ nông nghiệp.' : unavailableHint}
              />
            )}
            <QuickActionCard
              badge="4 danh mục"
              badgeTone="secondary"
              title="Tra cứu cây trồng"
              subtitle="Cây trồng, bệnh hại & thuốc"
              onPress={onCatalog}
              accessibilityHint={onCatalog ? 'Mở danh mục tra cứu công khai.' : unavailableHint}
            />
          </HStack>

          {isAuthenticated ? (
            <VStack space="md">
              <HStack className="items-center justify-between">
                <Heading size="md" className="text-foreground">Chẩn đoán gần đây</Heading>
                {onHistory && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Xem tất cả"
                    onPress={onHistory}
                    className="min-h-12 justify-center px-1"
                  >
                    <Text size="sm" bold className="text-primary">{'Xem tất cả ›'}</Text>
                  </Pressable>
                )}
              </HStack>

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
                <VStack space="sm">
                  {recentItems.map((item) => {
                    const title = item.plantName ? `${item.diseaseName} · ${item.plantName}` : item.diseaseName;
                    const dateLabel = formatDateLabel(item.createdAt);
                    const confidenceLabel = formatConfidencePercent(item.confidence);
                    const isLowConfidence = item.confidence <= LOW_CONFIDENCE_THRESHOLD;
                    return (
                      <Pressable
                        key={item.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${title}, ${dateLabel}, ${confidenceLabel}`}
                        accessibilityState={{ disabled: !onSelectPrediction }}
                        accessibilityHint={onSelectPrediction ? 'Mở chi tiết kết quả chẩn đoán.' : unavailableHint}
                        disabled={!onSelectPrediction}
                        onPress={onSelectPrediction ? () => onSelectPrediction(item.id) : undefined}
                        className={`flex-row items-center gap-3 rounded-2xl border border-border bg-card p-3 min-h-[68px] ${onSelectPrediction ? 'active:bg-muted' : ''}`}
                      >
                        <Box className="w-12 h-12 rounded-xl bg-muted items-center justify-center">
                          <Image
                            source={require('../../../../assets/shell/sprout.png')}
                            accessible={false}
                            style={styles.thumbIcon}
                            resizeMode="contain"
                          />
                        </Box>
                        <VStack space="xs" className="flex-1">
                          <Text isTruncated size="md" bold className="text-foreground">
                            {title}
                          </Text>
                          <Text size="xs" className="text-muted-foreground">
                            {dateLabel}
                          </Text>
                        </VStack>
                        <Badge action={isLowConfidence ? 'warning' : 'success'} variant="solid" size="md">
                          <BadgeText>{confidenceLabel}</BadgeText>
                        </Badge>
                      </Pressable>
                    );
                  })}
                </VStack>
              )}
            </VStack>
          ) : (
            <Card variant="outline" size="md" className="rounded-2xl">
              <VStack space="md">
                <Heading size="md" className="text-foreground">
                  Lưu kết quả của bạn
                </Heading>
                <Text size="md" className="text-muted-foreground">
                  Đăng nhập để xem và lưu các lần chẩn đoán.
                </Text>
                <ActionButton
                  label="Đăng nhập"
                  onPress={onLogin}
                  accessibilityHint={onLogin ? 'Mở màn hình đăng nhập.' : unavailableHint}
                />
              </VStack>
            </Card>
          )}
          </VStack>
        </Box>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingBottom: theme.spacing.xl, paddingTop: theme.spacing.xs },
  container: {
    width: '100%',
    maxWidth: theme.layout.contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: theme.spacing.gutter,
    gap: theme.spacing.md,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingTop: theme.spacing.xs,
  },
  greetingBlock: { flex: 1, gap: 2 },
  caption: { ...theme.typography.label, color: theme.colors.primary },
  greeting: { ...theme.typography.title, color: theme.colors.text },
  bellButton: {
    width: theme.layout.touchMin,
    height: theme.layout.touchMin,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellPressed: { backgroundColor: theme.colors.surfaceMuted },
  bellGlyph: { fontSize: theme.typography.subtitle.fontSize, color: theme.colors.primary },
  heroCard: {
    width: '100%',
    minHeight: 196,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: theme.colors.primaryPressed,
    justifyContent: 'flex-end',
  },
  heroImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  heroScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 77, 44, 0.72)',
  },
  heroOverlay: {
    padding: theme.spacing.md,
    gap: theme.spacing.xs,
    alignItems: 'flex-start',
  },
  heroPill: {
    backgroundColor: theme.colors.accent,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 4,
    borderRadius: theme.radius.pill,
  },
  heroPillText: {
    ...theme.typography.caption,
    fontWeight: '700',
    color: theme.colors.onPrimary,
  },
  heroTitle: {
    ...theme.typography.section,
    color: theme.colors.onPrimary,
  },
  heroDescription: {
    ...theme.typography.caption,
    color: theme.colors.secondary,
  },
  heroCta: {
    marginTop: theme.spacing.xs,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 11,
    borderRadius: 14,
    minHeight: theme.layout.touchMin,
    justifyContent: 'center',
  },
  heroCtaPressed: {
    backgroundColor: theme.colors.secondary,
  },
  heroCtaText: {
    ...theme.typography.label,
    fontWeight: '700',
    color: theme.colors.primaryPressed,
  },
  bentoRow: {
    flexDirection: 'row',
    gap: theme.spacing.control,
  },
  bentoCard: {
    flex: 1,
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 6,
    alignItems: 'flex-start',
  },
  bentoCardPressed: { backgroundColor: theme.colors.surfaceMuted },
  bentoCardDisabled: { opacity: 0.72 },
  bentoBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.pill,
  },
  bentoBadgeMuted: { backgroundColor: theme.colors.surfaceMuted },
  bentoBadgeSecondary: { backgroundColor: theme.colors.secondary },
  bentoBadgeText: { ...theme.typography.caption, fontWeight: '600' },
  bentoBadgeTextMuted: { color: theme.colors.primary },
  bentoBadgeTextSecondary: { color: theme.colors.onSecondary },
  bentoTitle: { ...theme.typography.bodyStrong, color: theme.colors.text },
  bentoSubtitle: { ...theme.typography.caption, color: theme.colors.textMuted },
  recentSection: { gap: theme.spacing.control },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { ...theme.typography.subtitle, color: theme.colors.text },
  seeAllButton: {
    minHeight: theme.layout.touchMin,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xs,
  },
  seeAllText: { ...theme.typography.label, color: theme.colors.primary },
  recentList: { gap: 10 },
  recentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.control,
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    minHeight: 68,
  },
  recentCardPressed: { backgroundColor: theme.colors.surfaceMuted },
  thumbWrap: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbIcon: { width: 24, height: 24 },
  recentInfo: { flex: 1, gap: 2 },
  recentTitle: { ...theme.typography.bodyStrong, color: theme.colors.text },
  recentDate: { ...theme.typography.caption, color: theme.colors.textMuted },
  confidencePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.pill,
  },
  confidencePillOk: { backgroundColor: theme.colors.secondary },
  confidencePillWarn: { backgroundColor: '#FAF1E2' },
  confidencePillText: { ...theme.typography.caption, fontWeight: '700' },
  confidenceTextOk: { color: theme.colors.primary },
  confidenceTextWarn: { color: theme.colors.warning },
  guestCard: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.card,
    padding: theme.spacing.md,
    gap: theme.spacing.control,
  },
  cardTitle: { ...theme.typography.subtitle, color: theme.colors.text },
  description: { ...theme.typography.body, color: theme.colors.textMuted },
});
