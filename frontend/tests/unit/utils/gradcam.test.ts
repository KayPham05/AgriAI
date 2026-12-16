import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateGradCamImages } from '@/utils/gradcam';

function setupGradCamMocks(options: {
  failLoad?: boolean;
  naturalWidth?: number;
  naturalHeight?: number;
  nullContexts?: boolean[];
}) {
  const originalCreateElement = document.createElement.bind(document);
  let canvasIndex = 0;

  class FakeImage {
    crossOrigin = '';
    naturalWidth = options.naturalWidth ?? 800;
    naturalHeight = options.naturalHeight ?? 600;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_value: string) {
      queueMicrotask(() => {
        if (options.failLoad) this.onerror?.();
        else this.onload?.();
      });
    }
  }

  vi.stubGlobal('Image', FakeImage);
  vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
    const el = originalCreateElement(tagName);
    if (tagName === 'canvas') {
      const idx = canvasIndex++;
      const canvas = el as HTMLCanvasElement;
      canvas.toDataURL = vi.fn(() => `data:image/png;base64,canvas-${idx}`);
      canvas.getContext = vi.fn(() => {
        if (options.nullContexts?.[idx]) return null;
        return {
          fillStyle: '',
          globalAlpha: 1,
          globalCompositeOperation: 'source-over',
          fillRect: vi.fn(),
          clearRect: vi.fn(),
          beginPath: vi.fn(),
          arc: vi.fn(),
          fill: vi.fn(),
          drawImage: vi.fn(),
          putImageData: vi.fn(),
          createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
          getImageData: (_x: number, _y: number, w: number, h: number) => {
            // Cover all 5 Jet colormap buckets: 0.05, 0.25, 0.5, 0.75, 0.95
            const sampleVals = [12, 64, 128, 192, 245];
            const data = new Uint8ClampedArray(w * h * 4);
            for (let i = 0; i < w * h; i++) {
              const v = sampleVals[i % sampleVals.length];
              data[i * 4] = v;
              data[i * 4 + 1] = v;
              data[i * 4 + 2] = v;
              data[i * 4 + 3] = 255;
            }
            return { data } as ImageData;
          },
          createImageData: (w: number, h: number) =>
            ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) as ImageData,
        } as unknown as CanvasRenderingContext2D;
      }) as HTMLCanvasElement['getContext'];
    }
    return el;
  });
}

describe('generateGradCamImages', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('generates heatmap, overlay, and segmentation data URLs with default focal points', async () => {
    setupGradCamMocks({ naturalWidth: 0, naturalHeight: 0 });

    const result = await generateGradCamImages('data:image/jpeg;base64,leaf');

    expect(result.heatmapUrl).toBe('data:image/png;base64,canvas-0');
    expect(result.overlayUrl).toBe('data:image/png;base64,canvas-1');
    expect(result.segmentationUrl).toBe('data:image/png;base64,canvas-2');
  });

  it('uses explicit focal points and falls back when secondary contexts are unavailable', async () => {
    setupGradCamMocks({
      naturalWidth: 100,
      naturalHeight: 100,
      nullContexts: [false, true, true],
    });

    const result = await generateGradCamImages('data:image/jpeg;base64,leaf', [
      { x: 50, y: 50, radius: 20, intensity: 0.9 },
    ]);

    expect(result.heatmapUrl).toBe('data:image/png;base64,canvas-0');
    expect(result.overlayUrl).toBe('data:image/png;base64,canvas-0');
    expect(result.segmentationUrl).toBe('');
  });

  it('falls back to original source when primary context is null or image fails to load', async () => {
    setupGradCamMocks({ nullContexts: [true] });
    const noCtx = await generateGradCamImages('orig-src');
    expect(noCtx).toEqual({ heatmapUrl: 'orig-src', overlayUrl: 'orig-src', segmentationUrl: '' });

    vi.restoreAllMocks();
    setupGradCamMocks({ failLoad: true });
    const onError = await generateGradCamImages('broken-src');
    expect(onError).toEqual({
      heatmapUrl: 'broken-src',
      overlayUrl: 'broken-src',
      segmentationUrl: '',
    });
  });
});
