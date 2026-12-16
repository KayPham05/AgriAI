'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';

export function TomariLoadingMark({ loading }: { loading: boolean }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const sync = () => setPaused(document.hidden);
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  return (
    <div className="flex flex-col items-center gap-4" data-loading-paused={paused}>
      <div className="tomari-loading-mark relative grid size-28 place-items-center rounded-full bg-secondary/60 sm:size-32">
        {loading && (
          <span
            role="progressbar"
            aria-label="Đang tải"
            className="tomari-loading-orbit absolute inset-0 rounded-full border-2 border-primary/15 border-t-primary"
          />
        )}
        <Image
          src="/images/tomari-mark.png"
          alt="Tomari"
          width={72}
          height={72}
          className="size-16 object-contain"
          priority
        />
      </div>
      <p aria-hidden="true" className="text-3xl font-bold tracking-tight text-primary">
        Tomari
      </p>
    </div>
  );
}
