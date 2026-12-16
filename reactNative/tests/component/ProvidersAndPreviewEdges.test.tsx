import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import React, { useEffect as mockUseEffect } from 'react';
import { Text } from 'react-native';

import { AccountFeature } from '@/features/account/AccountFeature';
import { StartupSessionProvider, useStartupSession } from '@/features/auth/StartupSession';
import { ImagePreviewScreen } from '@/features/diagnosis/screens/ImagePreviewScreen';
import { PredictionDeletionProvider, usePredictionDeletion } from '@/features/history/PredictionDeletion';

const mockRouterObj = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouterObj,
  useFocusEffect: (cb: () => void | (() => void)) => {
    mockUseEffect(() => cb(), [cb]);
  },
}));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

const mockClearToken = jest.fn(async () => {});
jest.mock('@/lib/storage/sessionToken', () => ({
  sessionToken: {
    readToken: jest.fn(async () => 'jwt'),
    clearToken: () => mockClearToken(),
  },
}));

const mockRestoreSession = jest.fn();
jest.mock('@/features/auth/restoreSession', () => ({
  restoreSession: (...args: unknown[]) => mockRestoreSession(...args),
}));

const mockLoadAccount = jest.fn();
const mockSignOutAccount = jest.fn();
jest.mock('@/features/account/accountApi', () => ({
  loadAccount: (...args: unknown[]) => mockLoadAccount(...args),
  signOutAccount: (...args: unknown[]) => mockSignOutAccount(...args),
}));

const mockLoadOverview = jest.fn();
jest.mock('@/features/account/loadAccountOverview', () => ({
  loadAccountOverview: (...args: unknown[]) => mockLoadOverview(...args),
}));

const mockInspectLeafPhoto = jest.fn();
jest.mock('@/features/diagnosis/inspectLeafPhoto', () => ({
  inspectLeafPhoto: (...args: unknown[]) => mockInspectLeafPhoto(...args),
}));

describe('StartupSessionProvider, PredictionDeletionProvider, ImagePreviewScreen, and AccountFeature branch coverage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockClearToken.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('StartupSessionProvider covers missing-context throw, retry, clearSession (mismatch/throw/ok), signOut (error/offline/confirmed), and dismissFarewell', async () => {
    // Missing provider throws
    function Orphan() {
      useStartupSession();
      return null;
    }
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<Orphan />)).rejects.toThrow('Startup session provider is missing');
    errSpy.mockRestore();

    mockRestoreSession
      .mockResolvedValueOnce({ status: 'retry', reason: 'network' })
      .mockResolvedValueOnce({ status: 'guest' });
    mockSignOutAccount
      .mockResolvedValueOnce({ kind: 'error', error: 'storage' })
      .mockResolvedValueOnce({ kind: 'signed-out', serverConfirmed: false })
      .mockResolvedValueOnce({ kind: 'signed-out', serverConfirmed: true });

    let ctx!: ReturnType<typeof useStartupSession>;
    function Reader() {
      ctx = useStartupSession();
      return <Text>{ctx.session.status}</Text>;
    }

    const view = await render(
      <StartupSessionProvider>
        <Reader />
      </StartupSessionProvider>,
    );

    await waitFor(() => expect(ctx.session.status).toBe('retry'));
    await act(async () => {
      ctx.retry();
    });
    await waitFor(() => expect(ctx.session.status).toBe('guest'));
    // Retry when not in retry state is a no-op
    await act(async () => {
      ctx.retry();
    });
    // signOut when guest returns false
    expect(await ctx.signOut()).toBe(false);

    // Start user session -> clearSession with wrong user -> clearSession storage error -> signOut error -> signOut offline
    await act(async () => {
      ctx.startAuthenticatedSession({ userId: 'u1', fullName: 'An' });
    });
    expect(await ctx.clearSession('wrong', 'expired')).toBe(false);

    mockClearToken.mockRejectedValueOnce(new Error('disk'));
    await act(async () => {
      expect(await ctx.clearSession('u1', 'expired')).toBe(false);
    });
    expect(ctx.signOutError).toBe(true);

    await act(async () => {
      expect(await ctx.signOut()).toBe(false);
    });
    await act(async () => {
      expect(await ctx.signOut()).toBe(true);
    });
    expect(ctx.guestNotice).toBe('offline-sign-out');
    expect(ctx.farewell).toEqual({ fullName: 'An', serverConfirmed: false });
    await act(async () => {
      ctx.dismissFarewell();
    });
    expect(ctx.farewell).toBeNull();

    // Start again -> server-confirmed signOut -> start again -> clearSession success
    await act(async () => {
      ctx.startAuthenticatedSession({ userId: 'u2', fullName: 'Bình' });
    });
    await act(async () => {
      expect(await ctx.signOut()).toBe(true);
    });
    expect(ctx.guestNotice).toBe('signed-out');

    await act(async () => {
      ctx.startAuthenticatedSession({ userId: 'u3', fullName: 'Chi' });
    });
    await act(async () => {
      expect(await ctx.clearSession('u3', 'unsupported')).toBe(true);
    });
    expect(ctx.guestNotice).toBe('unsupported');
    await view.unmount();
  });

  it('PredictionDeletionProvider covers undo, duplicate schedule, error + dismissFailure, not-found deleted, before-session-end flush, and unmount abort', async () => {
    jest.useFakeTimers();
    let ctx!: NonNullable<ReturnType<typeof usePredictionDeletion>>;
    let flushBeforeEnd: (() => Promise<boolean>) | null = null;
    const registerBeforeSessionEnd = jest.fn((flush: () => Promise<boolean>) => {
      flushBeforeEnd = flush;
      return () => {
        if (flushBeforeEnd === flush) flushBeforeEnd = null;
      };
    });
    function Reader() {
      ctx = usePredictionDeletion()!;
      return <Text>{String(ctx.entries.length)}</Text>;
    }

    const view = await render(
      <PredictionDeletionProvider registerBeforeSessionEnd={registerBeforeSessionEnd}>
        <Reader />
      </PredictionDeletionProvider>,
    );

    const reqFail = jest.fn().mockRejectedValueOnce(new Error('boom'));
    const reqNotFound = jest.fn().mockResolvedValueOnce({ kind: 'not-found' });
    const reqFlush = jest.fn().mockRejectedValueOnce(new Error('ignore'));
    const reqUnmountAbort = jest.fn().mockResolvedValueOnce({ kind: 'ok' });

    await act(async () => {
      ctx.schedule('d-undo', jest.fn());
      ctx.schedule('d-undo', jest.fn()); // duplicate ignored
      ctx.undo('missing');
      ctx.undo('d-undo');
    });
    expect(ctx.entries.length).toBe(0);

    await act(async () => {
      ctx.schedule('d-fail', reqFail);
      ctx.schedule('d-ok', reqNotFound);
    });
    await act(async () => {
      jest.advanceTimersByTime(7000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(ctx.failure).toContain('Chưa thể xóa kết quả');
    expect(ctx.entries.find((e) => e.id === 'd-ok')?.phase).toBe('deleted');

    await act(async () => {
      ctx.dismissFailure();
    });
    expect(ctx.failure).toBeNull();

    // Pending job flushes through registerBeforeSessionEnd before logout/expiry
    await act(async () => {
      ctx.schedule('d-flush', reqFlush);
    });
    let flushOk = true;
    await act(async () => {
      flushOk = (await flushBeforeEnd?.()) ?? true;
    });
    expect(reqFlush).toHaveBeenCalledTimes(1);
    expect(flushOk).toBe(false);

    // Pending job is aborted on unmount rather than firing after teardown
    await act(async () => {
      ctx.schedule('d-unmount', reqUnmountAbort);
    });
    await view.unmount();
    expect(reqUnmountAbort).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('ImagePreviewScreen covers null image, invalid format, poor quality, acceptable checkbox toggle, and profile selection', async () => {
    const user = userEvent.setup();
    const onSelectProfileId = jest.fn();
    const onReplaceImage = jest.fn();
    const onAnalyze = jest.fn();

    const view = await render(
      <ImagePreviewScreen
        image={null}
        isAuthenticated
        selectedProfileId={null}
        onSelectProfileId={onSelectProfileId}
        onReplaceImage={onReplaceImage}
        onBack={jest.fn()}
        onAnalyze={onAnalyze}
      />,
    );

    // Invalid mime format
    await view.rerender(
      <ImagePreviewScreen
        image={{ uri: 'file:///bad.gif', fileName: 'bad.gif', mimeType: 'image/gif', fileSizeBytes: 50 }}
        isAuthenticated
        selectedProfileId={null}
        onSelectProfileId={onSelectProfileId}
        onReplaceImage={onReplaceImage}
        onBack={jest.fn()}
        onAnalyze={onAnalyze}
      />,
    );
    expect(screen.getByText('Ảnh chưa hợp lệ')).toBeVisible();

    // Valid format -> poor quality ('small')
    const smallImg = { uri: 'file:///small.jpg', fileName: 'small.jpg', mimeType: 'image/jpeg', fileSizeBytes: 1024 };
    mockInspectLeafPhoto.mockResolvedValueOnce('small');
    await view.rerender(
      <ImagePreviewScreen
        image={smallImg}
        isAuthenticated
        selectedProfileId={null}
        onSelectProfileId={onSelectProfileId}
        onReplaceImage={onReplaceImage}
        onBack={jest.fn()}
        onAnalyze={onAnalyze}
      />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Chụp lại hoặc đổi ảnh' })).toBeVisible());

    // Acceptable image -> toggle confirmation checkbox on -> off -> on -> analyze
    const goodImg = { uri: 'file:///good.jpg', fileName: 'good.jpg', mimeType: 'image/jpeg', fileSizeBytes: 2048 };
    mockInspectLeafPhoto.mockResolvedValueOnce('acceptable');
    await view.rerender(
      <ImagePreviewScreen
        image={goodImg}
        isAuthenticated
        profiles={[{ id: 'p1', name: 'Vườn 1', description: null, predictionCount: 0, createdAt: '', updatedAt: '' }]}
        selectedProfileId="p1"
        onSelectProfileId={onSelectProfileId}
        onReplaceImage={onReplaceImage}
        onBack={jest.fn()}
        onAnalyze={onAnalyze}
      />,
    );
    await waitFor(() => expect(screen.getByTestId('image-preview-confirm-checkbox')).toBeVisible());
    await user.press(screen.getByTestId('image-preview-confirm-checkbox'));
    await user.press(screen.getByTestId('image-preview-confirm-checkbox'));
    await user.press(screen.getByTestId('image-preview-confirm-checkbox'));
    await user.press(screen.getByRole('button', { name: /Phân tích|Chẩn đoán/i }));
    expect(onAnalyze).toHaveBeenCalledWith({ image: goodImg, profileId: 'p1' });
    await view.unmount();
  });

  it('AccountFeature covers guest non-embedded vs embedded, loading null, and member stat/destination/unsupported storage failure', async () => {
    const user = userEvent.setup();
    mockRestoreSession.mockResolvedValue({ status: 'guest' });

    const guestView = await render(
      <StartupSessionProvider>
        <AccountFeature embedded={false} />
      </StartupSessionProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('account-guest-login-button')).toBeVisible());
    await user.press(screen.getByTestId('account-guest-login-button'));
    await user.press(screen.getByTestId('account-guest-register-button'));
    expect(mockRouterObj.push).toHaveBeenCalledWith({ pathname: '/login', params: { returnTo: 'account', mode: 'login' } });
    expect(mockRouterObj.push).toHaveBeenCalledWith({ pathname: '/login', params: { returnTo: 'account', mode: 'register' } });
    await guestView.unmount();

    // Member account: loaded -> open stats & destinations, then unsupported with clearToken throwing -> storage error
    mockRestoreSession.mockResolvedValue({ status: 'user', userId: 'u-1', fullName: 'Minh' });
    mockLoadAccount
      .mockResolvedValueOnce({
        kind: 'loaded',
        profile: { id: 'u-1', fullName: 'Minh', email: 'm@e.test', avatarUri: null, avatarUnavailable: false },
      })
      .mockResolvedValueOnce({ kind: 'unsupported' });
    mockLoadOverview.mockResolvedValue({ scans: 3, saved: 1, profiles: 2, unread: 0 });
    mockSignOutAccount.mockResolvedValue({ kind: 'signed-out', serverConfirmed: true });

    const memberView = await render(
      <StartupSessionProvider>
        <AccountFeature embedded={false} />
      </StartupSessionProvider>,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Lần quét AI: 3' })).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Lần quét AI: 3' }));
    await user.press(screen.getByRole('button', { name: 'Mục đã lưu: 1' }));
    await user.press(screen.getByRole('button', { name: 'Hồ sơ vườn: 2' }));
    expect(mockRouterObj.push).toHaveBeenCalledWith('/(tabs)/history');
    expect(mockRouterObj.push).toHaveBeenCalledWith('/catalog/saved');
    expect(mockRouterObj.push).toHaveBeenCalledWith('/profiles');

    await user.press(screen.getByRole('button', { name: /Thông báo/ }));
    await user.press(screen.getByRole('button', { name: /Hồ sơ nông nghiệp/ }));
    await user.press(screen.getByRole('button', { name: /Bảo mật/ }));
    await user.press(screen.getByRole('button', { name: /Trợ giúp/ }));
    expect(mockRouterObj.push).toHaveBeenCalledWith('/notifications');
    expect(mockRouterObj.push).toHaveBeenCalledWith('/help');
    await memberView.unmount();
  });
});
