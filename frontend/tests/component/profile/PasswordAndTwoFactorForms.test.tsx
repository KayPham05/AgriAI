import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmailTwoFactorSettings } from '@/components/profile/EmailTwoFactorSettings';
import { PasswordChangeForm } from '@/components/profile/PasswordChangeForm';
import * as authApi from '@/services/authApi';
import * as userApi from '@/services/userApi';

describe('PasswordChangeForm', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('validates all password rules and handles sendCode, resendCode, 401 expiry, generic errors, and success', async () => {
    vi.useFakeTimers();
    const onChanged = vi.fn();
    const onExpired = vi.fn();
    const onPendingChange = vi.fn();

    const reqSpy = vi
      .spyOn(userApi, 'requestPasswordChangeCode')
      .mockRejectedValueOnce(new Error('SMTP lỗi'))
      .mockRejectedValueOnce('raw-send-err')
      .mockResolvedValueOnce({ challengeId: 'pwd-ch-1' });
    const resendSpy = vi
      .spyOn(userApi, 'resendPasswordChangeCode')
      .mockRejectedValueOnce(new Error('Đợi thêm'))
      .mockRejectedValueOnce('raw-resend-err')
      .mockResolvedValueOnce({ challengeId: 'pwd-ch-2' });
    const changeSpy = vi
      .spyOn(userApi, 'changePassword')
      .mockRejectedValueOnce(new Error('Sai mật khẩu hiện tại'))
      .mockRejectedValueOnce('raw-change-err')
      .mockRejectedValueOnce(new userApi.UserApiError(401, 'Hết phiên'))
      .mockResolvedValueOnce(undefined);

    render(
      <PasswordChangeForm
        token="jwt"
        email="farmer@example.com"
        onChanged={onChanged}
        onExpired={onExpired}
        onPendingChange={onPendingChange}
      />,
    );

    const current = screen.getByLabelText('Mật khẩu hiện tại');
    const next = screen.getByLabelText('Mật khẩu mới');
    const confirm = screen.getByLabelText('Xác nhận mật khẩu mới');
    const sendBtn = () => screen.getByRole('button', { name: 'Gửi mã xác nhận' });

    // Validation: empty current
    fireEvent.click(sendBtn());
    expect(screen.getByRole('alert')).toHaveTextContent('Vui lòng nhập mật khẩu hiện tại.');

    // Validation: short new password
    fireEvent.change(current, { target: { value: 'OldPass1!' } });
    fireEvent.change(next, { target: { value: '12345' } });
    fireEvent.click(sendBtn());
    expect(screen.getByRole('alert')).toHaveTextContent('Mật khẩu mới phải có ít nhất 6 ký tự.');

    // Validation: mismatch confirm
    fireEvent.change(next, { target: { value: 'NewPass1!' } });
    fireEvent.change(confirm, { target: { value: 'DiffPass1!' } });
    fireEvent.click(sendBtn());
    expect(screen.getByRole('alert')).toHaveTextContent('Mật khẩu xác nhận không khớp.');

    // Validation: same as current
    fireEvent.change(next, { target: { value: 'OldPass1!' } });
    fireEvent.change(confirm, { target: { value: 'OldPass1!' } });
    fireEvent.click(sendBtn());
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Mật khẩu mới không được trùng với mật khẩu hiện tại.',
    );

    const pwdForm = current.closest('form');
    if (!pwdForm) throw new Error('Expected password form');

    // Submit form before requesting challengeId
    fireEvent.change(next, { target: { value: 'NewPass1!' } });
    fireEvent.change(confirm, { target: { value: 'NewPass1!' } });
    await act(async () => {
      fireEvent.submit(pwdForm);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Vui lòng gửi mã xác nhận đến email trước.',
    );

    // Send code errors then success
    await act(async () => {
      fireEvent.click(sendBtn());
    });
    expect(screen.getByRole('alert')).toHaveTextContent('SMTP lỗi');

    await act(async () => {
      fireEvent.click(sendBtn());
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể gửi mã xác nhận.');

    await act(async () => {
      fireEvent.click(sendBtn());
    });
    expect(reqSpy).toHaveBeenCalledTimes(3);
    const codeInput = screen.getByLabelText('Mã xác nhận email');

    // Invalid 8-digit code validation
    fireEvent.change(codeInput, { target: { value: '1234' } });
    await act(async () => {
      fireEvent.submit(pwdForm);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Vui lòng nhập mã xác nhận 8 chữ số.');

    // Countdown 60s and test resend errors + success
    for (let i = 0; i < 60; i++) {
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
    }
    const resendBtn = screen.getByRole('button', { name: 'Gửi lại mã' });
    await act(async () => {
      fireEvent.click(resendBtn);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Đợi thêm');

    await act(async () => {
      fireEvent.click(resendBtn);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể gửi lại mã xác nhận.');

    await act(async () => {
      fireEvent.click(resendBtn);
    });
    expect(resendSpy).toHaveBeenCalledWith('jwt', 'pwd-ch-1');

    // Valid 8-digit code -> generic Error, non-Error, 401 expired, then success
    fireEvent.change(codeInput, { target: { value: '12ab345678' } });
    expect(codeInput).toHaveValue('12345678');

    await act(async () => {
      fireEvent.submit(pwdForm);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Sai mật khẩu hiện tại');

    await act(async () => {
      fireEvent.submit(pwdForm);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Không thể đổi mật khẩu. Vui lòng thử lại.',
    );

    await act(async () => {
      fireEvent.submit(pwdForm);
    });
    expect(onExpired).toHaveBeenCalledTimes(1);

    // Refill after 401 cleared inputs and succeed
    fireEvent.change(current, { target: { value: 'OldPass1!' } });
    fireEvent.change(next, { target: { value: 'NewPass1!' } });
    fireEvent.change(confirm, { target: { value: 'NewPass1!' } });
    await act(async () => {
      fireEvent.submit(pwdForm);
    });
    expect(changeSpy).toHaveBeenCalledTimes(4);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });
});

describe('EmailTwoFactorSettings', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows load error when initial status fetch fails', async () => {
    vi.spyOn(authApi, 'getEmailTwoFactor').mockRejectedValueOnce(new Error('network'));

    render(<EmailTwoFactorSettings token="jwt" />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không thể tải trạng thái xác thực hai lớp',
    );
  });

  it('enables, verifies, handles start errors, and disables email 2FA', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'getEmailTwoFactor').mockResolvedValueOnce({ enabled: false });
    const startSpy = vi
      .spyOn(authApi, 'startEmailTwoFactor')
      .mockRejectedValueOnce(new Error('SMTP lỗi'))
      .mockRejectedValueOnce('raw-err')
      .mockResolvedValueOnce({ challengeId: 'tf-1' })
      .mockResolvedValueOnce({ challengeId: 'tf-2' });
    const verifySpy = vi.spyOn(authApi, 'verifyEmailTwoFactor').mockResolvedValue(undefined);

    render(<EmailTwoFactorSettings token="jwt" />);

    const checkbox = screen.getByRole('checkbox');
    await waitFor(() => expect(checkbox).not.toBeDisabled());

    // Error 1 & 2 when starting setup
    await user.click(checkbox);
    expect(await screen.findByRole('alert')).toHaveTextContent('SMTP lỗi');

    await user.click(checkbox);
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể gửi mã xác minh.');

    // Enable 2FA dialog -> verify
    await user.click(checkbox);
    expect(await screen.findByText('Bật xác thực hai lớp')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Mã xác minh'), '12345678');
    await user.click(screen.getByRole('button', { name: 'Xác minh mã' }));
    await waitFor(() => expect(verifySpy).toHaveBeenCalledWith('jwt', 'tf-1', '12345678', true));
    await waitFor(() => expect(checkbox).toHaveAttribute('data-state', 'checked'));

    // Disable 2FA dialog -> close via Escape without verifying
    await user.click(checkbox);
    expect(await screen.findByText('Tắt xác thực hai lớp')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText('Tắt xác thực hai lớp')).not.toBeInTheDocument());
    expect(startSpy).toHaveBeenCalledTimes(4);
  });
});
