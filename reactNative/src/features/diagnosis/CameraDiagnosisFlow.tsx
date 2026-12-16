import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo, Animated, BackHandler, Easing, Image, ScrollView, StyleSheet, Text, useWindowDimensions, View,
  type LayoutRectangle,
} from 'react-native';

import { TomatoPillButton } from '@/components/ui/TomatoPillButton';
import { StatePanel } from '@/components/ui/StatePanel';
import { useStartupSession } from '@/features/auth/StartupSession';
import { DiagnosisResultFeature } from '@/features/diagnosis/DiagnosisResultFeature';
import { useDiagnosisDraft, type DiagnosisEntry, type SelectedLeafImage } from '@/features/diagnosis/diagnosisDraft';
import { inspectLeafPhoto } from '@/features/diagnosis/inspectLeafPhoto';
import { qualityMessages, unsupportedSpeciesMessage } from '@/features/diagnosis/photoQualityMessages';
import { requestDiagnosis } from '@/features/diagnosis/requestDiagnosis';
import { TrialCameraScreen } from '@/features/diagnosis/screens/TrialCameraScreen';
import { validateLeafImage } from '@/features/diagnosis/validateLeafImage';
import { theme } from '@/theme/tokens';
import { tomatoGlass } from '@/theme/tomatoGlass';

const tg = tomatoGlass.colors;

type ScanStep =
  | { kind: 'checking' | 'review' | 'submitting'; image: SelectedLeafImage }
  | { kind: 'complete'; image: SelectedLeafImage; photoOrigin: LayoutRectangle | null }
  | { kind: 'error'; image: SelectedLeafImage; title: string; message: string; retryable: boolean; retakeLabel: string };

const stepTitle = {
  checking: 'Đang kiểm tra ảnh',
  review: 'Ảnh đã sẵn sàng',
  submitting: 'Đang phân tích',
  complete: 'Đã có kết quả',
  error: 'Ảnh đã chọn',
};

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
  const scanComplete = step?.kind === 'complete';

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

  function showError(image: SelectedLeafImage, title: string, message: string, retryable = false, retakeLabel = 'Chụp lại') {
    setStep({ kind: 'error', image, title, message, retryable, retakeLabel });
  }

  async function analyze(image: SelectedLeafImage, controller: AbortController) {
    const finishSweepAt = motionEnabled ? Date.now() + scan.photoSweepDuration : 0;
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
    } else if (outcome.kind === 'error' && outcome.reason === 'unsupported-species') {
      showError(image, unsupportedSpeciesMessage.title, unsupportedSpeciesMessage.message, false, 'Chọn ảnh khác');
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
    if (!scanComplete) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      resetScan();
      return true;
    });
    return () => subscription.remove();
  }, [scanComplete, resetScan]);

  if (scanComplete) {
    return <DiagnosisResultFeature embedded={embedded} onReturnToScanner={resetScan}
      trialPresentation={{ motionEnabled, photoOrigin: step.photoOrigin }} />;
  }

  return (
    <TrialCameraScreen
      embedded={embedded}
      onBack={step ? resetScan : onBack}
      onCaptured={(image) => { void inspect(image, 'camera'); }}
      onGallerySelected={(image) => { void inspect(image, 'library'); }}
      analysisPanel={step ? (
        <ScanWorkPanel step={step} motionEnabled={motionEnabled}
          onPhotoPosition={(position) => { trialPhotoOrigin.current = position; }}
          onConfirm={() => void confirmPhoto()} onRetake={resetScan} />
      ) : undefined}
    />
  );
}

function ScanWorkPanel({ step, motionEnabled, onConfirm, onRetake, onPhotoPosition }: {
  step: ScanStep;
  motionEnabled: boolean;
  onConfirm: () => void;
  onRetake: () => void;
  onPhotoPosition: (position: LayoutRectangle) => void;
}) {
  const { width } = useWindowDimensions();
  const [dots] = useState(() => new Animated.Value(0));
  const [sweep] = useState(() => new Animated.Value(0));
  const trialPhoto = useRef<ComponentRef<typeof View>>(null);
  const submitting = step.kind === 'submitting';
  const showSweep = submitting && motionEnabled;
  const laneWidth = Math.min(width, theme.layout.compactWidth);
  const photoHeight = Math.min(
    (laneWidth - theme.spacing.gutter * 2) / theme.diagnosis.captureAspectRatio,
    theme.diagnosis.captureMaxHeight,
  );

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
      <View style={styles.trialStatus}>
        <View ref={trialPhoto} collapsable={false} testID="trial-analysis-photo"
          onLayout={() => trialPhoto.current?.measureInWindow((x, y, width, height) => {
            if (width > 0 && height > 0) onPhotoPosition({ x, y, width, height });
          })}
          style={[styles.trialPhoto, { height: photoHeight }]}>
          <Image source={{ uri: step.image.uri }} accessible accessibilityLabel="Ảnh lá đã chọn"
            resizeMode="cover" style={styles.photoImage} />
          {showSweep && (
            <Animated.View testID="trial-photo-sweep" pointerEvents="none"
              accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
              style={[styles.photoSweep, {
                opacity: sweep.interpolate({ inputRange: [0, 0.1, 0.88, 1], outputRange: [0, 1, 1, 0] }),
                transform: [{ translateY: sweep.interpolate({
                  inputRange: [0, 1], outputRange: [-scan.bandHeight, photoHeight],
                }) }],
              }]}>
              <View style={styles.sweepLine} />
            </Animated.View>
          )}
        </View>
        <View style={styles.trialCopy}>
          <View style={[styles.statusLine, styles.trialLine]} accessibilityLiveRegion="polite">
            <Text style={[styles.statusTitle, styles.centeredText]}>{stepTitle[step.kind]}</Text>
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
          {submitting && (
            <Text style={[styles.statusHint, styles.centeredText]}>
              Đang kiểm tra dấu hiệu trên lá.
            </Text>
          )}
          {step.kind === 'review' && (
            <Text style={[styles.statusHint, styles.centeredText]}>
              Xác nhận lá chiếm phần lớn ảnh và vùng nghi bệnh nhìn rõ.
            </Text>
          )}
        </View>
      </View>
      {step.kind === 'review' && <TomatoPillButton testID="diagnosis-confirm-analyze-button" label="Xác nhận và phân tích" onPress={onConfirm} />}
      {step.kind === 'error' && (
        <StatePanel kind="error" title={step.title} message={step.message}
          actionLabel={step.retryable ? 'Thử lại' : step.retakeLabel}
          onAction={step.retryable ? onConfirm : onRetake}
          secondaryActionLabel={step.retryable ? step.retakeLabel : undefined}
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
  trialStatus: { alignItems: 'center', gap: theme.spacing.lg },
  trialPhoto: {
    width: '100%', overflow: 'hidden', backgroundColor: tg.gardenCard, borderRadius: 18,
    shadowColor: tg.warmShadow, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 1, shadowRadius: 8, elevation: 3,
  },
  photoImage: { width: '100%', height: '100%' },
  photoSweep: {
    position: 'absolute', top: 0, left: 0, right: 0, height: scan.bandHeight,
    justifyContent: 'flex-end', backgroundColor: tg.scanSweepTrail,
  },
  sweepLine: { height: 2, backgroundColor: tg.scanSweepCore },
  trialCopy: { width: '100%', alignItems: 'center', gap: theme.spacing.xs },
  trialLine: { justifyContent: 'center' },
  centeredText: { textAlign: 'center' },
  statusLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' },
  statusTitle: { fontSize: 24, lineHeight: 30, fontWeight: '700', flexShrink: 1, color: tg.ink },
  statusHint: { fontSize: 15, lineHeight: 22, color: tg.muted },
  dots: { flexDirection: 'row', marginLeft: theme.spacing.xs },
  dot: { fontSize: 24, lineHeight: 30, fontWeight: '700', color: tg.ink },
});
