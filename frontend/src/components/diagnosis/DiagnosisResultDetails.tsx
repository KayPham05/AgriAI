import Link from 'next/link';
import { getDetailPath } from '@/lib/appRoutes';
import type { DiagnosisResult } from '@/types';
import { PredictionComparison } from './PredictionComparison';
import { RecommendedMedicines } from './RecommendedMedicines';

export function DiagnosisResultDetails({
  diagnosis,
  disease = diagnosis.diseaseGuidance,
  onNavigate,
  showSavedMedicineDetails = false,
}: {
  diagnosis: DiagnosisResult;
  disease?: DiagnosisResult['diseaseGuidance'];
  onNavigate?: () => void;
  showSavedMedicineDetails?: boolean;
}) {
  // A healthy leaf needs no treatment advice or medicine, only care guidance in the knowledge base.
  const isHealthy = diagnosis.isHealthy === true;
  const diseaseHref = diagnosis.diseaseId ? getDetailPath('diseases', diagnosis.diseaseId) : null;
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div
        data-result-enter
        data-confidence-tone={diagnosis.confidence >= 0.8 ? 'high' : 'low'}
        className="rounded-[20px] bg-(--tomari-result) p-5 text-(--tomari-result-ink)"
      >
        <p className="text-sm font-medium">Bệnh dự đoán · {diagnosis.plant}</p>
        <h3 className="mt-1 text-3xl font-semibold tracking-tight">{diagnosis.prediction}</h3>
        {diagnosis.scientificName && (
          <p className="mt-1 text-sm italic">{diagnosis.scientificName}</p>
        )}
        <div className="mt-4 flex items-baseline justify-between gap-4">
          <p className="text-sm">Độ tin cậy mô hình</p>
          <p className="text-3xl font-semibold tabular-nums text-(--tomari-result-score)">
            {(diagnosis.confidence * 100).toFixed(1)}%
          </p>
        </div>
        <p className="mt-3 text-xs leading-5 opacity-90">
          Mức độ mô hình nghiêng về lớp dự đoán này, không phải tỷ lệ chắc chắn cây mắc bệnh.
        </p>
      </div>
      <div data-result-enter className="rounded-[14px] bg-(--tomari-signs) p-4">
        <h4 className="font-semibold text-(--tomari-result-ink)">Triệu chứng nhận diện</h4>
        <p className="mt-1.5 whitespace-pre-line text-sm leading-6 text-foreground">
          {disease?.symptoms?.trim() || 'Chưa có triệu chứng trong cẩm nang.'}
        </p>
      </div>
      <PredictionComparison predictions={diagnosis.top_predictions} />
      {disease?.description?.trim() && (
        <details open data-result-enter className="rounded-xl border border-border bg-surface p-4">
          <summary className="cursor-pointer font-semibold text-foreground">Tổng quan</summary>
          <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">
            {disease.description.trim()}
          </p>
        </details>
      )}
      {!isHealthy && (
        <details data-result-enter className="rounded-xl border border-border bg-surface p-4">
          <summary className="cursor-pointer font-semibold text-foreground">
            <h4 className="inline font-semibold text-foreground">Khuyến nghị xử lý</h4>
          </summary>
          <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">
            {disease?.treatment?.trim() || 'Chưa có khuyến nghị xử lý trong cẩm nang.'}
          </p>
        </details>
      )}
      {!isHealthy && (
        <RecommendedMedicines
          medicines={diagnosis.recommendedMedicines ?? []}
          showSavedDetails={showSavedMedicineDetails}
          onNavigate={onNavigate}
        />
      )}
      {diseaseHref && (
        <p data-result-enter className="text-sm leading-6">
          <Link
            href={diseaseHref}
            onNavigate={onNavigate}
            className="font-medium text-primary underline underline-offset-4"
          >
            Xem chi tiết về {diagnosis.prediction}
          </Link>
        </p>
      )}
      <p data-result-enter className="text-sm leading-6 text-muted-foreground">
        {isHealthy
          ? 'Kết quả hỗ trợ tham khảo cho lá trong ảnh; hãy theo dõi định kỳ các lá khác trên cây và ruộng.'
          : 'Kết quả hỗ trợ tham khảo; hãy kết hợp quan sát thực địa và tư vấn chuyên gia khi bệnh lan rộng.'}
      </p>
    </div>
  );
}
