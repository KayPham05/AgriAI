import { act, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import NotFoundRoute from '@/app/+not-found';

const routes = {
  index: () => <Text>Trang chủ AgriAI</Text>,
  '(tabs)/catalog': () => <Text>Danh mục tra cứu</Text>,
  '+not-found': NotFoundRoute,
};

it.each([
  ['Về trang chủ', 'Trang chủ AgriAI'],
  ['Mở Tra cứu', 'Danh mục tra cứu'],
])('recovers from an unmatched deep link with %s', async (action, destination) => {
  await renderRouter(routes, { initialUrl: '/missing-page' });

  expect(await screen.findByRole('header', { name: 'Lỗi 404. Không tìm thấy trang' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Quay lại' })).toBeNull();
  await userEvent.setup().press(screen.getByRole('button', { name: action }));

  expect(await screen.findByText(destination)).toBeVisible();
});

it('returns to the previous screen when the unmatched route was opened in the app', async () => {
  await renderRouter(routes, { initialUrl: '/catalog' });
  await act(() => router.push('/missing-page'));

  const back = await screen.findByRole('button', { name: 'Quay lại' });
  await userEvent.setup().press(back);

  expect(await screen.findByText('Danh mục tra cứu')).toBeVisible();
});
