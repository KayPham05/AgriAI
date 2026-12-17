'use client';

import { HomeLandingHero } from '@/components/home/HomeLandingHero';
import { AndroidDownload } from '@/components/home/AndroidDownload';
import { HomePlantGuide } from '@/components/home/HomePlantGuide';
import type { DiagnosisResult, NavigationTab, Plant } from '@/types';

import { Button } from '@/components/ui/button';
import { PrivateImage } from '@/components/common/PrivateImage';
interface HomeViewProps {
  recentResult?: DiagnosisResult;
  onOpenResult?: (result: DiagnosisResult) => void;
  plants: Plant[];
  onNavigate: (tab: NavigationTab) => void;
  onSelectPlant: (plant: Plant) => void;
}

export function HomePage({
  recentResult,
  onOpenResult,
  plants,
  onNavigate,
  onSelectPlant,
}: HomeViewProps) {
  return (
    <div>
      <HomeLandingHero onNavigate={onNavigate} />
      <section className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="grid gap-6 lg:grid-cols-12">
          {recentResult && onOpenResult && (
            <div
              data-catalog-lift=""
              className="flex flex-col justify-between gap-4 rounded-[20px] border border-border bg-surface p-5 lg:col-span-7"
            >
              <h2 className="text-xl font-semibold text-foreground">Lần chẩn đoán gần đây</h2>
              <div className="flex flex-wrap items-center gap-4">
                <PrivateImage
                  unoptimized
                  src={recentResult.originalImageUrl}
                  alt="Ảnh lá đã chẩn đoán"
                  width={120}
                  height={104}
                  className="h-24 w-28 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="break-words text-xl font-semibold text-foreground">
                    {recentResult.prediction}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {recentResult.plant} · {recentResult.timestamp}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Độ tin cậy {(recentResult.confidence * 100).toFixed(1).replace('.', ',')}%
                  </p>
                </div>
                <Button
                  data-card-target=""
                  variant="secondary"
                  className="rounded-full px-5"
                  onClick={() => onOpenResult(recentResult)}
                >
                  Xem kết quả
                </Button>
              </div>
            </div>
          )}
          <div
            data-catalog-lift=""
            className={
              recentResult && onOpenResult
                ? 'flex flex-col items-start justify-between gap-4 rounded-[20px] bg-secondary p-5 lg:col-span-5'
                : 'flex flex-col items-start justify-between gap-4 rounded-[20px] bg-secondary p-5 lg:col-span-12 sm:flex-row sm:items-center'
            }
          >
            <div className="space-y-1.5">
              <h2 className="text-xl font-semibold text-primary">Chụp lá rõ nét</h2>
              <p className="max-w-md text-sm leading-6 text-muted-foreground">
                Giữ trọn chiếc lá trong khung và lấy nét vùng có dấu hiệu bất thường.
              </p>
            </div>
            <Button
              data-card-target=""
              variant="ghost"
              className="rounded-full px-4 font-semibold text-primary hover:bg-surface/70"
              onClick={() => onNavigate('diagnose')}
            >
              Đến trang phân tích
            </Button>
          </div>
        </div>
      </section>
      <HomePlantGuide plants={plants} onNavigate={onNavigate} onSelectPlant={onSelectPlant} />
      <AndroidDownload />
    </div>
  );
}
