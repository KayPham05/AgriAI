'use client';

import { useEffect, useRef } from 'react';

export function DiagnosisGuideVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || typeof IntersectionObserver !== 'function') return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || entry.intersectionRatio < 0.5) return;
        observer.disconnect();
        if (reducedMotion.matches || !video.paused || video.currentTime > 0) return;
        void video.play().catch(() => {
          // The native play button remains available when autoplay is blocked.
        });
      },
      { threshold: 0.5 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  return (
    <figure data-intro-reveal className="overflow-hidden rounded-media bg-secondary">
      <video
        ref={videoRef}
        aria-label="Video hướng dẫn chẩn đoán lá cà chua"
        className="aspect-[4/3] w-full bg-surface-muted object-contain"
        controls
        muted
        playsInline
        preload="none"
        poster="/media/tomari-diagnosis-guide.jpg"
      >
        <source src="/media/tomari-diagnosis-guide.mp4" type="video/mp4" />
        <track
          kind="captions"
          src="/media/tomari-diagnosis-guide.vi.vtt"
          srcLang="vi"
          label="Tiếng Việt"
          default
        />
      </video>
      <figcaption className="px-4 py-3 text-sm leading-6 text-muted-foreground sm:px-5">
        Video hướng dẫn chẩn đoán lá cà chua trên Tomari. Kết quả trong video là dữ liệu mẫu.
      </figcaption>
    </figure>
  );
}
