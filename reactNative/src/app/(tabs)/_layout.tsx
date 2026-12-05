import { router, Tabs, usePathname } from 'expo-router';
import { useMemo } from 'react';
import { Easing, PanResponder, StyleSheet, View } from 'react-native';

import { ShellTabBar, type ShellTabBarProps } from '@/components/ui/ShellTabBar';

const TAB_ROUTES = ['home', 'catalog', 'diagnosis', 'history', 'account'] as const;
const SWIPE_MIN_DX = 48;
const SWIPE_VELOCITY_THRESHOLD = 0.35;
const SWIPE_VELOCITY_MIN_DX = 24;
const SILKY_EASING = Easing.bezier(0.22, 1, 0.36, 1);

function resolveTabIndex(pathname: string): number {
  const segment = pathname.split('/').filter(Boolean).pop() ?? 'home';
  const idx = TAB_ROUTES.indexOf(segment as (typeof TAB_ROUTES)[number]);
  return idx >= 0 ? idx : 0;
}

export default function TabsLayout() {
  const pathname = usePathname();
  const activeIndex = resolveTabIndex(pathname);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dx) > 20 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
        onPanResponderRelease: (_evt, gesture) => {
          const { dx, vx } = gesture;
          const swipedLeft = dx < -SWIPE_MIN_DX || (vx < -SWIPE_VELOCITY_THRESHOLD && dx < -SWIPE_VELOCITY_MIN_DX);
          const swipedRight = dx > SWIPE_MIN_DX || (vx > SWIPE_VELOCITY_THRESHOLD && dx > SWIPE_VELOCITY_MIN_DX);

          if (swipedLeft && activeIndex < TAB_ROUTES.length - 1) {
            router.navigate(`/(tabs)/${TAB_ROUTES[activeIndex + 1]}`);
          } else if (swipedRight && activeIndex > 0) {
            router.navigate(`/(tabs)/${TAB_ROUTES[activeIndex - 1]}`);
          }
        },
      }),
    [activeIndex],
  );

  return (
    <View style={styles.container} {...panResponder.panHandlers}>
      <Tabs
        screenOptions={{
          headerShown: false,
          transitionSpec: {
            animation: 'timing',
            config: {
              duration: 280,
              easing: SILKY_EASING,
            },
          },
          sceneStyleInterpolator: ({ current }) => ({
            sceneStyle: {
              transform: [
                {
                  translateX: current.progress.interpolate({
                    inputRange: [-1, 0, 1],
                    outputRange: [-28, 0, 28],
                  }),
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
