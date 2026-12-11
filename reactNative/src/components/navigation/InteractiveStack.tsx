import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  Keyboard,
  PanResponder,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  createStandardRouterNavigator,
  StackRouter,
  type NavigatorContentProps,
  type StandardNavigatorEventMapBase,
} from 'expo-router';

import { theme } from '@/theme/tokens';

const IOS_EASING = Easing.bezier(0.22, 1, 0.36, 1);
const EDGE_CAPTURE_WIDTH = 28;
const CLAIM_DX = 14;
const HORIZONTAL_RATIO = 1.5;
const DISMISS_PROGRESS = 0.32;
const DISMISS_VELOCITY = 0.35;
const DISMISS_VELOCITY_MIN_DX = 36;
const PARALLAX_RATIO = 0.28;
const SCRIM_MAX_OPACITY = 0.14;

const customBackRoutes = new Set(['index', 'login', 'account-settings', 'account-deletion', 'diagnosis/analyzing']);
const edgeOnlyBackRoutes = new Set(['(tabs)', 'home', 'account']);

export interface InteractiveStackOptions {
  headerShown?: boolean;
  gestureEnabled?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

interface InteractiveStackCreateProps {
  isRemovalPrevented: (key: string) => boolean;
}

type InteractiveStackContentProps = NavigatorContentProps<
  InteractiveStackOptions,
  StandardNavigatorEventMapBase,
  object,
  InteractiveStackCreateProps
>;

type StackRoute = InteractiveStackContentProps['state']['routes'][number];
type StackDescriptor = InteractiveStackContentProps['descriptors'][string];

interface ExitingEntry {
  route: StackRoute;
  descriptor: StackDescriptor;
}

interface SceneAnim {
  translateX: Animated.Value;
  scrim: Animated.Value;
}

function InteractiveStackContent({
  state,
  descriptors,
  actions,
  isRemovalPrevented,
}: InteractiveStackContentProps) {
  const { width: rawWidth } = useWindowDimensions();
  const width = Math.max(rawWidth, 1);
  const [motionEnabled, setMotionEnabled] = useState(true);
  const [sceneAnims] = useState(() => new Map<string, SceneAnim>());
  const [exiting, setExiting] = useState<ExitingEntry | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [tracked, setTracked] = useState(() => ({
    routes: state.routes,
    descriptors,
  }));

  // Detect programmatic pop (e.g. header `←` arrow) synchronously during render so the popped
  // screen stays mounted at the same key while sliding + flipping off to the right.
  if (state.routes !== tracked.routes) {
    const popped = state.routes.length < tracked.routes.length
      ? tracked.routes[tracked.routes.length - 1]
      : null;
    if (popped && popped.key !== dismissedKey && motionEnabled) {
      const poppedDescriptor = tracked.descriptors[popped.key];
      if (poppedDescriptor) {
        setExiting({ route: popped, descriptor: poppedDescriptor });
      }
    } else if (popped && popped.key === dismissedKey) {
      setDismissedKey(null);
      if (exiting) setExiting(null);
    } else if (state.routes.length > tracked.routes.length && exiting) {
      setExiting(null);
    }
    setTracked({ routes: state.routes, descriptors });
  } else if (descriptors !== tracked.descriptors) {
    setTracked({ routes: state.routes, descriptors });
  }

  function getSceneAnim(key: string): SceneAnim {
    let anim = sceneAnims.get(key);
    if (!anim) {
      anim = {
        translateX: new Animated.Value(0),
        scrim: new Animated.Value(0),
      };
      sceneAnims.set(key, anim);
    }
    return anim;
  }

  const displayedRoutes = useMemo(
    () => (exiting && !state.routes.some((r) => r.key === exiting.route.key)
      ? [...state.routes, exiting.route]
      : state.routes),
    [exiting, state.routes],
  );

  const topIndex = displayedRoutes.length - 1;
  const topRoute = displayedRoutes[topIndex];
  const prevRoute = topIndex > 0 ? displayedRoutes[topIndex - 1] : null;
  const isExitingTop = Boolean(exiting && topRoute?.key === exiting.route.key);
  const topDescriptor = topRoute
    ? (isExitingTop ? exiting?.descriptor : descriptors[topRoute.key])
    : undefined;

  for (const route of displayedRoutes) {
    getSceneAnim(route.key);
  }

  const prevActiveTopKeyRef = useRef(state.routes[state.index]?.key ?? null);
  const prevActiveLengthRef = useRef(state.routes.length);
  const dismissingRef = useRef(false);
  const startXRef = useRef<number | null>(null);
  const multipleTouchesRef = useRef(false);

  const canSwipeBack = Boolean(
    !isExitingTop
    && state.routes.length > 1
    && topRoute
    && topDescriptor?.options.gestureEnabled !== false
    && !customBackRoutes.has(topRoute.name)
    && !isRemovalPrevented(topRoute.key),
  );
  const edgeOnly = Boolean(topRoute && edgeOnlyBackRoutes.has(topRoute.name));

  const latestRef = useRef({
    canSwipeBack,
    edgeOnly,
    width,
    motionEnabled,
    actions,
    topKey: topRoute?.key ?? null,
    prevKey: prevRoute?.key ?? null,
  });
  useLayoutEffect(() => {
    latestRef.current = {
      canSwipeBack,
      edgeOnly,
      width,
      motionEnabled,
      actions,
      topKey: topRoute?.key ?? null,
      prevKey: prevRoute?.key ?? null,
    };
  }, [actions, canSwipeBack, edgeOnly, motionEnabled, prevRoute?.key, topRoute?.key, width]);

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

  // Prune animated entries for routes no longer rendered.
  useEffect(() => {
    const activeKeys = new Set(displayedRoutes.map((route) => route.key));
    for (const key of sceneAnims.keys()) {
      if (!activeKeys.has(key)) {
        sceneAnims.delete(key);
      }
    }
  }, [displayedRoutes, sceneAnims]);

  // Animate programmatic pop (header `←` button): slide + gently flip the exiting screen off to the right.
  useLayoutEffect(() => {
    if (!exiting) return undefined;
    const exitAnim = sceneAnims.get(exiting.route.key);
    const underRoute = state.routes[state.index];
    const underAnim = underRoute ? sceneAnims.get(underRoute.key) : undefined;
    let cancelled = false;
    if (!exitAnim || !motionEnabled) {
      underAnim?.translateX.setValue(0);
      underAnim?.scrim.setValue(0);
      const frame = requestAnimationFrame(() => {
        if (!cancelled) setExiting(null);
      });
      return () => {
        cancelled = true;
        cancelAnimationFrame(frame);
      };
    }
    exitAnim.translateX.stopAnimation();
    exitAnim.scrim.stopAnimation();
    const anims: Animated.CompositeAnimation[] = [
      Animated.timing(exitAnim.translateX, {
        toValue: width,
        duration: 260,
        easing: IOS_EASING,
        useNativeDriver: true,
      }),
    ];
    if (underAnim) {
      underAnim.translateX.stopAnimation();
      underAnim.scrim.stopAnimation();
      anims.push(
        Animated.timing(underAnim.translateX, {
          toValue: 0,
          duration: 260,
          easing: IOS_EASING,
          useNativeDriver: true,
        }),
        Animated.timing(underAnim.scrim, {
          toValue: 0,
          duration: 260,
          easing: IOS_EASING,
          useNativeDriver: true,
        }),
      );
    }
    Animated.parallel(anims).start(({ finished }) => {
      if (!cancelled && finished) {
        underAnim?.translateX.setValue(0);
        underAnim?.scrim.setValue(0);
        setExiting(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [exiting, motionEnabled, sceneAnims, state.index, state.routes, width]);

  // Animate push transitions and keep resting screens aligned at 0.
  useLayoutEffect(() => {
    const activeTopRoute = state.routes[state.index];
    const activePrevRoute = state.index > 0 ? state.routes[state.index - 1] : null;
    const currentKey = activeTopRoute?.key ?? null;
    const currentLength = state.routes.length;
    if (currentKey === prevActiveTopKeyRef.current) {
      prevActiveLengthRef.current = currentLength;
      return;
    }

    const pushed = currentLength > prevActiveLengthRef.current;
    prevActiveTopKeyRef.current = currentKey;
    prevActiveLengthRef.current = currentLength;
    dismissingRef.current = false;

    const activeTopAnim = currentKey ? sceneAnims.get(currentKey) : undefined;
    const activePrevAnim = activePrevRoute ? sceneAnims.get(activePrevRoute.key) : undefined;

    if (pushed && activeTopAnim) {
      activeTopAnim.translateX.stopAnimation();
      activeTopAnim.scrim.stopAnimation();
      activeTopAnim.scrim.setValue(0);
      if (motionEnabled) {
        activeTopAnim.translateX.setValue(width);
        const anims: Animated.CompositeAnimation[] = [
          Animated.timing(activeTopAnim.translateX, {
            toValue: 0,
            duration: 300,
            easing: IOS_EASING,
            useNativeDriver: true,
          }),
        ];
        if (activePrevAnim) {
          activePrevAnim.translateX.stopAnimation();
          activePrevAnim.scrim.stopAnimation();
          activePrevAnim.translateX.setValue(0);
          activePrevAnim.scrim.setValue(0);
          anims.push(
            Animated.timing(activePrevAnim.translateX, {
              toValue: -width * PARALLAX_RATIO,
              duration: 300,
              easing: IOS_EASING,
              useNativeDriver: true,
            }),
            Animated.timing(activePrevAnim.scrim, {
              toValue: SCRIM_MAX_OPACITY,
              duration: 300,
              easing: IOS_EASING,
              useNativeDriver: true,
            }),
          );
        }
        Animated.parallel(anims).start();
      } else {
        activeTopAnim.translateX.setValue(0);
        activePrevAnim?.translateX.setValue(0);
        activePrevAnim?.scrim.setValue(0);
      }
      return;
    }

    // When exiting is active, the exit effect above owns animating the underlay back to 0.
    if (!exiting && activeTopAnim) {
      activeTopAnim.translateX.stopAnimation();
      activeTopAnim.scrim.stopAnimation();
      activeTopAnim.translateX.setValue(0);
      activeTopAnim.scrim.setValue(0);
    }
    if (activePrevAnim) {
      activePrevAnim.translateX.stopAnimation();
      activePrevAnim.scrim.stopAnimation();
      activePrevAnim.translateX.setValue(motionEnabled ? -width * PARALLAX_RATIO : 0);
      activePrevAnim.scrim.setValue(motionEnabled ? SCRIM_MAX_OPACITY : 0);
    }
  }, [exiting, motionEnabled, sceneAnims, state.index, state.routes, width]);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      const current = latestRef.current;
      if (!current.canSwipeBack || dismissingRef.current || !current.topKey) return false;
      if (!current.motionEnabled) {
        current.actions.back();
        return true;
      }
      const topAnim = sceneAnims.get(current.topKey);
      const prevAnim = current.prevKey ? sceneAnims.get(current.prevKey) : undefined;
      if (!topAnim) {
        current.actions.back();
        return true;
      }
      const keyToDismiss = current.topKey;
      dismissingRef.current = true;
      Keyboard.dismiss();
      const anims: Animated.CompositeAnimation[] = [
        Animated.timing(topAnim.translateX, {
          toValue: current.width,
          duration: 260,
          easing: IOS_EASING,
          useNativeDriver: true,
        }),
      ];
      if (prevAnim) {
        anims.push(
          Animated.timing(prevAnim.translateX, {
            toValue: 0,
            duration: 260,
            easing: IOS_EASING,
            useNativeDriver: true,
          }),
          Animated.timing(prevAnim.scrim, {
            toValue: 0,
            duration: 260,
            easing: IOS_EASING,
            useNativeDriver: true,
          }),
        );
      }
      Animated.parallel(anims).start(({ finished }) => {
        dismissingRef.current = false;
        if (finished) {
          setDismissedKey(keyToDismiss);
          current.actions.back();
        }
      });
      return true;
    });
    return () => subscription.remove();
  }, [sceneAnims]);

  const panHandlers = useMemo(() => {
    function isHorizontalRight(dx: number, dy: number) {
      return dx >= CLAIM_DX && dx > Math.abs(dy) * HORIZONTAL_RATIO;
    }

    function snapBack() {
      const current = latestRef.current;
      const topAnim = current.topKey ? sceneAnims.get(current.topKey) : undefined;
      const prevAnim = current.prevKey ? sceneAnims.get(current.prevKey) : undefined;
      const anims: Animated.CompositeAnimation[] = [];
      if (topAnim) {
        anims.push(
          Animated.timing(topAnim.translateX, {
            toValue: 0,
            duration: 220,
            easing: IOS_EASING,
            useNativeDriver: true,
          }),
        );
      }
      if (prevAnim) {
        anims.push(
          Animated.timing(prevAnim.translateX, {
            toValue: current.motionEnabled ? -current.width * PARALLAX_RATIO : 0,
            duration: 220,
            easing: IOS_EASING,
            useNativeDriver: true,
          }),
          Animated.timing(prevAnim.scrim, {
            toValue: current.motionEnabled ? SCRIM_MAX_OPACITY : 0,
            duration: 220,
            easing: IOS_EASING,
            useNativeDriver: true,
          }),
        );
      }
      if (anims.length > 0) Animated.parallel(anims).start();
    }

    // eslint-disable-next-line react-hooks/refs -- PanResponder callbacks only run on native touch events.
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: (event) => {
        startXRef.current = event.nativeEvent.pageX;
        multipleTouchesRef.current = event.nativeEvent.touches.length > 1;
        return false;
      },
      onMoveShouldSetPanResponderCapture: (_event, gesture) => {
        const current = latestRef.current;
        if (!current.canSwipeBack || dismissingRef.current || multipleTouchesRef.current || gesture.numberActiveTouches !== 1) {
          return false;
        }
        const originX = startXRef.current ?? gesture.x0;
        if (originX > EDGE_CAPTURE_WIDTH) return false;
        return isHorizontalRight(gesture.dx, gesture.dy);
      },
      onMoveShouldSetPanResponder: (_event, gesture) => {
        const current = latestRef.current;
        if (!current.canSwipeBack || dismissingRef.current || multipleTouchesRef.current || gesture.numberActiveTouches !== 1) {
          return false;
        }
        const originX = startXRef.current ?? gesture.x0;
        if (current.edgeOnly && originX > EDGE_CAPTURE_WIDTH) return false;
        return isHorizontalRight(gesture.dx, gesture.dy);
      },
      onPanResponderGrant: () => {
        const current = latestRef.current;
        if (current.topKey) sceneAnims.get(current.topKey)?.translateX.stopAnimation();
        if (current.prevKey) {
          const prevAnim = sceneAnims.get(current.prevKey);
          prevAnim?.translateX.stopAnimation();
          prevAnim?.scrim.stopAnimation();
        }
      },
      onPanResponderStart: (_event, gesture) => {
        if (gesture.numberActiveTouches > 1) multipleTouchesRef.current = true;
      },
      onPanResponderMove: (_event, gesture) => {
        const current = latestRef.current;
        if (!current.canSwipeBack || dismissingRef.current || multipleTouchesRef.current || !current.topKey) return;
        const clampedDx = Math.max(0, Math.min(current.width, gesture.dx));
        const ratio = clampedDx / current.width;
        const topAnim = sceneAnims.get(current.topKey);
        const prevAnim = current.prevKey ? sceneAnims.get(current.prevKey) : undefined;
        topAnim?.translateX.setValue(clampedDx);
        if (prevAnim && current.motionEnabled) {
          prevAnim.translateX.setValue(-current.width * PARALLAX_RATIO * (1 - ratio));
          prevAnim.scrim.setValue(SCRIM_MAX_OPACITY * (1 - ratio));
        }
      },
      onPanResponderRelease: (_event, gesture) => {
        const current = latestRef.current;
        if (!current.canSwipeBack || dismissingRef.current || multipleTouchesRef.current || !current.topKey) {
          snapBack();
          return;
        }
        const ratio = Math.max(0, Math.min(1, gesture.dx / current.width));
        const shouldDismiss = ratio >= DISMISS_PROGRESS || (gesture.vx >= DISMISS_VELOCITY && gesture.dx >= DISMISS_VELOCITY_MIN_DX);
        if (!shouldDismiss) {
          snapBack();
          return;
        }
        const topAnim = sceneAnims.get(current.topKey);
        const prevAnim = current.prevKey ? sceneAnims.get(current.prevKey) : undefined;
        const keyToDismiss = current.topKey;
        dismissingRef.current = true;
        Keyboard.dismiss();
        if (!current.motionEnabled || !topAnim) {
          dismissingRef.current = false;
          prevAnim?.translateX.setValue(0);
          prevAnim?.scrim.setValue(0);
          setDismissedKey(keyToDismiss);
          current.actions.back();
          return;
        }
        const duration = Math.max(110, Math.min(240, Math.round((1 - ratio) * 260)));
        const anims: Animated.CompositeAnimation[] = [
          Animated.timing(topAnim.translateX, {
            toValue: current.width,
            duration,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ];
        if (prevAnim) {
          anims.push(
            Animated.timing(prevAnim.translateX, {
              toValue: 0,
              duration,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(prevAnim.scrim, {
              toValue: 0,
              duration,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          );
        }
        Animated.parallel(anims).start(({ finished }) => {
          dismissingRef.current = false;
          if (finished) {
            setDismissedKey(keyToDismiss);
            current.actions.back();
          }
        });
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => {
        if (!dismissingRef.current) snapBack();
      },
    }).panHandlers;
  }, [sceneAnims]);

  return (
    <View style={styles.root}>
      {displayedRoutes.map((route, index) => {
        const isExitingRoute = Boolean(exiting && route.key === exiting.route.key);
        const descriptor = isExitingRoute ? exiting?.descriptor : descriptors[route.key];
        if (!descriptor) return null;
        const isTop = index === topIndex;
        const isPrev = index === topIndex - 1;
        const sceneBg = descriptor.options.contentStyle;
        const anim = getSceneAnim(route.key);

        const cardTransform = motionEnabled
          ? [
              { perspective: 1200 },
              { translateX: anim.translateX },
              {
                rotateY: anim.translateX.interpolate({
                  inputRange: [-width * PARALLAX_RATIO, 0, width],
                  outputRange: ['-8deg', '0deg', '12deg'],
                  extrapolate: 'clamp',
                }),
              },
              {
                scale: anim.translateX.interpolate({
                  inputRange: [-width * PARALLAX_RATIO, 0, width],
                  outputRange: [0.95, 1, 0.94],
                  extrapolate: 'clamp',
                }),
              },
            ]
          : [{ translateX: anim.translateX }];

        return (
          <Animated.View
            key={route.key}
            pointerEvents={isTop && !isExitingRoute ? 'auto' : 'none'}
            style={[
              styles.scene,
              isTop && displayedRoutes.length > 1 ? styles.topCard : undefined,
              !isTop && !isPrev ? styles.hiddenScene : undefined,
              sceneBg,
              { transform: cardTransform },
            ]}
            {...(isTop && canSwipeBack ? panHandlers : undefined)}
          >
            {descriptor.render()}
            {isPrev && motionEnabled ? (
              <Animated.View
                pointerEvents="none"
                style={[styles.scrim, { opacity: anim.scrim }]}
              />
            ) : null}
          </Animated.View>
        );
      })}
    </View>
  );
}

export const InteractiveStack = createStandardRouterNavigator(InteractiveStackContent, StackRouter, {
  createProps: ({ isRemovalPrevented }) => ({ isRemovalPrevented }),
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: theme.colors.background,
  },
  scene: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: theme.colors.background,
  },
  hiddenScene: {
    opacity: 0,
  },
  topCard: {
    shadowColor: '#1C1612',
    shadowOffset: { width: -6, height: 0 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 10,
  },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#1C1612',
  },
});
