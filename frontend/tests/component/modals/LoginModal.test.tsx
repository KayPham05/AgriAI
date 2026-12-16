import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginModal } from '@/components/modals/LoginModal';

afterEach(() => vi.unstubAllGlobals());

describe('LoginModal entry mode', () => {
  it('shows the Tomari logo in the existing login layout and switches to registration', async () => {
    render(<LoginModal isOpen onClose={vi.fn()} onAuthSuccess={vi.fn()} />);
    const dialog = screen.getByRole('dialog');
    const panel = dialog.querySelector('[data-auth-background]');
    expect(panel?.querySelector('video')).toBeNull();
    expect(panel?.querySelector('img[alt=""]')).toBeInTheDocument();
    expect(screen.getByAltText('Logo Tomari')).toHaveAttribute(
      'src',
      expect.stringContaining('tomari-mark.png'),
    );
    expect(screen.getByText('Chào bạn đến Tomari')).toBeVisible();

    await userEvent.click(screen.getByRole('tab', { name: 'Đăng ký' }));
    expect(panel?.querySelector('video')).toBeNull();
    expect(panel?.querySelector('img[alt=""]')).toBeInTheDocument();
    expect(screen.getByText('Tạo tài khoản Tomari')).toBeVisible();

    await userEvent.click(screen.getByRole('tab', { name: 'Đăng nhập' }));
    expect(panel?.querySelector('img[alt=""]')).toBeInTheDocument();
    expect(screen.getByText('Chào mừng bạn trở lại')).toBeVisible();
  });
  it('exposes the CAPTCHA and its refresh action as a named group', () => {
    render(<LoginModal isOpen onClose={vi.fn()} onAuthSuccess={vi.fn()} />);

    const captcha = screen.getByRole('group', { name: /^Mã CAPTCHA: / });
    expect(within(captcha).getByRole('button', { name: 'Tạo mã CAPTCHA mới' })).toBeEnabled();
  });

  it('opens directly on registration when requested from the intro page', () => {
    render(<LoginModal isOpen initialMode="register" onClose={vi.fn()} onAuthSuccess={vi.fn()} />);

    expect(screen.getByRole('tab', { name: 'Đăng ký' })).toHaveAttribute('aria-selected', 'true');
    const logoSource = screen.getByRole('img', { name: 'Logo Tomari' }).getAttribute('src');
    expect(logoSource).not.toBeNull();
    expect(new URL(logoSource ?? '', 'http://localhost').searchParams.get('url')).toBe(
      '/images/tomari-mark.png',
    );
    expect(screen.getByRole('heading', { name: /Tạo tài khoản Tomari/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Họ và tên/i)).toBeInTheDocument();
  });

  it('requires accepting the terms before registration', async () => {
    const user = userEvent.setup();
    render(<LoginModal isOpen initialMode="register" onClose={vi.fn()} onAuthSuccess={vi.fn()} />);

    await user.type(screen.getByLabelText(/Họ và tên/i), 'Nguyễn Văn An');
    await user.type(screen.getByLabelText(/^Email$/i), 'an@example.com');
    await user.type(screen.getByLabelText(/^Mật khẩu$/i), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));

    expect(screen.getByText(/cần đồng ý với điều khoản/i)).toBeInTheDocument();
    expect(screen.getByText(/Sao chép, chiếm đoạt, sửa đổi/i)).toBeInTheDocument();
  });

  it('requires the correct CAPTCHA before login', async () => {
    const user = userEvent.setup();
    render(<LoginModal isOpen initialMode="login" onClose={vi.fn()} onAuthSuccess={vi.fn()} />);

    await user.type(screen.getByLabelText(/^Email$/i), 'an@example.com');
    await user.type(screen.getByLabelText(/^Mật khẩu$/i), 'secret123');
    await user.type(screen.getByLabelText(/Mã xác nhận/i), 'SAI99');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(screen.getByText(/CAPTCHA chưa chính xác/i)).toBeInTheDocument();
  });

  it('stores a session only after the email challenge is verified', async () => {
    const session = {
      token: 'verified-session',
      user: {
        id: '1',
        fullName: 'An',
        email: 'an@example.com',
        role: 'User',
        createdAt: '2026-11-04',
      },
    };
    const fetchResponse = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ challengeId: 'challenge-1' }, { status: 202 }))
      .mockResolvedValueOnce(Response.json(session));
    vi.stubGlobal('fetch', fetchResponse);
    const user = userEvent.setup();
    const onAuthSuccess = vi.fn();
    render(<LoginModal isOpen onClose={vi.fn()} onAuthSuccess={onAuthSuccess} />);

    await user.type(screen.getByLabelText(/^Email$/i), 'an@example.com');
    await user.type(screen.getByLabelText(/^Mật khẩu$/i), 'secret123');
    const captcha = screen.getByRole('group', { name: /^Mã CAPTCHA: / });
    await user.type(
      screen.getByLabelText(/Mã xác nhận/i),
      (captcha.getAttribute('aria-label') ?? '').slice(-5),
    );
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(await screen.findByRole('heading', { name: 'Xác minh đăng nhập' })).toBeInTheDocument();
    expect(onAuthSuccess).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Mã xác minh'), '01234567');
    await user.click(screen.getByRole('button', { name: 'Xác minh mã' }));

    expect(fetchResponse).toHaveBeenLastCalledWith(
      '/api/auth/two-factor/login',
      expect.objectContaining({
        body: JSON.stringify({ challengeId: 'challenge-1', code: '01234567' }),
      }),
    );
    expect(onAuthSuccess).toHaveBeenCalledWith(session);
  });

  it('lets the user submit an emailed reset code and return to sign-in', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 202 }))
        .mockResolvedValueOnce(new Response(null, { status: 204 }))
        .mockResolvedValueOnce(new Response(null, { status: 204 })),
    );
    const user = userEvent.setup();
    render(<LoginModal isOpen onClose={vi.fn()} onAuthSuccess={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }));
    expect(screen.getByRole('dialog').querySelector('[data-auth-background] img')).toHaveAttribute(
      'src',
      expect.stringContaining('tomato-garden-login.jpg'),
    );
    await user.type(screen.getByLabelText('Email'), 'an@example.com');
    await user.click(screen.getByRole('button', { name: 'Gửi mã' }));
    await user.type(await screen.findByLabelText('Mã trong email'), '01234567');
    await user.click(screen.getByRole('button', { name: 'Tiếp theo' }));
    await user.type(screen.getByLabelText('Mật khẩu mới'), 'new-password123');
    await user.type(screen.getByLabelText('Xác nhận mật khẩu mới'), 'new-password123');
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));

    expect(await screen.findByText(/Mật khẩu đã được cập nhật/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Quay lại đăng nhập' }));
    expect(screen.getByRole('heading', { name: 'Chào mừng bạn trở lại' })).toBeInTheDocument();
  });
});
