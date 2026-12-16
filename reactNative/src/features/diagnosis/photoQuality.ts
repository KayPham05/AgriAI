export type PhotoQuality = 'acceptable' | 'dark' | 'bright' | 'soft' | 'small' | 'unreadable';

interface PhotoPixels {
  width: number;
  height: number;
  data: Uint8Array;
}

const CENTER_INSET = 0.2;
const FOCUS_INSET = 0.25;
const MIN_CENTER_BRIGHTNESS = 48;
const SHADOW_LEVEL = 32;
const HIGHLIGHT_LEVEL = 244;
const MAX_CLIPPED_FRACTION = 0.8;
const MIN_DETAIL_ENERGY = 35;
const MAX_EDGE_RESPONSE = 48;

export function assessPhotoPixels({ width, height, data }: PhotoPixels): PhotoQuality {
  if (width < 5 || height < 5 || data.length !== width * height * 4) return 'unreadable';

  const luminance = new Uint8Array(width * height);
  for (let i = 0; i < luminance.length; i += 1) {
    const color = i * 4;
    luminance[i] = Math.round((77 * data[color] + 150 * data[color + 1] + 29 * data[color + 2]) / 256);
  }

  const insetX = Math.max(1, Math.floor(width * CENTER_INSET));
  const insetY = Math.max(1, Math.floor(height * CENTER_INSET));
  const focusX = Math.max(1, Math.floor(width * FOCUS_INSET));
  const focusY = Math.max(1, Math.floor(height * FOCUS_INSET));
  let brightness = 0;
  let shadowCount = 0;
  let highlightCount = 0;
  let detailEnergy = 0;
  let count = 0;

  // Measure the aiming area so sharp backgrounds cannot alone clear the focus check.
  for (let y = insetY; y < height - insetY; y += 1) {
    for (let x = insetX; x < width - insetX; x += 1) {
      const i = y * width + x;
      const center = luminance[i];
      brightness += center;
      shadowCount += Number(center <= SHADOW_LEVEL);
      highlightCount += Number(center >= HIGHLIGHT_LEVEL);
      count += 1;
    }
  }

  if (brightness / count < MIN_CENTER_BRIGHTNESS || shadowCount / count > MAX_CLIPPED_FRACTION) return 'dark';
  if (highlightCount / count > MAX_CLIPPED_FRACTION) return 'bright';

  for (let y = focusY; y < height - focusY; y += 1) {
    for (let x = focusX; x < width - focusX; x += 1) {
      const i = y * width + x;
      const center = luminance[i];
      const horizontal = Math.abs(2 * center - luminance[i - 1] - luminance[i + 1]);
      const vertical = Math.abs(2 * center - luminance[i - width] - luminance[i + width]);
      const edge = Math.min(MAX_EDGE_RESPONSE, Math.max(horizontal, vertical));
      detailEnergy += edge * edge;
    }
  }
  const focusPixels = (width - 2 * focusX) * (height - 2 * focusY);
  if (detailEnergy / focusPixels < MIN_DETAIL_ENERGY) return 'soft';
  return 'acceptable';
}
