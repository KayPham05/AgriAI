import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, AppState } from 'react-native';

import { TrialCameraScreen } from '@/features/diagnosis/screens/TrialCameraScreen';
import { defaultImageSourceAdapter } from '@/features/diagnosis/imageSource';

const mockCapture = jest.fn();
const mockRequestPermission = jest.fn();
const mockRefreshPermission = jest.fn();
const originalAppState = AppState.currentState;
let mockPermission = { granted: true, canAskAgain: true };

jest.mock('expo-camera', () => {
  const { forwardRef, useImperativeHandle } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    CameraView: forwardRef(({ onCameraReady, enableTorch }: { onCameraReady: () => void; enableTorch: boolean }, ref: unknown) => {
      useImperativeHandle(ref, () => ({ takePictureAsync: mockCapture }));
      return <View testID="live-camera" onCameraReady={onCameraReady} enableTorch={enableTorch} />;
    }),
    useCameraPermissions: () => [mockPermission, mockRequestPermission, mockRefreshPermission],
  };
});

jest.mock('expo-file-system', () => ({
  File: class {
    size = 2048;
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  AppState.currentState = 'active';
  mockPermission = { granted: true, canAskAgain: true };
});

afterEach(() => { AppState.currentState = originalAppState; jest.restoreAllMocks(); });

it('keeps the camera in the capture frame and passes the JPEG to preview when Phân tích is pressed', async () => {
  const onCaptured = jest.fn();
  mockCapture.mockResolvedValue({ uri: 'file:///leaf.jpg', width: 1200, height: 900 });

  await render(<TrialCameraScreen onBack={jest.fn()} onCaptured={onCaptured} />);
  expect(screen.getByTestId('camera-capture-frame')).toContainElement(screen.getByTestId('live-camera'));
  expect(screen.getByRole('button', { name: 'Phân tích' })).toBeDisabled();

  await fireEvent(screen.getByTestId('live-camera'), 'cameraReady');
  await fireEvent.press(screen.getByRole('button', { name: 'Phân tích' }));

  expect(onCaptured).toHaveBeenCalledWith({
    uri: 'file:///leaf.jpg', fileName: 'leaf.jpg', mimeType: 'image/jpeg',
    width: 1200, height: 900, fileSizeBytes: 2048,
  });
});

it('disables the moving scan band when Reduce Motion is enabled while camera stays ready', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  const subscriptions = jest.spyOn(AccessibilityInfo, 'addEventListener');
  await render(<TrialCameraScreen onBack={jest.fn()} onCaptured={jest.fn()} />);
  expect(screen.queryByTestId('camera-scan-band', { includeHiddenElements: true })).toBeNull();
  await fireEvent(screen.getByTestId('live-camera'), 'cameraReady');
  expect(screen.getByTestId('camera-scan-band', { includeHiddenElements: true })).toBeOnTheScreen();

  const reduceMotion = subscriptions.mock.calls.find(([event]) => event === 'reduceMotionChanged')?.[1];
  expect(reduceMotion).toBeDefined();
  await act(() => reduceMotion?.(true));
  expect(screen.getByText('Căn lá trong khung')).toBeVisible();
  expect(screen.queryByTestId('camera-scan-band', { includeHiddenElements: true })).toBeNull();
  expect(screen.getByRole('button', { name: 'Phân tích' })).toBeEnabled();
});

it('requests permission before opening the live camera', async () => {
  mockPermission = { granted: false, canAskAgain: true };
  mockRequestPermission.mockResolvedValue(mockPermission);
  await render(<TrialCameraScreen onBack={jest.fn()} onCaptured={jest.fn()} />);

  expect(screen.queryByTestId('live-camera')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Cho phép camera' }));
  expect(mockRequestPermission).toHaveBeenCalledTimes(1);
});

it('opens the gallery from the scanner controls and passes the selected image to preview', async () => {
  const image = { uri: 'file:///picked.jpg', fileName: 'picked.jpg', mimeType: 'image/jpeg' };
  jest.spyOn(defaultImageSourceAdapter, 'pickFromLibrary').mockResolvedValue({ kind: 'selected', image });
  const onCaptured = jest.fn();
  await render(<TrialCameraScreen onBack={jest.fn()} onCaptured={onCaptured} />);

  await fireEvent.press(screen.getByRole('button', { name: 'Chọn thư viện' }));
  expect(onCaptured).toHaveBeenCalledWith(image);
});

it('toggles the rear-camera torch after the preview is ready', async () => {
  await render(<TrialCameraScreen onBack={jest.fn()} onCaptured={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'Bật đèn pin' })).toBeDisabled();
  await fireEvent(screen.getByTestId('live-camera'), 'cameraReady');
  await fireEvent.press(screen.getByRole('button', { name: 'Bật đèn pin' }));

  expect(screen.getByRole('button', { name: 'Tắt đèn pin' })).toBeEnabled();
  expect(screen.getByTestId('live-camera').props.enableTorch).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Tắt đèn pin' }));
  expect(screen.getByTestId('live-camera').props.enableTorch).toBe(false);
});
