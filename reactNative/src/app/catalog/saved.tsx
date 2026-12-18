import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatePanel } from '@/components/ui/StatePanel';
import { CatalogHeader } from '@/features/catalog/CatalogHeader';
import { readCatalogBookmarks, type CatalogBookmark } from '@/features/catalog/catalogBookmarks';
import { localCatalogDetail } from '@/features/catalog/localCatalog';
import { ActionButton } from '@/components/ui/ActionButton';
import { theme } from '@/theme/tokens';

export default function SavedCatalogRoute() {
  const [bookmarks, setBookmarks] = useState<CatalogBookmark[] | null>(null);
  const [failed, setFailed] = useState(false);
  const requestVersion = useRef(0);

  const refresh = useCallback(() => {
    const version = ++requestVersion.current;
    setFailed(false);
    void readCatalogBookmarks().then(records => {
      if (requestVersion.current === version) setBookmarks(records);
    }).catch(() => { if (requestVersion.current === version) setFailed(true); });
  }, []);

  useFocusEffect(useCallback(() => {
    refresh();
    return () => { requestVersion.current += 1; };
  }, [refresh]));

  const items = (bookmarks ?? []).flatMap(bookmark => {
    const result = localCatalogDetail(bookmark.category, bookmark.id);
    if (result.kind === 'loaded') return [{ ...bookmark, title: result.detail.title }];
    const fallbackTitle = bookmark.title?.trim() || (bookmark.category === 'plants' ? 'Cây trồng đã lưu' : 'Tình trạng đã lưu');
    return [{ ...bookmark, title: fallbackTitle }];
  });

  return <SafeAreaView testID="catalog-saved-screen" style={styles.screen}>
    <CatalogHeader title="Đã lưu" backLabel="Về Tra cứu" onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/catalog')} />
    <FlatList data={failed ? [] : items} keyExtractor={item => `${item.category}:${item.id}`} contentContainerStyle={styles.content}
      renderItem={({ item, index }) => <ActionButton testID={`catalog-saved-item-${index}`} label={item.title} variant="secondary"
        onPress={() => router.push({ pathname: `/catalog/${item.category}/[id]`, params: { id: item.id } })} />}
      ListEmptyComponent={failed ? <StatePanel kind="error" title="Chưa thể đọc mục đã lưu" message="Vui lòng thử đọc lại dữ liệu trên thiết bị." actionLabel="Thử lại" onAction={refresh} />
        : bookmarks === null ? <StatePanel kind="loading" title="Đang tải mục đã lưu" message="Đang đọc dữ liệu trên thiết bị." />
          : <StatePanel kind="empty" title="Chưa lưu cây hoặc tình trạng nào" message="Mở chi tiết rồi chọn Lưu để xem lại." />} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', padding: theme.spacing.gutter, gap: theme.spacing.control },
});
