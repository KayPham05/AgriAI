import { render, screen, userEvent } from '@testing-library/react-native';

import { StartupStatus } from '@/features/auth/screens/StartupStatus';

it('shows the branded startup screen while the first session check is pending', async () => {
  await render(<StartupStatus kind="loading" />);

  expect(screen.getByRole('header', { name: 'Welcome to AgriAI' })).toBeVisible();
  expect(screen.getByRole('progressbar', { name: 'Đang kiểm tra phiên', busy: true })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
});

it('keeps retry visible and prevents another press while the session is being checked', async () => {
  const retry = jest.fn();
  const user = userEvent.setup();
  const view = await render(<StartupStatus kind="timeout" onRetry={retry} />);

  await user.press(screen.getByRole('button', { name: 'Thử lại' }));
  expect(retry).toHaveBeenCalledTimes(1);

  await view.rerender(<StartupStatus kind="loading" onRetry={retry} />);
  const pendingRetry = screen.getByRole('button', { name: 'Thử lại', busy: true });
  expect(pendingRetry).toBeDisabled();
  await user.press(pendingRetry);
  expect(retry).toHaveBeenCalledTimes(1);
});
