import { vi } from 'vitest';

export const DEFAULT_MOTION_TOKENS: Record<string, string> = {
  '--crop-film-rise': '12',
  '--crop-film-angle': '4',
  '--crop-film-speed': '60',
  '--banner-drift-distance': '8',
  '--banner-drift-rotation': '3',
  '--banner-drift-duration': '6',
  '--view-enter-duration': '0.3',
  '--view-enter-distance': '16',
  '--selection-enter-opacity': '0.2',
  '--selection-enter-stagger': '0.05',
  '--selection-enter-distance': '12',
  '--selection-enter-duration': '0.25',
  '--selection-photo-scale': '0.96',
  '--crop-map-dialog-enter-scale': '0.94',
  '--admin-rail-duration': '0.25',
  '--admin-rail-label-offset': '10',
};

export function stubMotionTokens(overrides: Record<string, string> = {}) {
  const tokens = { ...DEFAULT_MOTION_TOKENS, ...overrides };
  const original = CSSStyleDeclaration.prototype.getPropertyValue;
  return vi.spyOn(CSSStyleDeclaration.prototype, 'getPropertyValue').mockImplementation(function (
    this: CSSStyleDeclaration,
    name: string,
  ) {
    return tokens[name] ?? original.call(this, name);
  });
}
