import { useState } from 'react';
import { PrivateImage } from '@/components/common/PrivateImage';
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
import { DiagnosisResultDetails } from '@/components/diagnosis/DiagnosisResultDetails';
import { ReportModal } from './ReportModal';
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
  const [isReportOpen, setIsReportOpen] = useState(false);
  if (!result) return null;
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Chi tiết kết quả phân loại</DialogTitle>
          <DialogDescription>Thời điểm ghi nhận: {result.timestamp}</DialogDescription>
        </DialogHeader>
        {result.isDemo && (
          <p className="rounded-xl bg-secondary p-3 text-sm">
            Dữ liệu này được lưu cục bộ từ phiên dùng thử.
          </p>
        )}
        <div className="grid items-start gap-6 md:grid-cols-2">
          {result.gradcam_url ? (
            <GradCamViewer
              originalUrl={result.originalImageUrl}
              heatmapUrl={result.gradcam_url}
              overlayUrl={result.gradcam_url}
              segmentationUrl={null}
              detectionBoxes={null}
              diseaseLabel={result.prediction}
              isDemo={result.isDemo ?? false}
            />
          ) : (
            <PrivateImage
              unoptimized
              width={640}
              height={480}
              src={result.originalImageUrl}
              alt="Ảnh lá đã phân tích"
              className="aspect-[4/3] w-full rounded-xl bg-surface-muted object-contain"
            />
          )}
          <div className="space-y-5">
            <DiagnosisResultDetails diagnosis={result} />
            <p className="text-xs text-muted-foreground">
              {result.isDemo ? 'Lưu trên trình duyệt' : 'Lưu trong tài khoản'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap justify-between gap-3 border-t border-border pt-4">
          <Button variant="outline" onClick={() => setIsReportOpen(true)}>
            In / lưu PDF
          </Button>
          <Button
            onClick={() => {
              onClose();
              onAnalyzeNew();
            }}
          >
            Kiểm tra lá mới
          </Button>
        </div>
        <ReportModal isOpen={isReportOpen} onClose={() => setIsReportOpen(false)} result={result} />
      </DialogContent>
    </Dialog>
  );
}
