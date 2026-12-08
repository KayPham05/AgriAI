import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View,
  type LayoutRectangle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ui/ActionButton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { MediaPreview } from '@/components/ui/MediaPreview';
import { ProfilePickerSheet } from '@/components/ui/ProfilePickerSheet';
import { formatConfidencePercent, ResultConfidence, ResultSummary } from '@/components/ui/ResultSummary';
import { StatePanel } from '@/components/ui/StatePanel';
import type { SaveGuestPredictionResult } from '@/features/diagnosis/saveGuestPrediction';
import {
  resolveMedicineInfo,
  resolvePlantDiseaseInfo,
  type PredictionResult,
} from '@/features/diagnosis/submitPrediction';
import type { MutationResult } from '@/features/history/predictionDetailApi';
import type { AgriculturalProfileItem } from '@/features/profiles/fetchAgriculturalProfiles';
import { theme } from '@/theme/tokens';

export interface DiagnosisResultScreenProps {
  embedded?: boolean;
  trialPresentation?: { motionEnabled: boolean; photoOrigin: LayoutRectangle | null };
  result: PredictionResult | null;
  localImageUri?: string;
  isAuthenticated: boolean;
  profiles?: readonly AgriculturalProfileItem[];
  onAssignProfile?: (profileId: string) => Promise<MutationResult>;
  onNewDiagnosis: () => void;
  onLoginToSave?: () => void;
  onSaveGuest?: (guestToken: string) => Promise<SaveGuestPredictionResult>;
  onOpenHistory?: () => void;
  onOpenCatalogCondition?: () => void;
  onBack: () => void;
}

function isGuestExpired(expiresAt?: string | null): boolean {
  if (!expiresAt) return false;
  const parsed = new Date(expiresAt);
  return !Number.isNaN(parsed.getTime()) && parsed.getTime() <= Date.now();
}

const trialResult = theme.diagnosis.trialResult;
const revealOrder = { diagnosis: 0, symptoms: 1, confidence: 2, actions: 3 };
const revealEnd = trialResult.photoMoveDuration + revealOrder.actions * trialResult.revealStep + trialResult.revealDuration;

/** S14 diagnosis result screen with Top-K, medicine policy (raw confidence > 0.8), and Guest save flow. */
export function DiagnosisResultScreen({
  embedded = false,
  trialPresentation,
  result,
  localImageUri,
  isAuthenticated,
  profiles = [],
  onAssignProfile,
  onNewDiagnosis,
  onLoginToSave,
  onSaveGuest,
  onOpenHistory,
  onOpenCatalogCondition,
  onBack,
}: DiagnosisResultScreenProps) {
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'expired' | 'error'>('idle');
  const [assignedProfileId, setAssignedProfileId] = useState<string | null>(null);
  const [pendingExit, setPendingExit] = useState<(() => void) | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [assignBusy, setAssignBusy] = useState(false);
  const [assignError, setAssignError] = useState<string>();
  const [reveal] = useState(() => new Animated.Value(0));
  const resultPhoto = useRef<ComponentRef<typeof View>>(null);
  const [photoTarget, setPhotoTarget] = useState<LayoutRectangle | null>(null);
  const { fontScale, height, width } = useWindowDimensions();
  const animateResult = trialPresentation?.motionEnabled === true;
  const photoOrigin = animateResult ? trialPresentation.photoOrigin : null;
  const waitingForPhoto = Boolean(photoOrigin && !photoTarget);
  const resultId = result?.id;

  useEffect(() => {
    if (!waitingForPhoto) return;
    const timeout = setTimeout(() => {
      setPhotoTarget((target) => target ?? { x: 0, y: 0, width: 0, height: 0 });
    }, trialResult.photoMeasureTimeout);
    return () => clearTimeout(timeout);
  }, [waitingForPhoto]);

  useEffect(() => {
    if (!animateResult || !resultId || waitingForPhoto) return;
    reveal.setValue(0);
    const animation = Animated.timing(reveal, {
      toValue: revealEnd, duration: revealEnd, easing: Easing.linear, useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [animateResult, resultId, reveal, waitingForPhoto]);

  function measureResultPhoto() {
    if (!waitingForPhoto) return;
    resultPhoto.current?.measureInWindow((x, y, width, height) => {
      setPhotoTarget((target) => target ?? { x, y, width, height });
    });
  }

  function photoMotionStyle() {
    if (waitingForPhoto) return styles.measuringPhoto;
    if (!photoOrigin || !photoTarget || photoTarget.width <= 0) return undefined;
    const fromCenterX = photoOrigin.x + photoOrigin.width / 2;
    const fromCenterY = photoOrigin.y + photoOrigin.height / 2;
    const targetCenterX = photoTarget.x + photoTarget.width / 2;
    const targetCenterY = photoTarget.y + photoTarget.height / 2;
    const frame = [0, trialResult.photoMoveDuration];
    return {
      transform: [
        { translateX: reveal.interpolate({ inputRange: frame, outputRange: [fromCenterX - targetCenterX, 0], extrapolate: 'clamp' }) },
        { translateY: reveal.interpolate({ inputRange: frame, outputRange: [fromCenterY - targetCenterY, 0], extrapolate: 'clamp' }) },
        { scale: reveal.interpolate({ inputRange: frame, outputRange: [photoOrigin.width / photoTarget.width, 1], extrapolate: 'clamp' }) },
      ],
    };
  }

  function revealStyle(stage: number) {
    if (!animateResult) return undefined;
    const start = trialResult.photoMoveDuration + stage * trialResult.revealStep;
    const inputRange = [start, start + trialResult.revealDuration];
    return {
      opacity: reveal.interpolate({ inputRange, outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [{ translateY: reveal.interpolate({
        inputRange, outputRange: [trialResult.revealDistance, 0], extrapolate: 'clamp',
      }) }],
    };
  }

  if (!result) {
    return (
      <SafeAreaView edges={embedded ? ['bottom'] : ['top', 'bottom']} style={styles.screen}>
        <View style={styles.body}>
          <StatePanel
            kind="empty"
            title="Chưa có kết quả chẩn đoán"
            message="Hãy chọn hoặc chụp một ảnh lá để bắt đầu."
            actionLabel="Chẩn đoán mới"
            onAction={onNewDiagnosis}
          />
        </View>
      </SafeAreaView>
    );
  }

  const pd = resolvePlantDiseaseInfo(result.predictedPlantDisease);
  const plantName = pd.plantName;
  const diseaseName = pd.diseaseName;
  const lowConfidenceWarning = result.confidence <= 0.8 || Boolean(result.warning);
  const allowMedicines = result.confidence > 0.8 && !result.warning && result.recommendedMedicines.length > 0;
  const guestExpired = saveStatus === 'expired' || isGuestExpired(result.guestExpiresAt);
  const currentProfileId = assignedProfileId ?? result.agriculturalProfileId ?? null;
  const shouldPromptProfileOnExit = isAuthenticated && !currentProfileId && Boolean(onAssignProfile);
  const showTrialLogin = Boolean(trialPresentation && result.guestToken && !guestExpired && !isAuthenticated && onLoginToSave);
  const pinTrialActions = Boolean(trialPresentation && fontScale <= 1.4 && height >= 520);

  function requestExit(exitAction: () => void) {
    if (shouldPromptProfileOnExit) {
      setAssignError(undefined);
      setPendingExit(() => exitAction);
      return;
    }
    exitAction();
  }

  function dismissPromptAndExit() {
    const exit = pendingExit;
    setPickerVisible(false);
    setPendingExit(null);
    setAssignError(undefined);
    exit?.();
  }

  async function handleSelectProfile(profileId: string | null) {
    if (!profileId) {
      dismissPromptAndExit();
      return;
    }
    if (!onAssignProfile || assignBusy) return;
    setAssignBusy(true);
    setAssignError(undefined);
    const res = await onAssignProfile(profileId);
    setAssignBusy(false);
    if (res.kind === 'ok') {
      setAssignedProfileId(profileId);
      const exit = pendingExit;
      setPickerVisible(false);
      setPendingExit(null);
      exit?.();
    } else {
      setPickerVisible(false);
      setAssignError('Chưa thể lưu vào hồ sơ lúc này. Vui lòng thử lại.');
    }
  }

  async function handleSaveGuest() {
    if (!result?.guestToken || !onSaveGuest || saveStatus === 'saving' || saveStatus === 'saved') return;
    setSaveStatus('saving');
    const outcome = await onSaveGuest(result.guestToken);
    if (outcome.kind === 'saved') setSaveStatus('saved');
    else if (outcome.kind === 'expired') setSaveStatus('expired');
    else setSaveStatus('error');
  }

  const resultActions = (
    <Animated.View style={[styles.actions, revealStyle(revealOrder.actions)]}>
      {showTrialLogin && <ActionButton label="Đăng nhập để lưu" variant="secondary" onPress={onLoginToSave} />}
      <ActionButton label="Chẩn đoán mới" variant={trialPresentation ? 'primary' : 'secondary'}
        onPress={() => requestExit(onNewDiagnosis)} />
    </Animated.View>
  );

  return (
    <SafeAreaView testID={trialPresentation ? 'trial-result-inline' : undefined}
      edges={embedded ? ['bottom'] : ['top', 'bottom']} style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={embedded ? 'Đóng kết quả' : 'Quay lại'}
          onPress={() => requestExit(onBack)} style={styles.backBtn}>
          <Text style={styles.backText}>{embedded ? 'Đóng' : '← Quay lại'}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>{trialPresentation ? 'Kết quả quét' : 'Kết quả'}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.content}>
          <View ref={resultPhoto} collapsable={false} onLayout={measureResultPhoto}
            style={trialPresentation && [styles.trialPhoto, {
              width: (Math.min(width, theme.layout.compactWidth) - theme.spacing.gutter * 2) * trialResult.photoScale,
            }]}>
            <Animated.View style={photoMotionStyle()}>
              <MediaPreview status={localImageUri ? 'ready' : 'error'} uri={localImageUri}
                accessibilityLabel={`Ảnh kết quả: ${diseaseName}`} />
            </Animated.View>
          </View>

          {trialPresentation ? (
            <>
              <Animated.View style={[styles.trialSection, revealStyle(revealOrder.diagnosis)]}>
                <Text style={styles.caption}>{plantName ? `Tình trạng dự đoán · ${plantName}` : 'Tình trạng dự đoán'}</Text>
                <Text accessibilityRole="header" style={styles.trialTitle}>{diseaseName || 'Chưa xác định tình trạng'}</Text>
              </Animated.View>
              {pd.symptoms && (
                <Animated.View style={[styles.trialSection, revealStyle(revealOrder.symptoms)]}>
                  <Text accessibilityRole="header" style={styles.trialSectionTitle}>Dấu hiệu trên lá</Text>
                  <Text style={styles.bodyText}>{pd.symptoms}</Text>
                </Animated.View>
              )}
              <Animated.View style={revealStyle(revealOrder.confidence)}>
                <ResultConfidence inline confidence={result.confidence} lowConfidenceWarning={lowConfidenceWarning}
                  informationPending={result.informationPending} />
              </Animated.View>
            </>
          ) : (
            <ResultSummary plantName={plantName} conditionName={diseaseName} confidence={result.confidence}
              lowConfidenceWarning={lowConfidenceWarning} informationPending={result.informationPending} />
          )}

          {onOpenCatalogCondition && <ActionButton label="Xem chi tiết tình trạng" variant="secondary" onPress={onOpenCatalogCondition} />}

          {result.predictionDetails.length > 0 && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.cardTitle}>Top-K nhận diện</Text>
              {result.predictionDetails.map((detail, idx) => {
                const detailInfo = resolvePlantDiseaseInfo(detail.plantDisease);
                const label = detailInfo.diseaseName || detail.className;
                return (
                  <Text key={`${detail.classIndex}-${idx}`} style={styles.bodyText}>
                    {`${idx + 1}. ${label} (${formatConfidencePercent(detail.confidence)})`}
                  </Text>
                );
              })}
            </View>
          )}

          {(pd.description || (!trialPresentation && pd.symptoms) || pd.careInstructions || pd.prevention) && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.cardTitle}>Thông tin & Hướng chăm sóc</Text>
              {pd.description && <Text style={styles.bodyText}>{pd.description}</Text>}
              {!trialPresentation && pd.symptoms && <Text style={styles.bodyText}>{`Triệu chứng: ${pd.symptoms}`}</Text>}
              {pd.careInstructions && <Text style={styles.bodyText}>{`Chăm sóc: ${pd.careInstructions}`}</Text>}
              {pd.prevention && <Text style={styles.bodyText}>{`Phòng ngừa: ${pd.prevention}`}</Text>}
            </View>
          )}

          {allowMedicines && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.cardTitle}>Thuốc tham khảo</Text>
              {result.recommendedMedicines.map((item, idx) => {
                const med = resolveMedicineInfo(item, idx);
                return (
                  <View key={med.key} style={styles.medItem}>
                    <Text style={styles.medName}>{med.name}</Text>
                    {med.activeIngredient && <Text style={styles.caption}>{`Hoạt chất: ${med.activeIngredient}`}</Text>}
                    {med.usageInstructions && <Text style={styles.bodyText}>{med.usageInstructions}</Text>}
                    {med.warnings && <Text style={styles.caption}>{`Lưu ý: ${med.warnings}`}</Text>}
                    {med.source && <Text style={styles.caption}>{`Nguồn: ${med.source}`}</Text>}
                  </View>
                );
              })}
            </View>
          )}

          {result.guestToken && !showTrialLogin && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.cardTitle}>Lưu kết quả lượt khách</Text>
              {guestExpired ? (
                <StatePanel
                  kind="error"
                  title="Kết quả khách đã hết hạn lưu"
                  message="Kết quả khách này đã hết thời hạn lưu vào tài khoản."
                  actionLabel="Chẩn đoán lại"
                  onAction={onNewDiagnosis}
                />
              ) : saveStatus === 'saved' ? (
                <StatePanel
                  kind="empty"
                  title="Đã lưu vào lịch sử"
                  message="Kết quả đã được lưu vào tài khoản của bạn."
                  actionLabel={onOpenHistory ? 'Xem lịch sử' : undefined}
                  onAction={onOpenHistory}
                />
              ) : isAuthenticated ? (
                <>
                  <Text style={styles.bodyText}>Lưu kết quả này vào lịch sử tài khoản mà không cần phân tích lại.</Text>
                  {saveStatus === 'error' && (
                    <Text accessibilityRole="alert" style={styles.errorText}>Chưa thể lưu kết quả lúc này. Vui lòng thử lại.</Text>
                  )}
                  <ActionButton
                    label="Lưu kết quả"
                    busy={saveStatus === 'saving'}
                    onPress={() => void handleSaveGuest()}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.bodyText}>Đăng nhập để lưu kết quả này vào lịch sử của bạn.</Text>
                  <ActionButton label="Đăng nhập để lưu" onPress={onLoginToSave} />
                </>
              )}
            </View>
          )}

          {!pinTrialActions && resultActions}
        </View>
      </ScrollView>

      {pinTrialActions && <View style={styles.trialFooter}>{resultActions}</View>}

      {shouldPromptProfileOnExit && (
        <>
          <ConfirmDialog
            visible={pendingExit !== null && !pickerVisible}
            title="Lưu vào hồ sơ nông nghiệp?"
            message="Kết quả chẩn đoán này chưa được gắn vào hồ sơ nào. Bạn có muốn chọn hồ sơ để lưu lại không?"
            confirmLabel="Chọn hồ sơ"
            cancelLabel="Thoát không lưu"
            busy={assignBusy}
            error={assignError}
            onConfirm={() => setPickerVisible(true)}
            onCancel={dismissPromptAndExit}
          />
          <ProfilePickerSheet
            visible={pickerVisible}
            profiles={profiles}
            selectedProfileId={currentProfileId}
            onSelect={(id) => void handleSelectProfile(id)}
            onClose={() => setPickerVisible(false)}
          />
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control,
    paddingHorizontal: theme.spacing.gutter, paddingVertical: theme.spacing.sm,
  },
  backBtn: { minHeight: theme.layout.touchMin, justifyContent: 'center' },
  backText: { ...theme.typography.label, color: theme.colors.text },
  headerTitle: { ...theme.typography.subtitle, color: theme.colors.text, flexShrink: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: theme.spacing.gutter, paddingBottom: theme.spacing.xl },
  content: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', gap: theme.spacing.md },
  trialTitle: { ...theme.typography.headerTitle, color: theme.colors.text },
  trialPhoto: { alignSelf: 'center', zIndex: 1 },
  measuringPhoto: { opacity: 0 },
  trialSection: { gap: theme.spacing.xs },
  trialSectionTitle: { ...theme.typography.bodyStrong, color: theme.colors.text },
  trialFooter: { paddingHorizontal: theme.spacing.gutter, paddingVertical: theme.spacing.sm },
  actions: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', gap: theme.spacing.sm },
  body: { flex: 1, padding: theme.spacing.gutter, justifyContent: 'center' },
  card: {
    backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1,
    borderRadius: theme.radius.card, padding: theme.spacing.md, gap: theme.spacing.sm,
  },
  cardTitle: { ...theme.typography.subtitle, color: theme.colors.text },
  bodyText: { ...theme.typography.body, color: theme.colors.text },
  caption: { ...theme.typography.caption, color: theme.colors.textMuted },
  errorText: { ...theme.typography.caption, color: theme.colors.error },
  medItem: { gap: theme.spacing.xs, paddingTop: theme.spacing.xs, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border },
  medName: { ...theme.typography.bodyStrong, color: theme.colors.text },
});
