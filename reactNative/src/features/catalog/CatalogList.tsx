import { router } from 'expo-router';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ui/ActionButton';
import { AppHeader } from '@/components/ui/AppHeader';
import { StatePanel } from '@/components/ui/StatePanel';
import { TextField } from '@/components/ui/TextField';
import { theme } from '@/theme/tokens';

import { isPagedCatalog, matchCatalogName, type CatalogCategory, type CatalogItem } from './catalogApi';
import type { CatalogPair } from './catalogDetailApi';
import { CatalogPhoto } from './CatalogPhoto';
import { diseaseReferencePhoto, plantReferencePhoto, LEAF_PHOTO_NOTE } from './catalogPhotos';
import { useDiseasePhotoPairs } from './useDiseasePhotoPairs';
import { CatalogFilters } from './CatalogFilters';
import { useCatalogList } from './useCatalogList';

const titles = { plants: 'Cây trồng', diseases: 'Bệnh và tình trạng', medicines: 'Thuốc tham khảo', documents: 'Tài liệu' };
const icons = {
  plants: require('../../../assets/shell/sprout.png'), diseases: require('../../../assets/shell/bug.png'),
  medicines: require('../../../assets/shell/pill.png'), documents: require('../../../assets/shell/file-text.png'),
};

function CatalogItemRow({ item, category, pairs }: { item: CatalogItem; category: CatalogCategory; pairs: readonly CatalogPair[] }) {
  const reference = category === 'plants' ? plantReferencePhoto(item.photoName ?? '', item.title) : diseaseReferencePhoto(item.id, pairs);
  return <Pressable accessibilityRole="button" accessibilityLabel={[item.title, item.subtitle].filter(Boolean).join('. ')}
    onPress={() => router.push({ pathname: `/catalog/${category}/[id]`, params: { id: item.id } })}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    <View style={styles.thumbnail}>
      {category === 'plants' || category === 'diseases'
        ? <CatalogPhoto key={`${item.id}:${reference?.key}`} category={category} id={item.id} title={item.title} imageUrl={item.imageUrl} reference={reference} thumbnail />
        : <Image accessible={false} source={icons[category]} style={styles.icon} />}
    </View>
    <View style={styles.copy}>
      <Text style={styles.title}>{item.title}</Text>
      {item.subtitle ? <Text style={styles.subtitle}>{item.subtitle}</Text> : null}
    </View>
    <Image accessible={false} source={require('../../../assets/shell/chevron-right.png')} style={styles.icon} />
  </Pressable>;
}

export function CatalogList({ category }: { category: CatalogCategory }) {
  const list = useCatalogList(category);
  const photoPairs = useDiseasePhotoPairs(category === 'diseases');
  const paged = isPagedCatalog(category);
  const visible = paged ? list.items : list.items.filter((item) => matchCatalogName(item, list.search));
  const hasQuery = Boolean(list.search.trim() || list.plantId || list.diseaseId);
  return <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
    <View style={styles.back}><ActionButton label="Về Tra cứu" variant="ghost" onPress={() => router.replace('/(tabs)/catalog')} /></View>
    <AppHeader title={titles[category]} />
    <FlatList data={visible} keyExtractor={(item) => item.id} contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      renderItem={({ item }) => <CatalogItemRow item={item} category={category} pairs={photoPairs.pairs} />}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListHeaderComponent={<View style={styles.controls}>
        {category === 'diseases' && <Text style={styles.referenceNote}>{LEAF_PHOTO_NOTE}</Text>}
        {photoPairs.failed && <ActionButton label="Tải lại ảnh minh họa" variant="ghost" onPress={photoPairs.retry} />}
        {category === 'medicines' && <Text style={styles.note}>Thông tin chỉ để tham khảo. Hãy đọc nhãn và hướng dẫn sử dụng của sản phẩm.</Text>}
        <TextField label="Tìm theo tên" value={list.search} onChangeText={list.changeSearch} autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
        {list.search.length > 0 && <ActionButton label="Xóa tìm kiếm" variant="ghost" onPress={() => list.changeSearch('')} />}
        {paged && <CatalogFilters plantId={list.plantId} diseaseId={list.diseaseId} onChange={list.changeFilter} />}
      </View>}
      ListEmptyComponent={!list.loading && !list.error ? <StatePanel kind="empty" title={hasQuery ? 'Không có kết quả phù hợp' : 'Chưa có nội dung'} message={hasQuery ? 'Thử từ khóa hoặc bộ lọc khác.' : 'Danh mục hiện chưa có nội dung công khai.'} /> : undefined}
      ListFooterComponent={<View style={styles.footer}>
        {list.loading && <StatePanel kind="loading" title="Đang tải nội dung" message="Vui lòng chờ…" />}
        {list.error && <StatePanel kind="error" title="Không thể tải danh sách" message={list.error} actionLabel="Thử lại" onAction={list.items.length ? list.loadMore : list.retry} />}
        {!list.loading && !list.error && list.hasMore && <ActionButton label="Tải thêm" variant="secondary" onPress={list.loadMore} />}
      </View>} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  back: { paddingHorizontal: theme.spacing.gutter, alignSelf: 'flex-start' },
  content: { flexGrow: 1, width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', padding: theme.spacing.gutter },
  controls: { gap: theme.spacing.control, paddingBottom: theme.spacing.lg },
  footer: { gap: theme.spacing.control, paddingVertical: theme.spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control, minHeight: theme.shell.rowMinHeight, paddingVertical: theme.spacing.sm },
  pressed: { opacity: 0.72 },
  thumbnail: { width: theme.shell.rowThumbnailSize, height: theme.shell.rowThumbnailSize, borderRadius: theme.radius.input, backgroundColor: theme.colors.surfaceMuted, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  photo: { width: '100%', height: '100%' },
  icon: { width: theme.shell.iconSize, height: theme.shell.iconSize },
  copy: { flex: 1, gap: theme.spacing.xs },
  title: { ...theme.typography.bodyStrong, color: theme.colors.text },
  subtitle: { ...theme.typography.caption, color: theme.colors.textMuted },
  note: { ...theme.typography.body, color: theme.colors.textMuted },
  referenceNote: { ...theme.typography.caption, color: theme.colors.textMuted },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border },
});
