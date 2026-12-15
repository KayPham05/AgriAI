import type { PredictionResponse } from '@/services/predictionApi';
import { Activity, AlertCircle, BrainCircuit, RefreshCw, ScanEye, Upload } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PrivateImage } from '@/components/common/PrivateImage';
import { AnalysisIssueNotice, type AnalysisIssueNoticeProps } from './AnalysisIssueNotice';
import { PredictionComparison } from './PredictionComparison';
import { DiagnosisResultDetails } from './DiagnosisResultDetails';

interface AnalysisResultCardProps extends Omit<AnalysisIssueNoticeProps, 'issue'> {
  analysisResult: PredictionResponse | null;
  isLoading: boolean;
  hasImage?: boolean;
  isUploading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  issue?: AnalysisIssueNoticeProps['issue'] | null;
  showComparison?: boolean;
  previewUrl?: string | null;
  previewAlt?: string;
}

export function AnalysisResultCard({
  analysisResult,
  isLoading,
  hasImage = false,
  isUploading = false,
  error,
  onRetry,
  issue,
  showComparison = false,
  onChooseImage,
  onChooseSample,
  onShowSupported,
  onViewComparison,
  previewUrl,
  previewAlt = 'Ảnh xem trước: lá cây',
}: AnalysisResultCardProps) {
  const preview = previewUrl && (
    <PrivateImage
      src={previewUrl}
      alt={previewAlt}
      width={640}
      height={480}
      className="aspect-[4/3] w-full rounded-xl object-contain"
    />
  );
  return (
    <section aria-label="Kết quả phân tích" aria-live="polite" aria-busy={isLoading}>
      <Card className="gap-0 rounded-card border border-border py-0 shadow-sm ring-0">
        <div aria-hidden="true" className="h-1 bg-linear-to-r from-primary to-accent" />
        <CardHeader className="border-b border-border p-6">
          <CardTitle>
            <h2 className="flex items-start gap-3 text-lg font-semibold leading-7">
              <Activity aria-hidden="true" className="mt-1 size-5 shrink-0 text-primary" />
              Kết quả phân tích & Đối chiếu
            </h2>
          </CardTitle>
          <CardDescription className="mt-1 leading-6">
            Phân bổ xác suất Softmax Top-3, triệu chứng nhận diện và khuyến nghị xử lý
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5 sm:p-6">
          {isLoading ? (
            <div
              role="status"
              className="flex min-h-80 flex-col justify-center rounded-card border border-border bg-surface-muted/50 p-6"
            >
              <p data-result-enter className="font-semibold text-primary">
                {isUploading ? 'Đang tải ảnh lên...' : 'Đang phân loại ảnh lá...'}
              </p>
              <p data-result-enter className="mt-2 text-sm leading-6 text-muted-foreground">
                Vui lòng giữ trang mở trong giây lát.
              </p>
              <div
                data-result-enter
                className="mt-8 flex flex-col gap-5 border-y border-border py-5"
              >
                <p className="flex items-center gap-3 text-sm font-medium">
                  <Upload aria-hidden="true" className="size-5 shrink-0 text-primary" />
                  {isUploading ? 'Ảnh đang được tải lên' : 'Đã tải ảnh lên'}
                </p>
                <p className="flex items-center gap-3 text-sm font-medium">
                  <BrainCircuit aria-hidden="true" className="size-5 shrink-0 text-primary" />
                  {isUploading ? 'Phân loại sau khi tải xong' : 'Đang đối chiếu lớp dự đoán'}
                </p>
              </div>
            </div>
          ) : issue ? (
            <div className="flex flex-col gap-5">
              {preview}
              <AnalysisIssueNotice
                issue={issue}
                onChooseImage={onChooseImage}
                onChooseSample={onChooseSample}
                onShowSupported={onShowSupported}
                onRetry={onRetry}
                onViewComparison={analysisResult && !showComparison ? onViewComparison : undefined}
              />
              {issue.code === 'LOW_CONFIDENCE_SOFTMAX' && showComparison && analysisResult && (
                <PredictionComparison predictions={analysisResult.diagnosis.top_predictions} />
              )}
            </div>
          ) : error ? (
            <div role="alert" data-result-enter className="flex flex-col items-start gap-4">
              <p className="flex items-center gap-2 font-semibold text-destructive">
                <AlertCircle aria-hidden="true" className="size-5" />
                Không thể hoàn tất
              </p>
              <p className="text-sm leading-6">{error}</p>
              {onRetry && (
                <Button variant="outline" onClick={onRetry}>
                  <RefreshCw data-icon="inline-start" />
                  Thử lại
                </Button>
              )}
            </div>
          ) : analysisResult ? (
            <div className="flex flex-col gap-5">
              {preview}
              <DiagnosisResultDetails
                diagnosis={analysisResult.diagnosis}
                disease={analysisResult.dto.predictedPlantDisease.disease}
              />
            </div>
          ) : hasImage ? (
            <div data-result-enter className="space-y-5">
              <h3 className="text-2xl font-semibold text-foreground">
                Kiểm tra trước khi phân tích
              </h3>
              <ul className="space-y-4">
                {[
                  'Chiếc lá nằm trọn trong ảnh',
                  'Vùng có đốm được lấy nét',
                  'Ánh sáng đủ để thấy màu lá',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-3 text-base text-foreground">
                    <span
                      aria-hidden="true"
                      className="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-sm font-bold text-primary"
                    >
                      ✓
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-muted-foreground">JPG, PNG hoặc WEBP · tối đa 15 MB</p>
            </div>
          ) : (
            <div
              className="flex min-h-80 flex-col items-center justify-center rounded-card border border-border bg-surface-muted/50 px-5 py-10 text-center"
              data-result-enter
            >
              <span className="grid size-14 place-items-center rounded-card border border-border bg-surface text-primary shadow-sm">
                <ScanEye aria-hidden="true" className="size-7" />
              </span>
              <h3 className="mt-5 text-lg font-semibold leading-7">
                Kết quả chẩn đoán sẽ xuất hiện tại đây
              </h3>
              <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
                Nhấn nút <strong className="font-semibold text-foreground">Phân tích ngay</strong> ở
                cột bên trái để mô hình quét bề mặt lá và xuất bảng đối chiếu độ tin cậy.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
