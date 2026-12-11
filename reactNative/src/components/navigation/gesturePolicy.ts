export type SwipeSample = { x0: number; dx: number; dy: number; vx: number; numberActiveTouches: number };
export type SwipeDirection = 'previous' | 'next';
export type SwipeMode = 'back' | 'content-back' | 'tab';

export function standaloneTabTarget(routeName: string, direction: SwipeDirection): '/(tabs)/catalog' | '/(tabs)/history' | null {
  if (routeName === 'home' && direction === 'next') return '/(tabs)/catalog';
  if (routeName === 'account' && direction === 'previous') return '/(tabs)/history';
  return null;
}

export function swipeDirection(sample: SwipeSample, mode: SwipeMode, phase: 'claim' | 'release'): SwipeDirection | null {
  const { x0, dx, dy, vx, numberActiveTouches } = sample;
  if (numberActiveTouches > 1 || (phase === 'claim' && numberActiveTouches !== 1)) return null;
  if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(dy) * 1.8) return null;
  if (mode === 'back' && (x0 < 0 || x0 > 24 || dx <= 0)) return null;
  if (mode === 'content-back' && (x0 < 0 || dx <= 0)) return null;
  if (mode === 'tab' && x0 <= 24) return null;
  if (phase === 'release' && Math.abs(dx) < 72 && !(Math.abs(dx) >= 32 && Math.sign(vx) === Math.sign(dx) && Math.abs(vx) >= 0.45)) return null;
  return dx > 0 ? 'previous' : 'next';
}

export function adjacentTab<T>(routes: readonly T[], index: number, direction: SwipeDirection): T | undefined {
  const target = index + (direction === 'next' ? 1 : -1);
  return routes[target];
}

type TabRoute = { key: string; name: string; params?: object };
export type TabNavigation = {
  getState: () => { index: number; routes: readonly TabRoute[] };
  emit: (event: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented?: boolean };
  navigate: (name: string, params?: object) => void;
};

export function navigateAdjacentTab(navigation: TabNavigation, direction: SwipeDirection) {
  const state = navigation.getState();
  const target = adjacentTab(state.routes, state.index, direction);
  if (!target) return;
  const event = navigation.emit({ type: 'tabPress', target: target.key, canPreventDefault: true });
  if (!event.defaultPrevented) navigation.navigate(target.name, target.params);
}
