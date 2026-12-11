import { fetch } from 'expo/fetch';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { restoreSession } from '@/features/auth/restoreSession';
import { useStartupSession } from '@/features/auth/StartupSession';
import { runSignalRLongPolling, type RealtimeScope } from '@/lib/realtime/signalrLongPolling';
import { sessionToken } from '@/lib/storage/sessionToken';

type ScopeVersions = Record<RealtimeScope, number>;

const INITIAL_VERSIONS: ScopeVersions = {
  predictions: 0,
  notifications: 0,
  profiles: 0,
  account: 0,
  catalog: 0,
};

interface RealtimeEventsContextValue {
  versions: ScopeVersions;
  bumpScopes: (scopes: readonly RealtimeScope[]) => void;
}

const RealtimeEventsContext = createContext<RealtimeEventsContextValue>({
  versions: INITIAL_VERSIONS,
  bumpScopes: () => {},
});

/**
 * Connects authenticated mobile sessions to the backend SignalR LongPolling hub
 * (`/api/session-events`) and increments per-scope invalidation versions on `DataChanged`
 * events or when returning to foreground.
 */
export function RealtimeEventsProvider({ children }: { children: ReactNode }) {
  const { session, clearSession } = useStartupSession();
  const isUser = session.status === 'user';
  const userId = isUser ? session.userId : null;
  const [versions, setVersions] = useState<ScopeVersions>(INITIAL_VERSIONS);
  const [foreground, setForeground] = useState(() => AppState.currentState === 'active');
  const wasBackground = useRef(false);

  const bumpScopes = useCallback((scopes: readonly RealtimeScope[]) => {
    if (scopes.length === 0) return;
    setVersions((current) => {
      const next = { ...current };
      for (const scope of scopes) {
        next[scope] = current[scope] + 1;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const active = state === 'active';
      setForeground(active);
      if (!active) {
        wasBackground.current = true;
      } else if (wasBackground.current && isUser) {
        wasBackground.current = false;
        bumpScopes(['predictions', 'notifications', 'profiles', 'account']);
      }
    });
    return () => subscription.remove();
  }, [bumpScopes, isUser]);

  useEffect(() => {
    if (!isUser || !userId || !foreground) return;
    if (process.env.NODE_ENV === 'test') return;
    const controller = new AbortController();
    void runSignalRLongPolling({
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
      readToken: sessionToken.readToken,
      request: fetch,
      signal: controller.signal,
      onDataChanged: (scope) => bumpScopes([scope]),
      onSessionRevoked: () => {
        void clearSession(userId, 'expired');
      },
      onUnauthorized: async () => {
        const result = await restoreSession({
          ...sessionToken,
          apiOrigin: process.env.EXPO_PUBLIC_API_URL,
          allowHttp: __DEV__,
          request: fetch,
        });
        if (result.status === 'guest') {
          await clearSession(userId, 'expired');
        }
      },
    });
    return () => controller.abort();
  }, [bumpScopes, clearSession, foreground, isUser, userId]);

  return (
    <RealtimeEventsContext.Provider value={{ versions, bumpScopes }}>
      {children}
    </RealtimeEventsContext.Provider>
  );
}

export function useRealtimeVersion(scope: RealtimeScope): number {
  return useContext(RealtimeEventsContext).versions[scope];
}
