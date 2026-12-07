import { fireEvent, render, screen, userEvent, within } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { router } from 'expo-router';

import CatalogRoute from '@/app/(tabs)/catalog';
import { CatalogList } from '@/features/catalog/CatalogList';
import { CatalogDetail } from '@/features/catalog/CatalogDetail';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('@/features/auth/StartupSession', () => ({ useStartupSession: () => ({ session: { status: 'user' } }) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false },
  useFocusEffect: (callback: () => void) => jest.requireActual('react').useEffect(callback, [callback]),
}));

beforeEach(() => jest.clearAllMocks());

it('shows available category counts and leaves empty reference categories usable', async () => {
  await render(<CatalogRoute />);
  expect(screen.getByText('14 loại cây quen thuộc')).toBeVisible();
  const medicine = screen.getByRole('button', { name: /^Thuốc tham khảo\./ });
  const documents = screen.getByRole('button', { name: /^Tài liệu\./ });
  expect(within(medicine).getByText('Sắp có')).toBeVisible();
  expect(within(medicine).getByText('Đang bổ sung dữ liệu hoạt chất')).toBeVisible();
  expect(within(documents).getByText('Hướng dẫn và kiến thức')).toBeVisible();
  await userEvent.setup().press(medicine);
  expect(router.push).toHaveBeenCalledWith('/catalog/medicines');
  expect(fetch).not.toHaveBeenCalled();
});

it('updates the visible plant count with search and clear instead of showing a stale total', async () => {
  await render(<CatalogList category="plants" />);
  expect(screen.getByText('14 cây trồng')).toBeVisible();
  expect(screen.getByText('Trang 1 / 3')).toBeVisible();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Tiếp' }));
  expect(screen.getByText('Trang 2 / 3')).toBeVisible();
  expect(screen.queryByText('Cà chua')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Tìm cây trồng'), 'lycopersicum');
  expect(await screen.findByText('1 cây trồng')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Tiếp' })).toBeNull();
  expect(screen.getByText('Cà chua')).toBeVisible();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
  expect(screen.getByText('14 cây trồng')).toBeVisible();
  expect(screen.getByText('Trang 1 / 3')).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
});

it('keeps the dedicated detail heading, true plant identity and related destination together', async () => {
  await render(<CatalogDetail category="plants" id="tomato" />);
  expect(screen.getByRole('header', { name: 'Chi tiết cây' })).toBeVisible();
  expect(screen.getByRole('header', { name: 'Cà chua' })).toBeVisible();
  expect(screen.getByText('Solanum lycopersicum')).toBeVisible();
  expect(screen.getByRole('header', { name: 'Thông tin cây trồng' })).toBeVisible();
  const user = userEvent.setup();
  await user.press(screen.getByRole('button', { name: 'Tiếp' }));
  await user.press(screen.getByRole('button', { name: 'Tiếp' }));
  await user.press(screen.getByRole('button', { name: 'Đốm vi khuẩn' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/catalog/diseases/[id]', params: { id: 'tomato-bacterial-spot' } });
  expect(fetch).not.toHaveBeenCalled();
});
