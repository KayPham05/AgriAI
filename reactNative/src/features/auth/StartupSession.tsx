import { fetch } from 'expo/fetch';
import { Alert } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { restoreSession, type RestoredSession } from '@/features/auth/restoreSession';
import { sessionToken } from '@/lib/storage/sessionToken';
import { signOutAccount } from '@/features/account/accountApi';

export type GuestNotice = 'expired' | 'unsupported' | 'signed-out' | 'offline-sign-out' | 'password-changed' | 'account-deleted';

type SignedInSession = Extract<RestoredSession, { status: 'user' }>;

type StartupSession = {
  session: RestoredSession | { status: 'loading' };
  isStartupWelcomePending: boolean;
  canRetry: boolean;
  retry: () => void;
  startAuthenticatedSession: (user: Omit<SignedInSession, 'status'>) => void;
  completePasswordSetup: (account: SignedInSession) => void;
  clearSession: (userId: string, notice: GuestNotice) => Promise<boolean>;
  registerBeforeSessionEnd: (flush: () => Promise<boolean>) => () => void;
  signOut: () => Promise<boolean>;
  isEndingSession: boolean;
  signOutError: boolean;
  farewell: { fullName: string; serverConfirmed: boolean } | null;
  dismissFarewell: () => void;
  guestNotice: GuestNotice | null;
};

const StartupSessionContext = createContext<StartupSession | null>(null);
const STARTUP_WELCOME_MIN_MS = 750;

export function StartupSessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StartupSession['session']>({ status: 'loading' });
  const [isStartupWelcomePending, setStartupWelcomePending] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [isEndingSession, setIsEndingSession] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [farewell, setFarewell] = useState<StartupSession['farewell']>(null);
  const [guestNotice, setGuestNotice] = useState<GuestNotice | null>(null);
  const current = useRef<StartupSession['session']>({ status: 'loading' });
  const generation = useRef(0);
  const ending = useRef(false);
  const beforeSessionEnd = useRef<(() => Promise<boolean>) | null>(null);
  const registerBeforeSessionEnd = useCallback((flush: () => Promise<boolean>) => {
    beforeSessionEnd.current = flush;
    return () => {
      if (beforeSessionEnd.current === flush) beforeSessionEnd.current = null;
    };
  }, []);
  const applySession = useCallback((next: StartupSession['session']) => {
    current.current = next;
    setSession(next);
  }, []);
  const dismissFarewell = useCallback(() => setFarewell(null), []);

  useEffect(() => {
    const timer = setTimeout(() => setStartupWelcomePending(false), STARTUP_WELCOME_MIN_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const started = generation.current;
    void restoreSession({
      ...sessionToken,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
      request: fetch,
    }).then((result) => {
      if (active && started === generation.current) applySession(result);
    });
    return () => { active = false; };
  }, [attempt, applySession]);

  function retry() {
    if (session.status !== 'retry') return;
    applySession({ status: 'loading' });
    setAttempt((previous) => previous + 1);
  }

  const startAuthenticatedSession = useCallback((account: Omit<SignedInSession, 'status'>) => {
    if (ending.current) return;
    generation.current++;
    setGuestNotice(null);
    setFarewell(null);
    setSignOutError(false);
    applySession({ status: 'user', ...account });
  }, [applySession]);

  const completePasswordSetup = useCallback((account: SignedInSession) => {
    if (current.current !== account || ending.current) return;
    applySession({ status: 'user', userId: account.userId, fullName: account.fullName });
  }, [applySession]);

  const clearSession = useCallback(async (userId: string, notice: GuestNotice) => {
    if (current.current.status !== 'user' || current.current.userId !== userId || ending.current) return false;
    ending.current = true;
    generation.current++;
    setIsEndingSession(true);
    try {
      const deletesCompleted = await beforeSessionEnd.current?.();
      await sessionToken.clearToken();
      setGuestNotice(notice);
      applySession({ status: 'guest' });
      if (deletesCompleted === false) {
        Alert.alert(
          'Chưa thể xóa kết quả',
          'Hãy kiểm tra lại lịch sử chẩn đoán nếu bạn đăng nhập lại.',
        );
      }
      return true;
    } catch { setSignOutError(true); return false; }
    finally { ending.current = false; setIsEndingSession(false); }
  }, [applySession]);

  const signOut = useCallback(async () => {
    const account = current.current;
    if (account.status !== 'user' || ending.current) return false;
    ending.current = true;
    generation.current++;
    setIsEndingSession(true);
    setSignOutError(false);
    try {
      if (await beforeSessionEnd.current?.() === false) {
        setSignOutError(true);
        return false;
      }
      const result = await signOutAccount({ ...sessionToken, request: fetch,
        apiOrigin: process.env.EXPO_PUBLIC_API_URL, allowHttp: __DEV__ });
      if (result.kind === 'error') { setSignOutError(true); return false; }
      setGuestNotice(result.serverConfirmed ? 'signed-out' : 'offline-sign-out');
      setFarewell({ fullName: account.fullName, serverConfirmed: result.serverConfirmed });
      applySession({ status: 'guest' });
      return true;
    } finally { ending.current = false; setIsEndingSession(false); }
  }, [applySession]);

  const canRetry = session.status === 'retry' || (session.status === 'loading' && attempt > 0);
  return (
    <StartupSessionContext.Provider value={{ session, isStartupWelcomePending, canRetry, retry, startAuthenticatedSession, completePasswordSetup,
      clearSession, registerBeforeSessionEnd, signOut, isEndingSession, signOutError, guestNotice, farewell, dismissFarewell }}>
      {children}
    </StartupSessionContext.Provider>
  );
}

export function useStartupSession() {
  const value = useContext(StartupSessionContext);
  if (!value) throw new Error('Startup session provider is missing');
  return value;
}
