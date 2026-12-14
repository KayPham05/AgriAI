import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Animated, Linking } from 'react-native';

import {
  getCropTitle,
  IntroductionMap,
  IntroductionMapArtwork,
  introductionRegions,
} from '@/features/onboarding/IntroductionMap';

describe('IntroductionMap & IntroductionMapArtwork', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders map pins, handles selection, and falls back gracefully when the map image fails to load', async () => {
    const onSelect = jest.fn();
    const onBrowse = jest.fn();
    const user = userEvent.setup();
    const regionIds = introductionRegions.map((r) => r.id);
    const scale = new Animated.Value(1);

    const view = await render(
      <IntroductionMapArtwork
        selected={regionIds[0] ?? null}
        regionIds={regionIds}
        maxWidth={360}
        zoomStyle={{}}
        pinScale={Animated.divide(1, scale)}
        onSelect={onSelect}
        onBrowse={onBrowse}
      />,
    );

    const firstRegion = introductionRegions[0]!;
    await user.press(screen.getByRole('button', { name: `Vùng ${firstRegion.name}` }));
    expect(onSelect).toHaveBeenCalledWith(firstRegion.id);

    // Trigger image onError -> fallback button becomes visible
    const mapImage = screen.getByLabelText('Sơ đồ Việt Nam với Hoàng Sa, Trường Sa và Côn Đảo');
    await act(async () => {
      fireEvent(mapImage, 'error');
    });

    const fallbackBtn = await screen.findByRole('button', { name: 'Xem danh sách vùng trồng' });
    await user.press(fallbackBtn);
    expect(onBrowse).toHaveBeenCalledTimes(1);
    await view.unmount();
  });

  it('renders regions, shows crop details, opens external source link, and shows alert when openURL fails', async () => {
    const onSelect = jest.fn();
    const user = userEvent.setup();
    const firstRegion = introductionRegions[0]!;
    const openSpy = jest
      .spyOn(Linking, 'openURL')
      .mockResolvedValueOnce(undefined as never)
      .mockRejectedValueOnce(new Error('blocked'));

    const view = await render(<IntroductionMap selected={firstRegion.id} onSelect={onSelect} />);
    expect(screen.getByRole('header', { name: firstRegion.name })).toBeVisible();
    expect(getCropTitle('non-existent-id')).toBeUndefined();

    // Select another region
    expect(introductionRegions.length).toBeGreaterThan(1);
    const secondRegion = introductionRegions[1]!;
    await user.press(screen.getByRole('button', { name: secondRegion.name }));
    expect(onSelect).toHaveBeenCalledWith(secondRegion.id);

    // Press source link (succeeds first, then fails to show alert)
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    await user.press(links[0]!);
    await user.press(links[0]!);
    await waitFor(() => expect(screen.getByRole('alert')).toBeVisible());
    expect(openSpy).toHaveBeenCalledTimes(2);

    await view.unmount();
  });
});
