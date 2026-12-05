import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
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

export function ShellTabBar({ state, descriptors, navigation, emitter, navigateToTab }: ShellTabBarProps) {
  const insets = useSafeAreaInsets();
  const paddingBottom = Math.max(insets.bottom, theme.spacing.lg);
  const emitTabEvent = navigation?.emit ?? emitter?.emit;

  return (
    <View style={[styles.container, { paddingBottom }]}>
      <View accessibilityRole="tablist" style={styles.bar}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const focused = state.index === index;
          const isDiagnosis = route.name === 'diagnosis';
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
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              onPress={handlePress}
              onLongPress={() => emitTabEvent?.({ type: 'tabLongPress', target: route.key })}
              style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
            >
              <View style={[
                styles.iconPill,
                isDiagnosis ? styles.diagnosisPill : focused && styles.selectedPill,
              ]}>
                {icon && <Image source={icon} accessible={false} style={styles.icon} />}
              </View>
              <Text
                style={[styles.label, (focused || isDiagnosis) ? styles.selectedLabel : styles.idleLabel]}
              >
                {label}
              </Text>
              <View style={[styles.indicator, focused && styles.indicatorActive]} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: theme.colors.surface,
    paddingTop: theme.spacing.sm,
    paddingHorizontal: theme.spacing.sm,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: theme.colors.primaryPressed,
    borderRadius: theme.radius.media,
    paddingVertical: theme.spacing.xs,
  },
  tab: {
    flex: 1,
    minWidth: theme.layout.touchMin,
    minHeight: theme.shell.tabMinHeight,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: theme.spacing.xs,
  },
  tabPressed: { opacity: 0.84 },
  iconPill: {
    width: theme.shell.tabIconWidth,
    height: theme.shell.tabIconHeight,
    borderRadius: theme.radius.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedPill: { backgroundColor: theme.colors.primary },
  diagnosisPill: {
    width: theme.shell.tabCenterIconWidth,
    backgroundColor: theme.colors.accent,
  },
  icon: {
    width: theme.shell.tabIconSize,
    height: theme.shell.tabIconSize,
  },
  label: {
    ...theme.typography.label,
    width: '100%',
    textAlign: 'center',
  },
  selectedLabel: { color: theme.colors.onPrimary },
  idleLabel: { color: theme.colors.secondary },
  indicator: {
    marginTop: 'auto',
    width: theme.shell.indicatorWidth,
    height: theme.shell.indicatorHeight,
    borderRadius: 1,
  },
  indicatorActive: { backgroundColor: theme.colors.accent },
});
