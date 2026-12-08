import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ui/ActionButton';
import { StatePanel } from '@/components/ui/StatePanel';
import { theme } from '@/theme/tokens';

import type { CatalogCategory } from './catalogApi';
import { readableCatalogText, safeExternalLink } from './catalogContent';
import { CatalogRelations } from './CatalogRelations';
import { CatalogPhoto } from './CatalogPhoto';
import { localDiseasePhoto, plantReferencePhoto } from './catalogPhotos';
import { localCatalogDetail } from './localCatalog';
import { CatalogHeader } from './CatalogHeader';
import { CatalogBookmarkButton } from './CatalogBookmarkButton';

const titles = { plants: 'Chi tiết cây', diseases: 'Chi tiết tình trạng', medicines: 'Thuốc tham khảo', documents: 'Tài liệu' };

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
  const result = localCatalogDetail(category, id);
  const backToList = () => router.replace(`/catalog/${category}`);
  const detail = result?.kind === 'loaded' ? result.detail : null;
  const reference = detail && (category === 'plants' ? plantReferencePhoto(detail.photoName ?? '', detail.title) : localDiseasePhoto(id));
  const scientificName = category === 'plants' ? detail?.sections.find(section => section.title === 'Tên khoa học')?.content : null;
  const plantGroup = category === 'plants' ? detail?.sections.find(section => section.title === 'Nhóm cây')?.content : null;
  const sections = detail?.sections.filter(section => category !== 'plants' || !['Tên khoa học', 'Nhóm cây'].includes(section.title)) ?? [];
  const hasRelations = detail && (category === 'plants' || category === 'diseases' || detail.pairIds.length > 0 || detail.uses.length > 0);

  return <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.screen}>
    <CatalogHeader title={titles[category]} backLabel="Quay lại" onBack={() => router.canGoBack() ? router.back() : backToList()} />
    <ScrollView contentContainerStyle={styles.content}>
      {!detail && <StatePanel kind="empty" title="Nội dung không khả dụng" message="Nội dung không tồn tại hoặc không còn công khai." actionLabel="Về danh sách" onAction={backToList} />}
      {detail && <>
        {(category === 'plants' || category === 'diseases') && <CatalogPhoto key={id} category={category} id={id} title={detail.title} imageUrl={detail.imageUrl} reference={reference ?? undefined} local={detail.local} />}
        <View style={styles.identity}>
          <Text accessibilityRole="header" style={styles.title}>{detail.title}</Text>
          {scientificName ? <Text selectable style={styles.scientificName}>{scientificName}</Text> : null}
          {plantGroup ? <Text style={styles.note}>{plantGroup}</Text> : null}
        </View>
        {(category === 'plants' || category === 'diseases') && <CatalogBookmarkButton key={`saved:${category}:${id}`} category={category} id={id} />}
        {category === 'diseases' && detail.approved && <Text style={styles.note}>Nội dung đã được duyệt</Text>}
        {category === 'medicines' && <Text style={styles.note}>Thông tin chỉ để tham khảo. Thực hiện theo nhãn sản phẩm và hướng dẫn chuyên môn.</Text>}
        {sections.map((section) => <View key={section.title} style={styles.section}>
          {category !== 'documents' && <Text accessibilityRole="header" style={styles.sectionTitle}>{category === 'plants' && section.title === 'Mô tả' ? 'Thông tin cây trồng' : section.title}</Text>}
          <Text selectable style={styles.text}>{readableCatalogText(section.content) || 'Đang cập nhật.'}</Text>
        </View>)}
        {(category === 'medicines' || category === 'documents') && <SourceLink value={detail.sourceUrl} />}
        {hasRelations && <CatalogRelations key={`${category}:${id}`} detail={detail} />}
        <Text style={styles.disclaimer}>Quan sát kỹ triệu chứng trước khi đối chiếu. Thông tin chỉ mang tính tham khảo.</Text>
        <ActionButton label="Về danh sách" variant="ghost" onPress={backToList} />
      </>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', paddingHorizontal: theme.spacing.gutter, paddingTop: theme.spacing.control, paddingBottom: theme.spacing.lg, gap: theme.spacing.lg },
  title: { ...theme.typography.title, color: theme.colors.text },
  identity: { gap: theme.spacing.xs },
  scientificName: { ...theme.typography.subtitle, color: theme.colors.textMuted, fontStyle: 'italic' },
  section: { gap: theme.spacing.control, paddingTop: theme.spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.border },
  sectionTitle: { ...theme.typography.section, color: theme.colors.primaryPressed },
  text: { ...theme.typography.body, color: theme.colors.text },
  note: { ...theme.typography.caption, color: theme.colors.textMuted },
  disclaimer: { ...theme.typography.caption, color: theme.colors.textMuted, fontStyle: 'italic', textAlign: 'center' },
  source: { minHeight: theme.layout.touchMin, justifyContent: 'center' },
  sourceText: { ...theme.typography.bodyStrong, color: theme.colors.primary, textDecorationLine: 'underline' },
  error: { ...theme.typography.body, color: theme.colors.error },
});
