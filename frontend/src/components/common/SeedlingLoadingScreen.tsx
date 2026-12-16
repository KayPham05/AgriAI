'use client';

import { useEffect, useState } from 'react';
import { TomariLoadingMark } from './TomariLoadingMark';
import { Button } from '@/components/ui/button';

const RECOVERY_DELAY_MS = 20000;

interface SeedlingLoadingScreenProps {
  userName?: string;
  mode?: 'loading' | 'logging-out' | 'logout';
  error?: string;
  onRetry?: () => void;
  onCancel?: () => void;
  variant?: 'fullscreen' | 'section';
}

export function SeedlingLoadingScreen({
  userName,
  mode = 'loading',
  error,
  onRetry,
  onCancel,
  variant = 'fullscreen',
}: SeedlingLoadingScreenProps) {
  const [stalled, setStalled] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const failure = error || (stalled ? 'Kết nối đang lâu hơn dự kiến. Vui lòng thử lại.' : '');
  const name = userName?.trim();
  const salutation = mode === 'logout' ? 'Tạm biệt' : 'Xin chào';
  const greeting = name ? `${salutation}, ${name}.` : `${salutation}.`;
  const signingOut = mode === 'logging-out';

  // biome-ignore lint/correctness/useExhaustiveDependencies: An explicit retry resets the recovery window.
  useEffect(() => {
    if (error || mode !== 'loading') return;
    const timer = window.setTimeout(() => setStalled(true), RECOVERY_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [error, attempt, mode]);

  const retry = () => {
    setStalled(false);
    setAttempt((current) => current + 1);
    if (onRetry) onRetry();
    else window.location.reload();
  };

  return (
    <section
      className={`seed-loading seed-loading-${variant}`}
      style={{ background: 'var(--background)' }}
      role="status"
      aria-label={
        signingOut
          ? 'Đang đăng xuất Tomari'
          : mode === 'logout'
            ? 'Đã đăng xuất Tomari'
            : 'Đang tải Tomari'
      }
      aria-busy={!failure}
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-8 text-center sm:gap-10 [@media(max-height:500px)]:gap-4">
        <TomariLoadingMark loading={!failure} />
        {signingOut ? (
          <p className="font-semibold text-primary">Đang đăng xuất…</p>
        ) : (
          <div className="flex w-full flex-col items-center">
            <h1 aria-label={greeting} className="flex max-w-full flex-col gap-1 wrap-anywhere">
              <span className="text-sm font-medium text-muted-foreground">
                {salutation}
                {name ? ',' : ''}
              </span>
              {name && (
                <span className="text-2xl font-bold leading-tight tracking-tight text-foreground">
                  {name}
                </span>
              )}
            </h1>
            <p className="mt-3 text-xs font-semibold tracking-widest text-ring">
              {failure ? 'TẠM DỪNG' : mode === 'logout' ? 'HẸN GẶP LẠI' : 'ĐANG TẢI'}
            </p>
          </div>
        )}
        {failure ? (
          <div className="mt-6 space-y-4">
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button onClick={retry}>Thử lại</Button>
              {onCancel ? (
                <Button variant="outline" onClick={onCancel}>
                  Về trang giới thiệu
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
