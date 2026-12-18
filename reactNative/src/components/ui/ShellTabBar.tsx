import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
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

// Matches Figma "Tomato Glass" navigation bar (node 78:852, 390x82).
const TAB_HEIGHT = 74;
const BAR_TOP_OFFSET = 4;
const BAR_MIN_BOTTOM = 4;
const ACTIVE_BADGE_SIZE = 46;
const IDLE_BADGE_SIZE = 18;
const ICON_SIZE = 22;
const IDLE_ICON_TOP = 9;
const ACTIVE_ICON_TOP = -4;
const ICON_LIFT_Y = ACTIVE_ICON_TOP - IDLE_ICON_TOP; // -13
// Center the 46px badge at the idle icon center (top 9 + 11 = 20 => top -3); lifting -13 moves top to -16.
const BADGE_BASE_TOP = IDLE_ICON_TOP + ICON_SIZE / 2 - ACTIVE_BADGE_SIZE / 2;
const IDLE_BADGE_SCALE = IDLE_BADGE_SIZE / ACTIVE_BADGE_SIZE;
const LABEL_TOP = 42;
const TRANSITION_MS = 280;
const TRANSITION_EASING = Easing.bezier(0.22, 1, 0.36, 1);

const NAV_COLORS = {
  barBg: '#eeece8',
  activeBadge: '#ff7d5c',
  badgeShadow: '#2b1c1a',
  ink: '#262629',
} as const;

interface NavTabItemProps {
  routeName: string;
  label: string;
  focused: boolean;
  icon?: ImageSourcePropType;
  onPress: () => void;
  onLongPress: () => void;
}

function NavTabItem({ routeName, label, focused, icon, onPress, onLongPress }: NavTabItemProps) {
  const [progress] = useState(() => new Animated.Value(focused ? 1 : 0));
  const [pressScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: focused ? 1 : 0,
      duration: TRANSITION_MS,
      easing: TRANSITION_EASING,
      useNativeDriver: true,
    }).start();
  }, [focused, progress]);

  function handlePressIn() {
    Animated.timing(pressScale, {
      toValue: 0.92,
      duration: 90,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }

  function handlePressOut() {
    Animated.spring(pressScale, {
      toValue: 1,
      tension: 240,
      friction: 10,
      useNativeDriver: true,
    }).start();
  }

  const liftY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, ICON_LIFT_Y],
  });
  const badgeScale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [IDLE_BADGE_SCALE, 1],
  });

  return (
    <Pressable
      testID={`tab-${routeName}`}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={styles.tab}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.activeBadge,
          {
            opacity: progress,
            transform: [{ translateY: liftY }, { scale: Animated.multiply(badgeScale, pressScale) }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.iconSlot,
          { transform: [{ translateY: liftY }, { scale: pressScale }] },
        ]}
      >
        {icon && (
          <Image
            source={icon}
            accessible={false}
            style={styles.icon}
          />
        )}
      </Animated.View>
      <Text
        numberOfLines={1}
        style={[styles.label, focused ? styles.labelActive : styles.labelIdle]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Bottom tab bar implementing the Tomato Glass Figma navigation (node 78:852). */
export function ShellTabBar({ state, descriptors, navigation, emitter, navigateToTab }: ShellTabBarProps) {
  const insets = useSafeAreaInsets();
  const paddingBottom = Math.max(insets.bottom, BAR_MIN_BOTTOM);
  const emitTabEvent = navigation?.emit ?? emitter?.emit;

  return (
    <View testID="shell-tab-bar" style={[styles.container, { paddingBottom }]}>
      <View accessibilityRole="tablist" style={styles.bar}>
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
            <NavTabItem
              key={route.key}
              routeName={route.name}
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
    backgroundColor: NAV_COLORS.barBg,
    paddingTop: BAR_TOP_OFFSET,
    overflow: 'visible',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    height: TAB_HEIGHT,
    overflow: 'visible',
  },
  tab: {
    flex: 1,
    minWidth: theme.layout.touchMin,
    height: TAB_HEIGHT,
    alignItems: 'center',
    overflow: 'visible',
  },
  activeBadge: {
    position: 'absolute',
    top: BADGE_BASE_TOP,
    width: ACTIVE_BADGE_SIZE,
    height: ACTIVE_BADGE_SIZE,
    borderRadius: ACTIVE_BADGE_SIZE / 2,
    backgroundColor: NAV_COLORS.activeBadge,
    shadowColor: NAV_COLORS.badgeShadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  iconSlot: {
    position: 'absolute',
    top: IDLE_ICON_TOP,
    width: ICON_SIZE,
    height: ICON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    tintColor: NAV_COLORS.ink,
  },
  label: {
    position: 'absolute',
    top: LABEL_TOP,
    left: 0,
    right: 0,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    color: NAV_COLORS.ink,
  },
  labelActive: {
    fontWeight: '700',
  },
  labelIdle: {
    fontWeight: '500',
  },
});
