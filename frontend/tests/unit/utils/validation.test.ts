import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateLeafImage } from '@/utils/validation';

interface PixelPreset {
  naturalWidth?: number;
  naturalHeight?: number;
  noContext?: boolean;
  failLoad?: boolean;
  fill: (x: number, y: number, w: number, h: number) => [number, number, number];
}

function mockImageAndCanvas(preset: PixelPreset) {
  const originalImage = globalThis.Image;
  const originalCreateElement = document.createElement.bind(document);

  class FakeImage {
    crossOrigin = '';
    naturalWidth = preset.naturalWidth ?? 320;
    naturalHeight = preset.naturalHeight ?? 240;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_value: string) {
      queueMicrotask(() => {
        if (preset.failLoad) this.onerror?.();
        else this.onload?.();
      });
    }
  }

  vi.stubGlobal('Image', FakeImage);
  vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
    const el = originalCreateElement(tagName);
    if (tagName === 'canvas') {
      const canvas = el as HTMLCanvasElement;
      canvas.getContext = vi.fn(() => {
        if (preset.noContext) return null;
        return {
          drawImage: vi.fn(),
          getImageData: (_x: number, _y: number, w: number, h: number) => {
            const data = new Uint8ClampedArray(w * h * 4);
            for (let y = 0; y < h; y++) {
              for (let x = 0; x < w; x++) {
                const [r, g, b] = preset.fill(x, y, w, h);
                const offset = (y * w + x) * 4;
                data[offset] = r;
                data[offset + 1] = g;
                data[offset + 2] = b;
                data[offset + 3] = 255;
              }
            }
            return { data } as ImageData;
          },
        } as unknown as CanvasRenderingContext2D;
      }) as HTMLCanvasElement['getContext'];
    }
    return el;
  });

  return () => {
    vi.stubGlobal('Image', originalImage);
    vi.restoreAllMocks();
  };
}

describe('validateLeafImage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('passes all 5 optical checks for a sharp well-lit green leaf image', async () => {
    mockImageAndCanvas({
      naturalWidth: 0,
      naturalHeight: 0,
      fill: (x, y) => ((x + y) % 2 === 0 ? [50, 140, 40] : [65, 165, 50]),
    });

    const result = await validateLeafImage('data:image/png;base64,ok');

    expect(result.valid).toBe(true);
    expect(result.leaf_detected).toBe(true);
    expect(result.sharpness).toBe('pass');
    expect(result.lighting).toBe('pass');
    expect(result.leaf_visibility).toBe('pass');
    expect(result.background).toBe('pass');
    expect(result.canAnalyzeAnyway).toBe(true);
    expect(result.message).toContain('đạt các kiểm tra');
  });

  it('produces warnings without failing for slightly dim low-plant moderate-sharpness image', async () => {
    mockImageAndCanvas({
      // ~14% brown-rust plant pixels (< 0.18 warning, >= 0.08 not fail), dim luminance ~42 (< 55 warning, >= 30 not fail), gentle variation (sharpness ~7 -> warning)
      fill: (x, y, w) => {
        if (x < Math.floor(w * 0.14)) return [90, 70, 30];
        return (x + y) % 2 === 0 ? [38, 38, 42] : [40, 40, 44];
      },
    });

    const result = await validateLeafImage('data:image/png;base64,warn');

    expect(result.valid).toBe(true);
    expect(result.leaf_detected).toBe(true);
    expect(result.checks.find((c) => c.id === 'leaf_detected')?.status).toBe('warning');
    expect(result.sharpness).toBe('warning');
    expect(result.lighting).toBe('warning');
    expect(result.leaf_visibility).toBe('warning');
    expect(result.message).toContain('cảnh báo nhỏ');
  });

  it('warns on overexposed lighting and busy background with low plant fraction', async () => {
    mockImageAndCanvas({
      // 20% green (< 0.25 visibility warning, < 0.35 background check), bright high-contrast checkerboard (> 200 lum, sharpness > 28)
      fill: (x, y, w) => {
        if (x < Math.floor(w * 0.2)) return [80, 210, 80];
        return (x + y) % 2 === 0 ? [250, 250, 250] : [180, 180, 180];
      },
    });

    const result = await validateLeafImage('data:image/png;base64,bright-busy');

    expect(result.valid).toBe(true);
    expect(result.lighting).toBe('warning');
    expect(result.background).toBe('warning');
    expect(result.leaf_visibility).toBe('warning');
  });

  it('fails leaf detection, sharpness, and lighting for a flat pitch-black image', async () => {
    mockImageAndCanvas({
      fill: () => [5, 5, 5],
    });

    const result = await validateLeafImage('data:image/png;base64,dark');

    expect(result.valid).toBe(false);
    expect(result.leaf_detected).toBe(false);
    expect(result.canAnalyzeAnyway).toBe(false);
    expect(result.sharpness).toBe('fail');
    expect(result.lighting).toBe('fail');
    expect(result.message).toContain('chưa phù hợp');
  });

  it('allows analyze anyway when leaf is detected even if image is too blurry', async () => {
    mockImageAndCanvas({
      // 100% uniform green => leaf_detected pass, sharpness = 0 fail
      fill: () => [40, 150, 40],
    });

    const result = await validateLeafImage('data:image/png;base64,blurry-green');

    expect(result.valid).toBe(false);
    expect(result.leaf_detected).toBe(true);
    expect(result.sharpness).toBe('fail');
    expect(result.canAnalyzeAnyway).toBe(true);
  });

  it('returns unavailable result when canvas 2d context is missing or image fails to load', async () => {
    mockImageAndCanvas({ noContext: true, fill: () => [0, 0, 0] });
    const noCtxResult = await validateLeafImage('data:image/png;base64,noctx');
    expect(noCtxResult.valid).toBe(false);
    expect(noCtxResult.checks[0]?.id).toBe('unreadable');

    vi.restoreAllMocks();
    mockImageAndCanvas({ failLoad: true, fill: () => [0, 0, 0] });
    const errorResult = await validateLeafImage('broken://img');
    expect(errorResult.valid).toBe(false);
    expect(errorResult.canAnalyzeAnyway).toBe(false);
    expect(errorResult.checks[0]?.id).toBe('unreadable');
  });
});
