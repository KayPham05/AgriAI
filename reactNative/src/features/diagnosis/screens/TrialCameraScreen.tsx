import { CameraView, useCameraPermissions } from 'expo-camera';
import { File } from 'expo-file-system';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Animated, AppState, Easing, Image, Linking, Pressable, ScrollView, StyleSheet, Text,
  useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { ActionButton } from '@/components/ui/ActionButton';
import { StatePanel } from '@/components/ui/StatePanel';
import type { SelectedLeafImage } from '@/features/diagnosis/diagnosisDraft';
import { defaultImageSourceAdapter } from '@/features/diagnosis/imageSource';
import { theme } from '@/theme/tokens';

const scan = theme.diagnosis.scanner;

function ScanGuide({ size, running }: { size: number; running: boolean }) {
  const [allowMotion, setAllowMotion] = useState(false);
  const [sweep] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let mounted = true;
    let preferenceChanged = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) => {
      preferenceChanged = true;
      setAllowMotion(!reduced);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (mounted && !preferenceChanged) setAllowMotion(!reduced);
    }).catch(() => {});
    return () => { mounted = false; subscription.remove(); };
  }, []);

  const moving = running && allowMotion;
  useEffect(() => {
    if (!moving) return;
    const animation = Animated.loop(Animated.timing(sweep, {
      toValue: 1, duration: scan.sweepDuration, easing: Easing.inOut(Easing.sin),
      useNativeDriver: true, isInteraction: false,
    }));
    animation.start();
    return () => { animation.stop(); sweep.setValue(0); };
  }, [moving, sweep]);

  return (
    <View style={styles.guide} pointerEvents="none"
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {moving && (
        <Animated.View testID="camera-scan-band" style={[
          styles.scanBand,
          {
            opacity: sweep.interpolate({ inputRange: [0, 0.17, 0.83, 1], outputRange: [0, 1, 1, 0] }),
            transform: [{ translateY: sweep.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(0, size - scan.bandHeight)] }) }],
          },
        ]}>
          <View style={styles.scanGlow}><View style={styles.scanCore} /></View>
        </Animated.View>
      )}
      <View style={[styles.corner, styles.topLeft]} />
      <View style={[styles.corner, styles.topRight]} />
      <View style={[styles.corner, styles.bottomLeft]} />
      <View style={[styles.corner, styles.bottomRight]} />
      <View style={styles.reticle}><View style={styles.reticleDot} /></View>
    </View>
  );
}

export function TrialCameraScreen({ onBack, onCaptured, onGallerySelected, analysisPanel, embedded = false }: {
  onBack: () => void;
  onCaptured: (image: SelectedLeafImage) => void;
  onGallerySelected?: (image: SelectedLeafImage) => void;
  analysisPanel?: ReactNode;
  embedded?: boolean;
}) {
  const [permission, requestPermission, refreshPermission] = useCameraPermissions();
  const [foreground, setForeground] = useState(() => AppState.currentState === 'active');
  const [ready, setReady] = useState(false);
  const [cameraFailed, setCameraFailed] = useState(false);
  const [busySource, setBusySource] = useState<'camera' | 'library' | null>(null);
  const [torch, setTorch] = useState(false);
  const [error, setError] = useState('');
  const camera = useRef<CameraView>(null);
  const active = useRef(false);
  const pending = useRef(false);
  const { width, height } = useWindowDimensions();
  const guideSize = Math.min(width - (theme.spacing.gutter + theme.spacing.sm) * 2, height * scan.maxHeightRatio, theme.layout.compactWidth);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const resumed = state === 'active';
      setForeground(resumed);
      if (resumed) void refreshPermission().catch(() => {});
      else {
        setReady(false);
        setTorch(false);
      }
    });
    return () => subscription.remove();
  }, [refreshPermission]);

  function requestAccess() {
    setError('');
    const request = permission?.canAskAgain ? requestPermission() : Linking.openSettings();
    void request.catch(() => {
      if (active.current) setError('Chưa thể mở quyền camera. Vui lòng thử lại.');
    });
  }

  async function capture() {
    if (!ready || !camera.current || pending.current) return;
    pending.current = true;
    setBusySource('camera');
    setError('');
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.92 });
      if (!active.current) return;
      if (!photo?.uri) throw new Error('Camera returned no image');
      const file = new File(photo.uri);
      setReady(false);
      setTorch(false);
      onCaptured({
        uri: photo.uri, fileName: 'leaf.jpg', mimeType: 'image/jpeg',
        width: photo.width, height: photo.height, fileSizeBytes: file.size,
      });
    } catch {
      if (active.current) setError('Chưa chụp được ảnh. Vui lòng thử lại.');
    } finally {
      pending.current = false;
      if (active.current) setBusySource(null);
    }
  }

  async function pickFromLibrary() {
    if (pending.current) return;
    pending.current = true;
    setBusySource('library');
    setTorch(false);
    setError('');
    try {
      const result = await defaultImageSourceAdapter.pickFromLibrary();
      if (!active.current) return;
      if (result.kind === 'selected') {
        setReady(false);
        (onGallerySelected ?? onCaptured)(result.image);
      }
      if (result.kind === 'unavailable') setError(result.message);
      if (result.kind === 'permission-denied') setError('Hãy cấp quyền truy cập ảnh trong Cài đặt để mở thư viện.');
    } catch {
      if (active.current) setError('Chưa thể mở thư viện ảnh. Vui lòng thử lại.');
    } finally {
      pending.current = false;
      if (active.current) setBusySource(null);
    }
  }

  const hasPreview = !analysisPanel && foreground && permission?.granted && !cameraFailed;
  const captureDisabled = !ready || busySource !== null;
  const gallery = (
    <Pressable
      testID="trial-camera-library-button"
      accessibilityRole="button"
      accessibilityLabel="Chọn thư viện"
      accessibilityState={{ disabled: busySource !== null, busy: busySource === 'library' }}
      disabled={busySource !== null}
      onPress={() => void pickFromLibrary()}
      style={({ pressed }) => [styles.utility, pressed && styles.pressed]}
    >
      {busySource === 'library' ? <ActivityIndicator color={theme.colors.primary} /> : (
        <View style={styles.galleryIcon}>
          <View style={styles.gallerySun} />
          <View style={styles.galleryHill} />
        </View>
      )}
    </Pressable>
  );

  return (
    <SafeAreaView testID="trial-camera-screen" edges={embedded ? ['top'] : ['top', 'bottom', 'left', 'right']} style={styles.screen}>
      <StatusBar style="dark" />
      <View style={[styles.container, styles.header]}>
        <Pressable testID="trial-camera-back-button" accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack}
          style={({ pressed }) => [styles.utility, pressed && styles.pressed]}>
          <Image source={require('../../../../assets/login/back.png')} accessible={false} style={styles.backIcon} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>Quét lá AI</Text>
        <View style={styles.brandMark}>
          <Image source={require('../../../../assets/agrivision-leaf-mark.png')} accessible={false} style={styles.brandIcon} resizeMode="contain" />
        </View>
      </View>

      {analysisPanel ?? <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View style={[styles.container, styles.content]}>
          {hasPreview ? (
            <>
              <View style={styles.guidance}>
                <Text accessibilityRole="header" style={styles.guideTitle}>Căn lá trong khung</Text>
                <Text style={styles.hint}>Đưa máy lại gần để lá gần đầy khung. Giữ yên và bảo đảm vùng nghi bệnh nhìn rõ.</Text>
              </View>
              <View style={styles.frameRim}>
                <View testID="camera-capture-frame" style={[styles.frame, { width: guideSize, height: guideSize }]}>
                  <CameraView
                    ref={camera}
                    facing="back"
                    enableTorch={ready && torch}
                    style={StyleSheet.absoluteFill}
                    onCameraReady={() => setReady(true)}
                    onMountError={() => { setReady(false); setTorch(false); setCameraFailed(true); }}
                  />
                  <ScanGuide size={guideSize} running={ready && busySource === null} />
                  {!ready && <ActivityIndicator style={styles.cameraLoading} color={theme.colors.onPrimary}
                    accessibilityLabel="Đang mở camera" />}
                </View>
              </View>
              <View style={styles.tip}>
                <Image source={require('../../../../assets/shell/sprout.png')} accessible={false} style={styles.tipIcon} />
                <Text style={styles.tipText}>Chụp ở nơi đủ sáng để thấy rõ vân lá.</Text>
              </View>
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            </>
          ) : (
            <View style={styles.feedback}>
              {!permission || !foreground ? <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Đang kiểm tra camera" /> :
                <>
                  {cameraFailed ? (
                    <StatePanel kind="error" title="Chưa thể mở camera" message="Bạn có thể thử lại hoặc chọn ảnh trong thư viện."
                      actionLabel="Thử lại" onAction={() => { setError(''); setCameraFailed(false); }} />
                  ) : (
                    <StatePanel kind="empty" title="Cần quyền camera" message="Cho phép camera để chụp ảnh lá trong khung quét."
                      actionLabel={permission.canAskAgain ? 'Cho phép camera' : 'Mở Cài đặt'} onAction={requestAccess} />
                  )}
                  {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
                  {gallery}
                </>}
            </View>
          )}
        </View>
      </ScrollView>}

      {hasPreview && (
        <View style={[styles.container, styles.footer]}>
          <View style={styles.controls}>
            {gallery}
            <View style={styles.primaryAction}>
              <ActionButton
                testID="trial-camera-capture-button"
                label="Phân tích"
                accessibilityHint="Chụp và kiểm tra ảnh trước khi gửi AI."
                disabled={captureDisabled}
                busy={busySource === 'camera'}
                onPress={() => void capture()}
              />
            </View>
            <Pressable
              testID="trial-camera-torch-button"
              accessibilityRole="button"
              accessibilityLabel={torch ? 'Tắt đèn pin' : 'Bật đèn pin'}
              accessibilityState={{ disabled: captureDisabled, selected: torch }}
              disabled={captureDisabled}
              onPress={() => setTorch((enabled) => !enabled)}
              style={({ pressed }) => [styles.utility, torch && styles.torchOn, captureDisabled && styles.disabled, pressed && styles.pressed]}
            >
              <Text accessible={false} allowFontScaling={false} style={styles.torchIcon}>⚡︎</Text>
            </Pressable>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.introduction.canvas },
  container: {
    width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', paddingHorizontal: theme.spacing.gutter,
  },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control, paddingTop: theme.spacing.sm,
  },
  title: { ...theme.typography.subtitle, flex: 1, color: theme.colors.text, textAlign: 'center' },
  backIcon: { width: theme.shell.iconSize, height: theme.shell.iconSize, tintColor: theme.colors.text },
  brandMark: {
    width: theme.layout.touchMin, height: theme.layout.touchMin, borderRadius: theme.radius.pill,
    backgroundColor: theme.introduction.logoSurface, alignItems: 'center', justifyContent: 'center',
  },
  brandIcon: { width: theme.spacing.lg, height: theme.spacing.xl },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  content: {
    flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: theme.spacing.control, gap: theme.spacing.md,
  },
  guidance: { alignSelf: 'center', maxWidth: theme.layout.compactWidth, gap: theme.spacing.xs },
  guideTitle: { ...theme.typography.headerTitle, color: theme.colors.text, textAlign: 'center' },
  hint: { ...theme.typography.body, color: theme.colors.textMuted, textAlign: 'center' },
  frameRim: {
    padding: theme.spacing.sm - 1, borderWidth: 1, borderColor: scan.border,
    borderRadius: theme.spacing.lg, backgroundColor: theme.introduction.surface,
  },
  frame: { borderRadius: theme.radius.media, backgroundColor: scan.backdrop, overflow: 'hidden' },
  guide: {
    ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  corner: {
    position: 'absolute', width: '18%', height: '18%', borderColor: scan.corner,
  },
  topLeft: {
    top: theme.spacing.control, left: theme.spacing.control, borderTopLeftRadius: theme.radius.card,
    borderTopWidth: theme.diagnosis.cornerStroke, borderLeftWidth: theme.diagnosis.cornerStroke,
  },
  topRight: {
    top: theme.spacing.control, right: theme.spacing.control, borderTopRightRadius: theme.radius.card,
    borderTopWidth: theme.diagnosis.cornerStroke, borderRightWidth: theme.diagnosis.cornerStroke,
  },
  bottomLeft: {
    bottom: theme.spacing.control, left: theme.spacing.control, borderBottomLeftRadius: theme.radius.card,
    borderBottomWidth: theme.diagnosis.cornerStroke, borderLeftWidth: theme.diagnosis.cornerStroke,
  },
  bottomRight: {
    bottom: theme.spacing.control, right: theme.spacing.control, borderBottomRightRadius: theme.radius.card,
    borderBottomWidth: theme.diagnosis.cornerStroke, borderRightWidth: theme.diagnosis.cornerStroke,
  },
  scanBand: {
    position: 'absolute', top: 0, left: theme.spacing.control, right: theme.spacing.control,
    height: scan.bandHeight, justifyContent: 'center', backgroundColor: scan.bandEdge, borderRadius: theme.radius.media,
  },
  scanGlow: {
    height: theme.spacing.control, justifyContent: 'center', backgroundColor: scan.bandGlow, borderRadius: theme.radius.pill,
  },
  scanCore: { height: 2, borderRadius: theme.radius.pill, backgroundColor: scan.bandCore },
  reticle: {
    width: theme.spacing.xl, height: theme.spacing.xl, borderRadius: theme.radius.pill, borderWidth: 1,
    borderColor: scan.corner, alignItems: 'center', justifyContent: 'center', backgroundColor: scan.reticle,
  },
  reticleDot: { width: theme.spacing.sm, height: theme.spacing.sm, borderRadius: theme.radius.pill, backgroundColor: scan.corner },
  cameraLoading: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
  tip: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'center', maxWidth: theme.layout.compactWidth, gap: theme.spacing.sm,
    borderRadius: theme.radius.input, paddingHorizontal: theme.spacing.control, paddingVertical: theme.spacing.sm,
    backgroundColor: theme.colors.surfaceMuted,
  },
  tipIcon: { width: theme.spacing.md, height: theme.spacing.md, tintColor: theme.colors.primary },
  tipText: { ...theme.typography.caption, flexShrink: 1, color: theme.colors.onSecondary },
  error: { ...theme.typography.caption, color: theme.colors.error, textAlign: 'center' },
  footer: { paddingBottom: theme.spacing.lg, paddingTop: theme.spacing.sm },
  controls: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: theme.spacing.sm,
    width: '100%', maxWidth: theme.layout.compactWidth,
  },
  primaryAction: { flex: 1 },
  utility: {
    minWidth: theme.layout.touchMin, minHeight: theme.layout.touchMin, borderRadius: theme.radius.pill,
    backgroundColor: theme.introduction.surface, borderWidth: 1, borderColor: theme.colors.border,
    alignSelf: 'center', alignItems: 'center', justifyContent: 'center',
  },
  galleryIcon: { width: 21, height: 17, borderWidth: 2, borderRadius: 3, borderColor: theme.colors.text, overflow: 'hidden' },
  gallerySun: { position: 'absolute', top: 2, right: 3, width: 4, height: 4, borderRadius: 2, backgroundColor: theme.colors.text },
  galleryHill: { position: 'absolute', left: 1, bottom: -8, width: 15, height: 15, transform: [{ rotate: '45deg' }], backgroundColor: theme.colors.text },
  torchIcon: { fontSize: 24, color: theme.colors.text },
  torchOn: { backgroundColor: theme.colors.secondary, borderColor: theme.colors.focus },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.8 },
  feedback: { width: '100%', maxWidth: theme.layout.compactWidth, gap: theme.spacing.control },
});
