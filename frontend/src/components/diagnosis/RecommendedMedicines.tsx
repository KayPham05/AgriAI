'use client';

import { ArrowRight, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { safeSource } from '@/features/knowledge/catalogUi';
import { catalogImageSource } from '@/lib/catalogImages';
import type { RecommendedMedicine } from '@/types';

const MIN_ZOOM = 100;
const MAX_ZOOM = 300;
const ZOOM_STEP = 50;

function resolveMedicineImage(medicine: RecommendedMedicine): string | undefined {
  if (typeof medicine.imageUrl === 'string' && medicine.imageUrl.trim() !== '') {
    return catalogImageSource(medicine.imageUrl);
  }
  return undefined;
}

function SavedMedicineDetails({ medicine }: { medicine: RecommendedMedicine }) {
  const fields = [
    { label: 'Công dụng', text: medicine.targetUse },
    { label: 'Hướng dẫn theo nhãn', text: medicine.labelDirections },
    { label: 'Cảnh báo an toàn', text: medicine.safetyWarning },
    { label: 'Tham chiếu nhãn', text: medicine.labelReference },
  ].filter(({ text }) => text.trim());
  const source = safeSource(medicine.sourceUrl);
  if (fields.length === 0 && !source) return null;

  return (
    <details className="mt-3 border-t border-border pt-2">
      <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold text-primary">
        Thông tin đã lưu
      </summary>
      <dl className="space-y-2 text-sm leading-6">
        {fields.map(({ label, text }) => (
          <div key={label}>
            <dt className="font-medium">{label}</dt>
            <dd className="whitespace-pre-wrap break-words text-muted-foreground">{text}</dd>
          </div>
        ))}
        {source && (
          <div>
            <dt className="font-medium">Nguồn tham khảo</dt>
            <dd>
              <a
                href={source}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary underline underline-offset-4"
              >
                Xem nguồn đã lưu
              </a>
            </dd>
          </div>
        )}
      </dl>
    </details>
  );
}

interface ZoomedMedicineState {
  productName: string;
  activeIngredient: string;
  src: string;
}

export function RecommendedMedicines({
  medicines,
  onNavigate,
  showSavedDetails = false,
}: {
  medicines: RecommendedMedicine[];
  onNavigate?: () => void;
  showSavedDetails?: boolean;
}) {
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const [zoomedMedicine, setZoomedMedicine] = useState<ZoomedMedicineState | null>(null);
  const [zoomPercent, setZoomPercent] = useState(MIN_ZOOM);

  if (medicines.length === 0) return null;

  const openZoom = (medicine: RecommendedMedicine, src: string) => {
    setZoomPercent(MIN_ZOOM);
    setZoomedMedicine({
      productName: medicine.productName,
      activeIngredient: medicine.activeIngredient,
      src,
    });
  };

  const closeZoom = () => {
    setZoomedMedicine(null);
    setZoomPercent(MIN_ZOOM);
  };

  return (
    <>
      <details data-result-enter className="rounded-xl border border-border bg-surface p-4">
        <summary className="cursor-pointer font-semibold text-foreground">
          Thuốc bảo vệ thực vật tham khảo
        </summary>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Đọc kỹ nhãn sản phẩm và tuân thủ liều lượng, số lần phun và thời gian cách ly ghi trên
          nhãn.
        </p>
        <ul aria-label="Thuốc bảo vệ thực vật tham khảo" className="mt-3 flex flex-col gap-3">
          {medicines.map((medicine) => {
            const imageSrc = resolveMedicineImage(medicine);
            const showThumbnail = Boolean(imageSrc && !failedImages.includes(imageSrc));
            return (
              <li
                key={`${medicine.medicineId}-${medicine.plantDiseaseId}`}
                className="rounded-card border border-border p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h5 className="font-semibold">{medicine.productName}</h5>
                    <dl className="mt-2 flex flex-col gap-2 text-sm leading-6">
                      <div>
                        <dt className="font-medium">Hoạt chất</dt>
                        <dd className="text-muted-foreground">{medicine.activeIngredient}</dd>
                      </div>
                      <div>
                        <dt className="font-medium">Công dụng</dt>
                        <dd className="line-clamp-2 text-muted-foreground">{medicine.targetUse}</dd>
                      </div>
                    </dl>
                  </div>
                  {showThumbnail && imageSrc && (
                    <button
                      type="button"
                      onClick={() => openZoom(medicine, imageSrc)}
                      aria-label={`Phóng to ảnh thuốc ${medicine.productName}`}
                      className="group relative size-20 shrink-0 overflow-hidden rounded-xl border border-border bg-surface-muted transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:size-24"
                    >
                      <Image
                        src={imageSrc}
                        alt={`Ảnh bao bì thuốc ${medicine.productName}`}
                        width={96}
                        height={96}
                        unoptimized
                        className="size-full object-contain p-1 transition-transform group-hover:scale-105"
                        onError={() =>
                          setFailedImages((prev) =>
                            prev.includes(imageSrc) ? prev : [...prev, imageSrc],
                          )
                        }
                      />
                      <span
                        aria-hidden="true"
                        className="absolute right-1 bottom-1 inline-flex size-6 items-center justify-center rounded-full border border-border bg-surface/90 text-foreground"
                      >
                        <ZoomIn className="size-3.5" />
                      </span>
                    </button>
                  )}
                </div>
                {showSavedDetails && <SavedMedicineDetails medicine={medicine} />}
                <Link
                  href={`/medicines/${encodeURIComponent(medicine.medicineId)}`}
                  onNavigate={onNavigate}
                  aria-label={`Xem chi tiết ${medicine.productName}`}
                  className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full bg-secondary px-3 text-sm font-semibold text-primary transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Xem chi tiết
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </details>

      <Dialog
        open={zoomedMedicine !== null}
        onOpenChange={(open) => {
          if (!open) closeZoom();
        }}
      >
        <DialogContent className="flex max-h-[90dvh] flex-col gap-3 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{zoomedMedicine?.productName ?? 'Ảnh thuốc bảo vệ thực vật'}</DialogTitle>
            {zoomedMedicine?.activeIngredient && (
              <DialogDescription>{zoomedMedicine.activeIngredient}</DialogDescription>
            )}
          </DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Thu nhỏ"
                disabled={zoomPercent <= MIN_ZOOM}
                onClick={() => setZoomPercent((current) => Math.max(MIN_ZOOM, current - ZOOM_STEP))}
              >
                <ZoomOut className="size-4" aria-hidden="true" />
                Thu nhỏ
              </Button>
              <span className="min-w-12 text-center text-sm font-semibold text-foreground">
                {zoomPercent}%
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Phóng to"
                disabled={zoomPercent >= MAX_ZOOM}
                onClick={() => setZoomPercent((current) => Math.min(MAX_ZOOM, current + ZOOM_STEP))}
              >
                <ZoomIn className="size-4" aria-hidden="true" />
                Phóng to
              </Button>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Đặt lại"
              disabled={zoomPercent === MIN_ZOOM}
              onClick={() => setZoomPercent(MIN_ZOOM)}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Đặt lại
            </Button>
          </div>
          {zoomedMedicine && (
            <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-border bg-surface-muted p-3">
              <div
                className={
                  zoomPercent === MIN_ZOOM
                    ? 'flex min-h-64 items-center justify-center'
                    : 'flex min-h-64 items-center'
                }
              >
                <button
                  type="button"
                  aria-label={
                    zoomPercent === MIN_ZOOM ? 'Nhấn để phóng to 200%' : 'Nhấn để thu về 100%'
                  }
                  onClick={() =>
                    setZoomPercent((current) => (current === MIN_ZOOM ? 200 : MIN_ZOOM))
                  }
                  className={`${
                    zoomPercent === MIN_ZOOM ? 'cursor-zoom-in' : 'cursor-zoom-out'
                  } m-auto block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
                  style={{ width: `${zoomPercent}%`, maxWidth: 'none' }}
                >
                  <Image
                    src={zoomedMedicine.src}
                    alt={`Ảnh phóng to thuốc ${zoomedMedicine.productName}`}
                    width={960}
                    height={960}
                    unoptimized
                    className="h-auto w-full rounded-lg object-contain"
                  />
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
