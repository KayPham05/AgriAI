import { Tabs } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, PanResponder, StyleSheet, View } from 'react-native';

import { navigateAdjacentTab, type SwipeDirection, type TabNavigation } from '@/components/navigation/gesturePolicy';
import { TabGestureBar } from '@/components/navigation/TabGestureBar';
import { useTabsSwipeLock } from '@/features/notifications/TabsSwipeLockContext';

const SWIPE_EDGE_GUARD = 24;
const SWIPE_MIN_DX = 44;
const SWIPE_VELOCITY_THRESHOLD = 0.3;
const SWIPE_VELOCITY_MIN_DX = 20;
const SILKY_EASING = Easing.bezier(0.16, 1, 0.3, 1);

export default function TabsLayout() {
  const { locked } = useTabsSwipeLock();
  const controllerRef = useRef<TabNavigation | null>(null);
  const startX = useRef<number | null>(null);
  const multipleTouches = useRef(false);
  const [dragX] = useState(() => new Animated.Value(0));

  const panResponder = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs -- PanResponder callbacks only execute on native touch events.
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: (event) => {
          if (locked) return false;
          startX.current = event.nativeEvent.pageX;
          multipleTouches.current = event.nativeEvent.touches.length > 1;
          return false;
        },
        onMoveShouldSetPanResponder: (_evt, gesture) => {
          if (locked || multipleTouches.current || gesture.numberActiveTouches !== 1) return false;
          const originX = startX.current ?? gesture.x0;
          if (originX <= SWIPE_EDGE_GUARD) return false;
          return Math.abs(gesture.dx) > 16 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.6;
        },
        onPanResponderStart: (_evt, gesture) => {
          if (gesture.numberActiveTouches > 1) multipleTouches.current = true;
        },
        onPanResponderMove: (_evt, gesture) => {
          if (locked || multipleTouches.current) return;
          const clamped = Math.max(-120, Math.min(120, gesture.dx));
          dragX.setValue(clamped);
        },
        onPanResponderRelease: (_evt, gesture) => {
          const { dx, vx } = gesture;
          const swipedLeft = dx < -SWIPE_MIN_DX || (vx < -SWIPE_VELOCITY_THRESHOLD && dx < -SWIPE_VELOCITY_MIN_DX);
          const swipedRight = dx > SWIPE_MIN_DX || (vx > SWIPE_VELOCITY_THRESHOLD && dx > SWIPE_VELOCITY_MIN_DX);

          Animated.timing(dragX, {
            toValue: 0,
            duration: 240,
            easing: SILKY_EASING,
            useNativeDriver: true,
          }).start();

          if (locked || multipleTouches.current) return;
          const direction: SwipeDirection | null = swipedLeft ? 'next' : swipedRight ? 'previous' : null;
          if (direction && controllerRef.current) {
            Keyboard.dismiss();
            navigateAdjacentTab(controllerRef.current, direction);
          }
        },
        onPanResponderTerminationRequest: () => true,
        onPanResponderTerminate: () => {
          Animated.timing(dragX, {
            toValue: 0,
            duration: 220,
            easing: SILKY_EASING,
            useNativeDriver: true,
          }).start();
        },
      }),
    [dragX, locked],
  );

  const dragTranslateX = dragX.interpolate({
    inputRange: [-120, 0, 120],
    outputRange: [-34, 0, 34],
  });
  const dragScale = dragX.interpolate({
    inputRange: [-120, 0, 120],
    outputRange: [0.93, 1, 0.93],
  });

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        transitionSpec: {
          animation: 'timing',
          config: {
            duration: 420,
            easing: SILKY_EASING,
          },
        },
        sceneStyleInterpolator: ({ current }) => ({
          sceneStyle: {
            opacity: current.progress.interpolate({
              inputRange: [-1, 0, 1],
              outputRange: [0.25, 1, 0.25],
            }),
            transform: [
              { perspective: 1100 },
              {
                translateX: Animated.add(
                  current.progress.interpolate({
                    inputRange: [-1, 0, 1],
                    outputRange: [-130, 0, 130],
                  }),
                  dragTranslateX,
                ),
              },
              {
                rotateY: current.progress.interpolate({
                  inputRange: [-1, 0, 1],
                  outputRange: ['-26deg', '0deg', '26deg'],
                }),
              },
              {
                scale: Animated.multiply(
                  current.progress.interpolate({
                    inputRange: [-1, 0, 1],
                    outputRange: [0.82, 1, 0.82],
                  }),
                  dragScale,
                ),
              },
            ],
          },
        }),
      }}
      screenLayout={({ children }) => (
        <View style={styles.container} {...panResponder.panHandlers}>
          {children}
        </View>
      )}
      tabBar={(props) => <TabGestureBar {...props} controllerRef={controllerRef} />}
    >
      <Tabs.Screen name="home" options={{ title: 'Trang chủ' }} />
      <Tabs.Screen name="catalog" options={{ title: 'Tra cứu' }} />
      <Tabs.Screen name="diagnosis" options={{ title: 'Chẩn đoán' }} />
      <Tabs.Screen name="history" options={{ title: 'Lịch sử' }} />
      <Tabs.Screen name="account" options={{ title: 'Tài khoản' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
