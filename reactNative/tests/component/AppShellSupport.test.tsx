import { render, screen, userEvent } from '@testing-library/react-native';
import { HelpScreen } from '@/features/support/HelpScreen';
import { NotificationsScreen } from '@/features/notifications/NotificationsScreen';
import { SupportScreen } from '@/features/support/SupportScreen';

const mockBack = jest.fn(); const mockReplace = jest.fn(); let mockCanBack = false;
jest.mock('expo-router', () => ({ router: { canGoBack: () => mockCanBack, back: () => mockBack(), replace: (...args: unknown[]) => mockReplace(...args) } }));

const item = { id: 'id', message: 'Nội dung thật từ máy chủ', imageId: null, createdAt: '2026-11-29T08:00:00Z', readAt: null, kind: 'AccountRestored' };

describe('AppShell support destinations', () => {
  beforeEach(() => { jest.clearAllMocks(); mockCanBack = false; });
  it.each([false, true])('returns to Account only when there is no navigation history (hasHistory=%s)', async hasHistory => {
    mockCanBack = hasHistory;
    await render(<SupportScreen title="Trợ giúp"><></></SupportScreen>);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Quay lại' }));
    if (hasHistory) expect(mockBack).toHaveBeenCalledTimes(1);
    else expect(mockReplace).toHaveBeenCalledWith('/(tabs)/account');
  });
  it('expands and closes a help topic and the existing terms', async () => {
    const user = userEvent.setup();
    await render(<HelpScreen />);
    const topic = screen.getByRole('button', { name: 'Chẩn đoán một ảnh lá cây' });
    await user.press(topic);
    expect(screen.getByText(/Mở Chẩn đoán, chụp hoặc chọn/)).toBeVisible();
    await user.press(topic);
    expect(screen.queryByText(/Mở Chẩn đoán, chụp hoặc chọn/)).toBeNull();
    const terms = screen.getByRole('button', { name: 'Điều khoản sử dụng AgriAI' });
    await user.press(terms); await user.press(terms);
    expect(screen.queryByText('Quyền sở hữu trí tuệ')).toBeNull();
  });
  it('shows existing registration terms from Help without a registration checkbox', async () => {
    await render(<HelpScreen />);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Điều khoản sử dụng AgriAI' }));
    expect(screen.getByText('Quyền sở hữu trí tuệ')).toBeVisible();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
  it('keeps a server error distinct from an empty inbox and exposes retry', async () => {
    const retry = jest.fn();
    await render(<NotificationsScreen state={{ kind: 'error', error: 'service' }} onRetry={retry} onPage={jest.fn()} onUpdateAll={jest.fn()} />);
    expect(screen.queryByText('Bạn chưa có thông báo nào.')).toBeNull();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
  it('shows unread server content, navigates pages and requires confirmation before dismissing', async () => {
    const update = jest.fn(); const next = jest.fn(); const user = userEvent.setup();
    await render(<NotificationsScreen state={{ kind: 'loaded', items: [item], pageNumber: 1, totalPages: 2 }} onRetry={jest.fn()} onPage={next} onUpdateAll={update} />);
    expect(screen.getByText(item.message)).toBeVisible();
    expect(screen.getByText('Chưa đọc')).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Trang sau' }));
    expect(next).toHaveBeenCalledWith(2);
    await user.press(screen.getByRole('button', { name: 'Xóa tất cả thông báo' }));
    expect(update).not.toHaveBeenCalled();
    await user.press(screen.getByRole('button', { name: 'Hủy' }));
    expect(update).not.toHaveBeenCalled();
    await user.press(screen.getByRole('button', { name: 'Xóa tất cả thông báo' }));
    await user.press(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    expect(update).toHaveBeenCalledWith(true);
  });
});
