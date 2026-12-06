import { router, Tabs, usePathname } from 'expo-router';
import { useMemo, useState } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, View } from 'react-native';

import { ShellTabBar, type ShellTabBarProps } from '@/components/ui/ShellTabBar';

const TAB_ROUTES = ['home', 'catalog', 'diagnosis', 'history', 'account'] as const;
const SWIPE_MIN_DX = 44;
const SWIPE_VELOCITY_THRESHOLD = 0.3;
const SWIPE_VELOCITY_MIN_DX = 20;
const SILKY_EASING = Easing.bezier(0.16, 1, 0.3, 1);

function resolveTabIndex(pathname: string): number {
  const segment = pathname.split('/').filter(Boolean).pop() ?? 'home';
  const idx = TAB_ROUTES.indexOf(segment as (typeof TAB_ROUTES)[number]);
  return idx >= 0 ? idx : 0;
}

export default function TabsLayout() {
  const pathname = usePathname();
  const activeIndex = resolveTabIndex(pathname);
  const [dragX] = useState(() => new Animated.Value(0));

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dx) > 16 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
        onPanResponderMove: (_evt, gesture) => {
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

          if (swipedLeft && activeIndex < TAB_ROUTES.length - 1) {
            router.navigate(`/(tabs)/${TAB_ROUTES[activeIndex + 1]}`);
          } else if (swipedRight && activeIndex > 0) {
            router.navigate(`/(tabs)/${TAB_ROUTES[activeIndex - 1]}`);
          }
        },
        onPanResponderTerminate: () => {
          Animated.timing(dragX, {
            toValue: 0,
            duration: 220,
            easing: SILKY_EASING,
            useNativeDriver: true,
          }).start();
        },
      }),
    [activeIndex, dragX],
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
    <View style={styles.container} {...panResponder.panHandlers}>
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
        tabBar={(props) => <ShellTabBar {...(props as unknown as ShellTabBarProps)} />}
      >
        <Tabs.Screen name="home" options={{ title: 'Trang chủ' }} />
        <Tabs.Screen name="catalog" options={{ title: 'Tra cứu' }} />
        <Tabs.Screen name="diagnosis" options={{ title: 'Chẩn đoán' }} />
        <Tabs.Screen name="history" options={{ title: 'Lịch sử' }} />
        <Tabs.Screen name="account" options={{ title: 'Tài khoản' }} />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
