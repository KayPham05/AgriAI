import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { Keyboard, PanResponder, Platform, StyleSheet, View, type PanResponderGestureState } from 'react-native';

import { swipeDirection, type SwipeDirection, type SwipeMode } from './gesturePolicy';

export function useNavigationSwipe(mode: SwipeMode, onSwipe: (direction: SwipeDirection) => void, enabled = true) {
  const latest = useRef({ onSwipe, enabled });
  const committed = useRef(false);
  const startX = useRef<number | null>(null);
  const multipleTouches = useRef(false);
  useLayoutEffect(() => { latest.current = { onSwipe, enabled }; }, [enabled, onSwipe]);
  return useMemo(() => {
    function direction(gesture: PanResponderGestureState, phase: 'claim' | 'release') {
      if (multipleTouches.current) return null;
      return swipeDirection({ ...gesture, x0: startX.current ?? gesture.x0 }, mode, phase);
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
      onMoveShouldSetPanResponder: (_event, gesture) => latest.current.enabled && direction(gesture, 'claim') !== null,
      // Only the narrow Back edge takes precedence over child responders.
      // Horizontal content keeps first refusal over ordinary tab swipes.
      onMoveShouldSetPanResponderCapture: (_event, gesture) => mode === 'back' && latest.current.enabled && direction(gesture, 'claim') !== null,
      onPanResponderGrant: () => { committed.current = false; },
      onPanResponderStart: (_event, gesture) => { if (gesture.numberActiveTouches > 1) multipleTouches.current = true; },
      onPanResponderRelease: (_event, gesture) => {
        if (!latest.current.enabled || committed.current) return;
        const target = direction(gesture, 'release');
        if (!target) return;
        committed.current = true;
        Keyboard.dismiss();
        latest.current.onSwipe(target);
      },
      onPanResponderTerminationRequest: () => true,
      onPanResponderTerminate: () => { committed.current = true; },
    }).panHandlers;
  }, [mode]);
}

export function SwipeNavigationView({ mode, onSwipe, enabled = true, children }: {
  mode: SwipeMode;
  onSwipe: (direction: SwipeDirection) => void;
  enabled?: boolean;
  children: ReactNode;
}) {
  const handlers = useNavigationSwipe(mode, onSwipe, enabled);
  return <View style={styles.screen} {...handlers}>{children}</View>;
}

const customBackRoutes = new Set(['index', 'login', 'account-settings', 'account-deletion', 'diagnosis/analyzing']);

export function RouteBackGesture({ routeName, canGoBack, onBack, onTabSwipe, children }: {
  routeName: string; canGoBack: boolean; onBack: () => void; onTabSwipe?: (direction: SwipeDirection) => void; children: ReactNode;
}) {
  return <SwipeNavigationView mode="back" enabled={Platform.OS === 'android' && canGoBack && !customBackRoutes.has(routeName)}
    onSwipe={onBack}>
    {onTabSwipe && (routeName === 'home' || routeName === 'account')
      ? <SwipeNavigationView mode="tab" onSwipe={onTabSwipe}>{children}</SwipeNavigationView>
      : children}
  </SwipeNavigationView>;
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
