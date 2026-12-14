import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo, AppState, Text, View, type AppStateStatus } from 'react-native';

import { useCatalogList } from '@/features/catalog/useCatalogList';
import { useWelcomeMotion } from '@/features/onboarding/screens/useWelcomeMotion';
import { RealtimeEventsProvider, useRealtimeVersion } from '@/features/realtime/RealtimeEventsProvider';

const mockRunSignalR = jest.fn();
const mockRestoreSession = jest.fn();
const mockUseStartupSession = jest.fn();

jest.mock('@/lib/realtime/signalrLongPolling', () => ({
  runSignalRLongPolling: (...args: unknown[]) => mockRunSignalR(...args),
}));
jest.mock('@/features/auth/restoreSession', () => ({
  restoreSession: (...args: unknown[]) => mockRestoreSession(...args),
}));
jest.mock('@/features/auth/StartupSession', () => ({
  useStartupSession: () => mockUseStartupSession(),
}));
jest.mock('@/lib/storage/sessionToken', () => ({
  sessionToken: {
    readToken: jest.fn(async () => 'jwt-1'),
    clearToken: jest.fn(async () => {}),
  },
}));

describe('hooks & providers unit tests (useWelcomeMotion, useCatalogList, RealtimeEventsProvider)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('useWelcomeMotion', () => {
    it('runs entrance, float loop, zoom animation, reduceMotion toggle, AppState change, and cleanup', async () => {
      let reduceMotionListener: ((reduced: boolean) => void) | undefined;
      let appStateListener: ((state: AppStateStatus) => void) | undefined;
      const removeReduce = jest.fn();
      const removeApp = jest.fn();

      const addAccSpy = jest
        .spyOn(AccessibilityInfo, 'addEventListener')
        .mockImplementation((_event, cb) => {
          reduceMotionListener = cb as (reduced: boolean) => void;
          return { remove: removeReduce } as ReturnType<typeof AccessibilityInfo.addEventListener>;
        });
      const isReduceSpy = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
      const addAppSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
        appStateListener = cb;
        return { remove: removeApp } as ReturnType<typeof AppState.addEventListener>;
      });

      const latest = { current: null as ReturnType<typeof useWelcomeMotion> | null };
      function Harness({ paused, dest }: { paused: boolean; dest: { x: number; y: number; scale: number } }) {
        latest.current = useWelcomeMotion(paused, dest);
        return <View testID="motion-host" />;
      }

      const view = await render(<Harness paused={false} dest={{ x: 0, y: 0, scale: 1 }} />);
      await waitFor(() => expect(isReduceSpy).toHaveBeenCalledTimes(1));
      expect(latest.current?.zoomStyle).toHaveProperty('transform');
      expect(latest.current?.headingStyle).toMatchObject({ opacity: expect.anything(), transform: expect.any(Array) });
      expect(latest.current?.mapStyle).toMatchObject({ opacity: expect.anything(), transform: expect.any(Array) });
      expect(latest.current?.hintStyle).toMatchObject({ opacity: expect.anything(), transform: expect.any(Array) });

      // Update destination -> triggers Animated.parallel zoom
      await view.rerender(<Harness paused={false} dest={{ x: 24, y: -12, scale: 1.4 }} />);
      // Same destination -> no-op branch
      await view.rerender(<Harness paused={true} dest={{ x: 24, y: -12, scale: 1.4 }} />);

      // App goes background then active
      await act(async () => {
        appStateListener?.('background');
      });
      await view.rerender(<Harness paused={false} dest={{ x: 10, y: 10, scale: 1.2 }} />);
      await act(async () => {
        appStateListener?.('active');
      });

      // Reduce motion toggled on then off
      await act(async () => {
        reduceMotionListener?.(true);
      });
      await act(async () => {
        reduceMotionListener?.(false);
      });

      await view.unmount();
      expect(removeReduce).toHaveBeenCalledTimes(1);
      expect(removeApp).toHaveBeenCalledTimes(1);

      addAccSpy.mockRestore();
      isReduceSpy.mockRestore();
      addAppSpy.mockRestore();
    });

    it('handles reduceMotion enabled initially and isReduceMotionEnabled rejection gracefully', async () => {
      const addAccSpy = jest
        .spyOn(AccessibilityInfo, 'addEventListener')
        .mockReturnValue({ remove: jest.fn() } as ReturnType<typeof AccessibilityInfo.addEventListener>);
      const addAppSpy = jest
        .spyOn(AppState, 'addEventListener')
        .mockReturnValue({ remove: jest.fn() } as ReturnType<typeof AppState.addEventListener>);
      const isReduceSpy = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValueOnce(true);

      function Harness() {
        useWelcomeMotion(false, { x: 5, y: 5, scale: 1.1 });
        return null;
      }

      const first = await render(<Harness />);
      await waitFor(() => expect(isReduceSpy).toHaveBeenCalledTimes(1));
      await first.unmount();

      isReduceSpy.mockRejectedValueOnce(new Error('unsupported'));
      const second = await render(<Harness />);
      await waitFor(() => expect(isReduceSpy).toHaveBeenCalledTimes(2));
      await second.unmount();

      addAccSpy.mockRestore();
      addAppSpy.mockRestore();
      isReduceSpy.mockRestore();
    });
  });

  describe('useCatalogList', () => {
    const originalApiUrl = process.env.EXPO_PUBLIC_API_URL;
    const originalFetch = globalThis.fetch;

    afterEach(() => {
      if (originalApiUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
      else process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
      globalThis.fetch = originalFetch;
    });

    it('handles live paged medicines loading, loadMore append, search debounce, filters, error, and retry', async () => {
      process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
      let call = 0;
      globalThis.fetch = jest.fn(async (url: string | URL | Request) => {
        call += 1;
        const urlStr = String(url);
        if (urlStr.includes('search=fail')) {
          return { status: 500, json: async () => ({}) } as Response;
        }
        if (urlStr.includes('pageNumber=2')) {
          return {
            status: 200,
            json: async () => ({
              items: [{ id: 'm2', productName: 'Thuốc B', activeIngredient: 'Cu' }],
              pageNumber: 2,
              pageSize: 20,
              totalCount: 21,
            }),
          } as Response;
        }
        return {
          status: 200,
          json: async () => ({
            items: [{ id: 'm1', productName: 'Thuốc A', activeIngredient: 'Zn' }],
            pageNumber: 1,
            pageSize: 20,
            totalCount: 25,
          }),
        } as Response;
      }) as typeof fetch;

      let state!: ReturnType<typeof useCatalogList>;
      function Harness({ category }: { category: 'medicines' | 'diseases' }) {
        state = useCatalogList(category);
        return <Text>{state.items.map((i) => i.title).join(',')}</Text>;
      }

      const view = await render(<Harness category="medicines" />);
      await waitFor(() => expect(state.loading).toBe(false));
      expect(state.isLive).toBe(true);
      expect(state.items.map((i) => i.id)).toEqual(['m1']);
      expect(state.hasMore).toBe(true);

      // loadMore appends page 2
      await act(async () => {
        state.loadMore();
      });
      await waitFor(() => expect(state.items.map((i) => i.id)).toEqual(['m1', 'm2']));
      expect(state.hasMore).toBe(false);

      // loadMore when hasMore is false is a no-op
      await act(async () => {
        state.loadMore();
      });

      // changeFilter + clearFilters + changePage
      await act(async () => {
        state.changeFilter('plant', 'p1');
      });
      await waitFor(() => expect(state.plantId).toBe('p1'));
      await act(async () => {
        state.clearFilters();
      });
      expect(state.plantId).toBe('');
      await act(async () => {
        state.changePage(1);
      });

      // Debounced search -> triggers 500 error -> retry
      await act(async () => {
        state.changeSearch('fail');
      });
      await waitFor(() => expect(state.error).toBe(true), { timeout: 2000 });
      const prevCalls = call;
      await act(async () => {
        state.retry();
      });
      await waitFor(() => expect(call).toBeGreaterThan(prevCalls));

      // Clearing search immediately resets query.search
      await act(async () => {
        state.changeSearch('   ');
      });
      await waitFor(() => expect(state.appliedSearch).toBe(''));

      // Non-paged diseases filtering by search + conditionType
      globalThis.fetch = jest.fn(async () => ({
        status: 200,
        json: async () => [
          { id: 'd1', name: 'Early Blight', vietnameseName: 'Đốm vòng', conditionType: 'Disease' },
          { id: 'd2', name: 'Healthy', vietnameseName: 'Khỏe mạnh', conditionType: 'Healthy' },
        ],
      })) as unknown as typeof fetch;

      await view.rerender(<Harness category="diseases" />);
      await waitFor(() => expect(state.items.length).toBe(2));
      await act(async () => {
        state.changeFilter('condition', 'Disease');
      });
      expect(state.items.map((i) => i.id)).toEqual(['d1']);
      await view.unmount();
    });
  });

  describe('RealtimeEventsProvider', () => {
    const originalNodeEnv = process.env.NODE_ENV;

    afterEach(() => {
      (process.env as Record<string, string | undefined>).NODE_ENV = originalNodeEnv;
    });

    it('bumps scope versions on foreground return and bridges SignalR DataChanged, SessionRevoked, and Unauthorized', async () => {
      const clearSession = jest.fn(async () => {});
      mockUseStartupSession.mockReturnValue({
        session: { status: 'user', userId: 'u-1', fullName: 'Minh' },
        clearSession,
      });

      let appStateCb: ((state: AppStateStatus) => void) | undefined;
      const origCurrentState = AppState.currentState;
      Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
      const appSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
        appStateCb = cb;
        return { remove: jest.fn() } as ReturnType<typeof AppState.addEventListener>;
      });

      let capturedOpts: {
        onDataChanged: (scope: 'predictions' | 'notifications' | 'profiles' | 'account' | 'catalog') => void;
        onSessionRevoked: () => void;
        onUnauthorized: () => Promise<void>;
      } | null = null;
      mockRunSignalR.mockImplementation((opts) => {
        capturedOpts = opts;
        return Promise.resolve();
      });
      mockRestoreSession
        .mockResolvedValueOnce({ status: 'guest' })
        .mockResolvedValueOnce({ status: 'user', userId: 'u-1', fullName: 'Minh' });

      (process.env as Record<string, string | undefined>).NODE_ENV = 'development';

      function Reader() {
        const pred = useRealtimeVersion('predictions');
        const notif = useRealtimeVersion('notifications');
        return <Text testID="versions">{`${pred}:${notif}`}</Text>;
      }

      const view = await render(
        <RealtimeEventsProvider>
          <Reader />
        </RealtimeEventsProvider>,
      );

      expect(view.getByTestId('versions').props.children).toBe('0:0');
      expect(mockRunSignalR).toHaveBeenCalledTimes(1);

      // SignalR DataChanged
      await act(async () => {
        capturedOpts?.onDataChanged('predictions');
      });
      expect(view.getByTestId('versions').props.children).toBe('1:0');

      // Foreground return after background bumps all 4 user scopes
      await act(async () => {
        appStateCb?.('background');
      });
      await act(async () => {
        appStateCb?.('active');
      });
      expect(view.getByTestId('versions').props.children).toBe('2:1');

      // SignalR onSessionRevoked clears session
      await act(async () => {
        capturedOpts?.onSessionRevoked();
      });
      expect(clearSession).toHaveBeenCalledWith('u-1', 'expired');

      // SignalR onUnauthorized: restoreSession -> guest clears session; user does not
      await act(async () => {
        await capturedOpts?.onUnauthorized();
      });
      expect(clearSession).toHaveBeenCalledTimes(2);
      await act(async () => {
        await capturedOpts?.onUnauthorized();
      });
      expect(clearSession).toHaveBeenCalledTimes(2);

      await view.unmount();
      appSpy.mockRestore();
      Object.defineProperty(AppState, 'currentState', { configurable: true, value: origCurrentState });
    });
  });
});
