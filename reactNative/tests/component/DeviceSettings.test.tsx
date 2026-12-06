import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { AppState, Linking, type AppStateStatus } from 'react-native';
import { DeviceSettingsScreen } from '@/features/support/DeviceSettingsScreen';

jest.mock('expo-image-picker', () => ({ getCameraPermissionsAsync: jest.fn(), getMediaLibraryPermissionsAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn(), requestMediaLibraryPermissionsAsync: jest.fn() }));
jest.mock('expo-router', () => ({ router: { canGoBack: () => false, replace: jest.fn(), back: jest.fn() }, useFocusEffect: (callback: () => void) => { const { useEffect } = jest.requireActual('react'); useEffect(callback, [callback]); } }));

describe('native device permissions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(ImagePicker.getCameraPermissionsAsync).mockResolvedValue({ granted: false, status: 'denied', canAskAgain: false } as never);
    jest.mocked(ImagePicker.getMediaLibraryPermissionsAsync).mockResolvedValue({ granted: true, status: 'granted', canAskAgain: true, accessPrivileges: 'limited' } as never);
  });
  it('reads actual permissions without prompting and preserves limited photo access', async () => {
    await render(<DeviceSettingsScreen />);
    expect(await screen.findByText('Chỉ ảnh được chọn')).toBeVisible();
    expect(screen.getByText('Đã từ chối, mở cài đặt để thay đổi')).toBeVisible();
    expect(ImagePicker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
    expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
  });
  it('reports settings-launch failure instead of claiming permissions changed', async () => {
    const open = jest.spyOn(Linking, 'openSettings').mockRejectedValue(new Error('unavailable'));
    try {
      await render(<DeviceSettingsScreen />);
      await screen.findByText('Chỉ ảnh được chọn');
      await userEvent.setup().press(screen.getByRole('button', { name: 'Mở cài đặt hệ thống' }));
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Không thể mở cài đặt\./));
      expect(screen.getByText('Chỉ ảnh được chọn')).toBeVisible();
    } finally { open.mockRestore(); }
  });
  it('requests camera only after a tap and waits for the actual permission result', async () => {
    jest.mocked(ImagePicker.getCameraPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: true } as never);
    let resolve!: (value: never) => void;
    jest.mocked(ImagePicker.requestCameraPermissionsAsync).mockImplementation(() => new Promise(done => { resolve = done; }));
    await render(<DeviceSettingsScreen />);
    const button = await screen.findByRole('button', { name: 'Cấp quyền camera' });
    await userEvent.setup().press(button);
    expect(ImagePicker.requestCameraPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Đã cho phép')).toBeNull();
    expect(button).toBeDisabled();
    jest.mocked(ImagePicker.getCameraPermissionsAsync).mockResolvedValue({ granted: true, canAskAgain: true } as never);
    await act(async () => resolve({ granted: true } as never));
    expect(await screen.findByText('Đã cho phép')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Cấp quyền camera' })).toBeNull();
  });
  it('reports a failed photo permission request and can refresh without prompting again', async () => {
    jest.mocked(ImagePicker.getMediaLibraryPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: true } as never);
    jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockRejectedValue(new Error('native failure'));
    await render(<DeviceSettingsScreen />);
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Cấp quyền ảnh' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Không thể yêu cầu quyền/);
    jest.mocked(ImagePicker.getMediaLibraryPermissionsAsync).mockResolvedValue({ granted: true, canAskAgain: true, accessPrivileges: 'all' } as never);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Đã cho phép')).toBeVisible();
    expect(ImagePicker.requestMediaLibraryPermissionsAsync).toHaveBeenCalledTimes(1);
  });
  it('recovers a permission-read error without requesting access', async () => {
    jest.mocked(ImagePicker.getCameraPermissionsAsync).mockRejectedValueOnce(new Error('unavailable'));
    await render(<DeviceSettingsScreen />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Không thể đọc quyền/);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Chỉ ảnh được chọn')).toBeVisible();
    expect(ImagePicker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
  });
  it('refreshes real permission state after returning from system settings and removes the listener', async () => {
    let onChange!: (state: AppStateStatus) => void;
    const remove = jest.fn();
    const subscribe = jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, handler) => { onChange = handler; return { remove }; });
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    try {
      const view = await render(<DeviceSettingsScreen />);
      await screen.findByText('Chỉ ảnh được chọn');
      await userEvent.setup().press(screen.getByRole('button', { name: 'Mở cài đặt hệ thống' }));
      expect(open).toHaveBeenCalledTimes(1);
      jest.mocked(ImagePicker.getCameraPermissionsAsync).mockResolvedValue({ granted: true, canAskAgain: true } as never);
      await act(async () => onChange('active'));
      expect(await screen.findByText('Đã cho phép')).toBeVisible();
      await view.unmount();
      expect(remove).toHaveBeenCalledTimes(1);
    } finally { subscribe.mockRestore(); open.mockRestore(); }
  });
});
