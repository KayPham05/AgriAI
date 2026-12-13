const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, '') ?? '';

export function safeHttpsUrl(value?: string | null): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function catalogImageSource(path?: string | null): string | undefined {
  return path?.startsWith('/api/catalog/') ? `${baseUrl}${path}` : undefined;
}

export function catalogImageCandidates(
  path?: string | null,
  reference?: string,
): [string?, string?] {
  const stored = catalogImageSource(path);
  if (!stored || !reference || stored === reference) return [stored ?? reference];

  // Bundled tomato files have descriptive names. Admin uploads use generated IDs.
  const version = new URLSearchParams(path?.split('?')[1]).get('v');
  return version?.startsWith('tomato-') ? [reference, stored] : [stored, reference];
}
