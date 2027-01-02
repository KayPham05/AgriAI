import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';

import { InitialPasswordGate } from '@/features/auth/screens/InitialPasswordGate';
import { useStartupSession } from '@/features/auth/StartupSession';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('@/features/auth/StartupSession', () => ({ useStartupSession: jest.fn() }));
jest.mock('@/lib/storage/sessionToken', () => ({
  sessionToken: { readToken: async () => 'test-session', clearToken: jest.fn() },
}));

const account = { status: 'user', userId: 'account', fullName: 'Nguyễn An', requiresPasswordSetup: true } as const;
const completePasswordSetup = jest.fn();
const clearSession = jest.fn();
const signOut = jest.fn();
const mockFetch = jest.mocked(fetch);
const originalOrigin = process.env.EXPO_PUBLIC_API_URL;

beforeEach(() => {
  jest.resetAllMocks();
  process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
  jest.mocked(useStartupSession).mockReturnValue({
    session: account, isStartupWelcomePending: false, completePasswordSetup, clearSession, signOut,
    canRetry: false, retry: jest.fn(), startAuthenticatedSession: jest.fn(),
    registerBeforeSessionEnd: jest.fn(() => jest.fn()), isEndingSession: false,
    signOutError: false, farewell: null, dismissFarewell: jest.fn(), guestNotice: null,
  });
});

afterAll(() => {
  if (originalOrigin === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = originalOrigin;
});

async function submitPassword(status: number, body?: unknown) {
  mockFetch.mockResolvedValueOnce({ status, json: async () => body } as Awaited<ReturnType<typeof fetch>>);
  await render(<InitialPasswordGate />);
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu mới'), 'test-password');
  await fireEvent.changeText(screen.getByLabelText('Xác nhận mật khẩu'), 'test-password');
  await fireEvent.press(screen.getByRole('button', { name: 'Lưu mật khẩu' }));
}

test('only unlocks after the server saves the initial password', async () => {
  await submitPassword(204);
  await waitFor(() => expect(completePasswordSetup).toHaveBeenCalledWith(account));
  expect(mockFetch).toHaveBeenCalledWith('https://api.example.test/api/users/set-initial-password',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({
      newPassword: 'test-password', confirmPassword: 'test-password',
    }) }));
});

test.each([
  [400, { message: 'Mật khẩu không hợp lệ.' }, 'Mật khẩu không hợp lệ.'],
  [400, { message: 42 }, 'Chưa thể lưu mật khẩu. Vui lòng thử lại.'],
  [503, undefined, 'Chưa thể lưu mật khẩu. Vui lòng thử lại.'],
  [429, undefined, 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng đợi rồi thử lại.'],
] as const)('keeps the dialog open with feedback after HTTP %i', async (status, body, message) => {
  await submitPassword(status, body);
  expect(await screen.findByText(message)).toBeTruthy();
  expect(completePasswordSetup).not.toHaveBeenCalled();
});

test.each([
  ['      ', '      ', 'Mật khẩu phải có ít nhất 6 ký tự.'],
  ['short', 'short', 'Mật khẩu phải có ít nhất 6 ký tự.'],
  ['long-enough', 'different', 'Mật khẩu xác nhận không khớp.'],
])('blocks invalid input before sending a password (case %#)', async (password, confirmation, message) => {
  await render(<InitialPasswordGate />);
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu mới'), password);
  await fireEvent.changeText(screen.getByLabelText('Xác nhận mật khẩu'), confirmation);
  await fireEvent.press(screen.getByRole('button', { name: 'Lưu mật khẩu' }));
  expect(screen.getByText(message)).toBeTruthy();
  expect(mockFetch).not.toHaveBeenCalled();
  expect(completePasswordSetup).not.toHaveBeenCalled();
});

test('keeps the gate locked when an expired session cannot be cleared', async () => {
  clearSession.mockResolvedValue(false);
  await submitPassword(401);
  expect(await screen.findByText('Phiên đăng nhập đã hết hạn. Vui lòng thử lại.')).toBeTruthy();
  expect(completePasswordSetup).not.toHaveBeenCalled();
});

test('allows another sign-out attempt after a failed sign-out', async () => {
  signOut.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await render(<InitialPasswordGate />);
  const button = screen.getByRole('button', { name: 'Đăng xuất' });
  await fireEvent.press(button);
  expect(await screen.findByText('Chưa thể đăng xuất. Vui lòng thử lại.')).toBeTruthy();
  await fireEvent.press(button);
  expect(signOut).toHaveBeenCalledTimes(2);
  expect(screen.queryByText('Chưa thể đăng xuất. Vui lòng thử lại.')).toBeNull();
  expect(mockFetch).not.toHaveBeenCalled();
});

test('clears an expired session without marking password setup complete', async () => {
  clearSession.mockResolvedValue(true);
  await submitPassword(401);
  await waitFor(() => expect(clearSession).toHaveBeenCalledWith(account.userId, 'expired'));
  expect(completePasswordSetup).not.toHaveBeenCalled();
});

test('signs out of the selected account without saving a password', async () => {
  signOut.mockResolvedValue(true);
  await render(<InitialPasswordGate />);
  await fireEvent.press(screen.getByRole('button', { name: 'Đăng xuất' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Đăng xuất' })).toBeEnabled());
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(mockFetch).not.toHaveBeenCalled();
  expect(completePasswordSetup).not.toHaveBeenCalled();
});
