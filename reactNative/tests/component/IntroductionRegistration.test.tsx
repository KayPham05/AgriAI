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

it('opens the dedicated AI trial from Welcome', async () => {
  mockPush.mockClear();
  await render(<StartupScreen />);
  await userEvent.setup().press(screen.getByRole('button', { name: 'Dùng thử quét AI' }));
  expect(mockPush).toHaveBeenCalledTimes(1);
  expect(mockPush).toHaveBeenCalledWith('/diagnosis/trial');
});

it('opens login with Catalog as the destination from Welcome', async () => {
  await render(<StartupScreen />);
  await userEvent.setup().press(screen.getByRole('button', { name: 'Tra cứu' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/login', params: { returnTo: '/(tabs)/catalog' } });
});

it('opens the existing device settings from Welcome', async () => {
  mockPush.mockClear();
  await render(<StartupScreen />);
  await userEvent.setup().press(screen.getByRole('button', { name: 'Cài đặt' }));
  expect(mockPush).toHaveBeenCalledWith('/device-settings');
});
