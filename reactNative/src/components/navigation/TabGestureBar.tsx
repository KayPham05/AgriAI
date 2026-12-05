import { useLayoutEffect, useMemo, type ComponentProps, type RefObject } from 'react';
import type { Tabs } from 'expo-router';

import { ShellTabBar, type ShellTabBarProps } from '@/components/ui/ShellTabBar';
import type { TabNavigation } from './gesturePolicy';

type NativeTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

export function TabGestureBar({ state, descriptors, emitter, navigateToTab, controllerRef }: NativeTabBarProps & {
  controllerRef: RefObject<TabNavigation | null>;
}) {
  const navigation = useMemo<NonNullable<ShellTabBarProps['navigation']>>(() => ({
    emit: (event) => {
      if (event.type === 'tabPress') {
        const result = emitter.emit({ type: 'tabPress', target: event.target, canPreventDefault: true });
        return { defaultPrevented: result.defaultPrevented };
      }
      emitter.emit({ type: 'tabLongPress', target: event.target });
      return {};
    },
    navigate: (name) => {
      const target = state.routes.find(route => route.name === name);
      if (target) navigateToTab(target.key);
    },
  }), [emitter, navigateToTab, state.routes]);

  useLayoutEffect(() => {
    // Expo's bar state includes unloaded tabs; a scene's getState() may not.
    const bridge = { getState: () => state, ...navigation };
    controllerRef.current = bridge;
    return () => { if (controllerRef.current === bridge) controllerRef.current = null; };
  }, [controllerRef, navigation, state]);

  return <ShellTabBar state={state} descriptors={descriptors} navigation={navigation} />;
}
