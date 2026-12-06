import { Fragment, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge, BadgeText } from '@/components/ui/badge';
import { Box } from '@/components/ui/box';
import { HStack } from '@/components/ui/hstack';
import { Pressable as GluestackPressable } from '@/components/ui/pressable';
import { Text as GluestackText } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';

import { ActionButton } from '@/components/ui/ActionButton';
import { FilterSheet, type FilterOption } from '@/components/ui/FilterSheet';
import { formatConfidencePercent } from '@/components/ui/ResultSummary';
import { StatePanel } from '@/components/ui/StatePanel';
import type { HistoryListItem } from '@/features/history/fetchHistoryList';
import { theme } from '@/theme/tokens';

export interface HistoryScreenProps {
  isAuthenticated?: boolean;
  items?: readonly HistoryListItem[];
  loading?: boolean;
  loadingMore?: boolean;
  error?: string;
  hasMore?: boolean;
  filterOptions?: readonly FilterOption[];
  selectedFilterValues?: readonly string[];
  onApplyFilter?: (values: string[]) => void;
  onLoadMore?: () => void;
  onRefresh?: () => void;
  onSelectPrediction?: (id: string) => void;
  onDiagnose?: () => void;
  onLogin?: () => void;
}

function formatDate(raw: string): string {
  if (!raw) return 'Đã lưu';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

/** S15 History list supporting Guest login prompt, server filters, pagination, and expired image placeholders. */
export function HistoryScreen({
  isAuthenticated = false,
  items = [],
  loading = false,
  loadingMore = false,
  error,
  hasMore = false,
  filterOptions = [],
  selectedFilterValues = [],
  onApplyFilter,
  onLoadMore,
  onRefresh,
  onSelectPrediction,
  onDiagnose,
  onLogin,
}: HistoryScreenProps = {}) {
  const [filterVisible, setFilterVisible] = useState(false);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <HStack space="md" className="items-center justify-between px-5 pt-2 pb-2">
        <VStack space="xs" className="flex-1">
          <GluestackText size="xs" bold className="text-primary">
            Sổ tay vườn nhà
          </GluestackText>
          <GluestackText accessibilityRole="header" size="xl" bold className="text-foreground">
            Lịch sử
          </GluestackText>
        </VStack>
        {isAuthenticated && onApplyFilter && (
          <GluestackPressable
            accessibilityRole="button"
            accessibilityLabel="Bộ lọc"
            onPress={() => setFilterVisible(true)}
            className={`rounded-full border px-3.5 min-h-10 justify-center items-center ${
              selectedFilterValues.length > 0
                ? 'bg-primary border-primary'
                : 'bg-card border-border active:bg-muted'
            }`}
          >
            <GluestackText
              size="sm"
              bold
              className={selectedFilterValues.length > 0 ? 'text-primary-foreground' : 'text-primary'}
            >
              {selectedFilterValues.length > 0 ? `Bộ lọc (${selectedFilterValues.length})` : 'Bộ lọc'}
            </GluestackText>
          </GluestackPressable>
        )}
      </HStack>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.content}>
          {!isAuthenticated ? (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Image
                  source={require('../../../../assets/shell/lock-keyhole.png')}
                  accessible={false}
                  style={styles.icon}
                />
                <Text accessibilityRole="header" style={styles.cardTitle}>Xem lịch sử của bạn</Text>
              </View>
              <Text style={styles.description}>Đăng nhập để xem và lưu lịch sử của bạn.</Text>
              <ActionButton
                label="Đăng nhập"
                onPress={onLogin}
                accessibilityHint={onLogin ? 'Mở màn hình đăng nhập.' : 'Chức năng đang được chuẩn bị.'}
              />
            </View>
          ) : loading && items.length === 0 ? (
            <StatePanel kind="loading" title="Đang tải lịch sử" message="Vui lòng đợi trong giây lát." />
          ) : error && items.length === 0 ? (
            <StatePanel
              kind="error"
              title="Không tải được lịch sử"
              message={error}
              actionLabel={onRefresh ? 'Thử lại' : undefined}
              onAction={onRefresh}
            />
          ) : items.length === 0 ? (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.cardTitle}>Chưa có lịch sử chẩn đoán</Text>
              <Text style={styles.description}>Các lần chẩn đoán đã lưu sẽ hiển thị tại đây.</Text>
              {onDiagnose && (
                <ActionButton label="Chẩn đoán lá cây" onPress={onDiagnose} />
              )}
            </View>
          ) : (
            <>
              {error && (
                <StatePanel
                  kind="error"
                  title="Chưa thể tải thêm"
                  message={error}
                  actionLabel={onRefresh ? 'Thử lại' : undefined}
                  onAction={onRefresh}
                />
              )}
              <VStack space="sm">
                {items.map((item) => {
                  const title = item.plantName ? `${item.diseaseName} · ${item.plantName}` : item.diseaseName;
                  const confidenceText = formatConfidencePercent(item.confidence);
                  const isLowConfidence = item.confidence <= 0.8;
                  return (
                    <GluestackPressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityLabel={title}
                      disabled={!onSelectPrediction}
                      onPress={onSelectPrediction ? () => onSelectPrediction(item.id) : undefined}
                      className={`flex-row items-center gap-3 rounded-2xl border border-border bg-card p-3 min-h-[68px] ${onSelectPrediction ? 'active:bg-muted' : ''}`}
                    >
                      <Box
                        className={`w-12 h-12 rounded-xl items-center justify-center ${
                          item.isImageExpired ? 'bg-warning-muted' : 'bg-muted'
                        }`}
                      >
                        <GluestackText
                          size="xs"
                          bold
                          className={item.isImageExpired ? 'text-warning' : 'text-primary'}
                        >
                          {item.isImageExpired ? 'Hết' : 'AI'}
                        </GluestackText>
                      </Box>
                      <VStack space="xs" className="flex-1">
                        <GluestackText isTruncated size="md" bold className="text-foreground">
                          {title}
                        </GluestackText>
                        <GluestackText size="xs" className="text-muted-foreground">
                          {formatDate(item.createdAt)}
                        </GluestackText>
                        {item.isImageExpired && (
                          <GluestackText size="xs" className="text-warning">
                            Ảnh gốc đã hết hạn
                          </GluestackText>
                        )}
                      </VStack>
                      <Badge action={isLowConfidence ? 'warning' : 'success'} variant="solid" size="md">
                        <BadgeText>{confidenceText}</BadgeText>
                      </Badge>
                    </GluestackPressable>
                  );
                })}
              </VStack>
              {hasMore && onLoadMore && (
                <ActionButton
                  label="Tải thêm"
                  variant="secondary"
                  busy={loadingMore}
                  onPress={onLoadMore}
                />
              )}
            </>
          )}
        </View>
      </ScrollView>

      {isAuthenticated && onApplyFilter && (
        <FilterSheet
          visible={filterVisible}
          title="Lọc lịch sử theo hồ sơ"
          options={filterOptions}
          selectedValues={selectedFilterValues}
          onApply={(values) => {
            setFilterVisible(false);
            onApplyFilter(values);
          }}
          onReset={() => {
            setFilterVisible(false);
            onApplyFilter([]);
          }}
          onCancel={() => setFilterVisible(false)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingRight: theme.spacing.gutter },
  headerFlex: { flex: 1 },
  filterBtn: {
    minHeight: theme.layout.touchMin,
    paddingHorizontal: theme.spacing.control,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  filterText: { ...theme.typography.label, color: theme.colors.primary },
  scrollContent: {
    flexGrow: 1,
    paddingTop: theme.spacing.control,
    paddingBottom: 112,
    paddingHorizontal: theme.spacing.gutter,
  },
  content: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', gap: theme.spacing.md },
  card: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.card,
    padding: theme.spacing.md,
    gap: theme.spacing.control,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control },
  icon: { width: theme.shell.iconSize, height: theme.shell.iconSize, flexShrink: 0 },
  cardTitle: { ...theme.typography.section, flex: 1, color: theme.colors.text },
  description: { ...theme.typography.body, color: theme.colors.textMuted },
  list: { width: '100%' },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border },
});

