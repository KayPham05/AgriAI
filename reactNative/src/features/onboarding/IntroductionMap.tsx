import { useState } from 'react';
import { Animated, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { safeExternalLink } from '@/features/catalog/catalogContent';
import { cropPhotos } from '@/features/catalog/catalogPhotoAssets';
import { localCatalogList } from '@/features/catalog/localCatalog';
import { theme } from '@/theme/tokens';
import mapData from './introductionRegions.json';

const plants = localCatalogList('plants').items;

export const introductionRegions = mapData.regions;

export function getCropTitle(plantId: string) {
  return plants.find((plant) => plant.id === plantId)?.title;
}

export function IntroductionMapArtwork({ selected, regionIds, maxWidth, zoomStyle, pinScale, onSelect, onBrowse }: {
  selected: string | null;
  regionIds: readonly string[];
  maxWidth?: number;
  zoomStyle: Animated.WithAnimatedValue<ViewStyle>;
  pinScale: Animated.AnimatedDivision;
  onSelect: (id: string) => void;
  onBrowse: () => void;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <View testID="welcome-map" style={[styles.map, maxWidth !== undefined && { maxWidth: Math.min(maxWidth, theme.introduction.mapMaxWidth) }]}>
      <Animated.View testID="welcome-map-artwork" style={[styles.artwork, !failed && zoomStyle]}>
        {failed ? (
          <Pressable accessibilityRole="button" onPress={onBrowse} style={[styles.source, styles.mapFallback]}>
            <Text style={styles.link}>Xem danh sách vùng trồng</Text>
          </Pressable>
        ) : (
          <>
            <Image accessible source={require('../../../assets/introduction/vietnam-map.png')}
              accessibilityLabel="Sơ đồ Việt Nam với Hoàng Sa, Trường Sa và Côn Đảo" style={styles.mapImage} resizeMode="contain"
              onError={() => setFailed(true)} />
            {introductionRegions.filter((item) => regionIds.includes(item.id)).map((item) => {
              const photo = cropPhotos.find((crop) => crop.key === item.crops[0]?.plantId);
              const isSelected = selected === item.id;
              return (
                <Animated.View key={item.id} style={[
                  styles.pin, { left: `${item.x}%`, top: `${item.y}%`, transform: [{ scale: pinScale }] },
                ]}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Vùng ${item.name}`}
                    accessibilityState={{ selected: isSelected }} onPress={() => onSelect(item.id)}
                    style={({ pressed }) => [styles.pinTarget, pressed && styles.pressedPin]}>
                    <View style={[styles.pinBadge, isSelected && styles.selectedPin]}>
                      {photo && <Image accessible={false} source={photo.source} style={styles.pinPhoto} />}
                      <Text allowFontScaling={false} style={[styles.pinText, isSelected && styles.selectedPinText]}>
                        {item.crops.length > 1 ? `+${item.crops.length - 1}` : '1'}
                      </Text>
                    </View>
                  </Pressable>
                </Animated.View>
              );
            })}
          </>
        )}
      </Animated.View>
    </View>
  );
}

export function IntroductionMap({ selected, onSelect }: { selected: string | null; onSelect: (id: string) => void }) {
  const [sourceFailed, setSourceFailed] = useState(false);
  const region = mapData.regions.find((item) => item.id === selected);
  function select(id: string) { onSelect(id); setSourceFailed(false); }
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={styles.heading}>Cây trồng trên những miền đất Việt</Text>
    <Text style={styles.body}>Chọn một vùng để xem cây trồng và câu chuyện địa phương.</Text>
    <ScrollView horizontal contentContainerStyle={styles.regions} showsHorizontalScrollIndicator={false}>
      {mapData.regions.map((item, index) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.name}
        accessibilityState={{ selected: selected === item.id }} onPress={() => select(item.id)}
        style={[styles.regionButton, selected === item.id && styles.activeRegion]}>
        <Text style={styles.regionLabel}>{index + 1}. {item.name}</Text>
      </Pressable>)}
    </ScrollView>
    <Text style={styles.note}>Vị trí đại diện, không phải bản đồ mật độ sản xuất. Sơ đồ thu gọn khoảng cách tới các đảo, không theo tỷ lệ.</Text>
    {region && <View style={styles.details}>
      <Text accessibilityRole="header" style={styles.heading}>{region.name}</Text>
      {region.crops.map((crop) => {
        const photo = cropPhotos.find((item) => item.key === crop.plantId);
        const source = safeExternalLink(crop.sourceUrl);
        return <View key={`${crop.plantId}:${crop.locality}`} style={styles.crop}>
          {photo && <Image accessible={false} source={photo.source} style={styles.cropPhoto} />}
          <View style={styles.copy}>
            <Text style={styles.cropTitle}>{getCropTitle(crop.plantId) ?? crop.locality}</Text>
            <Text style={styles.note}>{crop.locality}</Text><Text style={styles.body}>{crop.context}</Text>
            {source && <Pressable accessibilityRole="link" accessibilityLabel={`Nguồn: ${source.hostname}`} style={styles.source}
              onPress={() => { setSourceFailed(false); void Linking.openURL(source.url).catch(() => setSourceFailed(true)); }}>
              <Text style={styles.link}>Nguồn: {source.hostname}</Text>
            </Pressable>}
          </View>
        </View>;
      })}
      {sourceFailed && <Text accessibilityRole="alert" style={styles.note}>Không thể mở nguồn. Vui lòng thử lại.</Text>}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.control }, heading: { ...theme.typography.section, color: theme.colors.text },
  body: { ...theme.typography.body, color: theme.colors.textMuted }, note: { ...theme.typography.caption, color: theme.colors.textMuted },
  map: { width: '100%', maxWidth: theme.introduction.mapMaxWidth, alignSelf: 'center' },
  // Scale the map and its pins inside the same frame to preserve their alignment.
  artwork: { width: '100%', aspectRatio: theme.introduction.mapAspectRatio },
  mapImage: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  pin: {
    position: 'absolute', width: theme.layout.touchMin + theme.spacing.md, height: theme.layout.touchMin,
    marginLeft: -(theme.layout.touchMin + theme.spacing.md) / 2, marginTop: -theme.layout.touchMin / 2,
  },
  pinTarget: { flex: 1, alignItems: 'flex-start', justifyContent: 'center' },
  mapFallback: { flex: 1, alignItems: 'center', paddingHorizontal: theme.spacing.control },
  pinBadge: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, padding: theme.spacing.xs,
    paddingRight: theme.spacing.sm, borderRadius: theme.radius.pill, backgroundColor: theme.introduction.surface,
    borderWidth: 2, borderColor: theme.introduction.primary,
  },
  selectedPin: { borderColor: theme.introduction.accent },
  pinText: { ...theme.typography.caption, color: theme.introduction.primary },
  selectedPinText: { color: theme.introduction.accent },
  pressedPin: { opacity: 0.75 },
  pinPhoto: { width: theme.introduction.pinSize, height: theme.introduction.pinSize, borderRadius: theme.radius.pill },
  regions: { gap: theme.spacing.sm }, regionButton: { minHeight: theme.layout.touchMin, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.control,
    borderRadius: theme.radius.input, borderWidth: 1, borderColor: theme.colors.border, justifyContent: 'center' },
  activeRegion: { borderColor: theme.colors.primary, backgroundColor: theme.colors.secondary }, regionLabel: { ...theme.typography.label, color: theme.colors.primary },
  details: { padding: theme.spacing.md, borderRadius: theme.radius.card, backgroundColor: theme.colors.surface, gap: theme.spacing.lg },
  crop: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.control },
  cropPhoto: { width: theme.shell.rowThumbnailSize, height: theme.shell.rowThumbnailSize, borderRadius: theme.radius.input },
  copy: { flex: 1, minWidth: 0, gap: theme.spacing.sm }, cropTitle: { ...theme.typography.bodyStrong, color: theme.colors.text },
  source: { minHeight: theme.layout.touchMin, justifyContent: 'center' }, link: { ...theme.typography.label, color: theme.colors.primary, textDecorationLine: 'underline' },
});
