import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { NotificationsFeature } from '@/features/notifications/NotificationsFeature';

let mockSession: { status: 'guest' | 'user' | 'loading'; userId?: string };
const mockPush = jest.fn(); const mockClear = jest.fn();
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args), replace: jest.fn(), canGoBack: () => false }, useFocusEffect: (callback: () => void) => { const { useEffect } = jest.requireActual('react'); useEffect(callback, [callback]); } }));
jest.mock('@/features/auth/StartupSession', () => ({ useStartupSession: () => ({ session: mockSession, clearSession: mockClear }) }));
jest.mock('@/lib/storage/sessionToken', () => ({ sessionToken: { readToken: async () => 'private-session', clearToken: jest.fn() } }));
const item = { id: '10000000-0000-4000-8000-000000000001', message: 'Thông báo riêng của tài khoản A', imageId: null, createdAt: '2026-11-29T08:00:00Z', readAt: null, kind: 'Warning' };
const body = { items: [item], pageNumber: 1, pageSize: 10, totalCount: 1, totalPages: 1 };
const reply = (data: unknown, status = 200) => ({ status, json: async () => data }) as never;

describe('notification session and mutation boundaries', () => {
  const originalOrigin = process.env.EXPO_PUBLIC_API_URL;
  beforeEach(() => { jest.clearAllMocks(); mockSession = { status: 'guest' }; process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test'; });
  afterAll(() => { if (originalOrigin === undefined) delete process.env.EXPO_PUBLIC_API_URL; else process.env.EXPO_PUBLIC_API_URL = originalOrigin; });
  it('does not load private data for Guest and passes the whitelisted login return route', async () => {
    await render(<NotificationsFeature />);
    expect(screen.getByText('Đăng nhập để xem thông báo')).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/login', params: { returnTo: '/notifications' } });
  });
  it('retains the loaded inbox and reports a failed update without announcing success', async () => {
    mockSession = { status: 'user', userId: 'A' };
    jest.mocked(fetch).mockImplementation(async (_url, init) => init?.method === 'PUT' ? reply({}, 503) : reply(body));
    await render(<NotificationsFeature />);
    expect(await screen.findByText(item.message)).toBeVisible();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Không thể cập nhật/));
    expect(screen.getByText(item.message)).toBeVisible();
    expect(screen.getByText('Chưa đọc')).toBeVisible();
    expect(screen.queryByText('Đã đánh dấu tất cả thông báo là đã đọc.')).toBeNull();
  });
  it('drops a late private response when the authenticated owner leaves', async () => {
    mockSession = { status: 'user', userId: 'A' };
    let resolve!: (value: never) => void;
    jest.mocked(fetch).mockImplementation(() => new Promise(done => { resolve = done; }));
    const view = await render(<NotificationsFeature />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    mockSession = { status: 'guest' };
    await view.rerender(<NotificationsFeature />);
    await act(async () => resolve(reply(body)));
    expect(screen.queryByText(item.message)).toBeNull();
    expect(screen.getByText('Đăng nhập để xem thông báo')).toBeVisible();
  });
  it('waits for startup restoration without requesting notifications', async () => {
    mockSession = { status: 'loading' };
    await render(<NotificationsFeature />);
    expect(screen.getByText('Đang kiểm tra phiên')).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([true, false])('clears a revoked owner session and handles local clear failure (cleared=%s)', async cleared => {
    mockSession = { status: 'user', userId: 'A' }; mockClear.mockResolvedValue(cleared);
    jest.mocked(fetch).mockResolvedValue(reply({}, 401));
    await render(<NotificationsFeature />);
    await waitFor(() => expect(mockClear).toHaveBeenCalledWith('A', 'expired'));
    if (!cleared) expect(await screen.findByText('Không thể tải thông báo')).toBeVisible();
    expect(screen.queryByText(item.message)).toBeNull();
  });
  it('retries a failed list instead of displaying a fabricated empty inbox', async () => {
    mockSession = { status: 'user', userId: 'A' };
    jest.mocked(fetch).mockResolvedValueOnce(reply({}, 503)).mockResolvedValue(reply(body));
    await render(<NotificationsFeature />);
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText(item.message)).toBeVisible();
  });
  it('pages the inbox, waits for mutation confirmation and reloads page 1 from the server', async () => {
    mockSession = { status: 'user', userId: 'A' };
    let read = false; let dismissed = false; let resolve!: (value: never) => void;
    jest.mocked(fetch).mockImplementation(async (url, init) => {
      if (init?.method === 'PUT') return new Promise(done => { resolve = done; });
      if (init?.method === 'DELETE') { dismissed = true; return reply(null, 204); }
      const page = Number(new URL(String(url)).searchParams.get('pageNumber'));
      return reply({ ...body, pageNumber: page, items: dismissed ? [] : [{ ...item, readAt: read ? '2026-11-29T09:00:00Z' : null }], totalCount: dismissed ? 0 : 11, totalPages: dismissed ? 0 : 2 });
    });
    const user = userEvent.setup();
    await render(<NotificationsFeature />);
    await user.press(await screen.findByRole('button', { name: 'Trang sau' }));
    expect(await screen.findByText('Trang 2/2')).toBeVisible();
    const mark = screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' });
    await user.press(mark); await user.press(mark);
    expect(screen.getByText('Chưa đọc')).toBeVisible();
    expect(jest.mocked(fetch).mock.calls.filter(([, init]) => init?.method === 'PUT')).toHaveLength(1);
    read = true;
    await act(async () => resolve(reply(null, 204)));
    expect(await screen.findByText('Đã đọc')).toBeVisible();
    expect(screen.getByText('Trang 1/2')).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }));
    await act(async () => resolve(reply(null, 204)));
    await user.press(await screen.findByRole('button', { name: 'Xóa tất cả thông báo' }));
    await user.press(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    expect(await screen.findByText('Bạn chưa có thông báo nào.')).toBeVisible();
    expect(screen.queryByText(item.message)).toBeNull();
  });
  it('returns to the first page when the server no longer has the requested page', async () => {
    mockSession = { status: 'user', userId: 'A' }; let cleared = false;
    jest.mocked(fetch).mockImplementation(async url => {
      const page = Number(new URL(String(url)).searchParams.get('pageNumber'));
      if (page === 2) cleared = true;
      return reply({ ...body, pageNumber: page, items: cleared ? [] : [item], totalCount: cleared ? 0 : 11, totalPages: cleared ? 0 : 2 });
    });
    await render(<NotificationsFeature />);
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Trang sau' }));
    expect(await screen.findByText('Bạn chưa có thông báo nào.')).toBeVisible();
    expect(String(jest.mocked(fetch).mock.calls.at(-1)?.[0])).toContain('pageNumber=1');
  });
});
