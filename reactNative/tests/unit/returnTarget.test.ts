import { ALLOWED_RETURN_TARGETS, resolveReturnTarget } from '@/features/auth/returnTarget';

describe('resolveReturnTarget', () => {
  it('allows every explicitly whitelisted route and trims whitespace', () => {
    for (const target of ALLOWED_RETURN_TARGETS) {
      expect(resolveReturnTarget(`  ${target}  `)).toBe(target);
    }
  });

  it('allows valid catalog detail targets (slugs and UUIDs) and unwraps string arrays', () => {
    expect(resolveReturnTarget('/catalog/plants/tomato')).toBe('/catalog/plants/tomato');
    expect(resolveReturnTarget('/catalog/diseases/c249a312-90f8-4f6a-9a77-0123456789ab')).toBe(
      '/catalog/diseases/c249a312-90f8-4f6a-9a77-0123456789ab',
    );
    expect(resolveReturnTarget(['/(tabs)/history', '/(tabs)/account'])).toBe('/(tabs)/history');
  });

  it('rejects open redirects, traversal, unknown routes, and empty values back to /(tabs)/home', () => {
    const rejected = [
      undefined,
      null,
      '',
      '   ',
      'https://evil.example/phish',
      '//evil.example/phish',
      '/catalog/plants/../admin',
      '/catalog/unknown/tomato',
      '/catalog/plants/id?extra=1',
      '/admin/users',
    ];
    for (const raw of rejected) {
      expect(resolveReturnTarget(raw)).toBe('/(tabs)/home');
    }
  });
});
