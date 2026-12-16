import Image from 'next/image';
import { Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import healthyLeaf from '@/assets/Bệnh lá/cà chua/cà chua khỏe mạnh.webp';
import { Button } from '@/components/ui/button';
import { CROP_PHOTOS } from '@/data/cropPhotos';
import { cn } from '@/lib/utils';

const photos = [
  { src: CROP_PHOTOS.tomato.imageSrc, alt: CROP_PHOTOS.tomato.imageAlt },
  { src: healthyLeaf, alt: 'Cận cảnh lá cà chua khỏe mạnh' },
  { src: '/media/tomato-garden-login.jpg', alt: 'Những chùm cà chua trên giàn trong nhà kính' },
];
const ROTATION_DELAY_MS = 6500;

interface TomatoHeroPhotosProps {
  className?: string;
  sizes?: string;
}

export function TomatoHeroPhotos({
  className = 'aspect-[3/2] h-full max-h-[28rem] min-h-56',
  sizes = '(min-width: 768px) 50vw, 100vw',
}: TomatoHeroPhotosProps) {
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [paused, setPaused] = useState(false);
  const [slide, setSlide] = useState({ active: 0, previous: -1 });
  const [loaded, setLoaded] = useState<Set<number>>(() => new Set());
  const [failed, setFailed] = useState<Set<number>>(() => new Set());
  const next = photos
    .map((_, offset) => (slide.active + offset + 1) % photos.length)
    .find((index) => index !== slide.active && !failed.has(index));

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setMotionAllowed(!media?.matches);
    const syncVisibility = () => setHidden(document.hidden);
    syncMotion();
    syncVisibility();
    media?.addEventListener('change', syncMotion);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      media?.removeEventListener('change', syncMotion);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  useEffect(() => {
    if (!motionAllowed || paused || hidden || next === undefined || !loaded.has(next)) return;
    const timer = window.setTimeout(() => {
      setSlide(({ active }) => ({ active: next, previous: active }));
    }, ROTATION_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [motionAllowed, paused, hidden, next, loaded]);

  return (
    <div className={cn('relative isolate min-w-0 overflow-hidden bg-surface-muted', className)}>
      {photos.map((photo, index) => {
        const active = index === slide.active;
        const previous = index === slide.previous;
        if (!active && (!motionAllowed || (!previous && index !== next))) return null;

        return (
          <div
            key={photo.alt}
            className={`absolute inset-0 ${active ? 'z-10' : previous ? 'z-0' : '-z-10 opacity-0'} ${active && slide.previous >= 0 ? 'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-700' : ''}`}
            aria-hidden={!active}
          >
            <Image
              src={photo.src}
              alt={active ? photo.alt : ''}
              fill
              preload={index === 0}
              loading={index === 0 ? undefined : 'eager'}
              sizes={sizes}
              className="object-cover"
              onLoad={() =>
                setLoaded((current) => (current.has(index) ? current : new Set(current).add(index)))
              }
              onError={() =>
                setFailed((current) => (current.has(index) ? current : new Set(current).add(index)))
              }
            />
          </div>
        );
      })}
      {motionAllowed && next !== undefined && (
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="absolute right-3 bottom-3 z-20 size-11 border-border bg-surface/95 text-primary shadow-sm"
          aria-label={paused ? 'Tiếp tục đổi ảnh' : 'Tạm dừng đổi ảnh'}
          onClick={() => setPaused((current) => !current)}
        >
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
        </Button>
      )}
    </div>
  );
}
