import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ui/ActionButton';
import { MediaPreview } from '@/components/ui/MediaPreview';
import { ProfilePickerSheet } from '@/components/ui/ProfilePickerSheet';
import { StatePanel } from '@/components/ui/StatePanel';
import type { SelectedLeafImage } from '@/features/diagnosis/diagnosisDraft';
import { inspectLeafPhoto } from '@/features/diagnosis/inspectLeafPhoto';
import type { PhotoQuality } from '@/features/diagnosis/photoQuality';
import { qualityMessages } from '@/features/diagnosis/photoQualityMessages';
import { validateLeafImage } from '@/features/diagnosis/validateLeafImage';
import type { AgriculturalProfileItem } from '@/features/profiles/fetchAgriculturalProfiles';
import { theme } from '@/theme/tokens';

export interface ImagePreviewScreenProps {
  image: SelectedLeafImage | null;
  isAuthenticated: boolean;
  profiles?: readonly AgriculturalProfileItem[];
  profilesLoading?: boolean;
  selectedProfileId: string | null;
  onSelectProfileId: (id: string | null) => void;
  onReplaceImage: () => void;
  onBack: () => void;
  onAnalyze: (payload: { image: SelectedLeafImage; profileId: string | null }) => void;
}

const framingConfirmation = 'Lá chiếm phần lớn ảnh và vùng cần kiểm tra nhìn rõ.';

export function ImagePreviewScreen({
  image,
  isAuthenticated,
  profiles = [],
  profilesLoading = false,
  selectedProfileId,
  onSelectProfileId,
  onReplaceImage,
  onBack,
  onAnalyze,
}: ImagePreviewScreenProps) {
  const [pickerVisible, setPickerVisible] = useState(false);
  const [inspection, setInspection] = useState<{ image: SelectedLeafImage; quality: PhotoQuality } | null>(null);
  const [confirmedImage, setConfirmedImage] = useState<SelectedLeafImage | null>(null);

  const validation = image ? validateLeafImage(image) : null;
  const validFormat = validation?.valid === true;
  const quality = inspection?.image === image ? inspection.quality : null;
  const confirmed = image !== null && confirmedImage === image;
  const canAnalyze = validFormat && quality === 'acceptable' && confirmed;
  const qualityError = quality && quality !== 'acceptable' ? qualityMessages[quality] : null;
  const selectedProfile = profiles.find((p) => p.id === selectedProfileId);

  useEffect(() => {
    if (!image || !validFormat) return;
    let current = true;
    void inspectLeafPhoto(image).then((result) => {
      if (current) setInspection({ image, quality: result });
    });
    return () => { current = false; };
  }, [image, validFormat]);

  return (
    <SafeAreaView testID="image-preview-screen" edges={['top', 'bottom']} style={styles.screen}>
      <View style={styles.header}>
        <Pressable testID="image-preview-back-button" accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backText}>← Quay lại</Text>
        </Pressable>
        <Text style={styles.badge}>Một ảnh</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>Xem trước ảnh</Text>
          <Text style={styles.subtitle}>Kiểm tra xem lá có đủ sáng và vùng nghi bệnh có nhìn rõ trong ảnh không.</Text>

          {image ? (
            <>
              <MediaPreview
                status="ready"
                uri={image.uri}
                accessibilityLabel={`Ảnh lá đã chọn: ${image.fileName}`}
                onReplace={onReplaceImage}
                replaceLabel="Đổi ảnh"
              />
              {validation?.valid ? (
                <>
                  <Text style={styles.meta}>{`${validation.formatLabel} · ${validation.sizeLabel}`}</Text>
                  {!quality && (
                    <StatePanel kind="loading" title="Đang kiểm tra ảnh" message="Đang kiểm tra độ sáng và độ nét." />
                  )}
                  {qualityError && (
                    <StatePanel kind="error" {...qualityError} actionLabel="Chụp lại hoặc đổi ảnh" onAction={onReplaceImage} />
                  )}
                  {quality === 'acceptable' && (
                    <Pressable
                      testID="image-preview-confirm-checkbox"
                      accessibilityRole="checkbox"
                      accessibilityLabel={framingConfirmation}
                      accessibilityState={{ checked: confirmed }}
                      onPress={() => setConfirmedImage(confirmed ? null : image)}
                      style={styles.confirmation}
                    >
                      <View style={[styles.checkbox, confirmed && styles.checkboxChecked]}>
                        {confirmed && <Text accessible={false} style={styles.checkmark}>✓</Text>}
                      </View>
                      <Text style={styles.confirmationText}>{framingConfirmation}</Text>
                    </Pressable>
                  )}
                </>
              ) : validation ? (
                <StatePanel
                  kind="error"
                  title="Ảnh chưa hợp lệ"
                  message={validation.message}
                  actionLabel="Đổi ảnh"
                  onAction={onReplaceImage}
                />
              ) : null}

              {isAuthenticated && (
                <Pressable
                  testID="image-preview-profile-button"
                  accessibilityRole="button"
                  accessibilityLabel="Hồ sơ nông nghiệp"
                  onPress={() => setPickerVisible(true)}
                  style={styles.profileRow}
                >
                  <Text style={styles.profileLabel}>Hồ sơ nông nghiệp (tùy chọn)</Text>
                  <Text style={styles.profileValue}>
                    {selectedProfile ? selectedProfile.name : 'Không gắn hồ sơ'}
                  </Text>
                </Pressable>
              )}
            </>
          ) : (
            <StatePanel
              kind="empty"
              title="Chưa có ảnh được chọn"
              message="Vui lòng chụp hoặc chọn một ảnh lá để tiếp tục."
              actionLabel="Chọn ảnh"
              onAction={onReplaceImage}
            />
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <ActionButton
          testID="image-preview-analyze-button"
          label="Phân tích ảnh"
          disabled={!canAnalyze}
          onPress={canAnalyze && image ? () => onAnalyze({ image, profileId: isAuthenticated ? selectedProfileId : null }) : undefined}
        />
      </View>

      {isAuthenticated && (
        <ProfilePickerSheet
          visible={pickerVisible}
          profiles={profiles}
          selectedProfileId={selectedProfileId}
          loading={profilesLoading}
          onSelect={onSelectProfileId}
          onClose={() => setPickerVisible(false)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.gutter,
    paddingVertical: theme.spacing.sm,
  },
  backBtn: { minHeight: theme.layout.touchMin, justifyContent: 'center', paddingRight: theme.spacing.control },
  backText: { ...theme.typography.label, color: theme.colors.text },
  badge: { ...theme.typography.label, color: theme.colors.primary },
  scrollContent: { flexGrow: 1, paddingHorizontal: theme.spacing.gutter, paddingBottom: theme.spacing.lg },
  content: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', gap: theme.spacing.md },
  title: { ...theme.typography.headerTitle, color: theme.colors.text },
  subtitle: { ...theme.typography.body, color: theme.colors.textMuted },
  meta: { ...theme.typography.caption, color: theme.colors.textMuted },
  confirmation: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control, minHeight: theme.layout.touchMin,
    padding: theme.spacing.control, backgroundColor: theme.colors.surface, borderColor: theme.colors.border,
    borderWidth: 1, borderRadius: theme.radius.card,
  },
  checkbox: {
    width: theme.shell.iconSize, height: theme.shell.iconSize, borderWidth: 1, borderRadius: theme.spacing.xs,
    borderColor: theme.colors.controlOutline, alignItems: 'center', justifyContent: 'center',
  },
  checkboxChecked: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primary },
  checkmark: { ...theme.typography.label, color: theme.colors.onPrimary },
  confirmationText: { ...theme.typography.bodyStrong, color: theme.colors.text, flex: 1 },
  profileRow: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.card,
    padding: theme.spacing.md,
    gap: theme.spacing.xs,
    minHeight: theme.layout.touchMin,
  },
  profileLabel: { ...theme.typography.label, color: theme.colors.textMuted },
  profileValue: { ...theme.typography.bodyStrong, color: theme.colors.text },
  footer: {
    paddingHorizontal: theme.spacing.gutter,
    paddingVertical: theme.spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
});
