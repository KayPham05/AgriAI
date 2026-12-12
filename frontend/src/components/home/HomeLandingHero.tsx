'use client';

import { BookOpen, Camera } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TomatoHeroPhotos } from './TomatoHeroPhotos';
import type { NavigationTab } from '@/types';

export function HomeLandingHero({ onNavigate }: { onNavigate: (tab: NavigationTab) => void }) {
  return (
    <section aria-label="Khám phá Tomari" className="mx-auto max-w-7xl px-5 py-6 sm:px-8 lg:px-12">
      <div className="grid overflow-hidden rounded-[24px] border border-border bg-surface md:grid-cols-2">
        <div className="flex flex-col items-start justify-center gap-6 p-6 sm:p-10 lg:p-14">
          <h1 className="max-w-md text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
            Kiểm tra lá cây từ ảnh
          </h1>
          <p className="max-w-md text-lg leading-7 text-muted-foreground">
            Chụp một chiếc lá rõ nét để nhận diện dấu hiệu bất thường và tra cứu cách chăm sóc.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button className="rounded-full px-6" onClick={() => onNavigate('diagnose')}>
              <Camera aria-hidden="true" />
              Chụp ảnh chẩn đoán
            </Button>
            <Button
              variant="secondary"
              className="rounded-full px-6"
              onClick={() => onNavigate('diseases')}
            >
              <BookOpen aria-hidden="true" />
              Tra cứu bệnh
            </Button>
          </div>
        </div>
        <TomatoHeroPhotos />
      </div>
    </section>
  );
}
