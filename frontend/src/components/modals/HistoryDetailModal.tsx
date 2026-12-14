import { PrivateImage } from '@/components/common/PrivateImage';
import { DiagnosisResultDetails } from '@/components/diagnosis/DiagnosisResultDetails';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import type { DiagnosisResult } from '../../types';
import { GradCamViewer } from '../features/GradCamViewer';
interface HistoryDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  result: DiagnosisResult | null;
  onAnalyzeNew: () => void;
}
export function HistoryDetailModal({
  isOpen,
  onClose,
  result,
  onAnalyzeNew,
}: HistoryDetailModalProps) {
  if (!result) return null;
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="shrink-0 px-4 pt-4 pb-3">
          <DialogTitle>Chi tiết kết quả phân loại</DialogTitle>
          <DialogDescription>Thời điểm ghi nhận: {result.timestamp}</DialogDescription>
        </DialogHeader>
        <section
          aria-label="Nội dung kết quả"
          className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-4"
        >
          {result.isDemo && (
            <p className="mb-2 rounded-xl bg-secondary p-3 text-sm">
              Dữ liệu này được lưu cục bộ từ phiên dùng thử.
            </p>
          )}
          <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start md:gap-6">
            {result.gradcam_url ? (
              <div className="md:sticky md:top-0">
                <GradCamViewer
                  originalUrl={result.originalImageUrl}
                  heatmapUrl={result.gradcam_url}
                  overlayUrl={result.gradcam_url}
                  segmentationUrl={null}
                  detectionBoxes={null}
                  diseaseLabel={result.prediction}
                  isDemo={result.isDemo ?? false}
                />
              </div>
            ) : (
              <div className="sticky top-0 z-10 bg-popover py-2">
                <PrivateImage
                  unoptimized
                  width={640}
                  height={480}
                  src={result.originalImageUrl}
                  alt="Ảnh lá đã phân tích"
                  className="h-28 max-h-[40dvh] w-full rounded-xl bg-surface-muted object-contain sm:h-36 md:aspect-[4/3] md:h-auto md:max-h-[55dvh]"
                />
              </div>
            )}
            <div className="min-w-0 space-y-5 pt-2">
              <DiagnosisResultDetails
                diagnosis={result}
                onNavigate={onClose}
                showSavedMedicineDetails
              />
              <p className="text-xs text-muted-foreground">
                {result.isDemo ? 'Lưu trên trình duyệt' : 'Lưu trong tài khoản'}
              </p>
            </div>
          </div>
        </section>
        <div className="flex shrink-0 justify-end border-t border-border px-4 py-3">
          <Button
            onClick={() => {
              onClose();
              onAnalyzeNew();
            }}
          >
            Kiểm tra lá mới
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
