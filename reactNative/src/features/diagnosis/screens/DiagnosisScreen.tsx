import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ui/ActionButton';
import { AppHeader } from '@/components/ui/AppHeader';
import { StatePanel } from '@/components/ui/StatePanel';
import type { SelectedLeafImage } from '@/features/diagnosis/diagnosisDraft';
import type { ImagePickOutcome, ImageSourceAdapter } from '@/features/diagnosis/imageSource';
import { theme } from '@/theme/tokens';

export interface DiagnosisScreenProps {
  onCapture?: () => void;
  onPickLibrary?: () => void;
  adapter?: ImageSourceAdapter;
  onImageSelected?: (image: SelectedLeafImage) => void;
  trial?: { onBack: () => void };
}

/** S11 image source selection supporting camera/library permissions without touching prior draft on cancel. */
export function DiagnosisScreen({
  onCapture,
  onPickLibrary,
  adapter,
  onImageSelected,
  trial,
}: DiagnosisScreenProps = {}) {
  const [busySource, setBusySource] = useState<'camera' | 'library' | null>(null);
  const [permissionNotice, setPermissionNotice] = useState<string>();
  const [unavailableNotice, setUnavailableNotice] = useState<string>();
  const active = useRef(false);
  const unavailableHint = 'Chức năng đang được chuẩn bị.';

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function handlePick(source: 'camera' | 'library') {
    if (busySource) return;
    if (source === 'camera' && onCapture) {
      onCapture();
      return;
    }
    if (source === 'library' && onPickLibrary) {
      onPickLibrary();
      return;
    }
    if (!adapter) return;

    setBusySource(source);
    setPermissionNotice(undefined);
    setUnavailableNotice(undefined);
    try {
      const outcome: ImagePickOutcome = await (
        source === 'camera' ? adapter.pickFromCamera() : adapter.pickFromLibrary()
      );
      if (!active.current) return;
      if (outcome.kind === 'selected') {
        onImageSelected?.(outcome.image);
      } else if (outcome.kind === 'permission-denied') {
        setPermissionNotice(
          outcome.source === 'camera'
            ? 'Cho phép camera trong Cài đặt để chụp ảnh lá.'
            : 'Cho phép quyền truy cập ảnh trong Cài đặt để chọn ảnh lá.',
        );
      } else if (outcome.kind === 'unavailable') {
        setUnavailableNotice(outcome.message);
      }
    } catch {
      if (active.current) setUnavailableNotice('Không thể mở trình chọn ảnh lúc này. Vui lòng thử lại.');
    } finally {
      if (active.current) setBusySource(null);
    }
  }

  const canCapture = Boolean(onCapture || adapter);
  const canPickFromLibrary = Boolean(onPickLibrary || adapter);
  const frameDisabled = !canCapture || busySource !== null;

  return (
    <SafeAreaView testID="diagnosis-screen" edges={trial ? ['top', 'bottom', 'left', 'right'] : ['top']} style={styles.screen}>
      {trial ? (
        <View style={styles.trialHeader}>
          <Pressable testID="diagnosis-back-button" accessibilityRole="button" accessibilityLabel="Quay lại" onPress={trial.onBack} style={styles.back}>
            <Image source={require('../../../../assets/login/back.png')} accessible={false} style={styles.icon} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.trialTitle}>Dùng thử quét AI</Text>
        </View>
      ) : <AppHeader title="Chẩn đoán" />}
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.content}>
          <View style={styles.guidance}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Chụp hoặc chọn ảnh lá</Text>
            <Text style={styles.description}>{trial
              ? 'Chạm vào khung để mở máy ảnh. Chọn một lá cà chua rõ nét và đủ sáng.'
              : 'Chọn một lá cà chua rõ nét, đủ sáng và nằm trọn trong ảnh.'}</Text>
          </View>
          <View style={trial ? styles.trialActions : styles.card}>
            {trial ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Mở máy ảnh"
                accessibilityHint="Chụp ảnh một lá cây."
                accessibilityState={{ disabled: frameDisabled, busy: busySource === 'camera' }}
                disabled={frameDisabled}
                onPress={() => void handlePick('camera')}
                style={({ pressed }) => [styles.captureFrame, pressed && styles.framePressed]}
              >
                <View style={styles.frameGuide} pointerEvents="none" importantForAccessibility="no-hide-descendants">
                  <View style={[styles.corner, styles.topLeft]} />
                  <View style={[styles.corner, styles.topRight]} />
                  <View style={[styles.corner, styles.bottomLeft]} />
                  <View style={[styles.corner, styles.bottomRight]} />
                  {busySource === 'camera'
                    ? <ActivityIndicator color={theme.colors.primary} />
                    : <Image source={require('../../../../assets/shell/camera.png')} accessible={false} style={styles.frameIcon} />}
                </View>
              </Pressable>
            ) : (
              <>
                <View style={styles.cardHeader}>
                  <Image source={require('../../../../assets/shell/camera.png')} accessible={false} style={styles.icon} />
                  <Text style={styles.cardTitle}>Một ảnh mỗi lượt</Text>
                </View>
                <ActionButton
                  testID="diagnosis-capture-button"
                  label="Chụp ảnh"
                  busy={busySource === 'camera'}
                  disabled={busySource === 'library'}
                  onPress={canCapture ? () => void handlePick('camera') : undefined}
                  accessibilityHint={canCapture ? 'Mở máy ảnh để chụp một lá cây.' : unavailableHint}
                />
              </>
            )}
            <ActionButton
              testID="diagnosis-library-button"
              label="Chọn thư viện"
              variant="secondary"
              busy={busySource === 'library'}
              disabled={busySource === 'camera'}
              onPress={canPickFromLibrary ? () => void handlePick('library') : undefined}
              accessibilityHint={canPickFromLibrary ? 'Chọn một ảnh lá từ thư viện thiết bị.' : unavailableHint}
            />
          </View>

          {permissionNotice && (
            <StatePanel
              kind="error"
              title="Cần cấp quyền truy cập"
              message={permissionNotice}
              actionLabel="Mở Cài đặt"
              onAction={adapter ? () => void adapter.openSettings() : undefined}
              secondaryActionLabel="Chọn thư viện"
              onSecondaryAction={canPickFromLibrary ? () => void handlePick('library') : undefined}
            />
          )}

          {unavailableNotice && (
            <StatePanel
              kind="error"
              title="Chưa thể mở ảnh"
              message={unavailableNotice}
            />
          )}

          {!canCapture && !canPickFromLibrary && (
            <Text style={styles.note}>Chụp và phân tích ảnh lá đang được chuẩn bị.</Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  trialHeader: {
    width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.spacing.gutter,
  },
  back: { minWidth: theme.layout.touchMin, minHeight: theme.layout.touchMin, justifyContent: 'center' },
  trialTitle: { ...theme.typography.headerTitle, color: theme.colors.text, flex: 1 },
  trialActions: { gap: theme.spacing.md },
  captureFrame: {
    width: '100%', aspectRatio: theme.diagnosis.captureAspectRatio, maxHeight: theme.diagnosis.captureMaxHeight,
    borderWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.border,
    borderRadius: theme.radius.media, backgroundColor: theme.colors.surfaceMuted,
    padding: theme.spacing.lg,
  },
  framePressed: { backgroundColor: theme.colors.secondary },
  frameGuide: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  corner: {
    position: 'absolute', width: theme.diagnosis.cornerSize, height: theme.diagnosis.cornerSize,
    borderColor: theme.colors.primary,
  },
  topLeft: { top: 0, left: 0, borderTopWidth: theme.diagnosis.cornerStroke, borderLeftWidth: theme.diagnosis.cornerStroke },
  topRight: { top: 0, right: 0, borderTopWidth: theme.diagnosis.cornerStroke, borderRightWidth: theme.diagnosis.cornerStroke },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: theme.diagnosis.cornerStroke, borderLeftWidth: theme.diagnosis.cornerStroke },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: theme.diagnosis.cornerStroke, borderRightWidth: theme.diagnosis.cornerStroke },
  frameIcon: { width: theme.diagnosis.cameraIconSize, height: theme.diagnosis.cameraIconSize, tintColor: theme.colors.primary },
  scrollContent: {
    flexGrow: 1,
    paddingTop: theme.spacing.control,
    paddingBottom: theme.spacing.lg,
    paddingHorizontal: theme.spacing.gutter,
  },
  content: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', gap: theme.spacing.lg },
  guidance: { gap: theme.spacing.control },
  sectionTitle: { ...theme.typography.section, color: theme.colors.text },
  description: { ...theme.typography.body, color: theme.colors.textMuted },
  card: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.card,
    padding: theme.spacing.md,
    gap: theme.spacing.control,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control },
  icon: { width: theme.shell.iconSize, height: theme.shell.iconSize, flexShrink: 0 },
  cardTitle: { ...theme.typography.bodyStrong, flex: 1, color: theme.colors.text },
  note: { ...theme.typography.caption, color: theme.colors.textMuted },
});
