import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing } from 'react-native';

import { theme } from '@/theme/tokens';

export function useWelcomeMotion(paused = false) {
  const [progress] = useState(() => new Animated.Value(1));
  const [floatOffset] = useState(() => new Animated.Value(0));
  const [allowFloat, setAllowFloat] = useState(false);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');

  useEffect(() => {
    let disposed = false;
    let preferenceChanged = false;
    let animation: Animated.CompositeAnimation | undefined;
    function settle() {
      animation?.stop();
      progress.setValue(1);
    }
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) => {
      preferenceChanged = true;
      setAllowFloat(!reduced);
      settle();
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (disposed || preferenceChanged) return;
      setAllowFloat(!reduced);
      if (reduced) return;
      progress.setValue(0);
      animation = Animated.timing(progress, {
        toValue: 1,
        duration: theme.introduction.motion.duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      animation.start();
    }).catch(() => {
      // The map stays visible and still if the system preference is unavailable.
    });
    return () => {
      disposed = true;
      subscription.remove();
      settle();
    };
  }, [progress]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setAppActive(state === 'active'));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (paused || !allowFloat || !appActive) return;
    const options = {
      duration: theme.introduction.motion.floatDuration,
      easing: Easing.inOut(Easing.sin),
      useNativeDriver: true,
      isInteraction: false,
    };
    const floating = Animated.loop(Animated.sequence([
      Animated.timing(floatOffset, { ...options, toValue: -theme.introduction.motion.floatDistance }),
      Animated.timing(floatOffset, { ...options, toValue: 0 }),
    ]));
    floating.start();
    return () => {
      floating.stop();
      floatOffset.setValue(0);
    };
  }, [allowFloat, appActive, floatOffset, paused]);

  return {
    floatStyle: { transform: [{ translateY: floatOffset }] },
    headingStyle: {
      opacity: progress.interpolate({ inputRange: [0, 0.45], outputRange: [0.8, 1], extrapolate: 'clamp' }),
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 0.45], outputRange: [10, 0], extrapolate: 'clamp' }) }],
    },
    mapStyle: {
      opacity: progress.interpolate({ inputRange: [0.1, 0.8], outputRange: [0.9, 1], extrapolate: 'clamp' }),
      transform: [
        { translateY: progress.interpolate({ inputRange: [0.1, 0.8], outputRange: [theme.introduction.motion.distance, 0], extrapolate: 'clamp' }) },
        { scale: progress.interpolate({ inputRange: [0.1, 0.8], outputRange: [0.96, 1], extrapolate: 'clamp' }) },
      ],
    },
    hintStyle: {
      opacity: progress.interpolate({ inputRange: [0.55, 1], outputRange: [0.75, 1], extrapolate: 'clamp' }),
      transform: [{ translateY: progress.interpolate({ inputRange: [0.55, 1], outputRange: [6, 0], extrapolate: 'clamp' }) }],
    },
  };
}
