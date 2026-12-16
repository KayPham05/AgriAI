import { fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import React from 'react';

import type { AccountDependencies } from '@/features/account/accountApi';
import type { DeletionReceipt } from '@/features/account/accountDeletionApi';
import { AccountDeletionScreen } from '@/features/account/screens/AccountDeletionScreen';
import { AccountSettingsScreen } from '@/features/account/screens/AccountSettingsScreen';
import { LoginOtpForm } from '@/features/auth/screens/LoginOtpForm';
import { LoginScreen } from '@/features/auth/screens/LoginScreen';
import { PasswordRecoverySteps } from '@/features/auth/screens/PasswordRecoverySteps';

const ORIGIN = 'https://api.example.test';
const USER_ID = '11111111-1111-1111-1111-111111111111';
const REQ_ID = '22222222-2222-2222-2222-222222222222';
const CH_ID = '33333333-3333-3333-3333-333333333333';
const CH_ID_2 = '44444444-4444-4444-4444-444444444444';

function makeRes(status: number, body?: unknown, headers: Record<string, string> = {}): Response {
  return {
    status,
    headers: { get: (k: string) => headers[k] ?? headers[k.toLowerCase()] ?? null },
    json: async () => body,
    arrayBuffer: async () => new ArrayBuffer(0),
  } as unknown as Response;
}

function makeDeps(request: AccountDependencies['request']): AccountDependencies {
  return {
    apiOrigin: ORIGIN,
    readToken: async () => 'jwt-token',
    clearToken: async () => {},
    request,
  };
}

describe('Auth & Account screen edge branches (OTP, Recovery, Settings, Deletion)', () => {
  it('LoginOtpForm covers focus/blur, non-digit filter, thrown error, storage restartRequired, resend, and submitEditing', async () => {
    const user = userEvent.setup();
    const requestRef = { current: null as AbortController | null };
    const onVerified = jest.fn();
    const verify = jest
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ kind: 'error', error: 'invalid-code' })
      .mockResolvedValueOnce({ kind: 'error', error: 'storage' });
    const resend = jest
      .fn()
      .mockResolvedValueOnce({ kind: 'error', error: 'resend-rejected' })
      .mockResolvedValueOnce({ kind: 'resent', challengeId: 'ch-next' });

    const view = await render(
      <LoginOtpForm initialChallengeId="ch-1" actions={{ verify, resend }} requestRef={requestRef} onVerified={onVerified} />,
    );

    const input = screen.getByTestId('otp-code-input');
    await fireEvent(input, 'focus');
    await fireEvent(input, 'blur');
    await fireEvent.changeText(input, '12ab345678');

    // Submit via keyboard triggers verify -> rejected -> generic service error
    await fireEvent(input, 'submitEditing');
    await waitFor(() => expect(screen.getByText('Chưa thể xử lý yêu cầu. Vui lòng thử lại.')).toBeVisible());

    // Resend rejected, then resent
    await user.press(screen.getByTestId('otp-resend-button'));
    await waitFor(() => expect(screen.getByText(/Chưa thể gửi lại mã/)).toBeVisible());
    await user.press(screen.getByTestId('otp-resend-button'));
    await waitFor(() => expect(screen.getByText('Đã gửi mã mới đến email của bạn.')).toBeVisible());

    // Type code -> invalid-code -> clear invalid on change -> storage error locks form
    await user.type(input, '87654321');
    await user.press(screen.getByTestId('otp-verify-button'));
    await waitFor(() => expect(screen.getByText('Mã không hợp lệ hoặc đã hết hạn.')).toBeVisible());
    await user.clear(input);
    await user.type(input, '11112222');
    await user.press(screen.getByTestId('otp-verify-button'));
    await waitFor(() => expect(screen.getByText(/Không thể lưu phiên/)).toBeVisible());

    await view.unmount();
  });

  it('PasswordRecoverySteps covers focus/blur, eye toggles, resend invalid, reset invalid fields, thrown error, and returnToCode', async () => {
    const user = userEvent.setup();
    const requestRef = { current: null as AbortController | null };
    const onChangeEmail = jest.fn();
    const onResend = jest
      .fn()
      .mockResolvedValueOnce({ kind: 'invalid', fields: { email: 'format' } })
      .mockRejectedValueOnce(new Error('net'));
    const verify = jest.fn().mockResolvedValue({ kind: 'verified' });
    const reset = jest
      .fn()
      .mockResolvedValueOnce({ kind: 'invalid', fields: { password: 'too-short', confirmPassword: 'mismatch' } })
      .mockResolvedValueOnce({ kind: 'invalid', fields: { code: 'format' } })
      .mockResolvedValueOnce({ kind: 'reset' });

    const view = await render(
      <PasswordRecoverySteps
        email="user@example.test"
        actions={{ verify, reset }}
        onResend={onResend}
        onChangeEmail={onChangeEmail}
        requestRef={requestRef}
      />,
    );

    const codeInput = screen.getByTestId('recovery-code-input');
    await fireEvent(codeInput, 'focus');
    await fireEvent(codeInput, 'blur');

    // Resend invalid -> service error; resend throw -> service error
    await user.press(screen.getByTestId('recovery-resend-button'));
    await waitFor(() => expect(screen.getByText('Chưa thể xử lý yêu cầu. Vui lòng thử lại.')).toBeVisible());
    await user.press(screen.getByTestId('recovery-resend-button'));
    await waitFor(() => expect(onResend).toHaveBeenCalledTimes(2));

    // Verify code -> password step
    await user.type(codeInput, '12345678');
    await fireEvent(codeInput, 'submitEditing');
    await waitFor(() => expect(screen.getByText('Đặt mật khẩu mới')).toBeVisible());

    // Focus/blur + toggle both password visibility buttons
    const pwInput = screen.getByTestId('recovery-password-input');
    const cfInput = screen.getByTestId('recovery-confirm-password-input');
    await fireEvent(pwInput, 'focus');
    await fireEvent(pwInput, 'submitEditing');
    await fireEvent(pwInput, 'blur');
    await fireEvent(cfInput, 'focus');
    await fireEvent(cfInput, 'blur');
    await user.press(screen.getByRole('button', { name: 'Hiện mật khẩu mới' }));
    await user.press(screen.getByRole('button', { name: 'Hiện nhập lại mật khẩu mới' }));

    // Submit -> invalid password & confirm -> edit clears errors
    await user.type(pwInput, '123');
    await user.type(cfInput, '456');
    await fireEvent(cfInput, 'submitEditing');
    await waitFor(() => expect(screen.getByText('Mật khẩu cần ít nhất 6 ký tự.')).toBeVisible());
    expect(screen.getByText('Mật khẩu nhập lại không khớp.')).toBeVisible();

    await user.type(pwInput, '4567');
    await user.clear(cfInput);
    await user.type(cfInput, '1234567');

    // Submit -> invalid code returns to code step -> verify again -> reset succeeds -> done
    await user.press(screen.getByTestId('recovery-submit-button'));
    await waitFor(() => expect(screen.getByText('Kiểm tra email')).toBeVisible());

    await user.press(screen.getByTestId('recovery-verify-button'));
    await waitFor(() => expect(screen.getByText('Đặt mật khẩu mới')).toBeVisible());
    await user.press(screen.getByTestId('recovery-submit-button'));
    await waitFor(() => expect(screen.getByText('Đổi mật khẩu thành công')).toBeVisible());

    await view.unmount();
  });

  it('AccountSettingsScreen covers edit load retry, avatar error/reload-failure, security retry, password eye/resetRequired retry, and 2FA mismatch', async () => {
    const user = userEvent.setup();
    const onBack = jest.fn();
    const onNavigate = jest.fn();
    const onNameSaved = jest.fn();
    const onSessionInvalid = jest.fn();
    const onPasswordChanged = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);

    // 1. Edit section: initial load 500 -> Thử lại -> loaded with avatar -> avatar onError -> selectAvatar throw -> upload ok + reload 500
    let editCalls = 0;
    const editDeps = makeDeps(async (url, init) => {
      editCalls += 1;
      if (url.endsWith('/api/users/profile') && (!init.method || init.method === 'GET')) {
        if (editCalls === 1) return makeRes(500);
        if (editCalls === 2) {
          return makeRes(200, { id: USER_ID, role: 'User', isActive: true, fullName: 'Nguyễn An', email: 'an@example.test', avatarUrl: null });
        }
        return makeRes(500);
      }
      if (url.endsWith('/api/users/avatar')) {
        return makeRes(200, { id: USER_ID, role: 'User', isActive: true, fullName: 'Nguyễn An', avatarUrl: '/api/users/avatar/new' });
      }
      return makeRes(409);
    });

    const selectAvatar = jest
      .fn()
      .mockRejectedValueOnce(new Error('picker denied'))
      .mockResolvedValueOnce({ size: 100, type: 'image/png', body: new FormData() });

    const editView = await render(
      <AccountSettingsScreen
        section="edit"
        userId={USER_ID}
        dependencies={editDeps}
        selectAvatar={selectAvatar}
        onBack={onBack}
        onNavigate={onNavigate}
        onNameSaved={onNameSaved}
        onSessionInvalid={onSessionInvalid}
        onPasswordChanged={onPasswordChanged}
      />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Thử lại' })).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.getByTestId('account-name-input')).toBeVisible());

    // Focus/blur name field + saveName 409 conflict
    await fireEvent(screen.getByTestId('account-name-input'), 'focus');
    await fireEvent(screen.getByTestId('account-name-input'), 'blur');
    await user.press(screen.getByTestId('account-save-name-button'));
    await waitFor(() => expect(screen.getByText(/Trạng thái đã thay đổi/)).toBeVisible());

    // Avatar picker throws, then uploads ok but reload fails
    await user.press(screen.getByRole('button', { name: 'Đổi ảnh' }));
    await waitFor(() => expect(screen.getByText(/Không mở được ảnh/)).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Đổi ảnh' }));
    await waitFor(() => expect(screen.getByText(/Ảnh đã tải lên nhưng chưa đọc lại được ảnh/)).toBeVisible());
    await editView.unmount();

    // 2. Password section: eye toggles, issue, resend, changePassword succeeds, finishPassword fails first then succeeds
    const pwDeps = makeDeps(async (url) => {
      if (url.includes('/change-password/code/resend')) return makeRes(200, { challengeId: CH_ID_2 });
      if (url.includes('/change-password/code')) return makeRes(200, { challengeId: CH_ID });
      if (url.endsWith('/api/users/change-password')) return makeRes(204);
      return makeRes(500);
    });
    const pwView = await render(
      <AccountSettingsScreen
        section="password"
        userId={USER_ID}
        dependencies={pwDeps}
        selectAvatar={async () => null}
        onBack={onBack}
        onNavigate={onNavigate}
        onNameSaved={onNameSaved}
        onSessionInvalid={onSessionInvalid}
        onPasswordChanged={onPasswordChanged}
      />,
    );
    await user.press(screen.getByRole('button', { name: 'Hiện mật khẩu hiện tại' }));
    await user.type(screen.getByLabelText('Mật khẩu hiện tại'), 'OldPass123');
    await user.type(screen.getByLabelText('Mật khẩu mới'), 'NewPass123');
    await user.type(screen.getByLabelText('Nhập lại mật khẩu mới'), 'NewPass123');
    await user.press(screen.getByRole('button', { name: 'Gửi mã xác minh' }));
    await waitFor(() => expect(screen.getByLabelText('Mã xác minh 8 số')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Gửi lại mã' }));
    await user.type(screen.getByLabelText('Mã xác minh 8 số'), '12345678');
    await user.press(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Kết thúc phiên và đăng nhập lại' })).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Kết thúc phiên và đăng nhập lại' }));
    expect(onPasswordChanged).toHaveBeenCalledTimes(2);
    await pwView.unmount();

    // 3. Two-factor section: verified but status reload returns mismatched enabled=false
    let tfStep = 0;
    const tfDeps = makeDeps(async (url) => {
      if (url.endsWith('/api/auth/two-factor')) {
        tfStep += 1;
        return makeRes(200, { enabled: false });
      }
      if (url.includes('/two-factor/setup/verify')) return makeRes(204);
      if (url.includes('/two-factor/setup')) return makeRes(200, { challengeId: CH_ID });
      return makeRes(500);
    });
    const tfView = await render(
      <AccountSettingsScreen
        section="two-factor"
        userId={USER_ID}
        dependencies={tfDeps}
        selectAvatar={async () => null}
        onBack={onBack}
        onNavigate={onNavigate}
        onNameSaved={onNameSaved}
        onSessionInvalid={onSessionInvalid}
        onPasswordChanged={onPasswordChanged}
      />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi mã xác minh' })).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Gửi mã xác minh' }));
    await waitFor(() => expect(screen.getByLabelText('Mã xác minh 8 số')).toBeVisible());
    await user.type(screen.getByLabelText('Mã xác minh 8 số'), '12345678');
    await user.press(screen.getByRole('button', { name: 'Xác nhận bật 2FA' }));
    await waitFor(() => expect(screen.getByText('Trạng thái máy chủ đã thay đổi. Quay lại để kiểm tra.')).toBeVisible());
    expect(tfStep).toBe(2);
    await tfView.unmount();
  });

  it('AccountDeletionScreen covers read error, guest empty, other-user receipt, capability error retry, issue/resend error, and finish retry', async () => {
    const user = userEvent.setup();
    const receipt: DeletionReceipt = {
      requestId: REQ_ID,
      challengeId: CH_ID,
      statusToken: 'a'.repeat(64),
      userId: USER_ID,
      origin: ORIGIN,
    };

    // 1. Guest without receipt
    const guestView = await render(
      <AccountDeletionScreen
        userId={null}
        dependencies={makeDeps(async () => makeRes(404))}
        storage={{ read: async () => null, save: async () => {}, clear: async () => {} }}
        onCompleted={async () => true}
        onBack={jest.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByText('Không có biên nhận xóa tài khoản trên thiết bị này.')).toBeVisible());
    await guestView.unmount();

    // 2. Storage read throws -> Thử lại -> capability 500 -> Thử lại -> available -> issue error -> issue ok -> resend error -> confirm completed with cleanup failure -> retry cleanup
    let readCount = 0;
    let capCount = 0;
    let issueCount = 0;
    const onCompleted = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const clearStorage = jest.fn(async () => {});
    const deps = makeDeps(async (url, init) => {
      if (url.endsWith('/api/users/account-deletion') && (!init.method || init.method === 'GET')) {
        capCount += 1;
        if (capCount === 1) return makeRes(500);
        return makeRes(200, { available: true, retentionPolicy: 'anonymized-history', reauthentication: 'email-otp' });
      }
      if (url.endsWith('/code')) {
        issueCount += 1;
        if (issueCount === 1) return makeRes(500);
        return makeRes(200, { requestId: REQ_ID, challengeId: CH_ID, statusToken: 'a'.repeat(64), retentionPolicy: 'anonymized-history' });
      }
      if (url.endsWith('/code/resend')) return makeRes(500);
      if (url.endsWith('/api/users/account-deletion') && init.method === 'POST') return makeRes(204);
      return makeRes(404);
    });

    const view = await render(
      <AccountDeletionScreen
        userId={USER_ID}
        dependencies={deps}
        storage={{
          read: async () => {
            readCount += 1;
            if (readCount === 1) throw new Error('keystore');
            return null;
          },
          save: async () => {},
          clear: clearStorage,
        }}
        onCompleted={onCompleted}
        onBack={jest.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByText('Không đọc được biên nhận an toàn. Chưa gửi yêu cầu xóa.')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.getByText('Không tải được thông tin xóa tài khoản. Hãy thử lại.')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeVisible());

    await user.press(screen.getByRole('checkbox'));
    await user.press(screen.getByRole('button', { name: 'Gửi mã xóa tài khoản' }));
    await waitFor(() => expect(screen.getByText('Chưa gửi được mã. Vui lòng đợi trước khi thử lại.')).toBeVisible());

    await user.press(screen.getByRole('button', { name: 'Gửi mã xóa tài khoản' }));
    await waitFor(() => expect(screen.getByLabelText('Mã xóa tài khoản 8 số')).toBeVisible());

    await user.press(screen.getByRole('button', { name: 'Gửi lại mã xóa tài khoản' }));
    await waitFor(() => expect(screen.getByText(/Chưa gửi lại được mã/)).toBeVisible());

    await user.type(screen.getByLabelText('Mã xóa tài khoản 8 số'), '12345678');
    await user.press(screen.getByRole('button', { name: 'Xác nhận xóa vĩnh viễn' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Dọn phiên trên thiết bị' })).toBeVisible());

    await user.press(screen.getByRole('button', { name: 'Dọn phiên trên thiết bị' }));
    await waitFor(() => expect(clearStorage).toHaveBeenCalledTimes(1));
    await view.unmount();

    // 3. Receipt belongs to another user -> blocked
    const mismatchView = await render(
      <AccountDeletionScreen
        userId="99999999-9999-9999-9999-999999999999"
        dependencies={deps}
        storage={{ read: async () => receipt, save: async () => {}, clear: async () => {} }}
        onCompleted={async () => true}
        onBack={jest.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByText(/Biên nhận thuộc tài khoản khác/)).toBeVisible());
    await mismatchView.unmount();
  });

  it('LoginScreen covers register inputs focus/blur/submitEditing, eye toggles, confirm mismatch, rememberLogin, forgot-password close, and back', async () => {
    const user = userEvent.setup();
    const onBack = jest.fn();
    const onRemember = jest.fn();
    const onSubmit = jest.fn().mockRejectedValue(new Error('net'));
    const onRegister = jest.fn().mockRejectedValue(new Error('net'));
    const onRequestPasswordReset = jest.fn().mockResolvedValue({ kind: 'accepted', email: 'a@b.co' });

    const view = await render(
      <LoginScreen
        initialMode="register"
        notice="Phiên đã hết hạn"
        rememberLogin={{ checked: false, onChange: onRemember }}
        onBack={onBack}
        onSubmit={onSubmit}
        onRegister={onRegister}
        onRequestPasswordReset={onRequestPasswordReset}
      />,
    );

    const nameInput = screen.getByTestId('login-fullname-input');
    const emailInput = screen.getByTestId('login-email-input');
    const pwInput = screen.getByTestId('login-password-input');
    const cfInput = screen.getByTestId('login-confirm-password-input');

    await fireEvent(nameInput, 'focus');
    await fireEvent(nameInput, 'submitEditing');
    await fireEvent(nameInput, 'blur');
    await fireEvent(emailInput, 'focus');
    await fireEvent(emailInput, 'submitEditing');
    await fireEvent(emailInput, 'blur');
    await fireEvent(pwInput, 'focus');
    await fireEvent(pwInput, 'submitEditing');
    await fireEvent(pwInput, 'blur');
    await fireEvent(cfInput, 'focus');
    await fireEvent(cfInput, 'blur');

    await user.press(screen.getByTestId('login-password-toggle'));
    await user.press(screen.getByRole('button', { name: 'Hiện mật khẩu nhập lại' }));
    await user.type(nameInput, 'Minh');
    await user.type(emailInput, 'minh@example.test');
    await user.type(pwInput, 'Secret123');
    await user.type(cfInput, 'Mismatch1');
    await fireEvent(cfInput, 'submitEditing');
    await waitFor(() => expect(screen.getByText('Mật khẩu nhập lại không khớp.')).toBeVisible());

    // Switch to login mode -> toggle remember checkbox -> open forgot password -> return -> back
    await user.press(screen.getByTestId('login-tab-login'));
    await user.press(screen.getByTestId('login-remember-checkbox'));
    expect(onRemember).toHaveBeenCalledWith(true);

    await user.press(screen.getByTestId('login-forgot-password-button'));
    await waitFor(() => expect(screen.getByTestId('forgot-password-screen')).toBeVisible());
    await user.press(screen.getByTestId('forgot-password-back-button'));
    await waitFor(() => expect(screen.getByTestId('login-screen')).toBeVisible());

    await user.press(screen.getByTestId('login-back-button'));
    expect(onBack).toHaveBeenCalledTimes(1);

    await view.unmount();
  });
});
