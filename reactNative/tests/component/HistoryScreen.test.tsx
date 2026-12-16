import { useState } from 'react';
import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { getItemAsync } from 'expo-secure-store';

import HistoryRoute from '@/app/(tabs)/history';
import { StartupSessionProvider } from '@/features/auth/StartupSession';
import { HistoryScreen } from '@/features/history/screens/HistoryScreen';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));

describe('S15 History (AGRI-172)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('S15-T1: Guest enters History tab without calling private history API', async () => {
    jest.mocked(getItemAsync).mockResolvedValue(null);
    const request = jest.mocked(fetch);

    await render(
      <StartupSessionProvider>
        <HistoryRoute />
      </StartupSessionProvider>,
    );

    expect(await screen.findByRole('header', { name: 'Xem lịch sử của bạn' })).toBeVisible();
    expect(request).not.toHaveBeenCalled();
  });

  it('S15-T2: changing filter on page 2 requests page 1 and replaces stale items', async () => {
    const origUrl = process.env.EXPO_PUBLIC_API_URL;
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    jest.mocked(getItemAsync).mockResolvedValue('jwt-token');
    const request = jest.mocked(fetch);

    request
      .mockResolvedValueOnce({ status: 200, json: async () => ({ id: 'u-1', fullName: 'Minh Kha', role: 'User' }) } as never)
      .mockResolvedValueOnce({ status: 200, json: async () => ([{ id: 'prof-1', name: 'Ruộng lúa', predictionCount: 1 }]) } as never)
      .mockResolvedValueOnce({
        status: 200,
        json: async () => ({
          items: [{ id: 'p-1', plantVietnameseName: 'Lúa', diseaseVietnameseName: 'Đốm nâu', confidence: 0.8, createdAt: '2026-11-28T00:00:00Z', images: [] }],
          totalCount: 20,
        }),
      } as never)
      .mockResolvedValueOnce({
        status: 200,
        json: async () => ({
          items: [{ id: 'p-2', plantVietnameseName: 'Xoài', diseaseVietnameseName: 'Thán thư', confidence: 0.9, createdAt: '2026-11-27T00:00:00Z', images: [] }],
          totalCount: 20,
        }),
      } as never)
      .mockResolvedValueOnce({
        status: 200,
        json: async () => ({
          items: [{ id: 'p-3', plantVietnameseName: 'Lúa', diseaseVietnameseName: 'Bạc lá', confidence: 0.85, createdAt: '2026-11-26T00:00:00Z', images: [] }],
          totalCount: 1,
        }),
      } as never);

    try {
      const user = userEvent.setup();
      await render(
        <StartupSessionProvider>
          <HistoryRoute />
        </StartupSessionProvider>,
      );

      expect(await screen.findByText('Đốm nâu · Lúa')).toBeVisible();
      await user.press(screen.getByRole('button', { name: 'Tải thêm' }));
      expect(await screen.findByText('Thán thư · Xoài')).toBeVisible();

      await user.press(screen.getByRole('button', { name: 'Bộ lọc' }));
      await user.press(screen.getByRole('checkbox', { name: 'Ruộng lúa' }));
      await user.press(screen.getByRole('button', { name: 'Áp dụng' }));

      expect(await screen.findByText('Bạc lá · Lúa')).toBeVisible();
      expect(screen.queryByText('Thán thư · Xoài')).toBeNull();
      expect(request).toHaveBeenLastCalledWith(
        'https://api.example.test/api/predictions?pageNumber=1&pageSize=10&agriculturalProfileId=prof-1',
        expect.anything(),
      );
    } finally {
      if (origUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
      else process.env.EXPO_PUBLIC_API_URL = origUrl;
    }
  });

  it('fetches both selected profiles and keeps draft changes isolated until Apply', async () => {
    const original = process.env.EXPO_PUBLIC_API_URL;
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    jest.mocked(getItemAsync).mockResolvedValue('jwt-token');
    const profiles = [{id: 'a', name: 'Luống A'}, {id: 'b', name: 'Luống B'}];
    const request = jest.mocked(fetch).mockImplementation(async url => {
      const path = String(url);
      let body: unknown = {id: 'u-1', fullName: 'Tomari', role: 'User'};
      if (path.includes('/agricultural-profiles')) body = profiles;
      if (path.includes('/api/predictions')) {
        const params = new URL(path).searchParams;
        const id = params.get('agriculturalProfileId');
        const secondPage = params.get('pageNumber') === '2';
        const count = id === 'a' && !secondPage ? 10 : 1;
        body = { totalCount: id === 'a' ? 11 : 1, items: Array.from({ length: count }, (_, index) => ({
          id: [id, params.get('pageNumber'), index].join('-'), agriculturalProfileId: id,
          diseaseVietnameseName: secondPage ? 'Kết quả cũ' : 'Kết quả ' + (id ?? 'đơn') + (index ? ' ' + index : ''),
          createdAt: secondPage ? '2026-12-01' : '2026-12-09', images: [],
        })) };
      }
      return {status: 200, json: async () => body} as never;
    });
    try {
      await render(<StartupSessionProvider><HistoryRoute /></StartupSessionProvider>);
      await screen.findByText('Kết quả đơn');
      await fireEvent.press(screen.getByRole('button', {name: 'Bộ lọc'}));
      for (const profile of profiles) await fireEvent.press(screen.getByRole('checkbox', {name: profile.name}));
      expect(request.mock.calls.filter(([url]) => String(url).includes('agriculturalProfileId='))).toHaveLength(0);
      await fireEvent.press(screen.getByRole('button', {name: 'Áp dụng'}));
      expect(await screen.findByText('Kết quả a')).toBeVisible();
      expect(await screen.findByText('Kết quả b')).toBeVisible();
      expect(screen.queryByText('Kết quả đơn')).toBeNull();
      expect(screen.getByText(/12 lần đã lưu/)).toBeVisible();
      await fireEvent.press(screen.getByRole('button', {name: 'Tải thêm'}));
      expect(await screen.findByText('Kết quả cũ')).toBeVisible();
      expect(screen.queryByRole('button', {name: 'Tải thêm'})).toBeNull();
      const secondPages = request.mock.calls.filter(([url]) => String(url).includes('pageNumber=2'));
      expect(secondPages).toHaveLength(1);
      expect(String(secondPages[0][0])).toContain('agriculturalProfileId=a');
    } finally {
      if (original === undefined) delete process.env.EXPO_PUBLIC_API_URL;
      else process.env.EXPO_PUBLIC_API_URL = original;
    }
  });

  it('S15-T3: expired image row preserves metadata and opens S16 detail', async () => {
    const onSelectPrediction = jest.fn();
    await render(
      <HistoryScreen
        isAuthenticated
        items={[
          {
            id: 'pred-exp',
            plantName: 'Lúa',
            diseaseName: 'Đốm nâu',
            confidence: 0.75,
            createdAt: '2026-11-20T00:00:00Z',
            isImageExpired: true,
          },
        ]}
        onSelectPrediction={onSelectPrediction}
      />,
    );

    const row = screen.getByRole('button', { name: /Đốm nâu · Lúa/ });
    expect(row).toBeVisible();
    expect(screen.getByText(/Ảnh gốc đã hết hạn/)).toBeVisible();
    await userEvent.setup().press(row);
    expect(onSelectPrediction).toHaveBeenCalledWith('pred-exp');
  });

  it('renders the real prediction image thumbnail when imageUri is available and not expired', async () => {
    await render(
      <HistoryScreen
        isAuthenticated
        items={[
          {
            id: 'pred-live',
            plantName: 'Cà chua',
            diseaseName: 'Mốc sương',
            confidence: 0.95,
            createdAt: '2026-12-09T00:00:00Z',
            isImageExpired: false,
            imageUri: 'data:image/jpeg;base64,ZmFrZQ==',
          },
        ]}
      />,
    );

    expect(screen.getByTestId('history-thumb-pred-live')).toHaveProp('source', { uri: 'data:image/jpeg;base64,ZmFrZQ==' });
  });

  it('groups history items into profile-assigned and standalone sections with profile labels', async () => {
    await render(
      <HistoryScreen
        isAuthenticated
        filterOptions={[{ value: 'prof-1', label: 'Vườn cà chua Đà Lạt' }]}
        items={[
          {
            id: 'pred-profile',
            plantName: 'Cà chua',
            diseaseName: 'Mốc sương',
            confidence: 0.95,
            createdAt: '2026-12-09T00:00:00Z',
            isImageExpired: false,
            agriculturalProfileId: 'prof-1',
          },
          {
            id: 'pred-single',
            plantName: 'Lúa',
            diseaseName: 'Đốm nâu',
            confidence: 0.88,
            createdAt: '2026-12-08T00:00:00Z',
            isImageExpired: false,
            agriculturalProfileId: null,
          },
        ]}
      />,
    );

    expect(screen.getByRole('header', { name: 'Đã gắn hồ sơ' })).toBeVisible();
    expect(screen.getByRole('header', { name: 'Chẩn đoán đơn' })).toBeVisible();
    expect(screen.getByText(/Vườn cà chua Đà Lạt/)).toBeVisible();
    expect(screen.getByText('Mốc sương · Cà chua')).toBeVisible();
    expect(screen.getByText('Đốm nâu · Lúa')).toBeVisible();
  });
});

describe('History filter undo', () => {
  function Panel() {
    const [selected, apply] = useState(['a', 'b', 'c']);
    return <HistoryScreen isAuthenticated filterOptions={['a', 'b', 'c'].map(value => ({ value, label: 'Luống ' + value }))}
      selectedFilterValues={selected} onApplyFilter={apply} />;
  }

  it('restores only the last removal, including clear all', async () => {
    await render(<Panel />);
    await fireEvent.press(screen.getByRole('button', {name: 'Bỏ Luống b'}));
    expect(screen.queryByRole('button', {name: 'Bỏ Luống b'})).toBeNull();
    await fireEvent.press(screen.getByRole('button', {name: 'Xóa tất cả'}));
    await fireEvent.press(screen.getByRole('button', {name: 'Hoàn tác'}));
    expect(screen.getByText('Bộ lọc (2)')).toBeVisible();
    expect(screen.queryByRole('button', {name: 'Bỏ Luống b'})).toBeNull();
  });

  it('expires the undo action after six seconds', async () => {
    jest.useFakeTimers();
    try {
      await render(<Panel />);
      await fireEvent.press(screen.getByRole('button', {name: 'Bỏ Luống a'}));
      await act(() => { jest.advanceTimersByTime(5999); });
      expect(screen.getByRole('button', {name: 'Hoàn tác'})).toBeVisible();
      await act(() => { jest.advanceTimersByTime(1); });
      expect(screen.queryByRole('button', {name: 'Hoàn tác'})).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
