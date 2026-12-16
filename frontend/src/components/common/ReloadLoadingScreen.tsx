'use client';

import { useEffect, useState } from 'react';
import { TomariLoadingMark } from './TomariLoadingMark';
import { Button } from '@/components/ui/button';

export interface ReloadLoadingScreenProps {
  error?: string;
  onRetry?: () => void;
  onCancel?: () => void;
}

export function ReloadLoadingScreen({ error, onRetry, onCancel }: ReloadLoadingScreenProps) {
  const [stalled, setStalled] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const failure = error || (stalled ? 'Kết nối đang lâu hơn dự kiến. Vui lòng thử lại.' : '');

  // biome-ignore lint/correctness/useExhaustiveDependencies: Retry starts a new recovery window.
  useEffect(() => {
    if (error) return;
    const timer = window.setTimeout(() => setStalled(true), 20000);
    return () => window.clearTimeout(timer);
  }, [error, attempt]);

  const retry = () => {
    setStalled(false);
    setAttempt((value) => value + 1);
    if (onRetry) onRetry();
    else window.location.reload();
  };

  return (
    <section
      role="status"
      aria-label="Đang tải Tomari"
      aria-busy={!failure}
      className="fixed inset-0 z-50 grid min-h-svh place-items-center overflow-y-auto bg-background px-5 py-10"
    >
      <div className="w-full max-w-sm text-center">
        <TomariLoadingMark loading={!failure} />
        {failure && (
          <div className="mt-6 space-y-4">
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button onClick={retry}>Thử lại</Button>
              {onCancel && (
                <Button variant="outline" onClick={onCancel}>
                  Quay lại
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
