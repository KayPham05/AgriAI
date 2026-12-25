import { act, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import App from '../../helpers/AppHarness';
import {
  clearAuthSession,
  login,
  restoreAuthSession,
  revokeSession,
  setInitialPassword,
  updateStoredAuthUser,
} from '@/services/authApi';
import { getPlants, getDiseases } from '@/services/catalogApi';
import { getPredictionHistory } from '@/services/predictionApi';

vi.mock('@/services/authApi', () => ({
  restoreAuthSession: vi.fn(),
  clearAuthSession: vi.fn(),
  revokeSession: vi.fn(),
  login: vi.fn(),
  saveAuthSession: vi.fn(),
  setInitialPassword: vi.fn(),
  updateStoredAuthUser: vi.fn(),
}));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => router }));
vi.mock('@/services/catalogApi', () => ({ getPlants: vi.fn(), getDiseases: vi.fn() }));
vi.mock('@/services/agriculturalProfileApi', () => ({
  getAgriculturalProfiles: vi.fn().mockResolvedValue([]),
  createAgriculturalProfile: vi.fn(),
  updateAgriculturalProfile: vi.fn(),
  deleteAgriculturalProfile: vi.fn(),
}));
vi.mock('@/services/predictionApi', () => ({
  getPredictionHistory: vi.fn(),
  deletePrediction: vi.fn(),
  getPredictionById: vi.fn(),
}));

const session = {
  token: 'test',
  user: {
    id: '1',
    fullName: 'Nguyễn Văn An',
    email: 'an@example.test',
    role: 'User',
    createdAt: '2026-01-01T00:00:00Z',
  },
};

afterEach(() => vi.useRealTimers());

describe('authenticated app startup', () => {
  it('blocks restored Google-only sessions until an initial password is saved', async () => {
    vi.mocked(restoreAuthSession).mockResolvedValue({
      ...session,
      user: { ...session.user, requiresPasswordSetup: true },
    });
    vi.mocked(getPlants).mockResolvedValue([]);
    vi.mocked(getDiseases).mockResolvedValue([]);
    vi.mocked(getPredictionHistory).mockResolvedValue([]);
    vi.mocked(setInitialPassword).mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Đặt mật khẩu' })).toBeVisible();
    expect(getPredictionHistory).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Mật khẩu mới'), 'new-password');
    await user.type(screen.getByLabelText('Xác nhận mật khẩu'), 'new-password');
    await user.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));

    expect(setInitialPassword).toHaveBeenCalledWith(session.token, 'new-password', 'new-password');
    expect(updateStoredAuthUser).toHaveBeenCalledWith({
      ...session.user,
      requiresPasswordSetup: false,
    });
    expect(await screen.findByRole('button', { name: 'Mở menu' })).toBeVisible();
  });
  it('signs out from the initial password screen', async () => {
    vi.mocked(restoreAuthSession).mockResolvedValue({
      ...session,
      user: { ...session.user, requiresPasswordSetup: true },
    });
    vi.mocked(revokeSession).mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: 'Đăng xuất' }));

    expect(revokeSession).toHaveBeenCalledWith(session.token);
    expect(clearAuthSession).toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: 'Đặt mật khẩu' })).toBeNull();
    expect(await screen.findByRole('heading', { name: /Tạm biệt/ })).toBeVisible();
  });

  it('keeps revocation errors inline and does not show a stale toast after setup', async () => {
    vi.mocked(restoreAuthSession).mockResolvedValue({
      ...session,
      user: { ...session.user, requiresPasswordSetup: true },
    });
    vi.mocked(revokeSession).mockRejectedValueOnce(new Error('Network failed'));
    vi.mocked(getPlants).mockResolvedValue([]);
    vi.mocked(getDiseases).mockResolvedValue([]);
    vi.mocked(getPredictionHistory).mockResolvedValue([]);
    vi.mocked(setInitialPassword).mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: 'Đăng xuất' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa thể đăng xuất. Vui lòng thử lại.',
    );
    expect(screen.getByRole('heading', { name: 'Đặt mật khẩu' })).toBeVisible();

    await user.type(screen.getByLabelText('Mật khẩu mới'), 'new-password');
    await user.type(screen.getByLabelText('Xác nhận mật khẩu'), 'new-password');
    await user.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));

    expect(await screen.findByRole('button', { name: 'Mở menu' })).toBeVisible();
    expect(screen.queryByText('Chưa thể đăng xuất')).toBeNull();
  });

  it('keeps the reload animation through session restoration and essential data loading', async () => {
    let resolveSession!: (value: typeof session) => void;
    let resolveHistory!: (value: []) => void;
    vi.mocked(restoreAuthSession).mockReturnValue(
      new Promise((resolve) => {
        resolveSession = resolve;
      }),
    );
    vi.mocked(getPredictionHistory).mockReturnValue(
      new Promise((resolve) => {
        resolveHistory = resolve;
      }),
    );
    vi.mocked(getPlants).mockResolvedValue([]);
    vi.mocked(getDiseases).mockResolvedValue([]);
    render(<App />);
    expect(screen.getByRole('status', { name: 'Đang tải Tomari' })).toBeVisible();
    await act(async () => resolveSession(session));
    expect(screen.getByRole('status', { name: 'Đang tải Tomari' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Mở menu' })).toBeNull();
    await act(async () => resolveHistory([]));
    expect(screen.queryByRole('status', { name: 'Đang tải Tomari' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Mở menu' })).toBeVisible();
  });

  it('opens admin after restoring an Admin session without waiting for the user catalog', async () => {
    vi.mocked(restoreAuthSession).mockResolvedValue({
      ...session,
      user: { ...session.user, role: 'Admin' },
    });
    vi.mocked(getPlants).mockReturnValue(new Promise(() => {}));
    render(<App />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/admin'));
    expect(getPlants).not.toHaveBeenCalled();
    expect(getPredictionHistory).not.toHaveBeenCalled();
  });

  it.each(['Admin', 'User'])(
    'routes a fresh %s login to its own workspace',
    async (role) => {
      let finishData!: (value: []) => void;
      vi.mocked(restoreAuthSession).mockResolvedValue(null);
      vi.mocked(login).mockResolvedValue({ ...session, user: { ...session.user, role } });
      vi.mocked(getPlants).mockResolvedValue([]);
      vi.mocked(getDiseases).mockResolvedValue([]);
      vi.mocked(getPredictionHistory).mockReturnValue(
        new Promise((resolve) => {
          finishData = resolve;
        }),
      );
      render(<App />);
      await userEvent.click(await screen.findByRole('button', { name: 'Đăng nhập' }));
      const dialog = within(screen.getByRole('dialog'));
      await userEvent.type(dialog.getByLabelText(/^Email$/i), 'an@example.test');
      await userEvent.type(dialog.getByLabelText(/^Mật khẩu$/i), 'test-password');
      const captcha = dialog.getByRole('group', { name: /^Mã CAPTCHA: / });
      await userEvent.type(
        dialog.getByLabelText(/Mã xác nhận/i),
        captcha.getAttribute('aria-label')?.replace('Mã CAPTCHA: ', '') ?? '',
      );
      await userEvent.click(dialog.getByRole('button', { name: 'Đăng nhập' }));
      if (role === 'Admin') {
        await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/admin'), {
          timeout: 6000,
        });
        expect(getPlants).toHaveBeenCalledOnce(); // Public landing catalog only.
        expect(getPredictionHistory).not.toHaveBeenCalled();
      } else {
        expect(screen.getByText('ĐANG TẢI')).toBeVisible();
        expect(screen.queryByText('Đang chuẩn bị trang…')).toBeNull();
        expect(screen.getByRole('heading', { name: 'Xin chào, Nguyễn Văn An.' })).toBeVisible();
        await act(async () => finishData([]));
        await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/home'), {
          timeout: 6000,
        });
        expect(router.replace).not.toHaveBeenCalledWith('/admin');
      }
    },
    10000,
  );

  it('waits for real startup data, then enters home without a button', async () => {
    vi.mocked(restoreAuthSession).mockResolvedValue(session);
    let resolveHistory!: (value: []) => void;
    vi.mocked(getPredictionHistory).mockReturnValue(
      new Promise((resolve) => {
        resolveHistory = resolve;
      }),
    );
    vi.mocked(getPlants).mockResolvedValue([]);
    vi.mocked(getDiseases).mockResolvedValue([]);
    render(<App />);
    expect(await screen.findByRole('status', { name: 'Đang tải Tomari' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Vào ứng dụng/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mở menu' })).toBeNull();
    resolveHistory([]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mở menu' })).toBeVisible());
  });
  it('does not enter home on a failed connection and allows retry', async () => {
    vi.mocked(restoreAuthSession).mockResolvedValue(session);
    vi.mocked(getPlants).mockRejectedValue(new Error('Không thể kết nối.'));
    vi.mocked(getDiseases).mockResolvedValue([]);
    vi.mocked(getPredictionHistory).mockResolvedValue([]);
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể kết nối.');
    expect(screen.queryByRole('button', { name: 'Mở menu' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeEnabled();
    vi.mocked(getPlants).mockResolvedValue([]);
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mở menu' })).toBeVisible());
  });
});
