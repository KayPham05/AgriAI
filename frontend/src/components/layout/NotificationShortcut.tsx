'use client';

import { useRef, useState } from 'react';
import { ArrowLeft, Bell, ChevronRight, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { FeedbackState } from '@/providers/AppContexts';
import type { NotificationItem } from '@/types';

export function NotificationShortcut({ feedback }: { feedback: FeedbackState }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<NotificationItem | null>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const unread = feedback.notifications.filter((item) => !item.read);
  const count = feedback.unreadCount ?? unread.length;

  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        setDetail(null);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="relative"
          aria-label={count ? `Thông báo, ${count} chưa đọc` : 'Thông báo'}
        >
          <Bell aria-hidden="true" />
          {count > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-0 right-0 grid min-h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-xs text-primary-foreground"
            >
              {count > 9 ? '9+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        data-tomari=""
        aria-label="Thông báo xem nhanh"
        align="end"
        side="bottom"
        sideOffset={10}
        collisionPadding={12}
        className="flex max-h-(--radix-popover-content-available-height) w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-0 overflow-hidden rounded-media p-0 shadow-xl motion-safe:data-open:animate-in motion-safe:data-open:fade-in-0 motion-safe:data-open:slide-in-from-top-2 motion-safe:data-closed:animate-out motion-safe:data-closed:fade-out-0"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border bg-secondary/60 px-4 py-3">
          <h2 className="text-lg font-semibold">{detail ? 'Chi tiết thông báo' : 'Thông báo'}</h2>
          {!detail && <span className="text-xs font-semibold text-primary">{count} chưa đọc</span>}
        </header>
        <div className="min-h-0 overflow-auto overscroll-contain p-3">
          {feedback.notificationsError && (
            <div className="px-2 py-1">
              <p role="alert" className="text-sm text-destructive">
                {feedback.notificationsError}
              </p>
              <Button variant="link" className="px-0" onClick={feedback.retryNotifications}>
                Thử lại
              </Button>
            </div>
          )}
          {detail ? (
            <div className="space-y-2 px-2 pb-3">
              <Button variant="ghost" onClick={() => setDetail(null)}>
                <ArrowLeft /> Quay lại
              </Button>
              <h3 className="font-semibold">{detail.title}</h3>
              <p className="whitespace-pre-wrap break-words text-sm leading-6">
                {detail.description}
              </p>
              <p className="text-xs text-muted-foreground">{detail.timestamp}</p>
            </div>
          ) : unread.length ? (
            <ul className="grid gap-1.5">
              {unread.map((item) => {
                const Icon = item.type === 'success' ? ShieldCheck : TriangleAlert;
                return (
                  <li key={item.id} className="motion-safe:animate-in motion-safe:fade-in-0">
                    <button
                      type="button"
                      className="flex w-full touch-pan-y items-start gap-3 rounded-card bg-secondary/45 p-3 text-left transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                      onClick={() => {
                        setDetail(item);
                        void feedback.markNotificationRead?.(item.id);
                      }}
                      onTouchStart={(event) => {
                        const touch = event.touches[0];
                        swipeStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
                      }}
                      onTouchCancel={() => {
                        swipeStart.current = null;
                      }}
                      onTouchEnd={(event) => {
                        const start = swipeStart.current;
                        const touch = event.changedTouches[0];
                        swipeStart.current = null;
                        if (!start || !touch) return;
                        const dx = Math.abs(touch.clientX - start.x);
                        const dy = Math.abs(touch.clientY - start.y);
                        if (dx >= 52 && dx > dy * 1.4) {
                          event.preventDefault();
                          void feedback.markNotificationRead?.(item.id);
                        }
                      }}
                    >
                      <Icon
                        className={`mt-0.5 size-5 shrink-0 ${item.type === 'success' ? 'text-primary' : 'text-warning'}`}
                        aria-hidden="true"
                      />
                      <span className="grid min-w-0 gap-1">
                        <span className="break-words font-semibold">{item.title}</span>
                        <span className="line-clamp-2 break-words text-sm text-muted-foreground">
                          {item.description}
                        </span>
                        <span className="text-xs text-muted-foreground">{item.timestamp}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            !feedback.notificationsError && (
              <p role="status" className="px-2 py-5 text-center text-sm text-muted-foreground">
                {feedback.notificationsLoading
                  ? 'Đang tải thông báo…'
                  : 'Bạn đã đọc hết thông báo.'}
              </p>
            )
          )}
        </div>
        <footer className="border-t border-border px-3 py-2">
          <Button
            variant="ghost"
            className="w-full justify-between text-primary"
            onClick={() => {
              setOpen(false);
              setDetail(null);
              feedback.openNotifications();
            }}
          >
            Quản lý thông báo <ChevronRight aria-hidden="true" />
          </Button>
        </footer>
      </PopoverContent>
    </Popover>
  );
}
