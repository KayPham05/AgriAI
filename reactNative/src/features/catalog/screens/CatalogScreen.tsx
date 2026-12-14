import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { theme } from '@/theme/tokens';
import { fetchCatalogList, matchCatalogName, type CatalogCategory, type CatalogItem } from '../catalogApi';
import { catalogSize, localCatalogList } from '../localCatalog';
import { plantReferencePhoto } from '../catalogPhotos';
import { liveCatalogOrigin } from '../useCatalogList';

export type { CatalogCategory } from '../catalogApi';

type BrowseCategory = 'plants' | 'diseases';

const tiles = [
  { id: 'diseases', title: 'Bệnh và tình trạng', subtitle: 'Triệu chứng và cách chăm sóc',
    icon: require('../../../../assets/shell/bug.png'), tint: theme.colors.primary },
  { id: 'documents', title: 'Tài liệu', subtitle: 'Hướng dẫn và kiến thức',
    icon: require('../../../../assets/shell/tab-catalog.png'), tint: theme.colors.primary },
] as const;
const searchCategories = [
  { id: 'plants', title: 'Cây trồng' },
  { id: 'diseases', title: 'Bệnh và tình trạng' },
] as const;
const availableCropIds = new Set(localCatalogList('plants').items.map(item => item.id));
const featured = [
  { id: 'tomato', label: 'Cà chua' },
  { id: 'durian', label: 'Sầu riêng' },
  { id: 'rice', label: 'Lúa' },
].filter(crop => availableCropIds.has(crop.id));
const tomatoPhoto = plantReferencePhoto('tomato')?.source;
const chevron = require('../../../../assets/shell/chevron-right.png');

type CatalogScreenProps = {
  onSelectCategory: (category: CatalogCategory) => void;
  onOpenItem: (category: BrowseCategory, id: string) => void;
  onOpenSaved?: () => void;
  savedCount?: number | null;
};

export function CatalogScreen({ onSelectCategory, onOpenItem, onOpenSaved, savedCount }: CatalogScreenProps) {
  const { width, fontScale } = useWindowDimensions();
  const stack = width < 320 || fontScale >= 1.45;
  const origin = liveCatalogOrigin();
  const isLive = origin !== null;
  const [liveData, setLiveData] = useState<{ plants: CatalogItem[]; diseases: CatalogItem[]; hasMedicines: boolean } | null>(null);
  const [search, setSearch] = useState('');
  const query = useDeferredValue(search.trim());

  useEffect(() => {
    if (!origin) return;
    const controller = new AbortController();
    const allowHttp = typeof __DEV__ !== 'undefined' && __DEV__;
    void Promise.all([
      fetchCatalogList({ category: 'plants', apiOrigin: origin, allowHttp, request: fetch, signal: controller.signal }),
      fetchCatalogList({ category: 'diseases', apiOrigin: origin, allowHttp, request: fetch, signal: controller.signal }),
      fetchCatalogList({ category: 'medicines', apiOrigin: origin, allowHttp, request: fetch, pageNumber: 1, signal: controller.signal }),
    ]).then(([plantsRes, diseasesRes, medicinesRes]) => {
      if (controller.signal.aborted) return;
      setLiveData({
        plants: plantsRes.kind === 'loaded' ? plantsRes.items : [],
        diseases: diseasesRes.kind === 'loaded' ? diseasesRes.items : [],
        hasMedicines: medicinesRes.kind === 'loaded' && medicinesRes.items.length > 0,
      });
    });
    return () => controller.abort();
  }, [origin]);

  const groups = useMemo(() => {
    if (!query) return [];
    if (isLive && liveData) {
      return [
        { id: 'plants' as const, title: 'Cây trồng', items: liveData.plants.filter(item => matchCatalogName(item, query)) },
        { id: 'diseases' as const, title: 'Bệnh và tình trạng', items: liveData.diseases.filter(item => matchCatalogName(item, query)) },
      ].filter(group => group.items.length);
    }
    return searchCategories.map(({ id, title }) => ({
      id, title, items: localCatalogList(id, { search: query }).items,
    })).filter(group => group.items.length);
  }, [query, isLive, liveData]);

  const featuredCrops = isLive && liveData
    ? liveData.plants.slice(0, 3).map(item => ({ id: item.id, label: item.title }))
    : featured;
  const plantCount = isLive && liveData ? liveData.plants.length : catalogSize('plants');
  const medicineCount = isLive && liveData ? (liveData.hasMedicines ? 1 : 0) : catalogSize('medicines');
  const medicineSubtitle = medicineCount === 0 ? 'Đang bổ sung dữ liệu hoạt chất' : 'Thông tin tham khảo và nguồn';
  const otherCrops = Math.max(0, plantCount - featuredCrops.length);

  return (
    <SafeAreaView testID="catalog-screen" edges={['top', 'left', 'right']} style={styles.screen}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.scrollContent}>
        <View style={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>Tra cứu</Text>
          <Text style={styles.intro}>Hiểu cây trồng. Chăm sóc đúng cách.</Text>

          <View style={[styles.toolbar, stack && styles.stack]}>
            <View style={[styles.search, stack && styles.stackedSearch]}>
              <View accessible={false} style={styles.searchGlyph}>
                <View style={styles.searchLens} />
                <View style={styles.searchHandle} />
              </View>
              <TextInput testID="catalog-search-input" accessibilityLabel="Tìm cây trồng, sâu bệnh" placeholder="Tìm cây trồng, sâu bệnh…"
                placeholderTextColor={theme.colors.textMuted} value={search} onChangeText={setSearch}
                autoCapitalize="none" autoCorrect={false} returnKeyType="search" style={styles.searchInput} />
              {search.length > 0 && (
                <Pressable testID="catalog-search-clear-button" accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm" onPress={() => setSearch('')}
                  style={styles.clearButton}>
                  <Text accessible={false} style={styles.clearGlyph}>×</Text>
                </Pressable>
              )}
            </View>
            {onOpenSaved && (
              <Pressable testID="catalog-saved-button" accessibilityRole="button" accessibilityLabel={savedCount == null ? 'Đã lưu' : `Đã lưu ${savedCount} mục`}
                onPress={onOpenSaved} style={({ pressed }) => [styles.saved, pressed && styles.pressed]}>
                <View accessible={false} style={styles.bookmark} />
                <Text style={styles.savedText}>Đã lưu</Text>
                {savedCount != null && <Text style={styles.savedCount}>{savedCount}</Text>}
              </Pressable>
            )}
          </View>

          {query ? (
            <View style={styles.list}>
              {groups.map(group => (
                <View key={group.id} style={styles.searchGroup}>
                  <Text accessibilityRole="header" style={styles.categoryTitle}>{group.title}</Text>
                  {group.items.map(item => (
                    <Pressable key={item.id} accessibilityRole="button"
                      accessibilityLabel={[item.title, item.subtitle].filter(Boolean).join('. ')}
                      onPress={() => onOpenItem(group.id, item.id)}
                      style={({ pressed }) => [styles.searchResult, pressed && styles.pressed]}>
                      <View style={styles.copy}>
                        <Text style={styles.categoryTitle}>{item.title}</Text>
                        {!!item.subtitle && <Text style={styles.subtitle}>{item.subtitle}</Text>}
                      </View>
                      <Image accessible={false} source={chevron} style={styles.chevron} />
                    </Pressable>
                  ))}
                </View>
              ))}
              {!groups.length && (
                <Text accessibilityLiveRegion="polite" style={[styles.subtitle, styles.empty]}>Không có kết quả phù hợp</Text>
              )}
            </View>
          ) : (
            <View style={styles.list}>
              <View style={[styles.card, styles.plantCard]}>
                <Pressable testID="catalog-plants-card" accessibilityRole="button" accessibilityLabel={`Cây trồng. ${plantCount} loại cây quen thuộc`}
                  onPress={() => onSelectCategory('plants')} style={({ pressed }) => [styles.plantLink, pressed && styles.pressed]}>
                  <Image accessible={false} source={tomatoPhoto} resizeMode="cover" style={styles.plantPhoto} />
                  <View style={styles.copy}>
                    <Text style={styles.featureTitle}>Cây trồng</Text>
                    <Text style={styles.subtitle}>{plantCount} loại cây quen thuộc</Text>
                  </View>
                  <Image accessible={false} source={chevron} style={styles.chevron} />
                </Pressable>
                <View style={styles.chips}>
                  {featuredCrops.map((crop, index) => (
                    <Pressable key={crop.id} accessibilityRole="button" accessibilityLabel={crop.label}
                      onPress={() => onOpenItem('plants', crop.id)}
                      style={({ pressed }) => [styles.chipTarget, pressed && styles.pressed]}>
                      <Text style={[styles.chip, index === 0 && styles.primaryChip]}>{crop.label}</Text>
                    </Pressable>
                  ))}
                  {otherCrops > 0 && (
                    <Pressable accessibilityRole="button" onPress={() => onSelectCategory('plants')}
                      style={({ pressed }) => [styles.chipTarget, pressed && styles.pressed]}>
                      <Text style={styles.chip}>+{otherCrops} cây khác</Text>
                    </Pressable>
                  )}
                </View>
              </View>

              <View style={[styles.tiles, stack && styles.stack]}>
                {tiles.map(tile => (
                  <Pressable key={tile.id} testID={`catalog-${tile.id}-tile`} accessibilityRole="button" accessibilityLabel={`${tile.title}. ${tile.subtitle}`}
                    onPress={() => onSelectCategory(tile.id)}
                    style={({ pressed }) => [styles.card, styles.tile, stack && styles.stackedTile, pressed && styles.pressed]}>
                    <View style={styles.tileHeader}>
                      <View style={styles.iconTile}>
                        <Image accessible={false} source={tile.icon} style={[styles.icon, { tintColor: tile.tint }]} />
                      </View>
                      <Text accessible={false} allowFontScaling={false} style={styles.tileArrow}>↗</Text>
                    </View>
                    <View style={styles.copy}>
                      <Text style={styles.categoryTitle}>{tile.title}</Text>
                      <Text style={styles.subtitle}>{tile.subtitle}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>

              <Pressable testID="catalog-medicines-card" accessibilityRole="button" accessibilityLabel={`Thuốc tham khảo. ${medicineSubtitle}`}
                onPress={() => onSelectCategory('medicines')}
                style={({ pressed }) => [styles.card, styles.medicine, pressed && styles.pressed]}>
                <View style={[styles.iconTile, styles.medicineIcon]}>
                  <Image accessible={false} source={require('../../../../assets/shell/pill.png')} style={[styles.icon, { tintColor: theme.colors.primary }]} />
                </View>
                <View style={styles.copy}>
                  <View style={styles.medicineTitle}>
                    <Text style={styles.categoryTitle}>Thuốc tham khảo</Text>
                    {medicineCount === 0 && <Text style={styles.availability}>Sắp có</Text>}
                  </View>
                  <Text style={styles.subtitle}>{medicineSubtitle}</Text>
                </View>
                <Image accessible={false} source={chevron} style={styles.chevron} />
              </Pressable>

              <View style={styles.footer}>
                <Text accessible={false} allowFontScaling={false} style={styles.infoIcon}>ⓘ</Text>
                <Text style={styles.disclaimer}>Thông tin chỉ mang tính tham khảo.</Text>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  scrollContent: { flexGrow: 1, padding: theme.spacing.control, paddingBottom: theme.spacing.xl },
  content: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', gap: theme.spacing.sm },
  title: { ...theme.typography.headerTitle, color: theme.colors.text },
  intro: { ...theme.typography.caption, color: theme.colors.textMuted, marginBottom: theme.spacing.sm },
  clearGlyph: { ...theme.typography.subtitle, color: theme.colors.text },
  toolbar: { flexDirection: 'row', alignItems: 'stretch', gap: theme.spacing.sm, marginBottom: theme.spacing.sm },
  stack: { flexDirection: 'column' },
  search: { flex: 1, minWidth: 0, minHeight: theme.layout.touchMin, borderRadius: theme.radius.pill, borderWidth: 1,
    borderColor: theme.colors.border, backgroundColor: theme.colors.surface, flexDirection: 'row', alignItems: 'center',
    gap: theme.spacing.sm, paddingLeft: theme.spacing.control, paddingRight: theme.spacing.sm },
  stackedSearch: { flex: 0 },
  searchGlyph: { width: theme.spacing.md, height: theme.spacing.md },
  searchLens: { width: theme.spacing.control, height: theme.spacing.control, borderWidth: 1.5, borderRadius: theme.radius.pill, borderColor: theme.colors.textMuted },
  searchHandle: { position: 'absolute', width: theme.spacing.xs, borderTopWidth: 1.5, borderColor: theme.colors.textMuted,
    right: 0, bottom: theme.spacing.xs, transform: [{ rotate: '45deg' }] },
  searchInput: { flex: 1, minWidth: 0, minHeight: theme.layout.touchMin, ...theme.typography.caption, color: theme.colors.text, paddingVertical: theme.spacing.sm },
  clearButton: { width: theme.layout.touchMin, minHeight: theme.layout.touchMin, alignItems: 'center', justifyContent: 'center' },
  saved: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, minHeight: theme.layout.touchMin,
    paddingHorizontal: theme.spacing.control, backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: theme.radius.pill },
  bookmark: { width: theme.spacing.sm, height: theme.spacing.control, backgroundColor: theme.colors.primary,
    borderBottomWidth: theme.spacing.xs, borderBottomColor: theme.colors.surface, borderLeftWidth: theme.spacing.xs, borderLeftColor: theme.colors.primary },
  savedText: { ...theme.typography.caption, fontWeight: '700', color: theme.colors.text },
  savedCount: { ...theme.typography.caption, fontWeight: '700', color: theme.colors.primary },
  list: { gap: theme.spacing.control },
  card: { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: theme.radius.media },
  plantCard: { padding: theme.spacing.control, paddingBottom: theme.spacing.xs },
  plantLink: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control, minHeight: theme.layout.touchMin },
  plantPhoto: { width: theme.catalog.relationPhotoSize, height: theme.catalog.relationPhotoSize, borderRadius: theme.radius.input, backgroundColor: theme.colors.surfaceMuted },
  copy: { flex: 1, minWidth: 0, gap: theme.spacing.xs },
  featureTitle: { ...theme.typography.section, color: theme.colors.text },
  categoryTitle: { ...theme.typography.label, fontWeight: '700', color: theme.colors.text },
  subtitle: { ...theme.typography.caption, color: theme.colors.textMuted },
  chevron: { width: theme.spacing.md, height: theme.spacing.md, flexShrink: 0, tintColor: theme.colors.textMuted },
  tileArrow: { ...theme.typography.label, color: theme.colors.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border, marginTop: theme.spacing.sm },
  chipTarget: { minHeight: theme.layout.touchMin, minWidth: theme.layout.touchMin, justifyContent: 'center', alignItems: 'center' },
  chip: { ...theme.typography.caption, paddingHorizontal: theme.spacing.sm, paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.pill, overflow: 'hidden', backgroundColor: theme.colors.surfaceMuted, color: theme.colors.onSecondary },
  primaryChip: { backgroundColor: theme.colors.secondary, color: theme.colors.primary },
  tiles: { flexDirection: 'row', gap: theme.spacing.control },
  tile: { flex: 1, gap: theme.spacing.control, padding: theme.spacing.md },
  stackedTile: { flex: 0 },
  tileHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconTile: { width: theme.spacing.xxl, height: theme.spacing.xxl, alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.input },
  icon: { width: theme.shell.iconSize, height: theme.shell.iconSize },
  medicine: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control, padding: theme.spacing.md, backgroundColor: theme.colors.surface },
  medicineIcon: { backgroundColor: theme.colors.secondary, borderWidth: 1, borderColor: theme.colors.border },
  medicineTitle: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.xs },
  availability: { ...theme.typography.caption, paddingHorizontal: theme.spacing.sm, borderRadius: theme.radius.pill,
    overflow: 'hidden', backgroundColor: theme.colors.secondary, color: theme.colors.primary },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: theme.spacing.sm, paddingTop: theme.spacing.sm },
  disclaimer: { ...theme.typography.caption, color: theme.colors.textMuted, fontStyle: 'italic', flexShrink: 1 },
  infoIcon: { ...theme.typography.caption, color: theme.colors.primary },
  pressed: { opacity: theme.catalog.pressedOpacity },
  searchGroup: { gap: theme.spacing.xs },
  searchResult: { minHeight: theme.layout.touchMin, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm,
    padding: theme.spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border },
  empty: { paddingVertical: theme.spacing.lg },
});
