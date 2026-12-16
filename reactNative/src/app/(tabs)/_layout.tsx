import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Keyboard,
  PanResponder,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  createStandardRouterNavigator,
  TabRouter,
  type NavigatorContentProps,
  type StandardNavigatorEventMapBase,
} from 'expo-router';

import { ShellTabBar, type ShellTabBarProps } from '@/components/ui/ShellTabBar';
import { useTabsSwipeLock } from '@/features/notifications/TabsSwipeLockContext';
import { theme } from '@/theme/tokens';

const SWIPE_EDGE_GUARD = 24;
const CLAIM_DX = 14;
const HORIZONTAL_RATIO = 1.5;
const COMMIT_PROGRESS = 0.25;
const COMMIT_VELOCITY = 0.3;
const COMMIT_VELOCITY_MIN_DX = 24;
const RUBBER_BAND = 0.28;
const IOS_EASING = Easing.bezier(0.22, 1, 0.36, 1);
const TAB_ORDER = ['home', 'catalog', 'diagnosis', 'history', 'account'] as const;

function tabRank(name: string) {
  const rank = TAB_ORDER.indexOf(name as (typeof TAB_ORDER)[number]);
  return rank === -1 ? TAB_ORDER.length : rank;
}

interface SwipeableTabOptions {
  title?: string;
}

type SwipeableTabEvents = StandardNavigatorEventMapBase & {
  tabPress: { data: undefined; canPreventDefault: true };
  tabLongPress: { data: undefined; canPreventDefault: false };
};

interface SwipeableTabCreateProps {
  preload: (name: string) => void;
}

type SwipeableTabsContentProps = NavigatorContentProps<
  SwipeableTabOptions,
  SwipeableTabEvents,
  object,
  SwipeableTabCreateProps
>;

function isRealRoute(route: { key: string; name: string }) {
  return route.key !== route.name;
}

function SwipeableTabsContent({ state, descriptors, actions, emitter, preload }: SwipeableTabsContentProps) {
  const { locked } = useTabsSwipeLock();
  const { width: rawWidth } = useWindowDimensions();
  const width = Math.max(rawWidth, 1);
  const maxIndex = Math.max(state.routes.length - 1, 0);

  const [position] = useState(() => new Animated.Value(state.index));
  const [motionEnabled, setMotionEnabled] = useState(true);

  const isDraggingRef = useRef(false);
  const startXRef = useRef<number | null>(null);
  const multipleTouchesRef = useRef(false);

  const latestRef = useRef({
    locked,
    width,
    index: state.index,
    maxIndex,
    routes: state.routes,
    motionEnabled,
    actions,
  });
  useLayoutEffect(() => {
    latestRef.current = {
      locked,
      width,
      index: state.index,
      maxIndex,
      routes: state.routes,
      motionEnabled,
      actions,
    };
  }, [actions, locked, maxIndex, motionEnabled, state.index, state.routes, width]);

  useEffect(() => {
    let active = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) => {
      setMotionEnabled(!reduced);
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
  }, []);

  // Preload immediate neighbor tabs so the next/previous screen is live on the first drag pixel.
  useEffect(() => {
    for (const offset of [-1, 1]) {
      const neighbor = state.routes[state.index + offset];
      if (neighbor && !isRealRoute(neighbor)) {
        preload(neighbor.name);
      }
    }
  }, [preload, state.index, state.routes]);

  useEffect(() => {
    if (isDraggingRef.current) return;
    if (!motionEnabled) {
      position.stopAnimation();
      position.setValue(state.index);
      return;
    }
    Animated.timing(position, {
      toValue: state.index,
      duration: 280,
      easing: IOS_EASING,
      useNativeDriver: true,
    }).start();
  }, [motionEnabled, position, state.index]);

  const panHandlers = useMemo(() => {
    function settleTo(targetIndex: number) {
      const current = latestRef.current;
      isDraggingRef.current = false;
      if (!current.motionEnabled) {
        position.setValue(targetIndex);
        return;
      }
      Animated.timing(position, {
        toValue: targetIndex,
        duration: 260,
        easing: IOS_EASING,
        useNativeDriver: true,
      }).start();
    }

    // eslint-disable-next-line react-hooks/refs -- PanResponder callbacks only run on native touch events.
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: (event) => {
        if (latestRef.current.locked) return false;
        startXRef.current = event.nativeEvent.pageX;
        multipleTouchesRef.current = event.nativeEvent.touches.length > 1;
        return false;
      },
      onMoveShouldSetPanResponder: (_event, gesture) => {
        const current = latestRef.current;
        if (current.locked || multipleTouchesRef.current || gesture.numberActiveTouches !== 1) return false;
        const originX = startXRef.current ?? gesture.x0;
        if (originX <= SWIPE_EDGE_GUARD) return false;
        return Math.abs(gesture.dx) >= CLAIM_DX && Math.abs(gesture.dx) > Math.abs(gesture.dy) * HORIZONTAL_RATIO;
      },
      onPanResponderGrant: () => {
        isDraggingRef.current = true;
        position.stopAnimation();
      },
      onPanResponderStart: (_event, gesture) => {
        if (gesture.numberActiveTouches > 1) multipleTouchesRef.current = true;
      },
      onPanResponderMove: (_event, gesture) => {
        const current = latestRef.current;
        if (current.locked || multipleTouchesRef.current) return;
        const rawPos = current.index - gesture.dx / current.width;
        let nextPos = rawPos;
        if (rawPos < 0) {
          nextPos = rawPos * RUBBER_BAND;
        } else if (rawPos > current.maxIndex) {
          nextPos = current.maxIndex + (rawPos - current.maxIndex) * RUBBER_BAND;
        }
        position.setValue(nextPos);
      },
      onPanResponderRelease: (_event, gesture) => {
        const current = latestRef.current;
        if (current.locked || multipleTouchesRef.current) {
          settleTo(current.index);
          return;
        }
        const { dx, vx } = gesture;
        const goNext = dx <= -current.width * COMMIT_PROGRESS || (vx <= -COMMIT_VELOCITY && dx <= -COMMIT_VELOCITY_MIN_DX);
        const goPrev = dx >= current.width * COMMIT_PROGRESS || (vx >= COMMIT_VELOCITY && dx >= COMMIT_VELOCITY_MIN_DX);
        let targetIndex = current.index;
        if (goNext && current.index < current.maxIndex) {
          targetIndex = current.index + 1;
        } else if (goPrev && current.index > 0) {
          targetIndex = current.index - 1;
        }
        settleTo(targetIndex);
        if (targetIndex !== current.index) {
          Keyboard.dismiss();
          const targetRoute = current.routes[targetIndex];
          if (targetRoute) current.actions.navigate(targetRoute.name);
        }
      },
      onPanResponderTerminationRequest: () => true,
      onPanResponderTerminate: () => {
        settleTo(latestRef.current.index);
      },
    }).panHandlers;
  }, [position]);

  const tabBarNavigation = useMemo<NonNullable<ShellTabBarProps['navigation']>>(() => ({
    emit: (event) => {
      if (event.type === 'tabPress') {
        const result = emitter.emit({ type: 'tabPress', target: event.target, canPreventDefault: true });
        return { defaultPrevented: result.defaultPrevented };
      }
      emitter.emit({ type: 'tabLongPress', target: event.target });
      return {};
    },
    navigate: (name) => {
      actions.navigate(name);
    },
  }), [actions, emitter]);

  const trackTranslateX = maxIndex > 0
    ? position.interpolate({
        inputRange: [0, maxIndex],
        outputRange: [0, -maxIndex * width],
      })
    : 0;

  return (
    <View style={styles.root}>
      <View style={styles.viewport} {...panHandlers}>
        <Animated.View
          style={[
            styles.track,
            {
              width: width * Math.max(state.routes.length, 1),
              transform: [{ translateX: trackTranslateX }],
            },
          ]}
        >
          {state.routes.map((route, index) => {
            const descriptor = descriptors[route.key];
            const isFocused = index === state.index;
            const pageCardStyle = motionEnabled && maxIndex > 0
              ? {
                  opacity: position.interpolate({
                    inputRange: [index - 1, index, index + 1],
                    outputRange: [0.76, 1, 0.76],
                    extrapolate: 'clamp',
                  }),
                  transform: [
                    { perspective: 1200 },
                    {
                      rotateY: position.interpolate({
                        inputRange: [index - 1, index, index + 1],
                        outputRange: ['16deg', '0deg', '-16deg'],
                        extrapolate: 'clamp',
                      }),
                    },
                    {
                      scale: position.interpolate({
                        inputRange: [index - 1, index, index + 1],
                        outputRange: [0.93, 1, 0.93],
                        extrapolate: 'clamp',
                      }),
                    },
                  ],
                }
              : undefined;
            return (
              <Animated.View
                key={route.name}
                style={[styles.page, { width }, pageCardStyle]}
                pointerEvents={isFocused ? 'auto' : 'none'}
              >
                {isRealRoute(route) && descriptor ? descriptor.render() : null}
              </Animated.View>
            );
          })}
        </Animated.View>
      </View>
      <ShellTabBar state={state} descriptors={descriptors} navigation={tabBarNavigation} />
    </View>
  );
}

const SwipeableTabs = createStandardRouterNavigator(SwipeableTabsContent, TabRouter, {
  createProps: ({ dispatch }) => ({
    preload: (name: string) => dispatch({ type: 'PRELOAD', payload: { name } }),
  }),
  processDescriptors: (descriptors, state, describe) => {
    const missing = state.routeNames.filter((name) => !state.routes.some((route) => route.name === name));
    if (missing.length === 0) return descriptors;
    const next = { ...descriptors };
    for (const name of missing) {
      next[name] = describe({ key: undefined as unknown as string, name });
    }
    return next;
  },
  processState: (state, descriptors) => {
    const focusedKey = state.routes[state.index]?.key;
    const orderedNames = [...state.routeNames].sort((a, b) => tabRank(a) - tabRank(b));
    const routes = orderedNames.map((name) => {
      const existing = state.routes.find((route) => route.name === name);
      if (existing) return existing;
      const descriptor = descriptors[name];
      return {
        ...(descriptor?.route ?? { name }),
        key: name,
        name,
      };
    });
    const index = focusedKey ? Math.max(0, routes.findIndex((route) => route.key === focusedKey)) : 0;
    return {
      ...state,
      routes,
      index,
    };
  },
});

export default function TabsLayout() {
  return (
    <SwipeableTabs>
      <SwipeableTabs.Screen name="home" options={{ title: 'Trang chủ' }} />
      <SwipeableTabs.Screen name="catalog" options={{ title: 'Tra cứu' }} />
      <SwipeableTabs.Screen name="diagnosis" options={{ title: 'Chẩn đoán' }} />
      <SwipeableTabs.Screen name="history" options={{ title: 'Lịch sử' }} />
      <SwipeableTabs.Screen name="account" options={{ title: 'Tài khoản' }} />
    </SwipeableTabs>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  viewport: {
    flex: 1,
    overflow: 'hidden',
  },
  track: {
    flex: 1,
    flexDirection: 'row',
  },
  page: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
});
