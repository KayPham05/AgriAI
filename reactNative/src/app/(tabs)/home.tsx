import { fetch } from 'expo/fetch';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { AccountFailure } from '@/features/account/accountApi';
import { useStartupSession } from '@/features/auth/StartupSession';
import { fetchGardenWeather, type HomeWeatherState } from '@/features/home/fetchGardenWeather';
import { fetchRecentPredictions } from '@/features/home/fetchRecentPredictions';
import { HomeScreen, type HomeHistoryState } from '@/features/home/screens/HomeScreen';
import { fetchAuthorizedPredictionImage } from '@/features/history/predictionDetailApi';
import { NotificationShortcutPopover } from '@/features/notifications/components/NotificationShortcutPopover';
import {
  loadNotifications,
  markNotificationRead,
  updateAllNotifications,
  type NotificationItem,
} from '@/features/notifications/notificationApi';
import { useTabsSwipeLock } from '@/features/notifications/TabsSwipeLockContext';
import { useRealtimeVersion } from '@/features/realtime/RealtimeEventsProvider';
import { sessionToken } from '@/lib/storage/sessionToken';

export default function HomeTabRoute() {
  const { session, clearSession } = useStartupSession();
  const { setLocked: setSwipeLocked } = useTabsSwipeLock();
  const isUser = session.status === 'user';
  const userId = session.status === 'user' ? session.userId : null;
  const [history, setHistory] = useState<HomeHistoryState>({ status: 'loading' });
  const [retryTick, setRetryTick] = useState(0);
  const [weather, setWeather] = useState<HomeWeatherState>({ status: 'loading' });
  const [weatherTick, setWeatherTick] = useState(0);
  const predictionsVersion = useRealtimeVersion('predictions');
  const notificationsVersion = useRealtimeVersion('notifications');

  const [notifOwner, setNotifOwner] = useState<string | null>(userId);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifStatus, setNotifStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [notifItems, setNotifItems] = useState<NotificationItem[]>([]);
  const [notifBusy, setNotifBusy] = useState(false);
  const [notifMutationError, setNotifMutationError] = useState<string | null>(null);
  const mounted = useRef(true);
  const notifRequest = useRef<AbortController | null>(null);

  if (notifOwner !== userId) {
    setNotifOwner(userId);
    setNotifOpen(false);
    setNotifItems([]);
    setNotifStatus('loading');
    setNotifMutationError(null);
  }

  useEffect(() => {
    setSwipeLocked(notifOpen);
    return () => setSwipeLocked(false);
  }, [notifOpen, setSwipeLocked]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      notifRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isUser) return;
    const controller = new AbortController();
    void fetchGardenWeather({
      request: globalThis.fetch,
      signal: controller.signal,
    }).then((result) => {
      if (!controller.signal.aborted) setWeather(result);
    });
    return () => controller.abort();
  }, [isUser, weatherTick]);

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
      if (result.kind !== 'loaded') {
        setHistory({ status: 'error' });
        return;
      }
      setHistory({ status: 'loaded', items: result.items });
      const withImages = result.items.filter((item): item is typeof item & { imageId: string } => Boolean(item.imageId));
      if (withImages.length === 0) return;
      void Promise.all(
        withImages.map(async (item) => {
          const uri = await fetchAuthorizedPredictionImage(item.id, item.imageId, {
            readToken: sessionToken.readToken,
            request: fetch,
            apiOrigin: process.env.EXPO_PUBLIC_API_URL,
            allowHttp: __DEV__,
            signal: controller.signal,
          });
          return [item.id, uri] as const;
        }),
      ).then((entries) => {
        if (controller.signal.aborted) return;
        const uriById = new Map(entries.filter((entry): entry is readonly [string, string] => Boolean(entry[1])));
        if (uriById.size === 0) return;
        setHistory((current) => {
          if (current.status !== 'loaded') return current;
          return {
            status: 'loaded',
            items: current.items.map((item) => {
              const imageUri = uriById.get(item.id);
              return imageUri ? { ...item, imageUri } : item;
            }),
          };
        });
      });
    });
    return () => controller.abort();
  }, [isUser, retryTick, predictionsVersion]);

  const handleAuthFailure = useCallback(
    async (failure: AccountFailure) => {
      if (!userId || (failure.kind !== 'expired' && failure.kind !== 'unsupported')) return false;
      const cleared = await clearSession(userId, failure.kind);
      if (cleared && mounted.current) {
        setNotifOpen(false);
        router.replace('/account');
      }
      return true;
    },
    [clearSession, userId],
  );

  const loadLatestNotifications = useCallback(() => {
    if (!isUser) return undefined;
    notifRequest.current?.abort();
    const controller = new AbortController();
    notifRequest.current = controller;
    void loadNotifications(1, {
      ...sessionToken,
      request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
      signal: controller.signal,
    }).then(async (result) => {
      if (controller.signal.aborted || result.kind === 'cancelled') return;
      if (result.kind === 'loaded') {
        setNotifItems(result.items);
        setNotifStatus('loaded');
        setNotifMutationError(null);
        return;
      }
      if (await handleAuthFailure(result)) return;
      if (!controller.signal.aborted) setNotifStatus('error');
    });
    return () => controller.abort();
  }, [isUser, handleAuthFailure]);

  useFocusEffect(loadLatestNotifications);

  useEffect(() => {
    if (!isUser || notificationsVersion === 0) return;
    return loadLatestNotifications();
  }, [isUser, notificationsVersion, loadLatestNotifications]);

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
    setNotifMutationError(null);
    setNotifOpen(true);
    loadLatestNotifications();
  }

  function handleOpenAllNotifications() {
    setNotifOpen(false);
    router.push('/notifications');
  }

  async function markItemReadInPopover(item: NotificationItem) {
    if (item.readAt || notifBusy) return;
    const previous = notifItems;
    const nowIso = new Date().toISOString();
    setNotifMutationError(null);
    setNotifItems((prev) =>
      prev.map((entry) => (entry.id === item.id ? { ...entry, readAt: nowIso } : entry)),
    );
    const result = await markNotificationRead(item.id, {
      ...sessionToken,
      request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
    });
    if (!mounted.current || result.kind === 'updated') return;
    setNotifItems(previous);
    if (!(await handleAuthFailure(result))) {
      setNotifMutationError('Không thể cập nhật thông báo. Vui lòng thử lại.');
    }
  }

  function handleSelectNotification(item: NotificationItem) {
    setNotifOpen(false);
    void markItemReadInPopover(item);
    router.push({ pathname: '/notifications', params: { openId: item.id } });
  }

  async function handleMarkAllRead() {
    if (notifBusy) return;
    const previous = notifItems;
    setNotifBusy(true);
    setNotifMutationError(null);
    const nowIso = new Date().toISOString();
    setNotifItems((prev) => prev.map((entry) => (entry.readAt ? entry : { ...entry, readAt: nowIso })));
    try {
      const result = await updateAllNotifications(false, {
        ...sessionToken,
        request: fetch,
        apiOrigin: process.env.EXPO_PUBLIC_API_URL,
        allowHttp: __DEV__,
      });
      if (!mounted.current || result.kind === 'updated') return;
      setNotifItems(previous);
      if (!(await handleAuthFailure(result))) {
        setNotifMutationError('Không thể đánh dấu đã đọc. Vui lòng thử lại.');
      }
    } finally {
      if (mounted.current) setNotifBusy(false);
    }
  }

  return (
    <>
      <HomeScreen
        isAuthenticated={isUser}
        fullName={session.status === 'user' ? session.fullName : undefined}
        history={history}
        weather={isUser ? weather : undefined}
        onDiagnose={() => router.push('/(tabs)/diagnosis')}
        onCatalog={() => router.push('/(tabs)/catalog')}
        onHistory={() => router.push('/(tabs)/history')}
        onProfiles={() => router.push('/profiles')}
        onNotifications={handleOpenNotifications}
        unreadNotificationCount={unreadCount}
        onSelectPrediction={(id) => router.push({ pathname: '/prediction/[id]', params: { id } })}
        onLogin={() => router.push({ pathname: '/login', params: { returnTo: '/(tabs)/home' } })}
        onRetryHistory={handleRetry}
        onRefreshWeather={() => {
          setWeather({ status: 'loading' });
          setWeatherTick((prev) => prev + 1);
        }}
      />
      {isUser && (
        <NotificationShortcutPopover
          visible={notifOpen}
          status={notifStatus}
          items={notifItems}
          unreadCount={unreadCount}
          busy={notifBusy}
          mutationError={notifMutationError}
          onClose={() => setNotifOpen(false)}
          onOpenAll={handleOpenAllNotifications}
          onRetry={() => {
            setNotifStatus('loading');
            setNotifMutationError(null);
            loadLatestNotifications();
          }}
          onSelectItem={handleSelectNotification}
          onSwipeMarkRead={(item) => void markItemReadInPopover(item)}
          onMarkAllRead={() => void handleMarkAllRead()}
        />
      )}
    </>
  );
}
