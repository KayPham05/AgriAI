import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import React, { useEffect as mockUseEffect } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  PanResponder,
  Platform,
  Text,
  type GestureResponderEvent,
  type PanResponderCallbacks,
  type PanResponderGestureState,
} from 'react-native';

import SavedCatalogRoute from '@/app/catalog/saved';
import { RouteBackGesture } from '@/components/navigation/SwipeNavigation';
import { CatalogBookmarkButton } from '@/features/catalog/CatalogBookmarkButton';
import * as catalogBookmarks from '@/features/catalog/catalogBookmarks';
import { CatalogRelations } from '@/features/catalog/CatalogRelations';
import { CatalogScreen } from '@/features/catalog/screens/CatalogScreen';
import { router as mockRouter } from 'expo-router';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useFocusEffect: (cb: () => void | (() => void)) => {
    mockUseEffect(() => cb(), [cb]);
  },
}));

const UUID_P = '11111111-1111-1111-1111-111111111111';
const UUID_D = '22222222-2222-2222-2222-222222222222';
const UUID_PAIR = '33333333-3333-3333-3333-333333333333';
const UUID_OTHER = '44444444-4444-4444-4444-444444444444';

function gesture(overrides: Partial<PanResponderGestureState> = {}): PanResponderGestureState {
  return {
    stateID: 1,
    moveX: 0,
    moveY: 0,
    x0: 10,
    y0: 100,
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
    nativeEvent: { pageX, touches: Array.from({ length: touchCount }, () => ({})) },
  } as unknown as GestureResponderEvent;
}

describe('CatalogScreen (live), CatalogRelations (live), Bookmarks/Saved, and SwipeNavigation branch coverage', () => {
  const origApi = process.env.EXPO_PUBLIC_API_URL;
  const origFetch = globalThis.fetch;
  const origOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    if (origApi === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = origApi;
    globalThis.fetch = origFetch;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: origOS });
    jest.restoreAllMocks();
  });

  it('CatalogScreen covers live mode (>3 plants chip, medicines available, live search, clear search, and empty search)', async () => {
    const user = userEvent.setup();
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    globalThis.fetch = jest.fn(async (url: string | URL | Request) => {
      const s = String(url);
      if (s.includes('/api/plants')) {
        return {
          status: 200,
          json: async () => [
            { id: 'p1', name: 'Tomato', vietnameseName: 'Cà chua', scientificName: 'Solanum' },
            { id: 'p2', name: 'Chili', vietnameseName: 'Ớt' },
            { id: 'p3', name: 'Potato', vietnameseName: 'Khoai tây' },
            { id: 'p4', name: 'Eggplant', vietnameseName: 'Cà tím' },
          ],
        };
      }
      if (s.includes('/api/diseases')) {
        return {
          status: 200,
          json: async () => [{ id: 'd1', name: 'Early Blight', vietnameseName: 'Đốm vòng', conditionType: 'Nấm' }],
        };
      }
      return {
        status: 200,
        json: async () => ({ items: [{ id: 'm1', productName: 'Thuốc A' }], pageNumber: 1, pageSize: 20, totalCount: 1 }),
      };
    }) as unknown as typeof fetch;

    const onSelectCategory = jest.fn();
    const onOpenItem = jest.fn();
    const onOpenSaved = jest.fn();

    const view = await render(
      <CatalogScreen onSelectCategory={onSelectCategory} onOpenItem={onOpenItem} onOpenSaved={onOpenSaved} savedCount={2} />,
    );

    await waitFor(() => expect(screen.getByText('+1 cây khác')).toBeVisible());
    expect(screen.getByText('Thông tin tham khảo và nguồn')).toBeVisible();

    await user.press(screen.getByText('+1 cây khác'));
    expect(onSelectCategory).toHaveBeenCalledWith('plants');

    await user.press(screen.getByRole('button', { name: 'Cà chua' }));
    expect(onOpenItem).toHaveBeenCalledWith('plants', 'p1');

    await user.press(screen.getByTestId('catalog-saved-button'));
    expect(onOpenSaved).toHaveBeenCalledTimes(1);

    await user.press(screen.getByTestId('catalog-medicines-card'));
    expect(onSelectCategory).toHaveBeenCalledWith('medicines');

    // Live search matches disease -> open item -> search unmatched -> clear search
    await user.type(screen.getByTestId('catalog-search-input'), 'Đốm vòng');
    await waitFor(() => expect(screen.getByText('Đốm vòng')).toBeVisible());
    await user.press(screen.getByRole('button', { name: /Đốm vòng/ }));
    expect(onOpenItem).toHaveBeenCalledWith('diseases', 'd1');

    await user.clear(screen.getByTestId('catalog-search-input'));
    await user.type(screen.getByTestId('catalog-search-input'), 'zzzz-not-found');
    await waitFor(() => expect(screen.getByText('Không có kết quả phù hợp')).toBeVisible());

    await user.press(screen.getByTestId('catalog-search-clear-button'));
    await waitFor(() => expect(screen.getByTestId('catalog-plants-card')).toBeVisible());
    await view.unmount();
  });

  it('CatalogRelations covers live plants, documents, and medicines (approved/unapproved/unmatched) relations', async () => {
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    globalThis.fetch = jest.fn(async () => ({
      status: 200,
      json: async () => ({
        items: [{ id: UUID_PAIR, plantId: UUID_P, diseaseId: UUID_D, plantName: 'Cà chua', diseaseName: 'Đốm vòng' }],
        pageNumber: 1,
        pageSize: 20,
        totalCount: 1,
      }),
    })) as unknown as typeof fetch;

    const user = userEvent.setup();
    const docView = await render(
      <CatalogRelations
        detail={{
          id: UUID_OTHER,
          category: 'documents',
          title: 'Tài liệu',
          sections: [],
          approved: true,
          sourceUrl: '',
          pairIds: [UUID_PAIR],
          uses: [],
        }}
      />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cà chua' })).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Cà chua' }));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/catalog/plants/[id]', params: { id: UUID_P } });
    await docView.unmount();

    const medView = await render(
      <CatalogRelations
        detail={{
          id: UUID_OTHER,
          category: 'medicines',
          title: 'Thuốc',
          sections: [],
          approved: true,
          sourceUrl: '',
          pairIds: [],
          uses: [
            { plantDiseaseId: UUID_PAIR, labelDirections: 'Pha 10ml', isApproved: true },
            { plantDiseaseId: UUID_OTHER, labelDirections: '', isApproved: false },
          ],
        }}
      />,
    );
    await waitFor(() => expect(screen.getByText('Pha 10ml')).toBeVisible());
    expect(screen.getByText('Hướng dẫn này chưa được duyệt.')).toBeVisible();
    expect(screen.getByText('Chưa xác định được cây và tình trạng từ quan hệ công khai.')).toBeVisible();
    await medView.unmount();
  });

  it('CatalogBookmarkButton & SavedCatalogRoute cover read error, 25-item full error, toggle error, fallback titles, and back navigation', async () => {
    const user = userEvent.setup();
    const readSpy = jest
      .spyOn(catalogBookmarks, 'readCatalogBookmarks')
      .mockRejectedValueOnce(new Error('disk'));
    const toggleSpy = jest
      .spyOn(catalogBookmarks, 'toggleCatalogBookmark')
      .mockResolvedValueOnce('full')
      .mockRejectedValueOnce(new Error('write fail'))
      .mockResolvedValueOnce(true);

    const btnView = await render(<CatalogBookmarkButton category="plants" id={UUID_P} title=" Cà chua " />);
    await waitFor(() => expect(screen.getByText('Chưa thể đọc mục đã lưu.')).toBeVisible());

    await user.press(screen.getByTestId('catalog-bookmark-button'));
    await waitFor(() => expect(screen.getByText(/Bạn đã lưu 25 mục/)).toBeVisible());

    await user.press(screen.getByTestId('catalog-bookmark-button'));
    await waitFor(() => expect(screen.getByText('Chưa thể cập nhật mục đã lưu. Vui lòng thử lại.')).toBeVisible());

    await user.press(screen.getByTestId('catalog-bookmark-button'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Bỏ lưu mục này' })).toBeVisible());
    await btnView.unmount();

    // SavedCatalogRoute: read error -> retry -> loaded with fallback plant & disease titles -> back (canGoBack false)
    readSpy
      .mockRejectedValueOnce(new Error('io'))
      .mockResolvedValueOnce([
        { category: 'plants', id: UUID_P },
        { category: 'diseases', id: UUID_D },
      ]);
    (mockRouter.canGoBack as jest.Mock).mockReturnValueOnce(false);

    const savedView = await render(<SavedCatalogRoute />);
    await waitFor(() => expect(screen.getByText('Chưa thể đọc mục đã lưu')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.getByText('Cây trồng đã lưu')).toBeVisible());
    expect(screen.getByText('Tình trạng đã lưu')).toBeVisible();

    await user.press(screen.getByTestId('catalog-saved-item-0'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/catalog/plants/[id]', params: { id: UUID_P } });

    await user.press(screen.getByRole('button', { name: 'Về Tra cứu' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/catalog');

    await savedView.unmount();
    readSpy.mockRestore();
    toggleSpy.mockRestore();
  });

  it('RouteBackGesture & SwipeNavigationView cover Android edge capture, dragX clamp, tab swipe, multi-touch, terminate, and reduceMotion', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });

    const capturedPans: PanResponderCallbacks[] = [];
    jest.spyOn(PanResponder, 'create').mockImplementation((cfg) => {
      capturedPans.push(cfg);
      return { panHandlers: {} } as ReturnType<typeof PanResponder.create>;
    });
    let reduceCb: ((r: boolean) => void) | undefined;
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_ev, cb) => {
      reduceCb = cb as (r: boolean) => void;
      return { remove: jest.fn() } as ReturnType<typeof AccessibilityInfo.addEventListener>;
    });
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});

    const onBack = jest.fn();
    const onTabSwipe = jest.fn();
    const view = await render(
      <RouteBackGesture routeName="home" canGoBack={() => true} onBack={onBack} onTabSwipe={onTabSwipe}>
        <Text>Home</Text>
      </RouteBackGesture>,
    );

    const [backPan, tabPan] = capturedPans;
    expect(backPan?.onStartShouldSetPanResponder?.(touchEvent(10), gesture())).toBe(false);
    backPan?.onStartShouldSetPanResponderCapture?.(touchEvent(10), gesture());
    expect(backPan?.onMoveShouldSetPanResponderCapture?.(touchEvent(10), gesture({ x0: 10, dx: 40, dy: 0 }))).toBe(true);
    expect(backPan?.onMoveShouldSetPanResponder?.(touchEvent(10), gesture({ x0: 10, dx: 40, dy: 0 }))).toBe(true);
    await act(async () => {
      backPan?.onPanResponderGrant?.(touchEvent(10), gesture());
      backPan?.onPanResponderMove?.(touchEvent(10), gesture({ dx: 80 }));
      backPan?.onPanResponderRelease?.(touchEvent(10), gesture({ x0: 10, dx: 120, vx: 0.6 }));
    });
    expect(onBack).toHaveBeenCalledTimes(1);

    // Tab swipe & multi-touch & terminate
    tabPan?.onStartShouldSetPanResponderCapture?.(touchEvent(120), gesture());
    await act(async () => {
      tabPan?.onPanResponderGrant?.(touchEvent(120), gesture());
      tabPan?.onPanResponderMove?.(touchEvent(120), gesture({ dx: -90 }));
      tabPan?.onPanResponderRelease?.(touchEvent(120), gesture({ x0: 120, dx: -120, vx: -0.6 }));
      tabPan?.onPanResponderStart?.(touchEvent(120, 2), gesture({ numberActiveTouches: 2 }));
      tabPan?.onPanResponderMove?.(touchEvent(120, 2), gesture({ dx: -50 }));
      tabPan?.onPanResponderTerminate?.(touchEvent(120), gesture());
    });
    expect(tabPan?.onPanResponderTerminationRequest?.(touchEvent(120), gesture())).toBe(true);

    // Reduce motion
    await act(async () => {
      reduceCb?.(true);
    });

    // Content-back route with originX > 24 rejects capture
    capturedPans.length = 0;
    await view.rerender(
      <RouteBackGesture routeName="profiles/index" canGoBack onBack={onBack}>
        <Text>Profiles</Text>
      </RouteBackGesture>,
    );
    const contentPan = capturedPans[0];
    contentPan?.onStartShouldSetPanResponderCapture?.(touchEvent(100), gesture());
    expect(contentPan?.onMoveShouldSetPanResponderCapture?.(touchEvent(100), gesture({ x0: 100, dx: 40, dy: 0 }))).toBe(false);

    await view.unmount();
  });
});
