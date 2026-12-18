import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import React, { useEffect as mockUseEffect } from 'react';
import { AppState, Linking, type AppStateStatus } from 'react-native';

import TrialCameraRoute from '@/app/diagnosis/trial-camera';
import { Badge, BadgeText } from '@/components/ui/badge';
import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { CodeField } from '@/components/ui/CodeField';
import { MediaPreview } from '@/components/ui/MediaPreview';
import { formatConfidencePercent, ResultSummary } from '@/components/ui/ResultSummary';
import { AccountSettingsFeature } from '@/features/account/AccountSettingsFeature';
import { StartupScreen } from '@/features/auth/screens/StartupScreen';
import { DeviceSettingsScreen } from '@/features/support/DeviceSettingsScreen';
import { router as mockRouter } from 'expo-router';

let mockFocused = true;
let mockParams: Record<string, string | undefined> = {};
const mockUseRouterObj = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => false) };

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useRouter: () => mockUseRouterObj,
  useIsFocused: () => mockFocused,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void | (() => void)) => {
    mockUseEffect(() => cb(), [cb]);
  },
}));

let mockCameraFlowProps: Record<string, unknown> = {};
jest.mock('@/features/diagnosis/CameraDiagnosisFlow', () => ({
  CameraDiagnosisFlow: (props: Record<string, unknown>) => {
    mockCameraFlowProps = props;
    return null;
  },
}));

const mockStartup = {
  session: { status: 'guest' } as
    | { status: 'guest' }
    | { status: 'user'; userId: string; fullName: string }
    | { status: 'retry'; reason: 'network' | 'timeout' | 'unavailable' }
    | { status: 'loading' },
  isStartupWelcomePending: false,
  canRetry: true,
  retry: jest.fn(),
  clearSession: jest.fn(async () => true),
  startAuthenticatedSession: jest.fn(),
};
jest.mock('@/features/auth/StartupSession', () => ({
  useStartupSession: () => mockStartup,
}));

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation(() => new Blob(['img'], { type: 'image/jpeg' })),
}));
jest.mock('@/lib/storage/sessionToken', () => ({
  sessionToken: { readToken: jest.fn(async () => 'jwt'), clearToken: jest.fn(async () => {}) },
}));
let mockSettingsScreenProps: Record<string, unknown> = {};
jest.mock('@/features/account/screens/AccountSettingsScreen', () => ({
  AccountSettingsScreen: (props: Record<string, unknown>) => {
    mockSettingsScreenProps = props;
    return null;
  },
}));
let mockDeletionRendered = false;
jest.mock('@/features/account/AccountDeletionFeature', () => ({
  AccountDeletionFeature: () => {
    mockDeletionRendered = true;
    return null;
  },
}));

const mockPicker = {
  getCameraPermissionsAsync: jest.fn(),
  getMediaLibraryPermissionsAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
};
jest.mock('expo-image-picker', () => ({
  getCameraPermissionsAsync: (...args: unknown[]) => mockPicker.getCameraPermissionsAsync(...args),
  getMediaLibraryPermissionsAsync: (...args: unknown[]) => mockPicker.getMediaLibraryPermissionsAsync(...args),
  requestCameraPermissionsAsync: (...args: unknown[]) => mockPicker.requestCameraPermissionsAsync(...args),
  requestMediaLibraryPermissionsAsync: (...args: unknown[]) => mockPicker.requestMediaLibraryPermissionsAsync(...args),
  launchImageLibraryAsync: (...args: unknown[]) => mockPicker.launchImageLibraryAsync(...args),
}));

describe('TrialCameraRoute, DeviceSettingsScreen, and StartupScreen remaining branches', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFocused = true;
    mockParams = {};
    mockCameraFlowProps = {};
    mockStartup.session = { status: 'guest' };
    mockStartup.isStartupWelcomePending = false;
    mockStartup.canRetry = true;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('TrialCameraRoute handles unfocused null, trial vs standard entry, and onBack with canGoBack true/false', async () => {
    mockFocused = false;
    const view = await render(<TrialCameraRoute />);
    expect(mockCameraFlowProps.entry).toBeUndefined();

    mockFocused = true;
    mockParams = { entry: 'standard' };
    (mockRouter.canGoBack as jest.Mock).mockReturnValueOnce(false);
    await view.rerender(<TrialCameraRoute />);
    expect(mockCameraFlowProps.entry).toBe('standard');
    (mockCameraFlowProps.onBack as () => void)();
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/home');

    mockParams = {};
    (mockRouter.canGoBack as jest.Mock).mockReturnValueOnce(false).mockReturnValueOnce(true);
    await view.rerender(<TrialCameraRoute />);
    expect(mockCameraFlowProps.entry).toBe('trial');
    (mockCameraFlowProps.onBack as () => void)();
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
    (mockCameraFlowProps.onBack as () => void)();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await view.unmount();
  });

  it('DeviceSettingsScreen covers read error + retry, limited/denied permissions, request errors, openSettings error, and AppState active refresh', async () => {
    const user = userEvent.setup();
    let appCb: ((state: AppStateStatus) => void) | undefined;
    const appSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_ev, cb) => {
      appCb = cb;
      return { remove: jest.fn() } as ReturnType<typeof AppState.addEventListener>;
    });
    const settingsSpy = jest.spyOn(Linking, 'openSettings').mockRejectedValueOnce(new Error('cant open'));

    mockPicker.getCameraPermissionsAsync
      .mockRejectedValueOnce(new Error('read fail'))
      .mockResolvedValue({ granted: false, canAskAgain: true });
    mockPicker.getMediaLibraryPermissionsAsync
      .mockResolvedValueOnce({ granted: true, canAskAgain: true })
      .mockResolvedValueOnce({ granted: false, canAskAgain: true, accessPrivileges: 'limited' })
      .mockResolvedValue({ granted: false, canAskAgain: false });
    mockPicker.requestCameraPermissionsAsync.mockRejectedValueOnce(new Error('req fail'));
    mockPicker.requestMediaLibraryPermissionsAsync.mockResolvedValueOnce({ granted: true });

    const view = await render(<DeviceSettingsScreen />);
    await waitFor(() => expect(screen.getByText('Không thể đọc quyền thiết bị. Vui lòng thử lại.')).toBeVisible());

    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.getByText('Chỉ ảnh được chọn')).toBeVisible());

    await user.press(screen.getByRole('button', { name: 'Cấp quyền camera' }));
    await waitFor(() => expect(screen.getByText('Không thể yêu cầu quyền. Bạn có thể mở cài đặt hệ thống.')).toBeVisible());

    await user.press(screen.getByRole('button', { name: 'Cấp quyền ảnh' }));
    await waitFor(() => expect(screen.getByText('Đã từ chối, mở cài đặt để thay đổi')).toBeVisible());

    await user.press(screen.getByRole('button', { name: 'Mở cài đặt hệ thống' }));
    await waitFor(() => expect(screen.getByText('Không thể mở cài đặt. Vui lòng mở Cài đặt trên điện thoại.')).toBeVisible());

    await act(async () => {
      appCb?.('active');
    });
    expect(mockPicker.getCameraPermissionsAsync).toHaveBeenCalled();

    await view.unmount();
    appSpy.mockRestore();
    settingsSpy.mockRestore();
  });

  it('StartupScreen covers welcome pending, guest intents, user null, and retry status', async () => {
    const user = userEvent.setup();
    mockStartup.isStartupWelcomePending = true;
    const view = await render(<StartupScreen />);
    expect(screen.getByRole('progressbar', { name: 'Đang kiểm tra phiên' })).toBeVisible();

    mockStartup.isStartupWelcomePending = false;
    mockStartup.session = { status: 'guest' };
    await view.rerender(<StartupScreen />);
    await user.press(screen.getByTestId('welcome-diagnose-button'));
    expect(mockUseRouterObj.push).toHaveBeenCalledWith('/diagnosis/trial');
    await user.press(screen.getByTestId('welcome-catalog-button'));
    expect(mockUseRouterObj.push).toHaveBeenCalledWith({ pathname: '/login', params: { returnTo: '/(tabs)/catalog' } });
    await user.press(screen.getByTestId('welcome-login-button'));
    expect(mockUseRouterObj.push).toHaveBeenCalledWith('/login');
    await user.press(screen.getByTestId('welcome-settings-button'));
    expect(mockUseRouterObj.push).toHaveBeenCalledWith('/device-settings');

    mockStartup.session = { status: 'user', userId: 'u1', fullName: 'An' };
    await view.rerender(<StartupScreen />);
    expect(screen.queryByTestId('welcome-screen')).toBeNull();

    mockStartup.session = { status: 'retry', reason: 'network' };
    await view.rerender(<StartupScreen />);
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(mockStartup.retry).toHaveBeenCalledTimes(1);

    await view.unmount();
  });

  it('AccountSettingsFeature covers guest null, delete section, selectAvatar (canceled/png/jpeg), and navigation callbacks', async () => {
    mockStartup.session = { status: 'guest' };
    const view = await render(<AccountSettingsFeature />);
    expect(mockSettingsScreenProps.section).toBeUndefined();

    mockStartup.session = { status: 'user', userId: 'u-9', fullName: 'Minh' };
    mockDeletionRendered = false;
    mockParams = { section: 'delete' };
    await view.rerender(<AccountSettingsFeature />);
    expect(mockDeletionRendered).toBe(true);

    mockParams = { section: 'unknown' };
    await view.rerender(<AccountSettingsFeature />);
    expect(mockSettingsScreenProps.section).toBe('security');

    const selectAvatar = mockSettingsScreenProps.selectAvatar as () => Promise<unknown>;
    mockPicker.launchImageLibraryAsync
      .mockResolvedValueOnce({ canceled: true, assets: [] })
      .mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///a.png', mimeType: 'image/png' }] })
      .mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///b.jpg' }] });
    expect(await selectAvatar()).toBeNull();
    expect(await selectAvatar()).toMatchObject({ type: 'image/png' });
    expect(await selectAvatar()).toMatchObject({ type: 'image/jpeg' });

    (mockSettingsScreenProps.onNameSaved as (n: string) => void)('Minh 2');
    expect(mockStartup.startAuthenticatedSession).toHaveBeenCalledWith({ userId: 'u-9', fullName: 'Minh 2' });
    (mockSettingsScreenProps.onNavigate as (s: string) => void)('delete');
    (mockSettingsScreenProps.onNavigate as (s: string) => void)('edit');
    expect(mockUseRouterObj.push).toHaveBeenCalledWith('/account-deletion');
    expect(mockUseRouterObj.push).toHaveBeenCalledWith({ pathname: '/account-settings', params: { section: 'edit' } });

    mockUseRouterObj.canGoBack.mockReturnValueOnce(false).mockReturnValueOnce(true);
    (mockSettingsScreenProps.onBack as () => void)();
    expect(mockUseRouterObj.replace).toHaveBeenCalledWith('/account');
    (mockSettingsScreenProps.onBack as () => void)();
    expect(mockUseRouterObj.back).toHaveBeenCalledTimes(1);

    (mockSettingsScreenProps.onSessionInvalid as (r: 'expired') => void)('expired');
    await (mockSettingsScreenProps.onPasswordChanged as () => Promise<boolean>)();
    expect(mockStartup.clearSession).toHaveBeenCalledWith('u-9', 'password-changed');
    await view.unmount();
  });

  it('UI primitives cover default variants of Button, Badge, CodeField, ResultSummary, and MediaPreview', async () => {
    const onChange = jest.fn();
    const view = await render(
      <>
        <Button>
          <ButtonText>Mặc định</ButtonText>
          <ButtonSpinner />
        </Button>
        <Badge>
          <BadgeText>Nhãn</BadgeText>
        </Badge>
        <CodeField value="" onChangeText={onChange} />
        <CodeField value="12" onChangeText={onChange} disabled />
        <ResultSummary plantName="Cà chua" conditionName="Khỏe mạnh" confidence={0.95} />
        <ResultSummary plantName="Cà chua" conditionName="Mốc sương" confidence={null} snapshotLabel="Ảnh cũ" timestamp="10:00" informationPending />
        <MediaPreview resultBanner status="loading" />
        <MediaPreview resultBanner status="error" />
      </>,
    );

    expect(formatConfidencePercent(-0.1)).toBe('0,0%');
    expect(formatConfidencePercent(1.2)).toBe('100,0%');
    expect(formatConfidencePercent(0.75)).toBe('75,0%');
    const codeInputs = screen.getAllByLabelText('Mã xác minh 8 số');
    await fireEvent(codeInputs[0]!, 'focus');
    await fireEvent.changeText(codeInputs[0]!, '12ab34');
    await fireEvent(codeInputs[0]!, 'blur');
    expect(onChange).toHaveBeenCalledWith('1234');
    await view.unmount();
  });
});
