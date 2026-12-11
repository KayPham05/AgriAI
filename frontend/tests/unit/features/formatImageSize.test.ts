import { describe, expect, it } from 'vitest';
import { formatImageSize } from '@/features/diagnosis/formatImageSize';

describe('formatImageSize', () => {
  it('uses KB for small files and MB otherwise', () => {
    expect(formatImageSize(40_000)).toBe('39 KB');
    expect(formatImageSize(0)).toBe('1 KB');
    expect(formatImageSize(1.2 * 1024 * 1024)).toBe('1.2 MB');
  });
});
