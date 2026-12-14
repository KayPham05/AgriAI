import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo, LayoutAnimation } from 'react-native';

import type { HistoryListItem } from '@/features/history/fetchHistoryList';
import { HistoryScreen } from '@/features/history/screens/HistoryScreen';
import { HomeScreen } from '@/features/home/screens/HomeScreen';
import { AgriculturalProfileDetailScreen } from '@/features/profiles/screens/AgriculturalProfileDetailScreen';
import { ProfileEditorScreen } from '@/features/profiles/screens/ProfileEditorScreen';

const mockFetchAuthImage = jest.fn();
jest.mock('@/features/history/predictionDetailApi', () => ({
  fetchAuthorizedPredictionImage: (...args: unknown[]) => mockFetchAuthImage(...args),
}));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('@/lib/storage/sessionToken', () => ({
  sessionToken: { readToken: jest.fn(async () => 'jwt') },
}));

const mockDeletion = {
  current: null as null | {
    entries: { id: string; phase: 'pending' | 'deleted'; expires: number }[];
    failure: string | null;
    dismissFailure: jest.Mock;
    undo: jest.Mock;
  },
};
jest.mock('@/features/history/PredictionDeletion', () => ({
  usePredictionDeletion: () => mockDeletion.current,
}));

describe('HomeScreen, HistoryScreen, AgriculturalProfileDetailScreen, and ProfileEditorScreen branch coverage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDeletion.current = null;
    mockFetchAuthImage.mockResolvedValue('data:image/jpeg;base64,thumb');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('HomeScreen covers guest without handlers, weather loading/error/loaded, TypedReminder reduceMotion, history states, and unread badges', async () => {
    const user = userEvent.setup();
    let reduceCb: ((reduced: boolean) => void) | undefined;
    const accSpy = jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_ev, cb) => {
      reduceCb = cb as (reduced: boolean) => void;
      return { remove: jest.fn() } as ReturnType<typeof AccessibilityInfo.addEventListener>;
    });
    const isReduceSpy = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);

    const onDiagnose = jest.fn();
    const onRefreshWeather = jest.fn();
    const onRetryHistory = jest.fn();
    const onSelectPrediction = jest.fn();
    const onNotifications = jest.fn();
    const onProfiles = jest.fn();
    const onHistory = jest.fn();
    const onCatalog = jest.fn();

    // Guest with minimal props (disabled login/catalog/notifications)
    const view = await render(
      <HomeScreen isAuthenticated={false} onDiagnose={onDiagnose} weather={{ status: 'loading' }} />,
    );
    expect(screen.getByText('Đang cập nhật…')).toBeVisible();
    await user.press(screen.getByTestId('home-profiles-tile'));
    expect(onDiagnose).toHaveBeenCalledTimes(1);

    // Authenticated with weather error, history loading -> error -> empty -> loaded (with imageUri, no plantName, empty/invalid dates)
    await view.rerender(
      <HomeScreen
        isAuthenticated
        fullName="  An  "
        unreadNotificationCount={12}
        weather={{ status: 'error' }}
        history={{ status: 'loading' }}
        onDiagnose={onDiagnose}
        onRefreshWeather={onRefreshWeather}
        onRetryHistory={onRetryHistory}
        onNotifications={onNotifications}
        onProfiles={onProfiles}
        onHistory={onHistory}
        onCatalog={onCatalog}
      />,
    );
    expect(screen.getByText('9+')).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Làm mới thời tiết' }));
    expect(onRefreshWeather).toHaveBeenCalledTimes(1);

    await view.rerender(
      <HomeScreen
        isAuthenticated
        fullName="An"
        unreadNotificationCount={3}
        weather={{
          status: 'loaded',
          data: {
            temperatureC: 30,
            humidityPercent: 80,
            precipitationMm: 0,
            weatherLabel: 'Nắng nhẹ',
            wateringBadge: 'Đủ ẩm',
            wateringTone: 'success',
            wateringReminder: 'Tưới sáng sớm.',
          },
        }}
        history={{ status: 'error' }}
        onDiagnose={onDiagnose}
        onRetryHistory={onRetryHistory}
        onNotifications={onNotifications}
      />,
    );
    expect(screen.getByText('3')).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetryHistory).toHaveBeenCalledTimes(1);

    // Toggle reduceMotion on TypedReminder
    await act(async () => {
      reduceCb?.(true);
    });

    await view.rerender(
      <HomeScreen
        isAuthenticated
        history={{
          status: 'loaded',
          items: [
            { id: 'r1', diseaseName: 'Đốm vòng', plantName: 'Cà chua', confidence: 0.91, createdAt: '2026-06-01T10:00:00Z', imageUri: 'data:image/png;base64,aa' },
            { id: 'r2', diseaseName: 'Khỏe mạnh', plantName: '', confidence: 0.88, createdAt: 'invalid-date' },
            { id: 'r3', diseaseName: 'Mốc sương', plantName: 'Cà chua', confidence: 0.72, createdAt: '' },
          ],
        }}
        onDiagnose={onDiagnose}
        onSelectPrediction={onSelectPrediction}
        onProfiles={onProfiles}
        onHistory={onHistory}
        onCatalog={onCatalog}
      />,
    );

    await user.press(screen.getByRole('button', { name: /Đốm vòng · Cà chua/ }));
    expect(onSelectPrediction).toHaveBeenCalledWith('r1');
    await user.press(screen.getByTestId('home-profiles-tile'));
    expect(onProfiles).toHaveBeenCalledTimes(1);
    await user.press(screen.getByTestId('home-catalog-tile'));
    expect(onCatalog).toHaveBeenCalledTimes(1);
    await user.press(screen.getByTestId('home-see-all-history-button'));
    expect(onHistory).toHaveBeenCalledTimes(1);

    await view.unmount();
    accSpy.mockRestore();
    isReduceSpy.mockRestore();
  });

  it('HistoryScreen covers filter chip removal, clear-all, undo notice, LayoutAnimation, thumbnails, deletion failure/pending undo, and partial error', async () => {
    const user = userEvent.setup();
    const layoutSpy = jest.spyOn(LayoutAnimation, 'configureNext').mockImplementation(() => {});
    const accSpy = jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_ev, cb) => {
      (cb as (v: boolean) => void)(false);
      return { remove: jest.fn() } as ReturnType<typeof AccessibilityInfo.addEventListener>;
    });
    const isReduceSpy = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);

    const dismissFailure = jest.fn();
    const undoDelete = jest.fn();
    mockDeletion.current = {
      entries: [{ id: 'del-1', phase: 'pending', expires: Date.now() + 5000 }],
      failure: 'Xóa thất bại',
      dismissFailure,
      undo: undoDelete,
    };

    const items: HistoryListItem[] = [
      {
        id: 'h1',
        plantName: 'Cà chua',
        diseaseName: 'Đốm mục tiêu',
        confidence: 0.92,
        createdAt: '2026-06-05T10:00:00Z',
        agriculturalProfileId: 'p1',
        imageId: 'img-1',
        isImageExpired: false,
      },
      {
        id: 'h2',
        plantName: '',
        diseaseName: 'Đốm vi khuẩn',
        confidence: 0.65,
        createdAt: 'bad-date',
        agriculturalProfileId: null,
        isImageExpired: true,
      },
      {
        id: 'h3',
        plantName: 'Cà chua',
        diseaseName: 'Khỏe mạnh',
        confidence: 0.95,
        createdAt: '',
        agriculturalProfileId: 'unknown-prof',
        isImageExpired: false,
      },
    ];

    const onApplyFilter = jest.fn();
    const onLoadMore = jest.fn();
    const onRefresh = jest.fn();
    const onSelectPrediction = jest.fn();

    const view = await render(
      <HistoryScreen
        isAuthenticated
        items={items}
        totalCount={10}
        hasMore
        error="Chưa tải trang 2"
        filterOptions={[
          { value: 'p1', label: 'Vườn 1' },
          { value: 'p2', label: 'Vườn 2' },
        ]}
        selectedFilterValues={['p1', 'p2']}
        onApplyFilter={onApplyFilter}
        onLoadMore={onLoadMore}
        onRefresh={onRefresh}
        onSelectPrediction={onSelectPrediction}
      />,
    );

    await waitFor(() => expect(mockFetchAuthImage).toHaveBeenCalledWith('h1', 'img-1', expect.any(Object)));

    // Remove single filter chip -> triggers LayoutAnimation + Undo notice -> press Hoàn tác
    await user.press(screen.getByRole('button', { name: 'Bỏ Vườn 1' }));
    expect(onApplyFilter).toHaveBeenCalledWith(['p2']);
    expect(layoutSpy).toHaveBeenCalled();

    const undoButtons = screen.getAllByRole('button', { name: 'Hoàn tác' });
    for (const btn of undoButtons) {
      await user.press(btn);
    }
    expect(undoDelete).toHaveBeenCalledWith('del-1');

    // Clear all filter chips
    await user.press(screen.getByRole('button', { name: 'Xóa tất cả' }));
    expect(onApplyFilter).toHaveBeenCalledWith([]);

    // Open FilterSheet -> reset -> reopen -> cancel
    await user.press(screen.getByTestId('history-filter-button'));
    await user.press(screen.getByRole('button', { name: 'Xóa lọc' }));
    await user.press(screen.getByTestId('history-filter-button'));
    await user.press(screen.getAllByRole('button', { name: 'Hủy' })[0]!);

    // Dismiss deletion failure, load more, retry partial error, select item
    await user.press(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(dismissFailure).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole('button', { name: 'Tải thêm' }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    await user.press(screen.getByTestId('history-item-0'));
    expect(onSelectPrediction).toHaveBeenCalled();

    await view.unmount();
    layoutSpy.mockRestore();
    accSpy.mockRestore();
    isReduceSpy.mockRestore();
  });

  it('AgriculturalProfileDetailScreen & ProfileEditorScreen cover error/notFound/empty/delete/discard/throw branches', async () => {
    const user = userEvent.setup();
    const onBack = jest.fn();
    const onRetry = jest.fn();
    const onEdit = jest.fn();
    const onLoadMoreHistory = jest.fn();
    const onSelectPrediction = jest.fn();
    const onDelete = jest
      .fn()
      .mockResolvedValueOnce({ kind: 'error', reason: 'service' })
      .mockResolvedValueOnce({ kind: 'deleted' });
    const onDeleted = jest.fn();

    const detailView = await render(
      <AgriculturalProfileDetailScreen profile={null} historyItems={[]} loading onBack={onBack} />,
    );
    expect(screen.getByText('Đang tải hồ sơ')).toBeVisible();

    await detailView.rerender(
      <AgriculturalProfileDetailScreen profile={null} historyItems={[]} notFound onBack={onBack} />,
    );
    await user.press(screen.getByRole('button', { name: 'Về danh sách hồ sơ' }));
    expect(onBack).toHaveBeenCalledTimes(1);

    await detailView.rerender(
      <AgriculturalProfileDetailScreen profile={null} historyItems={[]} error="Lỗi" onRetry={onRetry} onBack={onBack} />,
    );
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    const prof = { id: 'p1', name: 'Vườn 1', description: 'Ghi chú', predictionCount: 2, createdAt: '', updatedAt: '' };
    await detailView.rerender(
      <AgriculturalProfileDetailScreen
        profile={prof}
        historyItems={[
          { id: 'h1', plantName: 'Cà chua', diseaseName: 'Đốm vòng', confidence: 0.9, createdAt: '2026-06-01T00:00:00Z', imageUri: 'data:image/jpeg;base64,aa', isImageExpired: false },
          { id: 'h2', plantName: '', diseaseName: 'Khỏe mạnh', confidence: 0.85, createdAt: 'invalid', isImageExpired: true },
          { id: 'h3', plantName: 'Cà chua', diseaseName: 'Mốc sương', confidence: 0.81, createdAt: '', isImageExpired: false },
        ]}
        hasMoreHistory
        onLoadMoreHistory={onLoadMoreHistory}
        onEdit={onEdit}
        onSelectPrediction={onSelectPrediction}
        onDelete={onDelete}
        onDeleted={onDeleted}
        onBack={onBack}
      />,
    );
    await user.press(screen.getByTestId('profile-detail-edit-button'));
    expect(onEdit).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole('button', { name: 'Đốm vòng · Cà chua' }));
    expect(onSelectPrediction).toHaveBeenCalledWith('h1');
    await user.press(screen.getByRole('button', { name: 'Tải thêm' }));
    expect(onLoadMoreHistory).toHaveBeenCalledTimes(1);

    // Delete fail -> cancel -> reopen -> delete success
    await user.press(screen.getByTestId('profile-detail-delete-button'));
    await user.press(screen.getByRole('button', { name: 'Xác nhận xóa hồ sơ' }));
    await waitFor(() => expect(screen.getByText('Chưa thể xóa hồ sơ lúc này. Vui lòng thử lại.')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Hủy' }));
    await user.press(screen.getByTestId('profile-detail-delete-button'));
    await user.press(screen.getByRole('button', { name: 'Xác nhận xóa hồ sơ' }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    await detailView.unmount();

    // ProfileEditorScreen: edit mode, validation error, rejected throw, error response, dirty discard cancel & confirm
    const onSave = jest
      .fn()
      .mockRejectedValueOnce(new Error('crash'))
      .mockResolvedValueOnce({ kind: 'error', reason: 'service' })
      .mockResolvedValueOnce({ kind: 'saved', profile: prof });
    const onSaved = jest.fn();
    const editorBack = jest.fn();

    const editorView = await render(
      <ProfileEditorScreen mode="edit" initialProfile={prof} onSave={onSave} onSaved={onSaved} onBack={editorBack} />,
    );
    // Clean back -> immediately calls onBack
    await user.press(screen.getByTestId('profile-editor-back-button'));
    expect(editorBack).toHaveBeenCalledTimes(1);

    // Clear name -> validation error -> type new name -> clears nameError
    await user.clear(screen.getByTestId('profile-editor-name-input'));
    await user.press(screen.getByTestId('profile-editor-save-button'));
    expect(screen.getByText('Vui lòng nhập tên hồ sơ.')).toBeVisible();

    await user.type(screen.getByTestId('profile-editor-name-input'), 'Vườn Mới');
    await user.type(screen.getByTestId('profile-editor-description-input'), ' thêm');
    // Submit throws -> error alert -> edit desc clears submitError -> submit fails -> submit succeeds
    await user.press(screen.getByTestId('profile-editor-save-button'));
    await waitFor(() => expect(screen.getByRole('alert')).toBeVisible());
    await user.type(screen.getByTestId('profile-editor-description-input'), '!');
    await user.press(screen.getByTestId('profile-editor-save-button'));
    await waitFor(() => expect(screen.getByRole('alert')).toBeVisible());

    // Dirty back opens discard dialog -> cancel -> reopen -> confirm
    await user.press(screen.getByTestId('profile-editor-back-button'));
    await user.press(screen.getByRole('button', { name: 'Hủy' }));
    await user.press(screen.getByTestId('profile-editor-back-button'));
    await user.press(screen.getByRole('button', { name: 'Bỏ thay đổi' }));
    expect(editorBack).toHaveBeenCalledTimes(2);

    await user.press(screen.getByTestId('profile-editor-save-button'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(prof));
    await editorView.unmount();
  });
});
