import { act, render, renderHook } from '@testing-library/react-native';
import { PanResponder, Platform, Text, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';

import { RouteBackGesture, useNavigationSwipe } from '@/components/navigation/SwipeNavigation';

const event = {} as GestureResponderEvent;
function sample(patch: Partial<PanResponderGestureState> = {}): PanResponderGestureState {
  return { stateID: 1, x0: 12, y0: 200, moveX: 112, moveY: 200, dx: 100, dy: 0, vx: 0.3, vy: 0, numberActiveTouches: 0, ...patch };
}

afterEach(() => jest.restoreAllMocks());

it('uses the original touch position before and after PanResponder grants ownership', async () => {
  const create = jest.spyOn(PanResponder, 'create');
  const onSwipe = jest.fn();
  await renderHook(() => useNavigationSwipe('tab', onSwipe));
  const handlers = create.mock.calls[0][0];
  const touchStart = { nativeEvent: { pageX: 160, touches: [{}] } } as unknown as GestureResponderEvent;
  expect(handlers.onStartShouldSetPanResponderCapture?.(touchStart, sample())).toBe(false);
  expect(handlers.onMoveShouldSetPanResponder?.(event, sample({ x0: 0, dx: -50, numberActiveTouches: 1 }))).toBe(true);
  await act(() => handlers.onPanResponderGrant?.(event, sample()));
  await act(() => handlers.onPanResponderRelease?.(event, sample({ x0: 0, dx: -100, vx: -0.3 })));
  expect(onSwipe).toHaveBeenCalledWith('next');
});

it('commits one Back action for an edge swipe and ignores cancellation', async () => {
  const create = jest.spyOn(PanResponder, 'create');
  const onBack = jest.fn();
  await renderHook(() => useNavigationSwipe('back', onBack));
  const handlers = create.mock.calls[0][0];
  expect(handlers.onMoveShouldSetPanResponderCapture?.(event, sample({ numberActiveTouches: 1 }))).toBe(true);
  await act(() => handlers.onPanResponderGrant?.(event, sample()));
  await act(() => handlers.onPanResponderRelease?.(event, sample()));
  await act(() => handlers.onPanResponderRelease?.(event, sample()));
  expect(onBack).toHaveBeenCalledTimes(1);
  await act(() => handlers.onPanResponderGrant?.(event, sample()));
  await act(() => handlers.onPanResponderTerminate?.(event, sample()));
  await act(() => handlers.onPanResponderRelease?.(event, sample()));
  expect(onBack).toHaveBeenCalledTimes(1);
});

it('uses current callbacks and checks enabled again when a gesture ends', async () => {
  const create = jest.spyOn(PanResponder, 'create');
  const first = jest.fn();
  const next = jest.fn();
  const hook = await renderHook(({ enabled, onBack }: { enabled: boolean; onBack: () => void }) => useNavigationSwipe('back', onBack, enabled), {
    initialProps: { enabled: true, onBack: first },
  });
  const handlers = create.mock.calls[0][0];
  await act(() => handlers.onPanResponderGrant?.(event, sample()));
  await hook.rerender({ enabled: false, onBack: next });
  await act(() => handlers.onPanResponderRelease?.(event, sample()));
  expect(first).not.toHaveBeenCalled();
  expect(next).not.toHaveBeenCalled();
  await hook.rerender({ enabled: true, onBack: next });
  await act(() => handlers.onPanResponderGrant?.(event, sample()));
  await act(() => handlers.onPanResponderRelease?.(event, sample()));
  expect(first).not.toHaveBeenCalled();
  expect(next).toHaveBeenCalledTimes(1);
});

it('does not capture child responders for tab swipes or claim vertical scrolls', async () => {
  const create = jest.spyOn(PanResponder, 'create');
  const onSwipe = jest.fn();
  await renderHook(() => useNavigationSwipe('tab', onSwipe));
  const handlers = create.mock.calls[0][0];
  const horizontal = sample({ x0: 160, dx: -100, vx: -0.3, numberActiveTouches: 1 });
  expect(handlers.onStartShouldSetPanResponder?.(event, horizontal)).toBe(false);
  expect(handlers.onMoveShouldSetPanResponderCapture?.(event, horizontal)).toBe(false);
  expect(handlers.onMoveShouldSetPanResponder?.(event, sample({ ...horizontal, dy: 120 }))).toBe(false);
  expect(handlers.onMoveShouldSetPanResponder?.(event, horizontal)).toBe(true);
  await act(() => handlers.onPanResponderRelease?.(event, { ...horizontal, numberActiveTouches: 0 }));
  expect(onSwipe).toHaveBeenCalledWith('next');
});

it('cancels navigation if a second finger joins an accepted gesture', async () => {
  const create = jest.spyOn(PanResponder, 'create');
  const onBack = jest.fn();
  await renderHook(() => useNavigationSwipe('back', onBack));
  const handlers = create.mock.calls[0][0];
  await act(() => handlers.onPanResponderGrant?.(event, sample()));
  await act(() => handlers.onPanResponderStart?.(event, sample({ numberActiveTouches: 2 })));
  await act(() => handlers.onPanResponderRelease?.(event, sample()));
  expect(onBack).not.toHaveBeenCalled();
});

it.each(['login', 'account-settings', 'account-deletion', 'index', 'diagnosis/analyzing'])('does not bypass %s through the global Back handler', async (routeName) => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const create = jest.spyOn(PanResponder, 'create');
  const onBack = jest.fn();
  await render(<RouteBackGesture routeName={routeName} canGoBack onBack={onBack}><Text>Screen</Text></RouteBackGesture>);
  const handlers = create.mock.calls[0][0];
  expect(handlers.onMoveShouldSetPanResponderCapture?.(event, sample({ numberActiveTouches: 1 }))).toBe(false);
  await act(() => handlers.onPanResponderRelease?.(event, sample()));
  expect(onBack).not.toHaveBeenCalled();
});

it('allows Android detail Back only when there is a previous screen', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const create = jest.spyOn(PanResponder, 'create');
  const onBack = jest.fn();
  const view = await render(<RouteBackGesture routeName="catalog/plants/[id]" canGoBack={false} onBack={onBack}><Text>Plant</Text></RouteBackGesture>);
  const handlers = create.mock.calls[0][0];
  await act(() => handlers.onPanResponderRelease?.(event, sample()));
  expect(onBack).not.toHaveBeenCalled();
  await view.rerender(<RouteBackGesture routeName="catalog/plants/[id]" canGoBack onBack={onBack}><Text>Plant</Text></RouteBackGesture>);
  await act(() => handlers.onPanResponderRelease?.(event, sample()));
  expect(onBack).toHaveBeenCalledTimes(1);
});

it.each(['home', 'account'])('supports main-tab gestures from the standalone %s screen after login', async routeName => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const create = jest.spyOn(PanResponder, 'create');
  const onTabSwipe = jest.fn();
  await render(<RouteBackGesture routeName={routeName} canGoBack={false} onBack={jest.fn()} onTabSwipe={onTabSwipe}>
    <Text>Standalone screen</Text>
  </RouteBackGesture>);
  await act(() => {
    for (const [handlers] of create.mock.calls) {
      handlers.onPanResponderRelease?.(event, sample({ x0: 160, dx: -100, vx: -0.3 }));
    }
  });
  expect(onTabSwipe).toHaveBeenCalledWith('next');
});

it('supports right swipe from content area on detail routes like prediction/[id] with dynamic canGoBack', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const create = jest.spyOn(PanResponder, 'create');
  const onBack = jest.fn();
  const canGoBack = jest.fn(() => true);
  await render(
    <RouteBackGesture routeName="prediction/[id]" canGoBack={canGoBack} onBack={onBack}>
      <Text>Prediction detail</Text>
    </RouteBackGesture>,
  );
  // canGoBack must not be called synchronously during render.
  expect(canGoBack).not.toHaveBeenCalled();
  const handlers = create.mock.calls[0][0];
  const midSwipe = sample({ x0: 160, dx: 100, vx: 0.3, numberActiveTouches: 1 });
  expect(handlers.onMoveShouldSetPanResponder?.(event, midSwipe)).toBe(true);
  expect(handlers.onMoveShouldSetPanResponderCapture?.(event, midSwipe)).toBe(false);
  await act(() => handlers.onPanResponderGrant?.(event, midSwipe));
  await act(() => handlers.onPanResponderRelease?.(event, { ...midSwipe, numberActiveTouches: 0 }));
  expect(onBack).toHaveBeenCalledTimes(1);
});
