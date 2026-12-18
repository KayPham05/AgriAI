import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ImageSourcePropType } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { MediaPreview } from '@/components/ui/MediaPreview';
import { ProfilePickerSheet } from '@/components/ui/ProfilePickerSheet';
import { formatConfidencePercent } from '@/components/ui/ResultSummary';
import { StatePanel } from '@/components/ui/StatePanel';
import {
  formatPredictionTimestamp,
  resolveMedicineInfo,
  resolvePlantDiseaseInfo,
  type PredictionResult,
} from '@/features/diagnosis/submitPrediction';
import type { MutationResult } from '@/features/history/predictionDetailApi';
import type { AgriculturalProfileItem } from '@/features/profiles/fetchAgriculturalProfiles';
import { useHistoryFonts } from '@/features/history/useHistoryFonts';
import { TomatoPillButton } from '@/components/ui/TomatoPillButton';
import { DiagnosisResultCard } from '@/features/diagnosis/screens/DiagnosisResultCard';
import { getSymptomPreview, ResultSymptomPreview } from '@/features/diagnosis/screens/ResultSymptomPreview';
import { ResultDisclosure } from '@/features/diagnosis/screens/ResultDisclosure';
import { theme } from '@/theme/tokens';

export interface PredictionDetailScreenProps {
  detail: PredictionResult | null;
  loading?: boolean;
  notFound?: boolean;
  error?: string;
  imageUrl?: string;
  imageSource?: ImageSourcePropType;
  imageStatus?: 'ready' | 'loading' | 'expired' | 'error';
  profiles?: readonly AgriculturalProfileItem[];
  onRetry?: () => void;
  onAssignProfile?: (profileId: string | null) => Promise<MutationResult>;
  onDelete?: () => Promise<MutationResult>;
  onDeleted?: () => void;
  onBack: () => void;
  onDiagnose?: () => void;
  onOpenReference?: (category: 'diseases' | 'medicines', id: string) => void;
}

/** S16 historical prediction snapshot screen with profile attach/remove and delete confirmation. */
export function PredictionDetailScreen({
  detail,
  loading = false,
  notFound = false,
  error,
  imageUrl,
  imageSource,
  imageStatus,
  profiles = [],
  onRetry,
  onAssignProfile,
  onDelete,
  onDeleted,
  onBack,
  onDiagnose,
  onOpenReference,
}: PredictionDetailScreenProps) {
  const { fontScale, height } = useWindowDimensions();
  const showDiagnose = Boolean(detail && !loading && !notFound && !error && onDiagnose);
  const pinDiagnose = fontScale <= 1.4 && height >= 520;
  const fontsReady = useHistoryFonts();
  const headingFont = fontsReady ? styles.headingFont : undefined;
  const [pickerVisible, setPickerVisible] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  const [profileBusy, setProfileBusy] = useState(false);

  const attachedProfile = profiles.find((p) => p.id === detail?.agriculturalProfileId);
  const pd = detail ? resolvePlantDiseaseInfo(detail.predictedPlantDisease) : null;
  const diseaseId = detail?.predictedPlantDisease?.diseaseId?.trim();
  const symptom = pd?.symptoms;
  const preview = getSymptomPreview(symptom);
  const allowMedicines = Boolean(
    detail && detail.confidence > 0.8 && !detail.warning && detail.recommendedMedicines.length > 0,
  );
  const isExpired =
    imageStatus === 'expired' ||
    Boolean(detail?.images.length && detail.images.every((img) => img.isExpired));

  async function handleConfirmDelete() {
    if (!onDelete || deleting) return;
    setDeleting(true);
    setDeleteError(undefined);
    const res = await onDelete();
    setDeleting(false);
    if (res.kind === 'ok') {
      setDeleteVisible(false);
      onDeleted?.();
    } else {
      setDeleteError('Chưa thể xóa kết quả lúc này. Vui lòng thử lại.');
    }
  }

  async function handleProfileSelect(nextId: string | null) {
    if (!onAssignProfile || profileBusy) return;
    setProfileBusy(true);
    await onAssignProfile(nextId);
    setProfileBusy(false);
  }

  return (
    <SafeAreaView testID="prediction-detail-screen" edges={['top', 'bottom']} style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          testID="prediction-detail-back-button"
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          hitSlop={8}
          onPress={onBack}
          style={({ pressed }) => [styles.backBtn, pressed && styles.backPressed]}
        >
          <Image source={require('../../../../assets/login/back.png')} accessible={false} style={styles.backIcon} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>Kết quả chẩn đoán</Text>
        {detail && onDelete && (
          <Pressable
            testID="prediction-detail-delete-button"
            accessibilityRole="button"
            accessibilityLabel="Xóa"
            onPress={() => setDeleteVisible(true)}
            style={styles.deleteBtn}
          >
            <Text style={styles.deleteText}>Xóa</Text>
          </Pressable>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.content}>
          {loading ? (
            <StatePanel kind="loading" title="Đang tải chi tiết" message="Vui lòng đợi trong giây lát." />
          ) : notFound ? (
            <StatePanel
              kind="error"
              title="Không tìm thấy kết quả"
              message="Kết quả không tồn tại hoặc bạn không có quyền xem."
              actionLabel="Quay lại"
              onAction={onBack}
            />
          ) : error || !detail ? (
            <StatePanel
              kind="error"
              title="Không tải được chi tiết"
              message={error ?? 'Vui lòng thử lại.'}
              actionLabel={onRetry ? 'Thử lại' : undefined}
              onAction={onRetry}
            />
          ) : (
            <>
              <View>
                <MediaPreview resultBanner
                  status={isExpired ? 'expired' : imageStatus ?? (imageUrl || imageSource ? 'ready' : 'error')}
                  uri={imageUrl}
                  source={imageSource}
                  accessibilityLabel={`Ảnh lịch sử: ${pd?.diseaseName ?? ''}`}
                />
              </View>
              <DiagnosisResultCard plantName={pd?.plantName} diseaseName={pd?.diseaseName}
                confidence={detail.confidence} lowConfidenceWarning={detail.confidence <= 0.8 || Boolean(detail.warning)}
                informationPending={detail.informationPending} snapshot={detail.hasHistoricalSnapshot} />
              {preview && <ResultSymptomPreview text={preview} start={0} />}
              {diseaseId && onOpenReference && (
                <TomatoPillButton label="Xem chi tiết bệnh" variant="secondary"
                  onPress={() => onOpenReference('diseases', diseaseId)} />
              )}

              {pd?.description && (
                <ResultDisclosure title="Tổng quan">
                  <Text style={styles.bodyText}>{pd.description}</Text>
                </ResultDisclosure>
              )}
              {symptom && symptom !== preview && (
                <ResultDisclosure title="Xem đầy đủ dấu hiệu">
                  <Text style={styles.bodyText}>{symptom}</Text>
                </ResultDisclosure>
              )}
              {pd?.careInstructions && (
                <ResultDisclosure title="Hướng chăm sóc">
                  <Text style={styles.bodyText}>{pd.careInstructions}</Text>
                </ResultDisclosure>
              )}
              {pd?.prevention && (
                <ResultDisclosure title="Phòng ngừa">
                  <Text style={styles.bodyText}>{pd.prevention}</Text>
                </ResultDisclosure>
              )}

              {detail.predictionDetails.length > 0 && (
                <ResultDisclosure title="Các khả năng khác">
                  {detail.predictionDetails.map((item, idx) => {
                    const itemInfo = resolvePlantDiseaseInfo(item.plantDisease);
                    const label = itemInfo.diseaseName || item.className;
                    return (
                      <Text key={`${item.classIndex}-${idx}`} style={styles.bodyText}>
                        {`${idx + 1}. ${label} (${formatConfidencePercent(item.confidence)})`}
                      </Text>
                    );
                  })}
                </ResultDisclosure>
              )}

              {allowMedicines && (
                <ResultDisclosure title="Thuốc tham khảo">
                  {detail.recommendedMedicines.map((item, idx) => {
                    const med = resolveMedicineInfo(item, idx);
                    const medicineId = item.medicineId?.trim();
                    const openMedicine = medicineId && onOpenReference
                      ? () => onOpenReference('medicines', medicineId)
                      : undefined;
                    return (
                      <View key={med.key} style={styles.medItem}>
                        <Text style={styles.medName}>{med.name}</Text>
                        {med.activeIngredient && <Text style={styles.caption}>{`Hoạt chất: ${med.activeIngredient}`}</Text>}
                        {!openMedicine && med.usageInstructions && <Text style={styles.bodyText}>{med.usageInstructions}</Text>}
                        {med.warnings && <Text style={styles.caption}>{`Lưu ý: ${med.warnings}`}</Text>}
                        {!openMedicine && med.source && <Text style={styles.caption}>{`Nguồn: ${med.source}`}</Text>}
                        {openMedicine && <TomatoPillButton label={`Xem chi tiết ${med.name}`} variant="secondary" onPress={openMedicine} />}
                      </View>
                    );
                  })}
                </ResultDisclosure>
              )}

              <Text style={styles.caption}>{formatPredictionTimestamp(detail.createdAt)}</Text>
              <View style={styles.card}>
                <Text accessibilityRole="header" style={[styles.cardTitle, headingFont]}>Hồ sơ nông nghiệp gắn kèm</Text>
                <Text style={styles.bodyText}>
                  {attachedProfile ? attachedProfile.name : 'Chưa gắn hồ sơ'}
                </Text>
                {onAssignProfile && (
                  <TomatoPillButton tone="result"
                    label={attachedProfile ? 'Đổi hoặc gỡ hồ sơ' : 'Gắn hồ sơ'}
                    variant="secondary"
                    busy={profileBusy}
                    onPress={() => setPickerVisible(true)}
                  />
                )}
              </View>
              {showDiagnose && !pinDiagnose && <TomatoPillButton tone="result" label="Chẩn đoán mới" icon={require('../../../../assets/shell/camera.png')} onPress={onDiagnose} />}
            </>
          )}
        </View>
      </ScrollView>

      {showDiagnose && pinDiagnose && (
        <View style={styles.footer}>
          <TomatoPillButton tone="result" label="Chẩn đoán mới" icon={require('../../../../assets/shell/camera.png')} onPress={onDiagnose} />
        </View>
      )}

      {detail && onAssignProfile && (
        <ProfilePickerSheet
          visible={pickerVisible}
          profiles={profiles}
          selectedProfileId={detail.agriculturalProfileId ?? null}
          onSelect={(id) => void handleProfileSelect(id)}
          onClose={() => setPickerVisible(false)}
        />
      )}

      <ConfirmDialog
        visible={deleteVisible}
        title="Xóa kết quả chẩn đoán"
        message="Kết quả sẽ được ẩn khỏi lịch sử. Bạn có 6 giây để hoàn tác trước khi kết quả bị xóa."
        confirmLabel="Xóa kết quả"
        destructive
        busy={deleting}
        error={deleteError}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          setDeleteError(undefined);
          setDeleteVisible(false);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm,
  },
  backBtn: {
    width: 40, height: 44, marginLeft: -8, borderRadius: theme.radius.pill,
    alignItems: 'center', justifyContent: 'center',
  },
  backPressed: { opacity: 0.7 },
  backIcon: { width: 24, height: 24, tintColor: theme.colors.text },
  headerTitle: { ...theme.typography.subtitle, fontSize: 20, lineHeight: 26, color: theme.colors.text, flex: 1 },
  deleteBtn: { minWidth: 48, minHeight: theme.layout.touchMin, justifyContent: 'center', alignItems: 'flex-end' },
  deleteText: { ...theme.typography.label, color: theme.colors.error },
  scrollContent: { flexGrow: 1, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.xl },
  footer: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm,
    width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center' },
  content: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', gap: theme.spacing.md },
  headingFont: { fontFamily: 'SourceSansSemiBold', fontWeight: 'normal' },
  card: {
    backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1,
    borderRadius: theme.radius.card, padding: theme.spacing.md, gap: theme.spacing.sm,
  },
  cardTitle: { ...theme.typography.subtitle, color: theme.colors.text },
  bodyText: { ...theme.typography.body, color: theme.colors.text },
  caption: { ...theme.typography.caption, color: theme.colors.textMuted },
  medItem: { gap: theme.spacing.xs, paddingTop: theme.spacing.xs, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border },
  medName: { ...theme.typography.bodyStrong, color: theme.colors.text },
});
