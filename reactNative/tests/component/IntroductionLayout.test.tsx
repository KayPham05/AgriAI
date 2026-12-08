import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, AppState, StyleSheet } from 'react-native';

import { WelcomeScreen } from '@/features/onboarding/screens/WelcomeScreen';

describe('map-only introduction', () => {
  const originalAppState = AppState.currentState;
  beforeEach(() => { AppState.currentState = 'active'; });
  afterEach(() => { AppState.currentState = originalAppState; jest.restoreAllMocks(); });

  it('introduces the map with native motion when the system permits animation', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const timing = jest.spyOn(Animated, 'timing');
    const loop = jest.spyOn(Animated, 'loop');
    await render(<WelcomeScreen />);
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ useNativeDriver: true }));
    expect(screen.getByTestId('welcome-map')).toBeVisible();
    expect(loop).toHaveBeenCalledTimes(1);
  });

  it('pauses the floating map while viewing a region and resumes after closing it', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const loop = jest.spyOn(Animated, 'loop');
    await render(<WelcomeScreen />);
    expect(loop).toHaveBeenCalledTimes(1);
    const stop = jest.spyOn(loop.mock.results[0].value, 'stop');
    const user = userEvent.setup();
    await user.press(screen.getAllByRole('button', { name: /^Vùng / })[0]);
    expect(stop).toHaveBeenCalled();
    await user.press(screen.getByRole('button', { name: 'Đóng bản đồ' }));
    expect(loop).toHaveBeenCalledTimes(2);
  });

  it('stops floating in the background and resumes when the app becomes active', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const subscriptions = jest.spyOn(AppState, 'addEventListener');
    const loop = jest.spyOn(Animated, 'loop');
    await render(<WelcomeScreen />);
    expect(loop).toHaveBeenCalledTimes(1);
    const stop = jest.spyOn(loop.mock.results[0].value, 'stop');
    const onChange = subscriptions.mock.calls.find(([event]) => event === 'change')?.[1];
    expect(onChange).toBeDefined();
    await act(() => onChange?.('background'));
    expect(stop).toHaveBeenCalled();
    await act(() => onChange?.('active'));
    expect(loop).toHaveBeenCalledTimes(2);
  });

  it('stops floating when Reduce Motion is turned on and resumes only after it is turned off', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const subscriptions = jest.spyOn(AccessibilityInfo, 'addEventListener');
    const loop = jest.spyOn(Animated, 'loop');
    await render(<WelcomeScreen />);
    const stop = jest.spyOn(loop.mock.results[0].value, 'stop');
    const onChange = subscriptions.mock.calls.find(([event]) => event === 'reduceMotionChanged')?.[1];
    expect(onChange).toBeDefined();
    await act(() => onChange?.(true));
    expect(stop).toHaveBeenCalled();
    expect(loop).toHaveBeenCalledTimes(1);
    await act(() => onChange?.(false));
    expect(loop).toHaveBeenCalledTimes(2);
  });

  it('stops the native loop when Welcome unmounts', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const loop = jest.spyOn(Animated, 'loop');
    const view = await render(<WelcomeScreen />);
    const stop = jest.spyOn(loop.mock.results[0].value, 'stop');
    await view.unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('keeps the copy readable and the map interactive without animation when Reduce Motion is enabled', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const timing = jest.spyOn(Animated, 'timing');
    const loop = jest.spyOn(Animated, 'loop');
    await render(<WelcomeScreen />);
    expect(timing).not.toHaveBeenCalled();
    expect(loop).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Theo dõi sức khỏe lá cà chua' })).toBeVisible();
    expect(screen.getByText('Chụp rõ lá để AI chẩn đoán.')).toBeVisible();
    expect(screen.getByTestId('welcome-map')).toBeVisible();
    await userEvent.setup().press(screen.getAllByRole('button', { name: /^Vùng / })[0]);
    expect(screen.getByRole('button', { name: 'Đóng bản đồ' })).toBeVisible();
  });

  it('keeps the map still if the motion preference cannot be read', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockRejectedValue(new Error('Unavailable'));
    const timing = jest.spyOn(Animated, 'timing');
    await render(<WelcomeScreen />);
    expect(screen.getByTestId('welcome-map')).toBeVisible();
    expect(screen.getByRole('header', { name: 'Theo dõi sức khỏe lá cà chua' })).toBeVisible();
    expect(timing).not.toHaveBeenCalled();
  });

  it('does not start an entrance after leaving Welcome while the preference is pending', async () => {
    let resolvePreference: (value: boolean) => void = () => { throw new Error('Preference not requested'); };
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise((resolve) => { resolvePreference = resolve; }));
    const timing = jest.spyOn(Animated, 'timing');
    const view = await render(<WelcomeScreen />);
    await view.unmount();
    await act(() => resolvePreference(false));
    expect(timing).not.toHaveBeenCalled();
  });

  it('uses the existing tomato photo in the welcome crop card', async () => {
    await render(<WelcomeScreen />);
    const photo = screen.getByTestId('welcome-tomato-photo');
    expect(photo.props.source).toBe(require('../../assets/catalog/crops/tomato.webp'));
    expect(photo.props.resizeMode).toBe('cover');
    expect(screen.getByRole('header', { name: 'Theo dõi sức khỏe lá cà chua' })).toBeVisible();
    expect(screen.getByTestId('welcome-map')).toBeVisible();
  });
  it('fits the map within the remaining height and expands again when the window grows', async () => {
    await render(<WelcomeScreen />);
    const viewport = screen.getByTestId('welcome-map-viewport');
    await fireEvent(viewport, 'layout', { nativeEvent: { layout: { width: 640, height: 240 } } });
    const compact = StyleSheet.flatten(screen.getByTestId('welcome-map').props.style);
    expect(compact.width).toBe('100%');
    expect(compact.maxWidth).toBeLessThan(240);
    await fireEvent(viewport, 'layout', { nativeEvent: { layout: { width: 360, height: 640 } } });
    expect(StyleSheet.flatten(screen.getByTestId('welcome-map').props.style).maxWidth).toBeGreaterThan(360);
  });

  it('opens a region from the map and returns to the same map on close', async () => {
    await render(<WelcomeScreen />);
    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Vùng Lâm Đồng' }));
    expect(screen.getByRole('header', { name: 'Lâm Đồng' })).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Đóng bản đồ' }));
    expect(screen.queryByRole('header', { name: 'Lâm Đồng' })).toBeNull();
    expect(screen.getByTestId('welcome-map')).toBeVisible();
  });

  it('filters featured pins, updates the sourced summary, and restores all pins', async () => {
    await render(<WelcomeScreen />);
    const user = userEvent.setup();
    expect(screen.getAllByRole('button', { name: /^Vùng / })).toHaveLength(3);
    await user.press(screen.getByRole('button', { name: 'Miền Tây' }));
    expect(screen.getByRole('button', { name: 'Miền Tây', selected: true })).toBeVisible();
    expect(screen.getAllByRole('button', { name: /^Vùng / })).toHaveLength(1);
    expect(screen.getByText('Cần Thơ và vùng Đồng bằng sông Cửu Long')).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Tất cả' }));
    expect(screen.getAllByRole('button', { name: /^Vùng / })).toHaveLength(3);
  });

  it('centers the chosen region and restores the full map with Reduce Motion enabled', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const timing = jest.spyOn(Animated, 'timing');
    await render(<WelcomeScreen />);
    const user = userEvent.setup();
    const readCamera = () => StyleSheet.flatten(screen.getByTestId('welcome-map-artwork').props.style).transform;

    await fireEvent(screen.getByTestId('welcome-map-viewport'), 'layout', {
      nativeEvent: { layout: { width: 320, height: 320 } },
    });
    await user.press(screen.getByRole('button', { name: 'Đông Bắc' }));
    expect(readCamera()).toEqual([
      { translateX: expect.any(Number) }, { translateY: expect.any(Number) }, { scale: expect.any(Number) },
    ]);
    const north = readCamera() as [{ translateX: number }, { translateY: number }, { scale: number }];
    expect(north[0].translateX).toBeGreaterThan(0);
    expect(north[1].translateY).toBeGreaterThan(0);
    expect(north[2].scale).toBeGreaterThan(1);

    await user.press(screen.getByRole('button', { name: 'Lâm Đồng' }));
    const south = readCamera() as typeof north;
    expect(south[0].translateX).toBeLessThan(0);
    expect(south[1].translateY).toBeLessThan(0);

    await user.press(screen.getByRole('button', { name: 'Tất cả' }));
    expect(readCamera()).toEqual([{ translateX: 0 }, { translateY: 0 }, { scale: 1 }]);
    expect(timing).not.toHaveBeenCalled();
  });
});
