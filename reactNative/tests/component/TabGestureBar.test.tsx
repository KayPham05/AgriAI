import { act, render, screen, userEvent } from '@testing-library/react-native';
import type { ComponentProps, RefObject } from 'react';

import { TabGestureBar } from '@/components/navigation/TabGestureBar';
import { navigateAdjacentTab, type TabNavigation } from '@/components/navigation/gesturePolicy';

function nativeBar() {
  const routes = ['home', 'catalog', 'diagnosis', 'history', 'account'].map(name => ({ key: `tab-${name}`, name }));
  const controller: RefObject<TabNavigation | null> = { current: null };
  const emit = jest.fn(() => ({ defaultPrevented: false }));
  const navigateToTab = jest.fn();
  const props = {
    state: { index: 2, routes },
    descriptors: Object.fromEntries(routes.map(route => [route.key, { options: { title: route.name } }])),
    emitter: { emit }, navigateToTab, controllerRef: controller,
  } as unknown as ComponentProps<typeof TabGestureBar>;
  return { controller, emit, navigateToTab, props };
}

it('publishes all five visible tabs and navigates by route key even before target scenes mount', async () => {
  const { controller, navigateToTab, props } = nativeBar();
  await render(<TabGestureBar {...props} />);
  expect(controller.current?.getState().routes.map(route => route.name)).toEqual(['home', 'catalog', 'diagnosis', 'history', 'account']);
  await act(() => { if (controller.current) navigateAdjacentTab(controller.current, 'next'); });
  expect(navigateToTab).toHaveBeenCalledWith('tab-history');
  await userEvent.setup().press(screen.getByRole('tab', { name: 'account' }));
  expect(navigateToTab).toHaveBeenLastCalledWith('tab-account');
});

it('honors tabPress cancellation for both swipes and taps', async () => {
  const { controller, emit, navigateToTab, props } = nativeBar();
  emit.mockReturnValue({ defaultPrevented: true });
  await render(<TabGestureBar {...props} />);
  await act(() => { if (controller.current) navigateAdjacentTab(controller.current, 'next'); });
  await userEvent.setup().press(screen.getByRole('tab', { name: 'account' }));
  expect(navigateToTab).not.toHaveBeenCalled();
});

it('updates the selected index and clears the bridge when the bar unmounts', async () => {
  const { controller, navigateToTab, props } = nativeBar();
  const view = await render(<TabGestureBar {...props} />);
  await view.rerender(<TabGestureBar {...props} state={{ ...props.state, index: 1 }} />);
  await act(() => { if (controller.current) navigateAdjacentTab(controller.current, 'next'); });
  expect(navigateToTab).toHaveBeenCalledWith('tab-diagnosis');
  await view.unmount();
  expect(controller.current).toBeNull();
});
