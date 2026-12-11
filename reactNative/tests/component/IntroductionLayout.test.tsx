import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated } from 'react-native';

import { WelcomeScreen } from '@/features/onboarding/screens/WelcomeScreen';

describe('Tomato Glass landing page motion & layout', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('plays the native entrance transition when Reduce Motion is disabled', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const timing = jest.spyOn(Animated, 'timing');
    await render(<WelcomeScreen />);
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ useNativeDriver: true }));
    expect(screen.getByTestId('welcome-tomato-photo')).toBeVisible();
  });

  it('keeps the hero copy and actions visible without animation when Reduce Motion is enabled', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const timing = jest.spyOn(Animated, 'timing');
    await render(<WelcomeScreen />);
    expect(timing).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Lá cà chua có\ndấu hiệu gì?' })).toBeVisible();
    expect(screen.getByText('Chụp một chiếc lá để kiểm tra dấu hiệu bệnh.')).toBeVisible();
  });

  it('keeps the screen static if the motion preference cannot be read', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockRejectedValue(new Error('Unavailable'));
    const timing = jest.spyOn(Animated, 'timing');
    await render(<WelcomeScreen />);
    expect(screen.getByTestId('welcome-tomato-photo')).toBeVisible();
    expect(timing).not.toHaveBeenCalled();
  });

  it('does not start an entrance after leaving Welcome while the preference is pending', async () => {
    let resolvePreference: (value: boolean) => void = () => {
      throw new Error('Preference not requested');
    };
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(
      new Promise((resolve) => {
        resolvePreference = resolve;
      }),
    );
    const timing = jest.spyOn(Animated, 'timing');
    const view = await render(<WelcomeScreen />);
    await view.unmount();
    await act(() => resolvePreference(false));
    expect(timing).not.toHaveBeenCalled();
  });

  it('uses the bundled tomato photo in the landing hero card', async () => {
    await render(<WelcomeScreen />);
    const photo = screen.getByTestId('welcome-tomato-photo');
    expect(photo.props.source).toBe(require('../../assets/catalog/crops/tomato.webp'));
    expect(photo.props.resizeMode).toBe('cover');
  });
});
