import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo, Animated, BackHandler, Easing, Image, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View,
  type LayoutRectangle,
} from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { StatePanel } from '@/components/ui/StatePanel';
import { useStartupSession } from '@/features/auth/StartupSession';
import { DiagnosisResultFeature } from '@/features/diagnosis/DiagnosisResultFeature';
import { useDiagnosisDraft, type DiagnosisEntry, type SelectedLeafImage } from '@/features/diagnosis/diagnosisDraft';
import { inspectLeafPhoto } from '@/features/diagnosis/inspectLeafPhoto';
import { qualityMessages } from '@/features/diagnosis/photoQualityMessages';
import { requestDiagnosis } from '@/features/diagnosis/requestDiagnosis';
import { TrialCameraScreen } from '@/features/diagnosis/screens/TrialCameraScreen';
import { validateLeafImage } from '@/features/diagnosis/validateLeafImage';
import { theme } from '@/theme/tokens';

type ScanStep =
  | { kind: 'checking' | 'review' | 'submitting'; image: SelectedLeafImage }
  | { kind: 'complete'; image: SelectedLeafImage; photoOrigin: LayoutRectangle | null }
  | { kind: 'error'; image: SelectedLeafImage; title: string; message: string; retryable: boolean };

const stepTitle = {
  checking: 'Đang kiểm tra ảnh',
  review: 'Ảnh đã sẵn sàng',
  submitting: 'Đang phân tích',
  complete: 'Đã có kết quả',
  error: 'Ảnh đã chọn',
};

const thumbnailSize = 80;
const scan = theme.diagnosis.scanner;

function waitForPhotoSweep(remainingMs: number, signal: AbortSignal) {
  if (remainingMs <= 0 || signal.aborted) return Promise.resolve();

  return new Promise<void>((resolve) => {
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    }
    const timer = setTimeout(finish, remainingMs);
    signal.addEventListener('abort', finish, { once: true });
  });
}

export function CameraDiagnosisFlow({ entry, onBack, embedded = false }: {
  entry: DiagnosisEntry;
  onBack: () => void;
  embedded?: boolean;
}) {
  const { session } = useStartupSession();
  const { setDraft, setLastResult, clearDraft } = useDiagnosisDraft();
  const [step, setStep] = useState<ScanStep | null>(null);
  const [motionEnabled, setMotionEnabled] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const trialPhotoOrigin = useRef<LayoutRectangle | null>(null);
  const trialComplete = entry === 'trial' && step?.kind === 'complete';

  useEffect(() => {
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) => {
      changed = true;
      setMotionEnabled(!reduced);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (active && !changed) setMotionEnabled(!reduced);
    }).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
      pending.current?.abort();
    };
  }, []);

  const resetScan = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
    trialPhotoOrigin.current = null;
    setStep(null);
    clearDraft();
  }, [clearDraft]);

  function showError(image: SelectedLeafImage, title: string, message: string, retryable = false) {
    setStep({ kind: 'error', image, title, message, retryable });
  }

  async function analyze(image: SelectedLeafImage, controller: AbortController) {
    const finishSweepAt = entry === 'trial' && motionEnabled ? Date.now() + scan.photoSweepDuration : 0;
    setStep({ kind: 'submitting', image });
    const fallback = { kind: 'error', reason: 'service' } as const;
    const outcome = await requestDiagnosis(image, session.status === 'user', null, controller.signal).catch(() => fallback);
    if (controller.signal.aborted) return;
    if (outcome.kind === 'succeeded') {
      if (finishSweepAt > 0) {
        await waitForPhotoSweep(finishSweepAt - Date.now(), controller.signal);
        if (controller.signal.aborted) return;
      }
      setLastResult(outcome.result);
      setStep({ kind: 'complete', image, photoOrigin: trialPhotoOrigin.current });
    } else if (outcome.kind === 'error' && outcome.reason === 'timeout') {
      showError(image, 'Chưa xác nhận được kết quả', session.status === 'user'
        ? 'Hãy kiểm tra lịch sử trước khi gửi ảnh lại để tránh tạo lượt trùng.'
        : 'Chưa nhận được kết quả. Gửi lại có thể tạo một lượt phân tích mới.', session.status !== 'user');
    } else {
      showError(image, 'Không thể phân tích ảnh', outcome.kind === 'unauthorized'
        ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục.'
        : 'Hãy kiểm tra kết nối và thử lại.', outcome.kind === 'error');
    }
  }

  async function inspect(image: SelectedLeafImage, source: 'camera' | 'library') {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setDraft(image, entry);
    setLastResult(null);
    setStep({ kind: 'checking', image });
    try {
      const format = validateLeafImage(image);
      if (!format.valid) {
        showError(image, 'Ảnh chưa hợp lệ', format.message);
        return;
      }
      const quality = await inspectLeafPhoto(image).catch(() => 'unreadable' as const);
      if (controller.signal.aborted) return;
      if (quality !== 'acceptable') {
        const { title, message } = qualityMessages[quality];
        showError(image, title, message);
      } else if (source === 'library') {
        setStep({ kind: 'review', image });
      } else {
        await analyze(image, controller);
      }
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }

  async function confirmPhoto() {
    if (!step || pending.current || (step.kind !== 'review' && !(step.kind === 'error' && step.retryable))) return;
    const controller = new AbortController();
    pending.current = controller;
    try {
      await analyze(step.image, controller);
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }

  useEffect(() => {
    if (!trialComplete) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      resetScan();
      return true;
    });
    return () => subscription.remove();
  }, [trialComplete, resetScan]);

  if (trialComplete) {
    return <DiagnosisResultFeature onReturnToScanner={resetScan}
      trialPresentation={{ motionEnabled, photoOrigin: step.photoOrigin }} />;
  }

  return (
    <>
      <TrialCameraScreen
        embedded={embedded}
        onBack={step ? resetScan : onBack}
        onCaptured={(image) => { void inspect(image, 'camera'); }}
        onGallerySelected={(image) => { void inspect(image, 'library'); }}
        analysisPanel={step ? (
          <ScanWorkPanel step={step} centeredPhoto={entry === 'trial'} motionEnabled={motionEnabled}
            onPhotoPosition={(position) => { trialPhotoOrigin.current = position; }}
            onConfirm={() => void confirmPhoto()} onRetake={resetScan} />
        ) : undefined}
      />
      {step?.kind === 'complete' && (
        <Modal transparent visible animationType={motionEnabled ? 'slide' : 'none'} onRequestClose={resetScan}>
          <View style={styles.backdrop}>
            <View testID="scan-result-sheet" style={styles.sheet} accessibilityViewIsModal>
              <View style={styles.sheetHandle} accessibilityElementsHidden importantForAccessibility="no" />
              <DiagnosisResultFeature onReturnToScanner={resetScan} />
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}

function ScanWorkPanel({ step, centeredPhoto, motionEnabled, onConfirm, onRetake, onPhotoPosition }: {
  step: ScanStep;
  centeredPhoto: boolean;
  motionEnabled: boolean;
  onConfirm: () => void;
  onRetake: () => void;
  onPhotoPosition: (position: LayoutRectangle) => void;
}) {
  const { width } = useWindowDimensions();
  const [entry] = useState(() => new Animated.Value(motionEnabled ? 0 : 1));
  const [dots] = useState(() => new Animated.Value(0));
  const [sweep] = useState(() => new Animated.Value(0));
  const trialPhoto = useRef<ComponentRef<typeof View>>(null);
  const submitting = step.kind === 'submitting';
  const showSweep = centeredPhoto && submitting && motionEnabled;
  const laneWidth = Math.min(width, theme.layout.compactWidth);
  const thumbnailOffset = Math.max(0, (laneWidth - theme.spacing.gutter * 2 - thumbnailSize) / 2);
  const initialScale = Math.max(1, (laneWidth - theme.spacing.gutter * 2 - theme.spacing.lg) / thumbnailSize);
  const photoHeight = Math.min(
    (laneWidth - theme.spacing.gutter * 2) / theme.diagnosis.captureAspectRatio,
    theme.diagnosis.captureMaxHeight,
  );

  useEffect(() => {
    if (centeredPhoto) return;
    if (!motionEnabled) {
      entry.setValue(1);
      return;
    }
    const animation = Animated.timing(entry, {
      toValue: 1, duration: 410, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [centeredPhoto, entry, motionEnabled]);

  useEffect(() => {
    if (!submitting || !motionEnabled) return;
    const animation = Animated.loop(Animated.timing(dots, {
      toValue: 1, duration: 1050, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    animation.start();
    return () => { animation.stop(); dots.setValue(0); };
  }, [dots, motionEnabled, submitting]);

  useEffect(() => {
    if (!showSweep) return;
    const animation = Animated.timing(sweep, {
      toValue: 1, duration: scan.photoSweepDuration, easing: Easing.inOut(Easing.sin),
      useNativeDriver: true, isInteraction: false,
    });
    animation.start();
    return () => { animation.stop(); sweep.setValue(0); };
  }, [showSweep, sweep]);

  return (
    <ScrollView contentContainerStyle={styles.panel}>
      <View style={centeredPhoto ? styles.trialStatus : styles.statusCard}>
        {centeredPhoto ? (
          <View ref={trialPhoto} collapsable={false} testID="trial-analysis-photo"
            onLayout={() => trialPhoto.current?.measureInWindow((x, y, width, height) => {
              if (width > 0 && height > 0) onPhotoPosition({ x, y, width, height });
            })}
            style={[styles.trialPhoto, { height: photoHeight }]}>
            <Image source={{ uri: step.image.uri }} accessible accessibilityLabel="Ảnh lá đã chọn"
              resizeMode="contain" style={styles.photoImage} />
            {showSweep && (
              <Animated.View testID="trial-photo-sweep" pointerEvents="none"
                accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                style={[styles.photoSweep, {
                  opacity: sweep.interpolate({ inputRange: [0, 0.12, 0.8, 1], outputRange: [0, 1, 1, 0] }),
                  transform: [{ translateY: sweep.interpolate({
                    inputRange: [0, 1], outputRange: [0, Math.max(0, photoHeight - scan.bandHeight)],
                  }) }],
                }]}>
                <View style={styles.sweepLine} />
              </Animated.View>
            )}
          </View>
        ) : (
          <Animated.View style={{ transform: [
            { translateX: entry.interpolate({ inputRange: [0, 1], outputRange: [thumbnailOffset, 0] }) },
            { scale: entry.interpolate({ inputRange: [0, 1], outputRange: [initialScale, 1] }) },
          ] }}>
            <Image source={{ uri: step.image.uri }} accessible accessibilityLabel="Ảnh lá đã chọn"
              resizeMode="contain" style={styles.thumbnail} />
          </Animated.View>
        )}
        <Animated.View style={centeredPhoto ? styles.trialCopy : [styles.statusCopy, {
          opacity: entry.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
        }]}>
          <View style={[styles.statusLine, centeredPhoto && styles.trialLine]} accessibilityLiveRegion="polite">
            <Text style={[styles.statusTitle, centeredPhoto && styles.centeredText]}>{stepTitle[step.kind]}</Text>
            {submitting && (
              <View style={styles.dots} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                {[0, 1, 2].map((index) => (
                  <Animated.Text key={index} style={[styles.dot, motionEnabled && { opacity: dots.interpolate({
                    inputRange: [0, 0.17 + index * 0.22, 0.35 + index * 0.22, 1],
                    outputRange: [0.35, 1, 0.35, 0.35],
                  }) }]}>.</Animated.Text>
                ))}
              </View>
            )}
          </View>
          {step.kind === 'review' && (
            <Text style={[styles.statusHint, centeredPhoto && styles.centeredText]}>
              Xác nhận lá chiếm phần lớn ảnh và vùng nghi bệnh nhìn rõ.
            </Text>
          )}
        </Animated.View>
      </View>
      {step.kind === 'review' && <ActionButton label="Xác nhận và phân tích" onPress={onConfirm} />}
      {step.kind === 'error' && (
        <StatePanel kind="error" title={step.title} message={step.message}
          actionLabel={step.retryable ? 'Thử lại' : 'Chụp lại'}
          onAction={step.retryable ? onConfirm : onRetake}
          secondaryActionLabel={step.retryable ? 'Chụp lại' : undefined}
          onSecondaryAction={step.retryable ? onRetake : undefined} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexGrow: 1, width: '100%', maxWidth: theme.layout.compactWidth, alignSelf: 'center', justifyContent: 'center',
    gap: theme.spacing.md, padding: theme.spacing.gutter,
  },
  statusCard: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control, padding: theme.spacing.control,
    borderRadius: theme.radius.media, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border,
  },
  trialStatus: { alignItems: 'center', gap: theme.spacing.lg },
  trialPhoto: {
    width: '100%', overflow: 'hidden', backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.card,
  },
  photoImage: { width: '100%', height: '100%' },
  photoSweep: {
    position: 'absolute', top: 0, left: 0, right: 0, height: scan.bandHeight,
    justifyContent: 'flex-end', backgroundColor: scan.bandGlow,
  },
  sweepLine: { height: 2, backgroundColor: scan.bandCore },
  thumbnail: { width: thumbnailSize, height: thumbnailSize, borderRadius: theme.radius.input, backgroundColor: theme.colors.surfaceMuted },
  statusCopy: { flex: 1, gap: theme.spacing.xs },
  trialCopy: { width: '100%', alignItems: 'center', gap: theme.spacing.xs },
  trialLine: { justifyContent: 'center' },
  centeredText: { textAlign: 'center' },
  statusLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' },
  statusTitle: { ...theme.typography.subtitle, flexShrink: 1, color: theme.colors.primary },
  statusHint: { ...theme.typography.caption, color: theme.colors.textMuted },
  dots: { flexDirection: 'row', marginLeft: theme.spacing.xs },
  dot: { ...theme.typography.subtitle, color: theme.colors.primary },
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: theme.colors.scrim },
  sheet: {
    width: '100%', maxWidth: theme.layout.contentMaxWidth, height: '84%', backgroundColor: theme.colors.background,
    borderTopLeftRadius: theme.radius.media, borderTopRightRadius: theme.radius.media, overflow: 'hidden',
  },
  sheetHandle: {
    width: theme.spacing.xxl, height: theme.spacing.xs, alignSelf: 'center', marginTop: theme.spacing.sm,
    borderRadius: theme.radius.pill, backgroundColor: theme.colors.border,
  },
});
