import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing } from 'react-native';

import { theme } from '@/theme/tokens';

export function useWelcomeMotion(paused: boolean, { x, y, scale }: { x: number; y: number; scale: number }) {
  const [progress] = useState(() => new Animated.Value(1));
  const [floatOffset] = useState(() => new Animated.Value(0));
  const [mapOffset] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [mapScale] = useState(() => new Animated.Value(1));
  const [pinScale] = useState(() => Animated.divide(1, mapScale));
  const lastDestination = useRef({ x: 0, y: 0, scale: 1 });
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

  useEffect(() => {
    const previous = lastDestination.current;
    lastDestination.current = { x, y, scale };
    if (!allowFloat || !appActive) {
      mapOffset.setValue({ x, y });
      mapScale.setValue(scale);
      return;
    }
    if (previous.x === x && previous.y === y && previous.scale === scale) return;

    const options = {
      duration: theme.introduction.motion.zoomDuration,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    };
    const zoom = Animated.parallel([
      Animated.timing(mapOffset, { ...options, toValue: { x, y } }),
      Animated.timing(mapScale, { ...options, toValue: scale }),
    ]);
    zoom.start();
    return () => zoom.stop();
  }, [allowFloat, appActive, mapOffset, mapScale, scale, x, y]);

  return {
    zoomStyle: { transform: [{ translateX: mapOffset.x }, { translateY: mapOffset.y }, { scale: mapScale }] },
    pinScale,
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
