import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { theme } from '@/theme/tokens';

import { catalogOrigin } from './catalogApi';
import { serverCatalogPhoto, type ReferencePhoto } from './catalogPhotos';

export function CatalogPhoto({ category, id, title, imageUrl, reference, thumbnail = false }: {
  category: 'plants' | 'diseases'; id: string; title: string; imageUrl?: string | null;
  reference?: ReferencePhoto; thumbnail?: boolean;
}) {
  const [remoteFailed, setRemoteFailed] = useState(false);
  const [referenceFailed, setReferenceFailed] = useState(false);
  const remote = serverCatalogPhoto(catalogOrigin(process.env.EXPO_PUBLIC_API_URL, __DEV__), category, id, imageUrl);
  const useRemote = remote && !remoteFailed;
  const source = useRemote ? remote : !referenceFailed ? reference?.source : undefined;
  if (!source) return thumbnail
    ? <Image accessible={false} source={category === 'plants' ? require('../../../assets/shell/sprout.png') : require('../../../assets/shell/bug.png')} style={styles.icon} />
    : <Text style={styles.note}>Ảnh chưa có hoặc không thể tải.</Text>;
  return <View style={thumbnail ? styles.thumbnail : styles.frame}>
    <Image accessibilityLabel={`Ảnh ${title}`} accessibilityHint={!useRemote ? reference?.note : undefined} source={source}
      style={thumbnail ? styles.smallPhoto : styles.photo} resizeMode={thumbnail ? 'cover' : 'contain'}
      onError={() => useRemote ? setRemoteFailed(true) : setReferenceFailed(true)} />
    {!thumbnail && !useRemote && reference?.note && <Text style={styles.note}>{reference.note}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  thumbnail: { width: '100%', height: '100%' },
  frame: { width: '100%', minWidth: 0, gap: theme.spacing.sm },
  smallPhoto: { width: '100%', height: '100%' },
  photo: { width: '100%', height: theme.catalog.detailPhotoHeight, borderRadius: theme.radius.media, backgroundColor: theme.colors.surfaceMuted },
  icon: { width: theme.shell.iconSize, height: theme.shell.iconSize },
  note: { ...theme.typography.caption, color: theme.colors.textMuted },
});
