import { fetch } from 'expo/fetch';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { useStartupSession } from '@/features/auth/StartupSession';
import { fetchRecentPredictions } from '@/features/home/fetchRecentPredictions';
import { HomeScreen, type HomeHistoryState } from '@/features/home/screens/HomeScreen';
import { NotificationShortcutPopover } from '@/features/notifications/components/NotificationShortcutPopover';
import {
  dismissAllNotifications,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type UserNotificationItem,
} from '@/features/notifications/notificationsApi';
import { sessionToken } from '@/lib/storage/sessionToken';

export default function HomeTabRoute() {
  const { session } = useStartupSession();
  const isUser = session.status === 'user';
  const [history, setHistory] = useState<HomeHistoryState>({ status: 'loading' });
  const [retryTick, setRetryTick] = useState(0);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifStatus, setNotifStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [notifItems, setNotifItems] = useState<UserNotificationItem[]>([]);
  const [notifBusy, setNotifBusy] = useState(false);
  const [notifTick, setNotifTick] = useState(0);

  useEffect(() => {
    if (!isUser) return;
    const controller = new AbortController();
    void fetchRecentPredictions({
      readToken: sessionToken.readToken,
      request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted || result.kind === 'cancelled') return;
      if (result.kind === 'loaded') setHistory({ status: 'loaded', items: result.items });
      else setHistory({ status: 'error' });
    });
    return () => controller.abort();
  }, [isUser, retryTick]);

  useEffect(() => {
    if (!isUser) return;
    const controller = new AbortController();
    void fetchNotifications({
      readToken: sessionToken.readToken,
      request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted || result.kind === 'cancelled') return;
      if (result.kind === 'loaded') {
        setNotifItems(result.items);
        setNotifStatus('loaded');
      } else {
        setNotifStatus('error');
      }
    });
    return () => controller.abort();
  }, [isUser, notifTick]);

  const unreadCount = isUser ? notifItems.filter((item) => !item.readAt).length : 0;

  function handleRetry() {
    setHistory({ status: 'loading' });
    setRetryTick((prev) => prev + 1);
  }

  function handleOpenNotifications() {
    if (!isUser) {
      router.push({ pathname: '/login', params: { returnTo: '/(tabs)/home' } });
      return;
    }
    setNotifOpen(true);
    setNotifTick((prev) => prev + 1);
  }

  async function handleSelectNotification(item: UserNotificationItem) {
    if (!item.readAt) {
      const nowIso = new Date().toISOString();
      setNotifItems((prev) =>
        prev.map((entry) => (entry.id === item.id ? { ...entry, readAt: nowIso } : entry)),
      );
      await markNotificationRead(item.id, {
        readToken: sessionToken.readToken,
        request: fetch,
        apiOrigin: process.env.EXPO_PUBLIC_API_URL,
        allowHttp: __DEV__,
      });
    }
  }

  async function handleMarkAllRead() {
    if (notifBusy) return;
    setNotifBusy(true);
    const nowIso = new Date().toISOString();
    setNotifItems((prev) => prev.map((entry) => (entry.readAt ? entry : { ...entry, readAt: nowIso })));
    await markAllNotificationsRead({
      readToken: sessionToken.readToken,
      request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
    });
    setNotifBusy(false);
  }

  async function handleDismissAll() {
    if (notifBusy) return;
    setNotifBusy(true);
    setNotifItems([]);
    await dismissAllNotifications({
      readToken: sessionToken.readToken,
      request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
    });
    setNotifBusy(false);
    setNotifOpen(false);
  }

  return (
    <>
      <HomeScreen
        isAuthenticated={isUser}
        fullName={session.status === 'user' ? session.fullName : undefined}
        history={history}
        onDiagnose={() => router.push('/(tabs)/diagnosis')}
        onCatalog={() => router.push('/(tabs)/catalog')}
        onHistory={() => router.push('/(tabs)/history')}
        onProfiles={() => router.push('/profiles')}
        onNotifications={handleOpenNotifications}
        unreadNotificationCount={unreadCount}
        onSelectPrediction={(id) => router.push({ pathname: '/prediction/[id]', params: { id } })}
        onLogin={() => router.push({ pathname: '/login', params: { returnTo: '/(tabs)/home' } })}
        onRetryHistory={handleRetry}
      />
      {isUser && (
        <NotificationShortcutPopover
          visible={notifOpen}
          status={notifStatus}
          items={notifItems}
          unreadCount={unreadCount}
          busy={notifBusy}
          onClose={() => setNotifOpen(false)}
          onRetry={() => {
            setNotifStatus('loading');
            setNotifTick((prev) => prev + 1);
          }}
          onSelectItem={(item) => void handleSelectNotification(item)}
          onMarkAllRead={() => void handleMarkAllRead()}
          onDismissAll={() => void handleDismissAll()}
        />
      )}
    </>
  );
}
