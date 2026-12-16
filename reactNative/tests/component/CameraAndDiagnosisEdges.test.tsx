import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import React from 'react';
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  Linking,
  type AppStateStatus,
} from 'react-native';

import { CameraDiagnosisFlow } from '@/features/diagnosis/CameraDiagnosisFlow';
import { DiagnosisScreen } from '@/features/diagnosis/screens/DiagnosisScreen';
import { TrialCameraScreen } from '@/features/diagnosis/screens/TrialCameraScreen';

const mockUseCameraPermissions = jest.fn();
const mockTakePictureAsync = jest.fn();
let mockCameraProps: Record<string, unknown> = {};

jest.mock('expo-camera', () => {
  const ReactMod = jest.requireActual('react') as typeof import('react');
  const CameraView = ReactMod.forwardRef((props: Record<string, unknown>, ref: React.ForwardedRef<unknown>) => {
    mockCameraProps = props;
    ReactMod.useImperativeHandle(ref, () => ({
      takePictureAsync: (...args: unknown[]) => mockTakePictureAsync(...args),
    }));
    return null;
  });
  CameraView.displayName = 'MockCameraView';
  return {
    CameraView,
    useCameraPermissions: () => mockUseCameraPermissions(),
  };
});

jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation(() => ({ size: 12345 })),
}));

const mockPickFromLibrary = jest.fn();
jest.mock('@/features/diagnosis/imageSource', () => ({
  defaultImageSourceAdapter: {
    pickFromLibrary: (...args: unknown[]) => mockPickFromLibrary(...args),
  },
}));

const mockSessionState = {
  session: { status: 'guest' } as { status: 'guest' } | { status: 'user'; userId: string; fullName: string },
};
jest.mock('@/features/auth/StartupSession', () => ({
  useStartupSession: () => mockSessionState,
}));

const mockDraft = {
  setDraft: jest.fn(),
  setLastResult: jest.fn(),
  clearDraft: jest.fn(),
};
jest.mock('@/features/diagnosis/diagnosisDraft', () => ({
  useDiagnosisDraft: () => mockDraft,
}));

const mockInspectLeafPhoto = jest.fn();
jest.mock('@/features/diagnosis/inspectLeafPhoto', () => ({
  inspectLeafPhoto: (...args: unknown[]) => mockInspectLeafPhoto(...args),
}));

const mockRequestDiagnosis = jest.fn();
jest.mock('@/features/diagnosis/requestDiagnosis', () => ({
  requestDiagnosis: (...args: unknown[]) => mockRequestDiagnosis(...args),
}));

let mockResultFeatureProps: Record<string, unknown> = {};
jest.mock('@/features/diagnosis/DiagnosisResultFeature', () => ({
  DiagnosisResultFeature: (props: Record<string, unknown>) => {
    mockResultFeatureProps = props;
    return null;
  },
}));

describe('TrialCameraScreen, CameraDiagnosisFlow, and DiagnosisScreen branch coverage', () => {
  const origAppState = AppState.currentState;

  beforeEach(() => {
    jest.clearAllMocks();
    mockCameraProps = {};
    mockResultFeatureProps = {};
    mockSessionState.session = { status: 'guest' };
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
  });

  afterEach(() => {
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: origAppState });
    jest.restoreAllMocks();
  });

  it('TrialCameraScreen covers permission states, openSettings failure, camera mount error, capture error/success, library errors, and AppState transitions', async () => {
    const user = userEvent.setup();
    const requestPermission = jest.fn().mockRejectedValueOnce(new Error('denied'));
    const refreshPermission = jest.fn().mockResolvedValue({});
    const onBack = jest.fn();
    const onCaptured = jest.fn();
    const onGallerySelected = jest.fn();

    let appStateCb: ((state: AppStateStatus) => void) | undefined;
    const appSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_ev, cb) => {
      appStateCb = cb;
      return { remove: jest.fn() } as ReturnType<typeof AppState.addEventListener>;
    });
    const settingsSpy = jest.spyOn(Linking, 'openSettings').mockRejectedValueOnce(new Error('cant open'));
    const accSpy = jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() } as ReturnType<typeof AccessibilityInfo.addEventListener>);
    const isReduceSpy = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);

    // 1. Permission loading (null)
    mockUseCameraPermissions.mockReturnValue([null, requestPermission, refreshPermission]);
    const view = await render(<TrialCameraScreen onBack={onBack} onCaptured={onCaptured} />);
    expect(screen.getByLabelText('Đang kiểm tra camera')).toBeTruthy();

    // 2. Permission denied, canAskAgain: true -> requestPermission fails
    mockUseCameraPermissions.mockReturnValue([{ granted: false, canAskAgain: true }, requestPermission, refreshPermission]);
    await view.rerender(<TrialCameraScreen onBack={onBack} onCaptured={onCaptured} />);
    await user.press(screen.getByRole('button', { name: 'Cho phép camera' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeVisible());

    // 3. Permission denied, canAskAgain: false -> Linking.openSettings fails
    mockUseCameraPermissions.mockReturnValue([{ granted: false, canAskAgain: false }, requestPermission, refreshPermission]);
    await view.rerender(<TrialCameraScreen onBack={onBack} onCaptured={onCaptured} />);
    await user.press(screen.getByRole('button', { name: 'Mở Cài đặt' }));
    await waitFor(() => expect(settingsSpy).toHaveBeenCalledTimes(1));

    // 4. Permission granted -> mountError -> Thử lại -> cameraReady -> capture fail (empty) -> capture succeed -> library errors
    mockUseCameraPermissions.mockReturnValue([{ granted: true, canAskAgain: true }, requestPermission, refreshPermission]);
    await view.rerender(
      <TrialCameraScreen onBack={onBack} onCaptured={onCaptured} onGallerySelected={onGallerySelected} embedded />,
    );

    await act(async () => {
      (mockCameraProps.onMountError as () => void)();
    });
    expect(screen.getByText('Chưa thể mở camera')).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));

    await act(async () => {
      (mockCameraProps.onCameraReady as () => void)();
    });

    // Capture returns no uri -> error
    mockTakePictureAsync.mockResolvedValueOnce({ uri: '' });
    await user.press(screen.getByTestId('trial-camera-capture-button'));
    await waitFor(() => expect(screen.getByText('Chưa chụp được ảnh. Vui lòng thử lại.')).toBeVisible());

    // Capture succeeds
    mockTakePictureAsync.mockResolvedValueOnce({ uri: 'file:///shot.jpg', width: 1000, height: 800 });
    await user.press(screen.getByTestId('trial-camera-capture-button'));
    await waitFor(() => expect(onCaptured).toHaveBeenCalledWith(expect.objectContaining({ uri: 'file:///shot.jpg', fileSizeBytes: 12345 })));

    // Re-ready camera, exercise library outcomes (unavailable, permission-denied, throw, selected)
    await act(async () => {
      (mockCameraProps.onCameraReady as () => void)();
    });
    mockPickFromLibrary
      .mockResolvedValueOnce({ kind: 'unavailable', message: 'Không có thư viện' })
      .mockResolvedValueOnce({ kind: 'permission-denied', source: 'library', canAskAgain: false })
      .mockRejectedValueOnce(new Error('picker crash'))
      .mockResolvedValueOnce({ kind: 'selected', image: { uri: 'file:///gal.jpg', fileName: 'gal.jpg', mimeType: 'image/jpeg' } });

    for (let i = 0; i < 4; i += 1) {
      await user.press(screen.getByTestId('trial-camera-library-button'));
    }
    expect(onGallerySelected).toHaveBeenCalledWith(expect.objectContaining({ uri: 'file:///gal.jpg' }));

    // AppState background & resume refreshes permission
    await act(async () => {
      appStateCb?.('background');
    });
    await act(async () => {
      appStateCb?.('active');
    });
    expect(refreshPermission).toHaveBeenCalled();

    await view.unmount();
    appSpy.mockRestore();
    settingsSpy.mockRestore();
    accSpy.mockRestore();
    isReduceSpy.mockRestore();
  });

  it('CameraDiagnosisFlow covers invalid format, poor quality, library review, timeout, unauthorized, service error, and completion with back reset', async () => {
    const user = userEvent.setup();
    mockUseCameraPermissions.mockReturnValue([{ granted: true, canAskAgain: true }, jest.fn(), jest.fn().mockResolvedValue({})]);

    let backCb: (() => boolean | null | undefined) | undefined;
    const appSpy = jest
      .spyOn(AppState, 'addEventListener')
      .mockReturnValue({ remove: jest.fn() } as ReturnType<typeof AppState.addEventListener>);
    const backSpy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_ev, cb) => {
      backCb = cb as unknown as () => boolean | null | undefined;
      return { remove: jest.fn() } as ReturnType<typeof BackHandler.addEventListener>;
    });
    const accSpy = jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() } as ReturnType<typeof AccessibilityInfo.addEventListener>);
    const isReduceSpy = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

    const view = await render(<CameraDiagnosisFlow entry="trial" onBack={jest.fn()} />);

    // 1. Invalid MIME format -> Ảnh chưa hợp lệ -> retake
    mockPickFromLibrary.mockResolvedValueOnce({
      kind: 'selected',
      image: { uri: 'file:///doc.gif', fileName: 'doc.gif', mimeType: 'image/gif', fileSizeBytes: 100 },
    });
    await user.press(screen.getByTestId('trial-camera-library-button'));
    await waitFor(() => expect(screen.getByText('Ảnh chưa hợp lệ')).toBeVisible());
    await user.press(screen.getByTestId('trial-camera-back-button'));

    // 2. Small quality -> qualityMessages error -> retake
    mockPickFromLibrary.mockResolvedValueOnce({
      kind: 'selected',
      image: { uri: 'file:///small.jpg', fileName: 'small.jpg', mimeType: 'image/jpeg', fileSizeBytes: 5000 },
    });
    mockInspectLeafPhoto.mockResolvedValueOnce('small');
    await user.press(screen.getByTestId('trial-camera-library-button'));
    await waitFor(() => expect(screen.getByText('Ảnh đã chọn')).toBeVisible());
    await user.press(screen.getByTestId('trial-camera-back-button'));

    // 3. Library acceptable -> review step -> confirm -> timeout (guest retryable) -> retry -> unauthorized -> retake
    mockPickFromLibrary.mockResolvedValueOnce({
      kind: 'selected',
      image: { uri: 'file:///good.jpg', fileName: 'good.jpg', mimeType: 'image/jpeg', fileSizeBytes: 50000 },
    });
    mockInspectLeafPhoto.mockResolvedValueOnce('acceptable');
    mockRequestDiagnosis
      .mockResolvedValueOnce({ kind: 'error', reason: 'timeout' })
      .mockResolvedValueOnce({ kind: 'unauthorized' });

    await user.press(screen.getByTestId('trial-camera-library-button'));
    await waitFor(() => expect(screen.getByText('Ảnh đã sẵn sàng')).toBeVisible());
    await user.press(screen.getByRole('button', { name: /Phân tích|Chẩn đoán/i }));
    await waitFor(() => expect(screen.getByText('Chưa xác nhận được kết quả')).toBeVisible());

    // Guest timeout is retryable -> retry -> unauthorized
    await user.press(screen.getByRole('button', { name: /Thử lại|Gửi lại/i }));
    await waitFor(() => expect(screen.getByText(/Phiên đăng nhập đã hết hạn/)).toBeVisible());
    await user.press(screen.getByTestId('trial-camera-back-button'));

    // 4. Camera capture acceptable -> succeeds -> DiagnosisResultFeature + hardware back resets
    await act(async () => {
      (mockCameraProps.onCameraReady as () => void)();
    });
    mockTakePictureAsync.mockResolvedValueOnce({ uri: 'file:///leaf-ok.jpg', width: 1000, height: 800 });
    mockInspectLeafPhoto.mockResolvedValueOnce('acceptable');
    mockRequestDiagnosis.mockResolvedValueOnce({ kind: 'succeeded', result: { id: 'pred-99' } });

    await user.press(screen.getByTestId('trial-camera-capture-button'));
    await waitFor(() => expect(typeof mockResultFeatureProps.onReturnToScanner).toBe('function'));

    await act(async () => {
      expect(backCb?.()).toBe(true);
    });
    expect(mockDraft.clearDraft).toHaveBeenCalled();

    // 5. Authenticated user: inspectLeafPhoto reject -> unreadable, and requestDiagnosis timeout -> non-retryable, and requestDiagnosis reject -> service fallback
    mockSessionState.session = { status: 'user', userId: 'u-1', fullName: 'An' };
    await view.rerender(<CameraDiagnosisFlow entry="standard" onBack={jest.fn()} />);

    mockPickFromLibrary.mockResolvedValueOnce({
      kind: 'selected',
      image: { uri: 'file:///bad-dec.jpg', fileName: 'bad-dec.jpg', mimeType: 'image/jpeg', fileSizeBytes: 50000 },
    });
    mockInspectLeafPhoto.mockRejectedValueOnce(new Error('decode crash'));
    await user.press(screen.getByTestId('trial-camera-library-button'));
    await waitFor(() => expect(screen.getByText('Ảnh đã chọn')).toBeVisible());
    await user.press(screen.getByTestId('trial-camera-back-button'));

    mockPickFromLibrary.mockResolvedValueOnce({
      kind: 'selected',
      image: { uri: 'file:///user-timeout.jpg', fileName: 'user-timeout.jpg', mimeType: 'image/jpeg', fileSizeBytes: 50000 },
    });
    mockInspectLeafPhoto.mockResolvedValueOnce('acceptable');
    mockRequestDiagnosis.mockResolvedValueOnce({ kind: 'error', reason: 'timeout' });
    await user.press(screen.getByTestId('trial-camera-library-button'));
    await waitFor(() => expect(screen.getByText('Ảnh đã sẵn sàng')).toBeVisible());
    await user.press(screen.getByRole('button', { name: /Phân tích|Chẩn đoán/i }));
    await waitFor(() => expect(screen.getByText(/Hãy kiểm tra lịch sử trước khi gửi ảnh lại/)).toBeVisible());
    await user.press(screen.getByTestId('trial-camera-back-button'));

    mockPickFromLibrary.mockResolvedValueOnce({
      kind: 'selected',
      image: { uri: 'file:///user-crash.jpg', fileName: 'user-crash.jpg', mimeType: 'image/jpeg', fileSizeBytes: 50000 },
    });
    mockInspectLeafPhoto.mockResolvedValueOnce('acceptable');
    mockRequestDiagnosis.mockRejectedValueOnce(new Error('net crash'));
    await user.press(screen.getByTestId('trial-camera-library-button'));
    await waitFor(() => expect(screen.getByText('Ảnh đã sẵn sàng')).toBeVisible());
    await user.press(screen.getByRole('button', { name: /Phân tích|Chẩn đoán/i }));
    await waitFor(() => expect(screen.getByText(/Hãy kiểm tra kết nối và thử lại/)).toBeVisible());

    await view.unmount();
    appSpy.mockRestore();
    backSpy.mockRestore();
    accSpy.mockRestore();
    isReduceSpy.mockRestore();
  });

  it('DiagnosisScreen covers unconfigured state, trial mode, permission denied (camera + library), unavailable, and adapter crash', async () => {
    const user = userEvent.setup();
    const view = await render(<DiagnosisScreen />);
    expect(screen.getByText('Chụp và phân tích ảnh lá đang được chuẩn bị.')).toBeVisible();

    const onBack = jest.fn();
    const onImageSelected = jest.fn();
    const openSettings = jest.fn(async () => {});
    const adapter = {
      pickFromCamera: jest
        .fn()
        .mockResolvedValueOnce({ kind: 'permission-denied', source: 'camera', canAskAgain: false })
        .mockResolvedValueOnce({ kind: 'unavailable', message: 'Camera không khả dụng' })
        .mockRejectedValueOnce(new Error('crash')),
      pickFromLibrary: jest
        .fn()
        .mockResolvedValueOnce({ kind: 'permission-denied', source: 'library', canAskAgain: false })
        .mockResolvedValueOnce({ kind: 'selected', image: { uri: 'file:///a.jpg', fileName: 'a.jpg', mimeType: 'image/jpeg' } }),
      openSettings,
    };

    await view.rerender(<DiagnosisScreen adapter={adapter} onImageSelected={onImageSelected} trial={{ onBack }} />);
    await user.press(screen.getByTestId('diagnosis-back-button'));
    expect(onBack).toHaveBeenCalledTimes(1);

    // Camera permission denied -> opens settings + retries library
    await user.press(screen.getByRole('button', { name: 'Mở máy ảnh' }));
    await waitFor(() => expect(screen.getByText('Cho phép camera trong Cài đặt để chụp ảnh lá.')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Mở Cài đặt' }));
    expect(openSettings).toHaveBeenCalledTimes(1);

    // Library permission denied
    await user.press(screen.getByTestId('diagnosis-library-button'));
    await waitFor(() => expect(screen.getByText('Cho phép quyền truy cập ảnh trong Cài đặt để chọn ảnh lá.')).toBeVisible());

    // Camera unavailable & crash
    await user.press(screen.getByRole('button', { name: 'Mở máy ảnh' }));
    await waitFor(() => expect(screen.getByText('Camera không khả dụng')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Mở máy ảnh' }));
    await waitFor(() => expect(screen.getByText('Không thể mở trình chọn ảnh lúc này. Vui lòng thử lại.')).toBeVisible());

    // Library selected
    await user.press(screen.getByTestId('diagnosis-library-button'));
    await waitFor(() => expect(onImageSelected).toHaveBeenCalledWith(expect.objectContaining({ uri: 'file:///a.jpg' })));

    await view.unmount();
  });
});
