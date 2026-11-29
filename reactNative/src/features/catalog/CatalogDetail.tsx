import { fetch } from 'expo/fetch';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ui/ActionButton';
import { StatePanel } from '@/components/ui/StatePanel';
import { theme } from '@/theme/tokens';

import type { CatalogCategory } from './catalogApi';
import { readableCatalogText, safeExternalLink } from './catalogContent';
import { fetchCatalogDetail, type DetailResult, type CatalogPair } from './catalogDetailApi';
import { CatalogRelations } from './CatalogRelations';
import { CatalogPhoto } from './CatalogPhoto';
import { diseaseReferencePhoto, plantReferencePhoto } from './catalogPhotos';

const titles = { plants: 'Cây trồng', diseases: 'Bệnh và tình trạng', medicines: 'Thuốc tham khảo', documents: 'Tài liệu' };

function SourceLink({ value }: { value: string }) {
  const source = safeExternalLink(value);
  const [failed, setFailed] = useState(false);
  if (!source) return <Text style={styles.note}>{value ? 'Liên kết nguồn không khả dụng.' : 'Nguồn đang cập nhật.'}</Text>;
  return <View style={styles.section}>
    <Pressable accessibilityRole="link" accessibilityLabel={`Nguồn: ${source.hostname}`} style={styles.source}
      onPress={() => { setFailed(false); void Linking.openURL(source.url).catch(() => setFailed(true)); }}>
      <Text style={styles.sourceText}>Nguồn: {source.hostname}</Text>
    </Pressable>
    {failed && <Text accessibilityRole="alert" style={styles.error}>Không thể mở liên kết. Vui lòng thử lại.</Text>}
  </View>;
}

export function CatalogDetail({ category, id }: { category: CatalogCategory; id: string }) {
  const [result, setResult] = useState<DetailResult | null>(null);
  const [reload, setReload] = useState(0);
  const [photoPairs, setPhotoPairs] = useState<CatalogPair[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    void fetchCatalogDetail({ category, id, apiOrigin: process.env.EXPO_PUBLIC_API_URL, allowHttp: __DEV__, request: fetch, signal: controller.signal }).then((response) => {
      if (!controller.signal.aborted && response.kind !== 'cancelled') setResult(response);
    });
    return () => controller.abort();
  }, [category, id, reload]);
  const backToList = () => router.replace(`/catalog/${category}`);
  const detail = result?.kind === 'loaded' ? result.detail : null;
  const reference = detail && (category === 'plants' ? plantReferencePhoto(detail.photoName ?? '', detail.title) : diseaseReferencePhoto(id, photoPairs));
  return <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" style={styles.back} onPress={() => router.canGoBack() ? router.back() : backToList()}>
        <Image accessible={false} source={require('../../../assets/login/back.png')} style={styles.backIcon} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.headerTitle}>{titles[category]}</Text>
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      {!result && <StatePanel kind="loading" title="Đang tải nội dung" message="Vui lòng chờ…" />}
      {result?.kind === 'not-found' && <StatePanel kind="empty" title="Nội dung không khả dụng" message="Nội dung không tồn tại hoặc không còn công khai." actionLabel="Về danh sách" onAction={backToList} />}
      {result?.kind === 'error' && <StatePanel kind="error" title="Không thể tải chi tiết" message="Kiểm tra kết nối và thử lại." actionLabel="Thử lại" onAction={() => { setResult(null); setReload((value) => value + 1); }} />}
      {detail && <>
        <Text accessibilityRole="header" style={styles.title}>{detail.title}</Text>
        {(category === 'plants' || category === 'diseases') && <CatalogPhoto key={`${id}:${reference?.key}`} category={category} id={id} title={detail.title} imageUrl={detail.imageUrl} reference={reference || undefined} />}
        {category === 'diseases' && detail.approved && <Text style={styles.note}>Nội dung đã được duyệt</Text>}
        {category === 'medicines' && <Text style={styles.note}>Thông tin chỉ để tham khảo. Thực hiện theo nhãn sản phẩm và hướng dẫn chuyên môn.</Text>}
        {detail.sections.map((section) => <View key={section.title} style={styles.section}>
          {category !== 'documents' && <Text accessibilityRole="header" style={styles.sectionTitle}>{section.title}</Text>}
          <Text selectable style={styles.text}>{readableCatalogText(section.content) || 'Đang cập nhật.'}</Text>
        </View>)}
        {(category === 'medicines' || category === 'documents') && <SourceLink value={detail.sourceUrl} />}
        {(category === 'plants' || category === 'diseases' || detail.pairIds.length > 0 || detail.uses.length > 0) && <CatalogRelations key={`${category}:${id}`} detail={detail} onPairsChange={setPhotoPairs} />}
        <ActionButton label="Về danh sách" variant="ghost" onPress={backToList} />
      </>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.gutter, paddingBottom: theme.spacing.sm },
  back: { minWidth: theme.layout.touchMin, minHeight: theme.layout.touchMin, alignItems: 'center', justifyContent: 'center' },
  backIcon: { width: theme.shell.iconSize, height: theme.shell.iconSize },
  headerTitle: { ...theme.typography.headerTitle, color: theme.colors.text, flex: 1 },
  content: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', paddingHorizontal: theme.spacing.gutter, paddingTop: theme.spacing.control, paddingBottom: theme.spacing.lg, gap: theme.spacing.lg },
  title: { ...theme.typography.headerTitle, color: theme.colors.text },
  section: { gap: theme.spacing.control },
  sectionTitle: { ...theme.typography.subtitle, color: theme.colors.text },
  text: { ...theme.typography.body, color: theme.colors.text },
  note: { ...theme.typography.caption, color: theme.colors.textMuted },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: theme.radius.media, backgroundColor: theme.colors.surfaceMuted },
  source: { minHeight: theme.layout.touchMin, justifyContent: 'center' },
  sourceText: { ...theme.typography.bodyStrong, color: theme.colors.primary, textDecorationLine: 'underline' },
  error: { ...theme.typography.body, color: theme.colors.error },
});
