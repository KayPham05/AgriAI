import { act, render } from '@testing-library/react-native';
import React from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Keyboard,
  PanResponder,
  Platform,
  Text,
  type GestureResponderEvent,
  type PanResponderCallbacks,
  type PanResponderGestureState,
} from 'react-native';

import * as ExpoRouterMock from 'expo-router';
import TabsLayout from '@/app/(tabs)/_layout';
import { InteractiveStack } from '@/components/navigation/InteractiveStack';

type CapturedNavigator = {
  Content: React.ComponentType<Record<string, unknown>>;
  options: Record<string, (...args: unknown[]) => unknown>;
};

const mockTabBarProps: Record<string, unknown> = {};

jest.mock('expo-router', () => {
  const captured: CapturedNavigator[] = [];
  return {
    __captured: captured,
    TabRouter: 'TabRouter',
    StackRouter: 'StackRouter',
    createStandardRouterNavigator: (
      Content: React.ComponentType<Record<string, unknown>>,
      _router: unknown,
      options: Record<string, (...args: unknown[]) => unknown> = {},
    ) => {
      captured.push({ Content, options });
      function MockNav({ children }: { children?: React.ReactNode }) {
        return <>{children}</>;
      }
      function MockScreen() {
        return null;
      }
      (MockNav as unknown as { Screen: typeof MockScreen }).Screen = MockScreen;
      return MockNav;
    },
  };
});

const mockSwipeLock = { locked: false };
jest.mock('@/features/notifications/TabsSwipeLockContext', () => ({
  useTabsSwipeLock: () => mockSwipeLock,
}));

jest.mock('@/components/ui/ShellTabBar', () => ({
  ShellTabBar: (props: Record<string, unknown>) => {
    Object.assign(mockTabBarProps, props);
    return null;
  },
}));

const mockCapturedNavigators = (ExpoRouterMock as unknown as { __captured: CapturedNavigator[] }).__captured;

function gesture(overrides: Partial<PanResponderGestureState> = {}): PanResponderGestureState {
  return {
    stateID: 1,
    moveX: 150,
    moveY: 200,
    x0: 100,
    y0: 200,
    dx: 0,
    dy: 0,
    vx: 0,
    vy: 0,
    numberActiveTouches: 1,
    ...overrides,
  };
}

function touchEvent(pageX: number, touchCount = 1): GestureResponderEvent {
  return {
    nativeEvent: {
      pageX,
      touches: Array.from({ length: touchCount }, () => ({})),
    },
  } as unknown as GestureResponderEvent;
}

describe('Navigation gesture physics (SwipeableTabs & InteractiveStack)', () => {
  const tabsNav = mockCapturedNavigators[0]!;
  const stackNav = mockCapturedNavigators[1]!;
  const origOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSwipeLock.locked = false;
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: origOS });
    jest.restoreAllMocks();
  });

  it('SwipeableTabs handles createProps, processDescriptors/processState, tab bar emit, swipe navigation, rubber-band, lock, and reduceMotion', async () => {
    expect(typeof TabsLayout).toBe('function');
    const layoutView = await render(<TabsLayout />);
    await layoutView.unmount();

    // Test createProps, processDescriptors, processState
    const dispatch = jest.fn();
    const created = tabsNav.options.createProps({ dispatch }) as { preload: (n: string) => void };
    created.preload('catalog');
    expect(dispatch).toHaveBeenCalledWith({ type: 'PRELOAD', payload: { name: 'catalog' } });

    const described = tabsNav.options.processDescriptors(
      { 'home-1': { route: { key: 'home-1', name: 'home' } } },
      { routeNames: ['account', 'home', 'unknown'], routes: [{ key: 'home-1', name: 'home' }], index: 0 },
      (r: { name: string }) => ({ route: r, options: {}, render: () => null }),
    ) as Record<string, { route: { name: string } }>;
    expect(described.account?.route.name).toBe('account');
    expect(described.unknown?.route.name).toBe('unknown');

    const processed = tabsNav.options.processState(
      { routeNames: ['account', 'home', 'catalog'], routes: [{ key: 'home-1', name: 'home' }], index: 0 },
      described,
    ) as { routes: { name: string }[]; index: number };
    expect(processed.routes.map((r) => r.name)).toEqual(['home', 'catalog', 'account']);
    expect(processed.index).toBe(0);

    // Capture PanResponder callbacks and AccessibilityInfo reduceMotion
    let capturedPan!: PanResponderCallbacks;
    const panSpy = jest.spyOn(PanResponder, 'create').mockImplementation((cfg) => {
      capturedPan = cfg;
      return { panHandlers: {} } as ReturnType<typeof PanResponder.create>;
    });
    let reduceMotionCb: ((r: boolean) => void) | undefined;
    const accSpy = jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_ev, cb) => {
      reduceMotionCb = cb as (r: boolean) => void;
      return { remove: jest.fn() } as ReturnType<typeof AccessibilityInfo.addEventListener>;
    });
    const isReduceSpy = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const kbSpy = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});

    const actions = { navigate: jest.fn(), back: jest.fn() };
    const emitter = { emit: jest.fn(() => ({ defaultPrevented: false })) };
    const preload = jest.fn();

    const routes = [
      { key: 'home-1', name: 'home' },
      { key: 'catalog', name: 'catalog' },
      { key: 'diagnosis-1', name: 'diagnosis' },
    ];
    const descriptors = {
      'home-1': { options: { title: 'Home' }, render: () => <Text>Home</Text> },
      catalog: { options: { title: 'Catalog' }, render: () => <Text>Catalog</Text> },
      'diagnosis-1': { options: { title: 'Diagnosis' }, render: () => <Text>Diagnosis</Text> },
    };

    const TabsContent = tabsNav.Content;
    const view = await render(
      <TabsContent state={{ index: 0, routes }} descriptors={descriptors} actions={actions} emitter={emitter} preload={preload} />,
    );
    expect(preload).toHaveBeenCalledWith('catalog');

    // Tab bar navigation emit & navigate
    const nav = mockTabBarProps.navigation as {
      emit: (e: { type: string; target: string }) => { defaultPrevented?: boolean };
      navigate: (n: string) => void;
    };
    expect(nav.emit({ type: 'tabPress', target: 'home-1' })).toEqual({ defaultPrevented: false });
    expect(nav.emit({ type: 'tabLongPress', target: 'home-1' })).toEqual({});
    nav.navigate('catalog');
    expect(actions.navigate).toHaveBeenCalledWith('catalog');

    // Edge guard rejects startX <= 24, accepts startX = 120
    expect(capturedPan.onStartShouldSetPanResponder?.(touchEvent(10), gesture())).toBe(false);
    expect(capturedPan.onStartShouldSetPanResponderCapture?.(touchEvent(10), gesture())).toBe(false);
    expect(capturedPan.onMoveShouldSetPanResponder?.(touchEvent(10), gesture({ dx: -50, dy: 0 }))).toBe(false);

    capturedPan.onStartShouldSetPanResponderCapture?.(touchEvent(120), gesture());
    expect(capturedPan.onMoveShouldSetPanResponder?.(touchEvent(120), gesture({ dx: -50, dy: 0 }))).toBe(true);
    capturedPan.onPanResponderGrant?.(touchEvent(120), gesture());
    // Move past left edge (rubber band < 0) and past right edge (rubber band > maxIndex)
    capturedPan.onPanResponderMove?.(touchEvent(120), gesture({ dx: 200 }));
    capturedPan.onPanResponderMove?.(touchEvent(120), gesture({ dx: -3000 }));
    // Release with swipe next -> navigates to catalog
    capturedPan.onPanResponderRelease?.(touchEvent(120), gesture({ dx: -200, vx: -0.5 }));
    expect(actions.navigate).toHaveBeenCalledWith('catalog');
    expect(kbSpy).toHaveBeenCalled();

    // Rerender at index 1, swipe prev -> navigates to home
    await view.rerender(
      <TabsContent state={{ index: 1, routes }} descriptors={descriptors} actions={actions} emitter={emitter} preload={preload} />,
    );
    capturedPan.onPanResponderRelease?.(touchEvent(120), gesture({ dx: 220, vx: 0.5 }));
    expect(actions.navigate).toHaveBeenCalledWith('home');

    // Multi-touch & terminate & locked guards
    capturedPan.onPanResponderStart?.(touchEvent(120, 2), gesture({ numberActiveTouches: 2 }));
    capturedPan.onPanResponderRelease?.(touchEvent(120, 2), gesture({ dx: -200 }));
    expect(capturedPan.onPanResponderTerminationRequest?.(touchEvent(120), gesture())).toBe(true);
    capturedPan.onPanResponderTerminate?.(touchEvent(120), gesture());

    mockSwipeLock.locked = true;
    await view.rerender(
      <TabsContent state={{ index: 1, routes }} descriptors={descriptors} actions={actions} emitter={emitter} preload={preload} />,
    );
    expect(capturedPan.onStartShouldSetPanResponderCapture?.(touchEvent(120), gesture())).toBe(false);

    // Reduce motion path
    await act(async () => {
      reduceMotionCb?.(true);
    });
    await view.rerender(
      <TabsContent state={{ index: 2, routes }} descriptors={descriptors} actions={actions} emitter={emitter} preload={preload} />,
    );

    await view.unmount();
    panSpy.mockRestore();
    accSpy.mockRestore();
    isReduceSpy.mockRestore();
    kbSpy.mockRestore();
  });

  it('InteractiveStack handles push, programmatic pop, Android hardware back, swipe back snap-back and dismiss, and reduceMotion', async () => {
    expect(typeof InteractiveStack).toBe('function');
    const isRemovalPrevented = jest.fn(() => false);
    const createdProps = stackNav.options.createProps({ isRemovalPrevented }) as { isRemovalPrevented: typeof isRemovalPrevented };
    expect(createdProps.isRemovalPrevented).toBe(isRemovalPrevented);

    let capturedPan!: PanResponderCallbacks;
    jest.spyOn(PanResponder, 'create').mockImplementation((cfg) => {
      capturedPan = cfg;
      return { panHandlers: {} } as ReturnType<typeof PanResponder.create>;
    });
    let reduceMotionCb: ((r: boolean) => void) | undefined;
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_ev, cb) => {
      reduceMotionCb = cb as (r: boolean) => void;
      return { remove: jest.fn() } as ReturnType<typeof AccessibilityInfo.addEventListener>;
    });
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    let backHandlerCb: (() => boolean | null | undefined) | undefined;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_ev, cb) => {
      backHandlerCb = cb as unknown as () => boolean | null | undefined;
      return { remove: jest.fn() } as ReturnType<typeof BackHandler.addEventListener>;
    });
    jest.spyOn(Animated, 'parallel').mockImplementation(() => ({
      start: (cb?: (res: { finished: boolean }) => void) => cb?.({ finished: true }),
      stop: jest.fn(),
      reset: jest.fn(),
    }));
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });

    const actions = { back: jest.fn(), navigate: jest.fn() };
    const r1 = { key: 'r1', name: 'home' };
    const r2 = { key: 'r2', name: 'profiles/index' };
    const r3 = { key: 'r3', name: 'prediction/[id]' };
    const descriptors = {
      r1: { options: {}, render: () => <Text>Root</Text> },
      r2: { options: {}, render: () => <Text>Profiles</Text> },
      r3: { options: {}, render: () => <Text>Detail</Text> },
    };

    const StackContent = stackNav.Content;
    const view = await render(
      <StackContent state={{ index: 0, routes: [r1] }} descriptors={descriptors} actions={actions} isRemovalPrevented={isRemovalPrevented} />,
    );

    // Push r2 -> animates push transition
    await view.rerender(
      <StackContent state={{ index: 1, routes: [r1, r2] }} descriptors={descriptors} actions={actions} isRemovalPrevented={isRemovalPrevented} />,
    );
    // Push r3 -> tests hiddenScene for r1
    await view.rerender(
      <StackContent state={{ index: 2, routes: [r1, r2, r3] }} descriptors={descriptors} actions={actions} isRemovalPrevented={isRemovalPrevented} />,
    );

    // Edge capture & horizontal right swipe -> move -> snapBack (low dx)
    expect(capturedPan.onStartShouldSetPanResponder?.(touchEvent(10), gesture())).toBe(false);
    capturedPan.onStartShouldSetPanResponderCapture?.(touchEvent(10), gesture());
    expect(capturedPan.onMoveShouldSetPanResponderCapture?.(touchEvent(10), gesture({ dx: 30, dy: 0 }))).toBe(true);
    expect(capturedPan.onMoveShouldSetPanResponder?.(touchEvent(10), gesture({ dx: 30, dy: 0 }))).toBe(true);
    await act(async () => {
      capturedPan.onPanResponderGrant?.(touchEvent(10), gesture());
      capturedPan.onPanResponderMove?.(touchEvent(10), gesture({ dx: 40 }));
      capturedPan.onPanResponderRelease?.(touchEvent(10), gesture({ dx: 20, vx: 0.05 }));
    });
    expect(actions.back).not.toHaveBeenCalled();

    // Terminate snaps back
    expect(capturedPan.onPanResponderTerminationRequest?.(touchEvent(10), gesture())).toBe(false);
    capturedPan.onPanResponderTerminate?.(touchEvent(10), gesture());

    // Swipe dismiss (high dx) -> calls actions.back()
    await act(async () => {
      capturedPan.onPanResponderRelease?.(touchEvent(10), gesture({ dx: 300, vx: 0.8 }));
    });
    expect(actions.back).toHaveBeenCalledTimes(1);

    // Pop r3 after swipe dismiss (matches dismissedKey)
    await view.rerender(
      <StackContent state={{ index: 1, routes: [r1, r2] }} descriptors={descriptors} actions={actions} isRemovalPrevented={isRemovalPrevented} />,
    );

    // Android hardware back press animates dismiss & calls actions.back()
    let handled = false;
    await act(async () => {
      handled = backHandlerCb?.() ?? false;
    });
    expect(handled).toBe(true);
    expect(actions.back).toHaveBeenCalledTimes(2);

    // Programmatic pop of r2 (not dismissedKey) triggers exiting animation
    await view.rerender(
      <StackContent state={{ index: 1, routes: [r1, r2] }} descriptors={descriptors} actions={actions} isRemovalPrevented={isRemovalPrevented} />,
    );
    await view.rerender(
      <StackContent state={{ index: 0, routes: [r1] }} descriptors={descriptors} actions={actions} isRemovalPrevented={isRemovalPrevented} />,
    );

    // Reduce motion mode: push + swipe dismiss + hardware back
    await act(async () => {
      reduceMotionCb?.(true);
    });
    await view.rerender(
      <StackContent state={{ index: 1, routes: [r1, r2] }} descriptors={descriptors} actions={actions} isRemovalPrevented={isRemovalPrevented} />,
    );
    await act(async () => {
      capturedPan.onPanResponderRelease?.(touchEvent(10), gesture({ dx: 300, vx: 0.8 }));
    });
    expect(actions.back).toHaveBeenCalledTimes(3);
    await act(async () => {
      backHandlerCb?.();
    });
    expect(actions.back).toHaveBeenCalledTimes(4);

    // Programmatic pop under reduced motion (uses requestAnimationFrame) + blocked hardware back on root route
    await view.rerender(
      <StackContent state={{ index: 0, routes: [r1] }} descriptors={descriptors} actions={actions} isRemovalPrevented={isRemovalPrevented} />,
    );
    expect(backHandlerCb?.()).toBe(false);

    // Edge-only back route ('home') & custom-back route ('login') & multi-touch rejection
    const rHome = { key: 'r-home', name: 'home' };
    const rLogin = { key: 'r-login', name: 'login' };
    const extraDescriptors = {
      ...descriptors,
      'r-home': { options: {}, render: () => <Text>Home2</Text> },
      'r-login': { options: { gestureEnabled: false }, render: () => <Text>Login</Text> },
    };
    await act(async () => {
      reduceMotionCb?.(false);
    });
    await view.rerender(
      <StackContent state={{ index: 1, routes: [r1, rHome] }} descriptors={extraDescriptors} actions={actions} isRemovalPrevented={isRemovalPrevented} />,
    );
    capturedPan.onStartShouldSetPanResponderCapture?.(touchEvent(100), gesture());
    expect(capturedPan.onMoveShouldSetPanResponderCapture?.(touchEvent(100), gesture({ x0: 100, dx: 40, dy: 0 }))).toBe(false);
    expect(capturedPan.onMoveShouldSetPanResponder?.(touchEvent(100), gesture({ x0: 100, dx: 40, dy: 0 }))).toBe(false);
    capturedPan.onPanResponderStart?.(touchEvent(10, 2), gesture({ numberActiveTouches: 2 }));
    await act(async () => {
      capturedPan.onPanResponderMove?.(touchEvent(10, 2), gesture({ dx: 60 }));
      capturedPan.onPanResponderRelease?.(touchEvent(10, 2), gesture({ dx: 60 }));
    });
    await view.rerender(
      <StackContent state={{ index: 1, routes: [r1, rLogin] }} descriptors={extraDescriptors} actions={actions} isRemovalPrevented={isRemovalPrevented} />,
    );
    expect(backHandlerCb?.()).toBe(false);

    // Edge-only swipe from valid edge (originX=10) + velocity dismiss (dx=40, vx=0.5) + push while exiting + iOS platform
    await view.rerender(
      <StackContent state={{ index: 1, routes: [r1, rHome] }} descriptors={extraDescriptors} actions={actions} isRemovalPrevented={isRemovalPrevented} />,
    );
    capturedPan.onStartShouldSetPanResponderCapture?.(touchEvent(10), gesture());
    expect(capturedPan.onMoveShouldSetPanResponder?.(touchEvent(10), gesture({ x0: 10, dx: 40, dy: 0 }))).toBe(true);
    await act(async () => {
      capturedPan.onPanResponderRelease?.(touchEvent(10), gesture({ x0: 10, dx: 40, vx: 0.5 }));
    });
    expect(actions.back).toHaveBeenCalledTimes(5);

    // Missing descriptor route renders null cleanly + iOS skips Android BackHandler
    const backCallsBeforeIos = (BackHandler.addEventListener as jest.Mock).mock.calls.length;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    const iosView = await render(
      <StackContent
        state={{ index: 1, routes: [r1, { key: 'missing', name: 'missing' }] }}
        descriptors={descriptors}
        actions={actions}
        isRemovalPrevented={() => true}
      />,
    );
    expect(iosView.getAllByText('Root').length).toBeGreaterThanOrEqual(1);
    expect((BackHandler.addEventListener as jest.Mock).mock.calls.length).toBe(backCallsBeforeIos);
    await iosView.unmount();

    await view.unmount();
  });
});
