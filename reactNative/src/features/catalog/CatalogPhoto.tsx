import { useState } from 'react';
import { Image, StyleSheet, Text } from 'react-native';

import { theme } from '@/theme/tokens';

import { serverCatalogPhoto, type CatalogPhotoCategory } from './catalogPhotos';
import { liveCatalogOrigin } from './useCatalogList';

export function CatalogPhoto({ category, id, title, imageUrl, thumbnail = false }: {
  category: CatalogPhotoCategory;
  id: string;
  title: string;
  imageUrl?: string | null;
  thumbnail?: boolean;
}) {
  const [failedUri, setFailedUri] = useState<string>();
  const source = serverCatalogPhoto(liveCatalogOrigin(), category, id, imageUrl);
  if (!source || source.uri === failedUri) {
    return thumbnail ? <Text accessible={false} style={styles.note}>—</Text> : (
      <Text style={styles.note}>{category === 'medicines' ? 'Chưa có ảnh bao bì.' : 'Ảnh chưa có hoặc không thể tải.'}</Text>
    );
  }
  return <Image accessibilityLabel={`Ảnh ${title}`} source={source}
    style={thumbnail ? styles.smallPhoto : styles.photo}
    resizeMode={category === 'plants' || (thumbnail && category === 'diseases') ? 'cover' : 'contain'}
    onError={() => setFailedUri(source.uri)} />;
}

const styles = StyleSheet.create({
  smallPhoto: { width: '100%', height: '100%' },
  photo: { width: '100%', height: theme.catalog.detailPhotoHeight, borderRadius: theme.radius.media, backgroundColor: theme.colors.surfaceMuted },
  note: { ...theme.typography.caption, color: theme.colors.textMuted },
});
