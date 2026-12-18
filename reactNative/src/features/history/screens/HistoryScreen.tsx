import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, LayoutAnimation, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetch } from 'expo/fetch';
import { fetchAuthorizedPredictionImage } from '@/features/history/predictionDetailApi';
import { sessionToken } from '@/lib/storage/sessionToken';
import { usePredictionDeletion } from '@/features/history/PredictionDeletion';
import { useHistoryFonts } from '@/features/history/useHistoryFonts';

import { ActionButton } from '@/components/ui/ActionButton';
import { FilterSheet, type FilterOption } from '@/components/ui/FilterSheet';
import { formatConfidencePercent } from '@/components/ui/ResultSummary';
import { StatePanel } from '@/components/ui/StatePanel';
import type { HistoryListItem } from '@/features/history/fetchHistoryList';
import { theme } from '@/theme/tokens';
import { HistoryUndoNotice, UNDO_DURATION_MS } from './HistoryUndoNotice';

export interface HistoryScreenProps {
  isAuthenticated?: boolean;
  items?: readonly HistoryListItem[];
  totalCount?: number;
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


function HistoryThumbnail({ item }: { item: HistoryListItem }) {
  const [uri, setUri] = useState<string>();
  const { id, imageId, imageUri, isImageExpired } = item;
  useEffect(() => {
    if (imageUri || !imageId || isImageExpired) return;
    const controller = new AbortController();
    void fetchAuthorizedPredictionImage(id, imageId, {
      readToken: sessionToken.readToken, request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL, allowHttp: __DEV__, signal: controller.signal,
    }).then(value => { if (!controller.signal.aborted && value) setUri(value); }).catch(() => {});
    return () => controller.abort();
  }, [id, imageId, imageUri, isImageExpired]);
  const source = imageUri ?? uri;
  if (source && !isImageExpired) return <Image testID={`history-thumb-${id}`} source={{ uri: source }} accessible={false} style={styles.thumbImage} />;
  return <View style={[styles.thumbImage, styles.placeholder]}><Text style={styles.placeholderText}>{isImageExpired ? 'Hết hạn' : 'Ảnh lá'}</Text></View>;
}

interface Removal {
  id: number;
  previous: string[];
  message: string;
  expires: number;
}

export function HistoryScreen({
  isAuthenticated = false, items = [], totalCount, loading = false, loadingMore = false,
  error, hasMore = false, filterOptions = [], selectedFilterValues = [], onApplyFilter,
  onLoadMore, onRefresh, onSelectPrediction, onDiagnose, onLogin,
}: HistoryScreenProps) {
  const deletion = usePredictionDeletion();
  const fontsReady = useHistoryFonts();
  const regular = fontsReady ? styles.regular : undefined;
  const bold = fontsReady ? styles.semibold : undefined;
  const [filterVisible, setFilterVisible] = useState(false);
  const [notice, setNotice] = useState<Removal | null>(null);
  const serial = useRef(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let active = true;
    let changed = false;
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      changed = true;
      setReduceMotion(value);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active && !changed) setReduceMotion(value);
    }).catch(() => {});
    return () => { active = false; listener.remove(); };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), Math.max(0, notice.expires - Date.now()));
    return () => clearTimeout(timer);
  }, [notice]);

  const profileNames = new Map(filterOptions.map(option => [option.value, option.label]));
  const sections = [
    { title: 'Đã gắn hồ sơ', items: items.filter(item => item.agriculturalProfileId) },
    { title: 'Chẩn đoán đơn', items: items.filter(item => !item.agriculturalProfileId) },
  ];
  const newest = new Date(items[0]?.createdAt ?? '');
  const oldest = new Date(items[items.length - 1]?.createdAt ?? '');
  const sameMonth = !hasMore && newest.getFullYear() === oldest.getFullYear() && newest.getMonth() === oldest.getMonth();

  function updateFilter(next: string[], restoring = false) {
    if (!reduceMotion) {
      LayoutAnimation.configureNext({
        duration: restoring ? 380 : 360,
        create: { type: restoring ? 'spring' : 'easeOut', springDamping: 0.8, property: 'scaleXY' },
        update: { type: 'easeInEaseOut' },
        delete: { type: 'easeOut', property: 'scaleXY', duration: 140 },
      });
    }
    onApplyFilter?.(next);
  }

  function remove(next: string[], message: string, pressedAt: number) {
    setNotice({ id: ++serial.current, previous: [...selectedFilterValues], message, expires: pressedAt + UNDO_DURATION_MS });
    updateFilter(next);
  }

  function applySheet(values: string[]) {
    setFilterVisible(false);
    setNotice(null);
    updateFilter(values);
  }

  return (
    <SafeAreaView testID="history-screen" edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.content}>
          <View style={styles.topRow}>
            <View style={styles.brand}>
              <Image source={require('../../../../assets/agrivision-leaf-mark.png')} accessible={false} style={styles.logo} />
              <Text style={styles.wordmark}>Tomari</Text>
            </View>
            {isAuthenticated && onApplyFilter && (
              <Pressable testID="history-filter-button" accessibilityRole="button" accessibilityLabel="Bộ lọc" onPress={() => setFilterVisible(true)} style={styles.chip}>
                <Text style={[styles.chipText, bold]}>{selectedFilterValues.length ? `Bộ lọc (${selectedFilterValues.length})` : 'Bộ lọc'}</Text>
              </Pressable>
            )}
          </View>
          <Text accessibilityRole="header" style={[styles.heading, bold]}>Lịch sử chẩn đoán</Text>
          {isAuthenticated && onApplyFilter && selectedFilterValues.length > 0 && (
            <View style={styles.chips}>
              {selectedFilterValues.map(id => {
                const name = profileNames.get(id) ?? 'Hồ sơ nông nghiệp';
                return (
                  <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Bỏ ${name}`} style={styles.chip}
                    onPress={() => remove(selectedFilterValues.filter(value => value !== id), 'Đã bỏ ' + name, Date.now())}>
                    <Text style={[styles.chipText, bold]}>{name}  ×</Text>
                  </Pressable>
                );
              })}
              {selectedFilterValues.length > 1 && (
                <Pressable accessibilityRole="button" accessibilityLabel="Xóa tất cả" onPress={() => remove([], 'Đã xóa tất cả bộ lọc', Date.now())} style={styles.clear}>
                  <Text style={[styles.chipText, bold]}>Xóa tất cả</Text>
                </Pressable>
              )}
            </View>
          )}
          {isAuthenticated && items.length > 0 && (
            <Text style={[styles.description, regular]}>{totalCount ?? items.length} lần đã lưu{sameMonth ? `  ·  Tháng ${newest.getMonth() + 1}, ${newest.getFullYear()}` : ''}</Text>
          )}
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
                testID="history-login-button"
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
                <ActionButton testID="history-diagnose-button" label="Chẩn đoán lá cây" onPress={onDiagnose} />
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

              {(() => {
                let rowIndex = 0;
                return sections.filter(section => section.items.length).map(section => (
                  <View key={section.title} style={styles.section}>
                    <Text accessibilityRole="header" style={[styles.sectionTitle, bold]}>{section.title}</Text>
                    {section.items.map(item => {
                      const itemIndex = rowIndex++;
                      const title = item.plantName ? `${item.diseaseName} · ${item.plantName}` : item.diseaseName;
                      const profile = item.agriculturalProfileId ? profileNames.get(item.agriculturalProfileId) ?? 'Hồ sơ nông nghiệp' : null;
                      return (
                        <Pressable key={item.id} testID={`history-item-${itemIndex}`} accessibilityRole="button" accessibilityLabel={title} disabled={!onSelectPrediction}
                          onPress={() => onSelectPrediction?.(item.id)} style={({pressed}) => [styles.row, pressed && styles.pressed]}>
                          <HistoryThumbnail key={item.imageId ?? item.id} item={item} />
                          <View style={styles.rowBody}>
                            <Text style={[styles.rowTitle, bold]}>{title}</Text>
                            <Text style={[styles.caption, regular]}>{formatDate(item.createdAt)}{profile ? ' · ' + profile : ''}</Text>
                            {item.isImageExpired && <Text style={styles.caption}>Ảnh gốc đã hết hạn</Text>}
                          </View>
                          <Text style={[styles.score, item.confidence <= 0.8 && styles.lowScore, bold]}>{formatConfidencePercent(item.confidence)}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ));
              })()}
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
      {isAuthenticated && deletion?.failure && <View style={styles.card}>
        <Text accessibilityRole="alert" style={styles.description}>{deletion.failure}</Text>
        <ActionButton label="Đóng thông báo" variant="ghost" onPress={deletion.dismissFailure} />
      </View>}
      {isAuthenticated && deletion?.entries.filter(entry => entry.phase === 'pending').map(entry => (
        <HistoryUndoNotice key={entry.id} message="Đã xóa kết quả" reduceMotion={reduceMotion}
          expiresAt={entry.expires} onUndo={() => deletion.undo(entry.id)} />
      ))}
      {notice && isAuthenticated && (
        <HistoryUndoNotice key={notice.id} message={notice.message} reduceMotion={reduceMotion} onUndo={() => {
          setNotice(null);
          if (Date.now() < notice.expires) updateFilter(notice.previous, true);
        }} />
      )}
      {isAuthenticated && onApplyFilter && (
        <FilterSheet visible={filterVisible} title="Lọc lịch sử theo hồ sơ" resetLabel="Xóa lọc"
          options={filterOptions} selectedValues={selectedFilterValues}
          onApply={applySheet} onReset={() => applySheet([])} onCancel={() => setFilterVisible(false)} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  scrollContent: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },
  content: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', gap: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 32, height: 32 }, wordmark: { fontSize: 25, fontWeight: '700', color: theme.colors.text },
  heading: { ...theme.typography.title, color: theme.colors.text },
  regular: { fontFamily: 'SourceSansRegular', fontWeight: 'normal' },
  semibold: { fontFamily: 'SourceSansSemiBold', fontWeight: 'normal' },
  chips: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  chip: { maxWidth: '100%', minHeight: 44, justifyContent: 'center', borderRadius: 24, paddingHorizontal: 10, backgroundColor: theme.colors.secondary },
  clear: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  chipText: { ...theme.typography.label, color: theme.colors.primary },
  section: { gap: 6, marginTop: 6 }, sectionTitle: { ...theme.typography.subtitle, color: theme.colors.text, marginBottom: 6 },
  row: { flexDirection: 'row', minHeight: 75, alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, backgroundColor: '#FFFCF8' },
  pressed: { opacity: 0.78 }, rowBody: { flex: 1, gap: 3 },
  rowTitle: { ...theme.typography.subtitle, color: theme.colors.text },
  caption: { ...theme.typography.caption, color: theme.colors.textMuted },
  thumbImage: { width: 56, height: 56, borderRadius: 10 },
  placeholder: { backgroundColor: theme.colors.surfaceMuted, justifyContent: 'center', alignItems: 'center' },
  placeholderText: { ...theme.typography.caption, color: theme.colors.textMuted },
  score: { ...theme.typography.bodyStrong, color: '#4C574A' }, lowScore: { color: theme.colors.warning },
  card: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, padding: theme.spacing.md, gap: theme.spacing.sm },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control },
  cardTitle: { ...theme.typography.subtitle, color: theme.colors.text },
  icon: { width: 24, height: 24 }, description: { ...theme.typography.body, color: theme.colors.textMuted },
});
