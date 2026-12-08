import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { theme } from '@/theme/tokens';

export interface ShellTabBarProps {
  state: { index: number; routes: readonly { key: string; name: string; params?: object }[] };
  descriptors: Record<string, { options: { title?: string } }>;
  navigation?: {
    emit: (event: { type: 'tabPress' | 'tabLongPress'; target: string; canPreventDefault?: boolean }) => { defaultPrevented?: boolean };
    navigate: (name: string, params?: object) => void;
  };
  emitter?: {
    emit: (event: { type: 'tabPress' | 'tabLongPress'; target: string; canPreventDefault?: boolean }) => { defaultPrevented?: boolean };
  };
  navigateToTab?: (routeKey: string) => void;
}

const tabIcons: Record<string, ImageSourcePropType> = {
  home: require('../../../assets/shell/tab-home.png'),
  catalog: require('../../../assets/shell/tab-catalog.png'),
  diagnosis: require('../../../assets/shell/tab-diagnosis.png'),
  history: require('../../../assets/shell/tab-history.png'),
  account: require('../../../assets/shell/tab-account.png'),
};

const DOCK_HEIGHT = 68;
const ORB_GROUP_SIZE = 50;
const ORB_CUTOUT_SIZE = 46;
const ORB_SIZE = 40;
const ORB_GLOW_SIZE = 48;
const ORB_TOP = -11;
// Orb center in dock coordinates: ORB_TOP (-11) + ORB_GROUP_SIZE/2 (25) = +14.
// Idle icon center in 68px dock: 34. Lift delta = 14 - 34 = -20.
const ORB_LIFT_Y = -20;
const DEFAULT_BAR_WIDTH = 358;
const TRANSITION_MS = 320;
const SILKY_EASING = Easing.bezier(0.22, 1, 0.36, 1);
const IDLE_ICON_COLOR = '#738076';
const IDLE_ICON_SCALE = 0.84;
const ACTIVE_ICON_SCALE = 0.96;

interface DockTabItemProps {
  label: string;
  focused: boolean;
  icon?: ImageSourcePropType;
  onPress: () => void;
  onLongPress: () => void;
}

function DockTabItem({ label, focused, icon, onPress, onLongPress }: DockTabItemProps) {
  const [liftY] = useState(() => new Animated.Value(focused ? ORB_LIFT_Y : 0));
  const [iconScale] = useState(() => new Animated.Value(focused ? ACTIVE_ICON_SCALE : IDLE_ICON_SCALE));

  useEffect(() => {
    Animated.timing(liftY, {
      toValue: focused ? ORB_LIFT_Y : 0,
      duration: TRANSITION_MS,
      easing: SILKY_EASING,
      useNativeDriver: true,
    }).start();

    if (focused) {
      Animated.sequence([
        Animated.timing(iconScale, {
          toValue: 0.62,
          duration: 90,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(iconScale, {
          toValue: ACTIVE_ICON_SCALE,
          tension: 260,
          friction: 9,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.timing(iconScale, {
        toValue: IDLE_ICON_SCALE,
        duration: 220,
        easing: SILKY_EASING,
        useNativeDriver: true,
      }).start();
    }
  }, [focused, liftY, iconScale]);

  function handlePressIn() {
    Animated.timing(iconScale, {
      toValue: 0.76,
      duration: 90,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }

  function handlePressOut() {
    Animated.spring(iconScale, {
      toValue: focused ? ACTIVE_ICON_SCALE : IDLE_ICON_SCALE,
      tension: 220,
      friction: 10,
      useNativeDriver: true,
    }).start();
  }

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
    >
      <Animated.View
        style={[
          styles.iconSlot,
          { transform: [{ translateY: liftY }, { scale: iconScale }] },
        ]}
      >
        {icon && (
          <Image
            source={icon}
            accessible={false}
            style={[
              styles.icon,
              { tintColor: focused ? theme.colors.onPrimary : IDLE_ICON_COLOR },
            ]}
          />
        )}
      </Animated.View>
    </Pressable>
  );
}

/** Icon-only floating dock with a silky easeOutQuint morphing active orb and zoom-pop icons. */
export function ShellTabBar({ state, descriptors, navigation, emitter, navigateToTab }: ShellTabBarProps) {
  const insets = useSafeAreaInsets();
  const paddingBottom = Math.max(insets.bottom, theme.spacing.md);
  const emitTabEvent = navigation?.emit ?? emitter?.emit;
  const routeCount = Math.max(1, state.routes.length);
  const [barWidth, setBarWidth] = useState(DEFAULT_BAR_WIDTH);
  const slotWidth = barWidth / routeCount;
  const targetOrbX = state.index * slotWidth + (slotWidth - ORB_GROUP_SIZE) / 2;
  const [orbX] = useState(() => new Animated.Value(targetOrbX));
  const [orbScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(orbX, {
        toValue: targetOrbX,
        duration: TRANSITION_MS,
        easing: SILKY_EASING,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(orbScale, {
          toValue: 0.68,
          duration: 130,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(orbScale, {
          toValue: 1,
          tension: 220,
          friction: 9,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [orbX, orbScale, targetOrbX]);

  function handleBarLayout(event: LayoutChangeEvent) {
    const nextWidth = event.nativeEvent.layout.width;
    if (nextWidth > 0 && Math.abs(nextWidth - barWidth) > 0.5) {
      setBarWidth(nextWidth);
    }
  }

  return (
    <View style={[styles.container, { paddingBottom }]} pointerEvents="box-none">
      <View
        accessibilityRole="tablist"
        onLayout={handleBarLayout}
        style={styles.bar}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.orbGroup, { transform: [{ translateX: orbX }, { scale: orbScale }] }]}
        >
          <View style={styles.orbGlow} />
          <View style={styles.orbCutout} />
          <View style={styles.orb} />
        </Animated.View>

        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const focused = state.index === index;
          const icon = tabIcons[route.name];

          function handlePress() {
            const event = emitTabEvent?.({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event?.defaultPrevented) {
              if (navigateToTab) {
                navigateToTab(route.key);
              } else {
                navigation?.navigate(route.name, route.params);
              }
            }
          }

          return (
            <DockTabItem
              key={route.key}
              label={label}
              focused={focused}
              icon={icon}
              onPress={handlePress}
              onLongPress={() => emitTabEvent?.({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: theme.colors.background,
    paddingTop: 22,
    paddingHorizontal: theme.spacing.md,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: DOCK_HEIGHT,
    backgroundColor: theme.colors.surface,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: theme.colors.border,
    shadowColor: theme.colors.text,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 6,
  },
  orbGroup: {
    position: 'absolute',
    left: 0,
    top: ORB_TOP,
    width: ORB_GROUP_SIZE,
    height: ORB_GROUP_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbGlow: {
    position: 'absolute',
    width: ORB_GLOW_SIZE,
    height: ORB_GLOW_SIZE,
    borderRadius: ORB_GLOW_SIZE / 2,
    backgroundColor: theme.colors.accent,
    opacity: 0.24,
  },
  orbCutout: {
    position: 'absolute',
    width: ORB_CUTOUT_SIZE,
    height: ORB_CUTOUT_SIZE,
    borderRadius: ORB_CUTOUT_SIZE / 2,
    backgroundColor: theme.colors.background,
  },
  orb: {
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    backgroundColor: theme.colors.primary,
    shadowColor: theme.colors.primaryPressed,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6,
  },
  tab: {
    flex: 1,
    minWidth: theme.layout.touchMin,
    height: DOCK_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPressed: { opacity: 0.84 },
  iconSlot: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: 22,
    height: 22,
  },
});
