import { fetch } from 'expo/fetch';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StatePanel } from '@/components/ui/StatePanel';
import type { AccountFailure } from '@/features/account/accountApi';
import { useStartupSession } from '@/features/auth/StartupSession';
import { useRealtimeVersion } from '@/features/realtime/RealtimeEventsProvider';
import { SupportScreen } from '@/features/support/SupportScreen';
import { sessionToken } from '@/lib/storage/sessionToken';
import {
  dismissNotification,
  loadNotifications,
  markNotificationRead,
  updateAllNotifications,
} from './notificationApi';
import { NotificationsScreen, type InboxState } from './NotificationsScreen';

function MemberNotifications({
  userId,
  initialOpenId,
}: {
  userId: string;
  initialOpenId?: string;
}) {
  const { clearSession } = useStartupSession();
  const notificationsVersion = useRealtimeVersion('notifications');
  const [state, setState] = useState<InboxState>({ kind: 'loading' });
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [mutationError, setMutationError] = useState(false);
  const [notice, setNotice] = useState('');
  const locked = useRef(false);
  const mutation = useRef<AbortController | null>(null);
  const loading = useRef<AbortController | null>(null);
  const focused = useRef(false);

  const dependencies = (signal: AbortSignal) => ({
    ...sessionToken,
    request: fetch,
    apiOrigin: process.env.EXPO_PUBLIC_API_URL,
    allowHttp: __DEV__,
    signal,
  });

  const expire = useCallback(
    async (failure: AccountFailure) => {
      if (failure.kind !== 'expired' && failure.kind !== 'unsupported') return false;
      const cleared = await clearSession(userId, failure.kind);
      if (cleared) router.replace('/account');
      else if (focused.current) setState({ kind: 'error', error: 'storage' });
      return true;
    },
    [clearSession, userId],
  );

  const refresh = useCallback(() => {
    void notificationsVersion;
    loading.current?.abort();
    const controller = new AbortController();
    loading.current = controller;
    focused.current = true;
    mutation.current = null;
    locked.current = false;
    setBusy(false);
    setState({ kind: 'loading' });
    void loadNotifications(page, {
      ...sessionToken,
      request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
      signal: controller.signal,
    }).then(async (result) => {
      if (controller.signal.aborted || result.kind === 'cancelled') return;
      if (result.kind !== 'loaded' && (await expire(result))) return;
      if (controller.signal.aborted) return;
      if (result.kind === 'loaded' && page > Math.max(1, result.totalPages)) {
        setPage(Math.max(1, result.totalPages));
      } else {
        setState(result);
      }
    });
    return () => {
      focused.current = false;
      loading.current?.abort();
      mutation.current?.abort();
    };
  }, [page, expire, notificationsVersion]);

  useFocusEffect(refresh);

  async function updateAll(dismiss: boolean) {
    if (locked.current || !focused.current) return;
    locked.current = true;
    const controller = new AbortController();
    mutation.current = controller;
    setBusy(true);
    setMutationError(false);
    setNotice('');
    try {
      const result = await updateAllNotifications(dismiss, dependencies(controller.signal));
      if (controller.signal.aborted) return;
      if (result.kind === 'updated') {
        setNotice(dismiss ? 'Đã xóa thông báo.' : 'Đã đánh dấu tất cả thông báo là đã đọc.');
        if (page === 1) refresh();
        else setPage(1);
      } else if (!(await expire(result))) {
        setMutationError(true);
      }
    } finally {
      if (mutation.current === controller) {
        locked.current = false;
        if (focused.current) setBusy(false);
      }
    }
  }

  async function markOneRead(id: string) {
    const nowIso = new Date().toISOString();
    setMutationError(false);
    setState((prev) =>
      prev.kind === 'loaded'
        ? {
            ...prev,
            items: prev.items.map((entry) =>
              entry.id === id && !entry.readAt ? { ...entry, readAt: nowIso } : entry,
            ),
          }
        : prev,
    );
    const controller = new AbortController();
    const result = await markNotificationRead(id, dependencies(controller.signal));
    if (controller.signal.aborted || result.kind === 'updated') return;
    if (!(await expire(result)) && focused.current) {
      setMutationError(true);
    }
  }

  async function updateSelected(ids: string[], dismiss: boolean) {
    if (ids.length === 0 || locked.current || !focused.current) return;
    locked.current = true;
    const controller = new AbortController();
    mutation.current = controller;
    setBusy(true);
    setMutationError(false);
    setNotice('');
    try {
      const results = await Promise.all(
        ids.map((id) =>
          dismiss
            ? dismissNotification(id, dependencies(controller.signal))
            : markNotificationRead(id, dependencies(controller.signal)),
        ),
      );
      if (controller.signal.aborted) return;
      const failure = results.find((res): res is AccountFailure => res.kind !== 'updated');
      if (failure) {
        if (!(await expire(failure))) setMutationError(true);
        return;
      }
      setNotice(
        dismiss
          ? `Đã xóa ${ids.length} thông báo.`
          : `Đã đánh dấu ${ids.length} thông báo là đã đọc.`,
      );
      refresh();
    } finally {
      if (mutation.current === controller) {
        locked.current = false;
        if (focused.current) setBusy(false);
      }
    }
  }

  return (
    <NotificationsScreen
      state={state}
      busy={busy}
      notice={notice}
      mutationError={mutationError}
      initialOpenId={initialOpenId}
      onBack={() => router.back()}
      onRetry={() => {
        refresh();
      }}
      onPage={setPage}
      onUpdateAll={(dismiss) => void updateAll(dismiss)}
      onMarkRead={(id) => void markOneRead(id)}
      onUpdateSelected={(ids, dismiss) => void updateSelected(ids, dismiss)}
    />
  );
}

export function NotificationsFeature({ initialOpenId }: { initialOpenId?: string } = {}) {
  const { session } = useStartupSession();
  if (session.status === 'user') {
    return <MemberNotifications key={session.userId} userId={session.userId} initialOpenId={initialOpenId} />;
  }
  return (
    <SupportScreen title="Thông báo">
      <StatePanel
        kind={session.status === 'guest' ? 'empty' : 'loading'}
        title={session.status === 'guest' ? 'Đăng nhập để xem thông báo' : 'Đang kiểm tra phiên'}
        message="Thông báo được lưu riêng cho tài khoản của bạn."
        actionLabel={session.status === 'guest' ? 'Đăng nhập' : undefined}
        onAction={() => router.push({ pathname: '/login', params: { returnTo: '/notifications' } })}
      />
    </SupportScreen>
  );
}
