import { fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Linking, Platform } from 'react-native';

import type { AccountDependencies } from '@/features/account/accountApi';
import { AccountScreen } from '@/features/account/screens/AccountScreen';
import { AccountSettingsScreen } from '@/features/account/screens/AccountSettingsScreen';
import { CatalogDetail } from '@/features/catalog/CatalogDetail';
import { router as mockRouter } from 'expo-router';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => false),
  },
}));

const ORIGIN = 'https://api.example.test';
const USER_ID = '11111111-1111-1111-1111-111111111111';
const CH_ID = '33333333-3333-3333-3333-333333333333';
const UUID_P = '55555555-5555-5555-5555-555555555555';

function makeRes(status: number, body?: unknown): Response {
  return {
    status,
    headers: { get: () => null },
    json: async () => body,
    arrayBuffer: async () => new ArrayBuffer(0),
  } as unknown as Response;
}

function makeDeps(request: AccountDependencies['request']): AccountDependencies {
  return { apiOrigin: ORIGIN, readToken: async () => 'jwt', clearToken: async () => {}, request };
}

describe('Final branch push (AccountScreen, CatalogDetail live, AccountSettingsScreen remaining branches)', () => {
  const origApi = process.env.EXPO_PUBLIC_API_URL;
  const origFetch = globalThis.fetch;
  const origOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    if (origApi === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = origApi;
    globalThis.fetch = origFetch;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: origOS });
    jest.restoreAllMocks();
  });

  it('AccountScreen covers avatar onError fallback, stats press, guest notices, error retry, logoutError, and deletion status', async () => {
    const user = userEvent.setup();
    const onOpenStat = jest.fn();
    const onOpenDestination = jest.fn();
    const onRetry = jest.fn();
    const onLogout = jest.fn();
    const onDeletionStatus = jest.fn();

    const view = await render(
      <AccountScreen
        guest={false}
        state={{
          kind: 'loaded',
          profile: {
            id: USER_ID,
            fullName: 'Lê Minh',
            email: 'minh@example.test',
            avatarUri: 'data:image/png;base64,aa',
            avatarUnavailable: false,
          },
        }}
        overview={{ scans: 4, saved: 2, profiles: 1, unread: 1 }}
        logoutError
        onOpenStat={onOpenStat}
        onOpenDestination={onOpenDestination}
        onLogout={onLogout}
        availableDestinations={['edit-account', 'security', 'profiles', 'notifications', 'help']}
      />,
    );

    await fireEvent(screen.getByLabelText('Ảnh đại diện của bạn'), 'error');
    expect(screen.getByText('Chưa tải được ảnh đại diện.')).toBeVisible();

    await user.press(screen.getByRole('button', { name: 'Lần quét AI: 4' }));
    expect(onOpenStat).toHaveBeenCalledWith('scans');
    await user.press(screen.getByRole('button', { name: 'Sửa thông tin cá nhân' }));
    expect(onOpenDestination).toHaveBeenCalledWith('edit-account');

    // Error state with retry + guest with notice & deletionStatus
    await view.rerender(<AccountScreen guest={false} state={{ kind: 'error', error: 'timeout' }} onRetry={onRetry} />);
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    await view.rerender(
      <AccountScreen
        guest
        notice="offline-sign-out"
        onLogin={jest.fn()}
        onRegister={jest.fn()}
        onHelp={jest.fn()}
        onDeletionStatus={onDeletionStatus}
      />,
    );
    expect(screen.getByText(/Chưa xác nhận thu hồi phiên/)).toBeVisible();
    await view.unmount();
  });

  it('CatalogDetail covers live error+retry, not-found, loaded with source link error, and backToList when canGoBack=false', async () => {
    const user = userEvent.setup();
    process.env.EXPO_PUBLIC_API_URL = ORIGIN;
    const openSpy = jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('blocked'));

    let call = 0;
    globalThis.fetch = jest.fn(async (url: string | URL | Request) => {
      const s = String(url);
      if (s.includes('/api/plant-diseases')) {
        return makeRes(200, { items: [], pageNumber: 1, pageSize: 20, totalCount: 0 });
      }
      call += 1;
      if (call === 1) return makeRes(500);
      if (call === 2) return makeRes(404);
      return makeRes(200, {
        id: UUID_P,
        title: 'Tài liệu cà chua',
        content: 'Nội dung hướng dẫn',
        isContentApproved: true,
        sourceUrl: 'https://example.org/tomato',
      });
    }) as unknown as typeof fetch;

    const view = await render(<CatalogDetail category="plants" id={UUID_P} />);
    await waitFor(() => expect(screen.getByText('Chưa tải được chi tiết')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.getByText('Nội dung không khả dụng')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Về danh sách' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/catalog/plants');

    // Rerender with documents category to trigger 3rd fetch -> loaded with sourceUrl link failure
    await view.rerender(<CatalogDetail category="documents" id={UUID_P} />);
    await waitFor(() => expect(screen.getByRole('link', { name: 'Nguồn: example.org' })).toBeVisible());
    await user.press(screen.getByRole('link', { name: 'Nguồn: example.org' }));
    await waitFor(() => expect(screen.getByText('Không thể mở liên kết. Vui lòng thử lại.')).toBeVisible());

    await user.press(screen.getByRole('button', { name: 'Quay lại' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/catalog/documents');

    openSpy.mockRestore();
    await view.unmount();
  });

  it('AccountSettingsScreen covers iOS KeyboardAvoidingView, avatar cancel/rejected, password issue rate-limited & verify invalid, and 2FA confirmed enable', async () => {
    const user = userEvent.setup();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });

    // 1. Edit: selectAvatar returns null (cancel) and upload returns 415 rejected
    const editDeps = makeDeps(async (url) => {
      if (url.endsWith('/api/users/avatar')) return makeRes(415);
      return makeRes(200, { id: USER_ID, role: 'User', isActive: true, fullName: 'An', email: 'a@b.c', avatarUrl: null });
    });
    const selectAvatar = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ size: 50, type: 'image/png', body: new FormData() });

    const editView = await render(
      <AccountSettingsScreen
        section="edit"
        userId={USER_ID}
        dependencies={editDeps}
        selectAvatar={selectAvatar}
        onBack={jest.fn()}
        onNavigate={jest.fn()}
        onNameSaved={jest.fn()}
        onSessionInvalid={jest.fn()}
        onPasswordChanged={async () => true}
      />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Đổi ảnh' })).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Đổi ảnh' }));
    await user.press(screen.getByRole('button', { name: 'Đổi ảnh' }));
    await waitFor(() => expect(screen.getByText(/Ảnh đại diện:/)).toBeVisible());
    await editView.unmount();

    // 2. Password: issue 429 rate-limited -> retry succeeds -> verify invalid password locally
    let pwIssue = 0;
    const pwDeps = makeDeps(async (url) => {
      if (url.includes('/change-password/code')) {
        pwIssue += 1;
        return pwIssue === 1 ? makeRes(429) : makeRes(200, { challengeId: CH_ID });
      }
      return makeRes(400);
    });
    const pwView = await render(
      <AccountSettingsScreen
        section="password"
        userId={USER_ID}
        dependencies={pwDeps}
        selectAvatar={async () => null}
        onBack={jest.fn()}
        onNavigate={jest.fn()}
        onNameSaved={jest.fn()}
        onSessionInvalid={jest.fn()}
        onPasswordChanged={async () => true}
      />,
    );
    await user.press(screen.getByRole('button', { name: 'Gửi mã xác minh' }));
    await waitFor(() => expect(screen.getByText(/Bạn yêu cầu quá nhanh/)).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Gửi mã xác minh' }));
    await waitFor(() => expect(screen.getByLabelText('Mã xác minh 8 số')).toBeVisible());
    await user.type(screen.getByLabelText('Mã xác minh 8 số'), '12345678');
    await user.press(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeVisible());
    await pwView.unmount();

    // 3. Two-factor: verify rejected 400 -> retry 204 -> status reload confirms enabled=true
    let tfGet = 0;
    let tfVerify = 0;
    const tfDeps = makeDeps(async (url) => {
      if (url.endsWith('/api/auth/two-factor')) {
        tfGet += 1;
        return makeRes(200, { enabled: tfGet > 1 });
      }
      if (url.includes('/two-factor/setup/verify')) {
        tfVerify += 1;
        return tfVerify === 1 ? makeRes(400) : makeRes(204);
      }
      return makeRes(200, { challengeId: CH_ID });
    });
    const tfView = await render(
      <AccountSettingsScreen
        section="two-factor"
        userId={USER_ID}
        dependencies={tfDeps}
        selectAvatar={async () => null}
        onBack={jest.fn()}
        onNavigate={jest.fn()}
        onNameSaved={jest.fn()}
        onSessionInvalid={jest.fn()}
        onPasswordChanged={async () => true}
      />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi mã xác minh' })).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Gửi mã xác minh' }));
    await waitFor(() => expect(screen.getByLabelText('Mã xác minh 8 số')).toBeVisible());
    await user.type(screen.getByLabelText('Mã xác minh 8 số'), '12345678');
    await user.press(screen.getByRole('button', { name: 'Xác nhận bật 2FA' }));
    await waitFor(() => expect(screen.getByText(/Thông tin hoặc mã xác minh không hợp lệ/)).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Xác nhận bật 2FA' }));
    await waitFor(() => expect(screen.getByText('Đã xác nhận bật 2FA.')).toBeVisible());
    await tfView.unmount();
  });
});
