import { adjacentTab, navigateAdjacentTab, standaloneTabTarget, swipeDirection, type SwipeSample } from '@/components/navigation/gesturePolicy';

const sample: SwipeSample = { x0: 160, dx: -100, dy: 4, vx: -0.3, numberActiveTouches: 1 };

describe('navigation swipe policy', () => {
  it('maps only standalone Home and Account into their adjacent main tabs', () => {
    expect(standaloneTabTarget('home', 'next')).toBe('/(tabs)/catalog');
    expect(standaloneTabTarget('home', 'previous')).toBeNull();
    expect(standaloneTabTarget('account', 'previous')).toBe('/(tabs)/history');
    expect(standaloneTabTarget('account', 'next')).toBeNull();
    expect(standaloneTabTarget('account-settings', 'next')).toBeNull();
  });
  it.each([
    ['left swipe in content', 'tab', {}, 'next'],
    ['right swipe in content', 'tab', { dx: 100, vx: 0.3 }, 'previous'],
    ['edge reserved for Back', 'tab', { x0: 12 }, null],
    ['vertical scroll', 'tab', { dy: 120 }, null],
    ['diagonal movement', 'tab', { dx: -70, dy: 60 }, null],
    ['two fingers', 'tab', { numberActiveTouches: 2 }, null],
    ['short drag', 'tab', { dx: -25, vx: -0.1 }, null],
    ['quick deliberate swipe', 'tab', { dx: -40, vx: -0.8 }, 'next'],
    ['release after finger lifted', 'tab', { numberActiveTouches: 0 }, 'next'],
    ['left-edge Back', 'back', { x0: 12, dx: 100, vx: 0.3 }, 'previous'],
    ['Back started in middle', 'back', { dx: 100, vx: 0.3 }, null],
    ['wrong direction at edge', 'back', { x0: 12 }, null],
    ['short edge movement', 'back', { x0: 12, dx: 20, vx: 0.1 }, null],
  ] as const)('%s', (_name, mode, patch, expected) => {
    expect(swipeDirection({ ...sample, ...patch }, mode, 'release')).toBe(expected);
  });

  it('waits for a clear horizontal intent before claiming touches', () => {
    expect(swipeDirection({ ...sample, dx: -8 }, 'tab', 'claim')).toBeNull();
    expect(swipeDirection({ ...sample, dx: -20 }, 'tab', 'claim')).toBe('next');
    expect(swipeDirection({ ...sample, numberActiveTouches: 0 }, 'tab', 'claim')).toBeNull();
  });

  it('preserves target params and stops at the first and last tabs', () => {
    const routes = [{ key: 'a', name: 'home' }, { key: 'b', name: 'catalog', params: { query: 'tomato' } }];
    expect(adjacentTab(routes, 0, 'next')).toEqual(routes[1]);
    expect(adjacentTab(routes, 0, 'previous')).toBeUndefined();
    expect(adjacentTab(routes, 1, 'next')).toBeUndefined();
    expect(adjacentTab(routes, 1, 'previous')).toEqual(routes[0]);
  });

  it('uses the same cancellable tabPress event as tapping a tab', () => {
    const navigate = jest.fn();
    const emit = jest.fn(() => ({ defaultPrevented: false }));
    const navigation = {
      getState: () => ({ index: 0, routes: [{ key: 'home', name: 'home' }, { key: 'catalog', name: 'catalog', params: { query: 'tomato' } }] }),
      emit, navigate,
    };
    navigateAdjacentTab(navigation, 'next');
    expect(emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'catalog', canPreventDefault: true });
    expect(navigate).toHaveBeenCalledWith('catalog', { query: 'tomato' });
    navigate.mockClear();
    emit.mockReturnValue({ defaultPrevented: true });
    navigateAdjacentTab(navigation, 'next');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not dispatch a navigation action outside the tab boundaries', () => {
    const navigation = { getState: () => ({ index: 0, routes: [{ key: 'home', name: 'home' }] }), emit: jest.fn(), navigate: jest.fn() };
    navigateAdjacentTab(navigation, 'previous');
    navigateAdjacentTab(navigation, 'next');
    expect(navigation.emit).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});
