import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ui/ActionButton';
import { StatePanel } from '@/components/ui/StatePanel';
import { TextField } from '@/components/ui/TextField';
import { theme } from '@/theme/tokens';

import type { CatalogCategory, CatalogItem } from './catalogApi';
import { CatalogPhoto } from './CatalogPhoto';
import { localDiseasePhoto, plantReferencePhoto, LEAF_PHOTO_NOTE } from './catalogPhotos';
import { CatalogFilters } from './CatalogFilters';
import { useCatalogList } from './useCatalogList';
import { CatalogHeader } from './CatalogHeader';
import { CatalogPager } from './CatalogPager';

const photoListPageSize = 5;
const medicineLookupUrl = 'https://sansangxuatkhau.ppd.gov.vn/hoi-dap/lam-the-nao-toi-co-the-tim-duoc-danh-muc-thuoc-bao-ve-thuc-vat-duoc-phep-su-dung-tai-viet-nam.html';

const titles = { plants: 'Cây trồng', diseases: 'Bệnh và tình trạng', medicines: 'Thuốc tham khảo', documents: 'Tài liệu' };
const searchLabels = { plants: 'Tìm cây trồng', diseases: 'Tìm bệnh và tình trạng', medicines: 'Tìm thuốc tham khảo', documents: 'Tìm tài liệu' };
const countLabels = { plants: 'cây trồng', diseases: 'tình trạng', medicines: 'thuốc tham khảo', documents: 'tài liệu' };
const icons = {
  plants: require('../../../assets/shell/sprout.png'), diseases: require('../../../assets/shell/bug.png'),
  medicines: require('../../../assets/shell/pill.png'), documents: require('../../../assets/shell/file-text.png'),
};

function CatalogItemRow({ item, category, index }: { item: CatalogItem; category: CatalogCategory; index: number }) {
  const reference = category === 'plants' ? plantReferencePhoto(item.photoName ?? '', item.title) : localDiseasePhoto(item.id);
  return <Pressable testID={`catalog-item-${index}`} accessibilityRole="button" accessibilityLabel={[item.title, item.subtitle].filter(Boolean).join('. ')}
    onPress={() => router.push({ pathname: `/catalog/${category}/[id]`, params: { id: item.id } })}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    <View style={styles.thumbnail}>
      {category === 'plants' || category === 'diseases'
        ? <CatalogPhoto key={`${item.id}:${reference?.key}`} category={category} id={item.id} title={item.title} imageUrl={item.imageUrl} reference={reference} local={item.local} thumbnail />
        : <Image accessible={false} source={icons[category]} style={styles.icon} />}
    </View>
    <View style={styles.copy}>
      <Text style={styles.title}>{item.title}</Text>
      {item.subtitle ? <Text style={[styles.subtitle, category === 'plants' && styles.scientificName]}>{item.subtitle}</Text> : null}
    </View>
    <Image accessible={false} source={require('../../../assets/shell/chevron-right.png')} style={styles.icon} />
  </Pressable>;
}

export function CatalogList({ category }: { category: CatalogCategory }) {
  const list = useCatalogList(category);
  const [sourceFailed, setSourceFailed] = useState(false);
  const listRef = useRef<FlatList<CatalogItem>>(null);
  const hasNumberedPages = category === 'plants' || category === 'diseases';
  const totalPages = Math.ceil(list.items.length / photoListPageSize);
  const page = Math.min(list.selectedPage, Math.max(1, totalPages));
  const offset = (page - 1) * photoListPageSize;
  const visible = hasNumberedPages ? list.items.slice(offset, offset + photoListPageSize) : list.items;
  const selection = { plant: list.plantId, disease: list.diseaseId, group: list.plantGroup, condition: list.conditionType };
  const hasQuery = Boolean(list.appliedSearch.trim() || Object.values(selection).some(Boolean));
  return <SafeAreaView testID="catalog-list-screen" style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
    <CatalogHeader title={titles[category]} backLabel="Về Tra cứu" onBack={() => router.replace('/(tabs)/catalog')} />
    <FlatList ref={listRef} data={visible} keyExtractor={(item) => item.id} contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      renderItem={({ item, index }) => <CatalogItemRow item={item} category={category} index={index} />}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListHeaderComponent={<View style={styles.controls}>
        <TextField label={searchLabels[category]} placeholder="Nhập tên, số hoặc đặc điểm…" value={list.search} onChangeText={list.changeSearch} autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
        {list.search.length > 0 && <ActionButton label="Xóa tìm kiếm" variant="ghost" onPress={() => list.changeSearch('')} />}
        <CatalogFilters category={category} selection={selection} onChange={list.changeFilter} onClear={list.clearFilters} />
        {category === 'medicines' && <>
          <Text style={styles.note}>Thông tin chỉ để tham khảo. Hãy đọc nhãn và hướng dẫn sử dụng của sản phẩm.</Text>
          <ActionButton label="Tra cứu nguồn chính thức" variant="secondary" onPress={() => {
            setSourceFailed(false);
            void Linking.openURL(medicineLookupUrl).catch(() => setSourceFailed(true));
          }} />
          {sourceFailed && <Text accessibilityRole="alert" style={styles.note}>Chưa mở được nguồn. Vui lòng thử lại.</Text>}
          {!list.isLive && <ActionButton label="Cách đọc nhãn thuốc" variant="ghost" onPress={() => router.push('/catalog/documents/guide-read-product-label')} />}
        </>}
        {!list.loading && !list.error && (
          <Text accessibilityLiveRegion="polite" style={styles.count}>{list.items.length} {countLabels[category]}{list.hasMore ? ' đang hiển thị' : ''}</Text>
        )}
      </View>}
      ListEmptyComponent={
        list.loading ? <StatePanel kind="loading" title="Đang tải danh mục" message="Đang đồng bộ dữ liệu từ máy chủ." />
          : list.error ? <StatePanel kind="error" title="Chưa tải được danh mục" message="Không thể kết nối máy chủ. Vui lòng thử lại." actionLabel="Thử lại" onAction={list.retry} />
            : <StatePanel kind="empty" title={hasQuery ? 'Không có kết quả phù hợp' : 'Chưa có nội dung'} message={hasQuery ? 'Thử từ khóa hoặc bộ lọc khác.' : 'Nội dung tham khảo đang được bổ sung.'} />
      }
      ListFooterComponent={<View style={styles.footer}>
        {hasNumberedPages && <CatalogPager page={page} total={totalPages} onChange={next => {
          list.changePage(next);
          listRef.current?.scrollToOffset({ offset: 0, animated: false });
        }} />}
        {list.hasMore && <ActionButton label="Tải thêm" variant="secondary" onPress={list.loadMore} />}
        {category === 'diseases' && <Text style={styles.referenceNote}>{LEAF_PHOTO_NOTE}</Text>}
      </View>} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { flexGrow: 1, width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', padding: theme.spacing.gutter },
  controls: { gap: theme.spacing.control, paddingBottom: theme.spacing.lg },
  footer: { gap: theme.spacing.control, paddingVertical: theme.spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, minHeight: theme.shell.rowMinHeight, paddingVertical: theme.spacing.control },
  pressed: { opacity: theme.catalog.pressedOpacity },
  thumbnail: { width: theme.catalog.thumbnailSize, height: theme.catalog.thumbnailSize, borderRadius: theme.radius.input, backgroundColor: theme.colors.surfaceMuted, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  photo: { width: '100%', height: '100%' },
  icon: { width: theme.shell.iconSize, height: theme.shell.iconSize },
  copy: { flex: 1, gap: theme.spacing.xs },
  title: { ...theme.typography.subtitle, color: theme.colors.text },
  scientificName: { fontStyle: 'italic' },
  count: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: theme.spacing.sm },
  subtitle: { ...theme.typography.caption, color: theme.colors.textMuted },
  note: { ...theme.typography.body, color: theme.colors.textMuted },
  referenceNote: { ...theme.typography.caption, color: theme.colors.textMuted },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border },
});
