import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Keyboard,
  PanResponder,
  Platform,
  StyleSheet,
  type PanResponderGestureState,
} from 'react-native';

import { swipeDirection, type SwipeDirection, type SwipeMode } from './gesturePolicy';

const SILKY_EASING = Easing.bezier(0.16, 1, 0.3, 1);
const MAX_DRAG_X = 160;

export function useNavigationSwipe(
  mode: SwipeMode,
  onSwipe: (direction: SwipeDirection) => void,
  enabled: boolean | (() => boolean) = true,
  dragX?: Animated.Value,
) {
  const latest = useRef({ onSwipe, enabled });
  const committed = useRef(false);
  const startX = useRef<number | null>(null);
  const multipleTouches = useRef(false);
  useLayoutEffect(() => { latest.current = { onSwipe, enabled }; }, [enabled, onSwipe]);
  return useMemo(() => {
    function isEnabled() {
      const current = latest.current.enabled;
      return typeof current === 'function' ? current() : current;
    }
    function direction(gesture: PanResponderGestureState, phase: 'claim' | 'release') {
      if (multipleTouches.current) return null;
      return swipeDirection({ ...gesture, x0: startX.current ?? gesture.x0 }, mode, phase);
    }
    function settleDrag() {
      if (!dragX) return;
      Animated.timing(dragX, {
        toValue: 0,
        duration: 240,
        easing: SILKY_EASING,
        useNativeDriver: true,
      }).start();
    }
    // RN stores these callbacks here and invokes them only for native input.
    // eslint-disable-next-line react-hooks/refs -- PanResponder.create does not execute the event callbacks during render.
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: (event) => {
        startX.current = event.nativeEvent.pageX;
        multipleTouches.current = event.nativeEvent.touches.length > 1;
        return false;
      },
      onMoveShouldSetPanResponder: (_event, gesture) => isEnabled() && direction(gesture, 'claim') !== null,
      // Only the narrow Back edge takes precedence over child responders.
      // Horizontal content keeps first refusal over ordinary tab/content swipes.
      onMoveShouldSetPanResponderCapture: (_event, gesture) => {
        if ((mode !== 'back' && mode !== 'content-back') || !isEnabled()) return false;
        const originX = startX.current ?? gesture.x0;
        if (mode === 'content-back' && originX > 24) return false;
        return direction(gesture, 'claim') !== null;
      },
      onPanResponderGrant: () => { committed.current = false; },
      onPanResponderStart: (_event, gesture) => { if (gesture.numberActiveTouches > 1) multipleTouches.current = true; },
      onPanResponderMove: (_event, gesture) => {
        if (!dragX || !isEnabled() || multipleTouches.current) return;
        const clamped = mode === 'tab'
          ? Math.max(-MAX_DRAG_X, Math.min(MAX_DRAG_X, gesture.dx))
          : Math.max(0, Math.min(MAX_DRAG_X, gesture.dx));
        dragX.setValue(clamped);
      },
      onPanResponderRelease: (_event, gesture) => {
        settleDrag();
        if (!isEnabled() || committed.current) return;
        const target = direction(gesture, 'release');
        if (!target) return;
        committed.current = true;
        Keyboard.dismiss();
        latest.current.onSwipe(target);
      },
      onPanResponderTerminationRequest: () => true,
      onPanResponderTerminate: () => {
        committed.current = true;
        settleDrag();
      },
    }).panHandlers;
  }, [dragX, mode]);
}

export function SwipeNavigationView({ mode, onSwipe, enabled = true, children }: {
  mode: SwipeMode;
  onSwipe: (direction: SwipeDirection) => void;
  enabled?: boolean | (() => boolean);
  children: ReactNode;
}) {
  const [dragX] = useState(() => new Animated.Value(0));
  const [motionEnabled, setMotionEnabled] = useState(true);

  useEffect(() => {
    let active = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) => {
      setMotionEnabled(!reduced);
      if (reduced) dragX.setValue(0);
    });
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (active) setMotionEnabled(!reduced);
      })
      .catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, [dragX]);

  const handlers = useNavigationSwipe(mode, onSwipe, enabled, motionEnabled ? dragX : undefined);

  const animatedStyle = motionEnabled
    ? {
        opacity: dragX.interpolate({
          inputRange: [-MAX_DRAG_X, 0, MAX_DRAG_X],
          outputRange: [0.88, 1, 0.86],
          extrapolate: 'clamp',
        }),
        transform: [
          { perspective: 1100 },
          {
            translateX: dragX.interpolate({
              inputRange: [-MAX_DRAG_X, 0, MAX_DRAG_X],
              outputRange: [-44, 0, 56],
              extrapolate: 'clamp',
            }),
          },
          {
            rotateY: dragX.interpolate({
              inputRange: [-MAX_DRAG_X, 0, MAX_DRAG_X],
              outputRange: ['-8deg', '0deg', '8deg'],
              extrapolate: 'clamp',
            }),
          },
          {
            scale: dragX.interpolate({
              inputRange: [-MAX_DRAG_X, 0, MAX_DRAG_X],
              outputRange: [0.94, 1, 0.94],
              extrapolate: 'clamp',
            }),
          },
        ],
      }
    : undefined;

  return <Animated.View style={[styles.screen, animatedStyle]} {...handlers}>{children}</Animated.View>;
}

const customBackRoutes = new Set(['index', 'login', 'account-settings', 'account-deletion', 'diagnosis/analyzing']);
const edgeOnlyBackRoutes = new Set(['(tabs)', 'home', 'account']);

export function RouteBackGesture({ routeName, canGoBack, onBack, onTabSwipe, children }: {
  routeName: string; canGoBack: boolean | (() => boolean); onBack: () => void; onTabSwipe?: (direction: SwipeDirection) => void; children: ReactNode;
}) {
  const allowBack = () =>
    Platform.OS === 'android'
    && !customBackRoutes.has(routeName)
    && (typeof canGoBack === 'function' ? canGoBack() : canGoBack);
  const backMode: SwipeMode = edgeOnlyBackRoutes.has(routeName) ? 'back' : 'content-back';

  return <SwipeNavigationView mode={backMode} enabled={allowBack}
    onSwipe={onBack}>
    {onTabSwipe && (routeName === 'home' || routeName === 'account')
      ? <SwipeNavigationView mode="tab" onSwipe={onTabSwipe}>{children}</SwipeNavigationView>
      : children}
  </SwipeNavigationView>;
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
