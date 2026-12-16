import { assessPhotoPixels } from '@/features/diagnosis/photoQuality';

const side = 96;

function frame(grayAt: (x: number, y: number) => number) {
  const data = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const index = (y * side + x) * 4;
      const gray = grayAt(x, y);
      data.set([gray, gray, gray, 255], index);
    }
  }
  return { width: side, height: side, data };
}

it('rejects a dark leaf even when the area around it is well lit', () => {
  expect(assessPhotoPixels(frame((x, y) => x > 18 && x < 78 && y > 18 && y < 78 ? 17 : 190))).toBe('dark');
});

it('rejects a washed-out image', () => {
  expect(assessPhotoPixels(frame(() => 249))).toBe('bright');
});

it('rejects a smoothly blurred center despite a sharply textured background', () => {
  expect(assessPhotoPixels(frame((x, y) => x > 18 && x < 78 && y > 18 && y < 78
    ? 85 + Math.round(25 * Math.sin(x / 12) * Math.cos(y / 12))
    : (x + y) % 2 === 0 ? 90 : 160))).toBe('soft');
});

it('accepts a well-lit center with visible structure', () => {
  expect(assessPhotoPixels(frame((x, y) => (Math.floor(x / 7) + Math.floor(y / 11)) % 2 === 0 ? 80 : 135)))
    .toBe('acceptable');
});
