import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Share } from 'react-native';
import { router as mockRouter } from 'expo-router';

import AgriculturalProfilesRoute from '@/app/profiles/index';
import { CatalogFilters } from '@/features/catalog/CatalogFilters';
import { ComponentGalleryScreen } from '@/features/gallery/screens/ComponentGalleryScreen';
import { HelpScreen } from '@/features/support/HelpScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('@/lib/storage/sessionToken', () => ({
  sessionToken: { readToken: jest.fn(async () => 'jwt') },
}));

const mockSessionState = {
  session: { status: 'user', userId: 'u-1', fullName: 'An' } as
    | { status: 'user'; userId: string; fullName: string }
    | { status: 'guest' },
};
jest.mock('@/features/auth/StartupSession', () => ({
  useStartupSession: () => mockSessionState,
}));
jest.mock('@/features/realtime/RealtimeEventsProvider', () => ({
  useRealtimeVersion: () => 0,
}));

const mockFetchProfiles = jest.fn();
jest.mock('@/features/profiles/fetchAgriculturalProfiles', () => ({
  fetchAgriculturalProfiles: (...args: unknown[]) => mockFetchProfiles(...args),
}));

describe('HelpScreen, ComponentGalleryScreen, CatalogFilters, and AgriculturalProfilesRoute', () => {
  const originalApiUrl = process.env.EXPO_PUBLIC_API_URL;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSessionState.session = { status: 'user', userId: 'u-1', fullName: 'An' };
  });

  afterEach(() => {
    if (originalApiUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('HelpScreen toggles topics, terms disclosure, and Share feedback success/failure', async () => {
    const user = userEvent.setup();
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValueOnce({ action: 'sharedAction' } as never)
      .mockRejectedValueOnce(new Error('cancelled'));

    const view = await render(<HelpScreen />);
    await user.press(screen.getByTestId('help-topic-0'));
    expect(screen.getByText(/Mở Chẩn đoán/)).toBeVisible();
    await user.press(screen.getByTestId('help-topic-0'));

    await user.press(screen.getByTestId('help-terms-toggle'));
    await user.press(screen.getByRole('button', { name: 'Soạn phản hồi' }));
    expect(shareSpy).toHaveBeenCalledTimes(1);

    await user.press(screen.getByRole('button', { name: 'Soạn phản hồi' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeVisible());

    shareSpy.mockRestore();
    await view.unmount();
  });

  it('ComponentGalleryScreen exercises all interactive design-system controls', async () => {
    const user = userEvent.setup();
    const view = await render(<ComponentGalleryScreen />);
    expect(screen.getByText('Component Gallery')).toBeVisible();

    await user.press(screen.getByRole('button', { name: 'Primary' }));
    await user.press(screen.getByRole('button', { name: 'Secondary' }));
    await user.press(screen.getByRole('button', { name: 'Ghost' }));
    await user.press(screen.getByRole('button', { name: 'Destructive' }));
    await user.press(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));

    // Open FilterSheet -> apply -> reopen -> cancel
    await user.press(screen.getByRole('button', { name: 'Mở FilterSheet' }));
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(screen.queryByRole('button', { name: 'Áp dụng' })).toBeNull();
    await user.press(screen.getByRole('button', { name: 'Mở FilterSheet' }));
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeVisible();
    await user.press(screen.getAllByRole('button', { name: 'Hủy' })[0]!);
    expect(screen.queryByRole('button', { name: 'Áp dụng' })).toBeNull();

    // Open ConfirmDialog -> confirm -> reopen -> cancel
    await user.press(screen.getByRole('button', { name: 'Mở ConfirmDialog' }));
    expect(screen.getByRole('button', { name: 'Xóa kết quả' })).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Xóa kết quả' }));
    expect(screen.queryByRole('button', { name: 'Xóa kết quả' })).toBeNull();
    await user.press(screen.getByRole('button', { name: 'Mở ConfirmDialog' }));
    expect(screen.getByRole('button', { name: 'Xóa kết quả' })).toBeVisible();
    await user.press(screen.getAllByRole('button', { name: 'Hủy' })[0]!);
    expect(screen.queryByRole('button', { name: 'Xóa kết quả' })).toBeNull();

    await view.unmount();
  });

  it('CatalogFilters loads live filter options, opens FilterSheet, applies selection, and clears', async () => {
    const user = userEvent.setup();
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    globalThis.fetch = jest.fn(async (url: string | URL | Request) => {
      const s = String(url);
      if (s.includes('/api/plants')) {
        return { status: 200, json: async () => [{ id: 'p-1', name: 'Tomato', vietnameseName: 'Cà chua' }] } as Response;
      }
      return {
        status: 200,
        json: async () => [{ id: 'd-1', name: 'Early Blight', vietnameseName: 'Đốm vòng', conditionType: 'Disease' }],
      } as Response;
    }) as typeof fetch;

    const onChange = jest.fn();
    const onClear = jest.fn();
    const view = await render(
      <CatalogFilters
        category="medicines"
        selection={{ plant: 'p-1', disease: '', group: '', condition: '' }}
        onChange={onChange}
        onClear={onClear}
      />,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Cây trồng: Cà chua' })).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Cây trồng: Cà chua' }));
    await user.press(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(onChange).toHaveBeenCalledWith('plant', 'p-1');

    await user.press(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(onClear).toHaveBeenCalledTimes(1);

    // Live plants category has no filters -> returns null
    await view.rerender(
      <CatalogFilters
        category="plants"
        selection={{ plant: '', disease: '', group: '', condition: '' }}
        onChange={onChange}
        onClear={onClear}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    await view.unmount();
  });

  it('AgriculturalProfilesRoute returns null for guests, loads profiles for users, handles error+refresh and navigation', async () => {
    const user = userEvent.setup();
    mockSessionState.session = { status: 'guest' };
    const guestView = await render(<AgriculturalProfilesRoute />);
    expect(screen.queryByText('Hồ sơ nông nghiệp')).toBeNull();
    await guestView.unmount();

    mockSessionState.session = { status: 'user', userId: 'u-1', fullName: 'An' };
    mockFetchProfiles
      .mockResolvedValueOnce({ kind: 'error', reason: 'network' })
      .mockResolvedValueOnce({
        kind: 'loaded',
        profiles: [{ id: 'p-1', name: 'Vườn Bắc', description: 'Lô 1', predictionCount: 3, createdAt: '', updatedAt: '' }],
      });

    const view = await render(<AgriculturalProfilesRoute />);
    await waitFor(() => expect(screen.getByText('Không thể tải danh sách hồ sơ.')).toBeVisible());

    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.getByText('Vườn Bắc')).toBeVisible());

    await user.press(screen.getByRole('button', { name: /Vườn Bắc/ }));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/profiles/[id]', params: { id: 'p-1' } });
    await view.unmount();
  });
});
