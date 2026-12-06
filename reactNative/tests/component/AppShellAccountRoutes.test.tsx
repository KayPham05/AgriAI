import { render, screen, userEvent } from '@testing-library/react-native';
import { AccountFeature } from '@/features/account/AccountFeature';
import { loadAccount } from '@/features/account/accountApi';

const mockPush = jest.fn();
const mockRouter = { push: mockPush, replace: jest.fn() };
const mockClearSession = jest.fn(); const mockSignOut = jest.fn();
let mockSession: { status: 'guest' | 'user'; userId?: string } = { status: 'guest' };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useFocusEffect: (callback: () => void) => { const { useEffect } = jest.requireActual('react'); useEffect(callback, [callback]); } }));
jest.mock('@/features/auth/StartupSession', () => ({ useStartupSession: () => ({ session: mockSession, guestNotice: null, clearSession: mockClearSession, signOut: mockSignOut }) }));
jest.mock('@/features/account/accountApi', () => ({ loadAccount: jest.fn() }));
jest.mock('@/lib/storage/sessionToken', () => ({ sessionToken: {} }));

describe('AppShell account destination wiring', () => {
  beforeEach(() => { jest.clearAllMocks(); mockSession = { status: 'guest' }; });
  it.each([['Cài đặt', '/device-settings'], ['Trợ giúp', '/help']])('opens public %s for Guest', async (label, path) => {
    await render(<AccountFeature embedded />);
    await userEvent.setup().press(screen.getByRole('button', { name: label }));
    expect(mockPush).toHaveBeenCalledWith(path);
    expect(loadAccount).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Thông báo' })).toBeNull();
  });
  it.each([['Cài đặt', '/device-settings'], ['Trợ giúp', '/help'], ['Thông báo', '/notifications']])('opens member %s without a disabled placeholder', async (label, path) => {
    mockSession = { status: 'user', userId: 'member' };
    jest.mocked(loadAccount).mockResolvedValue({ kind: 'loaded', profile: { id: 'member', fullName: 'Người dùng', email: 'member@example.test', avatarUri: null, avatarUnavailable: false } });
    await render(<AccountFeature embedded />);
    const button = await screen.findByRole('button', { name: label });
    expect(button).toBeEnabled();
    await userEvent.setup().press(button);
    expect(mockPush).toHaveBeenCalledWith(path);
  });
});
