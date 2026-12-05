import { render, screen, userEvent } from '@testing-library/react-native';

import { StartupScreen } from '@/features/auth/screens/StartupScreen';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/features/auth/StartupSession', () => ({ useStartupSession: () => ({ session: { status: 'guest' }, canRetry: false, retry: jest.fn() }) }));

it('keeps login reachable from the map screen without a registration shortcut', async () => {
  await render(<StartupScreen />);
  expect(screen.queryByRole('button', { name: 'Tạo tài khoản' })).toBeNull();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Đăng nhập' }));
  expect(mockPush).toHaveBeenCalledWith('/login');
});

it('opens the existing Guest image-selection route from the AI trial action', async () => {
  mockPush.mockClear();
  await render(<StartupScreen />);
  await userEvent.setup().press(screen.getByRole('button', { name: 'Dùng thử quét AI' }));
  expect(mockPush).toHaveBeenCalledTimes(1);
  expect(mockPush).toHaveBeenCalledWith('/(tabs)/diagnosis');
});
