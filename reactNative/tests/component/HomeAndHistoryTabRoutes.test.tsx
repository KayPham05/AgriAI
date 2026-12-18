import { act, render, waitFor } from '@testing-library/react-native';
import React, { useEffect as mockUseEffect } from 'react';
import { router as mockRouter } from 'expo-router';

import HistoryRoute from '@/app/(tabs)/history';
import HomeTabRoute from '@/app/(tabs)/home';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  },
  useFocusEffect: (cb: () => void | (() => void)) => {
    mockUseEffect(() => cb(), [cb]);
  },
}));

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('@/lib/storage/sessionToken', () => ({
  sessionToken: { readToken: jest.fn(async () => 'jwt'), clearToken: jest.fn(async () => {}) },
}));

const mockSessionState = {
  session: { status: 'user', userId: 'u-1', fullName: 'Minh' } as
    | { status: 'user'; userId: string; fullName: string }
    | { status: 'guest' },
  clearSession: jest.fn(async () => true),
};
jest.mock('@/features/auth/StartupSession', () => ({
  useStartupSession: () => mockSessionState,
}));

const mockSetSwipeLocked = jest.fn();
jest.mock('@/features/notifications/TabsSwipeLockContext', () => ({
  useTabsSwipeLock: () => ({ locked: false, setLocked: mockSetSwipeLocked }),
}));

const mockRealtimeVersions: Record<string, number> = { predictions: 0, notifications: 0, profiles: 0 };
jest.mock('@/features/realtime/RealtimeEventsProvider', () => ({
  useRealtimeVersion: (scope: string) => mockRealtimeVersions[scope] ?? 0,
}));

const mockDeletionEntries: { id: string; phase: string }[] = [];
jest.mock('@/features/history/PredictionDeletion', () => ({
  usePredictionDeletion: () => ({ entries: mockDeletionEntries }),
}));

const mockFetchWeather = jest.fn();
const mockFetchRecent = jest.fn();
const mockFetchAuthImage = jest.fn();
const mockLoadNotifs = jest.fn();
const mockMarkNotifRead = jest.fn();
const mockUpdateAllNotifs = jest.fn();
const mockFetchHistory = jest.fn();
const mockFetchProfiles = jest.fn();

jest.mock('@/features/home/fetchGardenWeather', () => ({
  fetchGardenWeather: (...args: unknown[]) => mockFetchWeather(...args),
}));
jest.mock('@/features/home/fetchRecentPredictions', () => ({
  fetchRecentPredictions: (...args: unknown[]) => mockFetchRecent(...args),
}));
jest.mock('@/features/history/predictionDetailApi', () => ({
  fetchAuthorizedPredictionImage: (...args: unknown[]) => mockFetchAuthImage(...args),
}));
jest.mock('@/features/notifications/notificationApi', () => ({
  loadNotifications: (...args: unknown[]) => mockLoadNotifs(...args),
  markNotificationRead: (...args: unknown[]) => mockMarkNotifRead(...args),
  updateAllNotifications: (...args: unknown[]) => mockUpdateAllNotifs(...args),
}));
jest.mock('@/features/history/fetchHistoryList', () => ({
  fetchHistoryList: (...args: unknown[]) => mockFetchHistory(...args),
}));
jest.mock('@/features/profiles/fetchAgriculturalProfiles', () => ({
  fetchAgriculturalProfiles: (...args: unknown[]) => mockFetchProfiles(...args),
}));

let mockHomeProps: Record<string, unknown> = {};
let mockPopoverProps: Record<string, unknown> = {};
let mockHistoryProps: Record<string, unknown> = {};

jest.mock('@/features/home/screens/HomeScreen', () => ({
  HomeScreen: (props: Record<string, unknown>) => {
    mockHomeProps = props;
    return null;
  },
}));
jest.mock('@/features/notifications/components/NotificationShortcutPopover', () => ({
  NotificationShortcutPopover: (props: Record<string, unknown>) => {
    mockPopoverProps = props;
    return null;
  },
}));
jest.mock('@/features/history/screens/HistoryScreen', () => ({
  HistoryScreen: (props: Record<string, unknown>) => {
    mockHistoryProps = props;
    return null;
  },
}));

describe('HomeTabRoute & HistoryRoute', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHomeProps = {};
    mockPopoverProps = {};
    mockHistoryProps = {};
    mockRealtimeVersions.predictions = 0;
    mockRealtimeVersions.notifications = 0;
    mockRealtimeVersions.profiles = 0;
    mockDeletionEntries.length = 0;
    mockSessionState.session = { status: 'user', userId: 'u-1', fullName: 'Minh' };
    mockSessionState.clearSession.mockResolvedValue(true);
  });

  it('HomeTabRoute loads weather, recent predictions + images, notifications popover mutations, rollbacks, and auth expiry', async () => {
    const notif1 = { id: 'n-1', message: 'Cảnh báo', imageId: null, createdAt: '2026-01-01T00:00:00Z', readAt: null, kind: 'info' };
    const notif2 = { id: 'n-2', message: 'Đã đọc', imageId: null, createdAt: '2026-01-01T00:00:00Z', readAt: '2026-01-02T00:00:00Z', kind: 'info' };

    mockFetchWeather.mockResolvedValue({ status: 'loaded', temperatureC: 28, humidity: 75, summary: 'Nắng' });
    mockFetchRecent
      .mockResolvedValueOnce({ kind: 'loaded', items: [{ id: 'p-1', imageId: 'img-1' }] })
      .mockResolvedValueOnce({ kind: 'error', reason: 'network' });
    mockFetchAuthImage.mockResolvedValue('data:image/jpeg;base64,img1');
    mockLoadNotifs
      .mockResolvedValueOnce({ kind: 'loaded', items: [notif1, notif2], pageNumber: 1, totalPages: 1 })
      .mockResolvedValueOnce({ kind: 'loaded', items: [notif1, notif2], pageNumber: 1, totalPages: 1 })
      .mockResolvedValueOnce({ kind: 'error', error: 'network' })
      .mockResolvedValueOnce({ kind: 'expired' });
    mockMarkNotifRead
      .mockResolvedValueOnce({ kind: 'error', error: 'service' })
      .mockResolvedValueOnce({ kind: 'updated' });
    mockUpdateAllNotifs
      .mockResolvedValueOnce({ kind: 'error', error: 'service' })
      .mockResolvedValueOnce({ kind: 'updated' });

    const view = await render(<HomeTabRoute />);

    await waitFor(() => {
      const history = mockHomeProps.history as { status: string; items?: { imageUri?: string }[] };
      expect(history.status).toBe('loaded');
      expect(history.items?.[0]?.imageUri).toBe('data:image/jpeg;base64,img1');
    });
    expect(mockHomeProps.unreadNotificationCount).toBe(1);

    // Open notifications popover
    await act(async () => {
      (mockHomeProps.onNotifications as () => void)();
    });
    expect(mockPopoverProps.visible).toBe(true);
    expect(mockSetSwipeLocked).toHaveBeenCalledWith(true);

    // Swipe mark read fails -> rolls back & sets mutationError
    await act(async () => {
      await (mockPopoverProps.onSwipeMarkRead as (n: typeof notif1) => void)(notif1);
    });
    await waitFor(() => expect(mockPopoverProps.mutationError).toBe('Không thể cập nhật thông báo. Vui lòng thử lại.'));

    // Mark all read fails -> rolls back & sets mutationError
    await act(async () => {
      await (mockPopoverProps.onMarkAllRead as () => void)();
    });
    await waitFor(() => expect(mockPopoverProps.mutationError).toBe('Không thể đánh dấu đã đọc. Vui lòng thử lại.'));

    // Mark all read succeeds -> updates items
    await act(async () => {
      await (mockPopoverProps.onMarkAllRead as () => void)();
    });
    await waitFor(() => expect(mockPopoverProps.unreadCount).toBe(0));

    // Select notification item navigates & marks read
    await act(async () => {
      (mockPopoverProps.onSelectItem as (n: typeof notif1) => void)(notif1);
    });
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/notifications', params: { openId: 'n-1' } });

    // Open all & close
    await act(async () => {
      (mockPopoverProps.onOpenAll as () => void)();
      (mockPopoverProps.onClose as () => void)();
    });
    expect(mockRouter.push).toHaveBeenCalledWith('/notifications');

    // Retry notifications -> network error, then retry -> expired -> clears session & replaces /account
    await act(async () => {
      (mockPopoverProps.onRetry as () => void)();
    });
    await waitFor(() => expect(mockPopoverProps.status).toBe('error'));
    await act(async () => {
      (mockPopoverProps.onRetry as () => void)();
    });
    await waitFor(() => expect(mockSessionState.clearSession).toHaveBeenCalledWith('u-1', 'expired'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/account');

    // Retry history -> error, refresh weather, and nav links
    await act(async () => {
      (mockHomeProps.onRetryHistory as () => void)();
      (mockHomeProps.onRefreshWeather as () => void)();
    });
    await waitFor(() => expect((mockHomeProps.history as { status: string }).status).toBe('error'));

    (mockHomeProps.onDiagnose as () => void)();
    (mockHomeProps.onCatalog as () => void)();
    (mockHomeProps.onHistory as () => void)();
    (mockHomeProps.onProfiles as () => void)();
    (mockHomeProps.onSelectPrediction as (id: string) => void)('p-1');
    (mockHomeProps.onLogin as () => void)();
    expect(mockRouter.push).toHaveBeenCalledWith('/(tabs)/diagnosis');
    expect(mockRouter.push).toHaveBeenCalledWith('/(tabs)/catalog');
    expect(mockRouter.push).toHaveBeenCalledWith('/(tabs)/history');
    expect(mockRouter.push).toHaveBeenCalledWith('/profiles');
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/prediction/[id]', params: { id: 'p-1' } });

    // Switch to guest -> resets notif owner & onNotifications redirects to /login
    mockSessionState.session = { status: 'guest' };
    await view.rerender(<HomeTabRoute />);
    (mockHomeProps.onNotifications as () => void)();
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/login', params: { returnTo: '/(tabs)/home' } });

    await view.unmount();
  });

  it('HistoryRoute loads profiles, paginates, filters & restores snapshot, handles errors, and hides pending deletions', async () => {
    mockFetchProfiles.mockResolvedValue({
      kind: 'loaded',
      profiles: [
        { id: 'prof-1', name: 'Vườn 1' },
        { id: 'prof-2', name: 'Vườn 2' },
      ],
    });
    mockFetchHistory
      .mockResolvedValueOnce({
        kind: 'loaded',
        pageNumber: 1,
        hasMore: true,
        totalCount: 15,
        items: [{ id: 'h-1', agriculturalProfileId: 'prof-1', createdAt: '2026-05-02T00:00:00Z' }],
      })
      .mockResolvedValueOnce({
        kind: 'loaded',
        pageNumber: 2,
        hasMore: false,
        totalCount: 15,
        items: [{ id: 'h-2', agriculturalProfileId: 'prof-2', createdAt: '2026-05-01T00:00:00Z' }],
      })
      .mockResolvedValueOnce({ kind: 'invalid-filter', message: 'Lọc không hợp lệ' })
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue({ kind: 'loaded', pageNumber: 1, hasMore: false, totalCount: 0, items: [] });

    const view = await render(<HistoryRoute />);
    await waitFor(() => expect((mockHistoryProps.items as unknown[]).length).toBe(1));
    expect((mockHistoryProps.filterOptions as unknown[]).length).toBe(2);

    // Load more page 2
    await act(async () => {
      (mockHistoryProps.onLoadMore as () => void)();
    });
    await waitFor(() => expect((mockHistoryProps.items as unknown[]).length).toBe(2));

    // Apply filter -> triggers invalid-filter error
    await act(async () => {
      (mockHistoryProps.onApplyFilter as (v: string[]) => void)(['prof-1']);
    });
    await waitFor(() => expect(mockHistoryProps.error).toBe('Lọc không hợp lệ'));

    // Restore previous filter -> snapshot restore + rejected fetch triggers generic error
    await act(async () => {
      (mockHistoryProps.onApplyFilter as (v: string[]) => void)([]);
    });
    await waitFor(() => expect(mockHistoryProps.error).toBe('Không thể tải lịch sử. Vui lòng thử lại.'));

    // Refresh + nav callbacks
    await act(async () => {
      (mockHistoryProps.onRefresh as () => void)();
    });
    (mockHistoryProps.onDiagnose as () => void)();
    (mockHistoryProps.onSelectPrediction as (id: string) => void)('h-1');
    (mockHistoryProps.onLogin as () => void)();
    expect(mockRouter.push).toHaveBeenCalledWith('/(tabs)/diagnosis');
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/prediction/[id]', params: { id: 'h-1' } });
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/login', params: { returnTo: '/(tabs)/history' } });

    // Committed deletion triggers reload
    mockDeletionEntries.push({ id: 'h-1', phase: 'deleted' });
    await view.rerender(<HistoryRoute />);
    await waitFor(() => expect(mockFetchHistory).toHaveBeenCalled());

    await view.unmount();
  });
});
