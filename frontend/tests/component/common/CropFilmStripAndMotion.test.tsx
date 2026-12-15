import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CropFilmStrip } from '@/components/common/CropFilmStrip';
import { CropMap } from '@/components/common/CropMap';
import { SelectionFeedback } from '@/components/common/SelectionFeedback';
import { IntroLeafBackdrop } from '@/components/home/IntroLeafBackdrop';
import { TOMATO_MAP_REGIONS, TOMATO_VARIETIES } from '@/data/tomatoVarieties';
import type { CropRegion } from '@/data/cropRegions';
import type { Plant } from '@/types';
import { stubMotionTokens } from '../../helpers/motionTokens';

function installMatchMedia(reduced = false, hover = true) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes(': reduce')
        ? reduced
        : query.includes('no-preference')
          ? !reduced
          : query.includes('hover: hover')
            ? hover
            : true,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

describe('CropFilmStrip, IntroLeafBackdrop, SelectionFeedback, and CropMap motion/interaction branches', () => {
  let ioCallbacks: IntersectionObserverCallback[] = [];
  let roCallbacks: ResizeObserverCallback[] = [];

  beforeEach(() => {
    ioCallbacks = [];
    roCallbacks = [];
    stubMotionTokens();
    installMatchMedia(false, true);

    class FakeIO {
      constructor(cb: IntersectionObserverCallback) {
        ioCallbacks.push(cb);
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    class FakeRO {
      constructor(cb: ResizeObserverCallback) {
        roCallbacks.push(cb);
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    vi.stubGlobal('IntersectionObserver', FakeIO);
    vi.stubGlobal('ResizeObserver', FakeRO);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('handles CropFilmStrip keyboard, drag, rebase, intersection, visibility, and selection sync', async () => {
    const onSelectRegion = vi.fn();
    const { rerender, unmount } = render(
      <CropFilmStrip onSelectRegion={onSelectRegion} selection={null} />,
    );

    const viewport = screen.getByLabelText('Dải ảnh cây trồng') as HTMLElement;
    const scrollTo = vi.fn((opts?: ScrollToOptions | number) => {
      if (typeof opts === 'object' && opts?.left !== undefined) {
        viewport.scrollLeft = opts.left;
      }
    });
    viewport.scrollTo = scrollTo as unknown as typeof viewport.scrollTo;
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 800 });
    viewport.setPointerCapture = vi.fn();
    viewport.releasePointerCapture = vi.fn();
    viewport.hasPointerCapture = vi.fn(() => true);
    const firstChild = viewport.firstElementChild as HTMLElement;
    firstChild.getBoundingClientRect = () =>
      ({ width: 200, height: 150, top: 0, left: 0, right: 200, bottom: 150 }) as DOMRect;

    // Trigger ResizeObserver + IntersectionObserver visible -> resumes autoplay
    act(() => {
      for (const cb of roCallbacks) cb([], {} as ResizeObserver);
      for (const cb of ioCallbacks) {
        cb(
          [{ isIntersecting: true, target: viewport } as unknown as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      }
    });

    // Keyboard navigation: ArrowRight, ArrowLeft, Home, End, and ignored key
    fireEvent.keyDown(viewport, { key: 'ArrowRight' });
    fireEvent.keyDown(viewport, { key: 'ArrowLeft' });
    fireEvent.keyDown(viewport, { key: 'Home' });
    fireEvent.keyDown(viewport, { key: 'End' });
    fireEvent.keyDown(viewport, { key: 'Enter' });
    expect(scrollTo).toHaveBeenCalled();

    // Scroll event schedules rAF update
    fireEvent.scroll(viewport);

    // Non-mouse pointerdown ignored for dragging
    const dispatchPointer = (target: EventTarget, type: string, init: Record<string, unknown>) => {
      const evt = Object.assign(new Event(type, { bubbles: true }), init);
      target.dispatchEvent(evt);
    };
    dispatchPointer(viewport, 'pointerdown', {
      pointerType: 'touch',
      button: 0,
      pointerId: 2,
      clientX: 100,
    });
    dispatchPointer(window, 'pointerup', {});

    // Mouse pointer drag: small move (< 5px) ignored, then > 5px drags and snaps on pointerup
    dispatchPointer(viewport, 'pointerdown', {
      pointerType: 'mouse',
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 300,
    });
    dispatchPointer(viewport, 'pointermove', { pointerId: 1, buttons: 1, clientX: 298 });
    dispatchPointer(viewport, 'pointermove', { pointerId: 1, buttons: 1, clientX: 180 });
    expect(viewport.dataset.dragging).toBe('true');
    dispatchPointer(window, 'pointerup', {});
    expect(viewport.dataset.dragging).toBeUndefined();

    // Pointer hover, focusin/focusout, visibilitychange sync playback
    const parent = viewport.parentElement;
    if (!parent) throw new Error('Expected film strip parent element');
    fireEvent.pointerEnter(parent);
    fireEvent.pointerLeave(parent);
    fireEvent.focusIn(parent);
    fireEvent.focusOut(parent);
    fireEvent(document, new Event('visibilitychange'));

    // Click primary copy (copy === 0) and duplicate copy (copy !== 0, aria-hidden)
    const firstVariety = TOMATO_VARIETIES[0];
    if (!firstVariety) throw new Error('Expected tomato varieties fixture');
    const buttons = screen.getAllByRole('button', {
      name: `Xem ${firstVariety.name} tại ${firstVariety.region}`,
      hidden: true,
    });
    // Click with detail === 0 so draggedRef doesn't suppress
    const [primaryBtn, duplicateBtn] = buttons;
    if (!primaryBtn || !duplicateBtn) throw new Error('Expected both film strip button copies');
    fireEvent.click(duplicateBtn, { detail: 0 });
    expect(onSelectRegion).toHaveBeenCalledWith(
      firstVariety.region,
      expect.any(HTMLElement),
      firstVariety.id,
    );
    fireEvent.click(primaryBtn, { detail: 0 });
    expect(onSelectRegion).toHaveBeenCalledTimes(2);

    // Selection without photoId scrolls viewport to matching region
    rerender(
      <CropFilmStrip
        onSelectRegion={onSelectRegion}
        selection={{ id: 'lam-dong', name: firstVariety.region }}
      />,
    );
    expect(viewport).toHaveAttribute('data-film-has-selection', '');
    unmount();

    // Also render in reduced motion mode
    installMatchMedia(true, false);
    const { unmount: unmountReduced } = render(
      <CropFilmStrip onSelectRegion={onSelectRegion} selection={null} />,
    );
    unmountReduced();
  });

  it('animates IntroLeafBackdrop for both hero and section variants on intersection and visibility change', () => {
    const { rerender, unmount } = render(<IntroLeafBackdrop variant="section" />);
    expect(document.querySelector('[data-intro-leaves="section"]')).toBeInTheDocument();

    act(() => {
      for (const cb of ioCallbacks) {
        cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
      }
      fireEvent(document, new Event('visibilitychange'));
    });

    rerender(<IntroLeafBackdrop variant="hero" />);
    expect(document.querySelector('[data-intro-leaves="hero"]')).toBeInTheDocument();
    unmount();
  });

  it('runs SelectionFeedback transitions in both preview and results modes when selectionKey changes', () => {
    const { rerender } = render(
      <SelectionFeedback selectionKey="k1" mode="preview">
        <div data-selection-photo>Photo 1</div>
        <div data-selection-copy>Copy 1</div>
      </SelectionFeedback>,
    );
    rerender(
      <SelectionFeedback selectionKey="k2" mode="preview">
        <div data-selection-photo>Photo 2</div>
        <div data-selection-copy>Copy 2</div>
      </SelectionFeedback>,
    );
    expect(screen.getByText('Copy 2')).toBeInTheDocument();

    const { rerender: rerenderResults } = render(
      <SelectionFeedback selectionKey="r1" mode="results">
        <article>Item 1</article>
      </SelectionFeedback>,
    );
    rerenderResults(
      <SelectionFeedback selectionKey="r2" mode="results">
        <article>Item 2</article>
      </SelectionFeedback>,
    );
    expect(screen.getByText('Item 2')).toBeInTheDocument();

    // Results mode without <article> falls back to firstElementChild
    rerenderResults(
      <SelectionFeedback selectionKey="r3" mode="results">
        <div>Fallback child</div>
      </SelectionFeedback>,
    );
    expect(screen.getByText('Fallback child')).toBeInTheDocument();
  });

  it('renders CropMap in hero layout (Escape close, tomato gallery) and dialog mode (multi-crop switch & onSelectPlant)', async () => {
    const user = userEvent.setup();
    const plants: Plant[] = [
      {
        id: 'p-1',
        name: 'Cà chua',
        scientificName: 'Solanum lycopersicum',
        description: 'Desc',
        imageUrl: '/images/tomari-mark.png',
        category: 'Khác',
        detectableCount: 10,
        conditions: [],
      },
      {
        id: 'p-2',
        name: 'Khoai tây',
        scientificName: 'Solanum tuberosum',
        description: 'Desc 2',
        imageUrl: '/images/tomari-mark.png',
        category: 'Khác',
        detectableCount: 2,
        conditions: [],
      },
    ];

    // 1. Hero layout with tomato gallery + Escape key close
    const firstTomatoRegion = TOMATO_MAP_REGIONS[0];
    if (!firstTomatoRegion) throw new Error('Expected tomato map regions fixture');
    const { unmount } = render(
      <CropMap plants={plants} regionData={TOMATO_MAP_REGIONS}>
        {(selectRegion, selection) => (
          <button
            type="button"
            onClick={(e) => selectRegion(firstTomatoRegion.name, e.currentTarget, 'photo-1')}
          >
            {selection ? `Selected: ${selection.name}` : 'Pick tomato region'}
          </button>
        )}
      </CropMap>,
    );

    act(() => {
      for (const cb of ioCallbacks) {
        cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
      }
    });

    await user.click(screen.getByRole('button', { name: 'Pick tomato region' }));
    expect(screen.getByText(`Selected: ${firstTomatoRegion.name}`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đóng thông tin địa điểm' })).toBeInTheDocument();

    // Escape closes hero panel
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Pick tomato region' })).toBeInTheDocument();
    unmount();

    // 2. Dialog mode with multi-crop region + onSelectPlant
    const customRegions: CropRegion[] = [
      {
        id: 'custom-1',
        name: 'Đà Lạt',
        latitude: 11.94,
        longitude: 108.45,
        crops: [
          {
            plantId: 'p-1',
            locality: 'Lâm Đồng',
            context: 'Vùng chuyên canh cà chua',
            sourceUrl: 'https://example.test/tomato',
          },
          {
            plantId: 'p-2',
            locality: 'Lâm Đồng',
            context: 'Vùng chuyên canh khoai tây',
            sourceUrl: 'https://example.test/potato',
          },
        ],
      },
    ];
    const onSelectPlant = vi.fn();
    render(<CropMap plants={plants} regionData={customRegions} onSelectPlant={onSelectPlant} />);

    await user.click(screen.getByRole('button', { name: /Đà Lạt/ }));
    expect(await screen.findByText('Vùng chuyên canh cà chua')).toBeInTheDocument();

    // Switch to second crop in the same region
    await user.click(screen.getByRole('button', { name: 'Khoai tây' }));
    expect(screen.getByText('Vùng chuyên canh khoai tây')).toBeInTheDocument();

    // Click view in catalog
    await user.click(screen.getByRole('button', { name: /Xem cây trong cẩm nang/ }));
    expect(onSelectPlant).toHaveBeenCalledWith(expect.objectContaining({ id: 'p-2' }));
  });
});
