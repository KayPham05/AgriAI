import { act, screen, userEvent } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { launchImageLibraryAsync, requestMediaLibraryPermissionsAsync } from 'expo-image-picker';
import { AccessibilityInfo, Animated, Pressable, Text } from 'react-native';

import StandardDiagnosisRoute from '@/app/(tabs)/diagnosis';
import AnalyzingRoute from '@/app/diagnosis/analyzing';
import TrialRoute from '@/app/diagnosis/trial';
import TrialCameraRoute from '@/app/diagnosis/trial-camera';
import PreviewRoute from '@/app/diagnosis/preview';
import ResultRoute from '@/app/diagnosis/result';
import StartupRoute from '@/app/index';
import { DiagnosisDraftProvider, useDiagnosisDraft, type SelectedLeafImage } from '@/features/diagnosis/diagnosisDraft';
import { inspectLeafPhoto } from '@/features/diagnosis/inspectLeafPhoto';
import { submitPrediction, type SubmitPredictionResult } from '@/features/diagnosis/submitPrediction';
import type { ReactNode } from 'react';

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
}));
jest.mock('@/features/auth/StartupSession', () => ({
  useStartupSession: () => ({ session: { status: 'guest' } }),
}));
jest.mock('@/features/diagnosis/inspectLeafPhoto', () => ({
  inspectLeafPhoto: jest.fn().mockResolvedValue('acceptable'),
}));
jest.mock('@/features/diagnosis/submitPrediction', () => ({
  ...jest.requireActual('@/features/diagnosis/submitPrediction'),
  submitPrediction: jest.fn().mockResolvedValue({ kind: 'error', reason: 'service' }),
}));
jest.mock('@/features/diagnosis/screens/TrialCameraScreen', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    TrialCameraScreen: ({ onBack, onCaptured, onGallerySelected, analysisPanel }: {
      onBack: () => void;
      onCaptured: (image: SelectedLeafImage) => void;
      onGallerySelected?: (image: SelectedLeafImage) => void;
      analysisPanel?: ReactNode;
    }) => (
      <>
        <Pressable accessibilityRole="button" onPress={onBack}><Text>Quay lại</Text></Pressable>
        {analysisPanel ?? (
          <>
            <Pressable accessibilityRole="button" onPress={() => onCaptured({
              uri: 'file:///camera-leaf.jpg', fileName: 'camera-leaf.jpg', mimeType: 'image/jpeg',
            })}><Text>Phân tích</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => (onGallerySelected ?? onCaptured)({
              uri: 'file:///trial-leaf.jpg', fileName: 'trial-leaf.jpg', mimeType: 'image/jpeg',
            })}><Text>Chọn thư viện</Text></Pressable>
          </>
        )}
      </>
    ),
  };
});

function Layout() {
  return <DiagnosisDraftProvider><Stack screenOptions={{ headerShown: false }} /></DiagnosisDraftProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.mocked(inspectLeafPhoto).mockResolvedValue('acceptable');
  jest.mocked(requestMediaLibraryPermissionsAsync).mockResolvedValue({
    granted: true, status: 'granted', canAskAgain: true, expires: 'never',
  } as Awaited<ReturnType<typeof requestMediaLibraryPermissionsAsync>>);
  jest.mocked(launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///trial-leaf.jpg', fileName: 'trial-leaf.jpg', mimeType: 'image/jpeg',
      width: 800, height: 600, fileSize: 1024 }],
  });
});

it('opens the in-app scanner directly from the landing page trial action and returns on back', async () => {
  await renderRouter({
    _layout: Layout,
    index: StartupRoute,
    'diagnosis/trial': TrialRoute,
  }, { initialUrl: '/' });

  const user = userEvent.setup();
  await user.press(screen.getByRole('button', { name: 'Dùng thử quét AI' }));
  expect(await screen.findByRole('button', { name: 'Phân tích' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Mở máy ảnh' })).toBeNull();

  await user.press(screen.getByRole('button', { name: 'Quay lại' }));
  expect(await screen.findByRole('button', { name: 'Dùng thử quét AI' })).toBeVisible();
});

it('opens the in-app scanner directly on the standard diagnosis tab without an intermediate picker page', async () => {
  await renderRouter({
    _layout: Layout,
    '(tabs)/diagnosis': StandardDiagnosisRoute,
    '(tabs)/home': () => <Text>Trang chủ</Text>,
  }, { initialUrl: '/diagnosis' });

  expect(await screen.findByRole('button', { name: 'Phân tích' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Chụp ảnh' })).toBeNull();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Quay lại' }));
  expect(await screen.findByText('Trang chủ')).toBeVisible();
});

it.each(['trial', 'standard'] as const)('returns to %s scanner when a deep-linked scan replaces the only history entry with preview', async (entry) => {
  function DirectCameraRoute() {
    const { setDraft } = useDiagnosisDraft();
    return (
      <Pressable accessibilityRole="button" onPress={() => {
        setDraft({ uri: 'file:///leaf.jpg', fileName: 'leaf.jpg', mimeType: 'image/jpeg' }, entry);
        router.replace({ pathname: '/diagnosis/preview', params: { from: 'trial-camera' } });
      }}>
        <Text>Chụp ảnh mẫu</Text>
      </Pressable>
    );
  }

  await renderRouter({
    _layout: Layout,
    'diagnosis/trial-camera': DirectCameraRoute,
    'diagnosis/preview': PreviewRoute,
    'diagnosis/trial': TrialRoute,
    '(tabs)/diagnosis': StandardDiagnosisRoute,
  }, { initialUrl: '/diagnosis/trial-camera' });

  const user = userEvent.setup();
  await user.press(screen.getByRole('button', { name: 'Chụp ảnh mẫu' }));
  expect(await screen.findByRole('header', { name: 'Xem trước ảnh' })).toBeVisible();
  expect(router.canGoBack()).toBe(false);
  await user.press(screen.getByRole('button', { name: 'Quay lại' }));
  expect(await screen.findByRole('button', { name: 'Phân tích' })).toBeVisible();
});

it('keeps trial repeat scan outside the main diagnosis tab and returns to landing on back', async () => {
  await renderRouter({
    _layout: Layout,
    index: StartupRoute,
    '(tabs)/diagnosis': StandardDiagnosisRoute,
    'diagnosis/trial': TrialRoute,
    'diagnosis/result': ResultRoute,
  }, { initialUrl: '/' });

  const user = userEvent.setup();
  await user.press(screen.getByRole('button', { name: 'Dùng thử quét AI' }));
  expect(await screen.findByRole('button', { name: 'Phân tích' })).toBeVisible();
  await user.press(screen.getByRole('button', { name: 'Chọn thư viện' }));
  expect(await screen.findByText('Ảnh đã sẵn sàng')).toBeVisible();

  await act(() => router.push('/diagnosis/result'));
  await user.press(await screen.findByRole('button', { name: 'Chẩn đoán mới' }));
  expect(await screen.findByRole('button', { name: 'Phân tích' })).toBeVisible();

  await user.press(screen.getByRole('button', { name: 'Quay lại' }));
  expect(await screen.findByRole('button', { name: 'Dùng thử quét AI' })).toBeVisible();
});

it('keeps a failed quality trial library image in the scanner without submitting it', async () => {
  jest.mocked(inspectLeafPhoto).mockResolvedValue('dark');
  await renderRouter({
    _layout: Layout,
    'diagnosis/trial': TrialRoute,
    'diagnosis/analyzing': AnalyzingRoute,
  }, { initialUrl: '/diagnosis/trial' });

  await userEvent.setup().press(screen.getByRole('button', { name: 'Chọn thư viện' }));
  expect(await screen.findByText('Ảnh quá tối')).toBeVisible();
  expect(submitPrediction).not.toHaveBeenCalled();
});

it('submits the original trial library image only after quality and framing confirmation', async () => {
  await renderRouter({
    _layout: Layout,
    'diagnosis/trial': TrialRoute,
  }, { initialUrl: '/diagnosis/trial' });

  const user = userEvent.setup();
  await user.press(screen.getByRole('button', { name: 'Chọn thư viện' }));
  expect(await screen.findByText('Ảnh đã sẵn sàng')).toBeVisible();
  expect(submitPrediction).not.toHaveBeenCalled();
  await user.press(screen.getByRole('button', { name: 'Xác nhận và phân tích' }));
  expect(submitPrediction).toHaveBeenCalledTimes(1);
  expect(submitPrediction).toHaveBeenCalledWith(expect.objectContaining({ uri: 'file:///trial-leaf.jpg' }));
});

it('offers to replace an unsupported photo without sending it again', async () => {
  jest.mocked(submitPrediction).mockResolvedValueOnce({ kind: 'error', reason: 'unsupported-species' });
  await renderRouter({ _layout: Layout, 'diagnosis/trial': TrialRoute }, { initialUrl: '/diagnosis/trial' });

  const user = userEvent.setup();
  await user.press(screen.getByRole('button', { name: 'Chọn thư viện' }));
  await user.press(await screen.findByRole('button', { name: 'Xác nhận và phân tích' }));
  expect(await screen.findByText('Chỉ hỗ trợ lá cà chua')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
  await user.press(screen.getByRole('button', { name: 'Chọn ảnh khác' }));
  expect(screen.getByRole('button', { name: 'Chọn thư viện' })).toBeVisible();
  expect(submitPrediction).toHaveBeenCalledTimes(1);
});

it.each([
  { reducedMotion: false, responseMs: 0 },
  { reducedMotion: false, responseMs: 4000 },
  { reducedMotion: true, responseMs: 0 },
] as const)('keeps the result in the scanner with Reduce Motion = $reducedMotion and API response at $responseMs ms', async ({
  reducedMotion, responseMs,
}) => {
  jest.useFakeTimers();
  const preference = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reducedMotion);
  const dots = jest.spyOn(Animated, 'loop');
  const timing = jest.spyOn(Animated, 'timing');

  try {
    let finish: (result: SubmitPredictionResult) => void = () => {};
    let submittedAt = 0;
    jest.mocked(submitPrediction).mockImplementationOnce(() => {
      submittedAt = Date.now();
      return new Promise((resolve) => { finish = resolve; });
    });
    await renderRouter({
      _layout: Layout,
      'diagnosis/trial-camera': TrialCameraRoute,
      'diagnosis/preview': PreviewRoute,
      'diagnosis/result': () => <Text>Trang kết quả tách riêng</Text>,
    }, { initialUrl: '/diagnosis/trial-camera' });

    await userEvent.setup().press(screen.getByRole('button', { name: 'Phân tích' }));
    expect(await screen.findByText('Đang phân tích')).toBeVisible();
    expect(screen.getByLabelText('Ảnh lá đã chọn')).toBeVisible();
    expect(screen.getByTestId('trial-analysis-photo')).toBeVisible();
    expect(Boolean(screen.queryByTestId('trial-photo-sweep', { includeHiddenElements: true }))).toBe(!reducedMotion);
    expect(submitPrediction).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Xem trước ảnh')).toBeNull();
    expect(screen.getAllByText('.', { includeHiddenElements: true })).toHaveLength(3);
    expect(dots).toHaveBeenCalledTimes(reducedMotion ? 0 : 1);
    const stopDots = reducedMotion ? undefined : jest.spyOn(dots.mock.results[0].value, 'stop');

    if (responseMs > 0) {
      await act(() => jest.advanceTimersByTimeAsync(responseMs));
      expect(screen.getByText('Đang phân tích')).toBeVisible();
      expect(screen.queryByTestId('trial-result-inline')).toBeNull();
    }
    await act(() => finish({
      kind: 'succeeded',
      result: {
        id: 'result-1', imagePath: '', confidence: 0.91, createdAt: '',
        predictedPlantDisease: {
          id: 'pair-1', plantId: 'tomato', diseaseId: 'spot', diseaseName: 'Đốm lá',
          plantVietnameseName: 'Cà chua', symptoms: 'Có đốm nâu trên lá.',
        },
        predictionDetails: [], images: [], hasHistoricalSnapshot: false, informationPending: false, recommendedMedicines: [],
        guestToken: 'trial-guest-token',
      },
    }));
    if (!reducedMotion && responseMs === 0) {
      expect(screen.queryByTestId('trial-result-inline')).toBeNull();
      await act(() => jest.advanceTimersByTimeAsync(2999 - (Date.now() - submittedAt)));
      expect(screen.getByText('Đang phân tích')).toBeVisible();
      expect(screen.queryByTestId('trial-result-inline')).toBeNull();
      await act(() => jest.advanceTimersByTimeAsync(1));
    }
    expect(screen.getByTestId('trial-result-inline')).toBeVisible();
    expect(screen.queryByTestId('scan-result-sheet')).toBeNull();
    expect(screen.queryByTestId('trial-analysis-photo')).toBeNull();
    if (stopDots) expect(stopDots).toHaveBeenCalled();
    expect(screen.queryByTestId('trial-photo-sweep', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryAllByText('.', { includeHiddenElements: true })).toHaveLength(0);
    expect(screen.getByLabelText('Ảnh kết quả: Đốm lá')).toHaveProp('source', { uri: 'file:///camera-leaf.jpg' });
    expect(screen.getByRole('header', { name: 'Kết quả quét' })).toBeVisible();
    const reveal = timing.mock.calls.find(([, config]) => config.toValue === 2480);
    expect(reveal?.[1].duration).toBe(reducedMotion ? undefined : 2480);
    const resultHeading = screen.getByRole('header', { name: 'Đốm lá' });
    if (reducedMotion) expect(resultHeading).toBeVisible();
    expect(resultHeading).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Dấu hiệu trên lá' })).toBeOnTheScreen();
    expect(reducedMotion ? screen.getByText('Có đốm nâu trên lá.') : screen.getByLabelText('Có đốm nâu trên lá.')).toBeOnTheScreen();
    expect(screen.getByText('91,0%')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Đăng nhập để lưu' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Chẩn đoán mới' })).toBeOnTheScreen();
    expect(screen.queryByText('Trang kết quả tách riêng')).toBeNull();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Chẩn đoán mới' }));
    expect(screen.queryByTestId('trial-result-inline')).toBeNull();
    expect(screen.getByRole('button', { name: 'Phân tích' })).toBeVisible();
    expect(submitPrediction).toHaveBeenCalledTimes(1);
  } finally {
    preference.mockRestore();
    dots.mockRestore();
    timing.mockRestore();
    jest.useRealTimers();
  }
});

it('keeps failed quality checks in the scan instead of submitting the image', async () => {
  jest.mocked(inspectLeafPhoto).mockResolvedValue('dark');
  await renderRouter({ _layout: Layout, 'diagnosis/trial-camera': TrialCameraRoute, 'diagnosis/preview': PreviewRoute },
    { initialUrl: '/diagnosis/trial-camera' });

  const user = userEvent.setup();
  await user.press(screen.getByRole('button', { name: 'Phân tích' }));
  expect(await screen.findByText('Ảnh quá tối')).toBeVisible();
  expect(submitPrediction).not.toHaveBeenCalled();
  await user.press(screen.getByRole('button', { name: 'Chụp lại' }));
  expect(screen.getByRole('button', { name: 'Phân tích' })).toBeVisible();
});
