import { useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  ListChecks,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import type { NotificationItem } from '@/types';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  onUpdate: (dismiss: boolean, ids?: string[]) => Promise<boolean>;
  error?: string;
  busy?: boolean;
  loading?: boolean;
  onRetry?: () => void;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
}

export function NotificationsModal({ isOpen, onClose, ...props }: NotificationsModalProps) {
  const opener = useRef<HTMLElement | null>(null);

  return (
    <Sheet
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        className="gap-0 overflow-hidden data-[side=right]:w-full sm:data-[side=right]:max-w-lg motion-reduce:animate-none motion-reduce:transition-none"
        onOpenAutoFocus={() => {
          opener.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          if (opener.current?.isConnected) {
            event.preventDefault();
            opener.current.focus();
          }
        }}
      >
        <NotificationInbox {...props} />
      </SheetContent>
    </Sheet>
  );
}

function NotificationInbox({
  notifications,
  onUpdate,
  error,
  busy,
  loading,
  onRetry,
  page = 1,
  totalPages = 1,
  onPageChange,
}: Omit<NotificationsModalProps, 'isOpen' | 'onClose'>) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [detail, setDetail] = useState<NotificationItem | null>(null);
  const [confirm, setConfirm] = useState<'all' | 'selected' | null>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const unread = notifications.filter((item) => !item.read).length;
  const ids = notifications.filter((item) => selected.includes(item.id)).map((item) => item.id);
  const unreadIds = notifications
    .filter((item) => !item.read && ids.includes(item.id))
    .map((item) => item.id);
  const locked = busy || loading;
  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  const exitSelection = () => {
    setSelecting(false);
    setSelected([]);
  };
  const openDetail = (item: NotificationItem) => {
    setDetail(item);
    if (!item.read) void onUpdate(false, [item.id]);
  };

  return (
    <>
      <SheetHeader className="border-b border-border bg-secondary/55 px-5 py-5 pr-16">
        <SheetTitle className="flex items-center gap-3 text-xl">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-primary">
            <Bell className="size-5" aria-hidden="true" />
          </span>
          {detail ? 'Chi tiết thông báo' : 'Quản lý thông báo'}
        </SheetTitle>
        <SheetDescription>
          {detail ? detail.timestamp : `${unread} chưa đọc trên trang này`}
        </SheetDescription>
      </SheetHeader>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4"
        aria-busy={loading}
      >
        {error && (
          <div className="mb-3 rounded-card border border-destructive/30 bg-destructive/5 p-3">
            <p role="alert" className="break-words text-destructive">
              {error}
            </p>
            <Button variant="link" className="px-0" onClick={onRetry}>
              Thử lại
            </Button>
          </div>
        )}
        {detail ? (
          <div
            key={detail.id}
            className="space-y-4 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-right-2"
          >
            <Button variant="ghost" onClick={() => setDetail(null)}>
              <ArrowLeft /> Quay lại danh sách
            </Button>
            <article className="rounded-media border border-border bg-surface p-5">
              <h2 className="break-words text-lg font-semibold">{detail.title}</h2>
              <p className="mt-3 whitespace-pre-wrap break-words leading-7">{detail.description}</p>
            </article>
          </div>
        ) : (
          <>
            {notifications.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                {selecting ? (
                  <>
                    <Button
                      variant="ghost"
                      onClick={() =>
                        setSelected(
                          ids.length === notifications.length
                            ? []
                            : notifications.map(({ id }) => id),
                        )
                      }
                    >
                      {ids.length === notifications.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                    </Button>
                    <span role="status">Đã chọn {ids.length}</span>
                    <Button variant="ghost" onClick={exitSelection}>
                      Hủy chọn
                    </Button>
                  </>
                ) : (
                  <Button variant="outline" onClick={() => setSelecting(true)}>
                    <ListChecks /> Chọn thông báo
                  </Button>
                )}
              </div>
            )}
            {loading && (
              <p role="status" className="py-2 text-muted-foreground">
                Đang tải thông báo…
              </p>
            )}
            {!loading && !error && notifications.length === 0 && (
              <div className="grid place-items-center gap-3 py-14 text-center text-muted-foreground">
                <CheckCheck className="size-8 text-primary" aria-hidden="true" />
                <p>Bạn chưa có thông báo nào.</p>
              </div>
            )}
            <ul className="grid gap-2">
              {notifications.map((item) => {
                const Icon = item.type === 'success' ? ShieldCheck : TriangleAlert;
                return (
                  <li
                    key={item.id}
                    className={`relative flex items-center gap-3 rounded-card border p-3 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 ${item.read ? 'border-border bg-surface' : 'border-primary/25 bg-secondary/60'} hover:border-primary/45`}
                  >
                    {selecting && (
                      <Checkbox
                        id={`notification-${item.id}`}
                        checked={selected.includes(item.id)}
                        onCheckedChange={() => toggle(item.id)}
                        aria-label={`Chọn ${item.title}`}
                      />
                    )}
                    <span
                      className={`grid size-10 shrink-0 place-items-center rounded-full ${item.type === 'success' ? 'bg-secondary text-primary' : 'bg-warning/10 text-warning'}`}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <button
                      type="button"
                      className="min-w-0 flex-1 touch-pan-y rounded-md text-left focus-visible:outline-2 focus-visible:outline-ring"
                      disabled={busy && !selecting}
                      onTouchStart={(event) => {
                        const touch = event.touches[0];
                        swipeStart.current =
                          !selecting && !item.read && touch
                            ? { x: touch.clientX, y: touch.clientY }
                            : null;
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
                          void onUpdate(false, [item.id]);
                        }
                      }}
                      onClick={() => (selecting ? toggle(item.id) : openDetail(item))}
                    >
                      <span className="flex items-start justify-between gap-2 font-semibold">
                        <span className="break-words">{item.title}</span>
                        {!item.read && (
                          <span className="shrink-0 rounded-full bg-primary/10 px-2 text-xs leading-5 text-primary">
                            Chưa đọc
                          </span>
                        )}
                      </span>
                      <span className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">
                        {item.description}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {item.timestamp}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
      {!detail && (
        <footer className="flex flex-col gap-3 border-t border-border bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {confirm ? (
            <fieldset aria-label="Xác nhận xóa thông báo" className="space-y-2">
              <p className="font-semibold">
                {confirm === 'all'
                  ? 'Xóa tất cả thông báo?'
                  : `Xóa ${ids.length} thông báo đã chọn?`}
              </p>
              <p className="text-sm text-muted-foreground">
                Ảnh và kết quả chẩn đoán vẫn được lưu.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={busy} onClick={() => setConfirm(null)}>
                  Giữ thông báo
                </Button>
                <Button
                  variant="destructive"
                  disabled={locked || (confirm === 'selected' && ids.length === 0)}
                  onClick={async () => {
                    if (await onUpdate(true, confirm === 'selected' ? ids : undefined)) {
                      setConfirm(null);
                      exitSelection();
                    }
                  }}
                >
                  Xác nhận xóa
                </Button>
              </div>
            </fieldset>
          ) : (
            <>
              {totalPages > 1 && !selecting && (
                <nav
                  aria-label="Phân trang thông báo"
                  className="flex flex-wrap items-center justify-between gap-1"
                >
                  <Button
                    variant="ghost"
                    disabled={locked || page <= 1}
                    onClick={() => onPageChange?.(page - 1)}
                  >
                    Trang trước
                  </Button>
                  <span>
                    {page} / {totalPages}
                  </span>
                  <Button
                    variant="ghost"
                    disabled={locked || page >= totalPages}
                    onClick={() => onPageChange?.(page + 1)}
                  >
                    Trang sau
                  </Button>
                </nav>
              )}
              <div className="flex flex-wrap justify-between gap-2">
                <Button
                  variant="outline"
                  disabled={locked || (selecting ? !unreadIds.length : !unread && totalPages <= 1)}
                  onClick={async () => {
                    if (await onUpdate(false, selecting ? unreadIds : undefined)) exitSelection();
                  }}
                >
                  <CheckCheck /> {selecting ? 'Đánh dấu đã đọc' : 'Đọc tất cả'}
                </Button>

                <Button
                  variant="ghost"
                  className="text-destructive"
                  disabled={locked || !(selecting ? ids.length : notifications.length)}
                  onClick={() => setConfirm(selecting ? 'selected' : 'all')}
                >
                  <Trash2 /> {selecting ? `Xóa (${ids.length})` : 'Xóa tất cả'}
                </Button>
              </div>
            </>
          )}
        </footer>
      )}
    </>
  );
}
