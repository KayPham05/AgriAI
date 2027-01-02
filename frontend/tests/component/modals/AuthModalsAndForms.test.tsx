import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmailCodeForm } from '@/components/modals/EmailCodeForm';
import { InitialPasswordScreen } from '@/components/modals/InitialPasswordScreen';
import { LoginModal } from '@/components/modals/LoginModal';
import { PasswordRecoveryForm } from '@/components/modals/PasswordRecoveryForm';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import * as authApi from '@/services/authApi';
import { stubMotionTokens } from '../../helpers/motionTokens';

vi.mock('@/components/modals/GoogleSignInButton', () => ({
  GoogleSignInButton: ({ onCredential }: { onCredential: (credential: string) => void }) => (
    <button type="button" onClick={() => onCredential('google-jwt-token')}>
      Mock Google Sign-In
    </button>
  ),
}));

const sampleSession: authApi.AuthSession = {
  token: 'jwt-token',
  user: {
    id: 'u-1',
    fullName: 'Nông dân A',
    email: 'farmer@example.com',
    role: 'User',
    createdAt: '2026-01-01T00:00:00Z',
  },
};

describe('InitialPasswordScreen', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['secret', 'different', 'Mật khẩu xác nhận không khớp.'],
    ['      ', '      ', 'Mật khẩu phải có ít nhất 6 ký tự và tối đa 72 byte.'],
    ['short', 'short', 'Mật khẩu phải có ít nhất 6 ký tự và tối đa 72 byte.'],
    ['á'.repeat(37), 'á'.repeat(37), 'Mật khẩu phải có ít nhất 6 ký tự và tối đa 72 byte.'],
  ])('rejects invalid passwords before sending a request (case %#)', (password, confirm, error) => {
    const save = vi.spyOn(authApi, 'setInitialPassword').mockResolvedValue(undefined);
    const onSaved = vi.fn();
    render(<InitialPasswordScreen token="token" onSaved={onSaved} onSignOut={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: password } });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu'), { target: { value: confirm } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));
    expect(screen.getByRole('alert')).toHaveTextContent(error);
    expect(save).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('allows retry at the 72-byte limit and unlocks only after a successful save', async () => {
    const onSaved = vi.fn();
    const save = vi
      .spyOn(authApi, 'setInitialPassword')
      .mockRejectedValueOnce(new Error('Mật khẩu không hợp lệ.'))
      .mockRejectedValueOnce(null)
      .mockResolvedValueOnce(undefined);
    render(<InitialPasswordScreen token="token" onSaved={onSaved} onSignOut={vi.fn()} />);
    const password = 'á'.repeat(36);
    for (const label of ['Mật khẩu mới', 'Xác nhận mật khẩu']) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: password } });
    }
    const submit = screen.getByRole('button', { name: 'Lưu mật khẩu' });
    for (const message of ['Mật khẩu không hợp lệ.', 'Chưa thể lưu mật khẩu. Vui lòng thử lại.']) {
      fireEvent.click(submit);
      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      expect(onSaved).not.toHaveBeenCalled();
    }
    fireEvent.click(submit);
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenLastCalledWith('token', password, password);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('LoginModal', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('returns null when closed and validates login/register fields, captcha refresh, password visibility, and mode switching', async () => {
    const user = userEvent.setup();
    stubMotionTokens();
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('no-preference') || query.includes('min-width: 768px'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );

    const { container, rerender } = render(
      <LoginModal isOpen={false} onClose={vi.fn()} onAuthSuccess={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();

    rerender(<LoginModal isOpen={true} onClose={vi.fn()} onAuthSuccess={vi.fn()} />);

    // Trigger AuthPanelVideo visibilitychange sync
    fireEvent(document, new Event('visibilitychange'));

    // Submit empty login form -> shows email, password, captcha validation errors
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(screen.getByText('Email chưa đúng định dạng.')).toBeInTheDocument();
    expect(screen.getByText('Mật khẩu cần ít nhất 6 ký tự.')).toBeInTheDocument();
    expect(screen.getByText('Mã CAPTCHA chưa chính xác.')).toBeInTheDocument();

    // Toggle password visibility and refresh CAPTCHA
    const pwdInput = screen.getByLabelText('Mật khẩu');
    expect(pwdInput).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }));
    expect(pwdInput).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Ẩn mật khẩu' }));
    expect(pwdInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Tạo mã CAPTCHA mới' }));
    expect(screen.queryByText('Mã CAPTCHA chưa chính xác.')).not.toBeInTheDocument();

    // Switch to register mode via tab and validate name + terms
    await user.click(screen.getByRole('tab', { name: 'Đăng ký' }));
    expect(screen.getByText('Tạo tài khoản Tomari')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));
    expect(screen.getByText('Vui lòng nhập họ tên từ 2 ký tự.')).toBeInTheDocument();
    expect(screen.getByText('Bạn cần đồng ý với điều khoản để tạo tài khoản.')).toBeInTheDocument();

    // Switch back to login via aside button
    const firstLoginBtn = screen.getAllByRole('button', { name: 'Đăng nhập' })[0];
    if (!firstLoginBtn) throw new Error('Expected login button');
    await user.click(firstLoginBtn);
    expect(screen.getByText('Chào mừng bạn trở lại')).toBeInTheDocument();
  });

  it('handles register success, login server error, and 2FA challenge flow', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onAuthSuccess = vi.fn();
    vi.spyOn(authApi, 'saveAuthSession').mockImplementation(() => {});
    const registerSpy = vi.spyOn(authApi, 'register').mockResolvedValueOnce(sampleSession);

    const { rerender } = render(
      <LoginModal
        isOpen={true}
        initialMode="register"
        onClose={onClose}
        onAuthSuccess={onAuthSuccess}
      />,
    );

    fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: 'Nguyễn Văn A' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Secret123!' } });
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));

    await waitFor(() => expect(registerSpy).toHaveBeenCalledTimes(1));
    expect(onAuthSuccess).toHaveBeenCalledWith(sampleSession);
    expect(onClose).toHaveBeenCalled();

    // Re-open in login mode: test failed login then 2FA challenge login
    rerender(<LoginModal isOpen={false} onClose={onClose} onAuthSuccess={onAuthSuccess} />);
    rerender(
      <LoginModal
        isOpen={true}
        initialMode="login"
        onClose={onClose}
        onAuthSuccess={onAuthSuccess}
      />,
    );

    const loginSpy = vi
      .spyOn(authApi, 'login')
      .mockRejectedValueOnce('raw-error')
      .mockResolvedValueOnce({ challengeId: 'ch-1' });

    const getCaptcha = () =>
      (screen.getByRole('group', { name: /Mã CAPTCHA:/ }).getAttribute('aria-label') ?? '')
        .replace('Mã CAPTCHA: ', '')
        .trim();

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Secret123!' } });
    await user.click(screen.getByRole('checkbox')); // toggle remember false
    fireEvent.change(screen.getByLabelText('Mã xác nhận'), { target: { value: getCaptcha() } });
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Đã có lỗi xảy ra. Vui lòng thử lại.',
    );

    // Second submit triggers 2FA challenge dialog
    fireEvent.change(screen.getByLabelText('Mã xác nhận'), { target: { value: getCaptcha() } });
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Xác minh đăng nhập')).toBeInTheDocument();
    expect(loginSpy).toHaveBeenCalledTimes(2);

    // Go back from 2FA dialog to login
    await user.click(screen.getByRole('button', { name: 'Quay lại đăng nhập' }));
    expect(await screen.findByText('Chào mừng bạn trở lại')).toBeInTheDocument();
  });

  it('blocks Escape during Google sign-in and allows dismissal after failure', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onAuthSuccess = vi.fn();
    let rejectLogin!: (error: Error) => void;
    vi.spyOn(authApi, 'loginWithGoogle').mockReturnValueOnce(
      new Promise((_, reject) => {
        rejectLogin = reject;
      }),
    );
    render(<LoginModal isOpen onClose={onClose} onAuthSuccess={onAuthSuccess} />);
    await user.click(screen.getByRole('button', { name: 'Mock Google Sign-In' }));
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => rejectLogin(new Error('Google bị từ chối')));
    expect(screen.getByRole('alert')).toHaveTextContent('Google bị từ chối');
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAuthSuccess).not.toHaveBeenCalled();
  });

  it('forgets Google password proof when the login modal is reopened', async () => {
    const user = userEvent.setup();
    const props = { onClose: vi.fn(), onAuthSuccess: vi.fn() };
    const login = vi
      .spyOn(authApi, 'loginWithGoogle')
      .mockRejectedValueOnce(new authApi.GoogleLinkPasswordRequiredError('Nhập mật khẩu hiện tại'))
      .mockRejectedValueOnce(new authApi.GoogleLinkPasswordRequiredError('Thử lại'))
      .mockRejectedValueOnce(new Error('Dừng test'));
    const { rerender } = render(<LoginModal isOpen {...props} />);

    await user.click(screen.getByRole('button', { name: 'Mock Google Sign-In' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nhập mật khẩu hiện tại');
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'first-password' } });
    await user.click(screen.getByRole('button', { name: 'Mock Google Sign-In' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Thử lại');
    expect(login.mock.calls[1]).toEqual([expect.any(String), 'first-password']);

    rerender(<LoginModal isOpen={false} {...props} />);
    rerender(<LoginModal isOpen {...props} />);
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'another-password' } });
    await user.click(screen.getByRole('button', { name: 'Mock Google Sign-In' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Dừng test');
    expect(login.mock.calls[2]).toEqual([expect.any(String)]);
  });

  it('handles Google login errors, 2FA verify, and password recovery toggle', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onAuthSuccess = vi.fn();
    vi.spyOn(authApi, 'saveAuthSession').mockImplementation(() => {});
    const verifySpy = vi.spyOn(authApi, 'verifyEmailLogin').mockResolvedValueOnce(sampleSession);
    vi.spyOn(authApi, 'loginWithGoogle')
      .mockRejectedValueOnce(new Error('Google bị từ chối'))
      .mockRejectedValueOnce('unknown-google-err')
      .mockResolvedValueOnce({ challengeId: 'ch-g' });

    const { rerender } = render(
      <LoginModal isOpen={true} onClose={onClose} onAuthSuccess={onAuthSuccess} />,
    );

    await user.click(screen.getByRole('button', { name: 'Mock Google Sign-In' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Google bị từ chối');

    await user.click(screen.getByRole('button', { name: 'Mock Google Sign-In' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể đăng nhập bằng Google.');

    await user.click(screen.getByRole('button', { name: 'Mock Google Sign-In' }));
    expect(await screen.findByText('Xác minh đăng nhập')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Mã xác minh'), { target: { value: '12345678' } });
    await user.click(screen.getByRole('button', { name: 'Xác minh mã' }));
    await waitFor(() => expect(verifySpy).toHaveBeenCalledWith('ch-g', '12345678'));

    // Open Forgot Password recovery screen and return
    rerender(<LoginModal isOpen={false} onClose={onClose} onAuthSuccess={onAuthSuccess} />);
    rerender(<LoginModal isOpen={true} onClose={onClose} onAuthSuccess={onAuthSuccess} />);
    await user.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }));
    expect(await screen.findByText('Đặt lại mật khẩu')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Quay lại đăng nhập' }));
    expect(await screen.findByText('Chào mừng bạn trở lại')).toBeInTheDocument();
  });
});

describe('EmailCodeForm', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('verifies codes, shows Error/fallback messages, counts down, and resends', async () => {
    vi.useFakeTimers();
    const onVerify = vi
      .fn()
      .mockRejectedValueOnce(new Error('Mã sai'))
      .mockRejectedValueOnce('bad')
      .mockResolvedValueOnce(undefined);
    const onResend = vi
      .fn()
      .mockRejectedValueOnce(new Error('Đợi 30 giây'))
      .mockRejectedValueOnce('resend-err')
      .mockResolvedValueOnce(undefined);

    render(<EmailCodeForm onVerify={onVerify} onResend={onResend} />);

    const input = screen.getByLabelText('Mã xác minh');
    fireEvent.change(input, { target: { value: '12345678' } });

    const codeForm = input.closest('form');
    if (!codeForm) throw new Error('Expected form element');

    await act(async () => {
      fireEvent.submit(codeForm);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Mã sai');

    await act(async () => {
      fireEvent.submit(codeForm);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể xác minh mã. Vui lòng thử lại.');

    for (let i = 0; i < 60; i++) {
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
    }
    const resendBtn = screen.getByRole('button', { name: 'Gửi lại mã' });
    expect(resendBtn).not.toBeDisabled();

    await act(async () => {
      fireEvent.click(resendBtn);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Đợi 30 giây');

    await act(async () => {
      fireEvent.click(resendBtn);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể gửi lại mã.');

    await act(async () => {
      fireEvent.click(resendBtn);
    });
    expect(onResend).toHaveBeenCalledTimes(3);
    expect(screen.getByRole('button', { name: /Gửi lại mã sau 60s/ })).toBeDisabled();

    await act(async () => {
      fireEvent.submit(codeForm);
    });
    expect(onVerify).toHaveBeenCalledTimes(3);
  });
});

describe('PasswordRecoveryForm', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('walks through email, code resend, mismatch validation, step-back, and reset completion', async () => {
    vi.useFakeTimers();
    const reqSpy = vi
      .spyOn(authApi, 'requestPasswordReset')
      .mockRejectedValueOnce('non-error-req')
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Resend throttled'))
      .mockRejectedValueOnce('resend-fallback')
      .mockResolvedValueOnce(undefined);
    const verifySpy = vi.spyOn(authApi, 'verifyPasswordResetCode').mockResolvedValue(undefined);
    const resetSpy = vi.spyOn(authApi, 'resetPassword').mockResolvedValue(undefined);
    const onBack = vi.fn();

    render(
      <Dialog open>
        <DialogContent>
          <PasswordRecoveryForm initialEmail="a@example.com" onBack={onBack} />
        </DialogContent>
      </Dialog>,
    );

    const submitNearestForm = (el: HTMLElement) => {
      const form = el.closest('form');
      if (!form) throw new Error('Expected enclosing form');
      fireEvent.submit(form);
    };

    const emailInput = screen.getByLabelText('Email');
    fireEvent.change(emailInput, { target: { value: 'farmer@example.com' } });

    await act(async () => {
      submitNearestForm(emailInput);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Vui lòng thử lại.');

    await act(async () => {
      submitNearestForm(emailInput);
    });
    expect(screen.getByLabelText('Mã trong email')).toBeInTheDocument();

    for (let i = 0; i < 60; i++) {
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
    }
    const resendBtn = screen.getByRole('button', { name: 'Gửi lại mã' });
    await act(async () => {
      fireEvent.click(resendBtn);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Resend throttled');

    await act(async () => {
      fireEvent.click(resendBtn);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể gửi lại mã.');

    await act(async () => {
      fireEvent.click(resendBtn);
    });
    expect(reqSpy).toHaveBeenCalledTimes(5);

    const codeInput = screen.getByLabelText('Mã trong email');
    fireEvent.change(codeInput, { target: { value: '12ab34567890' } });
    expect(codeInput).toHaveValue('12345678');

    await act(async () => {
      submitNearestForm(codeInput);
    });
    expect(verifySpy).toHaveBeenCalledWith('12345678');
    expect(screen.getByLabelText('Mật khẩu mới')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Đổi tài khoản email' }));
    });
    expect(screen.getByLabelText('Mã trong email')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Đổi tài khoản email' }));
    });
    expect(screen.getByLabelText('Email')).toBeInTheDocument();

    reqSpy.mockResolvedValueOnce(undefined);
    await act(async () => {
      submitNearestForm(screen.getByLabelText('Email'));
    });
    fireEvent.change(screen.getByLabelText('Mã trong email'), { target: { value: '87654321' } });
    await act(async () => {
      submitNearestForm(screen.getByLabelText('Mã trong email'));
    });

    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'NewPass1!' } });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), {
      target: { value: 'OtherPass1!' },
    });
    await act(async () => {
      submitNearestForm(screen.getByLabelText('Mật khẩu mới'));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Mật khẩu xác nhận không khớp.');

    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), {
      target: { value: 'NewPass1!' },
    });
    await act(async () => {
      submitNearestForm(screen.getByLabelText('Mật khẩu mới'));
    });
    expect(resetSpy).toHaveBeenCalledWith('87654321', 'NewPass1!');
    expect(screen.getByText(/Mật khẩu đã được cập nhật/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Quay lại đăng nhập' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
