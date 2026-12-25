'use client';

import { useState, useEffect, useCallback, useRef, useMemo, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { Plant, Disease, UserProfile, DiagnosisResult, Toast } from '@/types';
import { SessionIssueModal } from '@/components/modals/SessionIssueModal';
import { SESSION_ISSUE_EVENT, getSessionIssue, type SessionIssue } from '@/services/sessionFetch';
import {
  type AuthSession,
  type AuthUser,
  clearAuthSession,
  restoreAuthSession,
  revokeSession,
  updateStoredAuthUser,
} from '@/services/authApi';
import { getPlants, getDiseases } from '@/services/catalogApi';
import {
  createAgriculturalProfile,
  deleteAgriculturalProfile,
  getAgriculturalProfiles,
  updateAgriculturalProfile,
  type AgriculturalProfile,
  type AgriculturalProfileInput,
} from '@/services/agriculturalProfileApi';
import {
  getPredictionHistory,
  deletePrediction,
  getPredictionById,
} from '@/services/predictionApi';
import { InitialPasswordScreen } from '@/components/modals/InitialPasswordScreen';
import { LoginModal } from '@/components/modals/LoginModal';
import { NotificationsModal } from '@/components/modals/NotificationsModal';
import { HistoryDetailModal } from '@/components/modals/HistoryDetailModal';
import { ToastContainer } from '@/components/common/ToastContainer';
import { AppSplashScreen } from '@/components/common/AppSplashScreen';
import { AdminLoginSuccessScreen } from '@/features/admin/AdminLoginSuccessScreen';
import { SeedlingLoadingScreen } from '@/components/common/SeedlingLoadingScreen';
import {
  AgriculturalProfileContext,
  AuthContext,
  CatalogContext,
  FeedbackContext,
  HistoryContext,
} from './AppContexts';
import { guestProfile, createUserProfile, readGuestHistory } from './sessionProfile';
import { isPublicCatalogPath } from '@/features/knowledge/catalogUi';
import { useUserNotifications } from './useUserNotifications';
import { useSessionEvents } from '@/hooks/useSessionEvents';

const AUTH_NOTICE_DURATION_MS = 4000;

export function AppProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const publicPage = isPublicCatalogPath(pathname) || pathname === '/diagnose';
  const router = useRouter();
  const [sessionIssue, setSessionIssue] = useState<SessionIssue | null>(getSessionIssue);
  useEffect(() => {
    const receive = (event: Event) => setSessionIssue((event as CustomEvent<SessionIssue>).detail);
    window.addEventListener(SESSION_ISSUE_EVENT, receive);
    return () => window.removeEventListener(SESSION_ISSUE_EVENT, receive);
  }, []);
  const returnPathRef = useRef<string | null>(null);
  const restoredStartupRef = useRef(false);
  const [hasEnteredApp, setHasEnteredApp] = useState(false);
  // true while restoreAuthSession() is in-flight — prevents IntroPage flash on reload
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  const [logoutName, setLogoutName] = useState<string | null>(null);
  // Wait for startup data and the finite brand entrance before entering the app
  const [loginPendingSession, setLoginPendingSession] = useState<AuthSession | null>(null);
  const [startupError, setStartupError] = useState('');
  const [startupData, setStartupData] = useState<{
    data: [Plant[], Disease[], DiagnosisResult[], AgriculturalProfile[]];
    profileVersion: number;
  } | null>(null);
  const [entranceReady, setEntranceReady] = useState(false);
  const [noticeReady, setNoticeReady] = useState(false);
  const finishEntrance = useCallback(() => setEntranceReady(true), []);
  const [authEntryMode, setAuthEntryMode] = useState<'login' | 'register'>('login');

  // Navigation

  const [plants, setPlants] = useState<Plant[]>([]);
  const [diseases, setDiseases] = useState<Disease[]>([]);
  // User Profile
  const [userProfile, setUserProfile] = useState<UserProfile>(guestProfile);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const currentSession = authSession ?? loginPendingSession;
  const passwordSetupPending = currentSession?.user.requiresPasswordSetup === true;
  const profileToken = passwordSetupPending ? undefined : currentSession?.token;
  const diagnosisToken = pathname === '/diagnose' ? profileToken : undefined;
  const profileTokenRef = useRef(profileToken);
  profileTokenRef.current = sessionIssue ? undefined : profileToken;
  const activeSessionRef = useRef(authSession);
  activeSessionRef.current = authSession;
  const profileVersionRef = useRef(0);
  const profileRefreshRef = useRef<{ token: string } | null>(null);
  const [agriculturalProfiles, setAgriculturalProfiles] = useState<AgriculturalProfile[]>([]);
  const [pendingProfileOperations, setPendingProfileOperations] = useState(0);
  const agriculturalProfilesLoading = pendingProfileOperations > 0;
  const [agriculturalProfilesError, setAgriculturalProfilesError] = useState<string | null>(null);

  const beginProfileOperation = useCallback(() => {
    setPendingProfileOperations((count) => count + 1);
    let finished = false;
    return () => {
      if (finished) return;
      finished = true;
      setPendingProfileOperations((count) => count - 1);
    };
  }, []);

  const refreshAgriculturalProfiles = useCallback(
    async (
      token: string,
      fallbackError = 'Không thể cập nhật số lượt chẩn đoán. Vui lòng tải lại trang.',
    ) => {
      const request = { token };
      profileRefreshRef.current = request;
      const canApply = () =>
        profileRefreshRef.current === request && profileTokenRef.current === token;
      try {
        const profiles = await getAgriculturalProfiles(token);
        if (!canApply()) return;
        setAgriculturalProfiles(profiles);
        setAgriculturalProfilesError(null);
      } catch (error) {
        if (canApply())
          setAgriculturalProfilesError(error instanceof Error ? error.message : fallbackError);
      } finally {
        if (profileRefreshRef.current === request) profileRefreshRef.current = null;
      }
    },
    [],
  );

  const invalidateProfileReads = useCallback(
    (token: string) => {
      profileVersionRef.current++;
      // A replacement keeps count updates from overlapping history deletions.
      if (profileRefreshRef.current?.token === token) void refreshAgriculturalProfiles(token);
    },
    [refreshAgriculturalProfiles],
  );

  // Public diagnosis stays mounted during login; load account choices in the background.
  useEffect(() => {
    if (!diagnosisToken) return;
    const finish = beginProfileOperation();
    setAgriculturalProfilesError(null);
    // The session can still use this list after the diagnosis page releases its loading state.
    void refreshAgriculturalProfiles(diagnosisToken, 'Không thể tải hồ sơ.').finally(finish);
    return finish;
  }, [beginProfileOperation, diagnosisToken, refreshAgriculturalProfiles]);

  // Diagnosis History with LocalStorage Persistence
  const [history, setHistory] = useState<DiagnosisResult[]>([]);
  const [isHistoryReady, setIsHistoryReady] = useState(false);

  useEffect(() => {
    setHistory(readGuestHistory());
    setIsHistoryReady(true);
  }, []);

  // Guest history belongs to this tab, never persistent browser storage.
  useEffect(() => {
    if (!isHistoryReady || authSession || loginPendingSession) return;
    try {
      sessionStorage.setItem('leafai_guest_history', JSON.stringify(history));
    } catch (e) {
      console.warn('Could not save history to localStorage', e);
    }
  }, [history, isHistoryReady, authSession, loginPendingSession]);

  useEffect(() => {
    let isActive = true;
    restoreAuthSession().then((session) => {
      if (!isActive) return;
      if (session) {
        restoredStartupRef.current = true;
        if (session.user.role === 'Admin') setEntranceReady(true);
        setLoginPendingSession(session);
      }
      // Always mark restore as done so the correct UI is shown
      setIsRestoringSession(false);
    });
    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!loginPendingSession) return;
    if (restoredStartupRef.current) {
      setNoticeReady(true);
      return;
    }
    setNoticeReady(false);
    const timer = window.setTimeout(() => setNoticeReady(true), AUTH_NOTICE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [loginPendingSession]);

  useEffect(() => {
    if (
      sessionIssue ||
      !loginPendingSession ||
      loginPendingSession.user.requiresPasswordSetup ||
      publicPage
    )
      return;
    if (loginPendingSession.user.role === 'Admin' && pathname === '/') {
      return;
    }
    let isActive = true;
    setStartupData(null);
    setStartupError('');
    const timeout = setTimeout(() => {
      if (isActive) {
        isActive = false;
        setStartupError('Kết nối quá lâu. Vui lòng thử lại.');
      }
    }, 15000);
    const profileVersion = profileVersionRef.current;
    Promise.all([
      getPlants(),
      getDiseases(),
      getPredictionHistory(loginPendingSession.token),
      getAgriculturalProfiles(loginPendingSession.token),
    ])
      .then((data) => {
        if (isActive) setStartupData({ data, profileVersion });
      })
      .catch((error) => {
        if (isActive)
          setStartupError(error instanceof Error ? error.message : 'Không thể kết nối.');
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      isActive = false;
      clearTimeout(timeout);
    };
  }, [loginPendingSession, pathname, publicPage, sessionIssue]);

  useEffect(() => {
    if (
      loginPendingSession?.user.role === 'Admin' &&
      pathname === '/' &&
      entranceReady &&
      noticeReady
    ) {
      router.replace('/admin');
    }
  }, [loginPendingSession, pathname, entranceReady, noticeReady, router]);

  useEffect(() => {
    if (
      sessionIssue ||
      !loginPendingSession ||
      loginPendingSession.user.requiresPasswordSetup ||
      !startupData ||
      !noticeReady ||
      (loginPendingSession.user.role === 'Admin' && !entranceReady)
    )
      return;
    const [startupPlants, startupDiseases, startupHistory, startupProfiles] = startupData.data;
    setPlants(startupPlants);
    setDiseases(
      startupDiseases.filter((disease) =>
        startupPlants.some((plant) => plant.id === disease.plantId),
      ),
    );
    setHistory(startupHistory);
    if (startupData.profileVersion === profileVersionRef.current) {
      setAgriculturalProfiles(startupProfiles);
      setAgriculturalProfilesError(null);
    } else {
      void refreshAgriculturalProfiles(loginPendingSession.token);
    }
    setAuthSession(loginPendingSession);
    setUserProfile(createUserProfile(loginPendingSession));
    if (pathname === '/') router.replace(returnPathRef.current ?? '/home');
    setLoginPendingSession(null);
    setHasEnteredApp(true);
    restoredStartupRef.current = false;
  }, [
    loginPendingSession,
    startupData,
    entranceReady,
    noticeReady,
    pathname,
    refreshAgriculturalProfiles,
    router,
    sessionIssue,
  ]);

  useEffect(() => {
    if (sessionIssue || isRestoringSession || loginPendingSession || logoutName !== null) return;
    if (!hasEnteredApp && pathname !== '/' && !publicPage) {
      returnPathRef.current = pathname;
      router.replace('/');
    } else if (hasEnteredApp && pathname === '/') {
      router.replace(returnPathRef.current ?? '/home');
    } else if (hasEnteredApp) {
      returnPathRef.current = null;
    }
  }, [
    isRestoringSession,
    sessionIssue,
    loginPendingSession,
    logoutName,
    hasEnteredApp,
    pathname,
    publicPage,
    router,
  ]);

  useEffect(() => {
    if (logoutName === null || pathname !== '/') return;
    const timer = window.setTimeout(() => setLogoutName(null), AUTH_NOTICE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [logoutName, pathname]);

  // Toast Notifications
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Modals
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const userNotifications = useUserNotifications(authSession?.token, isNotificationsOpen);
  const quickNotifications = useUserNotifications(authSession?.token, !sessionIssue, true);
  const { refresh: refreshInbox, setPage: setNotificationPage } = userNotifications;
  const { refresh: refreshQuick } = quickNotifications;
  const refreshNotifications = useCallback(() => {
    refreshInbox();
    refreshQuick();
  }, [refreshInbox, refreshQuick]);
  useSessionEvents(
    authSession?.token ?? loginPendingSession?.token,
    Boolean(sessionIssue),
    refreshNotifications,
  );
  const [isHistoryDetailOpen, setIsHistoryDetailOpen] = useState(false);
  const [historyDetailResult, setHistoryDetailResult] = useState<DiagnosisResult | null>(null);

  const openAuthentication = useCallback((mode: 'login' | 'register') => {
    setAuthEntryMode(mode);
    setIsLoginOpen(true);
  }, []);

  // Toast dispatch helper
  const addToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // History Actions
  const handleDeleteHistoryItem = useCallback(
    async (id: string) => {
      try {
        if (authSession) await deletePrediction(id, authSession.token);
        if (activeSessionRef.current !== authSession) return;
        setHistory((prev) => prev.filter((item) => item.id !== id));
        addToast({
          type: 'info',
          title: 'Đã xóa bản ghi',
          message: authSession
            ? 'Kết quả đã được xóa khỏi tài khoản.'
            : 'Kết quả đã được xóa khỏi trình duyệt.',
        });
        if (authSession) await refreshAgriculturalProfiles(authSession.token);
      } catch (error) {
        addToast({
          type: 'error',
          title: 'Không thể xóa kết quả',
          message: error instanceof Error ? error.message : 'Vui lòng thử lại.',
        });
      }
    },
    [authSession, addToast, refreshAgriculturalProfiles],
  );

  const handleViewHistoryItem = useCallback(
    async (result: DiagnosisResult) => {
      if (!authSession) {
        setHistoryDetailResult(result);
        setIsHistoryDetailOpen(true);
        return;
      }
      try {
        const details = await getPredictionById(result.id, authSession.token);
        setHistoryDetailResult(details);
        setIsHistoryDetailOpen(true);
      } catch (error) {
        addToast({
          type: 'error',
          title: 'Không thể tải chi tiết',
          message: error instanceof Error ? error.message : 'Vui lòng thử lại.',
        });
      }
    },
    [authSession, addToast],
  );

  const handleAuthSuccess = useCallback(
    (session: AuthSession) => {
      // Reuse the admin entrance even when login starts on a public lookup page.
      if (session.user.role === 'Admin' && publicPage) router.replace('/');
      setEntranceReady(false);
      setNoticeReady(false);
      setStartupData(null);
      setStartupError('');
      setLoginPendingSession(session);
      setIsLoginOpen(false);
    },
    [publicPage, router],
  );

  const logoutPending = useRef(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const logout = useCallback(async () => {
    if (logoutPending.current) return;
    const session = authSession ?? loginPendingSession;
    logoutPending.current = true;
    setIsLoggingOut(true);
    try {
      if (session) await revokeSession(session.token);
    } catch {
      if (!session?.user.requiresPasswordSetup) {
        addToast({
          type: 'error',
          title: 'Chưa thể đăng xuất',
          message: 'Không thể thu hồi phiên. Vui lòng kiểm tra kết nối và thử lại.',
        });
      }
      return false;
    } finally {
      logoutPending.current = false;
      setIsLoggingOut(false);
    }
    setLogoutName(session?.user.fullName ?? '');
    clearAuthSession();
    setAuthSession(null);
    setLoginPendingSession(null);
    setStartupData(null);
    setUserProfile(guestProfile);
    setAgriculturalProfiles([]);
    setAgriculturalProfilesError(null);
    setHistory(readGuestHistory());
    returnPathRef.current = null;
    router.replace('/');
    setHasEnteredApp(false);
    return true;
  }, [router, authSession, loginPendingSession, addToast]);
  const updateProfile = useCallback(
    (updated: UserProfile) => {
      setUserProfile(updated);
      addToast({
        type: 'success',
        title: 'Đã cập nhật thông tin hiển thị',
        message: 'Thay đổi chỉ được giữ trong phiên hiện tại, chưa lưu vào tài khoản.',
      });
    },
    [addToast],
  );
  const addPrediction = useCallback(
    (result: DiagnosisResult) =>
      setHistory((current) => [result, ...current.filter((item) => item.id !== result.id)]),
    [],
  );
  const updateAccount = useCallback((user: AuthUser) => {
    setAuthSession((current) => (current?.user.id === user.id ? { ...current, user } : current));
    setUserProfile((current) => ({
      ...current,
      name: user.fullName,
      email: user.email,
      avatarUrl: user.avatarUrl ?? '',
    }));
    updateStoredAuthUser(user);
  }, []);
  const removeProfilePrediction = useCallback(
    (profileId: string, predictionId: string) => {
      if (!authSession || profileTokenRef.current !== authSession.token) return;
      setHistory((current) =>
        current.map((item) =>
          item.id === predictionId && item.agriculturalProfileId === profileId
            ? { ...item, agriculturalProfileId: null }
            : item,
        ),
      );
      setAgriculturalProfiles((current) =>
        current.map((profile) =>
          profile.id === profileId
            ? { ...profile, predictionCount: Math.max(0, profile.predictionCount - 1) }
            : profile,
        ),
      );
      invalidateProfileReads(authSession.token);
    },
    [authSession, invalidateProfileReads],
  );
  const recordProfilePrediction = useCallback(
    (profileId: string, predictionId: string) => {
      if (!profileToken || profileTokenRef.current !== profileToken) return;
      setHistory((current) =>
        current.map((item) =>
          item.id === predictionId ? { ...item, agriculturalProfileId: profileId } : item,
        ),
      );
      setAgriculturalProfiles((current) =>
        current.map((profile) =>
          profile.id === profileId
            ? { ...profile, predictionCount: profile.predictionCount + 1 }
            : profile,
        ),
      );
      invalidateProfileReads(profileToken);
    },
    [profileToken, invalidateProfileReads],
  );
  const createProfile = useCallback(
    async (input: AgriculturalProfileInput) => {
      const session = authSession ?? loginPendingSession;
      if (!session) throw new Error('Vui lòng đăng nhập để quản lý hồ sơ nông nghiệp.');
      const finish = beginProfileOperation();
      setAgriculturalProfilesError(null);
      try {
        const created = await createAgriculturalProfile(session.token, input);
        if (profileTokenRef.current === session.token) {
          setAgriculturalProfiles((current) => [
            created,
            ...current.filter((profile) => profile.id !== created.id),
          ]);
          invalidateProfileReads(session.token);
        }
        return created;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Không thể tạo hồ sơ.';
        setAgriculturalProfilesError(message);
        throw error;
      } finally {
        finish();
      }
    },
    [authSession, loginPendingSession, beginProfileOperation, invalidateProfileReads],
  );
  const updateAgriculturalProfileState = useCallback(
    async (id: string, input: AgriculturalProfileInput) => {
      if (!authSession) throw new Error('Vui lòng đăng nhập để quản lý hồ sơ nông nghiệp.');
      const finish = beginProfileOperation();
      setAgriculturalProfilesError(null);
      try {
        const updated = await updateAgriculturalProfile(id, authSession.token, input);
        if (profileTokenRef.current === authSession.token) {
          setAgriculturalProfiles((current) =>
            current.map((profile) => (profile.id === id ? updated : profile)),
          );
          invalidateProfileReads(authSession.token);
        }
        return updated;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Không thể cập nhật hồ sơ.';
        setAgriculturalProfilesError(message);
        throw error;
      } finally {
        finish();
      }
    },
    [authSession, beginProfileOperation, invalidateProfileReads],
  );
  const deleteAgriculturalProfileState = useCallback(
    async (id: string) => {
      if (!authSession) throw new Error('Vui lòng đăng nhập để quản lý hồ sơ nông nghiệp.');
      const finish = beginProfileOperation();
      setAgriculturalProfilesError(null);
      try {
        await deleteAgriculturalProfile(id, authSession.token);
        if (profileTokenRef.current !== authSession.token) return;
        setHistory((current) =>
          current.map((item) =>
            item.agriculturalProfileId === id ? { ...item, agriculturalProfileId: null } : item,
          ),
        );
        setAgriculturalProfiles((current) => current.filter((profile) => profile.id !== id));
        invalidateProfileReads(authSession.token);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Không thể xóa hồ sơ.';
        setAgriculturalProfilesError(message);
        throw error;
      } finally {
        finish();
      }
    },
    [authSession, beginProfileOperation, invalidateProfileReads],
  );
  const openNotifications = useCallback(() => {
    setNotificationPage(1);
    setIsNotificationsOpen(true);
  }, [setNotificationPage]);
  const catalog = useMemo(() => ({ plants, diseases }), [plants, diseases]);
  const auth = useMemo(
    () => ({
      session: authSession ?? (publicPage ? loginPendingSession : null),
      profile:
        !authSession && publicPage && loginPendingSession
          ? createUserProfile(loginPendingSession)
          : userProfile,
      openAuthentication,
      logout,
      updateProfile,
      updateAccount,
    }),
    [
      authSession,
      userProfile,
      publicPage,
      loginPendingSession,
      openAuthentication,
      logout,
      updateProfile,
      updateAccount,
    ],
  );
  const historyState = useMemo(
    () => ({
      history,
      addPrediction,
      deleteHistoryItem: handleDeleteHistoryItem,
      viewHistoryItem: handleViewHistoryItem,
    }),
    [history, addPrediction, handleDeleteHistoryItem, handleViewHistoryItem],
  );
  const feedback = {
    notifications: quickNotifications.notifications,
    unreadCount: quickNotifications.totalCount,
    notificationsLoading: quickNotifications.loading,
    notificationsError: quickNotifications.error,
    retryNotifications: refreshQuick,
    markNotificationRead: (id: string) => quickNotifications.update(false, [id]),
    openNotifications,
  };
  const agriculturalProfileState = useMemo(
    () => ({
      profiles: agriculturalProfiles,
      isLoading: agriculturalProfilesLoading,
      error: agriculturalProfilesError,
      createProfile,
      recordPrediction: recordProfilePrediction,
      removePrediction: removeProfilePrediction,
      updateProfile: updateAgriculturalProfileState,
      deleteProfile: deleteAgriculturalProfileState,
    }),
    [
      agriculturalProfiles,
      agriculturalProfilesLoading,
      agriculturalProfilesError,
      createProfile,
      recordProfilePrediction,
      removeProfilePrediction,
      updateAgriculturalProfileState,
      deleteAgriculturalProfileState,
    ],
  );

  if (sessionIssue)
    return (
      <SessionIssueModal
        issue={sessionIssue}
        onConfirm={() => {
          clearAuthSession();
          setSessionIssue(null);
          setAuthSession(null);
          setLoginPendingSession(null);
          setStartupData(null);
          setUserProfile(guestProfile);
          setAgriculturalProfiles([]);
          setAgriculturalProfilesError(null);
          setHistory(readGuestHistory());
          setIsNotificationsOpen(false);
          setIsHistoryDetailOpen(false);
          setHasEnteredApp(false);
          returnPathRef.current = null;
          router.replace('/');
          setIsLoginOpen(true);
        }}
      />
    );
  if (passwordSetupPending && currentSession) {
    return (
      <InitialPasswordScreen
        key={currentSession.token}
        token={currentSession.token}
        onSignOut={logout}
        onSaved={() => {
          const user = { ...currentSession.user, requiresPasswordSetup: false };
          updateStoredAuthUser(user);
          setLoginPendingSession((session) =>
            session?.token === currentSession.token ? { ...session, user } : session,
          );
          setAuthSession((session) =>
            session?.token === currentSession.token ? { ...session, user } : session,
          );
        }}
      />
    );
  }
  if (isLoggingOut) return <SeedlingLoadingScreen mode="logging-out" />;
  if (logoutName !== null) return <SeedlingLoadingScreen mode="logout" userName={logoutName} />;
  if (isRestoringSession && !publicPage) return <AppSplashScreen />;
  if (loginPendingSession && !publicPage) {
    const startupProps = {
      userName: loginPendingSession.user.fullName,
      error: startupError,
      onRetry: () => setLoginPendingSession((session) => (session ? { ...session } : null)),
      onCancel: async () => {
        try {
          await revokeSession(loginPendingSession.token);
        } catch {
          setStartupError('Chưa thể thu hồi phiên. Vui lòng thử lại.');
          return;
        }
        clearAuthSession();
        restoredStartupRef.current = false;
        setLoginPendingSession(null);
        setStartupData(null);
        setEntranceReady(false);
        returnPathRef.current = null;
        router.replace('/');
      },
    };
    if (restoredStartupRef.current) return <AppSplashScreen {...startupProps} />;
    return loginPendingSession.user.role === 'Admin' ? (
      <AdminLoginSuccessScreen {...startupProps} onAnimationComplete={finishEntrance} />
    ) : (
      <SeedlingLoadingScreen {...startupProps} />
    );
  }
  // UI gate only. The API remains responsible for authorization.
  if (!hasEnteredApp && pathname !== '/' && !publicPage) return <AppSplashScreen />;

  return (
    <AuthContext value={auth}>
      <CatalogContext value={catalog}>
        <HistoryContext value={historyState}>
          <AgriculturalProfileContext value={agriculturalProfileState}>
            <FeedbackContext value={feedback}>
              {children}
              <ToastContainer toasts={toasts} onDismiss={removeToast} />
              <LoginModal
                isOpen={isLoginOpen}
                initialMode={authEntryMode}
                onClose={() => setIsLoginOpen(false)}
                onAuthSuccess={handleAuthSuccess}
              />
              <NotificationsModal
                isOpen={isNotificationsOpen}
                onClose={() => setIsNotificationsOpen(false)}
                notifications={userNotifications.notifications}
                onUpdate={async (dismiss, ids) => {
                  const result = await userNotifications.update(dismiss, ids);
                  refreshQuick();
                  return result;
                }}
                loading={userNotifications.loading}
                busy={userNotifications.busy}
                error={userNotifications.error}
                onRetry={userNotifications.refresh}
                page={userNotifications.page}
                totalPages={userNotifications.totalPages}
                onPageChange={userNotifications.setPage}
              />
              <HistoryDetailModal
                isOpen={isHistoryDetailOpen}
                result={historyDetailResult}
                onClose={() => setIsHistoryDetailOpen(false)}
                onAnalyzeNew={() => {
                  setIsHistoryDetailOpen(false);
                  router.push('/diagnose');
                }}
              />
            </FeedbackContext>
          </AgriculturalProfileContext>
        </HistoryContext>
      </CatalogContext>
    </AuthContext>
  );
}
